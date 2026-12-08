import Toybox.Lang;
import Toybox.WatchUi;

// Screen state and flow: settings, preset list, input, request and result.
// Network access stays in ApiClient; views only draw what they are given.
class ChatController {
    // Server limit for the question text (docs/API.md).
    const MAX_PROMPT_LENGTH = 400;

    private var _client as ApiClient;
    private var _config as ServerConfig or Null = null;
    private var _presets as Array<Preset> = [] as Array<Preset>;
    private var _loading as LoadingView or Null = null;
    private var _inputSession as Number = 0;
    private var _inputPresetId as String or Null = null;
    private var _inputTitle as String = "";
    private var _lastPrompt as String = "";
    private var _lastPresetId as String or Null = null;
    private var _lastTitle as String = "";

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
        _inputSession += 1;
        _presets = [] as Array<Preset>;
        _loading = null;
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
            Nav.setRoot(MainMenu.build(presets, TextInput.isAvailable()), new MainMenuDelegate(self));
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
            send(preset.prompt, preset.id, preset.label, true);
        }
    }

    function askOwnQuestion() as Void {
        openInput(null, Res.text(Rez.Strings.TitleAnswer));
    }

    function showInfo() as Void {
        var view = new ScrollTextView(Res.text(Rez.Strings.InfoTitle), DeviceInfo.describe());
        Nav.push(view, new ScrollTextDelegate(view, null), WatchUi.SLIDE_LEFT);
    }

    // The loading view goes under the picker, so it shows when the picker closes.
    private function openInput(presetId as String or Null, title as String) as Void {
        if (!TextInput.isAvailable() || _config == null) {
            return;
        }
        _inputSession += 1;
        _inputPresetId = presetId;
        _inputTitle = title;
        var loading = new LoadingView(Res.text(Rez.Strings.WaitingInput), title, false);
        _loading = loading;
        Nav.push(loading, new LoadingDelegate(method(:cancel)), WatchUi.SLIDE_LEFT);
        TextInput.open(new QuestionInputDelegate(self, _inputSession));
    }

    // Called from the picker delegate. The picker is still on top here, so
    // view changes are deferred through the loading view.
    function onInput(session as Number, text as String or Null) as Void {
        TextInput.closed();
        var loading = _loading;
        if (session != _inputSession || loading == null) {
            return;
        }
        var prompt = text == null ? "" : TextUtil.trim(text);
        if (prompt.length() == 0) {
            loading.runSoon(method(:cancel));
        } else if (prompt.length() > MAX_PROMPT_LENGTH) {
            loading.runSoon(method(:showTooLong));
        } else {
            send(prompt, _inputPresetId, _inputTitle, false);
        }
    }

    function showTooLong() as Void {
        _loading = null;
        var screen = errorScreen(:tooLong, 0, null, null);
        Nav.replaceTop(screen[0], screen[1]);
    }

    // Starts POST /ask, pushing a loading view or reusing the one on top.
    private function send(prompt as String, presetId as String or Null, title as String, pushLoading as Boolean) as Void {
        var config = _config;
        if (config == null) {
            return;
        }
        _lastPrompt = prompt;
        _lastPresetId = presetId;
        _lastTitle = title;
        var status = Res.text(Rez.Strings.Sending);
        var loading = _loading;
        if (pushLoading || loading == null) {
            loading = new LoadingView(status, prompt, true);
            _loading = loading;
            Nav.push(loading, new LoadingDelegate(method(:cancel)), WatchUi.SLIDE_LEFT);
        } else {
            loading.setStatus(status, prompt, true);
        }
        _client.ask(config, prompt, presetId, method(:onAnswer));
    }

    // Retry from an error view on top of the menu.
    function retry() as Void {
        var config = _config;
        if (config == null) {
            restart();
            return;
        }
        var loading = new LoadingView(Res.text(Rez.Strings.Sending), _lastPrompt, true);
        _loading = loading;
        Nav.replaceTop(loading, new LoadingDelegate(method(:cancel)));
        _client.ask(config, _lastPrompt, _lastPresetId, method(:onAnswer));
    }

    // Back on the loading view: late responses are ignored.
    function cancel() as Void {
        _client.cancel();
        _inputSession += 1;
        _loading = null;
        Nav.pop();
    }

    function onAnswer(result as ApiResult) as Void {
        _loading = null;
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

class QuestionInputDelegate extends WatchUi.TextPickerDelegate {
    private var _controller as ChatController;
    private var _session as Number;

    function initialize(controller as ChatController, session as Number) {
        TextPickerDelegate.initialize();
        _controller = controller;
        _session = session;
    }

    function onTextEntered(text as String, changed as Boolean) as Boolean {
        _controller.onInput(_session, text);
        return true;
    }

    function onCancel() as Boolean {
        _controller.onInput(_session, null);
        return true;
    }
}
