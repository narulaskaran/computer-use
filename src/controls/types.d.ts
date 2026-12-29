export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface NativeControl extends Bounds {
  id: string;
  role: string;
  name: string;
  state?: boolean;
}
// Words, or a box to type in. Only read for somebody who turned that on.
export interface NativeText extends Bounds {
  role: string;
  name: string;
  value?: string;
  focus?: boolean;
}
export interface Snapshot {
  window: string;
  controls: NativeControl[];
  text?: NativeText[];
  // How many web pages had anything in them, and whether an app was only just
  // asked to describe its page.
  pages?: number;
  waking?: boolean;
  // Where the largest of those pages shows.
  view?: Bounds;
  truncated?: boolean;
}
// Something readable, in the same units as the bounds it was read in.
export interface ScreenRow {
  role: string;
  name: string;
  value?: string;
  on?: boolean;
  focus?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  // Its middle, in thousandths of the screen.
  at: { x: number; y: number };
  // Set for a control that can be checked again before a click.
  control?: Control;
  [key: string]: unknown;
}
export interface Control {
  name: string;
  role: string;
  left: number;
  top: number;
  w: number;
  h: number;
  x: number;
  y: number;
  target: {
    window: string;
    control: NativeControl;
    at?: { x: number; y: number };
  };
}
