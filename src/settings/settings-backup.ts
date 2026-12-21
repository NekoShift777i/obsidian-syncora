import { normalizePath, type Plugin } from "obsidian";
import type { Logger } from "../core/logger";

export class SettingsBackup {
    constructor(
        private readonly plugin: Plugin,
        private readonly logger: Logger
    ) { }

    private getBackupDirectory(): string {
        const pluginDirectory = this.plugin.manifest.dir;

        if (!pluginDirectory) {
            throw new Error(
                "Не удалось определить каталог расширения Syncora."
            );
        }

        return normalizePath(`${pluginDirectory}/backups`);
    }

    private createFileName(
        fromVersion: number,
        toVersion: number
    ): string {
        const timestamp = new Date()
            .toISOString()
            .replace(/[-:.]/g, "");

        return `settings-v${fromVersion}-to-v${toVersion}-${timestamp}.json`;
    }

    public async create(
        data: unknown,
        fromVersion: number,
        toVersion: number
    ): Promise<string> {
        try {
            const adapter = this.plugin.app.vault.adapter;
            const directory = this.getBackupDirectory();

            const content = JSON.stringify(data, null, 4);

            if (content === undefined) {
                throw new Error(
                    "Не удалось подготовить данные для резервного копирования."
                );
            }

            if (!(await adapter.exists(directory))) {
                await adapter.mkdir(directory);
            }

            const fileName = this.createFileName(
                fromVersion,
                toVersion
            );

            const baseName = fileName.slice(0, -5);

            let path = normalizePath(
                `${directory}/${fileName}`
            );

            let suffix = 1;

            while (
                await adapter.exists(path)
                || await adapter.exists(`${path}.tmp`)
            ) {
                path = normalizePath(
                    `${directory}/${baseName}-${suffix}.json`
                );

                suffix++;
            }

            const temporaryPath = `${path}.tmp`;

            try {
                await adapter.write(temporaryPath, content);

                const writtenContent = await adapter.read(temporaryPath);

                if (writtenContent !== content) {
                    throw new Error(
                        "Содержимое резервной копии не соответствует исходным данным."
                    );
                }

                await adapter.rename(temporaryPath, path);
            } catch (error) {
                try {
                    const stat = await adapter.stat(temporaryPath);

                    if (stat?.type === "file") {
                        await adapter.remove(temporaryPath);
                    }
                } catch {
                    this.logger.warn(
                        "Не удалось удалить временный файл резервной копии настроек."
                    );
                }

                throw error;
            }

            this.logger.info(
                "Резервная копия настроек создана."
            );

            this.logger.debug(
                `Создан файл резервной копии: ${path}`
            );

            return path;
        } catch (error) {
            this.logger.error(
                "Не удалось создать резервную копию настроек."
            );

            throw error;
        }
    }

    private isBackupFileName(fileName: string): boolean {
        const pattern =
            /^settings-v\d+-to-v\d+-\d{8}T\d{9}Z(?:-[1-9]\d*)?\.json$/;

        return fileName.match(pattern)?.[0] === fileName;
    }

    public async read(fileName: string): Promise<unknown> {
        try {
            if (!this.isBackupFileName(fileName)) {
                throw new Error(
                    "Недопустимое имя файла резервной копии настроек."
                );
            }

            const adapter = this.plugin.app.vault.adapter;

            const path = normalizePath(
                `${this.getBackupDirectory()}/${fileName}`
            );

            const stat = await adapter.stat(path);

            if (stat?.type !== "file") {
                throw new Error(
                    "Файл резервной копии настроек не найден."
                );
            }

            const content = await adapter.read(path);

            try {
                return JSON.parse(content) as unknown;
            } catch {
                throw new Error(
                    "Резервная копия настроек содержит некорректный JSON."
                );
            }
        } catch (error) {
            this.logger.error(
                "Не удалось прочитать резервную копию настроек."
            );

            throw error;
        }
    }

    public async list(): Promise<string[]> {
        try {
            const adapter = this.plugin.app.vault.adapter;
            const directory = this.getBackupDirectory();

            const stat = await adapter.stat(directory);

            if (!stat) {
                return [];
            }

            if (stat.type !== "folder") {
                throw new Error(
                    "Каталог резервных копий настроек недоступен."
                );
            }

            const entries = await adapter.list(directory);

            return entries.files
                .filter(path => path.startsWith(`${directory}/`))
                .map(path => path.slice(directory.length + 1))
                .filter(fileName => this.isBackupFileName(fileName))
                .sort();
        } catch (error) {
            this.logger.error(
                "Не удалось получить список резервных копий настроек."
            );

            throw error;
        }
    }
}