import { Plugin } from "obsidian";
import { SettingsManager } from "./settings/settings-manager";

export default class SyncoraPlugin extends Plugin {
    public settingsManager!: SettingsManager;

    async onload(): Promise<void> {
        this.settingsManager = new SettingsManager(this);

        await this.settingsManager.load();

        console.log("Syncora: настройки загружены.");
        console.log("Syncora: расширение загружено.");
    }

    onunload(): void {
        console.log("Syncora: расширение выгружено.");
    }
}