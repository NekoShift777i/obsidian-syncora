import { normalizePath, type App, type Plugin } from "obsidian";
import type { SyncoraSettings } from "./types";
import { DEFAULT_SETTINGS } from "./defaults";
import type { Logger } from "../core/logger";
import { SettingsValidator } from "./settings-validator";
import { SettingsMigrator } from "./settings-migrator";
import { SettingsBackup } from "./settings-backup";

const PENDING_SETTINGS_OPERATIONS = Symbol.for(
    "syncora.pendingSettingsOperations"
);

type SyncoraApp = App & {
    [PENDING_SETTINGS_OPERATIONS]?: Promise<void>;
};

export class SettingsManager {
    private settings: SyncoraSettings;
    private readonly backup: SettingsBackup;
    private operationQueue: Promise<void> = Promise.resolve();
    private acceptingUpdates = true;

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

    private cloneSettings(
        settings: SyncoraSettings
    ): SyncoraSettings {
        return {
            schemaVersion: settings.schemaVersion,
            connection: { ...settings.connection },
            sync: { ...settings.sync },
            encryption: { ...settings.encryption },
            advanced: { ...settings.advanced }
        };
    }

    private createDefaultSettings(): SyncoraSettings {
        return this.cloneSettings(DEFAULT_SETTINGS);
    }

    private getSettingsPath(): string {
        const pluginDirectory = this.plugin.manifest.dir;

        if (!pluginDirectory) {
            throw new Error(
                "Не удалось определить каталог расширения Syncora."
            );
        }

        return normalizePath(`${pluginDirectory}/data.json`);
    }

    private getTemporarySettingsPath(): string {
        return `${this.getSettingsPath()}.tmp`;
    }

    private getPreviousSettingsPath(): string {
        return `${this.getSettingsPath()}.previous`;
    }

    private async readSavedSettings(): Promise<unknown> {
        const adapter = this.plugin.app.vault.adapter;
        const path = this.getSettingsPath();

        if (!(await adapter.exists(path))) {
            return undefined;
        }

        const content = await adapter.read(path);

        try {
            return JSON.parse(content);
        } catch {
            this.logger.error(
                "Файл настроек содержит некорректный JSON."
            );

            throw new Error(
                "Не удалось разобрать содержимое файла настроек Syncora."
            );
        }
    }

    private async writeSavedSettings(
        settings: SyncoraSettings
    ): Promise<boolean> {
        const adapter = this.plugin.app.vault.adapter;

        const path = this.getSettingsPath();
        const temporaryPath = this.getTemporarySettingsPath();
        const previousPath = this.getPreviousSettingsPath();

        await this.recoverInterruptedWrite();

        const stat = await adapter.stat(path);

        if (stat?.type === "folder") {
            throw new Error(
                "По пути файла настроек обнаружен каталог."
            );
        }

        const content = JSON.stringify(settings, null, 4);
        const currentContent = JSON.stringify(this.settings, null, 4);

        if (stat?.type === "file" && content === currentContent) {
            const savedContent = await adapter.read(path);

            if (savedContent === content) {
                return false;
            }
        }

        if (await adapter.exists(previousPath)) {
            throw new Error(
                "Обнаружена предыдущая копия настроек. Необходимо завершить восстановление."
            );
        }

        await adapter.write(temporaryPath, content);

        const writtenContent = await adapter.read(temporaryPath);

        if (writtenContent !== content) {
            throw new Error(
                "Содержимое временного файла настроек не соответствует исходным данным."
            );
        }

        try {
            if (stat?.type === "file") {
                await adapter.rename(path, previousPath);
            }

            await adapter.rename(temporaryPath, path);

            const savedContent = await adapter.read(path);

            if (savedContent !== content) {
                throw new Error(
                    "Не удалось подтвердить корректность записанных настроек."
                );
            }
        } catch (error) {
            try {
                await this.recoverInterruptedWrite();
            } catch {
                this.logger.error(
                    "Не удалось восстановить предыдущий файл настроек."
                );
            }

            throw error;
        }

        try {
            await this.cleanupWriteArtifacts();
        } catch {
            this.logger.warn(
                "Настройки сохранены, но не удалось удалить вспомогательные файлы."
            );
        }

        return true;
    }

    private async recoverInterruptedWrite(): Promise<void> {
        const adapter = this.plugin.app.vault.adapter;

        const path = this.getSettingsPath();
        const temporaryPath = this.getTemporarySettingsPath();
        const previousPath = this.getPreviousSettingsPath();

        const stat = await adapter.stat(path);
        const temporaryStat = await adapter.stat(temporaryPath);
        const previousStat = await adapter.stat(previousPath);

        if (
            stat?.type === "folder"
            || temporaryStat?.type === "folder"
            || previousStat?.type === "folder"
        ) {
            throw new Error(
                "По одному из путей файлов настроек обнаружен каталог."
            );
        }

        if (!stat && previousStat?.type === "file") {
            await adapter.rename(previousPath, path);

            this.logger.warn(
                "Обнаружена прерванная запись. Предыдущий файл настроек восстановлен."
            );
        }
    }

    private async cleanupWriteArtifacts(): Promise<void> {
        const adapter = this.plugin.app.vault.adapter;

        const paths = [
            this.getTemporarySettingsPath(),
            this.getPreviousSettingsPath()
        ];

        for (const path of paths) {
            const stat = await adapter.stat(path);

            if (!stat) {
                continue;
            }

            if (stat.type !== "file") {
                throw new Error(
                    "Не удалось очистить временные файлы настроек."
                );
            }

            await adapter.remove(path);

            this.logger.debug(
                `Удалён временный файл настроек: ${path}`
            );
        }
    }

