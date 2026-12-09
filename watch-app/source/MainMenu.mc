import Toybox.Lang;
import Toybox.WatchUi;

// Ready questions and modes from the server, then own question, handwriting
// training, reload and device info.
module MainMenu {
    function build(presets as Array<Preset>) as WatchUi.Menu2 {
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.AppName });
        for (var i = 0; i < presets.size(); i++) {
            var preset = presets[i];
            var subtitle = preset.isMode ? Rez.Strings.SubTextInput : preset.prompt;
            menu.addItem(new WatchUi.MenuItem(preset.label, subtitle, i, null));
        }
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuOwnQuestion, Rez.Strings.SubTextInput, :own, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuTrain, Rez.Strings.SubTrain, :train, null));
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
        } else if (id == :train) {
            _controller.trainHandwriting();
        } else if (id == :refresh) {
            _controller.restart();
        } else if (id == :info) {
            _controller.showInfo();
        }
    }
}
