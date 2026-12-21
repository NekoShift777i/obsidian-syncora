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

    it("Отклоняет резервную копию с повреждённым содержимым", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        vi.spyOn(adapter, "read").mockResolvedValueOnce(
            '{"corrupted": true}'
        );

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toThrow(
            "Содержимое резервной копии не соответствует исходным данным."
        );

        expect(logger.error).toHaveBeenCalled();
        expect(logger.info).not.toHaveBeenCalled();
    });

    it("Отклоняет резервную копию при ошибке контрольного чтения", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        vi.spyOn(adapter, "read").mockRejectedValueOnce(
            new Error("Искусственная ошибка чтения.")
        );

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toThrow("Искусственная ошибка чтения.");

        expect(logger.error).toHaveBeenCalled();
        expect(logger.info).not.toHaveBeenCalled();
    });

    it("Создаёт резервную копию через временный файл", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        const write = vi.spyOn(adapter, "write");
        const rename = vi.spyOn(adapter, "rename");

        const backup = new SettingsBackup(plugin, logger);

        const path = await backup.create(DEFAULT_SETTINGS, 1, 2);

        expect(write).toHaveBeenCalledWith(
            `${path}.tmp`,
            JSON.stringify(DEFAULT_SETTINGS, null, 4)
        );

        expect(rename).toHaveBeenCalledWith(
            `${path}.tmp`,
            path
        );

        expect(await adapter.exists(path)).toBe(true);
        expect(await adapter.exists(`${path}.tmp`)).toBe(false);
    });

    it("Не перезаписывает остатки предыдущей записи", async () => {
        vi.useFakeTimers();

        vi.setSystemTime(
            new Date("2026-01-01T00:00:00.000Z")
        );

        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.backups);

        const temporaryPath =
            `${paths.backups}/settings-v1-to-v2-20260101T000000000Z.json.tmp`;

        await adapter.write(temporaryPath, "TEST");

        const backup = new SettingsBackup(plugin, logger);

        const path = await backup.create(DEFAULT_SETTINGS, 1, 2);

        expect(path).toMatch(/-1\.json$/);
        expect(await adapter.read(temporaryPath)).toBe("TEST");
    });

    it("Удаляет временный файл при ошибке переименования", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        const write = vi.spyOn(adapter, "write");

        vi.spyOn(adapter, "rename").mockRejectedValueOnce(
            new Error("Искусственная ошибка переименования.")
        );

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toThrow("Искусственная ошибка переименования.");

        const temporaryPath = write.mock.calls[0]![0];
        const path = temporaryPath.slice(0, -4);

        expect(await adapter.exists(temporaryPath)).toBe(false);
        expect(await adapter.exists(path)).toBe(false);
        expect(logger.error).toHaveBeenCalled();
        expect(logger.info).not.toHaveBeenCalled();
    });

    it("Сохраняет исходную ошибку при невозможности очистки временного файла", async () => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        const write = vi.spyOn(adapter, "write");

        const originalError = new Error(
            "Искусственная ошибка переименования."
        );

        vi.spyOn(adapter, "rename").mockRejectedValueOnce(
            originalError
        );

        vi.spyOn(adapter, "remove").mockRejectedValueOnce(
            new Error("Искусственная ошибка удаления.")
        );

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.create(DEFAULT_SETTINGS, 1, 2)
        ).rejects.toBe(originalError);

        const temporaryPath = write.mock.calls[0]![0];
        const path = temporaryPath.slice(0, -4);

        expect(await adapter.exists(temporaryPath)).toBe(true);
        expect(await adapter.exists(path)).toBe(false);

        expect(logger.warn).toHaveBeenCalledWith(
            "Не удалось удалить временный файл резервной копии настроек."
        );

        expect(logger.error).toHaveBeenCalled();
        expect(logger.info).not.toHaveBeenCalled();
    });

    it("Читает ранее созданную резервную копию", async () => {
        const { plugin, logger } =
            await createSettingsEnvironment();

        const backup = new SettingsBackup(plugin, logger);

        const path = await backup.create(DEFAULT_SETTINGS, 1, 2);
        const fileName = path.split("/").pop()!;

        expect(await backup.read(fileName)).toEqual(
            DEFAULT_SETTINGS
        );
    });

    it.each([
        "../data.json",
        "data.json",
        "settings-v1-to-v2-20260101T000000000Z.json.tmp",
        "/settings-v1-to-v2-20260101T000000000Z.json",
        ""
    ])("Отклоняет недопустимое имя резервной копии: %s", async fileName => {
        const { plugin, logger, adapter } =
            await createSettingsEnvironment();

        const read = vi.spyOn(adapter, "read");

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.read(fileName)
        ).rejects.toThrow(
            "Недопустимое имя файла резервной копии настроек."
        );

        expect(read).not.toHaveBeenCalled();
    });

    it("Отклоняет отсутствующую резервную копию", async () => {
        const { plugin, logger } =
            await createSettingsEnvironment();

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.read("settings-v1-to-v2-20260101T000000000Z.json")
        ).rejects.toThrow(
            "Файл резервной копии настроек не найден."
        );
    });

    it("Отклоняет резервную копию с повреждённым JSON", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        const fileName =
            "settings-v1-to-v2-20260101T000000000Z.json";

        await adapter.mkdir(paths.backups);

        await adapter.write(
            `${paths.backups}/${fileName}`,
            "CORRUPTED"
        );

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.read(fileName)
        ).rejects.toThrow(
            "Резервная копия настроек содержит некорректный JSON."
        );

        expect(logger.error).toHaveBeenCalled();
    });

    it("Возвращает пустой список при отсутствии каталога резервных копий", async () => {
        const { plugin, logger } =
            await createSettingsEnvironment();

        const backup = new SettingsBackup(plugin, logger);

        expect(await backup.list()).toEqual([]);
    });

    it("Возвращает пустой список при отсутствии резервных копий", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.backups);

        const backup = new SettingsBackup(plugin, logger);

        expect(await backup.list()).toEqual([]);
    });

    it("Возвращает отсортированный список резервных копий", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.backups);

        const first = "settings-v1-to-v2-20260101T000000000Z.json";
        const second = "settings-v1-to-v2-20260102T000000000Z.json";

        await adapter.write(`${paths.backups}/${second}`, "{}");
        await adapter.write(`${paths.backups}/${first}`, "{}");

        const backup = new SettingsBackup(plugin, logger);

        expect(await backup.list()).toEqual([
            first,
            second
        ]);
    });

    it("Исключает временные файлы, посторонние файлы и каталоги", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.backups);

        const valid = "settings-v1-to-v2-20260101T000000000Z.json";

        await adapter.write(`${paths.backups}/${valid}`, "{}");
        await adapter.write(`${paths.backups}/${valid}.tmp`, "{}");
        await adapter.write(`${paths.backups}/data.json`, "{}");
        await adapter.write(`${paths.backups}/readme.txt`, "TEST");

        await adapter.mkdir(
            `${paths.backups}/settings-v1-to-v2-20260102T000000000Z.json`
        );

        await adapter.mkdir(`${paths.backups}/nested`);

        await adapter.write(
            `${paths.backups}/nested/${valid}`,
            "{}"
        );

        const backup = new SettingsBackup(plugin, logger);

        expect(await backup.list()).toEqual([valid]);
    });

    it("Отклоняет файл вместо каталога резервных копий", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(paths.backups, "TEST");

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.list()
        ).rejects.toThrow(
            "Каталог резервных копий настроек недоступен."
        );

        expect(await adapter.read(paths.backups)).toBe("TEST");
        expect(logger.error).toHaveBeenCalled();
    });

    it("Обрабатывает ошибку получения списка файлов", async () => {
        const { plugin, logger, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.backups);

        const error = new Error(
            "Искусственная ошибка чтения каталога."
        );

        vi.spyOn(adapter, "list").mockRejectedValueOnce(error);

        const backup = new SettingsBackup(plugin, logger);

        await expect(
            backup.list()
        ).rejects.toBe(error);

        expect(logger.error).toHaveBeenCalled();
    });
});