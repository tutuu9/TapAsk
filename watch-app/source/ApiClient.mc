import Toybox.Communications;
import Toybox.Lang;
import Toybox.Timer;

// Network access for the watch. One request at a time: a new request,
// cancel() or the watch-side timeout makes earlier callbacks stale, and they
// are dropped by their generation number.
class ApiClient {
    // The watch shows its own timeout after 15 s (docs/API.md).
    const TIMEOUT_MS = 15000;

    private var _generation as Number = 0;
    private var _timer as Timer.Timer;
    private var _callback as Null or Method(result as ApiResult) as Void = null;
    // :presets, :answer or :decode: how to read the response.
    private var _kind as Symbol = :presets;
    private var _hadPreset as Boolean = false;

    function initialize() {
        _timer = new Timer.Timer();
    }

    function fetchPresets(config as ServerConfig, callback as Method(result as ApiResult) as Void) as Void {
        send(config, "/presets", null, :presets, false, callback);
    }

    function ask(config as ServerConfig, prompt as String, presetId as String or Null, callback as Method(result as ApiResult) as Void) as Void {
        var body = { "prompt" => prompt } as Dictionary<Object, Object>;
        if (presetId != null) {
            body["presetId"] = presetId;
        }
        send(config, "/ask", body, :answer, presetId != null, callback);
    }

    function decode(config as ServerConfig, slots as Array<String>, callback as Method(result as ApiResult) as Void) as Void {
        send(config, "/decode", { "slots" => slots } as Dictionary<Object, Object>, :decode, false, callback);
    }

    function cancel() as Void {
        _generation += 1;
        _callback = null;
        _timer.stop();
    }

    private function send(config as ServerConfig, path as String, body as Dictionary<Object, Object> or Null, kind as Symbol, hadPreset as Boolean, callback as Method(result as ApiResult) as Void) as Void {
        cancel();
        _callback = callback;
        _kind = kind;
        _hadPreset = hadPreset;

        var headers = {} as Dictionary;
        headers["Authorization"] = "Bearer " + config.token;
        var httpMethod = Communications.HTTP_REQUEST_METHOD_GET;
        if (body != null) {
            headers["Content-Type"] = Communications.REQUEST_CONTENT_TYPE_JSON;
            httpMethod = Communications.HTTP_REQUEST_METHOD_POST;
        }
        Communications.makeWebRequest(config.baseUrl + path, body, {
            :method => httpMethod,
            :headers => headers,
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON,
            :context => _generation
        }, method(:onResponse));
        _timer.start(method(:onTimeout), TIMEOUT_MS, false);
    }

    function onResponse(code as Number, data as Communications.ContentType or Null, context as Object) as Void {
        if (!(context instanceof Number) || (context as Number) != _generation || _callback == null) {
            return;
        }
        _timer.stop();
        if (_kind == :answer) {
            deliver(ApiParse.answerResult(code, data, _hadPreset));
        } else if (_kind == :decode) {
            deliver(ApiParse.decodeResult(code, data));
        } else {
            deliver(ApiParse.presetsResult(code, data));
        }
    }

    function onTimeout() as Void {
        if (_callback != null) {
            deliver(new ApiResult(0, :timeout));
        }
    }

    private function deliver(result as ApiResult) as Void {
        var callback = _callback;
        _generation += 1;
        _callback = null;
        if (callback != null) {
            callback.invoke(result);
        }
    }
}
