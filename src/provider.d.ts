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
  // With a head start. Whether these words may run before the request is over,
  // or be planned at a pause, and what became of an early step.
  mayStart?(text: string): boolean;
  mayPrepare?(text: string): boolean;
  stepped?(): boolean;
  tr(message: string, values?: Record<string, unknown>): string;
  act(
    steps: readonly { action: string }[],
    localOnly?: boolean,
  ): Promise<string | void>;
}
