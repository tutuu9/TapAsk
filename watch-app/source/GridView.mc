import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Keypad input: eight letter groups and a space in a 3 x 3 grid, the typed
// positions above it and the send key below. Layout lives in GridLayout.
class GridView extends WatchUi.View {
    private var _title as String;
    private var _buffer as SlotBuffer;
    private var _size as Number = 360;
    private var _placeholder as String;

    function initialize(title as String, buffer as SlotBuffer) {
        View.initialize();
        _title = title;
        _buffer = buffer;
        _placeholder = Res.text(Rez.Strings.GridPlaceholder);
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _size = dc.getWidth();
    }

    function size() as Number {
        return _size;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        InputChrome.draw(dc, _title, _buffer, :pen);
        if (_buffer.isEmpty()) {
            InputChrome.drawPlaceholder(dc, _placeholder);
        }
        for (var i = 0; i < 9; i++) {
            drawCell(dc, i);
        }
    }

    private function drawCell(dc as Graphics.Dc, index as Number) as Void {
        var left = s(GridLayout.GRID_LEFT + (index % 3) * GridLayout.CELL_WIDTH);
        var top = s(GridLayout.GRID_TOP + (index / 3) * GridLayout.CELL_HEIGHT);
        var width = s(GridLayout.CELL_WIDTH);
        var height = s(GridLayout.CELL_HEIGHT);
        var isSpace = index == Keypad.KEY_SPACE;
        dc.setColor(isSpace ? InputChrome.CONTROL_SURFACE : InputChrome.KEY_SURFACE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left + 3, top + 3, width - 6, height - 6, 10);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        var x = left + width / 2;
        var y = top + height / 2;
        if (isSpace) {
            dc.setPenWidth(2);
            dc.drawLine(x - 16, y - 4, x - 16, y + 5);
            dc.drawLine(x - 16, y + 5, x + 16, y + 5);
            dc.drawLine(x + 16, y + 5, x + 16, y - 4);
            dc.setPenWidth(1);
        } else {
            dc.drawText(x, y, Graphics.FONT_SMALL, Keypad.group(index).toUpper(), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    private function s(value as Number) as Number {
        return GridLayout.scale(value, _size);
    }
}

// Tap adds a group, hold opens its letters for an exact choice. Back deletes
// the last position, then leaves the keypad when empty. The top button or the
// send key hands the positions to `submit`; the pen key switches to
// handwriting through `switchMode`.
class GridDelegate extends WatchUi.BehaviorDelegate {
    // A hold is followed by the release of the same touch; skip that tap.
    const HOLD_GUARD_MS = 800;

    private var _view as GridView;
    private var _buffer as SlotBuffer;
    private var _submit as Method(slots as Array<String>) as Void;
    private var _switchMode as Method() as Void;
    private var _heldAt as Number = -HOLD_GUARD_MS;

    function initialize(view as GridView, buffer as SlotBuffer, submit as Method(slots as Array<String>) as Void, switchMode as Method() as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _buffer = buffer;
        _submit = submit;
        _switchMode = switchMode;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        if (System.getTimer() - _heldAt < HOLD_GUARD_MS) {
            return true;
        }
        var point = event.getCoordinates();
        var key = GridLayout.keyAt(point[0], point[1], _view.size());
        if (key >= 0 && key < Keypad.KEY_SPACE) {
            _buffer.addGroup(key);
        } else if (key == Keypad.KEY_SPACE) {
            _buffer.addSpace();
        } else if (key == Keypad.KEY_DELETE) {
            _buffer.deleteLast();
        } else if (key == Keypad.KEY_SEND) {
            submit();
            return true;
        } else if (key == Keypad.KEY_MODE) {
            _switchMode.invoke();
            return true;
        }
        WatchUi.requestUpdate();
        return true;
    }

    function onHold(event as WatchUi.ClickEvent) as Boolean {
        var point = event.getCoordinates();
        var key = GridLayout.keyAt(point[0], point[1], _view.size());
        if (key < 0 || key >= Keypad.KEY_SPACE) {
            return false;
        }
        _heldAt = System.getTimer();
        var picker = new LetterPickView(Keypad.group(key));
        Nav.push(picker, new LetterPickDelegate(picker, method(:addLetter)), WatchUi.SLIDE_UP);
        return true;
    }

    function addLetter(letter as String) as Void {
        _buffer.addLetter(letter);
        WatchUi.requestUpdate();
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) {
            submit();
            return true;
        }
        return false;
    }

    // Swipes up and down would page; the keypad has one page.
    function onNextPage() as Boolean {
        return true;
    }

    function onPreviousPage() as Boolean {
        return true;
    }

    function onBack() as Boolean {
        if (_buffer.deleteLast()) {
            WatchUi.requestUpdate();
        } else {
            Nav.pop();
        }
        return true;
    }

    private function submit() as Void {
        if (_buffer.canSend()) {
            _submit.invoke(_buffer.slots());
        }
    }
}
