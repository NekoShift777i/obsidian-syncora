import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { createSettingsEnvironment } from "./mocks/settings-environment";

describe("Менеджер настроек: загрузка", () => {
    it("Загружает настройки по умолчанию при отсутствии файла", async () => {
        const { manager } = await createSettingsEnvironment();

        await manager.load();

        expect(manager.get()).toEqual(DEFAULT_SETTINGS);
    });

    it("Загружает существующие настройки", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.connection.serverUrl = "https://sync.example.com";
        settings.encryption.enabled = true;

        await adapter.write(
            paths.settings,
            JSON.stringify(settings)
        );

        await manager.load();

        expect(manager.get()).toEqual(settings);
    });

    it("Отклоняет повреждённый JSON", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(paths.settings, "{");

        await expect(manager.load()).rejects.toThrow();
    });

    it("Отклоняет пустой файл настроек", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(paths.settings, "");

        await expect(manager.load()).rejects.toThrow();
    });

    it("Отклоняет каталог вместо файла настроек", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.mkdir(paths.settings);

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.stat(paths.settings)).toMatchObject({
            type: "folder"
        });
    });

    it("Отклоняет неполную структуру настроек", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(
            paths.settings,
            JSON.stringify({ schemaVersion: 1 })
        );

        await expect(manager.load()).rejects.toThrow();
    });

    it("Защищает внутренние настройки от прямого изменения", async () => {
        const { manager } = await createSettingsEnvironment();

        await manager.load();

        const settings = manager.get();

        settings.sync.autoSync = true;
        settings.encryption.enabled = true;

        expect(manager.get()).toEqual(DEFAULT_SETTINGS);
    });
});

describe("Менеджер настроек: сохранение", () => {
    it("Создаёт отсутствующий файл настроек", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        expect(await adapter.exists(paths.settings)).toBe(true);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(manager.get());
    });

    it("Заменяет существующий файл и очищает вспомогательные файлы", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);
        await manager.setEncryptionEnabled(false);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(manager.get());

        expect(await adapter.exists(paths.temporary)).toBe(false);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Восстанавливает сохранённые значения в новом экземпляре", async () => {
        const { manager, createManager } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setServerUrl("https://sync.example.com");
        await manager.setSyncInterval(600);
        await manager.setEncryptionEnabled(true);

        const next = createManager();

        await next.load();

        expect(next.get()).toEqual(manager.get());
    });

    it("Не записывает неизменившиеся настройки повторно", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.stat(paths.settings);
        const write = vi.spyOn(adapter, "write");

        await manager.setEncryptionEnabled(true);

        expect(write).not.toHaveBeenCalled();
        expect(await adapter.stat(paths.settings)).toEqual(before);
    });

    it("Восстанавливает отсутствующий файл при неизменившемся значении", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        await adapter.remove(paths.settings);

        await manager.setEncryptionEnabled(true);

        expect(await adapter.exists(paths.settings)).toBe(true);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(manager.get());
    });

    it("Обеспечивает взаимоисключение режимов синхронизации", async () => {
        const { manager } = await createSettingsEnvironment();

        await manager.load();

        await manager.setRealtimeSync(true);

        expect(manager.get().sync.realtimeSync).toBe(true);
        expect(manager.get().sync.autoSync).toBe(false);

        await manager.setAutoSync(true);

        expect(manager.get().sync.realtimeSync).toBe(false);
        expect(manager.get().sync.autoSync).toBe(true);

        await manager.setRealtimeSync(true);

        expect(manager.get().sync.realtimeSync).toBe(true);
        expect(manager.get().sync.autoSync).toBe(false);
    });

    it("Сохраняет все параллельно запрошенные изменения", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();

        await Promise.all([
            manager.setServerUrl("https://sync.example.com"),
            manager.setSyncInterval(600),
            manager.setSyncOnStartup(true),
            manager.setEncryptionEnabled(true),
            manager.setDebugMode(true)
        ]);

        const settings = manager.get();

        expect(settings.connection.serverUrl).toBe("https://sync.example.com");
        expect(settings.sync.syncInterval).toBe(600);
        expect(settings.sync.syncOnStartup).toBe(true);
        expect(settings.encryption.enabled).toBe(true);
        expect(settings.advanced.debugMode).toBe(true);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(settings);
    });

    it("Сбрасывает и сохраняет настройки по умолчанию", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);
        await manager.setRealtimeSync(true);

        await manager.reset();

        expect(manager.get()).toEqual(DEFAULT_SETTINGS);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(DEFAULT_SETTINGS);
    });

    it("Не сохраняет недопустимое значение параметра", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setSyncInterval(600);

        const before = await adapter.read(paths.settings);

        const write = vi.spyOn(adapter, "write");

        await expect(
            manager.setSyncInterval(-1)
        ).rejects.toThrow();

        expect(write).not.toHaveBeenCalled();
        expect(manager.get().sync.syncInterval).toBe(600);
        expect(await adapter.read(paths.settings)).toBe(before);
    });
});

