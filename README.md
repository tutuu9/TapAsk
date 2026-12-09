**EN** | [RU](README.ru.md) | [PL](README.pl.md)

# AI chat for Garmin Venu 2S

A personal app for short text questions and answers on a Garmin Venu 2S. On the watch you will be able to send a ready-made question with one tap or type your own text, optionally with a chosen answer mode.

```text
Garmin Venu 2S (Monkey C)
    → Garmin Connect Mobile → HTTPS/JSON → NestJS on a VPS → LLM API
```

The watch is configured with the proxy's HTTPS URL and a separate device token. The server picks the LLM provider. Gemini, Groq, OpenRouter and DeepSeek keys live only in the server environment.

| Path | Purpose |
|---|---|
| `server/` | NestJS, npm, provider and preset configuration, tests, Docker |
| `watch-app/` | Connect IQ Watch App for `venu2s`, Monkey C and resources |
| `docs/` | [Plan](docs/PLAN.md) and [HTTP contract](docs/API.md) (in Russian) |

The server (stage 2) serves `/health`, `/presets`, `/ask` and `/decode` and was checked with a real provider. The watch app (stage 3) loads questions from the server, sends ready questions, modes and own text, and shows the answer or a clear error; it was checked in the simulator against a mock server. VPS deployment and installing on the watch belong to stage 4 of the [plan](docs/PLAN.md).

## Windows and PowerShell

### Server

