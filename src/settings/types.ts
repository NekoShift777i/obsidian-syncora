export interface ConnectionSettings {
    serverUrl: string;
}

export interface SyncSettings {
    realtimeSync: boolean;
    autoSync: boolean;
    syncInterval: number;
    syncOnStartup: boolean;
}

export interface EncryptionSettings {
    enabled: boolean;
}

export interface AdvancedSettings {
    debugMode: boolean;
}

export interface SyncoraSettings {
    schemaVersion: number;
    connection: ConnectionSettings;
    sync: SyncSettings;
    encryption: EncryptionSettings;
    advanced: AdvancedSettings;
}

export type SettingsValidationMode = "recover" | "strict";