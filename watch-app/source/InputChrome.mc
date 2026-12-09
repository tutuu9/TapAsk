import Toybox.Graphics;
import Toybox.Lang;

// Parts shared by the keypad and handwriting screens: the title, the row with
// the mode key, the typed positions and the delete key, and the send key.
// Positions come from GridLayout on the 360 px design.
module InputChrome {
    const KEY_SURFACE = 0x293446;
    const CONTROL_SURFACE = 0x40516a;
    const ACCENT = 0x9fe5d6;
    const MUTED = 0xb5c2d2;

    // modeIcon: :pen on the keypad, :grid on the handwriting screen.
    function draw(dc as Graphics.Dc, title as String, buffer as SlotBuffer, modeIcon as Symbol) as Void {
        var size = dc.getWidth();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(size / 2, s(30, size), Graphics.FONT_XTINY, title, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        drawDraft(dc, size, buffer);
        drawDelete(dc, size);
        drawMode(dc, size, modeIcon);
        drawSend(dc, size, buffer.canSend());
    }

    function drawDraft(dc as Graphics.Dc, size as Number, buffer as SlotBuffer) as Void {
        var font = Graphics.FONT_SMALL;
        var left = s(GridLayout.DRAFT_LEFT, size);
        var right = s(GridLayout.DRAFT_RIGHT, size);
        var y = (s(GridLayout.DRAFT_TOP, size) + s(GridLayout.DRAFT_BOTTOM, size)) / 2;
        if (buffer.isEmpty()) {
            return;
        }
        // The last group is shown by its letters, the rest as dots; the tail
        // stays visible when the text is wider than the line.
        var hint = buffer.lastGroup();
        var preview = buffer.preview();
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

    // Placeholder in the draft line when nothing is typed yet.
    function drawPlaceholder(dc as Graphics.Dc, text as String) as Void {
        var size = dc.getWidth();
        var y = (s(GridLayout.DRAFT_TOP, size) + s(GridLayout.DRAFT_BOTTOM, size)) / 2;
        var x = (s(GridLayout.DRAFT_LEFT, size) + s(GridLayout.DRAFT_RIGHT, size)) / 2;
        dc.setColor(MUTED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, Graphics.FONT_XTINY, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function drawDelete(dc as Graphics.Dc, size as Number) as Void {
        var left = s(GridLayout.DELETE_LEFT, size);
        var top = s(GridLayout.DRAFT_TOP, size);
        var width = s(GridLayout.DELETE_RIGHT, size) - left;
        var height = s(GridLayout.DRAFT_BOTTOM, size) - top;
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

    function drawMode(dc as Graphics.Dc, size as Number, icon as Symbol) as Void {
        var left = s(GridLayout.MODE_LEFT, size);
        var top = s(GridLayout.DRAFT_TOP, size);
        var width = s(GridLayout.MODE_RIGHT, size) - left;
        var height = s(GridLayout.DRAFT_BOTTOM, size) - top;
        dc.setColor(CONTROL_SURFACE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left + 2, top + 2, width - 4, height - 4, 8);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        var x = left + width / 2;
        var y = top + height / 2;
        if (icon == :pen) {
            dc.setPenWidth(3);
            dc.drawLine(x - 7, y + 7, x + 6, y - 6);
            dc.setPenWidth(1);
            dc.fillPolygon([[x - 10, y + 10], [x - 9, y + 4], [x - 4, y + 9]]);
        } else {
            for (var row = -1; row <= 1; row++) {
                for (var column = -1; column <= 1; column++) {
                    dc.fillRectangle(x + column * 7 - 2, y + row * 7 - 2, 5, 5);
                }
            }
        }
    }

    function drawSend(dc as Graphics.Dc, size as Number, active as Boolean) as Void {
        var left = s(GridLayout.SEND_LEFT, size);
        var top = s(GridLayout.SEND_TOP, size);
        var width = s(GridLayout.SEND_RIGHT, size) - left;
        var height = s(GridLayout.SEND_BOTTOM, size) - top;
        dc.setColor(active ? ACCENT : KEY_SURFACE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(left + 3, top + 3, width - 6, height - 6, 12);
        dc.setColor(active ? Graphics.COLOR_BLACK : MUTED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left + width / 2, top + height / 2, Graphics.FONT_XTINY, Res.text(Rez.Strings.GridSend), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    function s(value as Number, size as Number) as Number {
        return GridLayout.scale(value, size);
    }
}
