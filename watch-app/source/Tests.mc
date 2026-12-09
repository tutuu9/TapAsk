import Toybox.Communications;
import Toybox.Lang;
import Toybox.Test;

// Unit tests for settings checks and response parsing. Built only with
// monkeyc --unit-test and run with monkeydo ... /t (see README).
const TEST_TOKEN = "test-token-0123456789-abcdefghijklmnopqrstuvw";

(:test)
function settingsAcceptHttpsAndStripSlashes(logger as Test.Logger) as Boolean {
    var config = AppSettings.check("  https://watch.example/api// ", TEST_TOKEN);
    Test.assert(config instanceof ServerConfig);
    var server = config as ServerConfig;
    Test.assertEqual(server.baseUrl, "https://watch.example/api");
    Test.assertEqual(server.token, TEST_TOKEN);
    return true;
}

(:test)
function settingsReportMissingValues(logger as Test.Logger) as Boolean {
    Test.assertEqual(AppSettings.check("", TEST_TOKEN), :settingsMissing);
    Test.assertEqual(AppSettings.check("https://watch.example", "   "), :settingsMissing);
    return true;
}

(:test)
function settingsRejectBadUrls(logger as Test.Logger) as Boolean {
    var bad = [
        "watch.example",
        "ftp://watch.example",
        "http://watch.example",
        "http://localhost.evil.example",
        "https://",
        "https:///path",
        "https://watch.example/a b",
        "https://watch.example/?token=x",
        "https://user@watch.example"
    ] as Array<String>;
    for (var i = 0; i < bad.size(); i++) {
        Test.assertEqualMessage(AppSettings.check(bad[i], TEST_TOKEN), :badUrl, bad[i]);
    }
    return true;
}

(:test)
function settingsAllowPlainHttpOnlyLocally(logger as Test.Logger) as Boolean {
    Test.assert(AppSettings.check("http://127.0.0.1:8787", TEST_TOKEN) instanceof ServerConfig);
    Test.assert(AppSettings.check("HTTP://localhost:3000/", TEST_TOKEN) instanceof ServerConfig);
    return true;
}

(:test)
function settingsRejectBadTokens(logger as Test.Logger) as Boolean {
    Test.assertEqual(AppSettings.check("https://watch.example", "short"), :badToken);
    Test.assertEqual(AppSettings.check("https://watch.example", "<device-token>-0123456789-abcdefghijklmnopq"), :badToken);
    Test.assertEqual(AppSettings.check("https://watch.example", "токен-0123456789-abcdefghijklmnopqrstuvwxyz0"), :badToken);
    return true;
}

(:test)
function parsesPresetsAndSkipsBrokenItems(logger as Test.Logger) as Boolean {
    var data = {
        "presets" => [
            { "id" => "coffee", "kind" => "question", "label" => "Про кофе", "prompt" => "Почему кофе горчит?" },
            { "id" => "explain", "kind" => "mode", "label" => "Объясни проще" },
            { "id" => "future", "kind" => "poll", "label" => "Новый вид" },
            { "id" => "broken", "kind" => "question", "label" => "Без текста" },
            "not an object"
        ]
    };
    var result = ApiParse.presetsResult(200, data);
    var presets = result.presets as Array<Preset>;
    Test.assertEqual(presets.size(), 2);
    Test.assertEqual(presets[0].id, "coffee");
    Test.assert(!presets[0].isMode);
    Test.assertEqual(presets[0].prompt, "Почему кофе горчит?");
    Test.assert(presets[1].isMode);
    Test.assertEqual(presets[1].label, "Объясни проще");
    return true;
}

(:test)
function acceptsAnEmptyPresetList(logger as Test.Logger) as Boolean {
    var result = ApiParse.presetsResult(200, { "presets" => [] });
    Test.assert(result.error == null);
    Test.assertEqual((result.presets as Array<Preset>).size(), 0);
    return true;
}

