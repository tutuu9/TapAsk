[EN](README.md) | **RU** | [PL](README.pl.md)

# AI-чат для Garmin Venu 2S

Личное приложение для коротких текстовых вопросов и ответов на Garmin Venu 2S. На часах можно будет отправить готовый вопрос в одно нажатие или ввести свой текст, в том числе с выбранным режимом ответа.

```text
Garmin Venu 2S (Monkey C)
    → Garmin Connect Mobile → HTTPS/JSON → NestJS на VPS → LLM API
```

На часах настраиваются HTTPS-адрес прокси и отдельный токен устройства. Провайдера выбирает сервер. Ключи Gemini, Groq, OpenRouter и DeepSeek хранятся в серверном окружении.

| Путь | Назначение |
|---|---|
| `server/` | NestJS, npm, конфигурация провайдеров и пресетов, тесты, Docker |
| `watch-app/` | Connect IQ Watch App для `venu2s`, Monkey C и ресурсы |
| `docs/` | [План](docs/PLAN.md) и [HTTP-контракт](docs/API.md) |

Сервер (этап 2) отвечает на `/health`, `/presets`, `/ask` и `/decode` и проверен с настоящим провайдером. Приложение для часов (этап 3) загружает вопросы с сервера, отправляет готовые вопросы, режимы и свой текст и показывает ответ или понятную ошибку; оно проверено в симуляторе на мок-сервере. Развёртывание на VPS и установка на часы относятся к этапу 4 [плана](docs/PLAN.md).

## Windows и PowerShell

### Сервер

