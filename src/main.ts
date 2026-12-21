import { Plugin } from "obsidian";
import { Logger } from "./core/logger";
import { SettingsManager } from "./settings/settings-manager";
import { SyncoraSettingTab } from "./ui/settings-tab";

export default class SyncoraPlugin extends Plugin {
    public settingsManager!: SettingsManager;
    public logger!: Logger;
    private settingsTab?: SyncoraSettingTab;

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

        this.settingsTab = new SyncoraSettingTab(this.app, this);

        this.addSettingTab(this.settingsTab);

        this.logger.info("Расширение загружено.");
    }

    onunload(): void {
        this.settingsTab?.prepareForUnload();

        this.settingsTab = undefined;

        this.settingsManager?.prepareForUnload();

        this.logger.info("Расширение выгружено.");
    }
}