(:test)
function treatsUnreadableBodiesAsBadResponse(logger as Test.Logger) as Boolean {
    Test.assertEqual(ApiParse.presetsResult(200, null).errorKind(), :badResponse);
    Test.assertEqual(ApiParse.presetsResult(200, "text").errorKind(), :badResponse);
    Test.assertEqual(ApiParse.presetsResult(200, { "presets" => "x" }).errorKind(), :badResponse);
    Test.assertEqual(ApiParse.answerResult(200, { "answer" => "" }, false).errorKind(), :badResponse);
    Test.assertEqual(ApiParse.answerResult(200, { "text" => "x" }, false).errorKind(), :badResponse);
    return true;
}

(:test)
function readsTheAnswer(logger as Test.Logger) as Boolean {
    var result = ApiParse.answerResult(200, { "answer" => "Строка 1\nСтрока 2" }, false);
    Test.assert(result.error == null);
    Test.assertEqual(result.answer as String, "Строка 1\nСтрока 2");
    return true;
}

(:test)
function mapsHttpErrors(logger as Test.Logger) as Boolean {
    Test.assertEqual(ApiParse.errorFor(400, { "error" => "INVALID_PRESET" }, false), :invalidPreset);
    Test.assertEqual(ApiParse.errorFor(400, { "error" => "INVALID_REQUEST" }, true), :rejected);
    Test.assertEqual(ApiParse.errorFor(400, null, true), :invalidPreset);
    Test.assertEqual(ApiParse.errorFor(400, null, false), :rejected);
    Test.assertEqual(ApiParse.errorFor(401, null, false), :unauthorized);
    Test.assertEqual(ApiParse.errorFor(404, null, false), :notFound);
    Test.assertEqual(ApiParse.errorFor(413, null, false), :rejected);
    Test.assertEqual(ApiParse.errorFor(429, null, false), :rateLimited);
    Test.assertEqual(ApiParse.errorFor(500, null, false), :serverError);
    Test.assertEqual(ApiParse.errorFor(503, null, false), :unavailable);
    Test.assertEqual(ApiParse.errorFor(504, null, false), :timeout);
    return true;
}

(:test)
function mapsGarminErrors(logger as Test.Logger) as Boolean {
    Test.assertEqual(ApiParse.errorFor(Communications.BLE_CONNECTION_UNAVAILABLE, null, false), :noConnection);
    Test.assertEqual(ApiParse.errorFor(Communications.BLE_HOST_TIMEOUT, null, false), :noConnection);
    Test.assertEqual(ApiParse.errorFor(Communications.REQUEST_CONNECTION_DROPPED, null, false), :noConnection);
    Test.assertEqual(ApiParse.errorFor(Communications.NETWORK_REQUEST_TIMED_OUT, null, false), :networkTimeout);
    Test.assertEqual(ApiParse.errorFor(Communications.SECURE_CONNECTION_REQUIRED, null, false), :httpsRequired);
    Test.assertEqual(ApiParse.errorFor(Communications.INVALID_HTTP_BODY_IN_NETWORK_RESPONSE, null, false), :badResponse);
    Test.assertEqual(ApiParse.errorFor(Communications.NETWORK_RESPONSE_TOO_LARGE, null, false), :tooLarge);
    Test.assertEqual(ApiParse.errorFor(-12345, null, false), :unknown);
    return true;
}

(:test)
function trimsWhitespace(logger as Test.Logger) as Boolean {
    Test.assertEqual(TextUtil.trim("  \n Вопрос \t"), "Вопрос");
    Test.assertEqual(TextUtil.trim("   "), "");
    Test.assertEqual(TextUtil.trim(""), "");
    return true;
}

(:test)
function slotBufferAddsGroupsLettersAndSpaces(logger as Test.Logger) as Boolean {
    var buffer = new SlotBuffer();
    Test.assert(!buffer.canSend());
    Test.assert(!buffer.deleteLast());
    buffer.addSpace();
    Test.assert(buffer.isEmpty());
    buffer.addGroup(6);
    buffer.addGroup(3);
    buffer.addSpace();
    buffer.addSpace();
    buffer.addLetter("k");
    Test.assert(buffer.canSend());
    Test.assertEqual(buffer.slots().size(), 4);
    Test.assertEqual(buffer.slots()[0], "tuv");
    Test.assertEqual(buffer.slots()[2], " ");
    Test.assertEqual(buffer.preview(), "·· k");
    Test.assert(buffer.lastGroup() == null);
    Test.assert(buffer.deleteLast());
    Test.assert(buffer.deleteLast());
    Test.assertEqual(buffer.lastGroup() as String, "jkl");
    return true;
}

