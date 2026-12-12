// The street map, drawn by MapLibre (open source) inside a small web page, with free OpenFreeMap
// tiles (decided Dec 3; switch to self-hosted Protomaps before public launch). The same page runs
// in an iframe on the web and in a WebView on phones, so it works in Expo Go without native code.
// Style = the approved map sample (currant-look/map-sample.html): one ink on paper, water in tint.

export type Pin = {
  id: string;
  name: string; // the jam's name, as the starter typed it
  line: string; // "7 pm · needs bass, keys" or "on · 8 pm"
  lat: number;
  lng: number;
  kind: 'friend' | 'fof' | 'on';
  size: number; // dot diameter in px (grows with headcount)
};

const COLORS = {
  light: { paper: '#f1efe9', ink: '#2a3296', line: 'rgba(42,50,150,.85)', soft: 'rgba(42,50,150,.55)',
    hair: 'rgba(42,50,150,.22)', water: '#d6d8ee', park: '#e7e5dc', onText: '#151a5c' },
  dark: { paper: '#121214', ink: '#ebe5d6', line: 'rgba(235,229,214,.7)', soft: 'rgba(235,229,214,.42)',
    hair: 'rgba(235,229,214,.16)', water: '#26283a', park: '#18181b', onText: '#151a5c' },
};

export const SEATTLE = { lat: 47.635, lng: -122.335 };

export function mapHtml(theme: 'light' | 'dark', pins: Pin[]): string {
  const c = COLORS[theme];
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fragment+Mono&family=Schibsted+Grotesk:wght@500&display=swap">
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
html,body,#m{margin:0;height:100%;background:${c.paper}}
.pin{display:flex;align-items:center;gap:6px;cursor:pointer;color:${c.ink};-webkit-tap-highlight-color:transparent}
.pin .dot{flex:none;border-radius:50%}
.pin.friend .dot{background:${c.ink}}
.pin.fof .dot{background:${c.paper} radial-gradient(circle,${c.ink} 1px,transparent 1.3px) 0 0/3.5px 3.5px;box-shadow:inset 0 0 0 1.2px ${c.ink}}
.pin.on .dot{background:#ff4fa8;box-shadow:inset 0 0 0 1.2px ${c.onText}}
.pin .lb{background:${c.paper};padding:3px 6px 4px;display:flex;flex-direction:column;gap:2px;white-space:nowrap}
.pin.on .lb{background:#ff4fa8;color:${c.onText}}
.pin .nm{font:500 14px/1.1 "Schibsted Grotesk",sans-serif}
.pin .tm{font:400 12px/1.1 "Fragment Mono",monospace}
.maplibregl-ctrl-attrib{font:10px/1.4 sans-serif;background:${c.paper}!important;color:${c.soft}}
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
  L('water','water','fill',{'fill-color':C.water,'fill-outline-color':C.soft}),
  L('waterway','waterway','line',{'line-color':C.water,'line-width':1}),
  L('building','building','line',{'line-color':C.hair,'line-width':.4},null,null,15),
  L('minor','transportation','line',{'line-color':C.hair,'line-width':['interpolate',['linear'],['zoom'],12,.3,16,1]},cls('minor','service')),
  L('major','transportation','line',{'line-color':C.soft,'line-width':['interpolate',['linear'],['zoom'],11,.5,16,1.6]},cls('primary','secondary','tertiary','trunk')),
  L('motorway','transportation','line',{'line-color':C.line,'line-width':['interpolate',['linear'],['zoom'],10,.8,16,2.2]},cls('motorway')),
  L('rail','transportation','line',{'line-color':C.soft,'line-width':.6,'line-dasharray':[3,3]},cls('rail','transit')),
  L('hood','place','symbol',{'text-color':C.soft,'text-halo-color':C.paper,'text-halo-width':1.5},
   ['match',['get','class'],['suburb','neighbourhood','quarter'],true,false],
   {'text-field':['downcase',['get','name']],'text-font':['Noto Sans Regular'],'text-size':12,'text-max-width':8}),
  L('water-name','water_name','symbol',{'text-color':C.soft,'text-halo-color':C.water,'text-halo-width':1},null,
   {'text-field':['downcase',['get','name']],'text-font':['Noto Sans Italic'],'text-size':12})]};
function send(m){var s=JSON.stringify(m);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);else if(window.parent!==window)window.parent.postMessage(s,'*')}
function esc(s){return String(s).replace(/[&<>"]/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]})}
var map=new maplibregl.Map({container:'m',style:style,center:[${SEATTLE.lng},${SEATTLE.lat}],zoom:11,
 attributionControl:{compact:true},dragRotate:false,pitchWithRotate:false});
map.touchZoomRotate.disableRotation();
var marks=[];
window.setPins=function(pins,fit){
 marks.forEach(function(m){m.remove()});marks=[];
 pins.forEach(function(p){var el=document.createElement('div');el.className='pin '+p.kind;
  el.setAttribute('role','button');el.setAttribute('aria-label',p.name+', '+p.line);
  el.innerHTML='<span class="dot" style="width:'+p.size+'px;height:'+p.size+'px"></span><span class="lb"><span class="nm">'+esc(p.name)+'</span><span class="tm">'+esc(p.line)+'</span></span>';
  el.addEventListener('click',function(e){e.stopPropagation();send({tap:p.id})});
  marks.push(new maplibregl.Marker({element:el,anchor:'left',offset:[-p.size/2,0]}).setLngLat([p.lng,p.lat]).addTo(map))});
 if(fit&&pins.length>1){var b=new maplibregl.LngLatBounds();pins.forEach(function(p){b.extend([p.lng,p.lat])});
  map.fitBounds(b,{padding:{top:48,bottom:48,left:32,right:140},maxZoom:13,duration:0})}
 else if(fit&&pins.length===1){map.jumpTo({center:[pins[0].lng+0.02,pins[0].lat],zoom:11.5})}
};
setPins(${JSON.stringify(pins)},true);
map.on('load',function(){var a=document.querySelector('.maplibregl-ctrl-attrib');if(a)a.classList.remove('maplibregl-compact-show');send({ready:true})});
</script></body></html>`;
}
