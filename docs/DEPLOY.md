# Развёртывание TapAsk и приёмка на Garmin Venu 2S

Подготовьте Linux VPS с доступом по SSH и домен или поддомен для TapAsk. Команды установки рассчитаны на Ubuntu LTS. В примерах замените `deploy@vps.example.com` и `tapask.example.com` своими значениями.

## Установка Docker и перенос сервера

Выполните на VPS. Для другой системы используйте инструкцию Docker для её дистрибутива. [Установка Docker Engine на Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

```bash
sudo apt update
sudo apt install ca-certificates curl gnupg openssl
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod 0644 /etc/apt/keyrings/docker.asc
. /etc/os-release
printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
  "$(dpkg --print-architecture)" "${UBUNTU_CODENAME:-$VERSION_CODENAME}" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker compose version
```

Из корня репозитория в Bash (на Windows подойдёт Git Bash) отправьте отслеживаемые файлы `server/` из коммита, который развёртываете. `git archive` оставляет локальный `.env` за пределами архива.

```bash
set -o pipefail
vps=deploy@vps.example.com
git archive --format=tar HEAD server | ssh "$vps" 'mkdir -p "$HOME/tapask" && tar -xf - -C "$HOME/tapask"'
git rev-parse --short=12 HEAD
```

В SSH-сессии создайте `.env` с отдельным случайным токеном устройства. Если файл уже есть, команда сохранит его значения.

```bash
cd "$HOME/tapask/server"
if [ ! -e .env ]; then
  (
    set -e -o pipefail
    umask 077
    device_token=$(openssl rand -base64 32 | tr -- '+/' '-_' | tr -d '=\n')
    {
      printf 'DEVICE_TOKEN=%s\n' "$device_token"
      sed '/^DEVICE_TOKEN=/d' .env.example
    } > .env
  )
fi
chmod 600 .env
"${EDITOR:-nano}" .env
```

Для выбранной конфигурации заполните `DEEPSEEK_API_KEY` в редакторе и выставьте параметры ниже. Используйте отдельный тег образа для каждой сборки, например короткий SHA коммита вместо `release-1`. Compose передаёт переменные контейнеру при запуске. Node работает в режиме `production` на внутреннем порту `3000`. По умолчанию хост публикует его на `127.0.0.1:3000`. Если порт занят, перед запуском [выберите другой loopback-порт](#nginx-и-certbot-на-общем-vps).

```dotenv
TAPASK_IMAGE=tapask:release-1
LLM_PROVIDER_ORDER=deepseek
DEEPSEEK_MODEL=deepseek-flash
DEEPSEEK_WEB_SEARCH=true
LLM_ATTEMPT_TIMEOUT_MS=10000
LLM_TOTAL_TIMEOUT_MS=12000
```

```bash
sudo docker compose config --quiet
sudo docker compose build --pull
sudo docker compose up -d --no-build --pull never --wait
sudo docker compose ps
curl -fsS http://127.0.0.1:3000/health
```

В `ps` ожидается статус `healthy` и привязка `127.0.0.1:3000->3000/tcp`. `/health` должен ответить `200` с `{"status":"ok"}`. Проверка не обращается к DeepSeek.

## Caddy и проверка HTTPS

Направьте DNS-запись `A` на публичный IPv4 VPS. Добавьте `AAAA`, если сервер принимает входящие подключения по этому IPv6. Откройте TCP `80` и `443` в сетевой панели VPS и в firewall. Caddy запрашивает и обновляет сертификат публичного удостоверяющего центра для имени хоста. [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)

Установите Caddy как системную службу. [Пакеты Caddy для Debian и Ubuntu](https://caddyserver.com/docs/install#debian-ubuntu-raspbian)

```bash
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
sudo chmod 0644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
sudo apt update
sudo apt install caddy
sudoedit /etc/caddy/Caddyfile
```

Добавьте в `/etc/caddy/Caddyfile` блок своего домена. Caddy ждёт заголовки ответа до `14s`. Бюджет LLM равен `12s`, а часы показывают собственный таймаут через `15s`. Оставьте журнал доступа Caddy для TapAsk выключенным. [Параметры reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

```caddy
tapask.example.com {
	reverse_proxy 127.0.0.1:3000 {
		transport http {
			response_header_timeout 14s
		}
	}
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
```

## Nginx и Certbot на общем VPS

Если на VPS работает Nginx, добавьте отдельный сайт TapAsk. На действующем VPS файлы сервера находятся в `/opt/tapask/server`. Используйте этот путь и для команд смены токена и отката.

Если `127.0.0.1:3000` уже занят, проверьте свободный порт, например `3002`, и сохраните рядом с `compose.yaml` файл `compose.override.yaml`. Тег `!override` заменяет список публикаций целиком. Внутренний порт остаётся `3000`. [Переопределения Compose](https://docs.docker.com/reference/compose-file/merge/#replace-value)

```yaml
services:
  tapask:
    ports: !override
      - "127.0.0.1:3002:3000"
```

Проверьте `docker compose config --quiet`, запустите контейнер и запросите `curl -fsS http://127.0.0.1:3002/health`. Используйте тот же порт в `proxy_pass`. Направьте DNS поддомена на VPS и выделите отдельный каталог для проверки владения доменом.

```bash
sudo apt install certbot
sudo install -d -m 0755 /var/www/tapask-acme/.well-known/acme-challenge
```

Создайте `/etc/nginx/sites-available/tapask.conf` с HTTP-блоком. Включите сайт, проверьте конфигурацию и получите сертификат. [Проверка webroot в Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html#webroot)

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name tapask.example.com;
    access_log off;

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/tapask-acme;
        default_type text/plain;
        try_files $uri =404;
    }

    location / {
        return 404;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/tapask.conf /etc/nginx/sites-enabled/tapask.conf
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/tapask-acme -d tapask.example.com
```

Добавьте в этот же файл HTTPS-блок. После выпуска сертификата замените `return 404;` в `location /` HTTP-блока на `return 308 https://tapask.example.com$request_uri;` и сохраните путь ACME для продления. Таймаут ожидания ответа от NestJS задаёт `proxy_read_timeout 14s`. [Документация Nginx](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_read_timeout)

```nginx
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name tapask.example.com;
    ssl_certificate /etc/letsencrypt/live/tapask.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tapask.example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    access_log off;

    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 1s;
        proxy_read_timeout 14s;
    }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl enable --now certbot.timer
sudo certbot renew --cert-name tapask.example.com --dry-run --no-directory-hooks
```

Для перечитывания обновлённого сертификата сохраните исполняемый скрипт с правами `0755` в `/etc/letsencrypt/renewal-hooks/deploy/tapask-nginx-reload`. Укажите путь к своему сертификату.

```bash
#!/bin/sh
set -eu
test "${RENEWED_LINEAGE:-}" = /etc/letsencrypt/live/tapask.example.com || exit 0
nginx -t
systemctl reload nginx
```

## Проверка HTTPS

С компьютера вне VPS проверьте сертификат и ответы по HTTPS. Введите `DEVICE_TOKEN` в скрытом приглашении. Команды выводят тело health и статусы пресетов.

```bash
base_url=https://tapask.example.com
curl --max-time 15 -fsS "$base_url/health"
curl --max-time 15 -sS -o /dev/null -w '%{http_code}\n' "$base_url/presets"
read -rs -p 'DEVICE_TOKEN: ' device_token
printf '\n'
printf 'Authorization: Bearer %s\n' "$device_token" \
  | curl --max-time 15 -fsS -o /dev/null -w '%{http_code}\n' -H @- "$base_url/presets"
unset device_token
```

Ожидаются `{"status":"ok"}` от `/health`, `401` для `/presets` без токена и `200` с токеном. В настройках часов используйте тот же базовый HTTPS-адрес, без `/health` или `/presets`.

## Сборка и установка часов

В PowerShell из корня репозитория укажите путь к существующему ключу разработчика. Сохраните предыдущую пару сборок для отката. Релизный `monkey.jungle` использует системный ввод и пустые настройки по умолчанию. В SDK 9.3.0 параметр `-e` экспортирует пакет по устройствам из манифеста, `-r` убирает отладочную информацию из исполняемого файла, `-y` подписывает сборку. [Командная строка Monkey C](https://developer.garmin.com/connect-iq/reference-guides/monkey-c-command-line-setup/)

```powershell
$sdkConfig = Join-Path $env:APPDATA 'Garmin\ConnectIQ\current-sdk.cfg'
$sdkRoot = (Get-Content -Raw -LiteralPath $sdkConfig).Trim()
$monkeyc = Join-Path $sdkRoot 'bin\monkeyc.bat'
$developerKey = 'C:\Keys\Garmin\developer_key.der'

Set-Location .\watch-app
New-Item -ItemType Directory -Force -Path .\bin | Out-Null
& $monkeyc -f .\monkey.jungle -d venu2s -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.prg
if ($LASTEXITCODE -ne 0) { throw 'Сборка PRG завершилась ошибкой.' }
& $monkeyc -f .\monkey.jungle -e -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.iq
if ($LASTEXITCODE -ne 0) { throw 'Экспорт IQ завершился ошибкой.' }
```

1. **USB.** Подключите Venu 2S кабелем передачи данных, скопируйте `watch-app/bin/GarminAIChat.prg` в `GARMIN/APPS`, отключите часы и запустите «AI-чат». Убедитесь, что приложение открывается. [Инструкция Garmin по USB-установке](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)
2. **Закрытая бета.** Перед установкой удалите USB-сборку с часов. Войдите в панель разработчика под тем же аккаунтом Garmin, к которому привязаны Venu 2S. Загрузите `watch-app/bin/GarminAIChat.iq` через **Upload an App**, отметьте **Beta App** при первой загрузке или обновите существующую бету с этим ID. Сохраните ID и ключ для следующих версий беты. Откройте страницу беты из панели разработчика, выберите **Download / Install** и Venu 2S, затем синхронизируйте часы в Garmin Connect. [Панель Connect IQ](https://apps.garmin.com/developer/dashboard) · [Garmin Beta Apps](https://developer.garmin.com/connect-iq/core-topics/beta-apps/)
3. **Настройки с телефона.** В Garmin Connect откройте **Ещё → Устройства Garmin → Venu 2S**, выберите «AI-чат» в списке приложений и откройте **Настройки**. В поля **Адрес сервера (HTTPS)** и **Токен устройства** введите базовый URL и `DEVICE_TOKEN` с VPS. Сохраните, синхронизируйте часы и откройте приложение. Должен загрузиться список пресетов. [Настройки Connect IQ в Garmin Connect](https://support.garmin.com/en-HK/?faq=SPo0TFvhQO04O36Y5TYRh5)

## Смена токена

Сгенерируйте новые 32 случайных байта для `DEVICE_TOKEN` в Base64 URL-safe, как при подготовке `.env`. Замените значение через редактор на VPS и пересоздайте контейнер с текущим тегом.

```bash
cd "$HOME/tapask/server"
sudo docker compose up -d --force-recreate --no-build --pull never --wait
```

Обновите **Токен устройства** в настройках «AI-чата» в Garmin Connect и синхронизируйте часы. Повторите проверку HTTPS и загрузите пресеты на часах. Старый токен должен получить `401`.

## Откат

**Сервер.** Храните предыдущий тег на VPS. Убедитесь, что образ с ним доступен, установите этот тег в `TAPASK_IMAGE` в `.env` и пересоздайте контейнер из готового образа. Сохраните действующий токен и совместимые значения настроек.

```bash
cd "$HOME/tapask/server"
sudo docker image inspect tapask:release-1 --format '{{.Id}}'
sudo docker compose config --quiet
sudo docker compose up -d --no-build --pull never --wait
```

После отката повторите HTTPS-проверки `/health` и `/presets`.

**Часы.** Для USB-установки замените файл в `GARMIN/APPS` предыдущей подписанной `.prg` для Venu 2S. Для установки через Store загрузите предыдущую подписанную `.iq` как обновление той же закрытой беты. Если Store требует новую сборку, экспортируйте предыдущий проверенный коммит с тем же ID и ключом. Синхронизируйте часы, проверьте URL и токен в Garmin Connect, снова загрузите пресеты.

## Приёмка владельцем

Зафиксируйте дату, тег образа, версию SDK, прошивку часов, версию ОС телефона и Garmin Connect. Для каждого пункта запишите результат, длительность и код или сообщение ошибки, если они были. Используйте вымышленные вопросы и записывайте результаты без текстов диалогов, токенов и ключей.

- [ ] Запустите приложение после установки по USB. Запишите фактическую версию прошивки Venu 2S.
- [ ] Установите закрытую бету, заполните URL и токен, синхронизируйте часы и проверьте загрузку пресетов после повторного открытия.
- [ ] Отправьте готовый вопрос через телефон и HTTPS. Проверьте переход от ожидания к ответу и возврат в меню.
- [ ] Откройте «Свой вопрос», наберите короткую фразу на QWERTY-клавиатуре и отправьте. Проверьте Shift, пробел, удаление, цифры и знаки. Затем выберите «Wyjaśnij krótko», введите тему и проверьте, что ответ пришёл по-польски в виде 2–3 коротких пунктов.
- [ ] Получите многострочный ответ. Долистайте до последней строки, пролистайте обратно и вернитесь в меню.
- [ ] Выключите Bluetooth на телефоне перед запросом, проверьте подсказку о соединении. Включите Bluetooth, дождитесь переподключения и повторите запрос.
- [ ] На тестовом HTTPS-стенде проверьте серверный `504` и отдельно задержку ответа больше 15 с. Часы должны показать таймаут, позволить повторить запрос и проигнорировать поздний ответ. Для управляемых ответов подходят сценарии `timeout` и `slow` из `watch-app/tools/mock-server.mjs`. Для `slow` тестовый прокси должен пропустить задержку в 20 с. Используйте отдельный тестовый URL и вымышленный токен.
- [ ] Установите заведомо неверный токен подходящего формата, синхронизируйте и проверьте сообщение при `401`. Восстановите действующий токен, синхронизируйте и проверьте загрузку пресетов и успешный запрос.
- [ ] Получите `429` на тестовой конфигурации. Например, при `ASK_RATE_LIMIT_PER_MINUTE=1` отправьте два вопроса за минуту. Проверьте подсказку подождать, затем успех по истечении окна. Лимит меняется через `.env` с пересозданием тестового контейнера.
- [ ] Проверьте fallback двух настроенных провайдеров командой `npm run test:e2e` в тестовом `server/`. HTTP-тест с подменённым LLM проверяет переход после временной ошибки первого провайдера и ответ второго. Запишите отдельно результат проверки на часах, если есть тестовый VPS с двумя провайдерами.

Для управляемых ответов запустите на тестовом стенде с Node.js 24 команду `node watch-app/tools/mock-server.mjs long >/dev/null` из корня проекта. Мок слушает `127.0.0.1:8787`. Направьте на этот порт прокси тестового адреса с доверенным сертификатом. В Garmin Connect укажите тестовый URL и вымышленный токен из мок-сервера. По окончании верните рабочие URL и токен и убедитесь, что пресеты снова загружаются. [Мок-сервер для сценариев приёмки](../watch-app/tools/mock-server.mjs)
