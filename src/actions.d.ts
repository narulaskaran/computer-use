// Commands that can be produced by the local parser without model output.
export type KeyPress = { action: "press"; text: string };
export type Shortcut =
  | KeyPress
  | { action: "scroll"; dy: number }
  | { action: "right_click" | "double_click" }
  | { action: "copy_region"; x: number; y: number; w: number; h: number };
export type LocalAction =
  | Shortcut
  | { action: "click" }
  | { action: "open"; text: string }
  | { action: "type"; text: string }
  | { action: "record"; seconds: number }
  | { action: "label"; text: string; x: number; y: number };
