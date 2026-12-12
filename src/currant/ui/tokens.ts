// currant design tokens, straight from the rulebook (Claude Doc "currant ux/ui rulebook", rev 37).
// One cobalt ink on paper. Pink only means "a jam is on". Sizes 12/16/24/40/60, weights 400/700.
import { useColorScheme } from 'react-native';

const light = {
  paper: '#f1efe9',
  paper2: '#e8e5dc', // neutral fields: map, empty map, offline band
  ink: '#2a3296',
  soft: '#4a5094', // labels, details, finished or later steps
  tint: '#d6d8ee', // about you only
  field: '#ffffff',
  on: '#ff4fa8', // jams that are on, nothing else
  grid: 'rgba(42,50,150,0.075)',
};
const dark: typeof light = {
  paper: '#121214',
  paper2: '#1b1b1f',
  ink: '#ebe5d6',
  soft: '#bdb7aa',
  tint: '#262a55',
  field: '#1b1b1f',
  on: '#ff4fa8',
  grid: 'rgba(235,229,214,0.075)',
};
export type Ink = typeof light;
export const useInk = (): Ink => (useColorScheme() === 'dark' ? dark : light);

export const font = {
  regular: 'SchibstedGrotesk_400Regular',
  bold: 'SchibstedGrotesk_700Bold',
  mono: 'FragmentMono_400Regular',
} as const;

/** Box edge 16 from the screen, text edge 24 (box + 8 padding). Everything on an 8 grid. */
export const edge = { box: 16, text: 24, pad: 8 } as const;

export const type = {
  big: { fontFamily: font.mono, fontSize: 60, lineHeight: 64 },
  name: { fontFamily: font.bold, fontSize: 40, lineHeight: 48, letterSpacing: -0.4 },
  title: { fontFamily: font.bold, fontSize: 24, lineHeight: 32, letterSpacing: -0.2 },
  count: { fontFamily: font.mono, fontSize: 24, lineHeight: 24 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: font.bold, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  corner: { fontFamily: font.mono, fontSize: 12, lineHeight: 16 },
} as const;
