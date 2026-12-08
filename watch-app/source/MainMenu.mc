import Toybox.Lang;
import Toybox.WatchUi;

module MainMenu {
    function build() as WatchUi.Menu2 {
        var menu = new WatchUi.Menu2({ :title => Rez.Strings.AppName });
        var inputSublabel = (WatchUi has :TextPicker) ? null : Rez.Strings.Unavailable;
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuInput, inputSublabel, :input, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuWrap, null, :wrap, null));
        menu.addItem(new WatchUi.MenuItem(Rez.Strings.MenuInfo, null, :info, null));
        return menu;
    }
}

// Back on the top-level menu uses the default behaviour and closes the app.
class MainMenuDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :input) {
            startInputCheck();
        } else if (id == :wrap) {
            pushText(Rez.Strings.WrapTitle, SampleText.LONG_RU);
        } else if (id == :info) {
            pushText(Rez.Strings.InfoTitle, DeviceInfo.describe());
        }
    }

    private function startInputCheck() as Void {
        if (!(WatchUi has :TextPicker)) {
            pushText(Rez.Strings.InputTitle, Res.text(Rez.Strings.InputUnavailable));
            return;
        }
        // The result view sits under the picker, so it is revealed when the
        // picker closes, whether the text was entered or the input cancelled.
        var resultView = pushText(Rez.Strings.InputTitle, Res.text(Rez.Strings.InputWaiting));
        WatchUi.pushView(new WatchUi.TextPicker(""), new InputCheckDelegate(resultView), WatchUi.SLIDE_UP);
    }

    private function pushText(title as ResourceId, text as String) as ScrollTextView {
        var view = new ScrollTextView(Res.text(title), text);
        WatchUi.pushView(view, new ScrollTextDelegate(view), WatchUi.SLIDE_LEFT);
        return view;
    }
}

class InputCheckDelegate extends WatchUi.TextPickerDelegate {
    private var _resultView as ScrollTextView;

    function initialize(resultView as ScrollTextView) {
        TextPickerDelegate.initialize();
        _resultView = resultView;
    }

    function onTextEntered(text as String, changed as Boolean) as Boolean {
        _resultView.setText(text.length() > 0 ? text : Res.text(Rez.Strings.InputEmpty));
        return true;
    }

    function onCancel() as Boolean {
        _resultView.setText(Res.text(Rez.Strings.InputCancelled));
        return true;
    }
}
