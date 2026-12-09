import Toybox.Communications;
import Toybox.Lang;

class Preset {
    var id as String;
    var isMode as Boolean;
    var label as String;
    // The ready question text; empty for modes.
    var prompt as String;

    function initialize(id as String, isMode as Boolean, label as String, prompt as String) {
        self.id = id;
        self.isMode = isMode;
        self.label = label;
        self.prompt = prompt;
    }
}

// Outcome of one request: presets, an answer or decoded candidates, or an
// error kind with the HTTP status or Garmin error code (0 for the watch-side
// timeout).
class ApiResult {
    var code as Number;
    var error as Symbol or Null;
    var presets as Array<Preset> or Null = null;
    var answer as String or Null = null;
    var candidates as Array<String> or Null = null;

    function initialize(code as Number, error as Symbol or Null) {
        self.code = code;
        self.error = error;
    }

    function errorKind() as Symbol {
        var kind = error;
        return kind == null ? :unknown : kind;
    }
}

// Turns raw responses into results by the HTTP contract in docs/API.md.
module ApiParse {
    const MAX_PRESETS = 6;
    const MAX_CANDIDATES = 3;

    function presetsResult(code as Number, data as Object or Null) as ApiResult {
        if (code != 200) {
            return new ApiResult(code, errorFor(code, data, false));
        }
        var list = presets(data);
        if (list == null) {
            return new ApiResult(code, :badResponse);
        }
        var result = new ApiResult(code, null);
        result.presets = list;
        return result;
    }

    function answerResult(code as Number, data as Object or Null, hadPreset as Boolean) as ApiResult {
        if (code != 200) {
            return new ApiResult(code, errorFor(code, data, hadPreset));
        }
        var text = answer(data);
        if (text == null) {
            return new ApiResult(code, :badResponse);
        }
        var result = new ApiResult(code, null);
        result.answer = text;
        return result;
    }

    function decodeResult(code as Number, data as Object or Null) as ApiResult {
        if (code != 200) {
            return new ApiResult(code, errorFor(code, data, false));
        }
        var list = candidates(data);
        if (list == null) {
            return new ApiResult(code, :badResponse);
        }
        var result = new ApiResult(code, null);
        result.candidates = list;
        return result;
    }

    // Non-empty strings from `candidates`, at most three; null when none.
    function candidates(data as Object or Null) as Array<String> or Null {
        if (!(data instanceof Dictionary)) {
            return null;
        }
        var list = (data as Dictionary)["candidates"];
        if (!(list instanceof Array)) {
            return null;
        }
        var items = list as Array<Object or Null>;
        var result = [] as Array<String>;
        for (var i = 0; i < items.size() && result.size() < MAX_CANDIDATES; i++) {
            var item = items[i];
            if (item instanceof String && (item as String).length() > 0) {
                result.add(item as String);
            }
        }
        return result.size() > 0 ? result : null;
    }

    // Unknown kinds and broken items are skipped so a newer server does not
    // break the menu. Returns null when the body is not a preset list.
    function presets(data as Object or Null) as Array<Preset> or Null {
        if (!(data instanceof Dictionary)) {
            return null;
        }
        var list = (data as Dictionary)["presets"];
        if (!(list instanceof Array)) {
            return null;
        }
        var items = list as Array<Object or Null>;
        var result = [] as Array<Preset>;
        for (var i = 0; i < items.size() && result.size() < MAX_PRESETS; i++) {
            var preset = parsePreset(items[i]);
            if (preset != null) {
                result.add(preset);
            }
        }
        return result;
    }

    function parsePreset(item as Object or Null) as Preset or Null {
        if (!(item instanceof Dictionary)) {
            return null;
        }
        var fields = item as Dictionary<String, Object or Null>;
        var id = fields["id"];
        var kind = fields["kind"];
        var label = fields["label"];
        if (!(id instanceof String) || !(label instanceof String)) {
            return null;
        }
        if ((id as String).length() == 0 || (label as String).length() == 0) {
            return null;
        }
        if ("mode".equals(kind)) {
            return new Preset(id as String, true, label as String, "");
        }
        if ("question".equals(kind)) {
            var prompt = fields["prompt"];
            if (prompt instanceof String && (prompt as String).length() > 0) {
                return new Preset(id as String, false, label as String, prompt as String);
            }
        }
        return null;
    }

    function answer(data as Object or Null) as String or Null {
        if (!(data instanceof Dictionary)) {
            return null;
        }
        var text = (data as Dictionary)["answer"];
        if (text instanceof String && (text as String).length() > 0) {
            return text as String;
        }
        return null;
    }

    function errorCode(data as Object or Null) as String or Null {
        if (!(data instanceof Dictionary)) {
            return null;
        }
        var code = (data as Dictionary)["error"];
        return code instanceof String ? code as String : null;
    }

    // Garmin may drop the body of an error response. A bare 400 for a request
    // with a preset is then treated as a stale preset list.
    function errorFor(code as Number, data as Object or Null, hadPreset as Boolean) as Symbol {
        if (code == 400) {
            var error = errorCode(data);
            if ("INVALID_PRESET".equals(error) || (error == null && hadPreset)) {
                return :invalidPreset;
            }
            return :rejected;
        }
        if (code == 401) {
            return :unauthorized;
        }
        if (code == 404) {
            return :notFound;
        }
        if (code == 413 || code == 415) {
            return :rejected;
        }
        if (code == 429) {
            return :rateLimited;
        }
        if (code == 503) {
            return :unavailable;
        }
        if (code == 504) {
            return :timeout;
        }
        if (code >= 500) {
            return :serverError;
        }
        if (code == Communications.BLE_SERVER_TIMEOUT || code == Communications.NETWORK_REQUEST_TIMED_OUT) {
            return :networkTimeout;
        }
        if (code == Communications.SECURE_CONNECTION_REQUIRED) {
            return :httpsRequired;
        }
        if (code == Communications.INVALID_HTTP_BODY_IN_NETWORK_RESPONSE ||
            code == Communications.INVALID_HTTP_HEADER_FIELDS_IN_NETWORK_RESPONSE ||
            code == Communications.UNSUPPORTED_CONTENT_TYPE_IN_RESPONSE) {
            return :badResponse;
        }
        if (code == Communications.NETWORK_RESPONSE_TOO_LARGE || code == Communications.NETWORK_RESPONSE_OUT_OF_MEMORY) {
            return :tooLarge;
        }
        if (code == Communications.BLE_ERROR ||
            code == Communications.BLE_HOST_TIMEOUT ||
            code == Communications.BLE_NO_DATA ||
            code == Communications.BLE_REQUEST_CANCELLED ||
            code == Communications.BLE_QUEUE_FULL ||
            code == Communications.BLE_UNKNOWN_SEND_ERROR ||
            code == Communications.BLE_CONNECTION_UNAVAILABLE ||
            code == Communications.REQUEST_CANCELLED ||
            code == Communications.REQUEST_CONNECTION_DROPPED) {
            return :noConnection;
        }
        return :unknown;
    }
}