describe("Менеджер настроек: ошибки защищённой записи", () => {
    it("Сохраняет предыдущие настройки при ошибке записи временного файла", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.read(paths.settings);

        vi.spyOn(adapter, "write").mockRejectedValueOnce(
            new Error("Искусственная ошибка записи.")
        );

        await expect(
            manager.setEncryptionEnabled(false)
        ).rejects.toThrow();

        expect(await adapter.read(paths.settings)).toBe(before);
        expect(manager.get().encryption.enabled).toBe(true);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Отклоняет повреждённое содержимое временного файла", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.read(paths.settings);
        const originalWrite = adapter.write.bind(adapter);

        vi.spyOn(adapter, "write").mockImplementationOnce(
            (path, content) => originalWrite(path, content + "!")
        );

        await expect(
            manager.setEncryptionEnabled(false)
        ).rejects.toThrow("Содержимое временного файла");

        expect(await adapter.read(paths.settings)).toBe(before);
        expect(manager.get().encryption.enabled).toBe(true);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Сохраняет основной файл при ошибке первого переименования", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.read(paths.settings);

        vi.spyOn(adapter, "rename").mockRejectedValueOnce(
            new Error("Искусственная ошибка переименования.")
        );

        await expect(
            manager.setEncryptionEnabled(false)
        ).rejects.toThrow();

        expect(await adapter.read(paths.settings)).toBe(before);
        expect(manager.get().encryption.enabled).toBe(true);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Восстанавливает основной файл при ошибке второго переименования", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.read(paths.settings);
        const originalRename = adapter.rename.bind(adapter);

        vi.spyOn(adapter, "rename")
            .mockImplementationOnce(
                (source, destination) => originalRename(source, destination)
            )
            .mockRejectedValueOnce(
                new Error("Искусственная ошибка установки нового файла.")
            );

        await expect(
            manager.setEncryptionEnabled(false)
        ).rejects.toThrow();

        expect(await adapter.exists(paths.settings)).toBe(true);
        expect(await adapter.read(paths.settings)).toBe(before);
        expect(await adapter.exists(paths.previous)).toBe(false);
        expect(manager.get().encryption.enabled).toBe(true);
    });
});

