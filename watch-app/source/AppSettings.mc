import Toybox.Application;
import Toybox.Lang;

class ServerConfig {
    var baseUrl as String;
    var token as String;

    function initialize(baseUrl as String, token as String) {
        self.baseUrl = baseUrl;
        self.token = token;
    }
}

// Reads and checks the server URL and device token from app settings.
// Returns a ServerConfig or one of :settingsMissing, :badUrl, :badToken.
module AppSettings {
    const MIN_TOKEN_LENGTH = 43;
    const MAX_TOKEN_LENGTH = 512;

    function read() as ServerConfig or Symbol {
        return check(property("serverUrl", DevDefaults.SERVER_URL), property("deviceToken", DevDefaults.DEVICE_TOKEN));
    }

    function check(rawUrl as String, rawToken as String) as ServerConfig or Symbol {
        var url = TextUtil.trim(rawUrl);
        var token = TextUtil.trim(rawToken);
        if (url.length() == 0 || token.length() == 0) {
            return :settingsMissing;
        }
        var base = baseUrl(url);
        if (base == null) {
            return :badUrl;
        }
        if (!isToken(token)) {
            return :badToken;
        }
        return new ServerConfig(base, token);
    }

    // HTTPS only. Plain HTTP is accepted for a local host so the simulator can
    // reach the mock server; Garmin Connect Mobile refuses it on the watch.
    // Returns the URL without trailing slashes, or null.
    function baseUrl(url as String) as String or Null {
        var lower = url.toLower();
        var rest = "";
        var plainHttp = false;
        if (TextUtil.startsWith(lower, "https://")) {
            rest = TextUtil.slice(url, 8, url.length());
        } else if (TextUtil.startsWith(lower, "http://")) {
            rest = TextUtil.slice(url, 7, url.length());
            plainHttp = true;
        } else {
            return null;
        }

        var chars = rest.toCharArray();
        var hostEnd = chars.size();
        for (var i = 0; i < chars.size(); i++) {
            var c = chars[i];
            var n = c.toNumber();
            if (n <= 32 || n == 127 || c == '?' || c == '#' || c == '@') {
                return null;
            }
            if (c == '/' && hostEnd == chars.size()) {
                hostEnd = i;
            }
        }
        var host = TextUtil.slice(rest, 0, hostEnd).toLower();
        if (host.length() == 0 || (plainHttp && !isLocalHost(host))) {
            return null;
        }

        var all = url.toCharArray();
        var end = all.size();
        while (end > 0 && all[end - 1] == '/') {
            end -= 1;
        }
        return TextUtil.slice(url, 0, end);
    }

    function isLocalHost(host as String) as Boolean {
        var colon = host.find(":");
        var name = colon == null ? host : TextUtil.slice(host, 0, colon);
        return name.equals("127.0.0.1") || name.equals("localhost");
    }

    // At least 32 random bytes in Base64 URL-safe form, as the server expects.
    function isToken(token as String) as Boolean {
        var chars = token.toCharArray();
        if (chars.size() < MIN_TOKEN_LENGTH || chars.size() > MAX_TOKEN_LENGTH) {
            return false;
        }
        for (var i = 0; i < chars.size(); i++) {
            var n = chars[i].toNumber();
            var ok = (n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 97 && n <= 122) || n == 45 || n == 95;
            if (!ok) {
                return false;
            }
        }
        return true;
    }

    function property(key as String, fallback as String) as String {
        var value = null;
        try {
            value = Application.Properties.getValue(key);
        } catch (e) {
            value = null;
        }
        if (value instanceof String && (value as String).length() > 0) {
            return value as String;
        }
        return fallback;
    }
}
