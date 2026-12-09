import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// Teaches the recognizer the user's handwriting: asks for each letter a..z in
// turn and stores what is drawn (GlyphStore keeps the newest samples).
class GlyphTrainView extends WatchUi.View {
    private var _pad as InkPad;
    private var _index as Number = 0;

    function initialize(pad as InkPad) {
        View.initialize();
        _pad = pad;
    }

    function onHide() as Void {
        _pad.pause();
    }

    function letter() as String or Null {
        if (_index >= Glyphs.LETTERS.length()) {
            return null;
        }
        return TextUtil.slice(Glyphs.LETTERS, _index, _index + 1);
    }

    function next() as Void {
        _index += 1;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var size = dc.getWidth();
        var centerX = size / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var current = letter();
        if (current == null) {
            dc.drawText(centerX, size / 2, Graphics.FONT_SMALL, Res.text(Rez.Strings.TrainDone), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }
        dc.setColor(InputChrome.MUTED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centerX, size * 12 / 100, Graphics.FONT_XTINY, Res.text(Rez.Strings.TrainPrompt), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centerX, size * 23 / 100, Graphics.FONT_MEDIUM, current.toUpper() + " " + current, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(InputChrome.MUTED, Graphics.COLOR_TRANSPARENT);
        var progress = (_index + 1).toString() + "/" + Glyphs.LETTERS.length().toString() + "  " + Res.text(Rez.Strings.TrainSkip);
        dc.drawText(centerX, size * 88 / 100, Graphics.FONT_XTINY, progress, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        _pad.draw(dc);
    }
}

// Drags draw the asked letter; after the pause the next one is asked and the
// drawing is encoded in the background and saved. The top button skips a
// letter, Back clears the drawing or leaves.
class GlyphTrainDelegate extends WatchUi.BehaviorDelegate {
    private var _view as GlyphTrainView;
    private var _pad as InkPad;
    private var _worker as GlyphWorker;

    function initialize(view as GlyphTrainView, pad as InkPad) {
        BehaviorDelegate.initialize();
        _view = view;
        _pad = pad;
        _worker = new GlyphWorker(method(:onRead));
        pad.listen(method(:onLetter));
    }

    function onLetter(strokes as Array<Array<Number>>) as Void {
        var letter = _view.letter();
        if (letter != null) {
            var reader = new GlyphReader(strokes, null, null);
            reader.tag = letter;
            _worker.add(reader);
            _view.next();
        }
    }

    function onRead(reader as GlyphReader) as Void {
        var glyph = reader.glyph;
        var letter = reader.tag;
        if (glyph != null && letter != null) {
            GlyphStore.add(letter, glyph);
        }
    }

    function onDrag(event as WatchUi.DragEvent) as Boolean {
        if (_view.letter() != null) {
            _pad.drag(event);
        }
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        if (_view.letter() == null) {
            Nav.pop();
        }
        return true;
    }

    function onSwipe(event as WatchUi.SwipeEvent) as Boolean {
        return true;
    }

    function onFlick(event as WatchUi.FlickEvent) as Boolean {
        return true;
    }

    function onHold(event as WatchUi.ClickEvent) as Boolean {
        return true;
    }

    function onNextPage() as Boolean {
        return true;
    }

    function onPreviousPage() as Boolean {
        return true;
    }

    function onKey(event as WatchUi.KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) {
            _pad.clear();
            if (_view.letter() != null) {
                _view.next();
            } else {
                Nav.pop();
            }
            return true;
        }
        return false;
    }

    function onBack() as Boolean {
        if (_pad.isStroking()) {
            return true;
        }
        if (_pad.hasInk()) {
            _pad.clear();
        } else {
            _pad.clear();
            Nav.pop();
        }
        return true;
    }
}
