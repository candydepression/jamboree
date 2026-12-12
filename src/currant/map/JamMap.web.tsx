// Web: the map page in an iframe. Pins tapped inside it come back as messages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { mapHtml, type Pin } from './html';
import { useInk } from '../ui/tokens';

type Props = { pins: Pin[]; fitKey: string; dark: boolean; onTap: (id: string) => void; height: number };
type MapWindow = Window & { setPins?: (p: Pin[], fit: boolean) => void };

export default function JamMap({ pins, fitKey, dark, onTap, height }: Props) {
  const c = useInk();
  const frame = useRef<HTMLIFrameElement | null>(null);
  // The page is built once per theme; later pin changes are pushed in without reloading the map.
  const [html, setHtml] = useState(() => mapHtml(dark ? 'dark' : 'light', pins));
  const [theme, setTheme] = useState(dark);
  if (theme !== dark) { setTheme(dark); setHtml(mapHtml(dark ? 'dark' : 'light', pins)); }
  const lastFit = useRef(fitKey);
  useEffect(() => {
    const fit = lastFit.current !== fitKey;
    lastFit.current = fitKey;
    (frame.current?.contentWindow as MapWindow | null)?.setPins?.(pins, fit);
  }, [pins, fitKey]);
  // A blob address, not srcDoc: MapLibre's map workers don't start inside an about:srcdoc frame.
  const src = useMemo(() => URL.createObjectURL(new Blob([html], { type: 'text/html' })), [html]);
  useEffect(() => () => URL.revokeObjectURL(src), [src]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      try { const m = JSON.parse(e.data); if (m.tap) onTap(m.tap); } catch { /* not ours */ }
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [onTap]);
  return (
    <View style={{ height, borderWidth: 1, borderColor: c.ink, backgroundColor: c.paper2, overflow: 'hidden' }}>
      <iframe ref={frame} src={src} title="map of jams" style={{ border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}
