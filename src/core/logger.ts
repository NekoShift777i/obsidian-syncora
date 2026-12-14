export class Logger {
    constructor(
        private readonly component: string,
        private readonly isDebugEnabled: () => boolean
    ) {}

    private format(level: string, message: string): string {
        return `[Syncora] [${level}] [${this.component}] ${message}`;
    }

    public debug(message: string): void {
        if (!this.isDebugEnabled()) {
            return;
        }

        console.debug(this.format("DEBUG", message));
    }

    public info(message: string): void {
        console.info(this.format("INFO", message));
    }

    public warn(message: string): void {
        console.warn(this.format("WARN", message));
    }

    public error(message: string): void {
        console.error(this.format("ERROR", message));
    }

    public child(component: string): Logger {
        return new Logger(component, this.isDebugEnabled);
    }
}