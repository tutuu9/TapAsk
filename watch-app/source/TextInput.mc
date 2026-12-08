import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

// Text entry for modes and own questions. Release builds use the system
// TextPicker when the device has one. Simulator builds swap this module with
// excludeAnnotations: sim.jungle enters a fixed question, because the SDK
// 9.3.0 simulator crashes inside TextPicker on venu2s; sim-no-input.jungle
// acts as a device without TextPicker.
(:realInput)
module TextInput {
    function isAvailable() as Boolean {
        return WatchUi has :TextPicker;
    }

    function open(delegate as WatchUi.TextPickerDelegate) as Void {
        Nav.push(new WatchUi.TextPicker(""), delegate, WatchUi.SLIDE_UP);
    }

    // The picker closes itself after it reports a result.
    function closed() as Void {
        Nav.forget();
    }
}

(:fakeInput)
module TextInput {
    const SAMPLE = "Почему небо голубое?";

    var pending as WatchUi.TextPickerDelegate or Null = null;
    var timer as Timer.Timer or Null = null;

    function isAvailable() as Boolean {
        return true;
    }

    function open(delegate as WatchUi.TextPickerDelegate) as Void {
        pending = delegate;
        var t = new Timer.Timer();
        timer = t;
        t.start(new Lang.Method(TextInput, :deliver), 500, false);
    }

    function deliver() as Void {
        var delegate = pending;
        pending = null;
        if (delegate != null) {
            delegate.onTextEntered(SAMPLE, true);
        }
    }

    function closed() as Void {
    }
}

(:noInput)
module TextInput {
    function isAvailable() as Boolean {
        return false;
    }

    function open(delegate as WatchUi.TextPickerDelegate) as Void {
    }

    function closed() as Void {
    }
}
