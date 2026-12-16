import { App, PluginSettingTab, Setting } from "obsidian";
import type SyncoraPlugin from "../main";
import { SYNC_INTERVAL } from "../settings/constants";

export class SyncoraSettingTab extends PluginSettingTab {
    constructor(
        app: App,
        private readonly syncora: SyncoraPlugin
    ) {
        super(app, syncora);
    }

    display(): void {
        const { containerEl } = this;

        containerEl.empty();

        containerEl.createEl("p", {
            text: "Настройки синхронизации хранилища."
        });

        this.displayConnectionSettings();
        this.displaySyncSettings();
        this.displayEncryptionSettings();
        this.displayAdvancedSettings();
    }

    private displayConnectionSettings(): void {
        const settings = this.syncora.settingsManager.get();

        new Setting(this.containerEl)
            .setName("Подключение к серверу")
            .setHeading();

        new Setting(this.containerEl)
            .setName("Адрес сервера")
            .setDesc("Адрес сервера синхронизации Syncora.")
            .addText(text => text
                .setPlaceholder("https://sync.example.com")
                .setValue(settings.connection.serverUrl)
                .onChange(async value => {
                    settings.connection.serverUrl = value.trim();

                    await this.syncora.settingsManager.save();
                }));
    }

    private displaySyncSettings(): void {
        const settings = this.syncora.settingsManager.get();

        new Setting(this.containerEl)
            .setName("Синхронизация")
            .setHeading();

        new Setting(this.containerEl)
            .setName("Синхронизация в реальном времени")
            .setDesc("Синхронизировать изменения при их обнаружении. При включении отключает периодическую синхронизацию. Функция пока находится в разработке.")
            .addToggle(toggle => toggle
                .setValue(settings.sync.realtimeSync)
                .onChange(async value => {
                    settings.sync.realtimeSync = value;

                    if (value) {
                        settings.sync.autoSync = false;
                    }

                    await this.syncora.settingsManager.save();

                    this.display();
                }));

        new Setting(this.containerEl)
            .setName("Периодическая синхронизация")
            .setDesc("Синхронизировать хранилище с сервером через заданные промежутки времени. При включении отключает синхронизацию в реальном времени.")
            .addToggle(toggle => toggle
                .setValue(settings.sync.autoSync)
                .onChange(async value => {
                    settings.sync.autoSync = value;

                    if (value) {
                        settings.sync.realtimeSync = false;
                    }

                    await this.syncora.settingsManager.save();

                    this.display();
                }));

        new Setting(this.containerEl)
            .setName("Интервал синхронизации")
            .setDesc("Период между запланированными синхронизациями в минутах.")
            .addSlider(slider => slider
                .setLimits(
                    SYNC_INTERVAL.MIN / 60,
                    SYNC_INTERVAL.MAX / 60,
                    SYNC_INTERVAL.STEP / 60
                )
                .setValue(settings.sync.syncInterval / 60)
                .setDynamicTooltip()
                .onChange(async value => {
                    settings.sync.syncInterval = value * 60;

                    await this.syncora.settingsManager.save();
                }));

        new Setting(this.containerEl)
            .setName("Синхронизация при запуске")
            .setDesc("Выполнять синхронизацию при загрузке расширения.")
            .addToggle(toggle => toggle
                .setValue(settings.sync.syncOnStartup)
                .onChange(async value => {
                    settings.sync.syncOnStartup = value;

                    await this.syncora.settingsManager.save();
                }));
    }

    private displayEncryptionSettings(): void {
        const settings = this.syncora.settingsManager.get();

        new Setting(this.containerEl)
            .setName("Шифрование")
            .setHeading();

        new Setting(this.containerEl)
            .setName("Сквозное шифрование")
            .setDesc("Шифрование данных на устройстве перед их отправкой на сервер. Функция пока находится в разработке.")
            .addToggle(toggle => toggle
                .setValue(settings.encryption.enabled)
                .onChange(async value => {
                    settings.encryption.enabled = value;

                    await this.syncora.settingsManager.save();
                }));
    }

    private displayAdvancedSettings(): void {
        const settings = this.syncora.settingsManager.get();

        new Setting(this.containerEl)
            .setName("Дополнительные настройки")
            .setHeading();

        new Setting(this.containerEl)
            .setName("Режим отладки")
            .setDesc("Включить расширенное журналирование для диагностики работы Syncora.")
            .addToggle(toggle => toggle
                .setValue(settings.advanced.debugMode)
                .onChange(async value => {
                    settings.advanced.debugMode = value;

                    await this.syncora.settingsManager.save();
                }));
    }
}