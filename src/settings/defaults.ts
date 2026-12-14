import type { SyncoraSettings } from "./types";

export const DEFAULT_SETTINGS: SyncoraSettings = {
    schemaVersion: 1,
    connection: {
        serverUrl: ""
    },
    sync: {
        autoSync: false,
        syncInterval: 300,
        syncOnStartup: false
    },
    encryption: {
        enabled: false
    },
    advanced: {
        debugMode: false
    }
};