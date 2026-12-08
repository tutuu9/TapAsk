import Toybox.Lang;
import Toybox.WatchUi;

module Res {
    function text(id as ResourceId) as String {
        return WatchUi.loadResource(id) as String;
    }
}