describe("Менеджер настроек: восстановление после отказов", () => {
    it("Сохраняет предыдущую копию при ошибке проверки основного файла", async () => {
        const { manager, adapter, paths, createManager } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.read(paths.settings);
        const originalRead = adapter.read.bind(adapter);

        vi.spyOn(adapter, "read")
            .mockImplementationOnce(path => originalRead(path))
            .mockRejectedValueOnce(
                new Error("Искусственная ошибка проверки основного файла.")
            );

        await expect(
            manager.setEncryptionEnabled(false)
        ).rejects.toThrow();

        expect(await adapter.read(paths.previous)).toBe(before);
        expect(manager.get().encryption.enabled).toBe(true);

        const next = createManager();

        await next.load();

        expect(next.get().encryption.enabled).toBe(false);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Считает запись успешной при ошибке последующей очистки", async () => {
        const { manager, adapter, logger, paths, createManager } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        vi.spyOn(adapter, "remove").mockRejectedValueOnce(
            new Error("Искусственная ошибка удаления.")
        );

        await manager.setEncryptionEnabled(false);

        expect(manager.get().encryption.enabled).toBe(false);
        expect(logger.warn).toHaveBeenCalled();
        expect(await adapter.exists(paths.previous)).toBe(true);

        const next = createManager();

        await next.load();

        expect(next.get().encryption.enabled).toBe(false);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Сохраняет предыдущую копию при невозможности немедленного восстановления", async () => {
        const { manager, adapter, logger, paths, createManager } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setEncryptionEnabled(true);

        const before = await adapter.read(paths.settings);
        const originalRename = adapter.rename.bind(adapter);

        vi.spyOn(adapter, "rename")
            .mockImplementationOnce(
                (source, destination) => originalRename(source, destination)
            )
            .mockRejectedValueOnce(
                new Error("Искусственная ошибка установки нового файла.")
            )
            .mockRejectedValueOnce(
                new Error("Искусственная ошибка восстановления.")
            );

        await expect(
            manager.setEncryptionEnabled(false)
        ).rejects.toThrow();

        expect(await adapter.exists(paths.settings)).toBe(false);
        expect(await adapter.read(paths.previous)).toBe(before);
        expect(manager.get().encryption.enabled).toBe(true);
        expect(logger.error).toHaveBeenCalled();

        const next = createManager();

        await next.load();

        expect(next.get().encryption.enabled).toBe(true);
        expect(await adapter.read(paths.settings)).toBe(before);
        expect(await adapter.exists(paths.previous)).toBe(false);
        expect(await adapter.exists(paths.temporary)).toBe(false);
    });

    it("Не удаляет каталог вместо файла настроек", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();

        await adapter.mkdir(paths.settings);

        await expect(
            manager.setEncryptionEnabled(true)
        ).rejects.toThrow();

        expect(await adapter.stat(paths.settings)).toMatchObject({
            type: "folder"
        });

        expect(manager.get().encryption.enabled).toBe(false);
    });

    it("Продолжает обработку очереди после ошибки записи", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();

        vi.spyOn(adapter, "write").mockRejectedValueOnce(
            new Error("Искусственная ошибка записи.")
        );

        const results = await Promise.allSettled([
            manager.setEncryptionEnabled(true),
            manager.setDebugMode(true)
        ]);

        expect(results[0]?.status).toBe("rejected");
        expect(results[1]?.status).toBe("fulfilled");

        expect(manager.get().encryption.enabled).toBe(false);
        expect(manager.get().advanced.debugMode).toBe(true);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(manager.get());
    });
});

