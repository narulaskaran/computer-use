// Shared callbacks supplied by the Electron main process to provider clients.
export interface ProviderCallbacks {
  arm(): void;
  prepare(): void;
  working(): boolean;
  cancel(): void;
  done(message: string): void;
  error(message: string): void;
  status(text: string): void;
  frame(background?: boolean, working?: boolean): Promise<string>;
  tr(message: string, values?: Record<string, unknown>): string;
  act(
    steps: readonly { action: string }[],
    localOnly?: boolean,
  ): Promise<string | void>;
}
