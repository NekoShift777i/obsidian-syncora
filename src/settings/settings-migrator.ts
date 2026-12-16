import type { Logger } from "../core/logger";
import { SETTINGS_SCHEMA_VERSION } from "./constants";
import type {
    MigrationData,
    MigrationResult,
    SettingsMigration
} from "./migrations/types";
import { SETTINGS_MIGRATIONS } from "./migrations/registry";
import { SchemaVersion } from "./schema-version";

export class SettingsMigrator {
    private static isRecord(
        value: unknown
    ): value is MigrationData {
        return typeof value === "object"
            && value !== null
            && !Array.isArray(value);
    }

    private static resolveSchemaVersion(
        data: MigrationData,
        logger: Logger
    ): number {
        const version = data.schemaVersion;

        if (version === undefined) {
            return 1;
        }

        if (
            typeof version !== "number"
            || !Number.isSafeInteger(version)
            || version < 1
        ) {
            logger.error(
                "Некорректная исходная версия структуры настроек."
            );

            throw new Error(
                "Не удалось определить исходную версию структуры настроек Syncora."
            );
        }

        if (version > SETTINGS_SCHEMA_VERSION) {
            logger.error(
                "Миграция настроек более новой версии не поддерживается."
            );

            throw new Error(
                "Исходная версия структуры настроек новее поддерживаемой."
            );
        }

        return version;
    }

    private static findMigration(
        fromVersion: number,
        logger: Logger
    ): SettingsMigration {
        const migrations = SETTINGS_MIGRATIONS.filter(
            migration => migration.fromVersion === fromVersion
        );

        if (migrations.length === 0) {
            logger.error(
                `Отсутствует миграция для версии схемы ${fromVersion}.`
            );

            throw new Error(
                `Не найдена миграция настроек с версии ${fromVersion}.`
            );
        }

        if (migrations.length > 1) {
            logger.error(
                `Обнаружены дублирующиеся миграции для версии схемы ${fromVersion}.`
            );

            throw new Error(
                `Неоднозначная последовательность миграции с версии ${fromVersion}.`
            );
        }

        const migration = migrations[0];

        if (
            migration === undefined
            || migration.toVersion !== fromVersion + 1
        ) {
            logger.error(
                `Некорректный переход миграции с версии схемы ${fromVersion}.`
            );

            throw new Error(
                `Некорректная миграция настроек с версии ${fromVersion}.`
            );
        }

        return migration;
    }

    public static migrate(
        value: unknown,
        logger: Logger
    ): MigrationResult {
        if (value === undefined || value === null) {
            return {
                data: value,
                migrated: false,
                fromVersion: SETTINGS_SCHEMA_VERSION,
                toVersion: SETTINGS_SCHEMA_VERSION
            };
        }

        if (!this.isRecord(value)) {
            logger.error(
                "Некорректная корневая структура настроек для миграции."
            );

            throw new Error(
                "Невозможно выполнить миграцию некорректной структуры настроек Syncora."
            );
        }

        const fromVersion = SchemaVersion.resolve(
            value.schemaVersion,
            logger
        );

        if (fromVersion === SETTINGS_SCHEMA_VERSION) {
            return {
                data: value,
                migrated: false,
                fromVersion,
                toVersion: SETTINGS_SCHEMA_VERSION
            };
        }

        let data: MigrationData = JSON.parse(
            JSON.stringify(value)
        );

        let currentVersion = fromVersion;

        while (currentVersion < SETTINGS_SCHEMA_VERSION) {
            const migration = this.findMigration(
                currentVersion,
                logger
            );

            logger.info(
                `Выполняется миграция настроек с версии ${currentVersion} на ${migration.toVersion}.`
            );

            const migratedData: unknown = migration.migrate(data);

            if (!this.isRecord(migratedData)) {
                logger.error(
                    "Миграция вернула некорректную структуру настроек."
                );

                throw new Error(
                    "Получен некорректный результат миграции настроек Syncora."
                );
            }

            data = {
                ...migratedData,
                schemaVersion: migration.toVersion
            };

            currentVersion = migration.toVersion;

            logger.debug(
                `Преобразование настроек до версии ${currentVersion} завершено.`
            );
        }

        return {
            data,
            migrated: true,
            fromVersion,
            toVersion: currentVersion
        };
    }
}