import { Plugin } from "obsidian";

export default class SyncoraPlugin extends Plugin {
    async onload(): Promise<void> {
        console.log("Syncora: расширение загружено.");
    }

    onunload(): void {
        console.log("Syncora: расширение выгружено.");
    }
}