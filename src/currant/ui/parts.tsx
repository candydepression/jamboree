// The parts from docs/look/CURRANT-LOOK.md ("The parts"). Screens only arrange these; they never set
// a colour, a size or a font of their own. Sizes are in u (screen width / 30, see tokens.ts).
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Box, Grain, Hatch, OnMark, Paper, Txt } from './paper';
import { edge, font, nextLine, type, useColor, useGrid, type TypeKind } from './tokens';

export { Box, Hatch, OnMark, Paper, Txt };

/** Round a height up to the next 2u, so whatever comes after stays on the stronger lines. */
const snap2 = (h: number, u: number) => Math.ceil((h - 0.5) / (2 * u)) * 2 * u;

/** A block whose height is rounded up to whole 2u once its words have wrapped. */
function Snap({ min, children, style }: { min: number; children: ReactNode; style?: ViewStyle }) {
  const { u } = useGrid();
  const [h, setH] = useState(min * u);
  return (
    <View style={[{ minHeight: Math.max(min * u, h) }, style]}>
      <View onLayout={(e) => { const n = snap2(e.nativeEvent.layout.height, u); if (n !== h) setH(n); }}>{children}</View>
    </View>
  );
}

/** Space in whole u. The usual gap between blocks is 2. */
export const Gap = ({ n = 2 }: { n?: number }) => {
  const { u } = useGrid();
  return <View style={{ height: n * u }} />;
};

// ---------------------------------------------------------------------------------------------
// The page

/** A page: paper under the status bar, the top bar on the first stronger line under the safe area,
 *  the content scrolling with its paper, and the bottom buttons on their own piece of paper. */
export function Page({ top, bottom, children }: { top?: ReactNode; bottom?: ReactNode; children: ReactNode }) {
  const { u, left, content } = useGrid();
  const c = useColor();
  const insets = useSafeAreaInsets();
  const [barAt, setBarAt] = useState(0);
  const barTop = Math.max(4 * u, nextLine(insets.top, u));
  const below = Math.max(3 * u, insets.bottom);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <Paper style={{ flexGrow: 1, paddingTop: barTop, paddingLeft: left, paddingBottom: 4 * u }}>
          <View style={{ width: content }}>
            {top}
            {children}
          </View>
        </Paper>
      </ScrollView>
      {bottom ? (
        <Paper top={barAt} onLayout={(e) => setBarAt(e.nativeEvent.layout.y)}
          style={{ paddingTop: 2 * u, paddingLeft: left, paddingBottom: below }}>
          <View style={{ width: content }}>{bottom}</View>
        </Paper>
      ) : null}
    </KeyboardAvoidingView>
  );
}

// ---------------------------------------------------------------------------------------------
// Words

/** An underlined word: a small action, or a person's name. hitSlop takes it to 44. */
export function Link({ children, onPress, kind = 'text', label, on }: {
  children: string; onPress: () => void; kind?: TypeKind; label?: string; on?: boolean;
}) {
  const { u } = useGrid();
  const slop = Math.max(0, (44 - 2 * u) / 2);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? children} onPress={onPress}
      hitSlop={{ top: slop, bottom: slop, left: 8, right: 8 }}>
      {({ pressed }) => (
        <Txt kind={kind} on={on} style={{ textDecorationLine: 'underline', opacity: pressed ? 0.6 : 1 }}>{children}</Txt>
      )}
    </Pressable>
  );
}

/** The logo, "the dot" (Sido 2026-12-14, docs/look "Logo"): a mauve dot, then "currant" in Inter Tight
 *  600. Dot = 0.52 x size, gap 0.16 x size, dot's bottom on the baseline. The one place mauve
 *  appears without "on". */
export function Wordmark({ size = 22 }: { size?: number }) {
  const c = useColor();
  const dot = 0.52 * size;
  return (
    <View accessibilityRole="header" accessibilityLabel="currant" style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: c.on, marginRight: 0.16 * size,
        marginBottom: 0.136 * size }} />
      <Text allowFontScaling={false} style={{ fontFamily: font.wordmark, fontSize: size, lineHeight: size,
        letterSpacing: -0.045 * size, color: c.ink, includeFontPadding: false }}>currant</Text>
    </View>
  );
}

