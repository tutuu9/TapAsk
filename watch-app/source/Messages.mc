import Toybox.Lang;
import Toybox.WatchUi;

// User-facing texts for error kinds from AppSettings and ApiParse.
module Messages {
    function error(kind as Symbol, code as Number, hint as ResourceId or Null) as String {
        var text = Res.text(errorText(kind));
        if (code != 0) {
            text += " (" + Res.text(Rez.Strings.Code) + " " + code.toString() + ")";
        }
        if (hint != null) {
            text += "\n\n" + Res.text(hint);
        }
        return text;
    }

    function errorText(kind as Symbol) as ResourceId {
        if (kind == :settingsMissing) {
            return Rez.Strings.ErrSettingsMissing;
        }
        if (kind == :badUrl) {
            return Rez.Strings.ErrBadUrl;
        }
        if (kind == :badToken) {
            return Rez.Strings.ErrBadToken;
        }
        if (kind == :unauthorized) {
            return Rez.Strings.ErrUnauthorized;
        }
        if (kind == :notFound) {
            return Rez.Strings.ErrNotFound;
        }
        if (kind == :httpsRequired) {
            return Rez.Strings.ErrHttps;
        }
        if (kind == :rateLimited) {
            return Rez.Strings.ErrRateLimited;
        }
        if (kind == :noConnection) {
            return Rez.Strings.ErrNoConnection;
        }
        if (kind == :networkTimeout) {
            return Rez.Strings.ErrNetworkTimeout;
        }
        if (kind == :timeout) {
            return Rez.Strings.ErrTimeout;
        }
        if (kind == :unavailable) {
            return Rez.Strings.ErrUnavailable;
        }
        if (kind == :serverError) {
            return Rez.Strings.ErrServer;
        }
        if (kind == :badResponse) {
            return Rez.Strings.ErrBadResponse;
        }
        if (kind == :tooLarge) {
            return Rez.Strings.ErrTooLarge;
        }
        if (kind == :rejected) {
            return Rez.Strings.ErrRejected;
        }
        if (kind == :tooLong) {
            return Rez.Strings.ErrTooLong;
        }
        return Rez.Strings.ErrUnknown;
    }

    // Problems the user fixes in the app settings rather than by retrying.
    function needsSettings(kind as Symbol) as Boolean {
        return kind == :settingsMissing || kind == :badUrl || kind == :badToken ||
            kind == :unauthorized || kind == :notFound || kind == :httpsRequired;
    }
}
