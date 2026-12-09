import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Strokes drawn with a finger. A letter is finished after a pause without
// touching the screen; then the strokes go to the listener and the pad clears.
// Touches shorter than TAP_SIZE are taps, not ink.
class InkPad {
    // Long enough for the second stroke of A, E, F, H, K, T, X.
    const PAUSE_MS = 1000;
    const MIN_STEP = 4;
    const TAP_SIZE = 12;
    const SWIPE_BACK_MS = 400;
    // Caps keep resampling one letter cheap: 80 points per stroke.
    const MAX_STROKE_NUMBERS = 160;
    const MAX_STROKES = 6;
    const INK = 0x9fe5d6;

    private var _strokes as Array<Array<Number>> = [] as Array<Array<Number>>;
    private var _timer as Timer.Timer;
    private var _onLetter as Null or Method(strokes as Array<Array<Number>>) as Void = null;
    private var _drawing as Boolean = false;
    private var _lastDragAt as Number = 0;

    function initialize() {
        _timer = new Timer.Timer();
    }

    function listen(onLetter as Method(strokes as Array<Array<Number>>) as Void) as Void {
        _onLetter = onLetter;
    }

    function drag(event as WatchUi.DragEvent) as Void {
        var point = event.getCoordinates();
        var type = event.getType();
        _lastDragAt = System.getTimer();
        if (type == WatchUi.DRAG_TYPE_START) {
            _timer.stop();
            _drawing = true;
            if (_strokes.size() < MAX_STROKES) {
                _strokes.add([point[0], point[1]] as Array<Number>);
            }
        } else if (_drawing) {
            extend(point[0], point[1]);
            if (type == WatchUi.DRAG_TYPE_STOP) {
                _drawing = false;
                var last = _strokes[_strokes.size() - 1];
                if (InkPad.extent(last) < TAP_SIZE) {
                    _strokes = _strokes.slice(0, _strokes.size() - 1) as Array<Array<Number>>;
                }
                if (_strokes.size() > 0) {
                    _timer.start(method(:finish), PAUSE_MS, false);
                }
            }
        }
        WatchUi.requestUpdate();
    }

    // The watch turns a quick stroke to the right into a Back swipe. Back
    // that comes while drawing or right after a stroke is that swipe.
    function isStroking() as Boolean {
        return _drawing || System.getTimer() - _lastDragAt < SWIPE_BACK_MS;
    }

    // True when there is ink beyond a tap.
    function hasInk() as Boolean {
        for (var i = 0; i < _strokes.size(); i++) {
            if (InkPad.extent(_strokes[i]) >= TAP_SIZE) {
                return true;
            }
        }
        return false;
    }

    // Hands the current letter over now, without waiting for the pause.
    function finish() as Void {
        _timer.stop();
        _drawing = false;
        var strokes = _strokes;
        _strokes = [] as Array<Array<Number>>;
        var listener = _onLetter;
        if (strokes.size() > 0 && listener != null) {
            listener.invoke(strokes);
        }
        WatchUi.requestUpdate();
    }

    function clear() as Void {
        _timer.stop();
        _drawing = false;
        _strokes = [] as Array<Array<Number>>;
        WatchUi.requestUpdate();
    }

    // The view is hidden: no letter is delivered later.
    function pause() as Void {
        _timer.stop();
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(INK, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(6);
        for (var s = 0; s < _strokes.size(); s++) {
            var stroke = _strokes[s];
            if (stroke.size() == 2) {
                dc.fillCircle(stroke[0], stroke[1], 3);
            }
            for (var i = 2; i + 1 < stroke.size(); i += 2) {
                dc.drawLine(stroke[i - 2], stroke[i - 1], stroke[i], stroke[i + 1]);
            }
        }
        dc.setPenWidth(1);
    }

    private function extend(x as Number, y as Number) as Void {
        var stroke = _strokes[_strokes.size() - 1];
        var n = stroke.size();
        var dx = x - stroke[n - 2];
        var dy = y - stroke[n - 1];
        if (dx * dx + dy * dy >= MIN_STEP * MIN_STEP && n < MAX_STROKE_NUMBERS) {
            stroke.add(x);
            stroke.add(y);
        }
    }

    // The larger side of the stroke's bounding box in pixels.
    static function extent(stroke as Array<Number>) as Number {
        var minX = stroke[0];
        var maxX = stroke[0];
        var minY = stroke[1];
        var maxY = stroke[1];
        for (var i = 2; i + 1 < stroke.size(); i += 2) {
            minX = stroke[i] < minX ? stroke[i] : minX;
            maxX = stroke[i] > maxX ? stroke[i] : maxX;
            minY = stroke[i + 1] < minY ? stroke[i + 1] : minY;
            maxY = stroke[i + 1] > maxY ? stroke[i + 1] : maxY;
        }
        return (maxX - minX) > (maxY - minY) ? maxX - minX : maxY - minY;
    }
}

// Handwriting input: letters drawn anywhere on the screen, one at a time,
// with the same row of controls and send key as the keypad.
class InkView extends WatchUi.View {
    private var _title as String;
    private var _buffer as SlotBuffer;
    private var _pad as InkPad;
    private var _size as Number = 360;
    private var _placeholder as String;
    private var _gestures as String;
    private var _gesturesLeft as String;

