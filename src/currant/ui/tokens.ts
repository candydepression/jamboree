// currant design tokens. Source: docs/look/CURRANT-LOOK.md. Change a value here, never in a screen.
import { PixelRatio, useWindowDimensions } from 'react-native';

export const color = {
  cream: '#f2eddb', // the paper, an open spot, words on mauve
  sage: '#2f5a44', // words, edges, the main button
  softSage: '#4b6353', // small facts, on cream only
  paleSage: '#bccbb0', // full: a person or a jam is there
  mauve: '#7e4a6e', // a jam that is on, right now. nothing else
} as const;

/** Grid lines. Each stronger line is drawn on top of a faint one. */
export const gridLine = {
  onCream: { faint: 'rgba(47,90,68,0.06)', strong: 'rgba(47,90,68,0.08)' },
  onMauve: { faint: 'rgba(242,237,219,0.05)', strong: 'rgba(242,237,219,0.09)' },
} as const;

export const edge = { box: 1, you: 3 } as const;

export const font = {
  regular: 'RadioCanadaBig_400Regular',
  semibold: 'RadioCanadaBig_600SemiBold',
} as const;

/** Sizes stay the same on every phone. Line heights are in u, so rows stay on the grid. */
export const type = {
  big: { fontFamily: font.semibold, fontSize: 78, letterSpacing: -3.12, lines: 6 },
  title: { fontFamily: font.semibold, fontSize: 34, letterSpacing: -0.68, lines: 3 },
  text: { fontFamily: font.regular, fontSize: 17, letterSpacing: 0, lines: 2 },
  bold: { fontFamily: font.semibold, fontSize: 17, letterSpacing: 0, lines: 2 },
  small: { fontFamily: font.regular, fontSize: 14, letterSpacing: 0, lines: 2 },
} as const;
export type TypeKind = keyof typeof type;

/** The grid for a screen width. u is width / 30, rounded down to a whole device pixel, so every
 *  multiple of u lands on a pixel. The side margins take up the few pixels left over. */
export function gridFor(width: number, ratio: number) {
  const u = Math.floor((width / 30) * ratio) / ratio;
  const left = Math.round(((width - 28 * u) / 2) * ratio) / ratio;
  return { u, left, content: 28 * u, width };
}

/** The web preview shows a 390-wide column, so it can't use the window's width. */
export function useGrid() {
  const { width } = useWindowDimensions();
  return gridFor(width >= 600 ? 390 : width, PixelRatio.get());
}

/** The first stronger line at or below y. Use it for the top bar, under the phone's safe area. */
export const nextLine = (y: number, u: number) => Math.ceil((y - 0.01) / (2 * u)) * 2 * u;