The server needs Node.js 24.15.0 or newer in the 24.x line. Run the install and check commands from the repository root. [Download Node.js](https://nodejs.org/en/download)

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

`npm.cmd run lint` runs oxlint with type-aware rules and `prettier --check` without fixing, `npm.cmd test` runs Vitest unit tests once (no watch mode), `npm.cmd run test:e2e` runs the HTTP tests. CI runs the same lint, tests and build on every push to `main` and on pull requests.

For a local run, fill in `.env`: the device token, the provider order `LLM_PROVIDER_ORDER`, and a model and key for each provider in that list. On a configuration error the server does not start and names only the variables, never their values. A token of 32 random bytes in URL-safe Base64:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

```powershell
npm.cmd run start:dev
```

Check the server from a second terminal. Put the `DEVICE_TOKEN` value into `$token`. The last request calls the real provider and uses its quota.

```powershell
$token = '<device-token>'
$auth = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/health'
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/presets' -Headers $auth
$body = [Text.Encoding]::UTF8.GetBytes('{"prompt":"Why is the sky blue?"}')
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/ask' -Method Post -Headers $auth `
    -ContentType 'application/json; charset=utf-8' -Body $body
```

### Connect IQ SDK and simulator

1. Install the [Connect IQ SDK Manager for Windows](https://developer.garmin.com/connect-iq/sdk/). Sign in with a Garmin account, install an SDK and make it active. On the **Devices** tab download **Venu 2S** (`venu2s`).
2. Install the [Monkey C extension by Garmin](https://marketplace.visualstudio.com/items?itemName=garmin.monkey-c) in VS Code and run `Monkey C: Verify Installation`. If the extension cannot find Java, install a JDK compatible with the SDK and set its path in the extension settings.
3. In the command palette run `Monkey C: Generate a Developer Key`. Keep the `.der` key outside the repository and check the **Monkey C: Developer Key Path** setting. Back the key up: every later build of the app must be signed with it. [Garmin SDK setup guide](https://developer.garmin.com/connect-iq/connect-iq-basics/getting-started/)
4. Open the `watch-app/` folder in VS Code, press **F5** and choose **Venu 2S**. [First app and running it in the simulator](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)

To build and start the simulator from the repository root without VS Code, set `$developerKey` to your key path.

```powershell
$sdkConfig = Join-Path $env:APPDATA 'Garmin\ConnectIQ\current-sdk.cfg'
$sdkRoot = (Get-Content -Raw -LiteralPath $sdkConfig).Trim()
$sdkBin = Join-Path $sdkRoot 'bin'
$developerKey = 'C:\Keys\Garmin\developer_key.der'

Set-Location .\watch-app
New-Item -ItemType Directory -Force -Path .\bin | Out-Null
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -l 3 -w -y $developerKey -o .\bin\preview.prg
if ($LASTEXITCODE -ne 0) { throw 'The venu2s build failed.' }
& (Join-Path $sdkBin 'connectiq.bat')
```

Wait for the simulator window, then load the `.prg` from the same terminal.

```powershell
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\preview.prg venu2s
```

### Checking in the simulator

`monkey.jungle` builds the release version. `sim.jungle` uses the same keypad with a mock server at `http://127.0.0.1:8787` and a made-up token. Use that build only in the simulator.

Typing uses a phone-style keypad: one tap adds the whole letter group (ABC, DEF, …), and the server's `POST /decode` turns the groups into up to three English or Polish phrases. Hold a key to pick one exact letter, for names. Back or the ⌫ key deletes the last position and leaves an empty keypad. Tap **Done** or press the top button, swipe through the suggestions and tap **Send**. Open **Wyjaśnij krótko** for a short answer in Polish bullet points.

The pen key left of the typed text switches to handwriting, and the grid key switches back; the app remembers the choice. Write one letter at a time with a finger anywhere on the screen. After a one-second pause the watch recognizes it and shows the most likely letter; two or three similar letters go to the server as one position, and it picks by the words. A long straight stroke to the right adds a space, to the left deletes. Back clears an unfinished letter. **Teach handwriting** in the menu asks for each letter a–z once and stores the three newest samples per letter on the watch. The built-in templates come from `tools/glyphs.mjs`: `node tools/glyphs.mjs build` regenerates `resources/jsonData`, `node tools/glyphs.mjs eval` prints the accuracy and `node --test tools/glyphs.test.mjs` checks it.

Start the mock server in a separate terminal from the `watch-app` folder. Scenarios: `ok`, `long`, `empty`, `bad-json`, `slow`, `unauthorized`, `rate-limited`, `unavailable`, `timeout`, `stale-preset`. The mock `/decode` knows only a few words, such as `why is the sky blue`.

```powershell
node .\tools\mock-server.mjs ok
```

Build and run the simulator build. In the simulator, untick **Settings → Use Device HTTPS Requirements**, otherwise the plain-HTTP request to the mock server ends with code `-1001`.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\sim.jungle -d venu2s -y $developerKey -o .\bin\sim.prg
if ($LASTEXITCODE -ne 0) { throw 'sim.jungle build failed.' }
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\sim.prg venu2s
```

Monkey C unit tests for the settings checks, response parsing, keypad and handwriting run in an open simulator.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -y $developerKey -o .\bin\test.prg --unit-test
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\test.prg venu2s /t
```

Check settings sync with Garmin Connect Mobile, Bluetooth and text input on the physical watch. [Connect IQ](https://developer.garmin.com/connect-iq/reference-guides/monkey-c-command-line-setup/)

## Installing on the watch and deploying the server

From `watch-app/`, use the SDK and developer key configured above to build the USB release and the signed Connect IQ package.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.prg
if ($LASTEXITCODE -ne 0) { throw 'USB release build failed.' }
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -e -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.iq
if ($LASTEXITCODE -ne 0) { throw 'Connect IQ export failed.' }
```

1. For the USB check, connect the watch with a data cable, copy `GarminAIChat.prg` to `GARMIN/APPS`, disconnect and open AI Chat. [Garmin sideloading guide](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)
2. Remove the USB build before installing the beta. In the Connect IQ Developer Dashboard, use the Garmin account paired with your Venu 2S. Upload `GarminAIChat.iq` with **Beta App** selected, or update your existing beta. Open it from the dashboard, install it on the Venu 2S and sync the watch with Garmin Connect. [Connect IQ Developer Dashboard](https://apps.garmin.com/developer/dashboard) · [Garmin Beta Apps](https://developer.garmin.com/connect-iq/core-topics/beta-apps/)
3. In Garmin Connect, open **More → Garmin Devices → Venu 2S**, find AI Chat in the app list and open **Settings**. Enter the server's base HTTPS URL and the `DEVICE_TOKEN` from the VPS. Save, sync the watch and open the app to load the presets. [Connect IQ settings in Garmin Connect](https://support.garmin.com/en-HK/?faq=SPo0TFvhQO04O36Y5TYRh5)

For Docker Compose, Caddy HTTPS, token rotation, rollback and the watch checklist, see the [deployment guide](docs/DEPLOY.md) in Russian.

License: [MIT](LICENSE).
