import { App, Modal, Setting } from "obsidian";

export class SettingsRestoreModal extends Modal {
    constructor(
        app: App,
        private readonly backups: string[],
        private readonly onConfirm: (fileName: string) => void,
        private readonly onDismiss?: () => void
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;

        contentEl.empty();

        contentEl.createEl("h2", {
            text: "Восстановление настроек"
        });

        if (this.backups.length === 0) {
            contentEl.createEl("p", {
                text: "Доступные резервные копии настроек отсутствуют."
            });

            new Setting(contentEl)
                .addButton(button => button
                    .setButtonText("Закрыть")
                    .onClick(() => this.close()));

            return;
        }

        let selected = this.backups[0]!;

        contentEl.createEl("p", {
            text: "Выберите резервную копию, из которой необходимо восстановить настройки."
        });

        new Setting(contentEl)
            .setName("Резервная копия")
            .addDropdown(dropdown => {
                for (const fileName of this.backups) {
                    dropdown.addOption(fileName, fileName);
                }

                dropdown
                    .setValue(selected)
                    .onChange(value => {
                        selected = value;
                    });
            });

        contentEl.createEl("p", {
            text: "Текущие настройки будут заменены. Перед восстановлением автоматически создаётся их резервная копия."
        });

        new Setting(contentEl)
            .addButton(button => button
                .setButtonText("Отмена")
                .onClick(() => this.close()))
            .addButton(button => button
                .setButtonText("Восстановить")
                .setWarning()
                .onClick(() => {
                    this.close();
                    this.onConfirm(selected);
                }));
    }

    onClose(): void {
        this.contentEl.empty();

        this.onDismiss?.();
    }
}