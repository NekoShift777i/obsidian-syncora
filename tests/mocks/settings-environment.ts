import type { Plugin } from "obsidian";
import { vi } from "vitest";
import { Logger } from "../../src/core/logger";
import { SettingsManager } from "../../src/settings/settings-manager";
import { MemoryFileAdapter } from "./file-adapter";

export async function createSettingsEnvironment() {
    const adapter = new MemoryFileAdapter();

    const directory = ".obsidian/plugins/syncora";

    await adapter.mkdir(".obsidian");
    await adapter.mkdir(".obsidian/plugins");
    await adapter.mkdir(directory);

    const logger = new Logger("Tests", () => false);

    vi.spyOn(logger, "debug").mockImplementation(() => {});
    vi.spyOn(logger, "info").mockImplementation(() => {});
    vi.spyOn(logger, "warn").mockImplementation(() => {});
    vi.spyOn(logger, "error").mockImplementation(() => {});
    vi.spyOn(logger, "child").mockReturnValue(logger);

    const plugin = {
        app: {
            vault: {
                adapter
            }
        },
        manifest: {
            dir: directory
        }
    } as unknown as Plugin;

    const createManager = (): SettingsManager => {
        return new SettingsManager(plugin, logger);
    };

    return {
        adapter,
        logger,
        plugin,
        createManager,
        manager: createManager(),
        paths: {
            directory,
            settings: `${directory}/data.json`,
            temporary: `${directory}/data.json.tmp`,
            previous: `${directory}/data.json.previous`,
            backups: `${directory}/backups`
        }
    };
}