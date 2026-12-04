/** 颜色工具：把分类色做成"饱满但可读"的色块底色，同类事项再给一点明度偏差 */

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((char) => char + char)
          .join("")
      : clean;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map((channel) =>
      Math.round(Math.max(0, Math.min(255, channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** 按比例压暗：保色相、保饱和度，比往墨色里混更"饱满" */
export function darken(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const factor = 1 - amount;
  return rgbToHex([r * factor, g * factor, b * factor]);
}

/** 向白色提亮 */
export function lighten(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([
    r + (255 - r) * amount,
    g + (255 - g) * amount,
    b + (255 - b) * amount,
  ]);
}

function srgbToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastWithWhite(hex: string): number {
  return 1.05 / (relativeLuminance(hex) + 0.05);
}

/** 把浅色压到白字可读（对比度 ≥ 4.4），色相不变 */
export function readableTone(base: string, minContrast = 4.4): string {
  let tone = base;
  for (let step = 0; step < 24 && contrastWithWhite(tone) < minContrast; step += 1) {
    tone = darken(tone, 0.07);
  }
  return tone;
}

/** 同一分类的第 n 个块：在可读底色的基础上做轻度明度偏差 */
export function variantTone(base: string, index: number): string {
  const tone = readableTone(base);
  const deltas = [0, -0.12, 0.1, -0.2, 0.04, -0.06];
  const delta = deltas[index % deltas.length];
  return delta >= 0 ? lighten(tone, delta) : darken(tone, -delta);
}

/** 几个颜色取平均：同时段融合卡的底色 */
export function averageHex(colors: string[]): string {
  if (colors.length === 0) return "#a9a49b";
  if (colors.length === 1) return colors[0];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const color of colors) {
    const [cr, cg, cb] = hexToRgb(color);
    r += cr;
    g += cg;
    b += cb;
  }
  return rgbToHex([r / colors.length, g / colors.length, b / colors.length]);
}
