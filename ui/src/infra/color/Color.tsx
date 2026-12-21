/** A plain HSL color — the one shape every color control in the platform speaks, so pickers, swatches, and product-level types (like the theme's AccentColor) all stay interchangeable. */
export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export function hslToCss(c: HslColor): string {
  return `hsl(${c.h} ${c.s}% ${c.l}%)`;
}

export function sameColor(a: HslColor, b: HslColor): boolean {
  return a.h === b.h && a.s === b.s && a.l === b.l;
}

/** h in [0,360), s/l in [0,1] — returns 0-255 RGB channels, for canvas ImageData work where CSS color strings aren't an option. */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let [r, g, b] = [0, 0, 0];
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/** Parse an opaque RGB hex string to HSL without quantising the channels. */
export function hexToHsl(hex: string): HslColor | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (delta) {
    h = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: delta ? delta / (1 - Math.abs(2 * l - 1)) * 100 : 0, l: l * 100 };
}

/** The nearest opaque RGB hex value represented by this color. */
export function hslToHex(color: HslColor): string {
  return `#${hslToRgb((color.h % 360 + 360) % 360, color.s / 100, color.l / 100).map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
