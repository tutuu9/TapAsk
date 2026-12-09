import Toybox.Application;
import Toybox.Lang;
import Toybox.Math;
import Toybox.StringUtil;
import Toybox.WatchUi;

// Handwritten letter recognition. The same steps and constants as
// tools/glyphs.mjs, which builds the templates in resources/jsonData and
// explains the glyph format. Strokes are flat arrays [x0, y0, x1, y1, ...]
// in screen pixels.
module Glyphs {
    const POINTS = 24;
    const GRID = 8;
    const BINS = 4;
    const WEIGHT = 0.2;
    const SCALE = 100;
    const THIN = 0.3;
    const CELLS = 64;
    // Degrees per orientation bin.
    const STEP = 45;
    // Offset of the maps: cells, then orientations, one byte per point each.
    const MAPS = 48;
    const GLYPH_BYTES = 304;
    const RATIO = 1.2;
    const MAX_LETTERS = 3;
    const LETTERS = "abcdefghijklmnopqrstuvwxyz";

    // A single straight horizontal stroke across at least this share of the
    // screen is a gesture: to the right a space, to the left a delete.
    const GESTURE_MIN_WIDTH = 0.35;
    const GESTURE_MAX_SLOPE = 0.3;

    // POINTS points along the strokes, stretched into [0, 1] on both axes
    // (thin shapes keep their proportions and are centred): [xs, ys, stroke
    // ids], or null when there is no length.
    function resample(strokes as Array<Array<Number>>) as Array<Array<Float or Number>> or Null {
        var length = 0.0;
        for (var s = 0; s < strokes.size(); s++) {
            var stroke = strokes[s];
            for (var i = 2; i + 1 < stroke.size(); i += 2) {
                length += hypot(stroke[i] - stroke[i - 2], stroke[i + 1] - stroke[i - 1]);
            }
        }
        if (length <= 0.0) {
            return null;
        }
        var step = length / (POINTS - 1);
        var xs = [] as Array<Float>;
        var ys = [] as Array<Float>;
        var ids = [] as Array<Number>;
        var walked = 0.0;
        for (var s = 0; s < strokes.size(); s++) {
            var stroke = strokes[s];
            if (stroke.size() < 2) {
                continue;
            }
            var px = stroke[0].toFloat();
            var py = stroke[1].toFloat();
            if (xs.size() == 0) {
                xs.add(px);
                ys.add(py);
                ids.add(s);
            }
            for (var i = 2; i + 1 < stroke.size(); i += 2) {
                var x = stroke[i].toFloat();
                var y = stroke[i + 1].toFloat();
                var d = hypot(x - px, y - py);
                while (walked + d >= step && d > 0.0 && xs.size() < POINTS) {
                    var t = (step - walked) / d;
                    px += t * (x - px);
                    py += t * (y - py);
                    xs.add(px);
                    ys.add(py);
                    ids.add(s);
                    d = hypot(x - px, y - py);
                    walked = 0.0;
                }
                walked += d;
                px = x;
                py = y;
            }
        }
        var lastId = strokes.size() - 1;
        var last = strokes[lastId];
        while (xs.size() < POINTS) {
            xs.add(last[last.size() - 2].toFloat());
            ys.add(last[last.size() - 1].toFloat());
            ids.add(lastId);
        }
        var minX = xs[0];
        var maxX = xs[0];
        var minY = ys[0];
        var maxY = ys[0];
        for (var i = 1; i < POINTS; i++) {
            minX = xs[i] < minX ? xs[i] : minX;
            maxX = xs[i] > maxX ? xs[i] : maxX;
            minY = ys[i] < minY ? ys[i] : minY;
            maxY = ys[i] > maxY ? ys[i] : maxY;
        }
        var width = maxX - minX;
        var height = maxY - minY;
        var size = width > height ? width : height;
        var stretch = (width < height ? width : height) >= THIN * size;
        var scaleX = stretch ? width : size;
        var scaleY = stretch ? height : size;
        var offX = stretch ? 0.0 : (size - width) / 2;
        var offY = stretch ? 0.0 : (size - height) / 2;
        for (var i = 0; i < POINTS; i++) {
            xs[i] = (xs[i] - minX + offX) / scaleX;
            ys[i] = (ys[i] - minY + offY) / scaleY;
        }
        return [xs, ys, ids] as Array<Array<Float or Number>>;
    }

