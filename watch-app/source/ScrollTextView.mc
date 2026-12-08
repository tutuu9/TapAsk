import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Shows a title and a wrapped text that scrolls line by line inside the part
// of the round screen where the full text width fits.
class ScrollTextView extends WatchUi.View {
    // FONT_TINY fits about 7 lines on the venu2s, enough for a 400-character
    // answer in a few pages.
    const BODY_FONT = Graphics.FONT_TINY;
    const TITLE_FONT = Graphics.FONT_XTINY;
    const CONTENT_WIDTH_PERCENT = 72;
    const SIDE_MARGIN = 8;

    private var _title as String;
    private var _text as String;
    private var _dirty as Boolean = true;
    private var _lines as Array<String> = [] as Array<String>;
    private var _firstLine as Number = 0;
    private var _visibleLines as Number = 1;
    private var _lineHeight as Number = 1;
    private var _left as Number = 0;
    private var _top as Number = 0;
    private var _viewportHeight as Number = 0;

    function initialize(title as String, text as String) {
        View.initialize();
        _title = title;
        _text = text;
    }

    function setText(text as String) as Void {
        _text = text;
        _firstLine = 0;
        _dirty = true;
        WatchUi.requestUpdate();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _dirty = true;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        if (_dirty) {
            layout(dc);
        }

        var width = dc.getWidth();
        var centerX = width / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        var titleY = _top - dc.getFontHeight(TITLE_FONT) - 2;
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centerX, titleY, TITLE_FONT, _title, Graphics.TEXT_JUSTIFY_CENTER);

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.setClip(0, _top, width, _viewportHeight);
        var last = _firstLine + _visibleLines;
        if (last > _lines.size()) {
            last = _lines.size();
        }
        for (var i = _firstLine; i < last; i++) {
            dc.drawText(_left, _top + (i - _firstLine) * _lineHeight, BODY_FONT, _lines[i], Graphics.TEXT_JUSTIFY_LEFT);
        }
        dc.clearClip();

        if (_lines.size() > _visibleLines) {
            var footer = (_firstLine + 1).toString() + "-" + last.toString() + " / " + _lines.size().toString();
            dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawText(centerX, _top + _viewportHeight + 2, TITLE_FONT, footer, Graphics.TEXT_JUSTIFY_CENTER);
        }
    }

    // Scrolls by a page, keeping one line of the previous page for context.
    function page(direction as Number) as Boolean {
        var step = _visibleLines > 1 ? _visibleLines - 1 : 1;
        return scroll(direction * step);
    }

    // Returns true when the visible lines changed.
    function scroll(delta as Number) as Boolean {
        var next = clampFirstLine(_firstLine + delta);
        if (next == _firstLine) {
            return false;
        }
        _firstLine = next;
        WatchUi.requestUpdate();
        return true;
    }

    private function layout(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        var radius = (width < height ? width : height) / 2;
        var contentWidth = (width * CONTENT_WIDTH_PERCENT) / 100;
        var halfChord = contentWidth / 2 + SIDE_MARGIN;
        var bandSquared = radius * radius - halfChord * halfChord;
        var halfBand = bandSquared > 0 ? Math.sqrt(bandSquared).toNumber() : height / 2;

        _left = (width - contentWidth) / 2;
        _top = height / 2 - halfBand;
        _viewportHeight = halfBand * 2;
        _lineHeight = dc.getFontHeight(BODY_FONT);
        _visibleLines = _viewportHeight / _lineHeight;
        if (_visibleLines < 1) {
            _visibleLines = 1;
        }
        _lines = TextLayout.wrap(dc, _text, BODY_FONT, contentWidth);
        _firstLine = clampFirstLine(_firstLine);
        _dirty = false;
    }

    private function clampFirstLine(value as Number) as Number {
        var maxFirst = _lines.size() - _visibleLines;
        if (maxFirst < 0) {
            maxFirst = 0;
        }
        if (value < 0) {
            return 0;
        }
        return value > maxFirst ? maxFirst : value;
    }
}

// Swipe up/down maps to next/previous page on touch devices. Select (a tap or
// the top button) runs the optional action, such as a retry. Back returns to
// the view below, or closes the app on the root view.
class ScrollTextDelegate extends WatchUi.BehaviorDelegate {
    private var _view as ScrollTextView;
    private var _action as Null or Method() as Void;

    function initialize(view as ScrollTextView, action as Null or Method() as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _action = action;
    }

    function onNextPage() as Boolean {
        _view.page(1);
        return true;
    }

    function onPreviousPage() as Boolean {
        _view.page(-1);
        return true;
    }

    function onSelect() as Boolean {
        var action = _action;
        if (action == null) {
            return false;
        }
        action.invoke();
        return true;
    }

    function onBack() as Boolean {
        if (Nav.depth == 0) {
            return false;
        }
        Nav.pop();
        return true;
    }
}
