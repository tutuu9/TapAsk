import Toybox.Graphics;
import Toybox.Lang;

// Splits text into lines that fit a pixel width for the given font.
// Keeps explicit line breaks, wraps on spaces and breaks words that are wider
// than a line on character boundaries.
module TextLayout {
    function wrap(dc as Graphics.Dc, text as String, font as Graphics.FontType, maxWidth as Number) as Array<String> {
        var lines = [] as Array<String>;
        var paragraphs = split(text, '\n');
        for (var i = 0; i < paragraphs.size(); i++) {
            wrapParagraph(dc, paragraphs[i], font, maxWidth, lines);
        }
        return lines;
    }

    function split(text as String, separator as Char) as Array<String> {
        var parts = [] as Array<String>;
        var chars = text.toCharArray();
        var current = "";
        for (var i = 0; i < chars.size(); i++) {
            var c = chars[i];
            if (c == separator) {
                parts.add(current);
                current = "";
            } else {
                current = current + c.toString();
            }
        }
        parts.add(current);
        return parts;
    }

    function wrapParagraph(dc as Graphics.Dc, paragraph as String, font as Graphics.FontType, maxWidth as Number, lines as Array<String>) as Void {
        var words = split(paragraph, ' ');
        var current = "";
        for (var i = 0; i < words.size(); i++) {
            var word = words[i];
            if (word.length() == 0) {
                continue;
            }
            var candidate = current.length() == 0 ? word : current + " " + word;
            if (dc.getTextWidthInPixels(candidate, font) <= maxWidth) {
                current = candidate;
                continue;
            }
            if (current.length() > 0) {
                lines.add(current);
                current = "";
            }
            if (dc.getTextWidthInPixels(word, font) <= maxWidth) {
                current = word;
            } else {
                current = breakWord(dc, word, font, maxWidth, lines);
            }
        }
        // An empty paragraph stays as an empty line.
        lines.add(current);
    }

    // Adds full-width pieces of the word to lines and returns the remainder.
    function breakWord(dc as Graphics.Dc, word as String, font as Graphics.FontType, maxWidth as Number, lines as Array<String>) as String {
        var chars = word.toCharArray();
        var current = "";
        for (var i = 0; i < chars.size(); i++) {
            var candidate = current + chars[i].toString();
            if (current.length() > 0 && dc.getTextWidthInPixels(candidate, font) > maxWidth) {
                lines.add(current);
                current = chars[i].toString();
            } else {
                current = candidate;
            }
        }
        return current;
    }
}
