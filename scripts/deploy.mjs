import { mkdir, copyFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const vaultPath = resolve(projectRoot, "test-vaults", "vault-a");
const pluginPath = join(vaultPath, ".obsidian", "plugins", "syncora");

const files = [
    "main.js",
    "manifest.json"
];

try {
    await access(join(vaultPath, ".obsidian"));

    for (const file of files) {
        await access(join(projectRoot, file));
    }

    await mkdir(pluginPath, { recursive: true });

    for (const file of files) {
        await copyFile(
            join(projectRoot, file),
            join(pluginPath, file)
        );

        console.log(`Syncora: скопирован ${file}`);
    }

    console.log("Syncora: расширение успешно установлено.");
    console.log(`Каталог установки: ${pluginPath}`);
} catch (error) {
    console.error("Syncora: ошибка установки.", error);
    process.exitCode = 1;
}