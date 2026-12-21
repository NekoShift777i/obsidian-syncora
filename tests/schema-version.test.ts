import { beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "../src/core/logger";
import { SETTINGS_SCHEMA_VERSION } from "../src/settings/constants";
import { SchemaVersion } from "../src/settings/schema-version";

describe("Версия структуры настроек", () => {
    let logger: Logger;

    beforeEach(() => {
        logger = new Logger("Tests", () => false);

        vi.spyOn(logger, "error").mockImplementation(() => {});
    });

    it("Принимает текущую версию схемы", () => {
        expect(
            SchemaVersion.resolve(SETTINGS_SCHEMA_VERSION, logger)
        ).toBe(SETTINGS_SCHEMA_VERSION);
    });

    it("Распознаёт отсутствующую версию как первую", () => {
        expect(
            SchemaVersion.resolve(undefined, logger)
        ).toBe(1);
    });

    it.each([
        { name: "ноль", value: 0 },
        { name: "отрицательное число", value: -1 },
        { name: "дробное число", value: 1.5 },
        { name: "NaN", value: NaN },
        { name: "бесконечность", value: Infinity },
        { name: "строка", value: "1" },
        { name: "null", value: null },
        { name: "логическое значение", value: true }
    ])("Отклоняет некорректную версию: $name", ({ value }) => {
        expect(() => {
            SchemaVersion.resolve(value, logger);
        }).toThrow();

        expect(logger.error).toHaveBeenCalled();
    });

    it("Отклоняет более новую версию схемы", () => {
        expect(() => {
            SchemaVersion.resolve(
                SETTINGS_SCHEMA_VERSION + 1,
                logger
            );
        }).toThrow();

        expect(logger.error).toHaveBeenCalled();
    });

    it("Подтверждает соответствие текущей версии схемы", () => {
        expect(
            SchemaVersion.requireCurrent(
                SETTINGS_SCHEMA_VERSION,
                logger
            )
        ).toBe(SETTINGS_SCHEMA_VERSION);
    });
});