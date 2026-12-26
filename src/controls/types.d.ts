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
export interface Snapshot {
  window: string;
  controls: NativeControl[];
  truncated?: boolean;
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
