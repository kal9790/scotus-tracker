// Agreement-matrix colors. The scale is still cream at low agreement and
// navy at high agreement. Text switches to cream once ink no longer clears
// WCAG AA, and the middle of the scale is darkened just enough that the
// cream text clears it too.

const CREAM = [243, 239, 230];
const NAVY = [27, 51, 88];
const INK = [28, 36, 48];
const LIGHT = [247, 243, 234];
const INK_HEX = "#1c2430";
const LIGHT_HEX = "#f7f3ea";
const MIN_CONTRAST = 4.5;
// A little above the minimum, so a cell on the switch does not land at 4.50.
const LIGHT_FLOOR = 4.6;

function channel(value) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(rgb) {
  const [r, g, b] = rgb;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground, background) {
  const fg = relativeLuminance(typeof foreground === "string" ? hexToRgb(foreground) : foreground);
  const bg = relativeLuminance(typeof background === "string" ? hexToRgb(background) : background);
  const lighter = Math.max(fg, bg);
  const darker = Math.min(fg, bg);
  return (lighter + 0.05) / (darker + 0.05);
}

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function mix(t) {
  return CREAM.map((start, index) => Math.round(start - t * (start - NAVY[index])));
}

export function paintCell(same, shared) {
  if (!shared) return { background: [247, 244, 238], color: "#5c6675" };
  const rate = same / shared;
  if (!Number.isFinite(rate)) return { background: [247, 244, 238], color: "#5c6675" };
  let t = Math.max(0, Math.min(1, (rate - 0.4) / 0.6));
  let background = mix(t);
  if (contrastRatio(INK, background) >= MIN_CONTRAST) {
    return { background, color: INK_HEX };
  }
  // Neither ink nor cream is readable on this middle shade. Walk up the
  // same cream-to-navy scale until cream text clears the floor.
  let guard = 0;
  while (t < 1 && contrastRatio(LIGHT, background) < LIGHT_FLOOR && guard < 1000) {
    t = Math.min(1, t + 0.001);
    background = mix(t);
    guard += 1;
  }
  return { background, color: LIGHT_HEX };
}

export function cellStyle(same, shared) {
  const paint = paintCell(same, shared);
  const [red, green, blue] = paint.background;
  return `background:rgb(${red},${green},${blue});color:${paint.color}`;
}
