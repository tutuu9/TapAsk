import Toybox.Lang;

// Fixture for the wrapping check: about 400 code points of Cyrillic text,
// explicit line breaks, an empty line and a word longer than a screen line.
module SampleText {
    const LONG_RU = "Короткие волны света сильнее рассеиваются в атмосфере.\nПоэтому синий свет приходит к нам со всего неба, а закат кажется красным.\n\nДлинное слово: электрофизиологическийэксперимент проверяет перенос по границе символа.\nЁжик, щука, юла и Ъ проверяют глифы кириллицы. Цифры 0123456789 и знаки: «кавычки», тире — и многоточие…";
}
