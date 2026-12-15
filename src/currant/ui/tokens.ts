// currant design tokens. Source: docs/look/CURRANT-LOOK.md. Change a value here, never in a screen.
import { PixelRatio, useColorScheme, useWindowDimensions } from 'react-native';

/** Colours by job, in light and dark ("night paper", Sido 2026-12-14). Same keys in both, so a
 *  screen can't tell which it has. Read them with useColor(), never by hex. */
export const palette = {
  light: {
    paper: '#f2eddb', // cream: the page, an open spot, an empty box
    ink: '#2f5a44', // sage: words, edges, the thick edge
    soft: '#4b6353', // soft sage: small facts, placeholders, a button you can't use. On paper only
    full: '#bccbb0', // pale sage: a person or a jam is there
    on: '#7e4a6e', // mauve: a jam that is on, right now. Nothing else
    onText: '#f2eddb', // words on mauve
    mainFill: '#2f5a44', // the main button
    mainText: '#f2eddb',
    hatch: '#2f5a44',
    grid: { faint: 'rgba(47,90,68,0.06)', strong: 'rgba(47,90,68,0.08)' },
    gridOnMauve: { faint: 'rgba(242,237,219,0.05)', strong: 'rgba(242,237,219,0.09)' },
    backdrop: 'rgba(242,237,219,0.86)', // the page behind a sheet
    grain: 1, // grain strength
    grainOnBoxes: true, // empty boxes, fields, notices, sheets
  },
  dark: {
    paper: '#151411', // night paper
    ink: '#ebe4cf', // cream ink
    soft: '#a59f8b', // soft cream. Never on dark sage
    full: '#34403a', // dark sage
    on: '#8a5480', // night mauve
    onText: '#f6efdc',
    mainFill: '#ebe4cf', // the main button flips to a light fill with dark words
    mainText: '#151411',
    hatch: 'rgba(235,228,207,0.4)',
    grid: { faint: 'rgba(235,228,207,0.045)', strong: 'rgba(235,228,207,0.07)' },
    gridOnMauve: { faint: 'rgba(242,237,219,0.05)', strong: 'rgba(242,237,219,0.09)' },
    backdrop: 'rgba(21,20,17,0.86)',
    grain: 0.6, // softer at night (Sido 2026-12-14 10:54 PM PT: "too grainy")
    grainOnBoxes: true, // Sido 2026-12-14 10:59 PM PT: keep grain on boxes at night
  },
} as const;
export type Colors = (typeof palette)['light'] | (typeof palette)['dark'];

/** The colours for the phone's setting: light or dark. */
export function useColor(): Colors {
  return useColorScheme() === 'dark' ? palette.dark : palette.light;
}

export const edge = { box: 1, you: 3 } as const;

export const font = {
  regular: 'RadioCanadaBig_400Regular',
  semibold: 'RadioCanadaBig_600SemiBold',
  wordmark: 'InterTight_600SemiBold', // the logo's word only, never other text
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
