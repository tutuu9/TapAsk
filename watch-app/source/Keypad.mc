import Toybox.Lang;

// Letter groups of the phone keypad. A tap adds the whole group as one
// position; the server picks the letter (docs/API.md, POST /decode).
module Keypad {
    const GROUPS = ["abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"] as Array<String>;

    // Key codes returned by GridLayout.keyAt besides group indexes 0..7.
    const KEY_SPACE = 8;
    const KEY_DELETE = 9;
    const KEY_SEND = 10;
    // Switches between the keypad and handwriting.
    const KEY_MODE = 11;
    const KEY_NONE = -1;

    function group(index as Number) as String {
        return GROUPS[index];
    }
}

// Typed positions: a keypad group, one exact letter or a word break.
class SlotBuffer {
    // Keep in sync with MAX_SLOTS in server/src/decode/decode-request.ts.
    const MAX_SLOTS = 120;
    const SPACE = " ";

    private var _slots as Array<String> = [] as Array<String>;

    function slots() as Array<String> {
        return _slots;
    }

    function isEmpty() as Boolean {
        return _slots.size() == 0;
    }

    // True when there is at least one letter to decode.
    function canSend() as Boolean {
        for (var i = 0; i < _slots.size(); i++) {
            if (!_slots[i].equals(SPACE)) {
                return true;
            }
        }
        return false;
    }

    function addGroup(index as Number) as Void {
        add(Keypad.group(index));
    }

    function addLetter(letter as String) as Void {
        add(letter);
    }

    // No space at the start and no two spaces in a row.
    function addSpace() as Void {
        if (_slots.size() > 0 && !_slots[_slots.size() - 1].equals(SPACE)) {
            add(SPACE);
        }
    }

    // Returns false when there was nothing to delete.
    function deleteLast() as Boolean {
        if (_slots.size() == 0) {
            return false;
        }
        _slots = _slots.slice(0, _slots.size() - 1) as Array<String>;
        return true;
    }

    // The last position if it is a group of several letters, for a hint.
    function lastGroup() as String or Null {
        if (_slots.size() == 0) {
            return null;
        }
        var last = _slots[_slots.size() - 1];
        return last.length() > 1 ? last : null;
    }

    // One character per position: a dot for a group, the letter itself for an
    // exact letter, a space for a word break.
    function preview() as String {
        var text = "";
        for (var i = 0; i < _slots.size(); i++) {
            var slot = _slots[i];
            text += slot.length() > 1 ? "·" : slot;
        }
        return text;
    }

    private function add(slot as String) as Void {
        if (_slots.size() < MAX_SLOTS) {
            _slots.add(slot);
        }
    }
}

// Key positions on the round 360 x 360 screen of the Venu 2S, scaled to the
// actual width. Every corner stays inside the circle.
module GridLayout {
    const DESIGN = 360;
    const GRID_LEFT = 45;
    const GRID_TOP = 104;
    const CELL_WIDTH = 90;
    const CELL_HEIGHT = 58;
    // Mode key, draft line and delete key in one row.
    const MODE_LEFT = 62;
    const MODE_RIGHT = 110;
    const DRAFT_LEFT = 114;
    const DRAFT_TOP = 58;
    const DRAFT_RIGHT = 246;
    const DRAFT_BOTTOM = 98;
    const DELETE_LEFT = 250;
    const DELETE_RIGHT = 302;
    const SEND_LEFT = 110;
    const SEND_TOP = 286;
    const SEND_RIGHT = 250;
    const SEND_BOTTOM = 330;

    // Group index 0..7, KEY_SPACE, KEY_DELETE, KEY_SEND, KEY_MODE or KEY_NONE.
    function keyAt(x as Number, y as Number, size as Number) as Number {
        var px = x * DESIGN / size;
        var py = y * DESIGN / size;
        if (px >= GRID_LEFT && px < GRID_LEFT + CELL_WIDTH * 3 && py >= GRID_TOP && py < GRID_TOP + CELL_HEIGHT * 3) {
            var column = (px - GRID_LEFT) / CELL_WIDTH;
            var row = (py - GRID_TOP) / CELL_HEIGHT;
            return row * 3 + column;
        }
        return controlAt(x, y, size);
    }

    // KEY_DELETE, KEY_SEND, KEY_MODE or KEY_NONE: the keys shared by the
    // keypad and handwriting.
    function controlAt(x as Number, y as Number, size as Number) as Number {
        var px = x * DESIGN / size;
        var py = y * DESIGN / size;
        if (py >= DRAFT_TOP && py < DRAFT_BOTTOM && px >= DELETE_LEFT && px < DELETE_RIGHT) {
            return Keypad.KEY_DELETE;
        }
        if (py >= DRAFT_TOP && py < DRAFT_BOTTOM && px >= MODE_LEFT && px < MODE_RIGHT) {
            return Keypad.KEY_MODE;
        }
        if (py >= SEND_TOP && py < SEND_BOTTOM && px >= SEND_LEFT && px < SEND_RIGHT) {
            return Keypad.KEY_SEND;
        }
        return Keypad.KEY_NONE;
    }

    function scale(value as Number, size as Number) as Number {
        return value * size / DESIGN;
    }
}
