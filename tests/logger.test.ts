import { afterEach, describe, expect, it, vi } from "vitest";
import { Logger } from "../src/core/logger";

describe("Система журналирования", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it.each(["info", "warn", "error"] as const)(
        "Корректно записывает сообщения уровня %s",
        level => {
            const output = vi.spyOn(console, level)
                .mockImplementation(() => {});

            const logger = new Logger("Tests", () => false);

            logger[level]("Проверочное сообщение.");

            expect(output).toHaveBeenCalledWith(
                `[Syncora] [${level.toUpperCase()}] [Tests] Проверочное сообщение.`
            );
        }
    );

    it("Записывает отладочное сообщение при включённом режиме отладки", () => {
        const output = vi.spyOn(console, "debug")
            .mockImplementation(() => {});

        const logger = new Logger("Tests", () => true);

        logger.debug("Отладочное сообщение.");

        expect(output).toHaveBeenCalledWith(
            "[Syncora] [DEBUG] [Tests] Отладочное сообщение."
        );
    });

    it("Подавляет отладочное сообщение при выключенном режиме отладки", () => {
        const output = vi.spyOn(console, "debug")
            .mockImplementation(() => {});

        const logger = new Logger("Tests", () => false);

        logger.debug("Отладочное сообщение.");

        expect(output).not.toHaveBeenCalled();
    });

    it("Создаёт дочерний журнал с собственным именем компонента", () => {
        const output = vi.spyOn(console, "info")
            .mockImplementation(() => {});

        const logger = new Logger("Core", () => false);
        const child = logger.child("Settings");

        child.info("Настройки загружены.");

        expect(output).toHaveBeenCalledWith(
            "[Syncora] [INFO] [Settings] Настройки загружены."
        );
    });

    it("Дочерний журнал учитывает изменение режима отладки", () => {
        const output = vi.spyOn(console, "debug")
            .mockImplementation(() => {});

        let enabled = false;

        const logger = new Logger("Core", () => enabled);
        const child = logger.child("Settings");

        child.debug("Первое сообщение.");

        expect(output).not.toHaveBeenCalled();

        enabled = true;

        child.debug("Второе сообщение.");

        expect(output).toHaveBeenCalledWith(
            "[Syncora] [DEBUG] [Settings] Второе сообщение."
        );
    });
});