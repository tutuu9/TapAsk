import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

// Screen state and flow: settings, preset list, keypad or handwriting input,
// decoding, confirmation, request and result.
// Network access stays in ApiClient; views only draw what they are given.
class ChatController {
    private var _client as ApiClient;
    private var _config as ServerConfig or Null = null;
    private var _presets as Array<Preset> = [] as Array<Preset>;
    private var _inputPresetId as String or Null = null;
    private var _inputTitle as String = "";
    private var _lastPrompt as String = "";
    private var _lastPresetId as String or Null = null;
    private var _lastTitle as String = "";
    private var _lastSlots as Array<String> = [] as Array<String>;
    private var _inputBuffer as SlotBuffer = new SlotBuffer();
    private var _inputHeading as String = "";
    // Application.Storage key for the last input mode, "grid" or "ink".
    const INPUT_MODE_KEY = "inputMode";

    function initialize() {
        _client = new ApiClient();
    }

    // The settings problem, or the loading screen while presets are fetched.
    function initialView() as [WatchUi.Views, WatchUi.InputDelegates] {
        var settings = AppSettings.read();
        if (settings instanceof ServerConfig) {
            _config = settings;
            _client.fetchPresets(settings, method(:onPresets));
            return [new LoadingView(Res.text(Rez.Strings.LoadingPresets), "", false), new LoadingDelegate(null)];
        }
        _config = null;
        return errorScreen(settings as Symbol, 0, method(:restart), Rez.Strings.HintRecheck);
    }

    // Settings changed or the user asked to reload: drop the presets and any
    // request in flight, then start over from the root view.
    function restart() as Void {
        _client.cancel();
        _presets = [] as Array<Preset>;
        var screen = initialView();
        Nav.setRoot(screen[0], screen[1]);
    }

    function stop() as Void {
        _client.cancel();
    }

    function onPresets(result as ApiResult) as Void {
        var presets = result.presets;
        if (presets != null) {
            _presets = presets;
            Nav.setRoot(MainMenu.build(presets), new MainMenuDelegate(self));
            return;
        }
        var kind = result.errorKind();
        var hint = Messages.needsSettings(kind) ? Rez.Strings.HintRecheck : Rez.Strings.HintRetry;
        var screen = errorScreen(kind, result.code, method(:restart), hint);
        Nav.setRoot(screen[0], screen[1]);
    }

    function selectPreset(index as Number) as Void {
        if (index < 0 || index >= _presets.size()) {
            return;
        }
        var preset = _presets[index];
        if (preset.isMode) {
            openInput(preset.id, preset.label);
        } else {
            send(preset.prompt, preset.id, preset.label, false);
        }
    }

    function askOwnQuestion() as Void {
        openInput(null, Res.text(Rez.Strings.TitleAnswer));
    }

    function showInfo() as Void {
        var view = new ScrollTextView(Res.text(Rez.Strings.InfoTitle), DeviceInfo.describe());
        Nav.push(view, new ScrollTextDelegate(view, null), WatchUi.SLIDE_LEFT);
    }

    private function openInput(presetId as String or Null, title as String) as Void {
        if (_config == null) {
            return;
        }
        _inputPresetId = presetId;
        _inputTitle = title;
        _inputBuffer = new SlotBuffer();
        _inputHeading = presetId == null ? Res.text(Rez.Strings.MenuOwnQuestion) : title;
        var screen = inputScreen("ink".equals(Application.Storage.getValue(INPUT_MODE_KEY)));
        Nav.push(screen[0], screen[1], WatchUi.SLIDE_UP);
    }

    // The keypad and handwriting share the typed positions; the choice is
    // kept for the next question.
    function switchInput() as Void {
        var toInk = !"ink".equals(Application.Storage.getValue(INPUT_MODE_KEY));
        Application.Storage.setValue(INPUT_MODE_KEY, toInk ? "ink" : "grid");
        var screen = inputScreen(toInk);
        Nav.replaceTop(screen[0], screen[1]);
    }

    private function inputScreen(ink as Boolean) as [WatchUi.Views, WatchUi.InputDelegates] {
        if (ink) {
            var pad = new InkPad();
            var inkView = new InkView(_inputHeading, _inputBuffer, pad);
            var recognizer = new GlyphRecognizer(true);
            return [inkView, new InkDelegate(inkView, _inputBuffer, pad, recognizer, method(:submitSlots), method(:switchInput))];
        }
        var view = new GridView(_inputHeading, _inputBuffer);
        return [view, new GridDelegate(view, _inputBuffer, method(:submitSlots), method(:switchInput))];
    }

