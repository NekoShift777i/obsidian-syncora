import type { Plugin } from "obsidian";
import type { SyncoraSettings } from "./types";
import { DEFAULT_SETTINGS } from "./defaults";

export class SettingsManager {
    private settings: SyncoraSettings;

    constructor(private readonly plugin: Plugin) {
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
    }

    public async save(): Promise<void> {
        await this.plugin.saveData(this.settings);
    }

    public get(): SyncoraSettings {
        return this.settings;
    }

    public async reset(): Promise<void> {
        this.settings = this.createDefaultSettings();
        await this.save();
    }
}