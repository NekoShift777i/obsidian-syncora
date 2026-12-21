import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";

describe("Настройки по умолчанию", () => {
    it("Оба режима синхронизации выключены", () => {
        expect(DEFAULT_SETTINGS.sync.realtimeSync).toBe(false);
        expect(DEFAULT_SETTINGS.sync.autoSync).toBe(false);
    });

    it("Интервал синхронизации составляет пять минут", () => {
        expect(DEFAULT_SETTINGS.sync.syncInterval).toBe(300);
    });

    it("Сквозное шифрование выключено", () => {
        expect(DEFAULT_SETTINGS.encryption.enabled).toBe(false);
    });

    it("Режим отладки выключен", () => {
        expect(DEFAULT_SETTINGS.advanced.debugMode).toBe(false);
    });
});