import type { Logger } from "../core/logger";
import type {
    ConnectionSettings,
    SyncSettings,
    EncryptionSettings,
    AdvancedSettings,
    SyncoraSettings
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

    public static validateConnection(
        value: unknown,
        logger: Logger
    ): ConnectionSettings {
        const defaults = DEFAULT_SETTINGS.connection;

        if (value === undefined) {
            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            logger.warn(
                "Некорректная структура настроек подключения."
            );

            return { ...defaults };
        }

        const serverUrl = value.serverUrl;

        if (serverUrl === undefined) {
            return { ...defaults };
        }

        if (!this.isString(serverUrl)) {
            logger.warn(
                "Некорректное значение connection.serverUrl. Используется значение по умолчанию."
            );

            return { ...defaults };
        }

        return {
            serverUrl
        };
    }

    public static validateSync(
        value: unknown,
        logger: Logger
    ): SyncSettings {
        const defaults = DEFAULT_SETTINGS.sync;

        if (value === undefined) {
            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            logger.warn(
                "Некорректная структура настроек синхронизации."
            );

            return { ...defaults };
        }

        const result: SyncSettings = { ...defaults };

        if (value.realtimeSync !== undefined) {
            if (this.isBoolean(value.realtimeSync)) {
                result.realtimeSync = value.realtimeSync;
            } else {
                logger.warn(
                    "Некорректное значение sync.realtimeSync. Используется значение по умолчанию."
                );
            }
        }

        if (value.autoSync !== undefined) {
            if (this.isBoolean(value.autoSync)) {
                result.autoSync = value.autoSync;
            } else {
                logger.warn(
                    "Некорректное значение sync.autoSync. Используется значение по умолчанию."
                );
            }
        }

        if (value.syncInterval !== undefined) {
            if (
                this.isIntegerInRange(
                    value.syncInterval,
                    SYNC_INTERVAL.MIN,
                    SYNC_INTERVAL.MAX
                )
                && (value.syncInterval - SYNC_INTERVAL.MIN) % SYNC_INTERVAL.STEP === 0
            ) {
                result.syncInterval = value.syncInterval;
            } else {
                logger.warn(
                    "Некорректное значение sync.syncInterval. Используется значение по умолчанию."
                );
            }
        }

        if (value.syncOnStartup !== undefined) {
            if (this.isBoolean(value.syncOnStartup)) {
                result.syncOnStartup = value.syncOnStartup;
            } else {
                logger.warn(
                    "Некорректное значение sync.syncOnStartup. Используется значение по умолчанию."
                );
            }
        }

        if (result.realtimeSync && result.autoSync) {
            result.autoSync = false;

            logger.warn(
                "Одновременно включены два режима автоматической синхронизации. Периодическая синхронизация отключена."
            );
        }

        return result;
    }

    public static validateEncryption(
        value: unknown,
        logger: Logger
    ): EncryptionSettings {
        const defaults = DEFAULT_SETTINGS.encryption;

        if (value === undefined) {
            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            logger.warn(
                "Некорректная структура настроек шифрования."
            );

            return { ...defaults };
        }

        const result: EncryptionSettings = { ...defaults };

        if (value.enabled !== undefined) {
            if (this.isBoolean(value.enabled)) {
                result.enabled = value.enabled;
            } else {
                logger.warn(
                    "Некорректное значение encryption.enabled. Используется значение по умолчанию."
                );
            }
        }

        return result;
    }

    public static validateAdvanced(
        value: unknown,
        logger: Logger
    ): AdvancedSettings {
        const defaults = DEFAULT_SETTINGS.advanced;

        if (value === undefined) {
            return { ...defaults };
        }

        if (!this.isRecord(value)) {
            logger.warn(
                "Некорректная структура дополнительных настроек."
            );

            return { ...defaults };
        }

        const result: AdvancedSettings = { ...defaults };

        if (value.debugMode !== undefined) {
            if (this.isBoolean(value.debugMode)) {
                result.debugMode = value.debugMode;
            } else {
                logger.warn(
                    "Некорректное значение advanced.debugMode. Используется значение по умолчанию."
                );
            }
        }

        return result;
    }

    public static validate(
        value: unknown,
        logger: Logger
    ): SyncoraSettings {
        if (value === undefined || value === null) {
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

        const schemaVersion = SchemaVersion.requireCurrent(
            value.schemaVersion,
            logger
        );

        return {
            schemaVersion,
            connection: this.validateConnection(
                value.connection,
                logger
            ),
            sync: this.validateSync(
                value.sync,
                logger
            ),
            encryption: this.validateEncryption(
                value.encryption,
                logger
            ),
            advanced: this.validateAdvanced(
                value.advanced,
                logger
            )
        };
    }
}