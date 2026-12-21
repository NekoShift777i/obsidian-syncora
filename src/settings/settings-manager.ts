import { normalizePath, type Plugin } from "obsidian";
import type { SyncoraSettings } from "./types";
import { DEFAULT_SETTINGS } from "./defaults";
import type { Logger } from "../core/logger";
import { SettingsValidator } from "./settings-validator";
import { SettingsMigrator } from "./settings-migrator";
import { SettingsBackup } from "./settings-backup";

export class SettingsManager {
    private settings: SyncoraSettings;
    private readonly backup: SettingsBackup;

    constructor(
        private readonly plugin: Plugin,
        private readonly logger: Logger
    ) {
        this.settings = this.createDefaultSettings();
        this.backup = new SettingsBackup(
            plugin,
            logger.child("SettingsBackup")
        );
    }

    private cloneSettings(
        settings: SyncoraSettings
    ): SyncoraSettings {
        return {
            schemaVersion: settings.schemaVersion,
            connection: { ...settings.connection },
            sync: { ...settings.sync },
            encryption: { ...settings.encryption },
            advanced: { ...settings.advanced }
        };
    }

    private createDefaultSettings(): SyncoraSettings {
        return this.cloneSettings(DEFAULT_SETTINGS);
    }

    private operationQueue: Promise<void> = Promise.resolve();

    private async readSavedSettings(): Promise<unknown> {
        const adapter = this.plugin.app.vault.adapter;
        const pluginDirectory = this.plugin.manifest.dir;

        if (!pluginDirectory) {
            throw new Error(
                "Не удалось определить каталог расширения Syncora."
            );
        }

        const path = normalizePath(`${pluginDirectory}/data.json`);

        if (!(await adapter.exists(path))) {
            return undefined;
        }

        const content = await adapter.read(path);

        try {
            return JSON.parse(content);
        } catch {
            this.logger.error(
                "Файл настроек содержит некорректный JSON."
            );

            throw new Error(
                "Не удалось разобрать содержимое файла настроек Syncora."
            );
        }
    }

    public async load(): Promise<void> {
        try {
            const saved: unknown = await this.readSavedSettings();

            const migration = SettingsMigrator.migrate(
                saved ?? this.createDefaultSettings(),
                this.logger
            );

            const validated = SettingsValidator.validate(
                migration.data,
                this.logger,
                "strict"
            );

            if (migration.migrated) {
                await this.backup.create(
                    saved,
                    migration.fromVersion,
                    migration.toVersion
                );

                await this.plugin.saveData(validated);

                this.logger.info(
                    `Миграция настроек с версии ${migration.fromVersion} на ${migration.toVersion} успешно завершена.`
                );
            }

            this.settings = validated;

            this.logger.info("Настройки загружены.");
            this.logger.debug("Загрузка настроек завершена.");
        } catch (error) {
            this.logger.error("Не удалось загрузить настройки.");

            throw error;
        }
    }

    private enqueueOperation<T>(
        operation: () => Promise<T>
    ): Promise<T> {
        const result = this.operationQueue.then(operation);

        this.operationQueue = result.then(
            () => undefined,
            () => undefined
        );

        return result;
    }

    private updateSettings(
        update: (settings: SyncoraSettings) => void
    ): Promise<void> {
        return this.enqueueOperation(async () => {
            const draft = this.cloneSettings(this.settings);

            update(draft);

            const validated = SettingsValidator.validate(
                draft,
                this.logger,
                "strict"
            );

            try {
                await this.plugin.saveData(validated);
            } catch (error) {
                this.logger.error(
                    "Не удалось сохранить настройки."
                );

                throw error;
            }

            this.settings = validated;

            this.logger.debug("Настройки сохранены.");
        });
    }

    public setServerUrl(value: string): Promise<void> {
        return this.updateSettings(settings => {
            settings.connection.serverUrl = value.trim();
        });
    }

    public setRealtimeSync(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.realtimeSync = value;

            if (value) {
                settings.sync.autoSync = false;
            }
        });
    }

    public setAutoSync(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.autoSync = value;

            if (value) {
                settings.sync.realtimeSync = false;
            }
        });
    }

    public setSyncInterval(value: number): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.syncInterval = value;
        });
    }

    public setSyncOnStartup(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.syncOnStartup = value;
        });
    }

    public setEncryptionEnabled(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.encryption.enabled = value;
        });
    }

    public setDebugMode(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.advanced.debugMode = value;
        });
    }

    public async save(): Promise<void> {
        try {
            await this.plugin.saveData(this.settings);

            this.logger.debug("Настройки сохранены.");
        } catch (error) {
            this.logger.error("Не удалось сохранить настройки.");

            throw error;
        }
    }

    public get(): SyncoraSettings {
        return this.settings;
    }

    public async reset(): Promise<void> {
        await this.updateSettings(settings => {
            Object.assign(
                settings,
                this.createDefaultSettings()
            );
        });

        this.logger.info(
            "Настройки сброшены до значений по умолчанию."
        );
    }
}