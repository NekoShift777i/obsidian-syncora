import { Plugin } from "obsidian";
import { Logger } from "./core/logger";
import { SettingsManager } from "./settings/settings-manager";
import { SyncoraSettingTab } from "./ui/settings-tab";

export default class SyncoraPlugin extends Plugin {
    public settingsManager!: SettingsManager;
    public logger!: Logger;

    async onload(): Promise<void> {
        this.logger = new Logger(
            "Core",
            () => this.settingsManager?.get().advanced.debugMode ?? false
        );

        this.settingsManager = new SettingsManager(
            this,
            this.logger.child("Settings")
        );

        await this.settingsManager.load();

        this.addSettingTab(new SyncoraSettingTab(this.app, this));

        this.logger.info("Расширение загружено.");
    }

    onunload(): void {
        this.logger.info("Расширение выгружено.");
    }
}