import type { Logger } from "../core/logger";
import type {
    ConnectionSettings,
    SyncSettings,
    EncryptionSettings,
    AdvancedSettings,
    SyncoraSettings,
    SettingsValidationMode
} from "./types";
import { DEFAULT_SETTINGS } from "./defaults";
import { SYNC_INTERVAL } from "./constants";
import { SchemaVersion } from "./schema-version";

export class SettingsValidator {
    private static isRecord(
        value: unknown
    ): value is Record<string, unknown> {
        return typeof value === "object"
            && value !== null
            && !Array.isArray(value);
    }

    private static isBoolean(
        value: unknown
    ): value is boolean {
        return typeof value === "boolean";
    }

    private static isString(
        value: unknown
    ): value is string {
        return typeof value === "string";
    }

    private static isIntegerInRange(
        value: unknown,
        min: number,
        max: number
    ): value is number {
        return typeof value === "number"
            && Number.isInteger(value)
            && value >= min
            && value <= max;
    }

    private static handleInvalid(
        message: string,
        mode: SettingsValidationMode,
        logger: Logger
    ): void {
        if (mode === "strict") {
            logger.error(message);

            throw new Error(message);
        }

        logger.warn(
            `${message} Используется значение по умолчанию.`
        );
    }

    public static validateConnection(
        value: unknown,
        logger: Logger,
        mode: SettingsValidationMode = "recover"
    ): ConnectionSettings {
        const defaults = DEFAULT_SETTINGS.connection;

        if (value === undefined) {
            if (mode === "strict") {
                this.handleInvalid(
                    "Отсутствует группа настроек подключения.",
                    mode,
                    logger
                );
            }

            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            this.handleInvalid(
                "Некорректная структура настроек подключения.",
                mode,
                logger
            );

            return { ...defaults };
        }

        const serverUrl = value.serverUrl;

        if (serverUrl === undefined) {
            if (mode === "strict") {
                this.handleInvalid(
                    "Отсутствует параметр connection.serverUrl.",
                    mode,
                    logger
                );
            }

            return { ...defaults };
        }

        if (!this.isString(serverUrl)) {
            this.handleInvalid(
                "Некорректное значение connection.serverUrl.",
                mode,
                logger
            );

            return { ...defaults };
        }

        return {
            serverUrl
        };
    }

    public static validateSync(
        value: unknown,
        logger: Logger,
        mode: SettingsValidationMode = "recover"
    ): SyncSettings {
        const defaults = DEFAULT_SETTINGS.sync;

        if (value === undefined) {
            if (mode === "strict") {
                this.handleInvalid(
                    "Отсутствует группа настроек синхронизации.",
                    mode,
                    logger
                );
            }

            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            this.handleInvalid(
                "Некорректная структура настроек синхронизации.",
                mode,
                logger
            );

            return { ...defaults };
        }

        const result: SyncSettings = { ...defaults };

        if (this.isBoolean(value.realtimeSync)) {
            result.realtimeSync = value.realtimeSync;
        } else if (
            value.realtimeSync !== undefined
            || mode === "strict"
        ) {
            this.handleInvalid(
                "Некорректное или отсутствующее значение sync.realtimeSync.",
                mode,
                logger
            );
        }

        if (this.isBoolean(value.autoSync)) {
            result.autoSync = value.autoSync;
        } else if (
            value.autoSync !== undefined
            || mode === "strict"
        ) {
            this.handleInvalid(
                "Некорректное или отсутствующее значение sync.autoSync.",
                mode,
                logger
            );
        }

        if (
            this.isIntegerInRange(
                value.syncInterval,
                SYNC_INTERVAL.MIN,
                SYNC_INTERVAL.MAX
            )
            && (value.syncInterval - SYNC_INTERVAL.MIN) % SYNC_INTERVAL.STEP === 0
        ) {
            result.syncInterval = value.syncInterval;
        } else if (
            value.syncInterval !== undefined
            || mode === "strict"
        ) {
            this.handleInvalid(
                "Некорректное или отсутствующее значение sync.syncInterval.",
                mode,
                logger
            );
        }

        if (this.isBoolean(value.syncOnStartup)) {
            result.syncOnStartup = value.syncOnStartup;
        } else if (
            value.syncOnStartup !== undefined
            || mode === "strict"
        ) {
            this.handleInvalid(
                "Некорректное или отсутствующее значение sync.syncOnStartup.",
                mode,
                logger
            );
        }

        if (result.realtimeSync && result.autoSync) {
            const message =
                "Одновременно включены два режима автоматической синхронизации.";

            if (mode === "strict") {
                this.handleInvalid(
                    message,
                    mode,
                    logger
                );
            }

            result.autoSync = false;

            logger.warn(
                `${message} Периодическая синхронизация отключена.`
            );
        }

        return result;
    }

