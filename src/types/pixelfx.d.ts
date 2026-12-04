declare module 'pixelfx' {
  export interface PixelFxFrame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    color: Uint32Array;
    light: Uint32Array;
  }

  export interface PixelFxActor {
    mask: { w: number; h: number; data: Uint8Array };
    pixels: Uint32Array;
    x: number;
    y: number;
    w: number;
    h: number;
    k: number;
    head: [number, number];
    chest: [number, number];
    eyes?: Array<[number, number]>;
  }

  export interface PixelFxMeta {
    name?: string;
    desc?: string;
    tags?: string[];
    size?: [number, number];
    origin?: [number, number];
    duration?: number;
    loop?: boolean;
    fps?: number;
    bg?: string;
    actor?: number;
    options?: Record<string, unknown>;
  }

  export interface PixelFxModule {
    meta?: PixelFxMeta;
    draw?: (p: unknown, t: number, o: Record<string, unknown>) => void;
    drawBack?: (p: unknown, t: number, o: Record<string, unknown>) => void;
    create?: (o: Record<string, unknown>) => {
      update?: (dt: number, o: Record<string, unknown>) => void;
      draw: (p: unknown, t: number, o: Record<string, unknown>) => void;
      drawBack?: (p: unknown, t: number, o: Record<string, unknown>) => void;
    };
  }

  export interface PixelFxInstance {
    meta: PixelFxMeta;
    options: Record<string, unknown>;
    readonly t: number;
    update(dt: number): void;
    draw(frame: PixelFxFrame, layer?: 'back' | 'front'): void;
    stop(): void;
    done(): boolean;
  }

  export function createFrame(w: number, h: number, ox?: number, oy?: number): PixelFxFrame;
  export function clearFrame(frame: PixelFxFrame): PixelFxFrame;
  export function createFx(mod: PixelFxModule, opts?: Record<string, unknown>): PixelFxInstance;
  export function composite(
    frame: PixelFxFrame,
    out: Uint8ClampedArray | Uint8Array,
    bg?: number | Uint32Array | null,
    lightK?: number,
  ): Uint8ClampedArray | Uint8Array;
}

declare module 'pixelfx/fx/*' {
  import type { PixelFxModule } from 'pixelfx';
  export const meta: PixelFxModule['meta'];
  export const draw: PixelFxModule['draw'];
  export const drawBack: PixelFxModule['drawBack'];
  export const create: PixelFxModule['create'];
}
