// The building blocks from the rulebook's component table. Screens use only these.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { edge, type, useInk } from './tokens';

/** Graph paper: 16px squares behind every screen. */
export function Paper() {
  const c = useInk();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%">
      <Defs>
        <Pattern id="g" width="16" height="16" patternUnits="userSpaceOnUse">
          <Path d="M16 0H0V16" fill="none" stroke={c.grid} strokeWidth="1" />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#g)" />
    </Svg>
    </View>
  );
}

export function T({ style, kind = 'body', soft, children, ...rest }: {
  style?: TextStyle | TextStyle[]; kind?: keyof typeof type; soft?: boolean; children: ReactNode;
} & React.ComponentProps<typeof Text>) {
  const c = useInk();
  return (
    <Text {...rest} style={[type[kind], { color: soft ? c.soft : c.ink }, style as TextStyle]}>
      {children}
    </Text>
  );
}

/** Screen = paper + top bar + scrolling slots + an optional bottom bar for the main action. */
export function Screen({ top, bottom, children }: { top?: ReactNode; bottom?: ReactNode; children: ReactNode }) {
  const c = useInk();
  const inset = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: inset.top }}>
      <Paper />
      {top}
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {bottom ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.ink, paddingHorizontal: edge.box, paddingTop: 16,
          paddingBottom: Math.max(inset.bottom, 16), backgroundColor: c.paper }}>
          {bottom}
        </View>
      ) : null}
    </View>
  );
}

function Chevron({ color, flip }: { color: string; flip?: boolean }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16"><Path d={flip ? 'M6 3l5 5-5 5' : 'M10 3 5 8l5 5'} fill="none" stroke={color} strokeWidth={1.8} /></Svg>
  );
}
function Arrow({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke={color} strokeWidth={1.6} /></Svg>
  );
}

