import Toybox.Lang;

// Fallback settings used when the app settings are empty. Release builds keep
// them empty. sim.jungle points the simulator at tools/mock-server.mjs with a
// made-up token that the mock server accepts; it is not a real secret.
(:releaseDefaults)
module DevDefaults {
    const SERVER_URL = "";
    const DEVICE_TOKEN = "";
}

(:simDefaults)
module DevDefaults {
    const SERVER_URL = "http://127.0.0.1:8787";
    const DEVICE_TOKEN = "sim-mock-token-not-a-secret-0000000000000000";
}
