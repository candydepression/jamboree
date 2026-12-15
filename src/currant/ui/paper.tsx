// The paper: cream, grid, grain. And the three things drawn on it: words, boxes, marks.
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type TextProps, type ViewProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { edge, type, useColor, useGrid, type TypeKind } from './tokens';

const grain = require('../../../assets/paper/grain.png');
const party = require('../../../assets/paper/party.png');

/** Grain: one 260 x 260 tile, repeated at its own size. Backgrounds only, never over words.
 *  `box` = grain inside an empty box, field, notice or sheet: none at night.
 *  The minimum size matters: React Native shrinks a repeated image that is bigger than its view,
 *  which would make the grain finer in small boxes. So the image stays big and the box crops it. */
export function Grain({ box }: { box?: boolean }) {
  const c = useColor();
  if (box && !c.grainOnBoxes) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', overflow: 'hidden', opacity: c.grain }]}>
      <Image source={grain} resizeMode="repeat" style={{ width: '100%', height: '100%', minWidth: 520, minHeight: 520 }} />
    </View>
  );
}

/** The grid. Every 1u faint, every 2u stronger: across from the left margin, down from the top. */
export function Grid({ on, top = 0 }: { on?: boolean; top?: number }) {
  const { u, left, width } = useGrid();
  const c = useColor();
  const [height, setHeight] = useState(0);
  const ink = on ? c.gridOnMauve : c.grid;
  let faint = '';
  let strong = '';
  for (let i = -1; left + i * u <= width; i++) {
    const line = `M${left + i * u + 0.5} 0V${height}`;
    faint += line;
    if (i % 2 === 0) strong += line;
  }
  // `top` = where this piece of paper starts on the screen, so a separate piece (the bottom bar)
  // keeps its lines in step with the page's.
  const first = Math.ceil(top / u);
  for (let i = first; i * u - top <= height; i++) {
    const line = `M0 ${i * u - top + 0.5}H${width}`;
    faint += line;
    if (i % 2 === 0) strong += line;
  }
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 ? (
        <Svg width={width} height={height}>
          <Path d={faint} stroke={ink.faint} strokeWidth={1} />
          <Path d={strong} stroke={ink.strong} strokeWidth={1} />
        </Svg>
      ) : null}
    </View>
  );
}

/** A sheet of paper. `on` = mauve (the top of a jam that's on). `cloud` = the "we're on" screen. */
export function Paper({ on, cloud, top, children, style, ...rest }: ViewProps & { on?: boolean; cloud?: boolean; top?: number; children?: ReactNode }) {
  const mauve = on || cloud;
  const c = useColor();
  return (
    <View {...rest} style={[{ backgroundColor: mauve ? c.on : c.paper, overflow: 'hidden' }, style]}>
      {cloud ? (
        <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
          <Image source={party} resizeMode="stretch" style={{ width: '100%', height: '100%' }} />
        </View>
      ) : null}
      <Grid on={mauve} top={top} />
      <Grain />
      {children}
    </View>
  );
}

/** Words. Always flat colour, always on the grid. Pass `on` when they sit on mauve. */
export function Txt({ kind = 'text', soft, on, style, children, ...rest }: TextProps & { kind?: TypeKind; soft?: boolean; on?: boolean }) {
  const { u } = useGrid();
  const c = useColor();
  const { lines, ...look } = type[kind];
  return (
    <Text {...rest}
      style={[look, {
        lineHeight: lines * u,
        color: on ? c.onText : soft ? c.soft : c.ink,
        includeFontPadding: false,
        marginLeft: kind === 'big' ? -3 : 0,
      }, style]}
      maxFontSizeMultiplier={kind === 'big' ? 1.3 : undefined}>
      {children}
    </Text>
  );
}

type Fill = 'empty' | 'full' | 'on' | 'flat';

/** A box, w x h in u. Its outer size is 1 more than the cell, and it hangs 1 over its right and
 *  bottom neighbours, so two boxes side by side share one edge. `h` is the least it can be.
 *  empty = cream + grain. full = flat pale sage. on = mauve + grain. flat = cream, for buttons. */
export function Box({ w, h, fill = 'empty', you, pad = true, row, children, style, ...rest }: ViewProps & {
  w: number; h: number; fill?: Fill; you?: boolean; pad?: boolean; row?: boolean; children?: ReactNode;
}) {
  const { u } = useGrid();
  const c = useColor();
  const back = { empty: c.paper, full: c.full, on: c.on, flat: c.paper }[fill];
  return (
    <View {...rest}
      style={[{ width: w * u + 1, minHeight: h * u + 1, marginRight: -1, marginBottom: -1, backgroundColor: back }, style]}>
      {fill === 'empty' ? <Grain box /> : fill === 'on' ? <Grain /> : null}
      <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', borderWidth: you ? edge.you : edge.box, borderColor: fill === 'on' ? c.onText : c.ink }]} />
      <View style={[pad ? { paddingLeft: u, paddingRight: u, paddingVertical: h >= 4 ? u : 0 } : null,
        row ? { flexDirection: 'row', alignItems: 'flex-start' } : null]}>
        {children}
      </View>
    </View>
  );
}

/** Words about something that's on, inside a line of text: "1 is on". Its width is the words,
 *  rounded up to whole u (pass w in u to fix it). */
export function OnMark({ children, w }: { children: string; w?: number }) {
  const { u } = useGrid();
  const c = useColor();
  const [fit, setFit] = useState<number | null>(null);
  const cells = w ?? (fit ? Math.ceil((fit + 16) / u) : null);
  return (
    <View accessibilityRole="text" accessibilityLabel={children}
      style={{ width: cells ? cells * u + 1 : undefined, alignSelf: 'flex-start', height: 2 * u + 1, marginBottom: -1,
        backgroundColor: c.on, paddingLeft: 8, paddingRight: 8, opacity: cells ? 1 : 0 }}>
      <Grain />
      <Txt kind="bold" on numberOfLines={1} onLayout={(e) => { if (!w) setFit(e.nativeEvent.layout.width); }}
        style={{ alignSelf: 'flex-start' }}>{children}</Txt>
    </View>
  );
}

/** Hatching: not happening. 1px sage lines at 45 degrees, 6px apart, on cream. Never behind words. */
export function Hatch() {
  const c = useColor();
  const [size, setSize] = useState({ w: 0, h: 0 });
  let d = '';
  for (let x = -size.h; x < size.w; x += 6 * Math.SQRT2) d += `M${x} ${size.h}L${x + size.h} 0`;
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', backgroundColor: c.paper }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w ? <Svg width={size.w} height={size.h}><Path d={d} stroke={c.hatch} strokeWidth={1} /></Svg> : null}
    </View>
  );
}