/** Top bar, 48 tall: back (chevron + word) left, page kind centered in soft ink, one word action right. */
export function TopBar({ back, kind, action, onAction }: {
  back?: string; kind?: string; action?: string; onAction?: () => void;
}) {
  const c = useInk();
  return (
    <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: edge.text }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`back to ${back}`} hitSlop={12}
            onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
            <Chevron color={c.ink} /><T>{back}</T>
          </Pressable>
        ) : null}
      </View>
      <T soft numberOfLines={1}>{kind ?? ''}</T>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        {action ? (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onAction} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T>{action}</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Progress bar for form steps: 4px segments at the text edge. */
export function Steps({ at, of }: { at: number; of: number }) {
  const c = useInk();
  return (
    <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: edge.text, marginBottom: 16 }}
      accessibilityLabel={`step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, backgroundColor: i < at ? c.ink : c.grid }} />
      ))}
    </View>
  );
}

/** A form question: grotesk 40 bold. Optional sentence under it. */
export function Question({ children, sub }: { children: string; sub?: string }) {
  return (
    <View style={{ paddingHorizontal: edge.text, marginBottom: 16 }}>
      <T kind="name" accessibilityRole="header">{children}</T>
      {sub ? <T soft style={{ marginTop: 8 }}>{sub}</T> : null}
    </View>
  );
}

/** Text field: white, 1px ink outline, 2px when active. Label above in label size. */
export function Field({ label, hint, big, prefix, ...input }: { label: string; hint?: string; big?: boolean; prefix?: string } & TextInputProps) {
  const c = useInk();
  return (
    <View style={{ marginHorizontal: edge.pad - 1, marginBottom: 16 }}>
      <T kind="label" soft style={{ marginBottom: 4 }}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.field, borderColor: c.ink,
        borderWidth: input.autoFocus ? 2 : 1, minHeight: 56, paddingHorizontal: edge.pad - 1, gap: 8 }}>
        {prefix ? <T kind={big ? 'count' : 'body'} soft>{prefix}</T> : null}
        <TextInput
          placeholderTextColor={c.soft + '80'}
          {...input}
          style={[big ? type.count : type.body, { flex: 1, minWidth: 0, width: '100%', color: c.ink, minHeight: 54, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : {}) }]}
        />
      </View>
      {hint ? <T kind="label" soft style={{ marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

/** Bad news only: ink box, paper words, first words bold. Never right next to the main button. */
export function Warn({ lead, children }: { lead: string; children?: string }) {
  const c = useInk();
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: c.ink, marginHorizontal: edge.box, marginBottom: 32,
      paddingHorizontal: edge.pad, paddingVertical: 12 }}>
      <Text style={[type.body, { color: c.paper }]}>
        <Text style={type.bodyBold}>{lead}</Text>{children ? ` ${children}` : ''}
      </Text>
    </View>
  );
}

/** The page's main action, 56 tall, filled ink. Arrow only when it opens another screen. */
export function Main({ label, onPress, opens, busy, disabled }: {
  label: string; onPress: () => void; opens?: boolean; busy?: boolean; disabled?: boolean;
}) {
  const c = useInk();
  const off = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} onPress={onPress}
      disabled={off}
      style={({ pressed }) => ({ height: 56, backgroundColor: c.ink, opacity: off ? 0.45 : pressed ? 0.85 : 1,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: edge.pad })}>
      <Text style={[type.bodyBold, { color: c.paper }]}>{label}</Text>
      {busy ? <ActivityIndicator color={c.paper} /> : opens ? <Arrow color={c.paper} /> : null}
    </Pressable>
  );
}

/** A small text action (underlined, like a link), 44 tall hit area. */
export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}
      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: edge.text, alignSelf: 'flex-start' }}>
      <T style={{ textDecorationLine: 'underline' }}>{label}</T>
    </Pressable>
  );
}

/** Section box: 1px closed outline, 40px tab bar with an outlined tab (bold name) and an optional count. */
export function Section({ tab, count, children, top = 0 }: { tab: string; count?: string; children: ReactNode; top?: number }) {
  const c = useInk();
  return (
    <View style={{ marginHorizontal: edge.box, marginTop: top, marginBottom: 32, borderWidth: 1, borderColor: c.ink }}>
      <View style={{ height: 40, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between',
        borderBottomWidth: 1, borderBottomColor: c.ink }}>
        <View style={{ borderRightWidth: 1, borderRightColor: c.ink, paddingHorizontal: edge.pad - 1, justifyContent: 'center' }}>
          <T kind="bodyBold">{tab}</T>
        </View>
        {count ? <View style={{ justifyContent: 'center', paddingHorizontal: edge.pad - 1 }}><T kind="count">{count}</T></View> : null}
      </View>
      <View style={{ paddingTop: 16 }}>{children}</View>
    </View>
  );
}

/** The other half of a bottom pair: same size as Main, outlined, regular weight. */
export function Second({ label, onPress, opens }: { label: string; onPress: () => void; opens?: boolean }) {
  const c = useInk();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ height: 56, borderWidth: 1, borderColor: c.ink, backgroundColor: c.paper,
        opacity: pressed ? 0.7 : 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: edge.pad - 1 })}>
      <T>{label}</T>
      {opens ? <Arrow color={c.ink} /> : null}
    </Pressable>
  );
}

/** Two equal buttons side by side: the quieter choice left, the main one right. */
export function Pair({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}>{left}</View>
      <View style={{ flex: 1 }}>{right}</View>
    </View>
  );
}

/** A small exact action that sits on its row: 40 tall outlined box (44 hit area), arrow if it opens a screen. */
export function Tag({ label, onPress, opens, fill }: { label: string; onPress: () => void; opens?: boolean; fill?: boolean }) {
  const c = useInk();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ height: 40, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
        borderWidth: 1, borderColor: c.ink, backgroundColor: fill ? c.ink : c.paper, opacity: pressed ? 0.7 : 1 })}>
      <T style={fill ? { color: c.paper } : undefined}>{label}</T>
      {opens ? <Arrow color={fill ? c.paper : c.ink} /> : null}
    </Pressable>
  );
}

/** A list row inside a section: words left (small detail line under), optional thing on the right. */
export function Row({ title, detail, right, onPress, first }: {
  title: string; detail?: string; right?: ReactNode; onPress?: () => void; first?: boolean;
}) {
  const c = useInk();
  const body = (
    <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: edge.pad - 1,
      paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: c.ink + '40' }}>
      <View style={{ flex: 1 }}>
        <T>{title}</T>
        {detail ? <T kind="label" soft>{detail}</T> : null}
      </View>
      {right ?? (onPress ? <Chevron color={c.ink} flip /> : null)}
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress}>{body}</Pressable> : body;
}
