[EN](README.md) | [RU](README.ru.md) | **PL**

# Czat AI dla Garmin Venu 2S

Prywatna aplikacja do krótkich pytań i odpowiedzi tekstowych na zegarku Garmin Venu 2S. Na zegarku będzie można wysłać gotowe pytanie jednym dotknięciem albo wpisać własny tekst, także z wybranym trybem odpowiedzi.

```text
Garmin Venu 2S (Monkey C)
    → Garmin Connect Mobile → HTTPS/JSON → NestJS na VPS → LLM API
```

W zegarku ustawia się adres HTTPS serwera proxy i osobny token urządzenia. Dostawcę LLM wybiera serwer. Klucze Gemini, Groq, OpenRouter i DeepSeek są przechowywane wyłącznie w środowisku serwera.

| Ścieżka | Przeznaczenie |
|---|---|
| `server/` | NestJS, npm, konfiguracja dostawców i presetów, testy, Docker |
| `watch-app/` | Aplikacja Connect IQ Watch App dla `venu2s`, Monkey C i zasoby |
| `docs/` | [Plan](docs/PLAN.md) i [kontrakt HTTP](docs/API.md) (po rosyjsku) |

Obecny szkielet zawiera dokumentację, szkielet NestJS w `server/` z lintem i testami w CI oraz minimalną aplikację na zegarek w `watch-app/`. Polecenia dla poszczególnych komponentów dotyczą wskazanych etapów planu.

## Windows i PowerShell

### Serwer

Serwer wymaga Node.js w wersji 24.15.0 lub nowszej z linii 24.x. Polecenia instalacji i sprawdzenia uruchom z katalogu głównego repozytorium. [Pobierz Node.js](https://nodejs.org/en/download)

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

`npm.cmd run lint` uruchamia oxlint z regułami uwzględniającymi typy oraz `prettier --check` bez poprawiania, `npm.cmd test` jednorazowo uruchamia testy jednostkowe Vitest (bez trybu obserwacji), `npm.cmd run test:e2e` uruchamia testy HTTP. CI wykonuje ten sam lint, testy i build przy każdym pushu do `main` i w pull requestach.

Do lokalnego uruchomienia uzupełnij `.env`: token urządzenia, kolejność dostawców `LLM_PROVIDER_ORDER` oraz model i klucz każdego dostawcy z tej listy. Przy błędzie konfiguracji serwer się nie uruchamia i podaje tylko nazwy zmiennych, bez ich wartości. Token z 32 losowych bajtów w Base64 URL-safe:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

```powershell
npm.cmd run start:dev
```

Sprawdź serwer z drugiego terminala. W `$token` wstaw wartość `DEVICE_TOKEN`. Ostatnie żądanie trafia do prawdziwego dostawcy i zużywa jego limit.

```powershell
$token = '<device-token>'
$auth = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/health'
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/presets' -Headers $auth
$body = [Text.Encoding]::UTF8.GetBytes('{"prompt":"Dlaczego niebo jest niebieskie?"}')
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/ask' -Method Post -Headers $auth `
    -ContentType 'application/json; charset=utf-8' -Body $body
```

### Connect IQ SDK i symulator

1. Zainstaluj [Connect IQ SDK Manager dla Windows](https://developer.garmin.com/connect-iq/sdk/). Zaloguj się na konto Garmin, zainstaluj SDK i ustaw je jako aktywne. Na karcie **Devices** pobierz **Venu 2S** (`venu2s`).
2. Zainstaluj w VS Code [rozszerzenie Monkey C od Garmin](https://marketplace.visualstudio.com/items?itemName=garmin.monkey-c) i wykonaj `Monkey C: Verify Installation`. Jeśli rozszerzenie nie znajduje Javy, zainstaluj JDK zgodne z SDK i wskaż jego ścieżkę w ustawieniach rozszerzenia.
3. W palecie poleceń wybierz `Monkey C: Generate a Developer Key`. Przechowuj klucz `.der` poza repozytorium i sprawdź ustawienie **Monkey C: Developer Key Path**. Zrób kopię zapasową klucza: każda kolejna kompilacja aplikacji musi być nim podpisana. [Przewodnik Garmin po konfiguracji SDK](https://developer.garmin.com/connect-iq/connect-iq-basics/getting-started/)
4. Otwórz folder `watch-app/` w VS Code, naciśnij **F5** i wybierz **Venu 2S**. [Pierwsza aplikacja i uruchamianie w symulatorze](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)

Aby zbudować aplikację i uruchomić symulator z katalogu głównego repozytorium bez VS Code, ustaw w `$developerKey` ścieżkę do swojego klucza.

```powershell
$sdkConfig = Join-Path $env:APPDATA 'Garmin\ConnectIQ\current-sdk.cfg'
$sdkRoot = (Get-Content -Raw -LiteralPath $sdkConfig).Trim()
$sdkBin = Join-Path $sdkRoot 'bin'
$developerKey = 'C:\Keys\Garmin\developer_key.der'

Set-Location .\watch-app
New-Item -ItemType Directory -Force -Path .\bin | Out-Null
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -y $developerKey -o .\bin\GarminAIChat.prg
if ($LASTEXITCODE -ne 0) { throw 'Kompilacja dla venu2s nie powiodła się.' }
& (Join-Path $sdkBin 'connectiq.bat')
```

Poczekaj na okno symulatora i załaduj `.prg` z tego samego terminala.

```powershell
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\GarminAIChat.prg venu2s
```

Aby sprawdzić komunikację sieciową, ustaw adres testowego proxy HTTPS i testowy token w edytorze ustawień aplikacji w symulatorze. Synchronizację z Garmin Connect Mobile i Bluetooth sprawdzaj na fizycznym zegarku. W symulatorze SDK 9.3.0 każde przesunięcie palcem wewnątrz `TextPicker` na `venu2s` kończy działanie aplikacji; przykład `Keyboard` z SDK zawiesza się tak samo, więc wprowadzanie tekstu testuj na zegarku. [Narzędzia wiersza poleceń Connect IQ](https://developer.garmin.com/connect-iq/reference-guides/monkey-c-command-line-setup/)

## Instalacja na zegarku i VPS

Instalacja przez USB (sideload) służy do sprawdzenia kompilacji na Venu 2S. Podłącz zegarek kablem do transmisji danych, skopiuj zbudowany `GarminAIChat.prg` do `GARMIN/APPS` w Eksploratorze plików i uruchom aplikację po odłączeniu. Aby edytować adres i token z telefonu, zainstaluj aplikację osobno jako prywatną betę Connect IQ: instalacja przez USB nie jest powiązana z edytorem ustawień sklepu. [Instrukcja Garmin dotycząca sideloadu](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/) · [FAQ Garmin o ustawieniach aplikacji](https://forums.garmin.com/developer/connect-iq/w/wiki/4/new-developer-faq#app-settings)

Serwer ma działać w Docker Compose na linuksowym VPS za reverse proxy HTTPS. Wybór adresu, wystawienie certyfikatu i test z telefonu należą do etapu 4 [planu](docs/PLAN.md).

Licencja: [MIT](LICENSE).