    // Glyph bytes for the strokes, or null when they have no length.
    function encode(strokes as Array<Array<Number>>) as ByteArray or Null {
        var points = resample(strokes);
        if (points == null) {
            return null;
        }
        var xs = points[0] as Array<Float>;
        var ys = points[1] as Array<Float>;
        var ids = points[2] as Array<Number>;
        var degrees = new [POINTS] as Array<Number>;
        // Orientation cost of each point for every bin, computed once.
        var turns = new [POINTS * BINS] as Array<Float>;
        var bytes = new [GLYPH_BYTES]b;
        for (var i = 0; i < POINTS; i++) {
            var a = (i > 0 && ids[i - 1] == ids[i]) ? i - 1 : i;
            var b = (i < POINTS - 1 && ids[i + 1] == ids[i]) ? i + 1 : i;
            var angle = Math.atan2(ys[b] - ys[a], xs[b] - xs[a]);
            if (angle < 0) {
                angle += Math.PI;
            }
            degrees[i] = Math.round(angle * 180 / Math.PI).toNumber() % 180;
            bytes[i] = cellOf(xs[i], ys[i]);
            bytes[POINTS + i] = degrees[i];
            for (var bin = 0; bin < BINS; bin++) {
                turns[i * BINS + bin] = WEIGHT * turn(bin * STEP, degrees[i]) / STEP;
            }
        }
        var distances = new [POINTS] as Array<Float>;
        for (var cell = 0; cell < CELLS; cell++) {
            var cx = ((cell % GRID) + 0.5) / GRID;
            var cy = ((cell / GRID) + 0.5) / GRID;
            for (var i = 0; i < POINTS; i++) {
                var dx = xs[i] - cx;
                var dy = ys[i] - cy;
                distances[i] = Math.sqrt(dx * dx + dy * dy).toFloat();
            }
            for (var bin = 0; bin < BINS; bin++) {
                var best = distances[0] + turns[bin];
                for (var i = 1; i < POINTS; i++) {
                    var cost = distances[i] + turns[i * BINS + bin];
                    if (cost < best) {
                        best = cost;
                    }
                }
                var value = Math.round(best * SCALE).toNumber();
                bytes[MAPS + bin * CELLS + cell] = value > 255 ? 255 : value;
            }
        }
        return bytes;
    }

    function score(input as ByteArray, template as ByteArray) as Number {
        var sum = 0;
        for (var i = 0; i < POINTS; i++) {
            sum += lookup(template, input[i], input[POINTS + i]) + lookup(input, template[i], template[POINTS + i]);
        }
        return sum;
    }

    // Map value for a point between the two bins around its orientation.
    function lookup(glyph as ByteArray, cell as Number, degrees as Number) as Number {
        var low = degrees / STEP;
        var high = (low + 1) % BINS;
        var part = degrees - low * STEP;
        return glyph[MAPS + low * CELLS + cell] * (STEP - part) + glyph[MAPS + high * CELLS + cell] * part;
    }

    // :space, :delete or null for a finished letter.
    function gesture(strokes as Array<Array<Number>>, screenSize as Number) as Symbol or Null {
        if (strokes.size() != 1) {
            return null;
        }
        var stroke = strokes[0];
        var n = stroke.size();
        if (n < 4) {
            return null;
        }
        var minY = stroke[1];
        var maxY = stroke[1];
        for (var i = 3; i < n; i += 2) {
            minY = stroke[i] < minY ? stroke[i] : minY;
            maxY = stroke[i] > maxY ? stroke[i] : maxY;
        }
        var dx = stroke[n - 2] - stroke[0];
        var width = dx < 0 ? -dx : dx;
        if (width < screenSize * GESTURE_MIN_WIDTH || (maxY - minY) > width * GESTURE_MAX_SLOPE) {
            return null;
        }
        return dx > 0 ? :space : :delete;
    }

    function fromBase64(text as String) as ByteArray {
        return StringUtil.convertEncodedString(text, {
            :fromRepresentation => StringUtil.REPRESENTATION_STRING_BASE64,
            :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY
        }) as ByteArray;
    }

    function toBase64(bytes as ByteArray) as String {
        return StringUtil.convertEncodedString(bytes, {
            :fromRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY,
            :toRepresentation => StringUtil.REPRESENTATION_STRING_BASE64
        }) as String;
    }

    function hypot(dx as Float or Number, dy as Float or Number) as Float {
        return Math.sqrt(dx * dx + dy * dy).toFloat();
    }