Для сервера нужен Node.js версии 24.15.0 или новее в линейке 24.x. Выполните команды установки и проверки из корня репозитория. [Загрузка Node.js](https://nodejs.org/en/download)

```powershell
node --version
npm.cmd --version
Set-Location .\server
npm.cmd ci
npm.cmd run lint
npm.cmd test

if (-not (Test-Path -LiteralPath .\.env)) {
    Copy-Item -LiteralPath .\.env.example -Destination .\.env
}
```

`npm.cmd run lint` запускает oxlint с проверкой типов и `prettier --check` без исправлений, `npm.cmd test` — модульные тесты Vitest без режима наблюдения, `npm.cmd run test:e2e` — HTTP-тесты. CI выполняет те же lint, тесты и сборку на каждый push в `main` и pull request.

Для локального запуска заполните `.env`: токен устройства, порядок провайдеров `LLM_PROVIDER_ORDER`, модель и ключ каждого провайдера из этого списка. При ошибке конфигурации сервер не стартует и называет только имена переменных, без их значений. Токен из 32 случайных байт в Base64 URL-safe можно получить так:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

```powershell
npm.cmd run start:dev
```

Проверьте сервер из второго терминала. В `$token` подставьте значение `DEVICE_TOKEN`. Последний запрос обращается к настоящему провайдеру и расходует его квоту.

```powershell
$token = '<device-token>'
$auth = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/health'
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/presets' -Headers $auth
$body = [Text.Encoding]::UTF8.GetBytes('{"prompt":"Почему небо голубое?"}')
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/ask' -Method Post -Headers $auth `
    -ContentType 'application/json; charset=utf-8' -Body $body
```

### Connect IQ SDK и симулятор

1. Установите [Connect IQ SDK Manager для Windows](https://developer.garmin.com/connect-iq/sdk/). Войдите в аккаунт Garmin, установите SDK и выберите его активным. На вкладке **Devices** скачайте **Venu 2S** (`venu2s`).
2. Установите расширение [Monkey C от Garmin](https://marketplace.visualstudio.com/items?itemName=garmin.monkey-c) в VS Code. Выполните `Monkey C: Verify Installation`. Если расширение не находит Java, установите JDK, совместимый с выбранным SDK, и укажите его путь в настройках расширения.
3. В палитре команд выберите `Monkey C: Generate a Developer Key`. Сохраните ключ `.der` вне репозитория и проверьте путь в параметре **Monkey C: Developer Key Path**. Храните резервную копию для последующих сборок приложения. [Руководство Garmin по настройке SDK](https://developer.garmin.com/connect-iq/connect-iq-basics/getting-started/)
4. Откройте папку `watch-app/` в VS Code, нажмите **F5** и выберите **Venu 2S**. [Первое приложение и запуск в симуляторе](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)

Сборка и запуск в симуляторе из корня репозитория без VS Code. В `$developerKey` укажите путь к своему ключу.

```powershell
$sdkConfig = Join-Path $env:APPDATA 'Garmin\ConnectIQ\current-sdk.cfg'
$sdkRoot = (Get-Content -Raw -LiteralPath $sdkConfig).Trim()
$sdkBin = Join-Path $sdkRoot 'bin'
$developerKey = 'C:\Keys\Garmin\developer_key.der'

Set-Location .\watch-app
New-Item -ItemType Directory -Force -Path .\bin | Out-Null
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -l 3 -w -y $developerKey -o .\bin\preview.prg
if ($LASTEXITCODE -ne 0) { throw 'Сборка для venu2s завершилась ошибкой.' }
& (Join-Path $sdkBin 'connectiq.bat')
```

Дождитесь открытия окна симулятора и загрузите `.prg` из того же терминала.

```powershell
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\preview.prg venu2s
```

### Проверка в симуляторе

`monkey.jungle` собирает релизную версию. Сборка `sim.jungle` использует ту же клавиатуру-сетку, мок-сервер `http://127.0.0.1:8787` и вымышленный токен. Используйте её только в симуляторе.

Ввод устроен как на кнопочном телефоне: одно касание добавляет всю группу букв (ABC, DEF, …), а сервер через `POST /decode` превращает группы в одну–три фразы на английском или польском. Долгое нажатие на клавишу открывает выбор точной буквы, например для имён. «Назад» или ⌫ стирает последнюю позицию, на пустой сетке «Назад» выходит. Нажмите **Готово** или верхнюю кнопку, листайте варианты свайпом и нажмите **Отправить**. Режим **Wyjaśnij krótko** отвечает короткими пунктами по-польски.

Клавиша с карандашом слева от набранного текста включает рукописный ввод, клавиша с сеткой возвращает клавиатуру; выбор запоминается. Пишите пальцем по одной букве в любом месте экрана. После паузы в одну секунду часы распознают букву и показывают самую вероятную; если не уверены, на сервер уходят две-три похожие буквы как одна позиция, и он выбирает по словам. Длинная прямая черта вправо ставит пробел, влево стирает. «Назад» стирает недописанную букву. Пункт меню **Обучить почерк** просит написать каждую букву a–z и хранит на часах три последних образца каждой. Встроенные шаблоны задаёт `tools/glyphs.mjs`: `node tools/glyphs.mjs build` пересобирает `resources/jsonData`, `node tools/glyphs.mjs eval` печатает точность, `node --test tools/glyphs.test.mjs` её проверяет.

Запустите мок-сервер в отдельном терминале из папки `watch-app`. Сценарии: `ok`, `long`, `empty`, `bad-json`, `slow`, `unauthorized`, `rate-limited`, `unavailable`, `timeout`, `stale-preset`. Мок `/decode` знает лишь несколько слов, например `why is the sky blue`.

```powershell
node .\tools\mock-server.mjs ok
```

Соберите и запустите сборку для симулятора. В симуляторе снимите отметку **Settings → Use Device HTTPS Requirements**, иначе запрос к мок-серверу по HTTP завершится кодом `-1001`.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\sim.jungle -d venu2s -y $developerKey -o .\bin\sim.prg
if ($LASTEXITCODE -ne 0) { throw 'sim.jungle build failed.' }
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\sim.prg venu2s
```

Модульные тесты Monkey C для проверки настроек, разбора ответов, клавиатуры и рукописного ввода запускаются в открытом симуляторе.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -y $developerKey -o .\bin\test.prg --unit-test
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\test.prg venu2s /t
```

Синхронизацию настроек с Garmin Connect Mobile, Bluetooth и ввод текста проверяйте на физических часах. [Connect IQ](https://developer.garmin.com/connect-iq/reference-guides/monkey-c-command-line-setup/)

## Установка на часы и развёртывание сервера

Из папки `watch-app/` соберите релиз для USB и подписанный пакет Connect IQ с настроенными выше SDK и ключом разработчика.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.prg
if ($LASTEXITCODE -ne 0) { throw 'Сборка PRG завершилась ошибкой.' }
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -e -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.iq
if ($LASTEXITCODE -ne 0) { throw 'Экспорт IQ завершился ошибкой.' }
```

1. Для проверки по USB подключите часы кабелем передачи данных, скопируйте `GarminAIChat.prg` в `GARMIN/APPS`, отключите часы и запустите «AI-чат». [Инструкция Garmin по USB-установке](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)
2. Перед установкой беты удалите USB-сборку с часов. В панели разработчика Connect IQ войдите под тем же аккаунтом Garmin, к которому привязаны Venu 2S. Загрузите `GarminAIChat.iq` с отметкой **Beta App** или обновите существующую бету. Откройте её из панели, установите на Venu 2S и синхронизируйте часы в Garmin Connect. [Панель Connect IQ](https://apps.garmin.com/developer/dashboard) · [Garmin Beta Apps](https://developer.garmin.com/connect-iq/core-topics/beta-apps/)
3. В Garmin Connect откройте **Ещё → Устройства Garmin → Venu 2S**, выберите «AI-чат» в списке приложений и откройте **Настройки**. Введите базовый адрес HTTPS и `DEVICE_TOKEN` с VPS. Сохраните, синхронизируйте часы и откройте приложение для загрузки пресетов. [Настройки Connect IQ в Garmin Connect](https://support.garmin.com/en-HK/?faq=SPo0TFvhQO04O36Y5TYRh5)

Команды Docker Compose и Caddy, смена токена, откат и чек-лист для часов описаны в [руководстве по развёртыванию](docs/DEPLOY.md).

Лицензия [MIT](LICENSE).
