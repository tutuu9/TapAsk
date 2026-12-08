import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class GarminAIChatApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        return [MainMenu.build(), new MainMenuDelegate()];
    }

    // Stage 3 resets loaded presets and the pending request here.
    function onSettingsChanged() as Void {
        WatchUi.requestUpdate();
    }
}
