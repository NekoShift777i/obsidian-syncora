import esbuild from "esbuild";
import process from "node:process";

const production = process.argv.includes("--production");

const options = {
    entryPoints: ["src/main.ts"],
    outfile: "main.js",
    bundle: true,
    platform: "browser",
    format: "cjs",
    target: "es2020",
    external: ["obsidian"],
    sourcemap: production ? false : "inline",
    minify: production,
    treeShaking: true,
    logLevel: "info"
};

try {
    if (production) {
        await esbuild.build(options);
    } else {
        const context = await esbuild.context(options);
        await context.watch();
        console.log("Syncora: запущено отслеживание изменений.");
    }
} catch (error) {
    console.error("Syncora: ошибка сборки.", error);
    process.exitCode = 1;
}