export type MigrationData = Record<string, unknown>;

export interface SettingsMigration {
    readonly fromVersion: number;
    readonly toVersion: number;

    migrate(data: MigrationData): MigrationData;
}

export interface MigrationResult {
    readonly data: unknown;
    readonly migrated: boolean;
    readonly fromVersion: number;
    readonly toVersion: number;
}