    function trainHandwriting() as Void {
        var pad = new InkPad();
        var view = new GlyphTrainView(pad);
        Nav.push(view, new GlyphTrainDelegate(view, pad), WatchUi.SLIDE_LEFT);
    }

    // Keypad positions go to POST /decode; the keypad stays below for edits.
    function submitSlots(slots as Array<String>) as Void {
        _lastSlots = slots.slice(0, null) as Array<String>;
        decode(false);
    }

    function retryDecode() as Void {
        decode(true);
    }

    private function decode(replaceTop as Boolean) as Void {
        var config = _config;
        if (config == null) {
            return;
        }
        var loading = new LoadingView(Res.text(Rez.Strings.Decoding), "", true);
        var delegate = new LoadingDelegate(method(:cancel));
        if (replaceTop) {
            Nav.replaceTop(loading, delegate);
        } else {
            Nav.push(loading, delegate, WatchUi.SLIDE_LEFT);
        }
        _client.decode(config, _lastSlots, method(:onDecoded));
    }

    function onDecoded(result as ApiResult) as Void {
        var candidates = result.candidates;
        if (candidates != null) {
            var view = new ConfirmView(candidates);
            Nav.replaceTop(view, new ConfirmDelegate(view, method(:submitInput)));
            return;
        }
        var kind = result.errorKind();
        var screen = Messages.needsSettings(kind)
            ? errorScreen(kind, result.code, method(:restart), Rez.Strings.HintRecheck)
            : errorScreen(kind, result.code, method(:retryDecode), Rez.Strings.HintRetry);
        Nav.replaceTop(screen[0], screen[1]);
    }

    // The confirmed text replaces the keypad, so Back from the answer
    // returns to the menu.
    function submitInput(prompt as String) as Void {
        Nav.popImmediate();
        send(prompt, _inputPresetId, _inputTitle, true);
    }

    private function send(prompt as String, presetId as String or Null, title as String, replaceTop as Boolean) as Void {
        var config = _config;
        if (config == null) {
            return;
        }
        _lastPrompt = prompt;
        _lastPresetId = presetId;
        _lastTitle = title;
        var loading = new LoadingView(Res.text(Rez.Strings.Sending), prompt, true);
        var delegate = new LoadingDelegate(method(:cancel));
        if (replaceTop) {
            Nav.replaceTop(loading, delegate);
        } else {
            Nav.push(loading, delegate, WatchUi.SLIDE_LEFT);
        }
        _client.ask(config, prompt, presetId, method(:onAnswer));
    }

    // Retry from an error view on top of the menu.
    function retry() as Void {
        send(_lastPrompt, _lastPresetId, _lastTitle, true);
    }

    // Back on the loading view: late responses are ignored.
    function cancel() as Void {
        _client.cancel();
        Nav.pop();
    }

    function onAnswer(result as ApiResult) as Void {
        var answer = result.answer;
        if (answer != null) {
            var view = new ScrollTextView(_lastTitle, answer);
            Nav.replaceTop(view, new ScrollTextDelegate(view, null));
            return;
        }
        var kind = result.errorKind();
        if (kind == :invalidPreset) {
            reloadPresets();
            return;
        }
        var screen = Messages.needsSettings(kind)
            ? errorScreen(kind, result.code, method(:restart), Rez.Strings.HintRecheck)
            : errorScreen(kind, result.code, method(:retry), Rez.Strings.HintRetry);
        Nav.replaceTop(screen[0], screen[1]);
    }

    // The server changed its presets: show that and load the new list.
    private function reloadPresets() as Void {
        var config = _config;
        if (config == null) {
            restart();
            return;
        }
        _presets = [] as Array<Preset>;
        Nav.setRoot(new LoadingView(Res.text(Rez.Strings.ReloadingPresets), "", false), new LoadingDelegate(null));
        _client.fetchPresets(config, method(:onPresets));
    }

    private function errorScreen(kind as Symbol, code as Number, action as Null or Method() as Void, hint as ResourceId or Null) as [WatchUi.Views, WatchUi.InputDelegates] {
        var view = new ScrollTextView(Res.text(Rez.Strings.TitleError), Messages.error(kind, code, action == null ? null : hint));
        return [view, new ScrollTextDelegate(view, action)];
    }
}
