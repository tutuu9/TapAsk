import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Keypad input: eight letter groups and a space in a 3 x 3 grid, the typed
// positions above it and the send key below. Layout lives in GridLayout.
class GridView extends WatchUi.View {
    const KEY_SURFACE = 0x293446;
    const CONTROL_SURFACE = 0x40516a;
    const ACCENT = 0x9fe5d6;
    const MUTED = 0xb5c2d2;

    private var _title as String;
    private var _buffer as SlotBuffer;
    private var _size as Number = 360;
    private var _placeholder as String;
    private var _sendLabel as String;

    function initialize(title as String, buffer as SlotBuffer) {
        View.initialize();
        _title = title;
        _buffer = buffer;
        _placeholder = Res.text(Rez.Strings.GridPlaceholder);
        _sendLabel = Res.text(Rez.Strings.GridSend);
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
        dc.drawText(_size / 2, s(30), Graphics.FONT_XTINY, _title, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        drawDraft(dc);
        drawDelete(dc);
        for (var i = 0; i < 9; i++) {
            drawCell(dc, i);
        }
        drawSend(dc);
    }

    private function drawDraft(dc as Graphics.Dc) as Void {
        var font = Graphics.FONT_SMALL;
        var left = s(GridLayout.DRAFT_LEFT);
        var right = s(GridLayout.DRAFT_RIGHT);
        var y = (s(GridLayout.DRAFT_TOP) + s(GridLayout.DRAFT_BOTTOM)) / 2;
        if (_buffer.isEmpty()) {
            dc.setColor(MUTED, Graphics.COLOR_TRANSPARENT);
            dc.drawText(right, y, Graphics.FONT_XTINY, _placeholder, Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }
        // The last group is shown by its letters, the rest as dots; the tail
        // stays visible when the text is wider than the line.
        var hint = _buffer.lastGroup();
        var preview = _buffer.preview();
        var body = hint == null ? preview : TextUtil.slice(preview, 0, preview.length() - 1);
        var tail = hint == null ? "" : hint.toUpper();
        var tailWidth = dc.getTextWidthInPixels(tail, font);
        var width = right - left - tailWidth;
        var start = 0;
        while (start < body.length() && dc.getTextWidthInPixels(TextUtil.slice(body, start, body.length()), font) > width) {
            start += 1;
        }
        var shown = TextUtil.slice(body, start, body.length());
        var x = right - tailWidth;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, shown, Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
        if (tail.length() > 0) {
            dc.setColor(ACCENT, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, y, font, tail, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    private function drawDelete(dc as Graphics.Dc) as Void {
        var left = s(GridLayout.DELETE_LEFT);
        var top = s(GridLayout.DRAFT_TOP);
        var width = s(GridLayout.DELETE_RIGHT) - left;
        var height = s(GridLayout.DRAFT_BOTTOM) - top;
        dc.setColor(CONTROL_SURFACE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left + 2, top + 2, width - 4, height - 4, 8);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        var x = left + width / 2;
        var y = top + height / 2;
        dc.setPenWidth(2);
        dc.drawLine(x - 11, y, x - 4, y - 7);
        dc.drawLine(x - 11, y, x - 4, y + 7);
        dc.drawLine(x - 4, y - 7, x + 10, y - 7);
        dc.drawLine(x - 4, y + 7, x + 10, y + 7);
        dc.drawLine(x + 10, y - 7, x + 10, y + 7);
        dc.drawLine(x - 1, y - 3, x + 6, y + 4);
        dc.drawLine(x + 6, y - 3, x - 1, y + 4);
        dc.setPenWidth(1);
    }

    private function drawCell(dc as Graphics.Dc, index as Number) as Void {
        var left = s(GridLayout.GRID_LEFT + (index % 3) * GridLayout.CELL_WIDTH);
        var top = s(GridLayout.GRID_TOP + (index / 3) * GridLayout.CELL_HEIGHT);
        var width = s(GridLayout.CELL_WIDTH);
        var height = s(GridLayout.CELL_HEIGHT);
        var isSpace = index == Keypad.KEY_SPACE;
        dc.setColor(isSpace ? CONTROL_SURFACE : KEY_SURFACE, Graphics.COLOR_TRANSPARENT);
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

    private function drawSend(dc as Graphics.Dc) as Void {
        var left = s(GridLayout.SEND_LEFT);
        var top = s(GridLayout.SEND_TOP);
        var width = s(GridLayout.SEND_RIGHT) - left;
        var height = s(GridLayout.SEND_BOTTOM) - top;
        var active = _buffer.canSend();
        dc.setColor(active ? ACCENT : KEY_SURFACE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left + 3, top + 3, width - 6, height - 6, 12);
        dc.setColor(active ? Graphics.COLOR_BLACK : MUTED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left + width / 2, top + height / 2, Graphics.FONT_XTINY, _sendLabel, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    private function s(value as Number) as Number {
        return GridLayout.scale(value, _size);
    }
}

// Tap adds a group, hold opens its letters for an exact choice. Back and a
// swipe right delete the last position, then leave the keypad when empty.
// The top button or the send key hands the positions to `submit`.
class GridDelegate extends WatchUi.BehaviorDelegate {
    // A hold is followed by the release of the same touch; skip that tap.
    const HOLD_GUARD_MS = 800;

    private var _view as GridView;
    private var _buffer as SlotBuffer;
    private var _submit as Method(slots as Array<String>) as Void;
    private var _heldAt as Number = -HOLD_GUARD_MS;

    function initialize(view as GridView, buffer as SlotBuffer, submit as Method(slots as Array<String>) as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _buffer = buffer;
        _submit = submit;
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
