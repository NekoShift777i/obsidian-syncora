import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsRestoreModal } from "../src/ui/settings-restore-modal";
import {
    DropdownComponent,
    MockContainer,
    Modal
} from "./mocks/obsidian";
import { createSettingsEnvironment } from "./mocks/settings-environment";

const FIRST_BACKUP =
    "settings-v1-to-v1-20260101T000000000Z.json";

const SECOND_BACKUP =
    "settings-v1-to-v1-20260102T000000000Z.json";

async function createModal(backups: string[]) {
    const { plugin } = await createSettingsEnvironment();

    const onConfirm = vi.fn();

    const modal = new SettingsRestoreModal(
        plugin.app,
        backups,
        onConfirm
    );

    modal.open();

    const container = modal.contentEl as unknown as MockContainer;

    function getDropdown(): DropdownComponent {
        const component = container.settings.find(
            setting => setting.name === "Резервная копия"
        )?.component;

        if (!(component instanceof DropdownComponent)) {
            throw new Error("Выпадающий список не найден.");
        }

        return component;
    }

    function getButton(text: string) {
        const button = container.settings
            .flatMap(setting => setting.buttons)
            .find(button => button.text === text);

        if (!button) {
            throw new Error(`Кнопка не найдена: ${text}`);
        }

        return button;
    }

    return {
        modal,
        container,
        onConfirm,
        getDropdown,
        getButton
    };
}

describe("Окно восстановления настроек", () => {
    afterEach(() => {
        for (const modal of [...Modal.opened]) {
            modal.close();
        }
    });

    it("Отображает доступные резервные копии", async () => {
        const { getDropdown } = await createModal([
            FIRST_BACKUP,
            SECOND_BACKUP
        ]);

        const dropdown = getDropdown();

        expect([...dropdown.options.keys()]).toEqual([
            FIRST_BACKUP,
            SECOND_BACKUP
        ]);

        expect(dropdown.value).toBe(FIRST_BACKUP);
    });

    it("Подтверждает восстановление выбранной резервной копии", async () => {
        const { getDropdown, getButton, onConfirm } =
            await createModal([
                FIRST_BACKUP,
                SECOND_BACKUP
            ]);

        getDropdown().input(SECOND_BACKUP);

        await getButton("Восстановить").click();

        expect(onConfirm).toHaveBeenCalledExactlyOnceWith(
            SECOND_BACKUP
        );

        expect(Modal.opened).toHaveLength(0);
    });

    it("Подтверждает первую копию без изменения выбора", async () => {
        const { getButton, onConfirm } = await createModal([
            FIRST_BACKUP,
            SECOND_BACKUP
        ]);

        await getButton("Восстановить").click();

        expect(onConfirm).toHaveBeenCalledExactlyOnceWith(
            FIRST_BACKUP
        );
    });

    it("Отменяет восстановление без выполнения операции", async () => {
        const { getButton, onConfirm } = await createModal([
            FIRST_BACKUP
        ]);

        await getButton("Отмена").click();

        expect(onConfirm).not.toHaveBeenCalled();
        expect(Modal.opened).toHaveLength(0);
    });

    it("Отображает сообщение при отсутствии резервных копий", async () => {
        const { container, getButton, onConfirm } =
            await createModal([]);

        expect(container.paragraphs).toContain(
            "Доступные резервные копии настроек отсутствуют."
        );

        const restoreButton = container.settings
            .flatMap(setting => setting.buttons)
            .find(button => button.text === "Восстановить");

        expect(restoreButton).toBeUndefined();

        await getButton("Закрыть").click();

        expect(onConfirm).not.toHaveBeenCalled();
        expect(Modal.opened).toHaveLength(0);
    });

    it("Выделяет кнопку восстановления предупреждающим оформлением", async () => {
        const { getButton } = await createModal([
            FIRST_BACKUP
        ]);

        expect(
            getButton("Восстановить").warning
        ).toBe(true);
    });
});