import { beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "../src/core/logger";
import { SettingsMigrator } from "../src/settings/settings-migrator";
import type {
    MigrationData,
    SettingsMigration
} from "../src/settings/migrations/types";

const { migrations } = vi.hoisted(() => ({
    migrations: [] as SettingsMigration[]
}));

vi.mock("../src/settings/constants", async importOriginal => {
    const original = await importOriginal<
        typeof import("../src/settings/constants")
    >();

    return {
        ...original,
        SETTINGS_SCHEMA_VERSION: 3
    };
});

vi.mock("../src/settings/migrations/registry", () => ({
    SETTINGS_MIGRATIONS: migrations
}));

describe("Цепочки миграции настроек", () => {
    let logger: Logger;

    beforeEach(() => {
        migrations.length = 0;

        logger = new Logger("Tests", () => false);

        vi.spyOn(logger, "error").mockImplementation(() => {});
        vi.spyOn(logger, "info").mockImplementation(() => {});
    });

    it("Последовательно выполняет миграции с версии 1 до версии 3", () => {
        migrations.push(
            {
                fromVersion: 1,
                toVersion: 2,
                migrate: data => ({
                    ...data,
                    migratedTo2: true
                })
            },
            {
                fromVersion: 2,
                toVersion: 3,
                migrate: data => ({
                    ...data,
                    migratedTo3: true
                })
            }
        );

        const settings = {
            schemaVersion: 1,
            value: "TEST"
        };

        const result = SettingsMigrator.migrate(settings, logger);

        expect(result).toEqual({
            data: {
                schemaVersion: 3,
                value: "TEST",
                migratedTo2: true,
                migratedTo3: true
            },
            migrated: true,
            fromVersion: 1,
            toVersion: 3
        });
    });

    it("Не изменяет исходные вложенные данные при миграции", () => {
        migrations.push({
            fromVersion: 2,
            toVersion: 3,
            migrate: data => {
                const nested = data.nested as { value: number };

                nested.value = 2;

                return data;
            }
        });

        const settings = {
            schemaVersion: 2,
            nested: {
                value: 1
            }
        };

        const result = SettingsMigrator.migrate(settings, logger);

        expect(settings.nested.value).toBe(1);

        expect(result.data).toEqual({
            schemaVersion: 3,
            nested: {
                value: 2
            }
        });
    });

    it("Отклоняет отсутствующую миграцию", () => {
        expect(() => {
            SettingsMigrator.migrate({ schemaVersion: 1 }, logger);
        }).toThrow("Не найдена миграция");
    });

    it("Отклоняет дублирующиеся миграции", () => {
        migrations.push(
            {
                fromVersion: 1,
                toVersion: 2,
                migrate: data => data
            },
            {
                fromVersion: 1,
                toVersion: 2,
                migrate: data => data
            }
        );

        expect(() => {
            SettingsMigrator.migrate({ schemaVersion: 1 }, logger);
        }).toThrow("Неоднозначная последовательность миграции");
    });

    it("Отклоняет переход с пропуском версии", () => {
        migrations.push({
            fromVersion: 1,
            toVersion: 3,
            migrate: data => data
        });

        expect(() => {
            SettingsMigrator.migrate({ schemaVersion: 1 }, logger);
        }).toThrow("Некорректная миграция");
    });

    it("Отклоняет некорректный результат миграции", () => {
        migrations.push({
            fromVersion: 2,
            toVersion: 3,
            migrate: () => null as unknown as MigrationData
        });

        expect(() => {
            SettingsMigrator.migrate({ schemaVersion: 2 }, logger);
        }).toThrow("Получен некорректный результат миграции");
    });

    it("Передаёт исключение при ошибке выполнения миграции", () => {
        migrations.push({
            fromVersion: 2,
            toVersion: 3,
            migrate: () => {
                throw new Error("Искусственная ошибка миграции.");
            }
        });

        expect(() => {
            SettingsMigrator.migrate({ schemaVersion: 2 }, logger);
        }).toThrow("Искусственная ошибка миграции.");
    });
});