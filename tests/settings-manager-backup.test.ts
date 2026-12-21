import { describe, expect, it } from "vitest";
import { createSettingsEnvironment } from "./mocks/settings-environment";

describe("Менеджер настроек: управление резервными копиями", () => {
    it("Возвращает список доступных резервных копий", async () => {
        const { manager } = await createSettingsEnvironment();

        await manager.load();

        expect(await manager.listBackups()).toEqual([]);

        const path = await manager.createBackup();
        const fileName = path.split("/").pop()!;

        expect(await manager.listBackups()).toEqual([
            fileName
        ]);
    });

    it("Создаёт резервную копию актуальных настроек", async () => {
        const { manager, adapter } =
            await createSettingsEnvironment();

        await manager.load();

        const update = manager.setEncryptionEnabled(true);
        const creation = manager.createBackup();

        const [, path] = await Promise.all([
            update,
            creation
        ]);

        expect(
            JSON.parse(await adapter.read(path))
        ).toEqual(manager.get());

        expect(manager.get().encryption.enabled).toBe(true);
    });

    it("Запрещает новые операции резервного копирования после выгрузки", async () => {
        const { manager } = await createSettingsEnvironment();

        await manager.load();

        manager.prepareForUnload();

        await expect(
            manager.createBackup()
        ).rejects.toThrow(
            "Менеджер настроек завершает работу."
        );

        await expect(
            manager.listBackups()
        ).rejects.toThrow(
            "Менеджер настроек завершает работу."
        );

        await manager.waitForPendingOperations();
    });
});