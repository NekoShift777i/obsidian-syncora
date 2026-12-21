import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsBackup } from "../src/settings/settings-backup";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { createSettingsEnvironment } from "./mocks/settings-environment";

describe("Резервное копирование настроек", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("Создаёт каталог и резервную копию настроек", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        const backup = new SettingsBackup(plugin, logger);

        const path = await backup.create(DEFAULT_SETTINGS, 1, 2);

        expect(await adapter.exists(paths.backups)).toBe(true);
        expect(await adapter.exists(path)).toBe(true);

        expect(
            JSON.parse(await adapter.read(path))
        ).toEqual(DEFAULT_SETTINGS);
    });

    it("Не перезаписывает существующие резервные копии", async () => {
        vi.useFakeTimers();

        vi.setSystemTime(
            new Date("2026-01-01T00:00:00.000Z")
        );

        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        const backup = new SettingsBackup(plugin, logger);

        const first = await backup.create({ value: 1 }, 1, 2);
        const second = await backup.create({ value: 2 }, 1, 2);
        const third = await backup.create({ value: 3 }, 1, 2);

        expect(first).not.toBe(second);
        expect(second).not.toBe(third);

        expect(second).toMatch(/-1\.json$/);
        expect(third).toMatch(/-2\.json$/);

        expect(JSON.parse(await adapter.read(first))).toEqual({
            value: 1
        });

        expect(JSON.parse(await adapter.read(second))).toEqual({
            value: 2
        });

        expect(JSON.parse(await adapter.read(third))).toEqual({
            value: 3
        });
    });

    it("Использует существующий каталог резервных копий", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.backups);

        const mkdir = vi.spyOn(adapter, "mkdir");

        const backup = new SettingsBackup(plugin, logger);

        await backup.create(DEFAULT_SETTINGS, 1, 2);

        expect(mkdir).not.toHaveBeenCalled();
    });

    it("Отклоняет данные, которые невозможно преобразовать в JSON", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        const backup = new SettingsBackup(plugin, logger);
        const write = vi.spyOn(adapter, "write");

        await expect(
            backup.create(undefined, 1, 2)
        ).rejects.toThrow();

        expect(write).not.toHaveBeenCalled();
    });

    it("Отклоняет отсутствующий путь к каталогу расширения", async () => {
        const { plugin, logger } =
            await createSettingsEnvironment();

        delete plugin.manifest.dir;

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toThrow();
    });

    it("Обрабатывает ошибку записи резервной копии", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        vi.spyOn(adapter, "write").mockRejectedValueOnce(
            new Error("Искусственная ошибка резервного копирования.")
        );

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toThrow();

        expect(logger.error).toHaveBeenCalled();
    });

    it("Не повреждает файл вместо каталога резервных копий", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(paths.backups, "TEST");

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toThrow();

        expect(await adapter.read(paths.backups)).toBe("TEST");
    });
});