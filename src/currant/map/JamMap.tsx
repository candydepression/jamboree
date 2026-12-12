// Phones: the map page in a WebView (works in Expo Go). Pins tapped inside it come back as messages.
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

import { mapHtml, type Pin } from './html';
import { useInk } from '../ui/tokens';

// react-native-webview's own prop types don't resolve against this React Native version (they come
// out as `never`), so the few props used here are typed by hand.
type Handle = { injectJavaScript: (js: string) => void };
const WebView = RNWebView as unknown as ComponentType<{
  ref?: Ref<Handle>; source: { html: string }; originWhitelist: string[]; scrollEnabled: boolean;
  style: object; onMessage: (e: { nativeEvent: { data: string } }) => void;
}>;

type Props = { pins: Pin[]; fitKey: string; dark: boolean; onTap: (id: string) => void; height: number };

export default function JamMap({ pins, fitKey, dark, onTap, height }: Props) {
  const c = useInk();
  const view = useRef<Handle>(null);
  const [firstPins] = useState(pins);
  const [html, setHtml] = useState(() => mapHtml(dark ? 'dark' : 'light', firstPins));
  const [theme, setTheme] = useState(dark);
  if (theme !== dark) { setTheme(dark); setHtml(mapHtml(dark ? 'dark' : 'light', pins)); }
  const lastFit = useRef(fitKey);
  useEffect(() => {
    const fit = lastFit.current !== fitKey;
    lastFit.current = fitKey;
    view.current?.injectJavaScript(`window.setPins&&setPins(${JSON.stringify(pins)},${fit});true;`);
  }, [pins, fitKey]);
  return (
    <View style={{ height, borderWidth: 1, borderColor: c.ink, backgroundColor: c.paper2, overflow: 'hidden' }}>
      <WebView ref={view} originWhitelist={['*']} source={{ html }} scrollEnabled={false}
        style={{ backgroundColor: c.paper }}
        onMessage={(e) => {
          try { const m = JSON.parse(e.nativeEvent.data); if (m.tap) onTap(m.tap); } catch { /* not ours */ }
        }} />
    </View>
  );
}