/** TopBar, 28 x 2. Left: back, as an underlined word for where it goes. Right: one underlined action,
 *  or the step count in soft sage. Home has "currant" in bold instead of back. */
/** `on` = the bar sits on mauve (the top of a jam that's on): every word goes cream, never sage. */
export function TopBar({ back, onBack, action, onAction, count, home, on }: {
  back?: string; onBack?: () => void; action?: string; onAction?: () => void; count?: string; home?: boolean; on?: boolean;
}) {
  const { u } = useGrid();
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <View style={{ height: 2 * u, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 * u }}>
      {home ? <View style={{ height: 2 * u, justifyContent: 'center' }}><Wordmark /></View>
        : back ? <Link on={on} onPress={goBack} label={`back to ${back}`}>{back}</Link> : <View />}
      {action && onAction ? <Link on={on} onPress={onAction}>{action}</Link>
        : count ? <Txt soft={!on} on={on} accessibilityLabel={`step ${count}`}>{count}</Txt> : null}
    </View>
  );
}

/** Big, 28 x 6: the one big thing on a screen. On a jam that's on, "on" sits at the far right. */
export function Big({ children, on }: { children: string; on?: boolean }) {
  const { u } = useGrid();
  // One long word ("wednesday" on a narrow phone) can't wrap: it shrinks to fit 28u instead of
  // running off the page. Words that can wrap keep the full size.
  const [wide, setWide] = useState<number | null>(null);
  const room = (on ? 22 : 28) * u;
  const oneWord = !/\s/.test(children);
  const size = oneWord && wide && wide > room ? Math.floor((type.big.fontSize * room) / wide) : undefined;
  return (
    <View style={{ minHeight: 6 * u, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      {oneWord ? <Probe kind="big" text={children} onWidth={setWide} /> : null}
      <Txt kind="big" on={on} accessibilityRole="header"
        style={size ? { flexShrink: 1, fontSize: size, letterSpacing: (type.big.letterSpacing * size) / type.big.fontSize } : { flexShrink: 1 }}>{children}</Txt>
      {on ? <Txt kind="title" on style={{ marginTop: 2 * u }}>on</Txt> : null}
    </View>
  );
}

/** Name, 28 x 4 (6 when it wraps): the name of the page, a form question, a sheet's question. */
export function Name({ children }: { children: string }) {
  return (
    <Snap min={4}>
      <Txt kind="title" accessibilityRole="header">{children}</Txt>
    </Snap>
  );
}

/** Line, 28 x 2 per line: everything you read. `lead` = the first words, in bold. */
export function Line({ children, lead, soft }: { children?: ReactNode; lead?: string; soft?: boolean }) {
  return (
    <Snap min={2}>
      <Txt soft={soft}>
        {lead ? <Txt kind="bold">{lead}</Txt> : null}
        {lead && children ? ' ' : null}
        {children}
      </Txt>
    </Snap>
  );
}

// ---------------------------------------------------------------------------------------------
// Days and jams

export type WeekDay = { key: string; word: string; date: number; full: boolean };

/** Week: one box per day, 8u wide, the full day name (small) over the date. "today" comes first.
 *  The week swipes sideways and snaps to a box. Days with jams are full with a bold date. The chosen
 *  day has the thick edge. Never short day names (Sido, 2026-12-14). */
export function Week({ days, chosen, onPick }: { days: WeekDay[]; chosen: number; onPick: (i: number) => void }) {
  const { u } = useGrid();
  const web = Platform.OS === 'web';
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={8 * u} decelerationRate="fast"
      style={[{ width: 28 * u + 1, height: 6 * u + 1, flexGrow: 0 }, web ? ({ scrollSnapType: 'x mandatory' } as object) : null]}
      contentContainerStyle={{ paddingRight: 1 }} accessibilityRole="tablist">
      {days.map((d, i) => (
        <Pressable key={d.key} onPress={() => onPick(i)} accessibilityRole="tab"
          accessibilityLabel={`${d.word} ${d.date}${d.full ? ', has jams' : ', no jams'}`}
          accessibilityState={{ selected: i === chosen }}
          style={web ? ({ scrollSnapAlign: 'start' } as object) : undefined}>
          {({ pressed }) => (
            <Box w={8} h={6} pad={false} fill={pressed ? (d.full ? 'flat' : 'full') : d.full ? 'full' : 'empty'} you={i === chosen}>
              <View style={{ paddingLeft: u, paddingTop: u }}>
                <Txt kind="small">{d.word}</Txt>
                <Txt kind={d.full ? 'bold' : 'text'}>{String(d.date)}</Txt>
              </View>
            </Box>
          )}
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** CountLine, 28 x 2: "3 jams.", then "1 is on" in mauve if any, then one underlined switch at the right. */
export function CountLine({ count, on, action, onAction }: { count: string; on?: string; action?: string; onAction?: () => void }) {
  const { u } = useGrid();
  return (
    <View style={{ height: 2 * u, flexDirection: 'row', alignItems: 'flex-start' }}>
      <Txt>{count}</Txt>
      {on ? <View style={{ marginLeft: u }}><OnMark>{on}</OnMark></View> : null}
      <View style={{ flex: 1 }} />
      {action && onAction ? <Link onPress={onAction}>{action}</Link> : null}
    </View>
  );
}

/** Measures words at their natural width (no wrapping), out of sight. */
function Probe({ text, kind = 'text', onWidth }: { text: string; kind?: TypeKind; onWidth: (w: number) => void }) {
  return (
    <View style={{ position: 'absolute', left: -10000, top: 0, width: 2000, opacity: 0 }} pointerEvents="none"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Txt kind={kind} style={{ alignSelf: 'flex-start' }} onLayout={(e) => onWidth(e.nativeEvent.layout.width)}>{text}</Txt>
    </View>
  );
}

/** A small box inside a row, 2u tall: "3 in" (full) or what a jam needs (empty, sized to its words). */
function Chip({ children, full, min = 3, max = 15 }: { children: string; full?: boolean; min?: number; max?: number }) {
  const { u } = useGrid();
  const [fit, setFit] = useState<number | null>(null);
  const w = fit === null ? min : Math.min(max, Math.max(min, Math.ceil((fit + 16) / u)));
  return (
    <Box w={w} h={2} fill={full ? 'full' : 'empty'} pad={false}>
      <Probe text={children} onWidth={(x) => setFit(x)} />
      <View style={{ paddingHorizontal: 8 }}><Snap min={2}><Txt>{children}</Txt></Snap></View>
    </Box>
  );
}

export type JamRowProps = {
  time: string; name: string; area: string; count?: string; need?: string;
  on?: boolean; yours?: boolean; over?: boolean; onPress?: () => void; label?: string;
};

/** JamRow, 28 x 8: time in the left 8u; name, area, then "3 in" and what it needs. On: the time box is
 *  mauve with "on". Yours: the thick edge. Fizzled or closed: name struck through, hatched in place of the two. */
export function JamRow({ time, name, area, count, need, on, yours, over, onPress, label }: JamRowProps) {
  const { u } = useGrid();
  const c = useColor();
  const body = (pressed: boolean) => (
    <Box w={28} h={8} pad={false} row you={yours} fill={pressed ? 'full' : 'empty'}>
      <View style={{ width: 8 * u - 1, marginLeft: 1, marginVertical: 1, alignSelf: 'stretch', padding: u, paddingTop: u - 1,
        backgroundColor: on ? c.on : 'transparent' }}>
        {on ? <Grain /> : null}
        <Txt kind="title" on={on}>{time}</Txt>
        {on ? <Txt kind="bold" on>on</Txt> : null}
      </View>
      <View style={{ flex: 1, paddingLeft: u, paddingRight: u, paddingVertical: u }}>
        <Txt kind="bold" style={over ? { textDecorationLine: 'line-through' } : undefined}>{name}</Txt>
        <Txt kind="small" soft>{area}</Txt>
        {over ? (
          <View style={{ width: 12 * u + 1, height: 2 * u + 1, borderWidth: 1, borderColor: c.ink }}><Hatch /></View>
        ) : count || need ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {count ? <Chip full>{count}</Chip> : null}
            {need ? <Chip min={9}>{need}</Chip> : null}
          </View>
        ) : null}
      </View>
    </Box>
  );
  if (!onPress) return body(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? [time, on ? 'on' : null, name, area, count, need].filter(Boolean).join(', ')}
      accessibilityState={{ selected: !!yours }} onPress={onPress}>
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}

/** Steps, three equal boxes across 28u, 5u tall: the number (small) over the label. The labels say
 *  where the jam is (Sido, 2026-12-14): now = thick edge, bold, "-ing" ("1 forming", "2 finding
 *  place"); done = full, past tense, the check next to the number ("1 ✓" over "formed", "2 ✓" over "place found",
 *  so the label fits one line at 122px); not yet = soft
 *  ("3 on"). Once a jam is on there are no steps: the mauve top says it. */
export function Steps({ at }: { at: 'forming' | 'place' }) {
  const { u } = useGrid();
  const now = at === 'forming' ? 0 : 1;
  const steps = [
    { n: '1', doing: 'forming', done: 'formed' },
    { n: '2', doing: 'finding place', done: 'place found' },
    { n: '3', doing: 'on', done: 'on' },
  ];
  const third = Math.floor((28 * u) / 3);
  const widths = [third, third, 28 * u - 2 * third];
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={`step ${now + 1} of 3, ${steps[now].doing}`}>
      {steps.map((s, i) => {
        const done = i < now;
        const isNow = i === now;
        return (
          <Box key={s.n} w={0} h={5} pad={false} fill={done ? 'full' : 'empty'} you={isNow}
            style={{ width: widths[i] + 1, minHeight: 5 * u + 1 }}>
            <View style={{ paddingLeft: u - 3, paddingTop: 10 }}>
              <Txt kind="small" soft={!isNow && !done} style={{ lineHeight: 16 }}>{done ? `${s.n} ✓` : s.n}</Txt>
              <Txt kind={isNow ? 'bold' : 'text'} soft={!isNow && !done} style={{ lineHeight: 22 }}>{done ? s.done : s.doing}</Txt>
            </View>
          </Box>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Two-column rows: 8u on the left, 20u on the right

function TwoCol({ left, right, leftFill = 'empty', rightFill = 'empty', you, h = 4, onPress, label, rightAction }: {
  left: ReactNode; right: ReactNode; leftFill?: 'empty' | 'full'; rightFill?: 'empty' | 'full'; you?: boolean;
  h?: number; onPress?: () => void; label?: string; rightAction?: ReactNode;
}) {
  const row = (pressed: boolean) => (
    <View style={{ flexDirection: 'row' }}>
      <Box w={8} h={h} fill={leftFill}>{left}</Box>
      <Box w={20} h={h} you={you} row fill={pressed ? (rightFill === 'full' ? 'flat' : 'full') : rightFill}>
        <View style={{ flex: 1 }}>{right}</View>
        {rightAction}
      </Box>
    </View>
  );
  if (!onPress) return row(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>{({ pressed }) => row(pressed)}</Pressable>;
}

/** Spot, 8 + 20 x 4: instrument left, who right. A person: full, bold. Open: empty, says "open",
 *  "invite" at the right once you're in. You: full with the thick edge. */
export function Spot({ instrument, who, you, open, onInvite, onPress }: {
  instrument: string; who?: string; you?: boolean; open?: boolean; onInvite?: () => void; onPress?: () => void;
}) {
  const text = you ? 'you' : open ? 'open' : (who ?? '');
  return (
    <TwoCol left={<Txt>{instrument}</Txt>} right={<Txt kind={open ? 'text' : 'bold'}>{text}</Txt>}
      rightFill={open ? 'empty' : 'full'} you={you} onPress={onPress}
      label={open ? `${instrument}, open${onInvite ? ', invite someone' : ''}` : `${instrument}, ${text}`}
      rightAction={open && onInvite ? <Link onPress={onInvite} label={`${instrument}, open, invite someone`}>invite</Link> : null} />
  );
}

/** Fact, 8 + 20 x 4: the same shape as a spot, nothing filled. */
export function Fact({ label, children }: { label: string; children: string }) {
  return <TwoCol left={<Txt>{label}</Txt>} right={<Txt>{children}</Txt>} />;
}

/** DateRow, 8 + 20 x 6: day and date left. Right: "4 in" (full), "shows up dec 15" (empty), or
 *  "skipped" next to a hatched box. */
export function DateRow({ day, date, status, text, onSkip }: {
  day: string; date: string; status: 'in' | 'later' | 'skipped'; text: string; onSkip?: () => void;
}) {
  const { u } = useGrid();
  const c = useColor();
  const left = <><Txt>{day}</Txt><Txt kind="bold">{date}</Txt></>;
  if (status === 'skipped') {
    return (
      <View style={{ flexDirection: 'row' }}>
        <Box w={8} h={6}>{left}</Box>
        <Box w={8} h={6}><Txt>{text}</Txt></Box>
        <View style={{ width: 12 * u + 1, height: 6 * u + 1, borderWidth: 1, borderColor: c.ink }}><Hatch /></View>
      </View>
    );
  }
  return (
    <TwoCol h={6} left={left} right={<Txt kind={status === 'in' ? 'bold' : 'text'}>{text}</Txt>}
      rightFill={status === 'in' ? 'full' : 'empty'}
      rightAction={onSkip ? <Link onPress={onSkip} label={`skip ${day} ${date}`}>skip</Link> : null} />
  );
}

/** Message, 8 + 20 x 4 or more: name in bold left, words right. Grows 2u per line. */
export function Message({ who, children }: { who: string; children: string }) {
  return <TwoCol left={<Txt kind="bold">{who}</Txt>} right={<Txt>{children}</Txt>} />;
}

/** Notice, 28 x 4 or more: bad news. First words bold and they say it. Plain empty box, no colour. */
export function Notice({ lead, children }: { lead: string; children?: string }) {
  return (
    <View accessibilityRole="alert">
      <Box w={28} h={4}>
        <Txt><Txt kind="bold">{lead}</Txt>{children ? ` ${children}` : ''}</Txt>
      </Box>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Rows and picks

/** Row, 28 x 4, or 6 with a second line (soft sage). Optional underlined action, or words, at the right.
 *  `you` = the thick edge and bold (your own thing). */
export function Row({ title, detail, action, onAction, right, onPress, you }: {
  title: string; detail?: string; action?: string; onAction?: () => void; right?: string; onPress?: () => void; you?: boolean;
}) {
  const box = (pressed: boolean) => (
    <Box w={28} h={detail ? 6 : 4} fill={pressed ? 'full' : 'empty'} you={you} row>
      <View style={{ flex: 1 }}>
        <Txt kind={you ? 'bold' : 'text'}>{title}</Txt>
        {detail ? <Txt soft>{detail}</Txt> : null}
      </View>
      {action && onAction ? <Link onPress={onAction} label={`${action}, ${title}`}>{action}</Link> : null}
      {right ? <Txt style={{ flexShrink: 1, textAlign: 'right' }}>{right}</Txt> : null}
    </Box>
  );
  if (!onPress) return box(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail, right].filter(Boolean).join(', ')} onPress={onPress}>
      {({ pressed }) => box(pressed)}
    </Pressable>
  );
}

/** PickRow: a row in a pick-one list. The picked one has the thick edge and bold. */
export function PickRow({ title, detail, picked, onPress }: { title: string; detail?: string; picked?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: !!picked }} accessibilityLabel={detail ? `${title}, ${detail}` : title} onPress={onPress}>
      {({ pressed }) => (
        <Box w={28} h={detail ? 6 : 4} fill={pressed ? 'full' : 'empty'} you={picked}>
          <Txt kind={picked ? 'bold' : 'text'}>{title}</Txt>
          {detail ? <Txt soft>{detail}</Txt> : null}
        </Box>
      )}
    </Pressable>
  );
}

/** Field, 28 x 6: label in small soft sage inside the box, the words under it. Focus is the thick edge.
 *  An error goes under the box, first words bold. */
export function Field({ label, error, errorText, autoFocus, ...input }: {
  label: string; error?: string; errorText?: string;
} & TextInputProps) {
  const { u } = useGrid();
  const c = useColor();
  const [focus, setFocus] = useState(!!autoFocus);
  return (
    <View>
      <Box w={28} h={6} you={focus}>
        <Txt kind="small" soft>{label}</Txt>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.soft}
          autoFocus={autoFocus}
          onFocus={(e) => { setFocus(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); input.onBlur?.(e); }}
          {...input}
          style={[type.text, { height: 2 * u, lineHeight: 2 * u, padding: 0, margin: 0, color: c.ink, includeFontPadding: false,
            ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) }]}
        />
      </Box>
      {error ? <><Gap /><Line lead={error}>{errorText}</Line></> : null}
    </View>
  );
}

/** ThreeWay, 16 + 4 + 4 + 4 x 4: push settings. Name, then ping, quiet, off. The thick edge is the pick. */
export function ThreeWay({ name, value, onChange }: { name: string; value: 'ping' | 'quiet' | 'off'; onChange: (v: 'ping' | 'quiet' | 'off') => void }) {
  const { u } = useGrid();
  return (
    <View style={{ flexDirection: 'row' }} accessibilityRole="radiogroup" accessibilityLabel={name}>
      <Box w={16} h={4}><Txt>{name}</Txt></Box>
      {(['ping', 'quiet', 'off'] as const).map((v) => (
        <Pressable key={v} accessibilityRole="radio" accessibilityLabel={`${name}, ${v}`} accessibilityState={{ selected: v === value }} onPress={() => onChange(v)}>
          {({ pressed }) => (
            <Box w={4} h={4} you={v === value} fill={pressed ? 'full' : 'empty'} style={{ paddingLeft: 8, paddingRight: 0 }} pad={false}>
              <View style={{ paddingTop: u }}><Txt kind={v === value ? 'bold' : 'small'}>{v}</Txt></View>
            </Box>
          )}
        </Pressable>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Buttons

type Btn = { label: string; onPress: () => void; busy?: string; disabled?: boolean };

/** Main, 28 x 4 (or 16 in a pair): solid sage, cream bold, left aligned. `light` = the "we're on" page.
 *  Busy: keeps its size and says what's happening. Pressed: soft sage. */
export function Main({ label, onPress, busy, disabled, w = 28, light }: Btn & { w?: number; light?: boolean }) {
  const { u } = useGrid();
  const c = useColor();
  const off = !!busy || !!disabled;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off, busy: !!busy }}
      onPress={onPress} disabled={off}>
      {({ pressed }) => (
        <View style={{ width: w * u + 1, minHeight: 4 * u + 1, marginRight: -1, marginBottom: -1, padding: u, paddingVertical: u,
          backgroundColor: light ? (pressed ? c.full : c.paper) : pressed || off ? c.soft : c.mainFill }}>
          <Txt kind="bold" style={{ color: light ? c.ink : c.mainText }}>{busy ?? label}</Txt>
        </View>
      )}
    </Pressable>
  );
}

/** The second button: cream, sage edge, sage bold. Pressed: pale sage. */
export function Second({ label, onPress, w = 12 }: Btn & { w?: number }) {
  const { u } = useGrid();
  const c = useColor();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {({ pressed }) => (
        <View style={{ width: w * u + 1, minHeight: 4 * u + 1, marginRight: -1, marginBottom: -1, padding: u,
          backgroundColor: pressed ? c.full : c.paper, borderWidth: edge.box, borderColor: c.ink }}>
          <Txt kind="bold">{label}</Txt>
        </View>
      )}
    </Pressable>
  );
}

/** Pair, 12 + 16 x 4: second (cream) left, main right. If a label doesn't fit on one line, they
 *  stack full width with main at the bottom. */
export function Pair({ second, main, stack }: { second: Btn; main: Btn; stack?: boolean }) {
  const { u } = useGrid();
  const [wide, setWide] = useState({ second: 0, main: 0 });
  const wraps = wide.second > 10 * u || wide.main > 14 * u;
  const probes = (
    <>
      <Probe kind="bold" text={second.label} onWidth={(w) => setWide((x) => ({ ...x, second: w }))} />
      <Probe kind="bold" text={main.busy ?? main.label} onWidth={(w) => setWide((x) => ({ ...x, main: w }))} />
    </>
  );
  if (stack || wraps) {
    return <View>{probes}<Second {...second} w={28} /><Main {...main} w={28} /></View>;
  }
  return (
    <View style={{ flexDirection: 'row' }}>
      {probes}
      <Second {...second} w={12} />
      <Main {...main} w={16} />
    </View>
  );
}

/** NotYet, 12 + 16 x 4: a button you can't use yet. The reason as a Line just above. */
export function NotYet({ label, reason }: { label: string; reason: string }) {
  const { u } = useGrid();
  const c = useColor();
  return (
    <View accessibilityLabel={`${label}, not yet. ${reason}`}>
      <Line>{reason}</Line>
      <View style={{ flexDirection: 'row' }}>
        <Box w={12} h={4}><Txt soft kind="bold">{label}</Txt></Box>
        <View style={{ width: 16 * u + 1, height: 4 * u + 1, borderWidth: 1, borderColor: c.ink }}><Hatch /></View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// The map label and the sheet

/** MapLabel, 8 or 10 x 5: time in bold, need in small. Mauve when on. (Drawn inside the map page
 *  itself; this is the same thing for the parts page.) */
export function MapLabel({ time, need, on, yours }: { time: string; need: string; on?: boolean; yours?: boolean }) {
  const { u } = useGrid();
  const [fit, setFit] = useState(0);
  return (
    <Box w={Math.max(8, Math.ceil((fit + 2 * u) / u))} h={5} fill={on ? 'on' : 'empty'} you={yours}>
      <Probe kind="small" text={need} onWidth={setFit} />
      <Txt kind="bold" on={on}>{time}</Txt>
      <Txt kind="small" on={on}>{need}</Txt>
    </Box>
  );
}

/** The inside of a sheet: 1px sage line on top, 2u padding, cream + grain, no grid. A question,
 *  one sentence, then the buttons. */
export function SheetBody({ question, line, children }: { question: string; line?: string; children: ReactNode }) {
  const { u, left, content } = useGrid();
  const c = useColor();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.paper, borderTopWidth: 1, borderTopColor: c.ink,
      paddingTop: 2 * u, paddingLeft: left, paddingBottom: Math.max(3 * u, insets.bottom) }}>
      <Grain box />
      <View style={{ width: content }}>
        <Name>{question}</Name>
        {line ? <Line>{line}</Line> : null}
        <Gap />
        {children}
      </View>
    </View>
  );
}

/** Sheet: slides up over the page; the page behind fades under cream at 86%. No handle, no round corners. */
export function Sheet({ open, onClose, ...body }: { open: boolean; onClose: () => void; question: string; line?: string; children: ReactNode }) {
  const c = useColor();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]} onPress={onClose}
        accessibilityLabel="close" />
      <View style={{ flex: 1 }} pointerEvents="box-none" />
      <SheetBody {...body} />
    </Modal>
  );
}
