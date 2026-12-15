// The parts from the rulebook's Parts table (https://claude.ai/artifact/3cX577P5LTqQJkNbpXXHFA).
// Screens only arrange these; they never set their own sizes or colours.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { edge, ink, nudge, rightEdge, sq, type, type TypeKind } from './tokens';

/** The page width between the left text edge and the right edge. */
export function useWidth() {
  const { width } = useWindowDimensions();
  const w = Platform.OS === 'web' && width >= 600 ? 390 : width; // the web preview is a 390 column
  return rightEdge(w) - edge.left;
}

/** Graph paper: 16px squares, 1px sage at 20%. */
export function Paper() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="g" width="16" height="16" patternUnits="userSpaceOnUse">
            <Path d="M16 0H0V16" fill="none" stroke={ink.grid} strokeWidth="1" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#g)" />
      </Svg>
    </View>
  );
}

/** Text. One font, one weight. `soft` = soft sage for small secondary text. */
export function T({ style, kind = 'small', soft, color, children, ...rest }: {
  style?: TextStyle | TextStyle[]; kind?: TypeKind; soft?: boolean; color?: string; children: ReactNode;
} & React.ComponentProps<typeof Text>) {
  return (
    <Text {...rest} style={[type[kind], { color: color ?? (soft ? ink.soft : ink.sage) }, style as TextStyle]}>
      {children}
    </Text>
  );
}

/** A screen: paper, the top bar (2 squares), scrolling page, and a bottom bar for the main action. */
export function Screen({ top, bottom, children }: { top?: ReactNode; bottom?: ReactNode; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: ink.cream, paddingTop: inset.top }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none"><View style={{ flex: 1, marginTop: inset.top }}><Paper /></View></View>
      {top}
      <ScrollView contentContainerStyle={{ paddingBottom: sq(2) }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {bottom ? (
        <View style={{ borderTopWidth: 1, borderTopColor: ink.grid, backgroundColor: ink.cream,
          paddingTop: sq(1), paddingBottom: Math.max(inset.bottom, 0) + sq(2), paddingLeft: edge.left }}>
          <Paper />
          {bottom}
        </View>
      ) : null}
    </View>
  );
}

/** Top bar, 2 squares: back word on the left, page kind in the middle, one action word on the right.
 *  Home passes `home` for "currant" left and "menu" right. */
