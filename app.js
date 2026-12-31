'use strict';
const $=i=>document.getElementById(i),stage=$('stage'),v=$('v'),ov=$('ov'),x=ov.getContext('2d'),msg=$('msg'),btn=$('start');
const say=t=>{msg.textContent=t};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const CALLES='https://tiles.openfreemap.org/styles/liberty';
const LUGARES={planeta:{center:[-78.4,-8],zoom:1.6},ecuador:{center:[-78.6,-1.5],zoom:6.3},quito:{center:[-78.4844,-0.1865],zoom:14.5},banos:{center:[-78.4247,-1.3964],zoom:15.3}};
const CERCA=4.5,GANANCIA=2; // GANANCIA: cuánto acerca separar las manos
let W=1,H=1,map,tres=false;

// ---------- mapa ----------
const FOTO={type:'raster',tiles:[new URL('tierra/',document.baseURI).href+'{z}/{x}/{y}.jpg'],tileSize:512,maxzoom:2};
const CAPA_FOTO={id:'foto-tierra',type:'raster',source:'foto-tierra',maxzoom:7,paint:{'raster-opacity':['interpolate',['linear'],['zoom'],3.2,1,6,0],'raster-fade-duration':0}};
const CIELO={'sky-color':'#7db9ff','horizon-color':'#cfe6ff','fog-color':'#cfe6ff','atmosphere-blend':['interpolate',['linear'],['zoom'],0,.7,5,.4,7,0]};
// une las calles con la foto del planeta y pone los nombres en español
function preparar(s){
 s.projection={type:'globe'};s.sky=CIELO;s.sources['foto-tierra']=FOTO;
 for(const l of s.layers){
  const t=l.layout&&l.layout['text-field'];
  if(t&&JSON.stringify(t).includes('name'))l.layout['text-field']=['coalesce',['get','name:es'],['get','name:latin'],['get','name']];
 }
 // la foto va encima de tierra y calles, pero debajo de fronteras y nombres
 let i=s.layers.findIndex(l=>/^boundary/.test(l.id));if(i<0)i=s.layers.findIndex(l=>l.type==='symbol');
 if(i<0)i=s.layers.length;
 // de lejos la foto tapa todo esto: no se dibuja, y el globo va mucho más fluido
 for(const l of s.layers.slice(0,i))l.minzoom=Math.max(l.minzoom||0,3.2);
 s.layers.splice(i,0,CAPA_FOTO);
 return s;
}
const SOLO_FOTO=()=>({version:8,projection:{type:'globe'},sky:CIELO,sources:{'foto-tierra':FOTO},layers:[{...CAPA_FOTO,maxzoom:24,paint:{}}]});
async function crear(){
 let estilo,conCalles=true;
 try{
  const r=await fetch(CALLES,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw 0;
  estilo=preparar(await r.json());
 }catch(e){conCalles=false;estilo=SOLO_FOTO();say('No se pudieron cargar las calles. Revisa tu internet y recarga; mientras tanto puedes girar el planeta.')}
 try{
  map=new maplibregl.Map({container:'map',style:estilo,...LUGARES.planeta,minZoom:.5,maxZoom:conCalles?19:5,maxPitch:70,attributionControl:{compact:true}});
 }catch(e){say('Este navegador no puede mostrar el mapa 3D (WebGL). Prueba con Chrome o Safari actualizados.');return}
 map.addControl(new maplibregl.NavigationControl(),'top-right');
 const d=document.createElement('div');d.className='tag';d.textContent='Baños de Agua Santa';
 new maplibregl.Marker({element:d,anchor:'bottom',offset:[0,-30],opacityWhenCovered:'0'}).setLngLat(LUGARES.banos.center).addTo(map);
 new maplibregl.Marker({color:'#ff3b30',scale:.6,opacityWhenCovered:'0'}).setLngLat(LUGARES.banos.center).addTo(map);
 const alZoom=()=>{const z=map.getZoom();stage.classList.toggle('cerca',z>CERCA);d.hidden=z>11};
 map.on('zoom',alZoom);alZoom();
 map.once('idle',calidad);
 let avisado=false;
 map.on('error',()=>{if(!avisado&&conCalles){avisado=true;say('Una parte del mapa no cargó. Si ves zonas vacías, revisa tu internet.')}});
}
// con las manos activas se dibuja más liviano: la gráfica también tiene que seguir las manos
function calidad(){
 if(!map||!map.isStyleLoaded()){if(map)map.once('idle',calidad);return}
 map.setPixelRatio(live?1:Math.min(devicePixelRatio||1,2));
 map.setSky(live?{'atmosphere-blend':0}:CIELO);
 for(const l of map.getStyle().layers){
  const ver=l.id==='building-3d'?tres:/^poi/.test(l.id)?!live:null;
  if(ver!==null)map.setLayoutProperty(l.id,'visibility',ver?'visible':'none');
 }
}
function volar(a){
 if(!map)return;parar();
 map.flyTo({...LUGARES[a],bearing:0,pitch:tres&&LUGARES[a].zoom>12?60:0,duration:a==='planeta'?3000:5000,essential:true});
}
for(const b of document.querySelectorAll('[data-ir]'))b.onclick=()=>volar(b.dataset.ir);
$('tres').onclick=()=>{
 tres=!tres;$('tres').setAttribute('aria-pressed',tres);if(!map)return;parar();calidad();
 map.easeTo({pitch:tres?60:0,duration:900});
 if(tres&&map.getZoom()<14)say('Los edificios en 3D se ven al acercarte a una ciudad. Prueba con Quito.');
};

// ---------- movimiento con las manos ----------
// los gestos dejan un movimiento pendiente que se reparte en varios cuadros, para que no tiemble
const pend={x:0,y:0,z:0},vel={x:0,y:0};let ultimo=0,foco=null;
function parar(){foco=null;pend.x=pend.y=pend.z=vel.x=vel.y=0}
function arrastrar(dx,dy){
 const now=performance.now(),dt=clamp((now-ultimo)/1000,1/120,.3);ultimo=now;
 pend.x+=dx;pend.y+=dy;
 const m=W*1.5;vel.x=vel.x*.5+clamp(dx/dt,-m,m)*.5;vel.y=vel.y*.5+clamp(dy/dt,-m,m)*.5;
}
function agarrar(){vel.x=vel.y=0;ultimo=performance.now();if(map&&map.isMoving())map.stop()}
function soltar(max){if(performance.now()-ultimo>max)vel.x=vel.y=0}
function mover(dx,dy,dz){
 // acerca hacia el punto entre tus manos, no siempre al centro (de lejos no: haría girar el globo)
 if(foco&&dz&&map.getZoom()>3){const k=1-2**dz;dx+=(foco.x-W/2)*k;dy+=(foco.y-H/2)*k;}
 const c=map.getCenter(),z=map.getZoom(),r=map.getBearing()*Math.PI/180,rad=Math.PI/180;
 const mx=dx*Math.cos(r)-dy*Math.sin(r),my=dx*Math.sin(r)+dy*Math.cos(r);
 const g=360/(512*2**z),lat=clamp(c.lat+my*g*Math.cos(c.lat*rad),-80,80);
 // en el globo, cambiar de latitud cambia el tamaño: esto lo compensa
 const ajuste=z<10?Math.log2(Math.cos(lat*rad)/Math.cos(c.lat*rad)):0;
 map.jumpTo({center:[c.lng-mx*g,lat],zoom:clamp(z+dz+ajuste,map.getMinZoom(),map.getMaxZoom())});
}

// ---------- manos ----------
let hands=[],tracks=[],mode='',ref=null,swipeAfter=0,visto=0;
function fit(){const vw=v.videoWidth||W,vh=v.videoHeight||H,k=Math.max(W/vw,H/vh);return{w:vw*k,h:vh*k,x:(W-vw*k)/2,y:(H-vh*k)/2}}
const isOpen=h=>[[8,6],[12,10],[16,14],[20,18]].every(([tip,pip])=>dist(h[tip],h[0])>dist(h[pip],h[0])*1.15);
function results(r,now=performance.now()){
 // si la mano se pierde un instante, se espera un poco en vez de soltar el mapa
 if(!(r.multiHandLandmarks||[]).length&&mode&&now-visto<250)return;
 visto=now;
 const f=fit();
 hands=(r.multiHandLandmarks||[]).slice(0,2).map(h=>h.map(p=>({x:W-(f.x+p.x*f.w),y:f.y+p.y*f.h})));
 const free=tracks.slice();
 tracks=hands.map(h=>{
  const mid={x:(h[4].x+h[8].x)/2,y:(h[4].y+h[8].y)/2},size=dist(h[0],h[9])||1;
  let i=-1,best=Math.min(W,H)*.45;free.forEach((t,j)=>{const d=dist(t.palm,h[9]);if(d<best){best=d;i=j}});
  const old=i<0?null:free.splice(i,1)[0],th=+$('sens').value;
  const on=dist(h[4],h[8])<size*(old&&old.on?th+.13:th);
  let p=mid;
  if(old&&old.on&&on){const k=clamp(dist(old.p,mid)/(size*.25),.25,.95);p={x:old.p.x+(mid.x-old.p.x)*k,y:old.p.y+(mid.y-old.p.y)*k}} // quieta: firme; rápida: sin retraso
  const trail=old&&!on&&isOpen(h)?old.trail.filter(q=>now-q.t<220):[];
  if(!on&&isOpen(h))trail.push({t:now,x:h[9].x,y:h[9].y});
  return{p,on,trail,palm:h[9]};
 });
 const pinched=tracks.filter(t=>t.on),next=pinched.length===2?'zoom':pinched.length===1?'mover':'';
 if(next==='mover'){
  const t=pinched[0];
  if(mode!=='mover'||dist(ref,t.p)>Math.min(W,H)*.45)agarrar();else arrastrar(t.p.x-ref.x,t.p.y-ref.y);
  ref=t.p;
 }else if(next==='zoom'){
  const [a,b]=pinched,d=dist(a.p,b.p),medio={x:(a.p.x+b.p.x)/2,y:(a.p.y+b.p.y)/2};
  // un salto brusco es una mano perdida que volvió: se vuelve a agarrar sin mover el mapa
  if(mode==='zoom'&&foco&&ref.d>20&&d>20&&Math.abs(Math.log2(d/ref.d))<.7&&dist(medio,foco)<Math.min(W,H)*.3){pend.z+=Math.log2(d/ref.d)*GANANCIA;pend.x+=medio.x-foco.x;pend.y+=medio.y-foco.y}else agarrar();
  foco=medio;ref={d};
 }else{
  if(mode==='mover')soltar(400);
  const t=tracks.length===1&&tracks[0];
  if(map&&t&&now>swipeAfter&&t.trail.length>2){
   const a=t.trail[0],b=t.trail[t.trail.length-1],dx=b.x-a.x,dt=(b.t-a.t)/1000;
   if(dt>.06&&map.getZoom()<7&&Math.abs(dx)>W*.28&&Math.abs(dx)>Math.abs(b.y-a.y)*2.5){agarrar();vel.x=Math.sign(dx)*W;vel.y=0;swipeAfter=now+700;t.trail=[]}
  }
 }
 if(next)swipeAfter=Math.max(swipeAfter,now+400);
 mode=next;
}
function drawHands(){
 x.clearRect(0,0,W,H);
 for(const h of hands){
  x.strokeStyle='#000a';x.lineWidth=5;const linea=()=>{for(const [a,b] of window.HAND_CONNECTIONS||[]){x.beginPath();x.moveTo(h[a].x,h[a].y);x.lineTo(h[b].x,h[b].y);x.stroke()}};
  linea();x.strokeStyle='#fff';x.lineWidth=2;linea(); // borde oscuro: se ve también sobre el mapa claro
  x.fillStyle='#7dff5a';for(const p of h){x.beginPath();x.arc(p.x,p.y,3,0,7);x.fill()}
 }
 const on=tracks.filter(t=>t.on);x.strokeStyle='#ff9d00';x.lineWidth=4;
 for(const t of on){x.beginPath();x.arc(t.p.x,t.p.y,16,0,7);x.stroke()}
 if(mode==='zoom'&&on.length===2){x.setLineDash([6,6]);x.beginPath();x.moveTo(on[0].p.x,on[0].p.y);x.lineTo(on[1].p.x,on[1].p.y);x.stroke();x.setLineDash([])}
}
new ResizeObserver(()=>{W=stage.clientWidth;H=stage.clientHeight;const d=Math.min(devicePixelRatio||1,2);ov.width=W*d;ov.height=H*d;x.setTransform(d,0,0,d,0,0)}).observe(stage);

const altura=z=>z<4?'planeta':z<6?'continente':z<9?'país':z<12?'región':z<14.5?'ciudad':'calles';
let last=performance.now();
function frame(now){
 const dt=Math.min(.05,(now-last)/1000);last=now;
 if(map){
  if(!mode&&(vel.x||vel.y)){
   pend.x+=vel.x*dt;pend.y+=vel.y*dt;const k=Math.exp(-2.2*dt);vel.x*=k;vel.y*=k;
   if(Math.hypot(vel.x,vel.y)<4)vel.x=vel.y=0;
  }
  if(Math.abs(pend.x)+Math.abs(pend.y)>.05||Math.abs(pend.z)>.001){
   const k=1-Math.exp(-28*dt),dx=pend.x*k,dy=pend.y*k,dz=pend.z*k;pend.x-=dx;pend.y-=dy;pend.z-=dz;mover(dx,dy,dz);
  }
  const t='Vista: '+altura(map.getZoom())+(live?` · manos ${hands.length}${mode?' · '+mode:''}`:'');
  if($('hud').textContent!==t)$('hud').textContent=t;
 }
 drawHands();requestAnimationFrame(frame);
}
// tocar el mapa con el mouse o el dedo corta el impulso de las manos
$('map').addEventListener('pointerdown',parar);$('map').addEventListener('wheel',parar,{passive:true});

// ---------- cámara ----------
let live=false,stream=null,tracker=null;
function off(){
 live=false;stream&&stream.getTracks().forEach(t=>t.stop());stream=null;v.srcObject=null;stage.classList.remove('live');
 hands=[];tracks=[];mode='';parar();calidad();btn.disabled=false;btn.textContent='Activar cámara';
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream){off();say('Cámara apagada porque saliste de la página. Toca «Activar cámara» para seguir.')}});
addEventListener('pagehide',()=>{if(stream)off()});
btn.onclick=async()=>{
 if(live){off();say('Cámara apagada. Puedes moverte con el dedo o el mouse.');return}
 btn.disabled=true;say('Cargando el seguimiento de manos…');
 try{
  stream=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480,facingMode:'user'}});if(document.hidden)throw 0;
  stream.getVideoTracks()[0].onended=()=>{off();say('Se perdió la cámara. Revisa el permiso y vuelve a activarla.')};
  v.srcObject=stream;await v.play();live=true;stage.classList.add('live');calidad();
 }catch(e){off();say('La cámara no está disponible. Revisa el permiso del navegador o si otro programa la está usando.');return}
 try{
  if(!tracker){
   const h=new Hands({locateFile:f=>new URL('mp/'+f,document.baseURI).href});
   h.setOptions({maxNumHands:2,modelComplexity:/Mobi/.test(navigator.userAgent)?0:1,minDetectionConfidence:.6,minTrackingConfidence:.5});
   h.onResults(r=>{if(live)results(r)});await h.initialize();tracker=h;
  }
  if(!live){btn.disabled=false;return}
  btn.disabled=false;btn.textContent='Apagar cámara';say('Pellizca y arrastra para moverte. Pellizca con las dos manos y sepáralas para bajar hasta las calles.');
  const mine=stream;
  (async function loop(){if(stream!==mine)return;try{if(v.readyState>1)await tracker.send({image:v})}catch(e){if(stream!==mine)return;off();say('Falló el seguimiento de manos. Recarga la página.');return}requestAnimationFrame(loop)})();
 }catch(e){off();say('No se pudo cargar el seguimiento de manos. Recarga la página.')}
};
crear();requestAnimationFrame(frame);
