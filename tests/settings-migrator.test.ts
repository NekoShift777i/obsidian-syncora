import { beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "../src/core/logger";
import { SETTINGS_SCHEMA_VERSION } from "../src/settings/constants";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { SettingsMigrator } from "../src/settings/settings-migrator";

describe("Механизм миграции настроек", () => {
    let logger: Logger;

    beforeEach(() => {
        logger = new Logger("Tests", () => false);

        vi.spyOn(logger, "error").mockImplementation(() => {});
        vi.spyOn(logger, "info").mockImplementation(() => {});
    });

    it("Не изменяет настройки текущей версии", () => {
        const settings = structuredClone(DEFAULT_SETTINGS);

        const result = SettingsMigrator.migrate(settings, logger);

        expect(result).toEqual({
            data: settings,
            migrated: false,
            fromVersion: SETTINGS_SCHEMA_VERSION,
            toVersion: SETTINGS_SCHEMA_VERSION
        });
    });

    it.each([null, undefined])(
        "Не выполняет миграцию отсутствующих настроек: %s",
        value => {
            const result = SettingsMigrator.migrate(value, logger);

            expect(result).toEqual({
                data: value,
                migrated: false,
                fromVersion: SETTINGS_SCHEMA_VERSION,
                toVersion: SETTINGS_SCHEMA_VERSION
            });
        }
    );

    it.each([
        { name: "массив", value: [] },
        { name: "строка", value: "invalid" },
        { name: "число", value: 42 }
    ])("Отклоняет некорректную структуру: $name", ({ value }) => {
        expect(() => {
            SettingsMigrator.migrate(value, logger);
        }).toThrow();

        expect(logger.error).toHaveBeenCalled();
    });

    it("Отклоняет более новую версию настроек", () => {
        const settings = {
            ...DEFAULT_SETTINGS,
            schemaVersion: SETTINGS_SCHEMA_VERSION + 1
        };

        expect(() => {
            SettingsMigrator.migrate(settings, logger);
        }).toThrow();
    });

    it("Отклоняет некорректную версию настроек", () => {
        const settings = {
            ...DEFAULT_SETTINGS,
            schemaVersion: -1
        };

        expect(() => {
            SettingsMigrator.migrate(settings, logger);
        }).toThrow();
    });
});