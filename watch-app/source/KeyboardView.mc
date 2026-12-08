import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

class KeyboardBuffer {
    // Keep in sync with the prompt limit in docs/API.md.
    const MAX_LENGTH = 400;

    var shifted as Boolean = false;
    var symbols as Boolean = false;
    private var _draft as String = "";

    function draft() as String {
        return _draft;
    }

    function prompt() as String {
        return TextUtil.trim(_draft);
    }

    function press(key as String or Symbol) as Void {
        if (key == :shift) {
            shifted = !shifted;
        } else if (key == :symbols) {
            symbols = !symbols;
            shifted = false;
        } else if (key == :delete) {
            var length = _draft.length();
            if (length > 0) {
                _draft = TextUtil.slice(_draft, 0, length - 1);
            }
        } else if (key instanceof String && _draft.length() < MAX_LENGTH) {
            var character = key as String;
            if (shifted && character.toUpper() != character) {
                character = character.toUpper();
                shifted = false;
            }
            _draft += character;
        }
    }
}

class KeyboardKey {
    var action as String or Symbol;
    var x as Number;
    var y as Number;
    var width as Number;

    function initialize(value as String or Symbol, left as Number, top as Number, size as Number) {
        action = value;
        x = left;
        y = top;
        width = size;
    }
}

// The rows follow the chord of the 360 px Venu 2S screen.
class KeyboardView extends WatchUi.View {
    const KEY_HEIGHT = 42;
    const KEY_SURFACE = 0x293446;
    const CONTROL_SURFACE = 0x40516a;
    const ACCENT = 0x9fe5d6;
    const MUTED = 0xb5c2d2;

    private var _title as String;
    private var _editor as KeyboardBuffer;
    private var _keys as Array<KeyboardKey> = [] as Array<KeyboardKey>;
    private var _centerX as Number = 180;
    private var _spaceLabel as String;
    private var _sendLabel as String;
    private var _placeholder as String;

    function initialize(title as String) {
        View.initialize();
        _title = title;
        _editor = new KeyboardBuffer();
        _spaceLabel = Res.text(Rez.Strings.KeyboardSpace);
        _sendLabel = Res.text(Rez.Strings.KeyboardSend);
        _placeholder = Res.text(Rez.Strings.KeyboardPlaceholder);
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _centerX = dc.getWidth() / 2;
        layoutKeys();
    }

    private function layoutKeys() as Void {
        _keys = [] as Array<KeyboardKey>;
        if (_editor.symbols) {
            addRow("1234567890", 121, 332);
            addRow("@#%&+-=()/", 165, 328);
            addRow(".,?!:;\"'", 209, 302);
        } else {
            addRow("qwertyuiop", 121, 332);
            addRow("asdfghjkl", 165, 314);
            addRow("zxcvbnm", 209, 302);
        }
        _keys.add(new KeyboardKey(:symbols, _centerX - 123, 253, 53));
        _keys.add(new KeyboardKey(",", _centerX - 70, 253, 35));
        _keys.add(new KeyboardKey(" ", _centerX - 35, 253, 111));
        _keys.add(new KeyboardKey("?", _centerX + 76, 253, 47));
        _keys.add(new KeyboardKey(:send, _centerX - 74, 297, 148));
    }

