import type { Logger } from "../core/logger";
import type { ConnectionSettings, SyncSettings } from "./types";
import { DEFAULT_SETTINGS } from "./defaults";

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
            if (this.isIntegerInRange(value.syncInterval, 60, 3600)) {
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

        return result;
    }
}