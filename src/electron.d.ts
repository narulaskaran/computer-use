interface Preferences {
  provider?: string;
  language?: string;
  shortcut?: string;
  defaults?: number;
  models?: Record<string, string>;
  autoListen?: boolean;
  voice?: boolean;
  localVoice?: boolean;
  headStart?: boolean;
  textFirst?: boolean;
  oneWindow?: boolean;
  automaticUpdates?: boolean;
  asksLess?: boolean;
  onboarded?: boolean;
  shareControls?: boolean;
  reviewMode?: "never" | "matters" | "all";
  [key: string]: any;
}
declare const menuBridge: {
  items(fn: (data: MenuData) => void): void;
  size(height: number): void;
  choose(id: string): void;
};
type MenuData = {
  platform: string;
  state: string;
  kind: string;
  items: (
    | { line: true }
    | { line?: false; id: string; fix?: boolean; label: string; hint?: string }
  )[];
};
