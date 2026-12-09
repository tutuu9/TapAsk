import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// Decoded candidates from POST /decode, one at a time. Swipes switch between
// them, a tap or the top button sends the shown one, Back returns to editing.
class ConfirmView extends WatchUi.View {
    const MAX_LINES = 4;
    const ACCENT = 0x9fe5d6;
    const MUTED = 0xb5c2d2;

    private var _candidates as Array<String>;
    private var _index as Number = 0;
    private var _lines as Array<String> or Null = null;

    function initialize(candidates as Array<String>) {
        View.initialize();
        _candidates = candidates;
    }

    function current() as String {
        return _candidates[_index];
    }

    // Moves by `step` and wraps around.
    function move(step as Number) as Void {
        var count = _candidates.size();
        _index = ((_index + step) % count + count) % count;
        _lines = null;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        var centerX = width / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        dc.setColor(MUTED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centerX, height * 16 / 100, Graphics.FONT_XTINY, Res.text(Rez.Strings.ConfirmTitle), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        var font = Graphics.FONT_SMALL;
        var lines = _lines;
        if (lines == null) {
            lines = TextLayout.wrap(dc, current(), font, width * 74 / 100);
            _lines = lines;
        }
        var count = lines.size() < MAX_LINES ? lines.size() : MAX_LINES;
        var lineHeight = dc.getFontHeight(font);
        var y = height * 46 / 100 - count * lineHeight / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < count; i++) {
            var line = lines[i];
            if (i == MAX_LINES - 1 && lines.size() > MAX_LINES) {
                line += "…";
            }
            dc.drawText(centerX, y + i * lineHeight, font, line, Graphics.TEXT_JUSTIFY_CENTER);
        }

        if (_candidates.size() > 1) {
            dc.setColor(MUTED, Graphics.COLOR_TRANSPARENT);
            var position = (_index + 1).toString() + "/" + _candidates.size().toString() + "  " + Res.text(Rez.Strings.ConfirmSwipe);
            dc.drawText(centerX, height * 70 / 100, Graphics.FONT_XTINY, position, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }

        var left = GridLayout.scale(GridLayout.SEND_LEFT, width);
        var top = GridLayout.scale(GridLayout.SEND_TOP, width);
        var buttonWidth = GridLayout.scale(GridLayout.SEND_RIGHT, width) - left;
        var buttonHeight = GridLayout.scale(GridLayout.SEND_BOTTOM, width) - top;
        dc.setColor(ACCENT, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left + 3, top + 3, buttonWidth - 6, buttonHeight - 6, 12);
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centerX, top + buttonHeight / 2, Graphics.FONT_XTINY, Res.text(Rez.Strings.ConfirmSend), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

class ConfirmDelegate extends WatchUi.BehaviorDelegate {
    private var _view as ConfirmView;
    private var _send as Method(text as String) as Void;

    function initialize(view as ConfirmView, send as Method(text as String) as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _send = send;
    }

    function onNextPage() as Boolean {
        _view.move(1);
        return true;
    }

    function onPreviousPage() as Boolean {
        _view.move(-1);
        return true;
    }

    function onSelect() as Boolean {
        _send.invoke(_view.current());
        return true;
    }

    function onBack() as Boolean {
        Nav.pop();
        return true;
    }
}
