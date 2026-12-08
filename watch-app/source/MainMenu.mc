import Toybox.Lang;
import Toybox.WatchUi;

// Ready questions and modes from the server, then own question, reload and
// device info. Modes and own question need text input.
module MainMenu {
    function build(presets as Array<Preset>, canType as Boolean) as WatchUi.Menu2 {
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.AppName });
        var shown = 0;
        for (var i = 0; i < presets.size(); i++) {
            var preset = presets[i];
            if (!preset.isMode) {
                menu.addItem(new WatchUi.MenuItem(preset.label, preset.prompt, i, null));
                shown += 1;
            } else if (canType) {
                menu.addItem(new WatchUi.MenuItem(preset.label, Rez.Strings.SubTextInput, i, null));
                shown += 1;
            }
        }
        if (canType) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuOwnQuestion, Rez.Strings.SubTextInput, :own, null));
        } else if (shown == 0) {
            menu.addItem(new WatchUi.MenuItem(Rez.Strings.NoQuestions, Rez.Strings.NoQuestionsSub, :none, null));
        }
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuRefresh, null, :refresh, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuInfo, null, :info, null));
        return menu;
    }
}

// Back on the menu keeps the default behaviour and closes the app.
class MainMenuDelegate extends WatchUi.Menu2InputDelegate {
    private var _controller as ChatController;

    function initialize(controller as ChatController) {
        Menu2InputDelegate.initialize();
        _controller = controller;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id instanceof Number) {
            _controller.selectPreset(id as Number);
        } else if (id == :own) {
            _controller.askOwnQuestion();
        } else if (id == :refresh) {
            _controller.restart();
        } else if (id == :info) {
            _controller.showInfo();
        }
    }
}
