import { beforeEach, describe, expect, it } from "vitest";
import { MemoryFileAdapter } from "./mocks/file-adapter";

describe("Виртуальная файловая система", () => {
    let adapter: MemoryFileAdapter;

    beforeEach(() => {
        adapter = new MemoryFileAdapter();
    });

    it("Создаёт и читает файл", async () => {
        await adapter.write("data.json", "TEST");

        expect(await adapter.exists("data.json")).toBe(true);
        expect(await adapter.read("data.json")).toBe("TEST");
    });

    it("Перезаписывает существующий файл", async () => {
        await adapter.write("data.json", "OLD");

        const before = await adapter.stat("data.json");

        await adapter.write("data.json", "NEW");

        const after = await adapter.stat("data.json");

        expect(await adapter.read("data.json")).toBe("NEW");
        expect(after?.ctime).toBe(before?.ctime);
        expect(after?.mtime).toBeGreaterThan(before?.mtime ?? 0);
    });

    it("Переименовывает файл", async () => {
        await adapter.write("data.json.tmp", "TEST");

        await adapter.rename("data.json.tmp", "data.json");

        expect(await adapter.exists("data.json.tmp")).toBe(false);
        expect(await adapter.read("data.json")).toBe("TEST");
    });

    it("Запрещает замену существующего файла через переименование", async () => {
        await adapter.write("data.json", "OLD");
        await adapter.write("data.json.tmp", "NEW");

        await expect(
            adapter.rename("data.json.tmp", "data.json")
        ).rejects.toThrow();

        expect(await adapter.read("data.json")).toBe("OLD");
        expect(await adapter.read("data.json.tmp")).toBe("NEW");
    });

    it("Удаляет файл", async () => {
        await adapter.write("data.json", "TEST");
        await adapter.remove("data.json");

        expect(await adapter.exists("data.json")).toBe(false);
        expect(await adapter.stat("data.json")).toBeNull();
    });

    it("Создаёт каталог и файл внутри него", async () => {
        await adapter.mkdir("syncora");
        await adapter.write("syncora/data.json", "TEST");

        expect(await adapter.stat("syncora")).toMatchObject({
            type: "folder"
        });

        expect(await adapter.read("syncora/data.json")).toBe("TEST");
    });

    it("Запрещает запись вместо каталога", async () => {
        await adapter.mkdir("data.json");

        await expect(
            adapter.write("data.json", "TEST")
        ).rejects.toThrow();

        expect(await adapter.stat("data.json")).toMatchObject({
            type: "folder"
        });
    });

    it("Запрещает запись в отсутствующий каталог", async () => {
        await expect(
            adapter.write("syncora/data.json", "TEST")
        ).rejects.toThrow();
    });

    it("Корректно определяет размер файла с кириллицей", async () => {
        await adapter.write("data.json", "Юна");

        expect(await adapter.stat("data.json")).toMatchObject({
            type: "file",
            size: 6
        });
    });
});