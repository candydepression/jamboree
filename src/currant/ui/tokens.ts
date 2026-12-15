// currant design tokens, straight from the rulebook (Claude Doc "currant rulebook (one source)",
// https://claude.ai/artifact/3cX577P5LTqQJkNbpXXHFA). Change a value here, never in a screen.
//
// Sage ink on cream graph paper. One font (Archivo at 125% width), one weight (400), no bold.
// Sizes 14 / 16 (running text only) / 28 / 56. Every block is a whole number of 16px squares.
// Mauve means only "a jam is on". Light mode only for now (dark mode needs its own sample first).

export const ink = {
  cream: '#f2eddb', // the paper
  grid: 'rgba(84,128,96,0.2)', // #548060 at 20%: the squares
  sage: '#2f5a44', // all main text, rules, dots, the main button, the warning box
  soft: '#4b6353', // small secondary text: area, date line, labels, disabled
  tint: '#d9e3cf', // the needs band and the pressed state, nothing else
  mauve: '#7e4a6e', // "on" only, always with cream text
} as const;
export type Ink = typeof ink;
export const useInk = (): Ink => ink;

/** One fixed font file: Archivo instanced at width 125, weight 400 (React Native can't set width). */
export const FONT = 'Archivo-Expanded';

/** 1 square = 16px. */
export const SQ = 16;
export const sq = (n: number) => n * SQ;

/** The left text edge is 2 squares in. Bands and boxes may hang 1 square left of it. */
export const edge = { left: sq(2), hang: sq(1) } as const;

/** The right edge: the last grid line at least 32px from the phone's edge (x352 on 390, x336 on 375). */
export const rightEdge = (width: number) => Math.floor((width - 32) / SQ) * SQ;

// Letter spacing is given in points: 0 at 14 and 16, -1.5% at 28, -3% at 56.
export const type = {
  small: { fontFamily: FONT, fontSize: 14, lineHeight: 16, letterSpacing: 0 },
  text: { fontFamily: FONT, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  name: { fontFamily: FONT, fontSize: 28, lineHeight: 32, letterSpacing: -0.42 },
  big: { fontFamily: FONT, fontSize: 56, lineHeight: 64, letterSpacing: -1.68 },
} as const;
export type TypeKind = keyof typeof type;

/** Big type moves left so its letters line up with the small text's edge. The only nudge allowed. */
export const nudge = { name: -2, big: -3 } as const;
