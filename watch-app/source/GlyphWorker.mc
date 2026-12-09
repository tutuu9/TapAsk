import Toybox.Lang;
import Toybox.Timer;

// One finished drawing on its way to a result: a gesture, or a letter that is
// encoded a few grid cells at a time and then scored a few templates at a
// time. Each step stays far below the Connect IQ watchdog limit, which the
// whole job at once exceeds on the watch.
class GlyphReader {
    const CELLS_PER_STEP = 8;
    const TEMPLATES_PER_STEP = 12;

    // :space, :delete or null for a letter.
    var gesture as Symbol or Null;
    // Caller data, such as the letter asked for during training.
    var tag as String or Null = null;
    // Slot letters when a recognizer was given; empty when nothing was read.
    var letters as String = "";
    var glyph as ByteArray or Null = null;

    private var _strokes as Array<Array<Number>>;
    private var _recognizer as GlyphRecognizer or Null;
    private var _encoder as GlyphEncoder or Null = null;
    private var _best as Dictionary<String, Number> = {} as Dictionary<String, Number>;
    private var _next as Number = 0;
    private var _encoded as Boolean = false;

    function initialize(strokes as Array<Array<Number>>, recognizer as GlyphRecognizer or Null, gesture as Symbol or Null) {
        _strokes = strokes;
        _recognizer = recognizer;
        self.gesture = gesture;
    }

    // Does the next piece of work; true when the result is ready.
    function step() as Boolean {
        if (gesture != null) {
            return true;
        }
        var encoder = _encoder;
        if (encoder == null) {
            encoder = new GlyphEncoder(_strokes);
            _encoder = encoder;
            return !encoder.isValid();
        }
        if (!_encoded) {
            _encoded = encoder.step(CELLS_PER_STEP);
            if (_encoded) {
                glyph = encoder.bytes();
            }
            return _encoded && _recognizer == null;
        }
        var recognizer = _recognizer as GlyphRecognizer;
        recognizer.scoreRange(glyph as ByteArray, _next, _next + TEMPLATES_PER_STEP, _best);
        _next += TEMPLATES_PER_STEP;
        if (_next < recognizer.count()) {
            return false;
        }
        letters = GlyphRecognizer.slotOf(GlyphRecognizer.order(_best));
        return true;
    }
}

// Runs readers one after another, one step per timer tick, and hands each
// finished reader to the listener in the order they were added.
class GlyphWorker {
    const TICK_MS = 50;

    private var _queue as Array<GlyphReader> = [] as Array<GlyphReader>;
    private var _timer as Timer.Timer;
    private var _onDone as Method(reader as GlyphReader) as Void;
    private var _running as Boolean = false;

    function initialize(onDone as Method(reader as GlyphReader) as Void) {
        _timer = new Timer.Timer();
        _onDone = onDone;
    }

    function add(reader as GlyphReader) as Void {
        _queue.add(reader);
        if (!_running) {
            _running = true;
            _timer.start(method(:tick), TICK_MS, true);
        }
    }

    function busy() as Boolean {
        return _queue.size() > 0;
    }

    // Drops unfinished work, for a closed screen.
    function cancel() as Void {
        _timer.stop();
        _running = false;
        _queue = [] as Array<GlyphReader>;
    }

    function tick() as Void {
        if (_queue.size() == 0) {
            _timer.stop();
            _running = false;
            return;
        }
        var reader = _queue[0];
        if (reader.step()) {
            _queue = _queue.slice(1, null) as Array<GlyphReader>;
            if (_queue.size() == 0) {
                _timer.stop();
                _running = false;
            }
            _onDone.invoke(reader);
        }
    }
}
