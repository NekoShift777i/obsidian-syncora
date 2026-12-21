import { beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "../src/core/logger";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { SettingsValidator } from "../src/settings/settings-validator";

describe("Валидатор настроек: строгий режим", () => {
    let logger: Logger;

    beforeEach(() => {
        logger = new Logger("Tests", () => false);

        vi.spyOn(logger, "error").mockImplementation(() => {});
        vi.spyOn(logger, "warn").mockImplementation(() => {});
    });

    it("Принимает настройки по умолчанию", () => {
        const result = SettingsValidator.validate(
            DEFAULT_SETTINGS,
            logger,
            "strict"
        );

        expect(result).toEqual(DEFAULT_SETTINGS);
    });

    it("Сохраняет корректные пользовательские значения", () => {
        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.connection.serverUrl = "https://sync.example.com";
        settings.sync.autoSync = true;
        settings.sync.syncInterval = 600;
        settings.encryption.enabled = true;
        settings.advanced.debugMode = true;

        expect(
            SettingsValidator.validate(settings, logger, "strict")
        ).toEqual(settings);
    });

    it.each([
        { name: "undefined", value: undefined },
        { name: "null", value: null },
        { name: "массив", value: [] },
        { name: "число", value: 42 },
        { name: "строка", value: "invalid" }
    ])("Отклоняет корневую структуру: $name", ({ value }) => {
        expect(() => {
            SettingsValidator.validate(value, logger, "strict");
        }).toThrow();

        expect(logger.error).toHaveBeenCalled();
    });

    it("Отклоняет отсутствующую группу настроек", () => {
        const settings = {
            ...DEFAULT_SETTINGS,
            connection: undefined
        };

        expect(() => {
            SettingsValidator.validate(settings, logger, "strict");
        }).toThrow();
    });

    it("Отклоняет неправильный тип параметра", () => {
        const settings = {
            ...DEFAULT_SETTINGS,
            advanced: {
                debugMode: "true"
            }
        };

        expect(() => {
            SettingsValidator.validate(settings, logger, "strict");
        }).toThrow();
    });

    it.each([60, 3600])(
        "Принимает допустимую границу интервала: %s секунд",
        interval => {
            const settings = structuredClone(DEFAULT_SETTINGS);

            settings.sync.syncInterval = interval;

            const result = SettingsValidator.validate(
                settings,
                logger,
                "strict"
            );

            expect(result.sync.syncInterval).toBe(interval);
        }
    );

    it.each([0, 59, 61, 3601, 120.5, "300"])(
        "Отклоняет недопустимый интервал: %s",
        interval => {
            const settings = {
                ...DEFAULT_SETTINGS,
                sync: {
                    ...DEFAULT_SETTINGS.sync,
                    syncInterval: interval
                }
            };

            expect(() => {
                SettingsValidator.validate(settings, logger, "strict");
            }).toThrow();
        }
    );

    it("Отклоняет одновременное включение двух режимов синхронизации", () => {
        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.sync.realtimeSync = true;
        settings.sync.autoSync = true;

        expect(() => {
            SettingsValidator.validate(settings, logger, "strict");
        }).toThrow();
    });
});

describe("Валидатор настроек: режим восстановления", () => {
    let logger: Logger;

    beforeEach(() => {
        logger = new Logger("Tests", () => false);

        vi.spyOn(logger, "error").mockImplementation(() => {});
        vi.spyOn(logger, "warn").mockImplementation(() => {});
    });

    it.each([null, undefined])(
        "Восстанавливает отсутствующие настройки: %s",
        value => {
            expect(
                SettingsValidator.validate(value, logger, "recover")
            ).toEqual(DEFAULT_SETTINGS);
        }
    );

    it("Восстанавливает отсутствующие группы настроек", () => {
        expect(
            SettingsValidator.validate({}, logger, "recover")
        ).toEqual(DEFAULT_SETTINGS);
    });

    it("Сохраняет корректные параметры неполных настроек", () => {
        const settings = {
            connection: {
                serverUrl: "https://sync.example.com"
            },
            encryption: {
                enabled: true
            }
        };

        const result = SettingsValidator.validate(
            settings,
            logger,
            "recover"
        );

        expect(result.connection.serverUrl).toBe("https://sync.example.com");
        expect(result.encryption.enabled).toBe(true);
        expect(result.sync).toEqual(DEFAULT_SETTINGS.sync);
        expect(result.advanced).toEqual(DEFAULT_SETTINGS.advanced);
    });

    it("Заменяет некорректные типы значениями по умолчанию", () => {
        const settings = {
            connection: {
                serverUrl: 123
            },
            encryption: {
                enabled: "true"
            },
            advanced: {
                debugMode: 1
            }
        };

        expect(
            SettingsValidator.validate(settings, logger, "recover")
        ).toEqual(DEFAULT_SETTINGS);

        expect(logger.warn).toHaveBeenCalled();
    });

    it("Восстанавливает недопустимый интервал синхронизации", () => {
        const settings = {
            sync: {
                syncInterval: -1
            }
        };

        const result = SettingsValidator.validate(
            settings,
            logger,
            "recover"
        );

        expect(result.sync.syncInterval).toBe(
            DEFAULT_SETTINGS.sync.syncInterval
        );

        expect(logger.warn).toHaveBeenCalled();
    });

    it("Устраняет конфликт режимов синхронизации", () => {
        const settings = {
            sync: {
                realtimeSync: true,
                autoSync: true
            }
        };

        const result = SettingsValidator.validate(
            settings,
            logger,
            "recover"
        );

        expect(result.sync.realtimeSync).toBe(true);
        expect(result.sync.autoSync).toBe(false);
        expect(logger.warn).toHaveBeenCalled();
    });

    it("Не изменяет исходные настройки", () => {
        const settings = {
            sync: {
                realtimeSync: true,
                autoSync: true
            }
        };

        const original = structuredClone(settings);

        SettingsValidator.validate(settings, logger, "recover");

        expect(settings).toEqual(original);
    });

    it("Не изменяет глобальные настройки по умолчанию", () => {
        const result = SettingsValidator.validate(
            {},
            logger,
            "recover"
        );

        result.sync.autoSync = true;

        expect(DEFAULT_SETTINGS.sync.autoSync).toBe(false);
    });

    it("Отклоняет неподдерживаемую версию схемы", () => {
        const settings = {
            ...DEFAULT_SETTINGS,
            schemaVersion: DEFAULT_SETTINGS.schemaVersion + 1
        };

        expect(() => {
            SettingsValidator.validate(settings, logger, "recover");
        }).toThrow();
    });

    it("Отклоняет некорректную корневую структуру", () => {
        expect(() => {
            SettingsValidator.validate([], logger, "recover");
        }).toThrow();
    });
});