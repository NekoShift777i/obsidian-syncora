import type { Plugin } from "obsidian";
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

    private createDefaultSettings(): SyncoraSettings {
        return {
            schemaVersion: DEFAULT_SETTINGS.schemaVersion,
            connection: { ...DEFAULT_SETTINGS.connection },
            sync: { ...DEFAULT_SETTINGS.sync },
            encryption: { ...DEFAULT_SETTINGS.encryption },
            advanced: { ...DEFAULT_SETTINGS.advanced }
        };
    }

    public async load(): Promise<void> {
        try {
            const saved: unknown = await this.plugin.loadData();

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
        this.settings = this.createDefaultSettings();

        await this.save();

        this.logger.info("Настройки сброшены до значений по умолчанию.");
    }
}