import Toybox.Lang;

module TextUtil {
    function trim(text as String) as String {
        var chars = text.toCharArray();
        var start = 0;
        var end = chars.size();
        while (start < end && isSpace(chars[start])) {
            start += 1;
        }
        while (end > start && isSpace(chars[end - 1])) {
            end -= 1;
        }
        return slice(text, start, end);
    }

    function isSpace(c as Char) as Boolean {
        var n = c.toNumber();
        return n == 32 || (n >= 9 && n <= 13) || n == 160;
    }

    function slice(text as String, start as Number, end as Number) as String {
        var part = text.substring(start, end);
        if (part == null) {
            return "";
        }
        return part;
    }

    function startsWith(text as String, prefix as String) as Boolean {
        return text.length() >= prefix.length() && slice(text, 0, prefix.length()).equals(prefix);
    }
}
