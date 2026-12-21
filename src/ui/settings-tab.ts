import { App, Notice, PluginSettingTab, Setting, ToggleComponent } from "obsidian";
import type SyncoraPlugin from "../main";
import { SYNC_INTERVAL } from "../settings/constants";

export class SyncoraSettingTab extends PluginSettingTab {
    private displayRevision = 0;
    private lastSaveErrorNoticeAt = -Infinity;

    constructor(
        app: App,
        private readonly syncora: SyncoraPlugin
    ) {
        super(app, syncora);
    }

    display(): void {
        const revision = ++this.displayRevision;
        const { containerEl } = this;

        containerEl.empty();

        containerEl.createEl("p", {
            text: "Загрузка настроек..."
        });

        void this.syncora.settingsManager
            .waitForPendingOperations()
            .then(() => {
                if (revision !== this.displayRevision) {
                    return;
                }

                containerEl.empty();

                containerEl.createEl("p", {
                    text: "Настройки синхронизации хранилища."
                });

                this.displayConnectionSettings();
                this.displaySyncSettings();
                this.displayEncryptionSettings();
                this.displayAdvancedSettings();
            });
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
                .onChange(this.createChangeHandler<string>(
                    value => this.syncora.settingsManager.setServerUrl(value),
                    () => text.setValue(
                        this.syncora.settingsManager.get().connection.serverUrl
                    )
                )));
    }

    private displaySyncSettings(): void {
        const settings = this.syncora.settingsManager.get();

        let realtimeToggle: ToggleComponent | undefined;
        let autoToggle: ToggleComponent | undefined;

        const restoreSyncModes = (): void => {
            const current = this.syncora.settingsManager.get().sync;

            realtimeToggle?.setValue(current.realtimeSync);
            autoToggle?.setValue(current.autoSync);
        };

        const changeSyncMode = this.createChangeHandler<{
            mode: "realtime" | "auto";
            value: boolean;
        }>(
            ({ mode, value }) => mode === "realtime"
                ? this.syncora.settingsManager.setRealtimeSync(value)
                : this.syncora.settingsManager.setAutoSync(value),
            restoreSyncModes,
            restoreSyncModes
        );

        new Setting(this.containerEl)
            .setName("Синхронизация")
            .setHeading();

        new Setting(this.containerEl)
            .setName("Синхронизация в реальном времени")
            .setDesc("Синхронизировать изменения при их обнаружении. При включении отключает периодическую синхронизацию. Функция пока находится в разработке.")
            .addToggle(toggle => {
                realtimeToggle = toggle;

                toggle
                    .setValue(settings.sync.realtimeSync)
                    .onChange(value => {
                        if (value) {
                            autoToggle?.setValue(false);
                        }

                        return changeSyncMode({
                            mode: "realtime",
                            value
                        });
                    });
            });

        new Setting(this.containerEl)
            .setName("Периодическая синхронизация")
            .setDesc("Синхронизировать хранилище с сервером через заданные промежутки времени. При включении отключает синхронизацию в реальном времени.")
            .addToggle(toggle => {
                autoToggle = toggle;

                toggle
                    .setValue(settings.sync.autoSync)
                    .onChange(value => {
                        if (value) {
                            realtimeToggle?.setValue(false);
                        }

                        return changeSyncMode({
                            mode: "auto",
                            value
                        });
                    });
            });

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
                .onChange(this.createChangeHandler<number>(
                    value => this.syncora.settingsManager.setSyncInterval(value * 60),
                    () => slider.setValue(
                        this.syncora.settingsManager.get().sync.syncInterval / 60
                    )
                )));

        new Setting(this.containerEl)
            .setName("Синхронизация при запуске")
            .setDesc("Выполнять синхронизацию при загрузке расширения.")
            .addToggle(toggle => toggle
                .setValue(settings.sync.syncOnStartup)
                .onChange(this.createChangeHandler<boolean>(
                    value => this.syncora.settingsManager.setSyncOnStartup(value),
                    () => toggle.setValue(
                        this.syncora.settingsManager.get().sync.syncOnStartup
                    )
                )));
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
                .onChange(this.createChangeHandler<boolean>(
                    value => this.syncora.settingsManager.setEncryptionEnabled(value),
                    () => toggle.setValue(
                        this.syncora.settingsManager.get().encryption.enabled
                    )
                )));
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
                .onChange(this.createChangeHandler<boolean>(
                    value => this.syncora.settingsManager.setDebugMode(value),
                    () => toggle.setValue(
                        this.syncora.settingsManager.get().advanced.debugMode
                    )
                )));
    }

    hide(): void {
        this.displayRevision++;

        super.hide();
    }

    private createChangeHandler<T>(
        save: (value: T) => Promise<void>,
        restore: () => void,
        onSuccess?: () => void
    ): (value: T) => Promise<void> {
        const displayRevision = this.displayRevision;
        let changeRevision = 0;

        return async value => {
            const revision = ++changeRevision;

            try {
                await save(value);
            } catch {
                this.showSaveError();

                if (
                    displayRevision === this.displayRevision
                    && revision === changeRevision
                ) {
                    restore();
                }

                return;
            }

            if (
                displayRevision === this.displayRevision
                && revision === changeRevision
            ) {
                onSuccess?.();
            }
        };
    }

    private showSaveError(): void {
        const now = performance.now();

        if (now - this.lastSaveErrorNoticeAt < 5000) {
            return;
        }

        this.lastSaveErrorNoticeAt = now;

        new Notice(
            "Syncora: не удалось сохранить настройки.",
            5000
        );
    }
}