export function TopBar({ back, kind, action, onAction, home }: {
  back?: string; kind?: string; action?: string; onAction?: () => void; home?: boolean;
}) {
  const width = useWidth();
  return (
    <View style={{ height: sq(2), width: width + edge.left, paddingLeft: edge.left, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        {home ? <T accessibilityRole="header">currant</T> : back ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`back to ${back}`} hitSlop={14}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Svg width={8} height={12} viewBox="0 0 8 12"><Path d="M6.5 1 1.5 6l5 5" fill="none" stroke={ink.sage} strokeWidth={1.5} /></Svg>
            <T>{back}</T>
          </Pressable>
        ) : null}
      </View>
      {kind ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: edge.left, right: 0, alignItems: 'center' }}>
          <T soft numberOfLines={1}>{kind}</T>
        </View>
      ) : null}
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        {home || action ? (
          <Pressable accessibilityRole="button" hitSlop={14} onPress={home ? () => router.push('/menu') : onAction}>
            <T>{home ? 'menu' : action}</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** The one big word on a screen (56), with its 14 key line under it. 2 squares of space above and after. */
export function BigWord({ children, line, header = true }: { children: string; line?: string; header?: boolean }) {
  return (
    <View style={{ paddingLeft: edge.left, marginTop: sq(2), marginBottom: sq(2) }}>
      <T kind="big" accessibilityRole={header ? 'header' : undefined} style={{ marginLeft: nudge.big }}>{children}</T>
      {line ? <T soft>{line}</T> : null}
    </View>
  );
}

/** A name of a thing (28), with an optional key line under it. */
export function Name({ children, line }: { children: string; line?: string }) {
  return (
    <View style={{ paddingLeft: edge.left, marginTop: sq(2), marginBottom: sq(2) }}>
      <T kind="name" accessibilityRole="header" style={{ marginLeft: nudge.name }}>{children}</T>
      {line ? <T soft>{line}</T> : null}
    </View>
  );
}

/** Running text that wraps: 16 on a 24 line. */
export function Words({ children, soft, style }: { children: ReactNode; soft?: boolean; style?: ViewStyle }) {
  const width = useWidth();
  return <View style={[{ paddingLeft: edge.left, width: width + edge.left }, style]}><T kind="text" soft={soft}>{children}</T></View>;
}

/** Progress line for form steps: one segment per step, 1 square tall, at the text edge. */
export function Steps({ at, of }: { at: number; of: number }) {
  const width = useWidth();
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginLeft: edge.left, width, height: sq(1), alignItems: 'center' }}
      accessibilityLabel={`step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={{ flex: 1, height: i < at ? 3 : 1, backgroundColor: ink.sage }} />
      ))}
    </View>
  );
}

/** Text field, 3 squares: label in 14 soft sage, the typed text in 16 on a sage underline (3px when focused). */
export function Field({ label, hint, prefix, autoFocus, ...input }: {
  label: string; hint?: string; prefix?: string;
} & TextInputProps) {
  const width = useWidth();
  const [focus, setFocus] = useState(!!autoFocus);
  return (
    <View style={{ marginLeft: edge.left, width, marginBottom: sq(1) }}>
      <T soft>{label}</T>
      <View style={{ height: sq(2), flexDirection: 'row', alignItems: 'flex-end', gap: 8,
        borderBottomWidth: focus ? 3 : 1, borderBottomColor: ink.sage, marginBottom: focus ? 0 : 2 }}>
        {prefix ? <T kind="text" soft style={{ paddingBottom: 3 }}>{prefix}</T> : null}
        <TextInput
          placeholderTextColor={ink.soft + '99'}
          autoFocus={autoFocus}
          onFocus={(e) => { setFocus(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); input.onBlur?.(e); }}
          {...input}
          style={[type.text, { flex: 1, minWidth: 0, color: ink.sage, paddingVertical: 3, includeFontPadding: false,
            ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : {}) }]}
        />
      </View>
      {hint ? <T soft style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

/** Bad news only: a sage box with cream text, the bad news first, then the way out.
 *  Hangs 1 square left of the text edge. Never sits next to the main button. */
export function Warn({ lead, children }: { lead: string; children?: string }) {
  const width = useWidth();
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: ink.sage, marginLeft: edge.hang, width: width + sq(1),
      paddingLeft: sq(1), paddingRight: sq(1), paddingVertical: 12, marginBottom: sq(2) }}>
      <T kind="text" color={ink.cream}>{lead}{children ? ` ${children}` : ''}</T>
    </View>
  );
}

/** Crop marks at the four corners, 4px outside the button, 8px long, 1.5px thick. */
function CropMarks({ color }: { color: string }) {
  const arm = (s: ViewStyle) => <View style={[{ position: 'absolute', backgroundColor: color }, s]} />;
  const L = 8; const W = 1.5; const O = -4;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {arm({ left: O, top: O, width: L, height: W })}{arm({ left: O, top: O, width: W, height: L })}
      {arm({ right: O, top: O, width: L, height: W })}{arm({ right: O, top: O, width: W, height: L })}
      {arm({ left: O, bottom: O, width: L, height: W })}{arm({ left: O, bottom: O, width: W, height: L })}
      {arm({ right: O, bottom: O, width: L, height: W })}{arm({ right: O, bottom: O, width: W, height: L })}
    </View>
  );
}

/** A button: 3 squares tall, 14 text, 1 square padding, crop marks. `main` = sage fill with cream text. */
export function Button({ label, onPress, main, busy, disabled, wide }: {
  label: string; onPress: () => void; main?: boolean; busy?: boolean; disabled?: boolean; wide?: boolean;
}) {
  const width = useWidth();
  const off = !!(disabled || busy);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off, busy: !!busy }}
      onPress={onPress} disabled={off}
      style={({ pressed }) => ({ height: sq(3), width: wide ? width : undefined, flex: wide ? undefined : 1,
        paddingHorizontal: sq(1), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: main ? (off ? ink.soft : ink.sage) : pressed ? ink.tint : 'transparent' })}>
      {({ pressed }) => (
        <>
          <CropMarks color={off && !main ? ink.soft : ink.sage} />
          <T color={main ? ink.cream : off ? ink.soft : ink.sage} style={pressed && main ? { opacity: 0.8 } : undefined}>{label}</T>
          {busy ? <ActivityIndicator size="small" color={main ? ink.cream : ink.sage} /> : null}
        </>
      )}
    </Pressable>
  );
}

/** Two equal buttons, 2 squares apart: the quieter one left, the main one right. */
export function Pair({ left, right }: { left: ReactNode; right: ReactNode }) {
  const width = useWidth();
  return <View style={{ width, flexDirection: 'row', gap: sq(2) }}>{left}{right}</View>;
}

/** A small action next to the thing it acts on: 2 squares tall, 1.5px sage outline, never filled. */
export function Tag({ label, onPress, done }: { label: string; onPress: () => void; done?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} disabled={done}
      style={({ pressed }) => ({ height: sq(2), paddingHorizontal: 12, justifyContent: 'center', alignSelf: 'flex-start',
        borderWidth: 1.5, borderColor: done ? ink.soft : ink.sage, backgroundColor: pressed ? ink.tint : 'transparent' })}>
      <T soft={done}>{label}</T>
    </Pressable>
  );
}

/** Dot + words + a rule to the right edge, 2 squares tall. Used for a jam's time and for section heads. */
export function Line({ children, count, on }: { children: string; count?: string | number; on?: boolean }) {
  const width = useWidth();
  return (
    <View style={{ height: sq(2), width, marginLeft: edge.left, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: ink.sage }} />
      {on ? (
        <View style={{ backgroundColor: ink.mauve, paddingHorizontal: 4, marginLeft: -4 }}>
          <T color={ink.cream}>{children}</T>
        </View>
      ) : <T>{children}</T>}
      <View style={{ flex: 1, height: 1, backgroundColor: ink.sage }} />
      {count !== undefined ? <T>{String(count)}</T> : null}
    </View>
  );
}

/** The needs band: tint, 2 squares, from 1 square left of the text edge to the right edge. */
export function Band({ label, children }: { label: string; children: string }) {
  const width = useWidth();
  return (
    <View style={{ height: sq(2), width: width + sq(1), marginLeft: edge.hang, paddingLeft: sq(1), backgroundColor: ink.tint,
      flexDirection: 'row', alignItems: 'center' }}>
      <T soft style={{ width: sq(4) }}>{label}</T>
      <T style={{ flex: 1 }} numberOfLines={2}>{children}</T>
    </View>
  );
}

/** A jam cell, 9 squares: time line 2, name 2, area 1, band 2, space 2. The whole cell is the tap target. */
export function JamCell({ time, on, name, area, band, onPress }: {
  time: string; on?: boolean; name: string; area: string; band: { label: string; text: string }; onPress: () => void;
}) {
  const width = useWidth();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${time}${on ? ', on' : ''}, ${area}, ${band.label} ${band.text}`}
      onPress={onPress} style={({ pressed }) => ({ minHeight: sq(9), paddingBottom: sq(2), opacity: pressed ? 0.7 : 1 })}>
      <Line on={on}>{on ? `${time} · on` : time}</Line>
      <View style={{ marginLeft: edge.left, width }}>
        <T kind="name" style={{ marginLeft: nudge.name }}>{name}</T>
        <T soft>{area}</T>
      </View>
      <Band label={band.label}>{band.text}</Band>
    </Pressable>
  );
}

/** A row, 3 squares (grows by whole squares): 14 words at the text edge, detail under in soft sage.
 *  No arrows: the whole row is the tap target. */
export function Row({ title, detail, right, onPress }: {
  title: string; detail?: string; right?: ReactNode; onPress?: () => void;
}) {
  const width = useWidth();
  const body = (pressed: boolean) => (
    <View style={{ minHeight: sq(3), width: width + sq(1), marginLeft: edge.hang, paddingLeft: sq(1),
      flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: pressed ? ink.tint : 'transparent' }}>
      <View style={{ flex: 1, paddingVertical: 8 }}>
        <T>{title}</T>
        {detail ? <T soft>{detail}</T> : null}
      </View>
      {right}
    </View>
  );
  return onPress
    ? <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}, ${detail}` : title} onPress={onPress}>{({ pressed }) => body(pressed)}</Pressable>
    : body(false);
}

/** Space in whole squares. */
export const Gap = ({ n = 1 }: { n?: number }) => <View style={{ height: sq(n) }} />;
