// The street map, drawn by MapLibre (open source) inside a small web page, with free OpenFreeMap
// tiles (decided Dec 3; switch to self-hosted Protomaps before public launch). The same page runs
// in an iframe on the web and in a WebView on phones, so it works in Expo Go without native code.
// Style = the approved map sample (currant-look/map-sample.html): one ink on paper, water in tint.

export type Pin = {
  id: string;
  name: string; // the jam's name, as the starter typed it (for screen readers)
  time: string; // "8:00" or "8:30, on"
  need: string; // "needs bass, keys", "come listen" or "3 in"
  lat: number;
  lng: number;
  on: boolean; // mauve
  yours: boolean; // the thick edge
};

// The look's colours (docs/look/CURRANT-LOOK.md, home prototype Dec 14). Light only: the map keeps
// this style in dark mode too, until a dark map is drawn and approved.
const C = { paper: '#f2eddb', ink: '#2f5a44', water: '#d9dfc9', park: '#e8e4cf', minor: 'rgba(47,90,68,0.22)',
  major: 'rgba(47,90,68,0.45)', mway: 'rgba(47,90,68,0.7)', label: '#4b6353', soft: 'rgba(47,90,68,.55)',
  mauve: '#7e4a6e', onText: '#f2eddb' };

/** Home opens on this fixed view (ballard to pioneer square) and only the person's pan or zoom moves it.
 *  Zoom stays at 11 or more: below that the street tiles drop the neighborhood names. */
export const SEATTLE = { lat: 47.6305, lng: -122.338, zoom: 11 };

export function mapHtml(pins: Pin[]): string {
  const c = C;
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Radio+Canada+Big:wght@400;600&display=swap">
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
html,body,#m{margin:0;height:100%;background:${c.paper}}
.pin{cursor:pointer;-webkit-tap-highlight-color:transparent}
.pin .lb{background:${c.paper};color:${c.ink};box-shadow:inset 0 0 0 1px ${c.ink};padding:3px 9px 4px;display:flex;
 flex-direction:column;white-space:nowrap;transition:opacity .22s ease-out,transform .22s cubic-bezier(.2,.8,.2,1)}
.pin.in .lb{opacity:0;transform:translateY(6px)}
.pin.out .lb{opacity:0;transition:opacity .12s ease-in}
.pin.yours .lb{box-shadow:inset 0 0 0 3px ${c.ink}}
.pin.on .lb{background:${c.mauve};color:${c.onText};box-shadow:inset 0 0 0 1px ${c.mauve}}
.pin.on.yours .lb{box-shadow:inset 0 0 0 3px ${c.onText}}
.pin .tm{font:600 17px/22px "Radio Canada Big",sans-serif}
.pin .nd{font:400 14px/18px "Radio Canada Big",sans-serif}
@media (prefers-reduced-motion:reduce){.pin .lb,.pin.out .lb{transition:none}}
.maplibregl-ctrl-attrib{font:10px/1.4 "Radio Canada Big",sans-serif;background:${c.paper}!important;color:${c.soft}}
.maplibregl-ctrl-attrib a{color:${c.soft}}
.maplibregl-ctrl-attrib-button{background-color:${c.paper}!important;box-shadow:inset 0 0 0 1px ${c.soft}}
</style></head><body><div id="m"></div><script>
var C=${JSON.stringify(c)};
function L(id,sl,type,paint,filter,layout,minz){var o={id:id,type:type,source:'omt','source-layer':sl,paint:paint};if(filter)o.filter=filter;if(layout)o.layout=layout;if(minz)o.minzoom=minz;return o}
function cls(){return ['match',['get','class'],Array.prototype.slice.call(arguments),true,false]}
var style={version:8,glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
 sources:{omt:{type:'vector',url:'https://tiles.openfreemap.org/planet'}},
 layers:[{id:'bg',type:'background',paint:{'background-color':C.paper}},
  L('park','park','fill',{'fill-color':C.park}),
  L('wood','landcover','fill',{'fill-color':C.park},cls('wood','grass')),
  L('water','water','fill',{'fill-color':C.water}),
  L('minor','transportation','line',{'line-color':C.minor,'line-width':0.5},cls('minor','service')),
  L('major','transportation','line',{'line-color':C.major,'line-width':1},cls('primary','secondary','tertiary','trunk')),
  L('motorway','transportation','line',{'line-color':C.mway,'line-width':1.6},cls('motorway')),
  L('hood','place','symbol',{'text-color':C.label,'text-halo-color':C.paper,'text-halo-width':1.5},
   ['match',['get','class'],['suburb','neighbourhood','quarter'],true,false],
   {'text-field':['downcase',['get','name']],'text-font':['Noto Sans Regular'],'text-size':11,'text-max-width':8})]};
function send(m){var s=JSON.stringify(m);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);else if(window.parent!==window)window.parent.postMessage(s,'*')}
function esc(s){return String(s).replace(/[&<>"]/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]})}
var map=new maplibregl.Map({container:'m',style:style,center:[${SEATTLE.lng},${SEATTLE.lat}],zoom:${SEATTLE.zoom},
 attributionControl:{compact:true},dragRotate:false,pitchWithRotate:false});
map.touchZoomRotate.disableRotation();
var marks=[],gen=0;
window.setPins=function(pins){
 // The camera never moves on its own (Sido, 2026-12-14): a new day only swaps the labels.
 // Old labels fade out (120ms), then the new ones rise 6px and fade in, 40ms apart.
 // A quick second tap cancels the first: only the latest day's labels are ever added.
 var me=++gen,old=marks;marks=[];
 old.forEach(function(m){m.getElement().classList.add('out')});
 setTimeout(function(){old.forEach(function(m){m.remove()})},old.length?120:0);
 setTimeout(function(){if(me!==gen)return;
 pins.forEach(function(p,i){var el=document.createElement('div');el.className='pin in'+(p.on?' on':'')+(p.yours?' yours':'');
  el.setAttribute('role','button');el.setAttribute('aria-label',p.time+', '+p.name+', '+p.need);
  el.innerHTML='<div class="lb"><span class="tm">'+esc(p.time)+'</span><span class="nd">'+esc(p.need)+'</span></div>';
  el.addEventListener('click',function(e){e.stopPropagation();send({tap:p.id})});
  marks.push(new maplibregl.Marker({element:el,anchor:'top-left'}).setLngLat([p.lng,p.lat]).addTo(map));
  setTimeout(function(){requestAnimationFrame(function(){el.classList.remove('in')})},40*i+16)});
 },old.length?120:0);
};
setPins(${JSON.stringify(pins)});
map.on('load',function(){var a=document.querySelector('.maplibregl-ctrl-attrib');if(a)a.classList.remove('maplibregl-compact-show');send({ready:true})});
</script></body></html>`;
}
