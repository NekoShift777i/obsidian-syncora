import type { Plugin } from "obsidian";
import type { SyncoraSettings } from "./types";
import { DEFAULT_SETTINGS } from "./defaults";
import type { Logger } from "../core/logger";

export class SettingsManager {
    private settings: SyncoraSettings;

    constructor(
        private readonly plugin: Plugin,
        private readonly logger: Logger
    ) {
        this.settings = this.createDefaultSettings();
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
            const saved = await this.plugin.loadData();
            const defaults = this.createDefaultSettings();

            this.settings = {
                schemaVersion: saved?.schemaVersion ?? defaults.schemaVersion,
                connection: {
                    ...defaults.connection,
                    ...saved?.connection
                },
                sync: {
                    ...defaults.sync,
                    ...saved?.sync
                },
                encryption: {
                    ...defaults.encryption,
                    ...saved?.encryption
                },
                advanced: {
                    ...defaults.advanced,
                    ...saved?.advanced
                }
            };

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