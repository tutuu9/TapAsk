import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// Status while a request runs or text input is open: a status line, the
// question and the seconds spent waiting. It can also run a short deferred
// action, used when the view stack must not change inside a picker callback.
class LoadingView extends WatchUi.View {
    const DETAIL_LINES = 3;
    const TICK_MS = 1000;
    const SOON_MS = 150;

    private var _status as String;
    private var _detail as String;
    private var _showElapsed as Boolean;
    private var _started as Number;
    private var _timer as Timer.Timer;
    private var _soon as Null or Method() as Void = null;
    private var _detailLines as Array<String> or Null = null;

    function initialize(status as String, detail as String, showElapsed as Boolean) {
        View.initialize();
        _status = status;
        _detail = detail;
        _showElapsed = showElapsed;
        _started = System.getTimer();
        _timer = new Timer.Timer();
    }

    function setStatus(status as String, detail as String, showElapsed as Boolean) as Void {
        _status = status;
        _detail = detail;
        _showElapsed = showElapsed;
        _started = System.getTimer();
        _detailLines = null;
        WatchUi.requestUpdate();
    }

    // Runs the action shortly, after the current input callback returns.
    function runSoon(action as Method() as Void) as Void {
        _soon = action;
        _timer.stop();
        _timer.start(method(:tick), SOON_MS, false);
    }

    function onShow() as Void {
        if (_soon == null) {
            _timer.start(method(:tick), TICK_MS, true);
        }
    }

    function onHide() as Void {
        if (_soon == null) {
            _timer.stop();
        }
    }

    function tick() as Void {
        var action = _soon;
        if (action != null) {
            _soon = null;
            action.invoke();
            return;
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var width = dc.getWidth();
        var height = dc.getHeight();
        var centerX = width / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        dc.drawText(centerX, height * 28 / 100, Graphics.FONT_SMALL, _status, Graphics.TEXT_JUSTIFY_CENTER);

        var lines = _detailLines;
        if (lines == null) {
            lines = TextLayout.wrap(dc, _detail, Graphics.FONT_XTINY, width * 70 / 100);
            _detailLines = lines;
        }
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        var lineHeight = dc.getFontHeight(Graphics.FONT_XTINY);
        var y = height * 43 / 100;
        var count = lines.size() < DETAIL_LINES ? lines.size() : DETAIL_LINES;
        for (var i = 0; i < count; i++) {
            var line = lines[i];
            if (i == DETAIL_LINES - 1 && lines.size() > DETAIL_LINES) {
                line += "…";
            }
            dc.drawText(centerX, y + i * lineHeight, Graphics.FONT_XTINY, line, Graphics.TEXT_JUSTIFY_CENTER);
        }

        if (_showElapsed) {
            var seconds = (System.getTimer() - _started) / 1000;
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(centerX, height * 72 / 100, Graphics.FONT_SMALL, seconds.toString() + " " + Res.text(Rez.Strings.Seconds), Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}

// Back cancels the request or input; on the root view it closes the app.
class LoadingDelegate extends WatchUi.BehaviorDelegate {
    private var _onBack as Null or Method() as Void;

    function initialize(onBack as Null or Method() as Void) {
        BehaviorDelegate.initialize();
        _onBack = onBack;
    }

    function onBack() as Boolean {
        var action = _onBack;
        if (action == null) {
            return false;
        }
        action.invoke();
        return true;
    }
}
