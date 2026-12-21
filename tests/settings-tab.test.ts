import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type SyncoraPlugin from "../src/main";
import { SyncoraSettingTab } from "../src/ui/settings-tab";
import {
    MockContainer,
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
});