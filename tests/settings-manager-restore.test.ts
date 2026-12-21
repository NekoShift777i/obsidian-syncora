import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { createSettingsEnvironment } from "./mocks/settings-environment";

async function createRestoreEnvironment() {
    const environment = await createSettingsEnvironment();
    const { manager, adapter, paths } = environment;

    await manager.load();

    await manager.setServerUrl("https://current.example.com");

    const current = manager.get();

    const restored = structuredClone(DEFAULT_SETTINGS);

    restored.connection.serverUrl = "https://restored.example.com";
    restored.encryption.enabled = true;

    const fileName =
        "settings-v1-to-v1-20260101T000000000Z.json";

    const backupPath = `${paths.backups}/${fileName}`;

    await adapter.mkdir(paths.backups);
    await adapter.write(backupPath, JSON.stringify(restored));

    return {
        ...environment,
        current,
        restored,
        fileName,
        backupPath
    };
}

describe("Менеджер настроек: восстановление", () => {
    it("Восстанавливает настройки из резервной копии", async () => {
        const { manager, adapter, paths, restored, fileName } =
            await createRestoreEnvironment();

        await manager.restore(fileName);

        expect(manager.get()).toEqual(restored);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(restored);

        expect(await adapter.exists(paths.temporary)).toBe(false);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Создаёт резервную копию текущих настроек перед восстановлением", async () => {
        const {
            manager,
            adapter,
            paths,
            current,
            fileName,
            backupPath
        } = await createRestoreEnvironment();

        const originalBackup = await adapter.read(backupPath);

        await manager.restore(fileName);

        const entries = await adapter.list(paths.backups);

        const newBackups = entries.files.filter(
            path => path !== backupPath
        );

        expect(newBackups).toHaveLength(1);

        expect(
            JSON.parse(await adapter.read(newBackups[0]!))
        ).toEqual(current);

        expect(await adapter.read(backupPath)).toBe(originalBackup);
    });

    it.each([
        null,
        {},
        { ...DEFAULT_SETTINGS, schemaVersion: 999 }
    ])("Отклоняет некорректные данные резервной копии", async data => {
        const {
            manager,
            adapter,
            paths,
            current,
            fileName,
            backupPath
        } = await createRestoreEnvironment();

        const original = await adapter.read(paths.settings);

        await adapter.write(backupPath, JSON.stringify(data));

        await expect(
            manager.restore(fileName)
        ).rejects.toThrow();

        expect(manager.get()).toEqual(current);
        expect(await adapter.read(paths.settings)).toBe(original);

        const entries = await adapter.list(paths.backups);

        expect(entries.files).toEqual([backupPath]);
    });

    it("Прерывает восстановление при ошибке резервного копирования", async () => {
        const {
            manager,
            adapter,
            paths,
            current,
            fileName
        } = await createRestoreEnvironment();

        const original = await adapter.read(paths.settings);

        const error = new Error(
            "Искусственная ошибка резервного копирования."
        );

        vi.spyOn(adapter, "write").mockRejectedValueOnce(error);

        await expect(
            manager.restore(fileName)
        ).rejects.toBe(error);

        expect(manager.get()).toEqual(current);
        expect(await adapter.read(paths.settings)).toBe(original);
    });

    it("Сохраняет текущие настройки при ошибке записи восстановленных данных", async () => {
        const {
            manager,
            adapter,
            paths,
            current,
            fileName
        } = await createRestoreEnvironment();

        const original = await adapter.read(paths.settings);
        const originalWrite = adapter.write.bind(adapter);

        const error = new Error(
            "Искусственная ошибка записи настроек."
        );

        vi.spyOn(adapter, "write").mockImplementation(
            async (path, content) => {
                if (path === paths.temporary) {
                    throw error;
                }

                await originalWrite(path, content);
            }
        );

        await expect(
            manager.restore(fileName)
        ).rejects.toBe(error);

        expect(manager.get()).toEqual(current);
        expect(await adapter.read(paths.settings)).toBe(original);
    });

    it("Запрещает восстановление после начала выгрузки расширения", async () => {
        const { manager, adapter, current, fileName } =
            await createRestoreEnvironment();

        manager.prepareForUnload();

        const write = vi.spyOn(adapter, "write");

        await expect(
            manager.restore(fileName)
        ).rejects.toThrow(
            "Менеджер настроек завершает работу."
        );

        expect(write).not.toHaveBeenCalled();
        expect(manager.get()).toEqual(current);

        await manager.waitForPendingOperations();
    });

    it("Последовательно обрабатывает восстановление и изменение настроек", async () => {
        const {
            manager,
            adapter,
            paths,
            restored,
            fileName
        } = await createRestoreEnvironment();

        const restoration = manager.restore(fileName);
        const update = manager.setDebugMode(true);

        await Promise.all([
            restoration,
            update
        ]);

        const expected = structuredClone(restored);

        expected.advanced.debugMode = true;

        expect(manager.get()).toEqual(expected);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(expected);
    });

    it("Продолжает обработку очереди после ошибки восстановления", async () => {
        const {
            manager,
            adapter,
            paths,
            current
        } = await createRestoreEnvironment();

        const restoration = manager.restore(
            "settings-v1-to-v1-20200101T000000000Z.json"
        );

        const failure = expect(restoration).rejects.toThrow();

        const update = manager.setDebugMode(true);

        await Promise.all([
            failure,
            update
        ]);

        const expected = structuredClone(current);

        expected.advanced.debugMode = true;

        expect(manager.get()).toEqual(expected);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(expected);
    });
});