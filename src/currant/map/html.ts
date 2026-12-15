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

// The look's colours (docs/look/CURRANT-LOOK.md): cream land, pale sage water, sage lines, mauve = on.
// Light only for now. Step 2 keeps this street map and only changes its colours; the neighborhood
// drawing in docs/look is a proposal Sido hasn't decided.
const C = { paper: '#f2eddb', ink: '#2f5a44', soft: 'rgba(47,90,68,.55)', hair: 'rgba(47,90,68,.22)',
  water: '#bccbb0', park: '#e8e4cf', mauve: '#7e4a6e' };

export const SEATTLE = { lat: 47.635, lng: -122.335 };

export function mapHtml(pins: Pin[]): string {
  const c = C;
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Radio+Canada+Big:wght@400;600&display=swap">
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
html,body,#m{margin:0;height:100%;background:${c.paper}}
.pin{cursor:pointer;-webkit-tap-highlight-color:transparent;background:${c.paper};color:${c.ink};
 box-shadow:inset 0 0 0 1px ${c.ink};padding:6px 13px 7px;display:flex;flex-direction:column;white-space:nowrap}
.pin.yours{box-shadow:inset 0 0 0 3px ${c.ink}}
.pin.on{background:${c.mauve};color:${c.paper}}
.pin .tm{font:600 17px/26px "Radio Canada Big",sans-serif}
.pin .nd{font:400 14px/20px "Radio Canada Big",sans-serif}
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
 pins.forEach(function(p){var el=document.createElement('div');el.className='pin'+(p.on?' on':'')+(p.yours?' yours':'');
  el.setAttribute('role','button');el.setAttribute('aria-label',p.time+', '+p.name+', '+p.need);
  el.innerHTML='<span class="tm">'+esc(p.time)+'</span><span class="nd">'+esc(p.need)+'</span>';
  el.addEventListener('click',function(e){e.stopPropagation();send({tap:p.id})});
  marks.push(new maplibregl.Marker({element:el,anchor:'top-left'}).setLngLat([p.lng,p.lat]).addTo(map))});
 if(fit&&pins.length>1){var b=new maplibregl.LngLatBounds();pins.forEach(function(p){b.extend([p.lng,p.lat])});
  map.fitBounds(b,{padding:{top:32,bottom:90,left:24,right:150},maxZoom:13,duration:0})}
 else if(fit&&pins.length===1){map.jumpTo({center:[pins[0].lng+0.03,pins[0].lat-0.01],zoom:11.5})}
};
setPins(${JSON.stringify(pins)},true);
map.on('load',function(){var a=document.querySelector('.maplibregl-ctrl-attrib');if(a)a.classList.remove('maplibregl-compact-show');send({ready:true})});
</script></body></html>`;
}
