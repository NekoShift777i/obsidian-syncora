import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type SyncoraPlugin from "../src/main";
import { SyncoraSettingTab } from "../src/ui/settings-tab";
import {
    ButtonComponent,
    MockContainer,
    Modal,
    Notice,
    SliderComponent,
    TextComponent,
    ToggleComponent
} from "./mocks/obsidian";
import { createSettingsEnvironment } from "./mocks/settings-environment";

async function createTabEnvironment() {
    const environment = await createSettingsEnvironment();

    await environment.manager.load();

    const plugin = Object.assign(environment.plugin, {
        settingsManager: environment.manager
    }) as unknown as SyncoraPlugin;

    const tab = new SyncoraSettingTab(plugin.app, plugin);

    tab.display();

    await vi.advanceTimersByTimeAsync(0);

    const container = tab.containerEl as unknown as MockContainer;

    function getComponent<T>(
        name: string,
        componentClass: new () => T
    ): T {
        const component = container.settings.find(
            setting => setting.name === name
        )?.component;

        if (!(component instanceof componentClass)) {
            throw new Error(`Элемент настроек не найден: ${name}`);
        }

        return component;
    }

    return {
        ...environment,
        tab,
        container,
        getComponent
    };
}

describe("Страница настроек: отложенное сохранение", () => {
    beforeEach(() => {
        vi.useFakeTimers();

        Notice.messages.length = 0;
    });

    afterEach(() => {
        for (const modal of [...Modal.opened]) {
            modal.close();
        }
        vi.clearAllTimers();
        vi.useRealTimers();
    });

    it("Сохраняет адрес только после истечения задержки", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        text.input("https://sync.example.com");

        await vi.advanceTimersByTimeAsync(1499);

        expect(manager.get().connection.serverUrl).toBe("");

        await vi.advanceTimersByTimeAsync(1);
        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe(
            "https://sync.example.com"
        );
    });

    it("Перезапускает отсчёт при последовательном вводе", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        text.input("https://");

        await vi.advanceTimersByTimeAsync(1000);

        text.input("https://sync.example.com");

        await vi.advanceTimersByTimeAsync(1499);

        expect(manager.get().connection.serverUrl).toBe("");

        await vi.advanceTimersByTimeAsync(1);
        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe(
            "https://sync.example.com"
        );
    });

    it("Сохраняет интервал после истечения задержки", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        const slider = getComponent(
            "Интервал синхронизации",
            SliderComponent
        );

        slider.input(10);

        await vi.advanceTimersByTimeAsync(999);

        expect(manager.get().sync.syncInterval).toBe(300);

        await vi.advanceTimersByTimeAsync(1);
        await manager.waitForPendingOperations();

        expect(manager.get().sync.syncInterval).toBe(600);
    });

    it("Независимо обрабатывает два отложенных изменения", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        getComponent("Адрес сервера", TextComponent)
            .input("https://sync.example.com");

        getComponent("Интервал синхронизации", SliderComponent)
            .input(10);

        await vi.advanceTimersByTimeAsync(1000);
        await manager.waitForPendingOperations();

        expect(manager.get().sync.syncInterval).toBe(600);
        expect(manager.get().connection.serverUrl).toBe("");

        await vi.advanceTimersByTimeAsync(500);
        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe(
            "https://sync.example.com"
        );
    });

    it("Сохраняет ожидающие изменения при закрытии настроек", async () => {
        const { manager, tab, getComponent } =
            await createTabEnvironment();

        getComponent("Адрес сервера", TextComponent)
            .input("https://sync.example.com");

        getComponent("Интервал синхронизации", SliderComponent)
            .input(10);

        tab.hide();

        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe(
            "https://sync.example.com"
        );

        expect(manager.get().sync.syncInterval).toBe(600);
    });

    it("Сохраняет значение переключателя без задержки", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        getComponent("Сквозное шифрование", ToggleComponent)
            .input(true);

        await manager.waitForPendingOperations();

        expect(manager.get().encryption.enabled).toBe(true);
    });
});

