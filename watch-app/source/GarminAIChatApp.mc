import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class GarminAIChatApp extends Application.AppBase {
    private var _controller as ChatController or Null = null;

    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] {
        var controller = new ChatController();
        _controller = controller;
        return controller.initialView();
    }

    // New URL or token: drop presets and the request in flight, start over.
    function onSettingsChanged() as Void {
        var controller = _controller;
        if (controller != null) {
            controller.restart();
        }
    }

    function onStop(state as Dictionary?) as Void {
        var controller = _controller;
        if (controller != null) {
            controller.stop();
        }
    }
}