(:test)
function slotBufferStopsAtTheServerLimit(logger as Test.Logger) as Boolean {
    var buffer = new SlotBuffer();
    for (var i = 0; i < 130; i++) {
        buffer.addGroup(0);
    }
    Test.assertEqual(buffer.slots().size(), 120);
    return true;
}

(:test)
function slotBufferWithOnlyASpaceCannotSend(logger as Test.Logger) as Boolean {
    var buffer = new SlotBuffer();
    buffer.addGroup(1);
    buffer.addSpace();
    buffer.deleteLast();
    buffer.deleteLast();
    Test.assert(!buffer.canSend());
    return true;
}

(:test)
function gridLayoutFindsKeys(logger as Test.Logger) as Boolean {
    // Cell centres on the 360 px design: columns 90, 180, 270; rows 133, 191, 249.
    Test.assertEqual(GridLayout.keyAt(90, 133, 360), 0);
    Test.assertEqual(GridLayout.keyAt(270, 133, 360), 2);
    Test.assertEqual(GridLayout.keyAt(180, 191, 360), 4);
    Test.assertEqual(GridLayout.keyAt(180, 249, 360), 7);
    Test.assertEqual(GridLayout.keyAt(270, 249, 360), Keypad.KEY_SPACE);
    Test.assertEqual(GridLayout.keyAt(276, 78, 360), Keypad.KEY_DELETE);
    Test.assertEqual(GridLayout.keyAt(180, 308, 360), Keypad.KEY_SEND);
    Test.assertEqual(GridLayout.keyAt(20, 180, 360), Keypad.KEY_NONE);
    Test.assertEqual(GridLayout.keyAt(180, 20, 360), Keypad.KEY_NONE);
    // Scaled screens map to the same keys.
    Test.assertEqual(GridLayout.keyAt(45, 66, 180), 0);
    return true;
}

(:test)
function gridKeysStayInsideTheRoundScreen(logger as Test.Logger) as Boolean {
    var corners = [
        [GridLayout.GRID_LEFT, GridLayout.GRID_TOP],
        [GridLayout.GRID_LEFT, GridLayout.GRID_TOP + GridLayout.CELL_HEIGHT * 3],
        [GridLayout.DELETE_RIGHT, GridLayout.DRAFT_TOP],
        [GridLayout.SEND_LEFT, GridLayout.SEND_BOTTOM]
    ] as Array<Array<Number>>;
    for (var i = 0; i < corners.size(); i++) {
        var dx = corners[i][0] - 180;
        var dy = corners[i][1] - 180;
        Test.assert(dx * dx + dy * dy < 180 * 180);
    }
    return true;
}

(:test)
function parsesDecodedCandidates(logger as Test.Logger) as Boolean {
    var data = { "candidates" => ["Why is the sky blue?", "", 7, "why is the sky blue", "a", "b"] };
    var result = ApiParse.decodeResult(200, data);
    var list = result.candidates as Array<String>;
    Test.assertEqual(list.size(), 3);
    Test.assertEqual(list[0], "Why is the sky blue?");
    Test.assertEqual(list[1], "why is the sky blue");
    Test.assertEqual(list[2], "a");
    Test.assertEqual(ApiParse.decodeResult(200, { "candidates" => [] }).errorKind(), :badResponse);
    Test.assertEqual(ApiParse.decodeResult(200, null).errorKind(), :badResponse);
    Test.assertEqual(ApiParse.decodeResult(429, { "error" => "RATE_LIMITED" }).errorKind(), :rateLimited);
    Test.assertEqual(ApiParse.decodeResult(400, null).errorKind(), :rejected);
    return true;
}
