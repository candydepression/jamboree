// Phones: the map page in a WebView (works in Expo Go). Pins tapped inside it come back as messages.
import { useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';

import { mapHtml, type Pin } from './html';
import { palette } from '../ui/tokens';

// react-native-webview's own prop types don't resolve against this React Native version (they come
// out as `never`), so the few props used here are typed by hand.
type Handle = { injectJavaScript: (js: string) => void };
const WebView = RNWebView as unknown as ComponentType<{
  ref?: Ref<Handle>; source: { html: string }; originWhitelist: string[]; scrollEnabled: boolean;
  style: object; onMessage: (e: { nativeEvent: { data: string } }) => void;
}>;

type Props = { pins: Pin[]; fitKey: string; onTap: (id: string) => void; height: number };

export default function JamMap({ pins, fitKey, onTap, height }: Props) {
  const view = useRef<Handle>(null);
  const [firstPins] = useState(pins);
  const [html] = useState(() => mapHtml(firstPins));
  const lastFit = useRef(fitKey);
  // Pins that arrive before the map page has started are kept and pushed in once it says it is ready.
  const latest = useRef(pins);
  useEffect(() => {
    latest.current = pins;
    const fit = lastFit.current !== fitKey;
    lastFit.current = fitKey;
    view.current?.injectJavaScript(`window.setPins&&setPins(${JSON.stringify(pins)},${fit});true;`);
  }, [pins, fitKey]);
  return (
    <View style={{ height, backgroundColor: palette.light.paper, overflow: 'hidden' }}>
      <WebView ref={view} originWhitelist={['*']} source={{ html }} scrollEnabled={false}
        style={{ backgroundColor: palette.light.paper }}
        onMessage={(e) => {
          try { const m = JSON.parse(e.nativeEvent.data); if (m.tap) onTap(m.tap);
            if (m.ready) view.current?.injectJavaScript(`window.setPins&&setPins(${JSON.stringify(latest.current)},true);true;`);
          } catch { /* not ours */ }
        }} />
    </View>
  );
}
