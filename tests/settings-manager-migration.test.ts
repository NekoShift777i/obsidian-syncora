import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import type { SettingsMigration } from "../src/settings/migrations/types";
import { createSettingsEnvironment } from "./mocks/settings-environment";

const { migrations } = vi.hoisted(() => ({
    migrations: [] as SettingsMigration[]
}));

vi.mock("../src/settings/constants", async importOriginal => {
    const original = await importOriginal<
        typeof import("../src/settings/constants")
    >();

    return {
        ...original,
        SETTINGS_SCHEMA_VERSION: 3
    };
});

vi.mock("../src/settings/migrations/registry", () => ({
    SETTINGS_MIGRATIONS: migrations
}));

describe("Менеджер настроек: комплексная миграция", () => {
    beforeEach(() => {
        vi.useFakeTimers();

        vi.setSystemTime(
            new Date("2026-01-01T00:00:00.000Z")
        );

        migrations.length = 0;

        migrations.push(
            {
                fromVersion: 1,
                toVersion: 2,
                migrate: data => ({ ...data })
            },
            {
                fromVersion: 2,
                toVersion: 3,
                migrate: data => ({
                    ...data,
                    encryption: {
                        enabled: true
                    }
                })
            }
        );
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("Создаёт резервную копию и сохраняет мигрированные настройки", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const original = {
            ...structuredClone(DEFAULT_SETTINGS),
            schemaVersion: 1
        };

        await adapter.write(
            paths.settings,
            JSON.stringify(original)
        );

        await manager.load();

        const backupPath =
            `${paths.backups}/settings-v1-to-v3-20260101T000000000Z.json`;

        expect(
            JSON.parse(await adapter.read(backupPath))
        ).toEqual(original);

        expect(manager.get().schemaVersion).toBe(3);
        expect(manager.get().encryption.enabled).toBe(true);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(manager.get());

        expect(await adapter.exists(paths.temporary)).toBe(false);
        expect(await adapter.exists(paths.previous)).toBe(false);
    });

    it("Не изменяет основной файл при ошибке миграции", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const original = JSON.stringify({
            ...DEFAULT_SETTINGS,
            schemaVersion: 1
        });

        await adapter.write(paths.settings, original);

        migrations.length = 0;

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.read(paths.settings)).toBe(original);
        expect(await adapter.exists(paths.backups)).toBe(false);
    });

    it("Не записывает мигрированные настройки при ошибке резервного копирования", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        const original = JSON.stringify({
            ...DEFAULT_SETTINGS,
            schemaVersion: 1
        });

        await adapter.write(paths.settings, original);

        vi.spyOn(adapter, "write").mockRejectedValueOnce(
            new Error("Искусственная ошибка резервного копирования.")
        );

        await expect(manager.load()).rejects.toThrow();

        expect(await adapter.read(paths.settings)).toBe(original);
    });

    it("Прерывает миграцию при повреждении резервной копии", async () => {
        const { manager, adapter, paths, logger } =
            await createSettingsEnvironment();

        const original = JSON.stringify({
            ...DEFAULT_SETTINGS,
            schemaVersion: 1
        });

        await adapter.write(paths.settings, original);

        const originalWrite = adapter.write.bind(adapter);

        vi.spyOn(adapter, "write").mockImplementation(
            async (path, content) => {
                if (
                    path.startsWith(`${paths.backups}/`)
                    && path.endsWith(".json.tmp")
                ) {
                    await originalWrite(path, "CORRUPTED");

                    return;
                }

                await originalWrite(path, content);
            }
        );

        await expect(
            manager.load()
        ).rejects.toThrow(
            "Содержимое резервной копии не соответствует исходным данным."
        );

        const backupPath =
            `${paths.backups}/settings-v1-to-v3-20260101T000000000Z.json`;

        expect(await adapter.read(paths.settings)).toBe(original);

        expect(await adapter.exists(backupPath)).toBe(false);
        expect(await adapter.exists(`${backupPath}.tmp`)).toBe(false);

        expect(await adapter.exists(paths.temporary)).toBe(false);
        expect(await adapter.exists(paths.previous)).toBe(false);

        expect(logger.error).toHaveBeenCalled();
        expect(logger.info).not.toHaveBeenCalledWith(
            "Миграция настроек с версии 1 на 3 успешно завершена."
        );
    });

    it("Мигрирует резервную копию старой версии при восстановлении", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();

        const original = {
            ...structuredClone(DEFAULT_SETTINGS),
            schemaVersion: 1
        };

        original.encryption.enabled = false;

        const fileName =
            "settings-v1-to-v3-20260101T000000000Z.json";

        const backupPath = `${paths.backups}/${fileName}`;

        const content = JSON.stringify(original);

        await adapter.mkdir(paths.backups);
        await adapter.write(backupPath, content);

        await manager.restore(fileName);

        expect(manager.get().schemaVersion).toBe(3);
        expect(manager.get().encryption.enabled).toBe(true);

        expect(
            JSON.parse(await adapter.read(paths.settings))
        ).toEqual(manager.get());

        expect(await adapter.read(backupPath)).toBe(content);
    });

    it("Прерывает восстановление при отсутствии необходимой миграции", async () => {
        const { manager, adapter, paths } =
            await createSettingsEnvironment();

        await manager.load();
        await manager.setDebugMode(true);

        const current = manager.get();
        const saved = await adapter.read(paths.settings);

        const original = {
            ...structuredClone(DEFAULT_SETTINGS),
            schemaVersion: 1
        };

        const fileName =
            "settings-v1-to-v3-20260101T000000000Z.json";

        await adapter.mkdir(paths.backups);

        await adapter.write(
            `${paths.backups}/${fileName}`,
            JSON.stringify(original)
        );

        migrations.length = 0;

        await expect(
            manager.restore(fileName)
        ).rejects.toThrow();

        expect(manager.get()).toEqual(current);
        expect(await adapter.read(paths.settings)).toBe(saved);
    });
});