    public async load(): Promise<void> {
        try {
            const app = this.plugin.app as SyncoraApp;
            const pending = app[PENDING_SETTINGS_OPERATIONS];

            if (pending) {
                await pending;
            }
            await this.recoverInterruptedWrite();
            const saved: unknown = await this.readSavedSettings();

            if (
                saved === null
                && await this.plugin.app.vault.adapter.exists(
                    this.getPreviousSettingsPath()
                )
            ) {
                throw new Error(
                    "Основной файл настроек содержит null при наличии предыдущей копии."
                );
            }

            const migration = SettingsMigrator.migrate(
                saved ?? this.createDefaultSettings(),
                this.logger
            );

            const validated = SettingsValidator.validate(
                migration.data,
                this.logger,
                "strict"
            );

            try {
                await this.cleanupWriteArtifacts();
            } catch {
                this.logger.warn(
                    "Не удалось удалить остатки прерванной записи настроек."
                );
            }

            if (migration.migrated) {
                await this.backup.create(
                    saved,
                    migration.fromVersion,
                    migration.toVersion
                );

                await this.writeSavedSettings(validated);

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

    private enqueueOperation<T>(
        operation: () => Promise<T>
    ): Promise<T> {
        const result = this.operationQueue.then(operation);

        this.operationQueue = result.then(
            () => undefined,
            () => undefined
        );

        return result;
    }

    public prepareForUnload(): void {
        this.acceptingUpdates = false;

        const app = this.plugin.app as SyncoraApp;

        const pending = Promise.all([
            app[PENDING_SETTINGS_OPERATIONS],
            this.waitForPendingOperations()
        ]).then(() => undefined);

        app[PENDING_SETTINGS_OPERATIONS] = pending;

        void pending.then(() => {
            if (app[PENDING_SETTINGS_OPERATIONS] === pending) {
                delete app[PENDING_SETTINGS_OPERATIONS];
            }
        });
    }

    public async waitForPendingOperations(): Promise<void> {
        let queue: Promise<void>;

        do {
            queue = this.operationQueue;

            await queue;
        } while (queue !== this.operationQueue);
    }

    private updateSettings(
        update: (settings: SyncoraSettings) => void
    ): Promise<void> {
        if (!this.acceptingUpdates) {
            return Promise.reject(
                new Error("Менеджер настроек завершает работу.")
            );
        }
        return this.enqueueOperation(async () => {
            const draft = this.cloneSettings(this.settings);

            update(draft);

            const validated = SettingsValidator.validate(
                draft,
                this.logger,
                "strict"
            );

            let written: boolean;

            try {
                written = await this.writeSavedSettings(validated);
            } catch (error) {
                this.logger.error(
                    "Не удалось сохранить настройки."
                );

                throw error;
            }

            this.settings = validated;

            this.logger.debug(
                written
                    ? "Настройки сохранены."
                    : "Настройки не изменились. Запись пропущена."
            );
        });
    }

    public setServerUrl(value: string): Promise<void> {
        return this.updateSettings(settings => {
            settings.connection.serverUrl = value.trim();
        });
    }

    public setRealtimeSync(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.realtimeSync = value;

            if (value) {
                settings.sync.autoSync = false;
            }
        });
    }

    public setAutoSync(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.autoSync = value;

            if (value) {
                settings.sync.realtimeSync = false;
            }
        });
    }

    public setSyncInterval(value: number): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.syncInterval = value;
        });
    }

    public setSyncOnStartup(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.sync.syncOnStartup = value;
        });
    }

    public setEncryptionEnabled(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.encryption.enabled = value;
        });
    }

    public setDebugMode(value: boolean): Promise<void> {
        return this.updateSettings(settings => {
            settings.advanced.debugMode = value;
        });
    }

    public get(): SyncoraSettings {
        return this.cloneSettings(this.settings);
    }

    public async reset(): Promise<void> {
        await this.updateSettings(settings => {
            Object.assign(
                settings,
                this.createDefaultSettings()
            );
        });

        this.logger.info(
            "Настройки сброшены до значений по умолчанию."
        );
    }

    public restore(fileName: string): Promise<void> {
        if (!this.acceptingUpdates) {
            return Promise.reject(
                new Error("Менеджер настроек завершает работу.")
            );
        }

        return this.enqueueOperation(async () => {
            try {
                const saved = await this.backup.read(fileName);

                const migration = SettingsMigrator.migrate(
                    saved,
                    this.logger
                );

                const validated = SettingsValidator.validate(
                    migration.data,
                    this.logger,
                    "strict"
                );

                await this.backup.create(
                    this.settings,
                    this.settings.schemaVersion,
                    this.settings.schemaVersion
                );

                await this.writeSavedSettings(validated);

                this.settings = validated;

                this.logger.info(
                    "Настройки восстановлены из резервной копии."
                );
            } catch (error) {
                this.logger.error(
                    "Не удалось восстановить настройки из резервной копии."
                );

                throw error;
            }
        });
    }

    public listBackups(): Promise<string[]> {
        if (!this.acceptingUpdates) {
            return Promise.reject(
                new Error("Менеджер настроек завершает работу.")
            );
        }

        return this.enqueueOperation(() => {
            return this.backup.list();
        });
    }

    public createBackup(): Promise<string> {
        if (!this.acceptingUpdates) {
            return Promise.reject(
                new Error("Менеджер настроек завершает работу.")
            );
        }

        return this.enqueueOperation(() => {
            return this.backup.create(
                this.settings,
                this.settings.schemaVersion,
                this.settings.schemaVersion
            );
        });
    }
}