    private function addRow(letters as String, y as Number, width as Number) as Void {
        var thirdRow = y == 209;
        var chars = letters.toCharArray();
        var x = _centerX - width / 2;
        var sideWidth = thirdRow ? 39 : 0;
        var lettersWidth = width - sideWidth * 2;
        if (thirdRow && !_editor.symbols) {
            _keys.add(new KeyboardKey(:shift, x, y, sideWidth));
        }
        var left = x + sideWidth;
        for (var i = 0; i < chars.size(); i++) {
            var start = left + lettersWidth * i / chars.size();
            var end = left + lettersWidth * (i + 1) / chars.size();
            _keys.add(new KeyboardKey(chars[i].toString(), start, y, end - start));
        }
        if (thirdRow) {
            _keys.add(new KeyboardKey(:delete, x + width - sideWidth, y, sideWidth));
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(_centerX, 42, Graphics.FONT_XTINY, _title, Graphics.TEXT_JUSTIFY_CENTER);
        drawDraft(dc);
        var canSend = prompt().length() > 0;
        for (var i = 0; i < _keys.size(); i++) {
            drawKey(dc, _keys[i], canSend);
        }
    }

    private function drawDraft(dc as Graphics.Dc) as Void {
        var font = Graphics.FONT_XTINY;
        var width = 242;
        var left = _centerX - width / 2;
        dc.setColor(KEY_SURFACE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left, 76, width, 36, 10);
        var draft = _editor.draft();
        var shown = draft;
        if (dc.getTextWidthInPixels(shown, font) > width - 30) {
            var start = 1;
            var end = draft.length();
            while (start < end) {
                var middle = (start + end) / 2;
                var tail = "…" + TextUtil.slice(draft, middle, draft.length());
                if (dc.getTextWidthInPixels(tail, font) > width - 30) {
                    start = middle + 1;
                } else {
                    end = middle;
                }
            }
            shown = "…" + TextUtil.slice(draft, start, draft.length());
        }
        dc.setColor(draft.length() == 0 ? MUTED : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left + 12, 94, font, draft.length() == 0 ? _placeholder : shown,
            Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        if (draft.length() > 0) {
            dc.setColor(ACCENT, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(left + 14 + dc.getTextWidthInPixels(shown, font), 84, 2, 20);
        }
    }

    private function drawKey(dc as Graphics.Dc, key as KeyboardKey, canSend as Boolean) as Void {
        var action = key.action;
        var active = (action == :send && canSend) || (action == :shift && _editor.shifted);
        var fill = action instanceof Symbol || action == " " ? CONTROL_SURFACE : KEY_SURFACE;
        if (action == :send && !canSend) {
            fill = KEY_SURFACE;
        }
        dc.setColor(active ? ACCENT : fill, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(key.x + 1, key.y + 1, key.width - 2, KEY_HEIGHT - 2, 7);
        dc.setColor(active ? Graphics.COLOR_BLACK : (action == :send ? MUTED : Graphics.COLOR_WHITE), Graphics.COLOR_TRANSPARENT);
        var x = key.x + key.width / 2;
        var y = key.y + KEY_HEIGHT / 2;
        if (action == :shift) {
            dc.drawLine(x, y - 7, x - 7, y);
            dc.drawLine(x, y - 7, x + 7, y);
            dc.drawLine(x, y - 7, x, y + 7);
        } else if (action == :delete) {
            dc.drawLine(x - 9, y, x - 3, y - 6);
            dc.drawLine(x - 9, y, x - 3, y + 6);
            dc.drawLine(x - 3, y - 6, x + 8, y - 6);
            dc.drawLine(x - 3, y + 6, x + 8, y + 6);
            dc.drawLine(x + 8, y - 6, x + 8, y + 6);
            dc.drawLine(x, y - 3, x + 5, y + 3);
            dc.drawLine(x + 5, y - 3, x, y + 3);
        } else {
            var label = _sendLabel;
            if (action == :symbols) {
                label = _editor.symbols ? "ABC" : "123";
            } else if (action instanceof String) {
                var character = action as String;
                label = character == " " ? _spaceLabel : (_editor.shifted ? character.toUpper() : character);
            }
            dc.drawText(x, y, Graphics.FONT_XTINY, label, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    function tap(x as Number, y as Number) as Boolean {
        for (var i = 0; i < _keys.size(); i++) {
            var key = _keys[i];
            if (x >= key.x && x < key.x + key.width && y >= key.y && y < key.y + KEY_HEIGHT) {
                if (key.action == :send) {
                    return true;
                }
                _editor.press(key.action);
                if (key.action == :symbols) {
                    layoutKeys();
                }
                WatchUi.requestUpdate();
                break;
            }
        }
        return false;
    }

    function prompt() as String {
        return _editor.prompt();
    }
}

class KeyboardDelegate extends WatchUi.BehaviorDelegate {
    private var _view as KeyboardView;
    private var _submit as Method(text as String) as Void;

    function initialize(view as KeyboardView, submit as Method(text as String) as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _submit = submit;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        var point = event.getCoordinates();
        if (_view.tap(point[0], point[1])) {
            submit();
        }
        return true;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) {
            submit();
            return true;
        }
        return false;
    }

    function onBack() as Boolean {
        Nav.pop();
        return true;
    }

    private function submit() as Void {
        var text = _view.prompt();
        if (text.length() > 0) {
            _submit.invoke(text);
        }
    }
}
