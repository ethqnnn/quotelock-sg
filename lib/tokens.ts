/**
 * Design tokens for places that cannot read CSS variables: SVG, generated images and emails. The same
 * values are defined for the UI in app/tokens.css; tests/brand.test.ts fails if the two drift apart.
 * Never put one-off hex codes in components.
 *
 * Contrast on white (WCAG): ink 16.2:1, sub 6.0:1, pine 7.9:1, amber-ink 7.5:1, red 5.7:1.
 * White on pine 7.9:1. lock-ink on lock 6.3:1. held-ink on the held stripes 7:1 or more.
 * `lock` is a fill colour only: never text on white.
 */
export const color = {
  ink: "#172321",
  sub: "#586663",
  line: "#DDE3E1",
  mist: "#F1F4F3",
  tint: "#E3EFEC",
  pine: "#0D5B54",
  pineDeep: "#08413C",
  lock: "#2BBFAB",
  lockInk: "#04302A",
  amberInk: "#7A4A00",
  heldInk: "#5C3800",
  heldDark: "#F5CF82",
  heldLight: "#FFF3D9",
  red: "#B93A2B",
  redTint: "#FBEAE7",
  bubble: "#DCF7D2",
  /** WhatsApp chat background behind the bubble (landing page hero). */
  chat: "#EFEAE2",
  surface: "#FFFFFF",
  openInk: "#8A9894",
  radioOff: "#B4C0BC",
  focus: "#7FD9CC",
  toastAction: "#8FE6D8",
} as const;

export type ColorToken = keyof typeof color;

/**
 * The stacked-S app icon's own colours. Frozen: the icon, favicon and share image keep the Phase 1
 * look until a new mark is approved (the three-slot mark in the mockups is only a proposal).
 */
export const markColor = {
  tile: "#0B1B33",
  top: "#0FB5A0",
  bottom: "#F7F5F0",
} as const;

export const radius = { cell: 8, btn: 12, primary: 14, panel: 16, sheet: 22 } as const;
