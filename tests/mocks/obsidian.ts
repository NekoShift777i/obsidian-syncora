export function normalizePath(path: string): string {
    return path
        .replace(/\\/g, "/")
        .replace(/\/+/g, "/")
        .replace(/^\/|\/$/g, "");
}

export class App { }

class ValueComponent<T> {
    private handler?: (value: T) => unknown;

    constructor(public value: T) { }

    setValue(value: T): this {
        this.value = value;

        return this;
    }

    onChange(handler: (value: T) => unknown): this {
        this.handler = handler;

        return this;
    }

    input(value: T): void {
        this.value = value;

        this.handler?.(value);
    }
}

export class TextComponent extends ValueComponent<string> {
    constructor() {
        super("");
    }

    setPlaceholder(_value: string): this {
        return this;
    }
}

export class ToggleComponent extends ValueComponent<boolean> {
    constructor() {
        super(false);
    }
}

export class SliderComponent extends ValueComponent<number> {
    constructor() {
        super(0);
    }

    setLimits(
        _min: number,
        _max: number,
        _step: number
    ): this {
        return this;
    }

    setDynamicTooltip(): this {
        return this;
    }
}

export class ButtonComponent {
    text = "";
    warning = false;

    private handler?: () => unknown;

    setButtonText(text: string): this {
        this.text = text;

        return this;
    }

    setWarning(): this {
        this.warning = true;

        return this;
    }

    onClick(handler: () => unknown): this {
        this.handler = handler;

        return this;
    }

    async click(): Promise<void> {
        await this.handler?.();
    }
}

export class DropdownComponent extends ValueComponent<string> {
    readonly options = new Map<string, string>();

    constructor() {
        super("");
    }

    addOption(value: string, label: string): this {
        this.options.set(value, label);

        return this;
    }
}

export class MockContainer {
    readonly settings: Setting[] = [];
    readonly paragraphs: string[] = [];

    empty(): void {
        this.settings.length = 0;
        this.paragraphs.length = 0;
    }

    createEl(
        _tag: string,
        options: { text?: string }
    ): void {
        if (options.text) {
            this.paragraphs.push(options.text);
        }
    }
}

export class Modal {
    static readonly opened: Modal[] = [];

    readonly contentEl = new MockContainer();

    constructor(
        public readonly app: unknown
    ) { }

    open(): void {
        Modal.opened.push(this);

        this.onOpen();
    }

    close(): void {
        const index = Modal.opened.indexOf(this);

        if (index !== -1) {
            Modal.opened.splice(index, 1);
        }

        this.onClose();
    }

    onOpen(): void { }

    onClose(): void { }
}

export class PluginSettingTab {
    readonly containerEl = new MockContainer();

    constructor(
        _app: unknown,
        _plugin: unknown
    ) { }

    hide(): void { }
}

export class Setting {
    name = "";

    readonly buttons: ButtonComponent[] = [];

    component?:
        | TextComponent
        | ToggleComponent
        | SliderComponent
        | ButtonComponent
        | DropdownComponent;

    constructor(container: MockContainer) {
        container.settings.push(this);
    }

    setName(name: string): this {
        this.name = name;

        return this;
    }

    setDesc(_description: string): this {
        return this;
    }

    setHeading(): this {
        return this;
    }

    addText(callback: (component: TextComponent) => unknown): this {
        const component = new TextComponent();

        this.component = component;
        callback(component);

        return this;
    }

    addToggle(callback: (component: ToggleComponent) => unknown): this {
        const component = new ToggleComponent();

        this.component = component;
        callback(component);

        return this;
    }

    addSlider(callback: (component: SliderComponent) => unknown): this {
        const component = new SliderComponent();

        this.component = component;
        callback(component);

        return this;
    }

    addButton(callback: (component: ButtonComponent) => unknown): this {
        const component = new ButtonComponent();

        this.component = component;
        this.buttons.push(component);

        callback(component);

        return this;
    }

    addDropdown(callback: (component: DropdownComponent) => unknown): this {
        const component = new DropdownComponent();

        this.component = component;
        callback(component);

        return this;
    }
}

export class Notice {
    static readonly messages: string[] = [];

    constructor(
        message: string,
        _duration?: number
    ) {
        Notice.messages.push(message);
    }
}

export class Plugin {
    readonly registeredTabs: PluginSettingTab[] = [];

    constructor(
        public readonly app: unknown,
        public readonly manifest: unknown
    ) { }

    addSettingTab(tab: PluginSettingTab): void {
        this.registeredTabs.push(tab);
    }
}