describe("Страница настроек: обработка ошибок", () => {
    beforeEach(() => {
        vi.useFakeTimers({
            toFake: [
                "setTimeout",
                "clearTimeout",
                "performance"
            ]
        });

        Notice.messages.length = 0;
    });

    afterEach(() => {
        for (const modal of [...Modal.opened]) {
            modal.close();
        }

        vi.clearAllTimers();
        vi.useRealTimers();
    });

    it("Восстанавливает адрес сервера при ошибке отложенного сохранения", async () => {
        const { manager, adapter, paths, getComponent } =
            await createTabEnvironment();

        await adapter.mkdir(paths.settings);

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        text.input("https://sync.example.com");

        await vi.advanceTimersByTimeAsync(1500);
        await manager.waitForPendingOperations();

        expect(text.value).toBe("");
        expect(manager.get().connection.serverUrl).toBe("");
        expect(Notice.messages).toHaveLength(1);
    });

    it("Восстанавливает положение ползунка при ошибке записи", async () => {
        const { manager, adapter, paths, getComponent } =
            await createTabEnvironment();

        await adapter.mkdir(paths.settings);

        const slider = getComponent(
            "Интервал синхронизации",
            SliderComponent
        );

        slider.input(10);

        await vi.advanceTimersByTimeAsync(1000);
        await manager.waitForPendingOperations();

        expect(slider.value).toBe(5);
        expect(manager.get().sync.syncInterval).toBe(300);
    });

    it("Восстанавливает оба взаимосвязанных переключателя при ошибке", async () => {
        const { manager, adapter, getComponent } =
            await createTabEnvironment();

        const realtime = getComponent(
            "Синхронизация в реальном времени",
            ToggleComponent
        );

        const periodic = getComponent(
            "Периодическая синхронизация",
            ToggleComponent
        );

        periodic.input(true);

        await manager.waitForPendingOperations();

        vi.spyOn(adapter, "write").mockRejectedValueOnce(
            new Error("Искусственная ошибка записи.")
        );

        realtime.input(true);

        expect(periodic.value).toBe(false);

        await manager.waitForPendingOperations();

        expect(realtime.value).toBe(false);
        expect(periodic.value).toBe(true);
    });

    it("Ограничивает повторные уведомления пятью секундами", async () => {
        const { manager, adapter, paths, getComponent } =
            await createTabEnvironment();

        await adapter.mkdir(paths.settings);

        const toggle = getComponent(
            "Сквозное шифрование",
            ToggleComponent
        );

        toggle.input(true);

        await manager.waitForPendingOperations();

        expect(Notice.messages).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(4999);

        toggle.input(true);

        await manager.waitForPendingOperations();

        expect(Notice.messages).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(1);

        toggle.input(true);

        await manager.waitForPendingOperations();

        expect(Notice.messages).toHaveLength(2);
    });

    it("Не восстанавливает устаревшее значение поверх нового ввода", async () => {
        const { manager, adapter, getComponent } =
            await createTabEnvironment();

        let rejectWrite!: (error: Error) => void;

        const pending = new Promise<void>((_, reject) => {
            rejectWrite = reject;
        });

        vi.spyOn(adapter, "write").mockImplementationOnce(
            () => pending
        );

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        text.input("https://old.example.com");

        await vi.advanceTimersByTimeAsync(1500);

        text.input("https://new.example.com");

        rejectWrite(new Error("Искусственная ошибка записи."));

        await manager.waitForPendingOperations();

        expect(text.value).toBe("https://new.example.com");

        await vi.advanceTimersByTimeAsync(1500);
        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe(
            "https://new.example.com"
        );
    });

    it("Сохраняет ожидающие изменения при повторной отрисовке страницы", async () => {
        const { manager, tab, getComponent } =
            await createTabEnvironment();

        getComponent("Адрес сервера", TextComponent)
            .input("https://sync.example.com");

        tab.display();

        await manager.waitForPendingOperations();
        await vi.advanceTimersByTimeAsync(0);

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        expect(text.value).toBe("https://sync.example.com");
        expect(manager.get().connection.serverUrl).toBe(text.value);
    });

    it("Передаёт ожидающие изменения в очередь при выгрузке", async () => {
        const { manager, tab, getComponent } =
            await createTabEnvironment();

        getComponent("Адрес сервера", TextComponent)
            .input("https://sync.example.com");

        tab.prepareForUnload();
        manager.prepareForUnload();

        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe(
            "https://sync.example.com"
        );
    });

    it("Создаёт резервную копию через пользовательский интерфейс", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        const button = getComponent(
            "Создание резервной копии",
            ButtonComponent
        );

        await button.click();

        await vi.advanceTimersByTimeAsync(0);

        expect(await manager.listBackups()).toHaveLength(1);

        expect(Notice.messages).toContain(
            "Syncora: резервная копия настроек создана."
        );
    });

    it("Сохраняет отложенные изменения перед резервным копированием", async () => {
        const { manager, adapter, paths, getComponent } =
            await createTabEnvironment();

        getComponent("Адрес сервера", TextComponent)
            .input("https://sync.example.com");

        expect(manager.get().connection.serverUrl).toBe("");

        await getComponent(
            "Создание резервной копии",
            ButtonComponent
        ).click();

        const backups = await manager.listBackups();

        expect(backups).toHaveLength(1);

        const saved = JSON.parse(
            await adapter.read(`${paths.backups}/${backups[0]!}`)
        );

        expect(saved.connection.serverUrl).toBe(
            "https://sync.example.com"
        );
    });

    it("Отображает уведомление при ошибке резервного копирования", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        vi.spyOn(manager, "createBackup").mockRejectedValueOnce(
            new Error("Искусственная ошибка резервного копирования.")
        );

        await getComponent(
            "Создание резервной копии",
            ButtonComponent
        ).click();

        await vi.advanceTimersByTimeAsync(0);

        expect(Notice.messages).toContain(
            "Syncora: не удалось создать резервную копию настроек."
        );

        expect(Notice.messages).not.toContain(
            "Syncora: резервная копия настроек создана."
        );

        expect(
            getComponent("Адрес сервера", TextComponent)
        ).toBeDefined();
    });

    it("Игнорирует действия устаревших элементов управления", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        const button = getComponent(
            "Создание резервной копии",
            ButtonComponent
        );

        await button.click();

        await vi.advanceTimersByTimeAsync(0);

        text.input("https://obsolete.example.com");

        await button.click();

        await vi.advanceTimersByTimeAsync(1500);
        await manager.waitForPendingOperations();

        expect(manager.get().connection.serverUrl).toBe("");
        expect(await manager.listBackups()).toHaveLength(1);
    });

    it("Не отображает страницу повторно после её закрытия во время операции", async () => {
        const { tab, container, manager, getComponent } =
            await createTabEnvironment();

        const button = getComponent(
            "Создание резервной копии",
            ButtonComponent
        );

        const operation = button.click();

        tab.hide();

        await operation;
        await vi.advanceTimersByTimeAsync(0);

        expect(container.settings).toHaveLength(0);
        expect(await manager.listBackups()).toHaveLength(1);
    });

    it("Восстанавливает настройки через диалоговое окно", async () => {
        const { manager, adapter, paths, getComponent } =
            await createTabEnvironment();

        await manager.setServerUrl("https://backup.example.com");

        const backupPath = await manager.createBackup();

        const text = getComponent(
            "Адрес сервера",
            TextComponent
        );

        text.input("https://pending.example.com");

        await getComponent(
            "Восстановление настроек",
            ButtonComponent
        ).click();

        expect(Modal.opened).toHaveLength(1);

        const modal = Modal.opened[0]!;

        const button = modal.contentEl.settings
            .flatMap(setting => setting.buttons)
            .find(button => button.text === "Восстановить")!;

        await button.click();

        await manager.waitForPendingOperations();
        await vi.advanceTimersByTimeAsync(1500);

        expect(manager.get().connection.serverUrl).toBe(
            "https://backup.example.com"
        );

        expect(
            getComponent("Адрес сервера", TextComponent).value
        ).toBe("https://backup.example.com");

        const entries = await adapter.list(paths.backups);

        const previousBackup = entries.files.find(
            path => path !== backupPath
        )!;

        expect(
            JSON.parse(await adapter.read(previousBackup))
                .connection.serverUrl
        ).toBe("https://pending.example.com");

        expect(Modal.opened).toHaveLength(0);

        expect(Notice.messages).toContain(
            "Syncora: настройки восстановлены."
        );
    });

    it("Не открывает несколько окон восстановления одновременно", async () => {
        const { getComponent } = await createTabEnvironment();

        const button = getComponent(
            "Восстановление настроек",
            ButtonComponent
        );

        await Promise.all([
            button.click(),
            button.click(),
            button.click()
        ]);

        expect(Modal.opened).toHaveLength(1);

        Modal.opened[0]!.close();

        await button.click();

        expect(Modal.opened).toHaveLength(1);
    });

    it("Закрывает окно восстановления при закрытии настроек", async () => {
        const { tab, getComponent } =
            await createTabEnvironment();

        await getComponent(
            "Восстановление настроек",
            ButtonComponent
        ).click();

        expect(Modal.opened).toHaveLength(1);

        tab.hide();

        expect(Modal.opened).toHaveLength(0);
    });

    it("Не открывает окно после закрытия страницы настроек", async () => {
        const { tab, getComponent } =
            await createTabEnvironment();

        const opening = getComponent(
            "Восстановление настроек",
            ButtonComponent
        ).click();

        tab.hide();

        await opening;

        expect(Modal.opened).toHaveLength(0);
    });

    it("Отображает уведомление при ошибке получения резервных копий", async () => {
        const { manager, getComponent } =
            await createTabEnvironment();

        vi.spyOn(manager, "listBackups").mockRejectedValueOnce(
            new Error("Искусственная ошибка чтения каталога.")
        );

        await getComponent(
            "Восстановление настроек",
            ButtonComponent
        ).click();

        expect(Modal.opened).toHaveLength(0);

        expect(Notice.messages).toContain(
            "Syncora: не удалось получить список резервных копий."
        );
    });
});