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

Serwer (etap 2) obsługuje `/health`, `/presets`, `/ask` i `/decode` i został sprawdzony z prawdziwym dostawcą. Aplikacja na zegarek (etap 3) pobiera pytania z serwera, wysyła gotowe pytania, tryby i własny tekst oraz pokazuje odpowiedź lub zrozumiały błąd; sprawdzono ją w symulatorze z serwerem testowym. Wdrożenie na VPS i instalacja na zegarku należą do etapu 4 [planu](docs/PLAN.md).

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
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -l 3 -w -y $developerKey -o .\bin\preview.prg
if ($LASTEXITCODE -ne 0) { throw 'Kompilacja dla venu2s nie powiodła się.' }
& (Join-Path $sdkBin 'connectiq.bat')
```

Poczekaj na okno symulatora i załaduj `.prg` z tego samego terminala.

```powershell
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\preview.prg venu2s
```

### Sprawdzanie w symulatorze

`monkey.jungle` buduje wersję wydania. Wersja `sim.jungle` korzysta z tej samej klawiatury ekranowej, serwera testowego `http://127.0.0.1:8787` i wymyślonego tokenu. Używaj jej tylko w symulatorze.

Pisze się jak na klawiaturze telefonu: jedno dotknięcie dodaje całą grupę liter (ABC, DEF, …), a serwer przez `POST /decode` zamienia grupy na jedną do trzech fraz po angielsku lub polsku. Przytrzymanie klawisza otwiera wybór dokładnej litery, np. do imion. „Wstecz” lub ⌫ usuwa ostatnią pozycję, a na pustej siatce „Wstecz” zamyka klawiaturę. Naciśnij **Done** lub górny przycisk, przesuń palcem między propozycjami i naciśnij **Send**. Tryb **Wyjaśnij krótko** odpowiada krótkimi punktami po polsku.

Klawisz z ołówkiem po lewej stronie wpisanego tekstu włącza pisanie odręczne, a klawisz z siatką przywraca klawiaturę; wybór jest zapamiętywany. Pisz palcem po jednej literze w dowolnym miejscu ekranu. Po sekundzie przerwy zegarek rozpoznaje literę i pokazuje najbardziej prawdopodobną; gdy nie jest pewny, dwie lub trzy podobne litery trafiają na serwer jako jedna pozycja, a on wybiera według słów. Długa prosta kreska w prawo dodaje spację, w lewo usuwa. „Wstecz” usuwa niedokończoną literę. Pozycja menu **Teach handwriting** prosi o każdą literę a–z i przechowuje na zegarku trzy najnowsze próbki każdej. Wbudowane wzorce pochodzą z `tools/glyphs.mjs`: `node tools/glyphs.mjs build` odtwarza `resources/jsonData`, `node tools/glyphs.mjs eval` pokazuje dokładność, a `node --test tools/glyphs.test.mjs` ją sprawdza.

Uruchom serwer testowy w osobnym terminalu z folderu `watch-app`. Scenariusze: `ok`, `long`, `empty`, `bad-json`, `slow`, `unauthorized`, `rate-limited`, `unavailable`, `timeout`, `stale-preset`.

```powershell
node .\tools\mock-server.mjs ok
```

Zbuduj i uruchom kompilację dla symulatora. W symulatorze odznacz **Settings → Use Device HTTPS Requirements**, inaczej żądanie HTTP do serwera testowego zakończy się kodem `-1001`.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\sim.jungle -d venu2s -y $developerKey -o .\bin\sim.prg
if ($LASTEXITCODE -ne 0) { throw 'sim.jungle build failed.' }
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\sim.prg venu2s
```

Testy jednostkowe Monkey C dla sprawdzania ustawień, odczytu odpowiedzi, klawiatury i pisma odręcznego uruchamia się w otwartym symulatorze.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -y $developerKey -o .\bin\test.prg --unit-test
& (Join-Path $sdkBin 'monkeydo.bat') .\bin\test.prg venu2s /t
```

Synchronizację ustawień z Garmin Connect Mobile, Bluetooth i wprowadzanie tekstu sprawdzaj na fizycznym zegarku. [Connect IQ](https://developer.garmin.com/connect-iq/reference-guides/monkey-c-command-line-setup/)

## Instalacja na zegarku i wdrożenie serwera

W folderze `watch-app/` zbuduj wersję do instalacji przez USB i podpisany pakiet Connect IQ. Użyj SDK i klucza deweloperskiego skonfigurowanych powyżej.

```powershell
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -d venu2s -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.prg
if ($LASTEXITCODE -ne 0) { throw 'Kompilacja PRG nie powiodła się.' }
& (Join-Path $sdkBin 'monkeyc.bat') -f .\monkey.jungle -e -l 3 -w -r -y $developerKey -o .\bin\GarminAIChat.iq
if ($LASTEXITCODE -ne 0) { throw 'Eksport IQ nie powiódł się.' }
```

1. Aby sprawdzić instalację przez USB, podłącz zegarek kablem do transmisji danych, skopiuj `GarminAIChat.prg` do `GARMIN/APPS`, odłącz zegarek i uruchom AI Chat. [Instrukcja instalacji przez USB](https://developer.garmin.com/connect-iq/connect-iq-basics/your-first-app/)
2. Przed instalacją bety usuń z zegarka wersję wgraną przez USB. Zaloguj się do panelu dewelopera Connect IQ na konto Garmin, z którym sparowano Venu 2S. Prześlij `GarminAIChat.iq` z zaznaczoną opcją **Beta App** lub zaktualizuj istniejącą betę. Otwórz ją z panelu, zainstaluj na Venu 2S i zsynchronizuj zegarek w Garmin Connect. [Panel Connect IQ](https://apps.garmin.com/developer/dashboard) · [Garmin Beta Apps](https://developer.garmin.com/connect-iq/core-topics/beta-apps/)
3. W Garmin Connect otwórz **Więcej → Urządzenia Garmin → Venu 2S**, znajdź AI Chat na liście aplikacji i otwórz **Ustawienia**. Wpisz bazowy adres HTTPS i `DEVICE_TOKEN` z VPS. Zapisz ustawienia, zsynchronizuj zegarek i uruchom aplikację, aby pobrać gotowe pytania. [Ustawienia Connect IQ w Garmin Connect](https://support.garmin.com/en-HK/?faq=SPo0TFvhQO04O36Y5TYRh5)

[Instrukcja wdrożenia](docs/DEPLOY.md) w języku rosyjskim zawiera polecenia Docker Compose i Caddy, procedurę zmiany tokena i przywracania poprzedniej wersji oraz listę testów na zegarku.

Licencja: [MIT](LICENSE).