    function cellOf(x as Float, y as Float) as Number {
        var cx = Math.floor(x * GRID).toNumber();
        var cy = Math.floor(y * GRID).toNumber();
        cx = cx < 0 ? 0 : (cx > GRID - 1 ? GRID - 1 : cx);
        cy = cy < 0 ? 0 : (cy > GRID - 1 ? GRID - 1 : cy);
        return cy * GRID + cx;
    }

    // Orientation difference in degrees, 0..90.
    function turn(a as Number, b as Number) as Number {
        var d = a > b ? a - b : b - a;
        return d < 180 - d ? d : 180 - d;
    }
}

// The user's own samples from the training screen, newest last, as base64
// glyphs in Application.Storage under one key per letter.
module GlyphStore {
    const MAX_SAMPLES = 3;
    const PREFIX = "glyph_";

    function samples(letter as String) as Array<String> {
        var value = Application.Storage.getValue(PREFIX + letter);
        return value instanceof Array ? value as Array<String> : [] as Array<String>;
    }

    function add(letter as String, bytes as ByteArray) as Void {
        Application.Storage.setValue(PREFIX + letter, appended(samples(letter), Glyphs.toBase64(bytes)) as Array<Application.Storage.ValueType>);
    }

    // The list with the sample added and the oldest dropped over MAX_SAMPLES.
    function appended(list as Array<String>, sample as String) as Array<String> {
        var result = list.slice(0, null) as Array<String>;
        result.add(sample);
        if (result.size() > MAX_SAMPLES) {
            result = result.slice(result.size() - MAX_SAMPLES, null) as Array<String>;
        }
        return result;
    }
}

// Built-in templates plus the user's samples, loaded once per input session.
class GlyphRecognizer {
    private var _letters as Array<String> = [] as Array<String>;
    private var _glyphs as Array<ByteArray> = [] as Array<ByteArray>;

    function initialize(withSamples as Boolean) {
        var parts = [Rez.JsonData.Glyphs1, Rez.JsonData.Glyphs2, Rez.JsonData.Glyphs3] as Array<ResourceId>;
        for (var p = 0; p < parts.size(); p++) {
            var builtIn = WatchUi.loadResource(parts[p]) as Array<Array<String>>;
            for (var i = 0; i < builtIn.size(); i++) {
                add(builtIn[i][0], Glyphs.fromBase64(builtIn[i][1]));
            }
        }
        if (withSamples) {
            for (var i = 0; i < Glyphs.LETTERS.length(); i++) {
                var letter = TextUtil.slice(Glyphs.LETTERS, i, i + 1);
                var samples = GlyphStore.samples(letter);
                for (var k = 0; k < samples.size(); k++) {
                    add(letter, Glyphs.fromBase64(samples[k]));
                }
            }
        }
    }

    function add(letter as String, glyph as ByteArray) as Void {
        if (glyph.size() == Glyphs.GLYPH_BYTES) {
            _letters.add(letter);
            _glyphs.add(glyph);
        }
    }

    // Letters by their best score, lowest first: [[letter, score], ...].
    function rank(input as ByteArray) as Array<[String, Number]> {
        var best = {} as Dictionary<String, Number>;
        for (var i = 0; i < _glyphs.size(); i++) {
            var value = Glyphs.score(input, _glyphs[i]);
            var known = best[_letters[i]];
            if (known == null || value < known) {
                best[_letters[i]] = value;
            }
        }
        var keys = best.keys();
        var ranking = [] as Array<[String, Number]>;
        for (var i = 0; i < keys.size(); i++) {
            var entry = [keys[i], best[keys[i]] as Number] as [String, Number];
            var at = ranking.size();
            while (at > 0 && ranking[at - 1][1] > entry[1]) {
                at -= 1;
            }
            ranking = insert(ranking, at, entry);
        }
        return ranking;
    }

    // Letters for one keypad slot: the best one and close runners-up.
    function slot(input as ByteArray) as String {
        return GlyphRecognizer.slotOf(rank(input));
    }

    static function slotOf(ranking as Array<[String, Number]>) as String {
        if (ranking.size() == 0) {
            return "";
        }
        var limit = ranking[0][1] * Glyphs.RATIO;
        var letters = "";
        for (var i = 0; i < ranking.size() && i < Glyphs.MAX_LETTERS; i++) {
            if (ranking[i][1] <= limit) {
                letters += ranking[i][0];
            }
        }
        return letters;
    }

    private function insert(list as Array<[String, Number]>, at as Number, entry as [String, Number]) as Array<[String, Number]> {
        var result = list.slice(0, at) as Array<[String, Number]>;
        result.add(entry);
        result.addAll(list.slice(at, null));
        return result;
    }
}
