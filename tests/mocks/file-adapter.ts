import type { DataAdapter, Stat } from "obsidian";

type Entry = {
    ctime: number;
    mtime: number;
} & (
        { type: "file"; content: string; }
        | { type: "folder"; }
    );

export class MemoryFileAdapter implements Pick<
    DataAdapter,
    "exists" | "stat" | "read" | "write" | "rename" | "remove" | "mkdir" | "list"
> {
    private readonly entries = new Map<string, Entry>();
    private clock = 0;

    private ensureParent(path: string): void {
        const separator = path.lastIndexOf("/");

        if (separator <= 0) {
            return;
        }

        const parent = path.slice(0, separator);

        if (this.entries.get(parent)?.type !== "folder") {
            throw new Error(`Родительский каталог отсутствует: ${parent}`);
        }
    }

    async exists(path: string): Promise<boolean> {
        return this.entries.has(path);
    }

    async stat(path: string): Promise<Stat | null> {
        const entry = this.entries.get(path);

        if (!entry) {
            return null;
        }

        return {
            type: entry.type,
            ctime: entry.ctime,
            mtime: entry.mtime,
            size: entry.type === "file"
                ? new TextEncoder().encode(entry.content).length
                : 0
        };
    }

    async read(path: string): Promise<string> {
        const entry = this.entries.get(path);

        if (entry?.type !== "file") {
            throw new Error(`Не удалось прочитать файл: ${path}`);
        }

        return entry.content;
    }

    async write(path: string, content: string): Promise<void> {
        this.ensureParent(path);

        const existing = this.entries.get(path);

        if (existing?.type === "folder") {
            throw new Error(`По пути файла находится каталог: ${path}`);
        }

        const timestamp = ++this.clock;

        this.entries.set(path, {
            type: "file",
            content,
            ctime: existing?.ctime ?? timestamp,
            mtime: timestamp
        });
    }

    async rename(source: string, destination: string): Promise<void> {
        const entry = this.entries.get(source);

        if (entry?.type !== "file") {
            throw new Error(`Исходный файл отсутствует: ${source}`);
        }

        if (this.entries.has(destination)) {
            throw new Error("Целевой файл уже существует.");
        }

        this.ensureParent(destination);

        this.entries.set(destination, entry);
        this.entries.delete(source);
    }

    async remove(path: string): Promise<void> {
        if (this.entries.get(path)?.type !== "file") {
            throw new Error(`Не удалось удалить файл: ${path}`);
        }

        this.entries.delete(path);
    }

    async mkdir(path: string): Promise<void> {
        if (this.entries.has(path)) {
            throw new Error(`Объект уже существует: ${path}`);
        }

        this.ensureParent(path);

        const timestamp = ++this.clock;

        this.entries.set(path, {
            type: "folder",
            ctime: timestamp,
            mtime: timestamp
        });
    }

    async list(path: string): Promise<{
        files: string[];
        folders: string[];
    }> {
        if (this.entries.get(path)?.type !== "folder") {
            throw new Error(`Каталог отсутствует: ${path}`);
        }

        const files: string[] = [];
        const folders: string[] = [];
        const prefix = `${path}/`;

        for (const [entryPath, entry] of this.entries) {
            if (!entryPath.startsWith(prefix)) {
                continue;
            }

            const relativePath = entryPath.slice(prefix.length);

            if (relativePath.includes("/")) {
                continue;
            }

            if (entry.type === "file") {
                files.push(entryPath);
            } else {
                folders.push(entryPath);
            }
        }

        return { files, folders };
    }
}