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

Текущий каркас содержит документацию, каркас NestJS в `server/` с lint и тестами в CI и минимальное приложение для часов в `watch-app/`. Команды для компонентов проекта относятся к указанным этапам плана.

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
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -y $developerKey -o .\bin\GarminAIChat.prg
if ($LASTEXITCODE -ne 0) { throw 'Сборка для venu2s завершилась ошибкой.' }
& (Join-Path $sdkBin 'connectiq.bat')
```

Дождитесь открытия окна симулятора и загрузите `.prg` из того же терминала.

```powershell
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\GarminAIChat.prg venu2s
```

Для проверки сети задайте адрес тестового HTTPS-прокси и тестовый токен в редакторе настроек приложения симулятора. Синхронизацию с Garmin Connect Mobile и работу через Bluetooth проверяйте на физических часах. В симуляторе SDK 9.3.0 любой свайп внутри `TextPicker` для `venu2s` завершает приложение, так же падает пример `Keyboard` из SDK. Ввод текста проверяйте на часах. [Командные инструменты Connect IQ](https://developer.garmin.com/connect-iq/reference-guides/monkey-c-command-line-setup/)

## Установка на часы и VPS

USB-sideload служит для проверки сборки на Venu 2S. Подключите часы кабелем передачи данных, скопируйте собранный `GarminAIChat.prg` в `GARMIN/APPS` через Проводник и запустите приложение после отключения. Для настройки URL и токена с телефона используйте отдельную установку через закрытую бету Connect IQ. У USB-установки отсутствует привязка к редактору настроек магазина. [Инструкция Garmin по sideload](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) · [FAQ Garmin об app settings](https://forums.garmin.com/developer/connect-iq/w/wiki/4/new-developer-faq#app-settings)

Сервер планируется развернуть через Docker Compose на Linux VPS за HTTPS-прокси. Выбор адреса, выпуск сертификата и проверка с телефона входят в этап 4 [плана](docs/PLAN.md).

Лицензия [MIT](LICENSE).
