import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// Exact choice inside one keypad group: its 3 or 4 letters as large keys in
// one row. Used for names and words the server would not guess.
class LetterPickView extends WatchUi.View {
    const KEY_SURFACE = 0x293446;
    const KEY_WIDTH = 70;
    const ROW_TOP = 135;
    const ROW_HEIGHT = 90;

    private var _letters as String;
    private var _size as Number = 360;

    function initialize(letters as String) {
        View.initialize();
        _letters = letters;
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _size = dc.getWidth();
    }

    // The letter under the point, or null.
    function letterAt(x as Number, y as Number) as String or Null {
        var px = x * GridLayout.DESIGN / _size;
        var py = y * GridLayout.DESIGN / _size;
        var count = _letters.length();
        var left = (GridLayout.DESIGN - KEY_WIDTH * count) / 2;
        if (py < ROW_TOP || py >= ROW_TOP + ROW_HEIGHT || px < left || px >= left + KEY_WIDTH * count) {
            return null;
        }
        var index = (px - left) / KEY_WIDTH;
        return TextUtil.slice(_letters, index, index + 1);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(_size / 2, GridLayout.scale(85, _size), Graphics.FONT_XTINY, Res.text(Rez.Strings.PickLetter), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        var count = _letters.length();
        var left = (GridLayout.DESIGN - KEY_WIDTH * count) / 2;
        for (var i = 0; i < count; i++) {
            var x = GridLayout.scale(left + KEY_WIDTH * i, _size);
            var y = GridLayout.scale(ROW_TOP, _size);
            var width = GridLayout.scale(KEY_WIDTH, _size);
            var height = GridLayout.scale(ROW_HEIGHT, _size);
            dc.setColor(KEY_SURFACE, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x + 4, y + 4, width - 8, height - 8, 12);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x + width / 2, y + height / 2, Graphics.FONT_LARGE, TextUtil.slice(_letters, i, i + 1).toUpper(), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }
}

// A tap on a letter adds it and returns to the keypad; Back returns without one.
class LetterPickDelegate extends WatchUi.BehaviorDelegate {
    private var _view as LetterPickView;
    private var _pick as Method(letter as String) as Void;

    function initialize(view as LetterPickView, pick as Method(letter as String) as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _pick = pick;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var point = event.getCoordinates();
        var letter = _view.letterAt(point[0], point[1]);
        if (letter != null) {
            Nav.pop();
            _pick.invoke(letter);
        }
        return true;
    }

    function onBack() as Boolean {
        Nav.pop();
        return true;
    }
}
