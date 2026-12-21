import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SyncoraPlugin from "../src/main";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { Plugin as MockPlugin } from "./mocks/obsidian";
import { createSettingsEnvironment } from "./mocks/settings-environment";

describe("Жизненный цикл Syncora", () => {
    beforeEach(() => {
        vi.spyOn(console, "info").mockImplementation(() => {});
        vi.spyOn(console, "debug").mockImplementation(() => {});
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("Загружает настройки и регистрирует страницу настроек", async () => {
        const { plugin } = await createSettingsEnvironment();

        const syncora = new SyncoraPlugin(
            plugin.app,
            plugin.manifest
        );

        await syncora.onload();

        const mock = syncora as unknown as MockPlugin;

        expect(syncora.settingsManager.get()).toEqual(DEFAULT_SETTINGS);
        expect(mock.registeredTabs).toHaveLength(1);
    });

    it("Корректно выгружает расширение", async () => {
        const { plugin } = await createSettingsEnvironment();

        const syncora = new SyncoraPlugin(
            plugin.app,
            plugin.manifest
        );

        await syncora.onload();

        syncora.onunload();

        await syncora.settingsManager.waitForPendingOperations();

        await expect(
            syncora.settingsManager.setEncryptionEnabled(true)
        ).rejects.toThrow("Менеджер настроек завершает работу.");

        expect(console.info).toHaveBeenCalledWith(
            "[Syncora] [INFO] [Core] Расширение выгружено."
        );
    });

    it("Не регистрирует страницу при ошибке загрузки настроек", async () => {
        const { plugin, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(paths.settings, "{");

        const syncora = new SyncoraPlugin(
            plugin.app,
            plugin.manifest
        );

        await expect(syncora.onload()).rejects.toThrow();

        const mock = syncora as unknown as MockPlugin;

        expect(mock.registeredTabs).toHaveLength(0);
    });

    it("Сохраняет ожидающие изменения при перезагрузке расширения", async () => {
        const { plugin } = await createSettingsEnvironment();

        const previous = new SyncoraPlugin(
            plugin.app,
            plugin.manifest
        );

        await previous.onload();

        const saving =
            previous.settingsManager.setEncryptionEnabled(true);

        previous.onunload();

        const current = new SyncoraPlugin(
            plugin.app,
            plugin.manifest
        );

        await current.onload();
        await saving;

        expect(current.settingsManager.get().encryption.enabled).toBe(true);
    });
});