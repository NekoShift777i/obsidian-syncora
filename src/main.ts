import { Plugin } from "obsidian";
import { SettingsManager } from "./settings/settings-manager";
import { SyncoraSettingTab } from "./ui/settings-tab";

export default class SyncoraPlugin extends Plugin {
    public settingsManager!: SettingsManager;

    async onload(): Promise<void> {
        this.settingsManager = new SettingsManager(this);

        await this.settingsManager.load();

        console.log("Syncora: настройки загружены.");

        this.addSettingTab(new SyncoraSettingTab(this.app, this));

        console.log("Syncora: расширение загружено.");
    }

    onunload(): void {
        console.log("Syncora: расширение выгружено.");
    }
}