    function initialize(title as String, buffer as SlotBuffer, pad as InkPad) {
        View.initialize();
        _title = title;
        _buffer = buffer;
        _pad = pad;
        _placeholder = Res.text(Rez.Strings.InkPlaceholder);
        _gestures = Res.text(Rez.Strings.InkGestures);
        _gesturesLeft = Res.text(Rez.Strings.InkGesturesLeft);
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _size = dc.getWidth();
    }

    function onHide() as Void {
        _pad.pause();
    }

    function size() as Number {
        return _size;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        InputChrome.draw(dc, _title, _buffer, :grid);
        if (_buffer.isEmpty()) {
            InputChrome.drawPlaceholder(dc, _placeholder);
        }
        if (!_pad.hasInk()) {
            dc.setColor(InputChrome.MUTED, Graphics.COLOR_TRANSPARENT);
            dc.drawText(_size / 2, _size * 48 / 100, Graphics.FONT_XTINY, _gestures, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            dc.drawText(_size / 2, _size * 58 / 100, Graphics.FONT_XTINY, _gesturesLeft, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
        _pad.draw(dc);
    }
}

// Drags draw; a letter is recognised after a pause and added as one keypad
// slot with the likely letters. A long stroke to the right adds a space, to
// the left deletes. Taps work the controls, Back clears the unfinished
// letter or deletes, the top button sends. Recognition runs in GlyphWorker
// while the next letter can already be drawn; results keep their order.
class InkDelegate extends WatchUi.BehaviorDelegate {
    private var _view as InkView;
    private var _buffer as SlotBuffer;
    private var _pad as InkPad;
    private var _recognizer as GlyphRecognizer;
    private var _submit as Method(slots as Array<String>) as Void;
    private var _switchMode as Method() as Void;
    private var _worker as GlyphWorker;
    // Send once the queued letters are read.
    private var _sendWhenDone as Boolean = false;

    function initialize(view as InkView, buffer as SlotBuffer, pad as InkPad, recognizer as GlyphRecognizer, submit as Method(slots as Array<String>) as Void, switchMode as Method() as Void) {
        BehaviorDelegate.initialize();
        _view = view;
        _buffer = buffer;
        _pad = pad;
        _recognizer = recognizer;
        _submit = submit;
        _switchMode = switchMode;
        _worker = new GlyphWorker(method(:onRead));
        pad.listen(method(:onLetter));
    }

    function onLetter(strokes as Array<Array<Number>>) as Void {
        _worker.add(new GlyphReader(strokes, _recognizer, Glyphs.gesture(strokes, _view.size())));
    }

    function onRead(reader as GlyphReader) as Void {
        if (reader.gesture == :space) {
            _buffer.addSpace();
        } else if (reader.gesture == :delete) {
            _buffer.deleteLast();
        } else if (reader.letters.length() > 0) {
            _buffer.addGuess(reader.letters);
        }
        WatchUi.requestUpdate();
        if (_sendWhenDone && !_worker.busy()) {
            _sendWhenDone = false;
            submit();
        }
    }

    function onDrag(event as WatchUi.DragEvent) as Boolean {
        _pad.drag(event);
        return true;
    }

    function onTap(event as WatchUi.ClickEvent) as Boolean {
        if (_pad.hasInk()) {
            return true;
        }
        var point = event.getCoordinates();
        var key = GridLayout.controlAt(point[0], point[1], _view.size());
        if (key == Keypad.KEY_DELETE) {
            _buffer.deleteLast();
            WatchUi.requestUpdate();
        } else if (key == Keypad.KEY_SEND) {
            submitWhenRead();
        } else if (key == Keypad.KEY_MODE) {
            _pad.clear();
            _worker.cancel();
            _switchMode.invoke();
        }
        return true;
    }

    // Finger moves are ink, not navigation.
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
            _pad.finish();
            submitWhenRead();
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
        } else if (_buffer.deleteLast()) {
            WatchUi.requestUpdate();
        } else if (!_worker.busy()) {
            _pad.clear();
            Nav.pop();
        }
        return true;
    }

    private function submitWhenRead() as Void {
        if (_worker.busy()) {
            _sendWhenDone = true;
        } else {
            submit();
        }
    }

    private function submit() as Void {
        if (_buffer.canSend()) {
            _submit.invoke(_buffer.slots());
        }
    }
}
