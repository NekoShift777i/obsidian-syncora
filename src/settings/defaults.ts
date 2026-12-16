import type { SyncoraSettings } from "./types";
import { SYNC_INTERVAL, SETTINGS_SCHEMA_VERSION } from "./constants";

export const DEFAULT_SETTINGS: SyncoraSettings = {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    connection: {
        serverUrl: ""
    },
    sync: {
        realtimeSync: false,
        autoSync: false,
        syncInterval: SYNC_INTERVAL.DEFAULT,
        syncOnStartup: false
    },
    encryption: {
        enabled: false
    },
    advanced: {
        debugMode: false
    }
};