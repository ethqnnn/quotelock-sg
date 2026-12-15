/**
 * Design tokens for places that cannot read CSS variables: SVG icons, generated images
 * (icon, Open Graph) and emails. The same values are defined for the UI in app/tokens.css;
 * tests/tokens.test.ts fails if the two drift apart. Never put one-off hex codes in components.
 *
 * Contrast (WCAG): ink on paper 15.8:1. Accent #0FB5A0 is for fills with ink on top (6.7:1);
 * it is too light for text or white-on-accent. Use accentStrong for accent text and links on light
 * backgrounds (5.1:1 on paper) and for white text on an accent fill (5.6:1).
 */
export const color = {
  ink: "#0B1B33",
  inkSoft: "#44516A",
  paper: "#F7F5F0",
  surface: "#FFFFFF",
  line: "#E4E0D6",
  accent: "#0FB5A0",
  accentStrong: "#087568",
  accentSoft: "#DDF5F1",
  wait: "#9A4A08",
  waitSoft: "#FDF1DE",
  ok: "#166534",
  okSoft: "#E3F4E8",
  overdue: "#B42318",
  overdueSoft: "#FDECEA",
} as const;

export type ColorToken = keyof typeof color;

export const radius = { sm: 8, md: 12, card: 16, pill: 999 } as const;