describe("Менеджер настроек: восстановление при загрузке", () => {
    it("Восстанавливает предыдущий файл при отсутствии основного", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.encryption.enabled = true;

        await adapter.write(
            paths.previous,
            JSON.stringify(settings)
        );

        await adapter.write(paths.temporary, "{");

        await manager.load();

        expect(manager.get()).toEqual(settings);
        expect(await adapter.exists(paths.settings)).toBe(true);
        expect(await adapter.exists(paths.previous)).toBe(false);
        expect(await adapter.exists(paths.temporary)).toBe(false);
    });

    it("Использует основной файл при наличии предыдущей копии", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.encryption.enabled = true;

        await adapter.write(
            paths.settings,
            JSON.stringify(settings)
        );

        await adapter.write(
            paths.previous,
            JSON.stringify(DEFAULT_SETTINGS)
        );

        await adapter.write(paths.temporary, "{");

        await manager.load();

        expect(manager.get()).toEqual(settings);
        expect(await adapter.exists(paths.previous)).toBe(false);
        expect(await adapter.exists(paths.temporary)).toBe(false);
    });

    it("Не использует незавершённый временный файл как основные настройки", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.encryption.enabled = true;

        await adapter.write(
            paths.temporary,
            JSON.stringify(settings)
        );

        await manager.load();

        expect(manager.get()).toEqual(DEFAULT_SETTINGS);
        expect(await adapter.exists(paths.temporary)).toBe(false);
        expect(await adapter.exists(paths.settings)).toBe(false);
    });

    it("Не удаляет предыдущую копию при повреждённом основном файле", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const previous = JSON.stringify(DEFAULT_SETTINGS);

        await adapter.write(paths.settings, "{");
        await adapter.write(paths.previous, previous);

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.read(paths.previous)).toBe(previous);
    });

    it("Не очищает вспомогательные файлы при неполной структуре настроек", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const previous = JSON.stringify(DEFAULT_SETTINGS);

        await adapter.write(
            paths.settings,
            JSON.stringify({ schemaVersion: 1 })
        );

        await adapter.write(paths.previous, previous);
        await adapter.write(paths.temporary, "{");

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.read(paths.previous)).toBe(previous);
        expect(await adapter.read(paths.temporary)).toBe("{");
    });

    it("Не удаляет каталог вместо временного файла", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(
            paths.settings,
            JSON.stringify(DEFAULT_SETTINGS)
        );

        await adapter.mkdir(paths.temporary);

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.stat(paths.temporary)).toMatchObject({
            type: "folder"
        });
    });

    it("Сохраняет предыдущую копию при основном файле со значением null", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const settings = structuredClone(DEFAULT_SETTINGS);

        settings.encryption.enabled = true;

        const previous = JSON.stringify(settings);

        await adapter.write(paths.settings, "null");
        await adapter.write(paths.previous, previous);

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.read(paths.previous)).toBe(previous);
    });

    it("Загружает настройки по умолчанию из null при отсутствии предыдущей копии", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await adapter.write(paths.settings, "null");

        await manager.load();

        expect(manager.get()).toEqual(DEFAULT_SETTINGS);
    });

    describe("Менеджер настроек: выгрузка и повторная загрузка", () => {
        it("Завершает ожидающие операции после выгрузки", async () => {
            const { manager, adapter, paths } =
                await createSettingsEnvironment();

            await manager.load();

            const operations = [
                manager.setEncryptionEnabled(true),
                manager.setSyncInterval(600),
                manager.setDebugMode(true)
            ];

            manager.prepareForUnload();

            await Promise.all(operations);

            const saved = JSON.parse(
                await adapter.read(paths.settings)
            );

            expect(saved.encryption.enabled).toBe(true);
            expect(saved.sync.syncInterval).toBe(600);
            expect(saved.advanced.debugMode).toBe(true);
        });

        it("Запрещает новые операции после выгрузки", async () => {
            const { manager, adapter } =
                await createSettingsEnvironment();

            await manager.load();

            const write = vi.spyOn(adapter, "write");

            manager.prepareForUnload();

            await expect(
                manager.setEncryptionEnabled(true)
            ).rejects.toThrow("Менеджер настроек завершает работу.");

            expect(write).not.toHaveBeenCalled();
        });

        it("Ожидает завершения записи предыдущего экземпляра", async () => {
            const { manager, adapter, createManager } =
                await createSettingsEnvironment();

            await manager.load();
            await manager.setEncryptionEnabled(false);

            let release!: () => void;
            let signalStarted!: () => void;

            const gate = new Promise<void>(resolve => {
                release = resolve;
            });

            const started = new Promise<void>(resolve => {
                signalStarted = resolve;
            });

            const originalWrite = adapter.write.bind(adapter);

            vi.spyOn(adapter, "write").mockImplementationOnce(
                async (path, content) => {
                    signalStarted();

                    await gate;
                    await originalWrite(path, content);
                }
            );

            const saving = manager.setEncryptionEnabled(true);

            await started;

            manager.prepareForUnload();

            const next = createManager();

            let loaded = false;

            const loading = next.load().then(() => {
                loaded = true;
            });

            await Promise.resolve();

            expect(loaded).toBe(false);

            release();

            await Promise.all([saving, loading]);

            expect(loaded).toBe(true);
            expect(next.get().encryption.enabled).toBe(true);
        });

        it("Не блокирует загрузку после ошибки предыдущего экземпляра", async () => {
            const { manager, adapter, createManager } =
                await createSettingsEnvironment();

            await manager.load();
            await manager.setEncryptionEnabled(false);

            vi.spyOn(adapter, "write").mockRejectedValueOnce(
                new Error("Искусственная ошибка записи.")
            );

            const saving = manager.setEncryptionEnabled(true);

            const failure = expect(saving).rejects.toThrow();

            manager.prepareForUnload();

            const next = createManager();

            await next.load();
            await failure;

            expect(next.get().encryption.enabled).toBe(false);
        });

        it("Удаляет временную ссылку на очередь предыдущего экземпляра", async () => {
            const { manager, plugin, createManager } =
                await createSettingsEnvironment();

            await manager.load();

            const saving = manager.setEncryptionEnabled(true);

            manager.prepareForUnload();

            const next = createManager();

            await next.load();
            await saving;

            const key = Symbol.for(
                "syncora.pendingSettingsOperations"
            );

            expect(Reflect.has(plugin.app, key)).toBe(false);
        });
    });
});