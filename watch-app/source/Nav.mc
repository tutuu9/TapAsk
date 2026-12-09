import Toybox.Lang;
import Toybox.WatchUi;

// Keeps count of the views pushed above the root so the stack can be reset
// when the settings change. Every push and pop of app views goes through here.
module Nav {
    var depth as Number = 0;

    function push(view as WatchUi.Views, delegate as WatchUi.InputDelegates or Null, transition as WatchUi.SlideType) as Void {
        WatchUi.pushView(view, delegate, transition);
        depth += 1;
    }

    function pop() as Void {
        if (depth > 0) {
            depth -= 1;
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
    }

    // Pops without an animation, before another view replaces the new top.
    function popImmediate() as Void {
        if (depth > 0) {
            depth -= 1;
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        }
    }

    function replaceTop(view as WatchUi.Views, delegate as WatchUi.InputDelegates or Null) as Void {
        WatchUi.switchToView(view, delegate, WatchUi.SLIDE_IMMEDIATE);
    }

    function setRoot(view as WatchUi.Views, delegate as WatchUi.InputDelegates or Null) as Void {
        while (depth > 0) {
            depth -= 1;
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        }
        WatchUi.switchToView(view, delegate, WatchUi.SLIDE_IMMEDIATE);
    }
}
