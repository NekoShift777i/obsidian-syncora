import { App, Notice, PluginSettingTab, Setting, ToggleComponent } from "obsidian";
import type SyncoraPlugin from "../main";
import { SYNC_INTERVAL } from "../settings/constants";
import { SettingsRestoreModal } from "./settings-restore-modal";

const SETTINGS_SAVE_DELAY = {
    SERVER_URL: 1500,
    SYNC_INTERVAL: 1000
} as const;

export class SyncoraSettingTab extends PluginSettingTab {
    private displayRevision = 0;
    private lastSaveErrorNoticeAt = -Infinity;
    private readonly pendingChanges = new Set<() => void>();
    private restoreModal?: SettingsRestoreModal;
    private restoreModalOpening = false;

    constructor(
        app: App,
        private readonly syncora: SyncoraPlugin
    ) {
        super(app, syncora);
    }

    display(): void {
        this.restoreModal?.close();
        this.flushPendingChanges()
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
                this.displayBackupSettings();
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
                    ),
                    undefined,
                    SETTINGS_SAVE_DELAY.SERVER_URL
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
                    ),
                    undefined,
                    SETTINGS_SAVE_DELAY.SYNC_INTERVAL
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

    private displayBackupSettings(): void {
        const revision = this.displayRevision;

        new Setting(this.containerEl)
            .setName("Резервное копирование")
            .setHeading();

        new Setting(this.containerEl)
            .setName("Создание резервной копии")
            .setDesc("Сохранить резервную копию текущих настроек расширения.")
            .addButton(button => button
                .setButtonText("Создать")
                .onClick(() => this.runSettingsAction(
                    revision,
                    () => this.syncora.settingsManager.createBackup(),
                    "Syncora: резервная копия настроек создана.",
                    "Syncora: не удалось создать резервную копию настроек."
                )));

        new Setting(this.containerEl)
            .setName("Восстановление настроек")
            .setDesc("Восстановить настройки расширения из ранее созданной резервной копии.")
            .addButton(button => button
                .setButtonText("Восстановить")
                .onClick(() => this.openRestoreModal(revision)));
    }

    hide(): void {
        this.restoreModal?.close();
        this.flushPendingChanges();

        this.displayRevision++;

        super.hide();
    }

    private createChangeHandler<T>(
        save: (value: T) => Promise<void>,
        restore: () => void,
        onSuccess?: () => void,
        delayMs = 0
    ): (value: T) => void {
        const displayRevision = this.displayRevision;

        let changeRevision = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;

        let pending: {
            value: T;
            revision: number;
        } | undefined;

        const apply = async (
            value: T,
            revision: number
        ): Promise<void> => {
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

        const flush = (): void => {
            if (timer !== undefined) {
                clearTimeout(timer);

                timer = undefined;
            }

            const change = pending;

            pending = undefined;

            this.pendingChanges.delete(flush);

            if (change) {
                void apply(change.value, change.revision);
            }
        };

        return value => {
            if (displayRevision !== this.displayRevision) {
                return;
            }

            const revision = ++changeRevision;

            if (delayMs <= 0) {
                void apply(value, revision);

                return;
            }

            pending = {
                value,
                revision
            };

            if (timer !== undefined) {
                clearTimeout(timer);
            }

            this.pendingChanges.add(flush);

            timer = setTimeout(flush, delayMs);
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

    private flushPendingChanges(): void {
        for (const flush of [...this.pendingChanges]) {
            flush();
        }
    }

    private async runSettingsAction(
        expectedRevision: number,
        action: () => Promise<unknown>,
        successMessage: string,
        errorMessage: string
    ): Promise<void> {
        if (expectedRevision !== this.displayRevision) {
            return;
        }

        this.flushPendingChanges();

        const revision = ++this.displayRevision;

        this.containerEl.empty();

        this.containerEl.createEl("p", {
            text: "Выполняется операция с настройками..."
        });

        try {
            await action();

            new Notice(successMessage, 5000);
        } catch {
            new Notice(errorMessage, 5000);
        } finally {
            if (revision === this.displayRevision) {
                this.display();
            }
        }
    }

    private async openRestoreModal(revision: number): Promise<void> {
        if (
            revision !== this.displayRevision
            || this.restoreModal !== undefined
            || this.restoreModalOpening
        ) {
            return;
        }

        this.restoreModalOpening = true;

        try {
            const backups = await this.syncora.settingsManager.listBackups();

            if (revision !== this.displayRevision) {
                return;
            }

            const modal = new SettingsRestoreModal(
                this.syncora.app,
                backups,
                fileName => {
                    void this.runSettingsAction(
                        revision,
                        () => this.syncora.settingsManager.restore(fileName),
                        "Syncora: настройки восстановлены.",
                        "Syncora: не удалось восстановить настройки."
                    );
                },
                () => {
                    if (this.restoreModal === modal) {
                        this.restoreModal = undefined;
                    }
                }
            );

            this.restoreModal = modal;

            modal.open();
        } catch {
            this.restoreModal = undefined;

            new Notice(
                "Syncora: не удалось получить список резервных копий.",
                5000
            );
        } finally {
            this.restoreModalOpening = false;
        }
    }

    public prepareForUnload(): void {
        this.restoreModal?.close();
        this.flushPendingChanges();

        this.displayRevision++;
    }
}