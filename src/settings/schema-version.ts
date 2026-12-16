import type { Logger } from "../core/logger";
import { SETTINGS_SCHEMA_VERSION } from "./constants";

export class SchemaVersion {
    public static resolve(
        value: unknown,
        logger: Logger
    ): number {
        if (value === undefined) {
            return 1;
        }

        if (
            typeof value !== "number"
            || !Number.isSafeInteger(value)
            || value < 1
        ) {
            logger.error(
                "Некорректная версия структуры настроек."
            );

            throw new Error(
                "Некорректная версия структуры настроек Syncora."
            );
        }

        if (value > SETTINGS_SCHEMA_VERSION) {
            logger.error(
                "Обнаружена более новая версия структуры настроек."
            );

            throw new Error(
                "Версия структуры настроек не поддерживается текущей версией Syncora."
            );
        }

        return value;
    }

    public static requireCurrent(
        value: unknown,
        logger: Logger
    ): number {
        const version = this.resolve(value, logger);

        if (version !== SETTINGS_SCHEMA_VERSION) {
            logger.error(
                "Структура настроек требует миграции."
            );

            throw new Error(
                "Настройки Syncora не приведены к актуальной версии структуры."
            );
        }

        return version;
    }
}