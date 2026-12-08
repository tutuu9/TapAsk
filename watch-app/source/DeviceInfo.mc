import Toybox.Application;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Collects facts needed to record the test device. Settings are reported only
// as set or empty, their values never leave the properties store.
module DeviceInfo {
    function describe() as String {
        var settings = System.getDeviceSettings();
        var lines = [] as Array<String>;

        lines.add(line(Rez.Strings.InfoTextPicker, Res.text((WatchUi has :TextPicker) ? Rez.Strings.Yes : Rez.Strings.No)));
        lines.add(line(Rez.Strings.InfoApi, joinVersion(settings.monkeyVersion)));

        var firmware = Res.text(Rez.Strings.Unknown);
        if (settings has :firmwareVersion) {
            firmware = formatFirmware(settings.firmwareVersion);
        }
        lines.add(line(Rez.Strings.InfoFirmware, firmware));

        var partNumber = Res.text(Rez.Strings.Unknown);
        if (settings has :partNumber) {
            partNumber = settings.partNumber;
        }
        lines.add(line(Rez.Strings.InfoPart, partNumber));

        lines.add(line(Rez.Strings.InfoScreen, settings.screenWidth.toString() + "x" + settings.screenHeight.toString()));
        lines.add(line(Rez.Strings.InfoServerUrl, presence("serverUrl")));
        lines.add(line(Rez.Strings.InfoDeviceToken, presence("deviceToken")));

        var text = "";
        for (var i = 0; i < lines.size(); i++) {
            if (i > 0) {
                text += "\n";
            }
            text += lines[i];
        }
        return text;
    }

    function line(label as ResourceId, value as String) as String {
        return Res.text(label) + ": " + value;
    }

    function joinVersion(parts as Array<Number>) as String {
        var out = "";
        for (var i = 0; i < parts.size(); i++) {
            if (i > 0) {
                out += ".";
            }
            out += parts[i].toString();
        }
        return out;
    }

    // Garmin shows firmware as major.minor with a two-digit minor, e.g. 19.05.
    function formatFirmware(parts as Array<Number>) as String {
        if (parts.size() < 2) {
            return joinVersion(parts);
        }
        return parts[0].toString() + "." + parts[1].format("%02d");
    }

    function presence(key as String) as String {
        var value = null;
        try {
            value = Application.Properties.getValue(key);
        } catch (e) {
            value = null;
        }
        var isSet = false;
        if (value instanceof String) {
            isSet = (value as String).length() > 0;
        }
        return Res.text(isSet ? Rez.Strings.ValueSet : Rez.Strings.ValueEmpty);
    }
}