    public static validateEncryption(
        value: unknown,
        logger: Logger,
        mode: SettingsValidationMode = "recover"
    ): EncryptionSettings {
        const defaults = DEFAULT_SETTINGS.encryption;

        if (value === undefined) {
            if (mode === "strict") {
                this.handleInvalid(
                    "Отсутствует группа настроек шифрования.",
                    mode,
                    logger
                );
            }

            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            this.handleInvalid(
                "Некорректная структура настроек шифрования.",
                mode,
                logger
            );

            return { ...defaults };
        }

        const result: EncryptionSettings = { ...defaults };

        if (this.isBoolean(value.enabled)) {
            result.enabled = value.enabled;
        } else if (
            value.enabled !== undefined
            || mode === "strict"
        ) {
            this.handleInvalid(
                "Некорректное или отсутствующее значение encryption.enabled.",
                mode,
                logger
            );
        }

        return result;
    }

    public static validateAdvanced(
        value: unknown,
        logger: Logger,
        mode: SettingsValidationMode = "recover"
    ): AdvancedSettings {
        const defaults = DEFAULT_SETTINGS.advanced;

        if (value === undefined) {
            if (mode === "strict") {
                this.handleInvalid(
                    "Отсутствует группа дополнительных настроек.",
                    mode,
                    logger
                );
            }

            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            this.handleInvalid(
                "Некорректная структура дополнительных настроек.",
                mode,
                logger
            );

            return { ...defaults };
        }

        const result: AdvancedSettings = { ...defaults };

        if (this.isBoolean(value.debugMode)) {
            result.debugMode = value.debugMode;
        } else if (
            value.debugMode !== undefined
            || mode === "strict"
        ) {
            this.handleInvalid(
                "Некорректное или отсутствующее значение advanced.debugMode.",
                mode,
                logger
            );
        }

        return result;
    }

    public static validate(
        value: unknown,
        logger: Logger,
        mode: SettingsValidationMode = "recover"
    ): SyncoraSettings {
        if (value === undefined || value === null) {
            if (mode === "strict") {
                this.handleInvalid(
                    "Отсутствует структура настроек.",
                    mode,
                    logger
                );
            }

            value = {
                schemaVersion: DEFAULT_SETTINGS.schemaVersion
            };
        }

        if (!this.isRecord(value)) {
            logger.error(
                "Некорректная корневая структура настроек."
            );

            throw new Error(
                "Некорректная корневая структура настроек Syncora."
            );
        }

        if (
            mode === "strict"
            && value.schemaVersion === undefined
        ) {
            this.handleInvalid(
                "Отсутствует версия структуры настроек.",
                mode,
                logger
            );
        }

        const schemaVersion = SchemaVersion.requireCurrent(
            value.schemaVersion,
            logger
        );

        return {
            schemaVersion,
            connection: this.validateConnection(
                value.connection,
                logger,
                mode
            ),
            sync: this.validateSync(
                value.sync,
                logger,
                mode
            ),
            encryption: this.validateEncryption(
                value.encryption,
                logger,
                mode
            ),
            advanced: this.validateAdvanced(
                value.advanced,
                logger,
                mode
            )
        };
    }
}