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
    private var _expectsAnswer as Boolean = false;
    private var _hadPreset as Boolean = false;

    function initialize() {
        _timer = new Timer.Timer();
    }

    function fetchPresets(config as ServerConfig, callback as Method(result as ApiResult) as Void) as Void {
        send(config, "/presets", null, false, callback);
    }

    function ask(config as ServerConfig, prompt as String, presetId as String or Null, callback as Method(result as ApiResult) as Void) as Void {
        var body = { "prompt" => prompt } as Dictionary<Object, Object>;
        if (presetId != null) {
            body["presetId"] = presetId;
        }
        send(config, "/ask", body, presetId != null, callback);
    }

    function cancel() as Void {
        _generation += 1;
        _callback = null;
        _timer.stop();
    }

    private function send(config as ServerConfig, path as String, body as Dictionary<Object, Object> or Null, hadPreset as Boolean, callback as Method(result as ApiResult) as Void) as Void {
        cancel();
        _callback = callback;
        _expectsAnswer = body != null;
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
        deliver(_expectsAnswer ? ApiParse.answerResult(code, data, _hadPreset) : ApiParse.presetsResult(code, data));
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
