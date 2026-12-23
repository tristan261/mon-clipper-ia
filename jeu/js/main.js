import { THREE, clamp, damp, wrap, dist, lerp } from './util.js';
import { buildWorld, world, groundY, collide, raycast, inWater, SEA, boxes, BX, X0, XMAX, Z0, Z1 } from './world.js';
import { initVehicles, night, Car, cars, carCollisions, nearestCar, PAINTS } from './vehicles.js';
import { initPeds, Rig, HERO, COP, LOOKS, peds, spawnPeds } from './peds.js';
import { manageTraffic, trafficAI, eject } from './traffic.js';
import { initPolice, updatePolice, police, resetPolice, units, roadblock } from './police.js';
import { M, GIVERS, startMission, updateMission, failMission } from './missions.js';
import { initHud, drawMini, drawBigMap, mapClick, updateHud, hud, $ } from './hud.js';
import { initFx, updateFx, sparks, tracer, puff } from './fx.js';
import { initAudio, updateAudio, sfx, setVolume } from './audio.js';
import { CIEL } from './textures.js';
import { G, crime, setWanted, save, load, wipe, prefs, savePrefs } from './state.js';

const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);
// --- rendu ---
const R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .15, 1600), SUN = new THREE.Vector3(-.3, .2, -.93).normalize(), SKY = { value: new THREE.Vector3(-.3, .2, -.93).normalize() }, LUX = { value: 0 }; scene.fog = new THREE.FogExp2('#aebfc6', .00125);
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: SKY, lux: LUX, cs: { value: CIEL.soir }, cj: { value: CIEL.jour } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 sun;uniform float lux;uniform sampler2D cs,cj;
vec3 eq(sampler2D t,vec3 v,float su){float a=(atan(v.z,v.x)-atan(sun.z,sun.x))/6.28318;vec2 p=vec2(su+a,1.-acos(clamp(v.y,-.02,1.))/3.14159/.515625);vec3 c=texture2D(t,p).rgb;return c;}
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sun),0.);float el=sun.y,dy=smoothstep(.12,.6,el),nt=smoothstep(.06,-.16,el),az=.5+.5*dot(normalize(v.xz+1e-4),normalize(sun.xz));vec3 lo=mix(mix(vec3(.62,.36,.36),vec3(1.25,.55,.2),az*az),vec3(.55,.68,.75),dy),hi=mix(vec3(.07,.16,.4),vec3(.045,.17,.36),dy);lo=mix(lo,vec3(.05,.05,.085),nt);hi=mix(hi,vec3(.006,.011,.032),nt);
vec3 c=mix(lo,hi,pow(y,mix(.42,.45,dy)));vec2 q=v.xz/(v.y+.12)*1.5;float f=n(q)*.5+n(q*2.1+3.)*.27+n(q*4.3)*.14+n(q*9.)*.09;float k=smoothstep(.57,.84,f)*smoothstep(.02,.2,v.y);vec3 cl=mix(mix(vec3(.42,.3,.4),vec3(1.7,.72,.36),az),vec3(1.,.96,.9),dy);cl=mix(cl,vec3(.035,.035,.055),nt);c=mix(c,cl,k*.75);
c+=mix(vec3(1.,.5,.2),vec3(1.,.85,.6),dy)*(pow(s,1400.)*18.+pow(s,40.)*.45+pow(s,6.)*.18)*(1.-nt);c+=step(.9982,h(floor(v.xz/(v.y+.3)*210.)))*nt*(1.-k)*smoothstep(.05,.3,v.y)*.7;vec3 mo=normalize(vec3(.5,.55,-.5));c+=vec3(.7,.8,1.)*smoothstep(.9995,.9998,dot(v,mo))*nt*2.;c+=nt*(vec3(.17,.075,.045)*exp(-max(v.y,0.)*8.)+vec3(.05,.026,.034)*f*f*2.4*smoothstep(.0,.12,v.y)*exp(-max(v.y,0.)*2.2)+vec3(.03,.04,.07)*k*.5);float ds=smoothstep(.3,.5,el);vec3 ph=eq(cs,v,.633);float ll=dot(ph,vec3(.3,.5,.2));ph=max(mix(vec3(ll),ph,mix(1.75,.75,smoothstep(.45,.8,ll))),0.)*mix(vec3(1.1,.8,.78),vec3(1.28,.86,.6),az*az)*(.62+2.2*smoothstep(.72,1.,ll));vec3 pj=eq(cj,v,.594);ll=dot(pj,vec3(.3,.5,.2));pj*=1.05+5.*smoothstep(.85,1.,ll);ph=mix(ph,pj,ds);ph+=vec3(1.,.62,.34)*(pow(s,900.)*14.+pow(s,24.)*.22)*(1.-ds);c=mix(ph,c,nt);gl_FragColor=vec4(c,1.);}` });
const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 20), skyMat); sky.frustumCulled = false; scene.add(sky);
const sun = new THREE.DirectionalLight('#ffd7a0', 5.2); sun.castShadow = true; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 10, far: 760 }); scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight('#c4dcea', '#a88c66', 1.15); scene.add(hemi);
const LAMPS = Array.from({ length: touch ? 3 : 7 }, () => { const l = new THREE.PointLight('#ffb566', 0, 24, 1.6); l.position.y = -50; scene.add(l); return l; }), head = new THREE.SpotLight('#ffeccb', 0, 60, .5, .7, 1.3), gyro = [0, 1].map(i => { const l = new THREE.PointLight(i ? '#ff8a1e' : '#1e9dff', 0, 34, 1.4); scene.add(l); return l; }); scene.add(head, head.target);
// Lampadaire principal : le plus proche du joueur projette de vraies ombres la nuit
const appoint = new THREE.PointLight('#ffd9b8', 0, 7, 1.3); scene.add(appoint);
const cle = new THREE.SpotLight('#ffb871', 0, 26, 1.02, .55, 1.25); cle.castShadow = true; cle.shadow.mapSize.setScalar(1024); cle.shadow.camera.near = .4; cle.shadow.bias = -.0006; cle.shadow.normalBias = .025; cle.shadow.radius = 3; cle.shadow.autoUpdate = false; scene.add(cle, cle.target); let cleS = null;
// Post-traitement : occlusion ambiante (ombres de contact), halo lumineux, flou de vitesse, étalonnage
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', pass = (u, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: VS, fragmentShader: f });
const aoM = pass({ d: { value: null }, k: { value: new THREE.Vector4() } }, `varying vec2 u;uniform sampler2D d;uniform vec4 k; // near, far, tan, aspect
float lz(vec2 p){float z=texture2D(d,p).r*2.-1.;return 2.*k.x*k.y/(k.y+k.x-z*(k.y-k.x));}vec3 P(vec2 p){float z=lz(p);return vec3((p*2.-1.)*k.z*vec2(k.w,1.)*z,-z);}
void main(){vec3 p=P(u);if(-p.z>140.){gl_FragColor=vec4(1.);return;}vec3 n=normalize(cross(dFdx(p),dFdy(p)));vec2 c=mod(gl_FragCoord.xy,4.);float r0=(c.x+c.y*4.+mod(c.x*7.+c.y*3.,16.))/32.*6.283,R=1.1,s=min(.16,R/(-p.z*k.z*2.)),o=0.;
for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,a=r0+float(i)*2.4;vec2 q=u+vec2(cos(a)/k.w,sin(a))*s*f;vec3 v=P(q)-p;float l=dot(v,v);o+=max(0.,dot(n,v)/sqrt(l+.0001)-.12-.0015*-p.z)*smoothstep(R*R*2.2,0.,l);}
gl_FragColor=vec4(vec3(mix(clamp(1.-o/14.*2.3,0.,1.),1.,smoothstep(80.,140.,-p.z))),1.);}`);
const brM = pass({ t: { value: null } }, 'varying vec2 u;uniform sampler2D t;void main(){vec3 c=min(texture2D(t,u).rgb,vec3(20.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.1,3.2,l),1.);}');
const blM = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.2;for(int i=1;i<6;i++){float f=float(i);c+=(texture2D(t,u+d*f*1.6).rgb+texture2D(t,u-d*f*1.6).rgb)*(.2-.028*f)*.86;}gl_FragColor=vec4(c*.72,1.);}');
// Reflets en espace écran sur le bitume : on relance un rayon depuis chaque pixel de route
const srM = pass({ t: { value: null }, d: { value: null }, k: { value: new THREE.Vector4() }, iv: { value: new THREE.Matrix4() }, vm: { value: new THREE.Matrix4() }, wet: { value: 1 } }, `varying vec2 u;uniform sampler2D t,d;uniform vec4 k;uniform mat4 iv,vm;uniform float wet;
float lz(vec2 p){float z=texture2D(d,p).r*2.-1.;return 2.*k.x*k.y/(k.y+k.x-z*(k.y-k.x));}float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){gl_FragColor=vec4(0.);float z=lz(u);if(z>150.)return;vec3 p=vec3((u*2.-1.)*k.z*vec2(k.w,1.)*z,-z);vec3 w=(iv*vec4(p,1.)).xyz;if(abs(w.y)>.035+z*.0004||w.x>${BX.toFixed(1)})return;
float pud=smoothstep(.42,.66,n(w.xz*.16)*.65+n(w.xz*.55)*.35),ro=mix(.03,.004,pud);vec3 N=normalize(vec3((n(w.xz*9.)-.5)*ro*2.+(h(w.xz*37.)-.5)*ro,1.,(n(w.xz*9.+40.)-.5)*ro*2.+(h(w.zx*41.)-.5)*ro));N=(vm*vec4(N,0.)).xyz;vec3 V=normalize(p),r=reflect(V,N);float c=clamp(dot(-V,N),0.,1.),fr=.05+.95*pow(1.-c,4.),l=.25,pl=0.;vec2 q=u;bool hit=false;vec3 e;
for(int i=0;i<26;i++){e=p+r*l;if(-e.z<k.x)break;q=e.xy/(-e.z*k.z*vec2(k.w,1.))*.5+.5;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)break;float D=-e.z-lz(q);if(D>0.&&D<.5+l*.16){hit=true;break;}pl=l;l*=1.27;}
vec3 o;float a;if(hit){float A=pl,B=l;for(int i=0;i<4;i++){float m=(A+B)*.5;e=p+r*m;q=e.xy/(-e.z*k.z*vec2(k.w,1.))*.5+.5;if(-e.z-lz(q)>0.)B=m;else A=m;}a=1.;}else{e=p+r*400.;if(-e.z<k.x)return;q=e.xy/(-e.z*k.z*vec2(k.w,1.))*.5+.5;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.||lz(q)<300.)return;a=.75;}
vec2 b=smoothstep(0.,.12,q)*smoothstep(1.,.88,q);o=min(texture2D(t,q).rgb,vec3(2.6));gl_FragColor=vec4(o,a*b.x*b.y*fr*mix(.42,1.,pud)*wet*smoothstep(150.,90.,z));}`);
const cpM = pass({ t: { value: null } }, 'varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=vec4(min(texture2D(t,u).rgb,vec3(10.)),1.);}');
const dbM = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=vec3(0.);for(int i=0;i<16;i++){float a=float(i)*2.4,r=sqrt((float(i)+.5)/16.);c+=texture2D(t,u+vec2(cos(a),sin(a))*r*d).rgb;}gl_FragColor=vec4(c/16.,1.);}');
const fin = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, ao: { value: null }, bl: { value: null }, sr: { value: null }, db: { value: null }, dp: { value: null }, foc: { value: new THREE.Vector4() }, hq: { value: 0 }, px: { value: new THREE.Vector2() }, blur: { value: 0 }, asp: { value: 1 }, hurt: { value: 0 }, tm: { value: 0 } }, vertexShader: VS, fragmentShader: `varying vec2 u;uniform sampler2D t,ao,bl,sr,db,dp;uniform vec4 foc;uniform float blur,asp,hurt,hq,tm;uniform vec2 px;
void main(){vec2 c=u-vec2(.5,.46);float r=length(c*vec2(asp,1.));float k=blur*smoothstep(.22,.95,r);vec3 s=vec3(0.);if(k>.001){for(int i=0;i<9;i++)s+=min(texture2D(t,u-c*k*float(i)/8.).rgb,vec3(12.));s/=9.;}else s=min(texture2D(t,u).rgb,vec3(12.));
if(hq>.5){float a=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)a+=texture2D(ao,u+(vec2(float(i),float(j))-1.5)*px).r;a/=16.;a=mix(a,1.,smoothstep(.0,.05,k));float l=dot(s,vec3(.3,.59,.11));s*=mix(a,1.,smoothstep(.6,2.5,l)*.6);vec4 q=vec4(0.);for(int i=0;i<16;i++){float a=float(i)*2.4,rr=sqrt((float(i)+.5)/16.);vec4 e=texture2D(sr,u+vec2(cos(a)*3.,sin(a)*7.)*rr*px);q+=vec4(e.rgb*e.a,e.a);}q.rgb/=max(q.a,1e-4);q.a/=16.;if(q.a>.002)s=mix(s,q.rgb,min(q.a,1.)*(1.-smoothstep(0.,.06,k)));
if(foc.w>0.){float zz=texture2D(dp,u).r*2.-1.,z=2.*foc.x*foc.y/(foc.y+foc.x-zz*(foc.y-foc.x)),co=clamp(max(smoothstep(foc.z*2.2+6.,foc.z*7.+110.,z),smoothstep(foc.z*.55,foc.z*.15,z)),0.,1.)*foc.w;s=mix(s,texture2D(db,u).rgb,co);}s+=texture2D(bl,u).rgb*.26;}
gl_FragColor=vec4(s,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
vec3 o=clamp(gl_FragColor.rgb,0.,1.);float l=dot(o,vec3(.3,.59,.11));o=mix(vec3(l),o,.94);o=mix(o*vec3(.95,1.,1.03),o*vec3(1.045,1.,.94),smoothstep(.08,.75,l));o=mix(o,o*o*(3.-2.*o),.36);o*=1.-.32*smoothstep(.45,1.2,r);
o+=(fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;o=mix(o,vec3(.45,.07,.05),hurt*smoothstep(.3,1.,r));gl_FragColor=vec4(o,1.);}` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fin); quad.frustumCulled = false;
const pScene = new THREE.Scene(), pCam = new THREE.Camera(); pScene.add(quad); let rt, aoT, b1, b2, srT, d1, d2; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .86;
const blit = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(pScene, pCam); };
let qual = touch ? .8 : .85, plafond = 1, bons = 0; // finesse d'image, réglée en direct sur la vitesse de la machine
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, prefs.hq ? (touch ? 1.2 : 1.5) : 1) * (prefs.hq ? qual : Math.min(qual, .85)), W = Math.round(w * pr), H = Math.round(h * pr); R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  for (const o of [rt, aoT, b1, b2, srT, d1, d2]) o?.dispose(); rt?.depthTexture?.dispose(); rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: prefs.hq ? 4 : 0 });
  if (prefs.hq) { rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); const a = W >> 1, b = H >> 1; aoT = new THREE.WebGLRenderTarget(a, b, { depthBuffer: false }); b1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, { type: THREE.HalfFloatType, depthBuffer: false }); b2 = b1.clone(); srT = new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false }); d1 = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { type: THREE.HalfFloatType, depthBuffer: false }); d2 = d1.clone(); srM.uniforms.d.value = fin.uniforms.dp.value = rt.depthTexture; srM.uniforms.t.value = rt.texture; fin.uniforms.sr.value = srT.texture; fin.uniforms.db.value = d2.texture; aoM.uniforms.d.value = rt.depthTexture; fin.uniforms.ao.value = aoT.texture; fin.uniforms.bl.value = b1.texture; fin.uniforms.px.value.set(1 / a, 1 / b); }
  fin.uniforms.hq.value = prefs.hq ? 1 : 0; fin.uniforms.t.value = rt.texture; fin.uniforms.asp.value = w / h; sun.shadow.mapSize.setScalar(prefs.hq ? (touch ? 1024 : 2048) : 1024); sun.shadow.map?.dispose(); sun.shadow.map = null;
}
function post() {
  if (prefs.hq) { aoM.uniforms.k.value.set(cam.near, cam.far, Math.tan(cam.fov * Math.PI / 360), cam.aspect); blit(aoM, aoT); srM.uniforms.k.value.copy(aoM.uniforms.k.value); srM.uniforms.iv.value.copy(cam.matrixWorld); srM.uniforms.vm.value.copy(cam.matrixWorldInverse); blit(srM, srT); const cine = state === 'menu' || !!near || P.aimT > 0; fin.uniforms.foc.value.set(cam.near, cam.far, state === 'menu' ? 16 : camD, prefs.dof ? (cine ? .95 : .6) : 0); if (prefs.dof) { cpM.uniforms.t.value = rt.texture; blit(cpM, d1); dbM.uniforms.t.value = d1.texture; dbM.uniforms.d.value.set(.0058 / cam.aspect, .0058); blit(dbM, d2); } brM.uniforms.t.value = rt.texture; blit(brM, b1); for (const q of [1, 2.6]) { blM.uniforms.t.value = b1.texture; blM.uniforms.d.value.set(q / b1.width, 0); blit(blM, b2); blM.uniforms.t.value = b2.texture; blM.uniforms.d.value.set(0, q / b1.height); blit(blM, b1); } }
  fin.uniforms.tm.value = G.t % 10; blit(fin, null);
}
addEventListener('resize', resize); resize();

buildWorld(scene);
// Moment de la journée : position du soleil, couleurs, néons, puis nouvelle capture des reflets de la ville
let hour = -9, baked = -9, envT; const TOD = { soir: .13, nuit: -.4, midi: .95 }, mixc = (o, a, b, t) => o.set(a).lerp(new THREE.Color(b), t);
function setSky(e) {
  hour = e; SKY.value.set(.12 * Math.cos(e), Math.sin(e), -.95 * Math.cos(e)).normalize(); const y = Math.sin(e), day = clamp((y - .1) / .5, 0, 1), nt = clamp((.05 - y) / .2, 0, 1), nk = clamp((.42 - y) / .28, 0, 1); night.k = nk; world.nuit = nt; world.night(nk);
  if (nt > .5) SUN.set(.5, .62, -.5).normalize(); else SUN.set(.12 * Math.cos(e), Math.max(.13, y), -.95 * Math.cos(e)).normalize(); mixc(sun.color, '#ff9a4e', '#ffe2b4', day); if (nt > .5) sun.color.set('#8fb0e6'); sun.intensity = nt > .5 ? (nt - .5) * 1.1 : lerp(5.4, 5, day) * (1 - nt * 2); mixc(hemi.color, '#a9a8cf', '#c4dcea', day); hemi.color.lerp(new THREE.Color('#33466e'), nt); mixc(hemi.groundColor, '#8a6a58', '#a88c66', day); hemi.intensity = lerp(lerp(1.05, 1.15, day), .34, nt); mixc(scene.fog.color, '#b79aa0', '#aebfc6', day); scene.fog.color.lerp(new THREE.Color('#0d1220'), nt); scene.fog.density = lerp(.0014, .0011, day); R.toneMappingExposure = lerp(lerp(.92, .86, day), 1.32, nt);
  if (Math.abs(e - baked) > .12) bake(e);
}
function bake(e) { baked = e; const c = sky.position.clone(), hide = [P?.rig.g].filter(o => o?.visible), crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.5, 1600, crt); hide.forEach(o => { o.visible = false; }); cc.position.set(270, 4, 40); sky.position.copy(cc.position); sun.target.position.set(270, 0, 40); sun.position.copy(sun.target.position).addScaledVector(SUN, 420); scene.add(cc); cc.update(R, scene); scene.remove(cc); const pm = new THREE.PMREMGenerator(R), n = pm.fromCubemap(crt.texture); scene.environment = n.texture; envT?.dispose(); envT = n; crt.dispose(); pm.dispose(); hide.forEach(o => { o.visible = true; }); sky.position.copy(c); }
var P; scene.environmentIntensity = 1.15;
// Conducteurs visibles : Maé dans sa voiture, et quelques passants dans les voitures proches
const drivers = []; function asseoir(r, c) { const [x, y, z] = c.T.seat; if (r.in !== c) { r.in = c; c.g.add(r.g); r.g.rotation.set(0, 0, 0); r.g.visible = true; } r.g.position.set(x, y - r.H.hy, z); r.sit(clamp((c.steer || 0) * 1.6, -1, 1)); }
function lever(r) { if (!r.in) return; r.in = null; scene.add(r.g); }
function conducteurs(assign) {
  if (P.car) { if (P.car.dead) { lever(P.rig); P.rig.g.visible = false; } else { asseoir(P.rig, P.car); P.rig.gun('poings'); } } else if (P.rig.in) { lever(P.rig); P.rig.g.visible = true; }
  if (assign) { if (!drivers.length) for (const o of [...LOOKS.slice(1, touch ? 3 : 6), COP, COP]) { const r = new Rig(o); r.cop = !!o.cop; r.g.visible = false; drivers.push(r); }
    const near = cars.filter(c => c.driver && c.driver !== 'player' && !c.dead && dist(c.x, c.z, cam.position.x, cam.position.z) < 48).sort((a, b) => dist(a.x, a.z, cam.position.x, cam.position.z) - dist(b.x, b.z, cam.position.x, cam.position.z)); for (const r of drivers) if (r.in && !near.includes(r.in)) { lever(r); r.g.visible = false; } for (const c of near) if (!drivers.some(r => r.in === c)) { const r = drivers.find(r => !r.in && r.cop === !!c.T.police); if (r) asseoir(r, c); } }
  for (const r of drivers) if (r.in) asseoir(r, r.in);
}
let lampT = 0; function dynLights(dt) { conducteurs(lampT - dt <= 0);
  const p = state === 'menu' ? cam.position : P, ax = p.x + Math.sin(yaw) * 10, az = p.z + Math.cos(yaw) * 10, k = night.k; if ((lampT -= dt) <= 0) { lampT = .25; const near = world.lights.filter(l => Math.abs(l.x - ax) < 48 && Math.abs(l.z - az) < 48).map(l => [dist(l.x, l.z, ax, az), l]).sort((a, b) => a[0] - b[0]).slice(0, LAMPS.length).map(q => q[1]); for (const l of LAMPS) if (!near.includes(l.src) || l.src === cleS && world.nuit > .02) l.src = null; for (const n of near) if (!(n === cleS && world.nuit > .02) && !LAMPS.some(l => l.src === n)) { const f = LAMPS.find(l => !l.src); if (f) { f.src = n; f.position.set(n.x, n.y, n.z); f.color.copy(n.c); f.intensity = 0; } } }
  for (const l of LAMPS) l.intensity = damp(l.intensity, l.src ? 24 * l.src.k * k * (.4 + .6 * world.nuit) * clamp((48 - dist(l.position.x, l.position.z, ax, az)) / 20, 0, 1) : 0, 6, dt);
  { let n = null, nd = 30; for (const l of world.lights) if (l.y > 6) { const d = dist(l.x, l.z, p.x, p.z); if (d < nd) { nd = d; n = l; } } if (n && cleS && n !== cleS && nd > dist(cleS.x, cleS.z, p.x, p.z) - 2.5) n = cleS; const on = n && world.nuit > .02; if (n !== cleS && cle.intensity > 6) cle.intensity = damp(cle.intensity, 0, 9, dt); else { if (n !== cleS) { cleS = n; if (n) { cle.position.set(n.x, n.y, n.z); cle.target.position.set(n.x, 0, n.z); } } cle.intensity = damp(cle.intensity, on ? 105 * world.nuit : 0, 5, dt); } cle.shadow.autoUpdate = !!on && prefs.hq; }
  if (state === 'play') { const q = Math.sin(yaw), w = Math.cos(yaw); appoint.position.set(cam.position.x - w * 1.1, P.y + 2.3, cam.position.z + q * 1.1); appoint.intensity = P.car ? 0 : 3.4 * world.nuit; } else appoint.intensity = 0;
  const c = P.car; head.intensity = c && !c.dead ? 150 * k : 0; if (c) { const s = Math.sin(c.h), q = Math.cos(c.h), L = c.T.L / 2; head.position.set(c.x + s * L, .85, c.z + q * L); head.target.position.set(c.x + s * (L + 16), -.4, c.z + q * (L + 16)); }
  let b = null, bd = 60; for (const o of cars) if (o.siren && !o.dead) { const d = dist(o.x, o.z, ax, az); if (d < bd) { bd = d; b = o; } } const f = Math.floor(G.t * 7) % 2; gyro.forEach((l, i) => { l.intensity = b && f === i ? 90 : 0; if (b) l.position.set(b.x + (i ? .5 : -.5), 2, b.z); });
}
initVehicles(scene); initPeds(scene); initPolice(scene); initFx(scene); initHud(); setVolume(prefs.vol);

// --- joueur ---
export const WEAPONS = {
  poings: { id: 'poings', name: 'Poings', dmg: 12, rate: .42, range: 2 }, pistolet: { id: 'pistolet', name: 'Pistolet Lido', dmg: 17, rate: .26, mag: 12, range: 110, spread: .008, price: 350, pack: 36, packPrice: 40, kick: .012 },
  rafale: { id: 'rafale', name: 'Rafale 9', dmg: 11, rate: .085, mag: 30, range: 85, spread: .024, auto: 1, price: 1200, pack: 90, packPrice: 80, kick: .007 }, pompe: { id: 'pompe', name: 'Pompe Récif', dmg: 11, rate: .85, mag: 6, range: 38, spread: .055, pellets: 8, price: 1800, pack: 18, packPrice: 70, kick: .04 },
  carabine: { id: 'carabine', name: 'Carabine Alizé', dmg: 24, rate: .12, mag: 25, range: 170, spread: .009, auto: 1, price: 3200, pack: 75, packPrice: 130, kick: .01 },
};
const WL = Object.keys(WEAPONS), sp = world.places.depart, s0 = load();
P = G.player = { x: sp.x, z: sp.z, y: .15, h: Math.PI, vy: 0, sp: 0, hp: 100, armor: 0, car: null, air: false, own: { poings: true }, ammo: {}, mag: {}, weapon: 'poings', cool: 0, reload: 0, aimT: 0, punch: 0, down: 0, stam: 1, rig: new Rig(HERO) };
for (const w of WL) { P.ammo[w] = 0; P.mag[w] = 0; }
function applySave(s) { if (!s) return; G.money = +s.money || 0; Object.assign(G.levels, s.levels); G.done = s.done || 0; Object.assign(G.stats, s.stats); if (isFinite(s.x) && isFinite(s.z)) { P.x = s.x; P.z = s.z; } P.hp = clamp(s.hp || 100, 20, 100); P.armor = s.armor || 0; Object.assign(P.own, s.own); Object.assign(P.ammo, s.ammo); P.weapon = P.own[s.weapon] && WEAPONS[s.weapon] ? s.weapon : 'poings'; }
let yaw = Math.PI, pitch = -.12, look = 0, camD = 4.6, shake = 0, hurt = 0; const cp = new THREE.Vector3(), ct = new THREE.Vector3(), fw = new THREE.Vector3(); G.camYaw = yaw;

// --- commandes (positions physiques : ZQSD sur AZERTY, WASD sur QWERTY) ---
const K = {}, T = { x: 0, y: 0, fire: false, run: false, hand: false }; let firing = false, trig = false, paused = false, panel = null, state = 'menu', noLock = false;
const active = () => state === 'play' && !paused && !panel;
addEventListener('keydown', e => {
  if (e.target.matches?.('input')) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && state === 'play') e.preventDefault(); if (e.repeat) return; const k = e.key.toLowerCase();
  if (state !== 'play') return; if (e.code === 'Escape' || k === 'p') { panel ? closePanel() : setPause(!paused); return; } if (k === 'm') { panel === 'carte' ? closePanel() : openPanel('carte'); return; } if (panel || paused) return;
  K[e.code] = true; if (k === 'f') useCar(); else if (k === 'e') interact(); else if (k === 'r') reload(); else if (e.code === 'Space' && !P.car) jump(); else if (/^Digit[1-5]$/.test(e.code)) equip(WL[+e.code[5] - 1]);
});
addEventListener('keyup', e => { K[e.code] = false; }); addEventListener('blur', () => { for (const k in K) K[k] = false; firing = false; });
const view = $('view'); const lock = () => { if (touch || noLock) return; try { const p = view.requestPointerLock?.(); p?.catch?.(() => { noLock = true; }); } catch { noLock = true; } };
document.addEventListener('pointerlockerror', () => { noLock = true; }); let wasLocked = false;
document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === view; if (wasLocked && !l && active()) setPause(true); wasLocked = l; });
view.addEventListener('mousedown', e => { if (!active() || touch) return; if (!noLock && document.pointerLockElement !== view) { lock(); return; } if (e.button === 0) firing = trig = true; }); addEventListener('mouseup', () => { firing = false; });
addEventListener('mousemove', e => { if (!active() || touch || !(noLock || document.pointerLockElement === view)) return; turn(e.movementX * .0023, e.movementY * .0021); });
addEventListener('wheel', e => { if (!active()) return; const own = WL.filter(w => P.own[w]), i = own.indexOf(P.weapon); equip(own[(i + (e.deltaY > 0 ? 1 : -1) + own.length) % own.length]); }, { passive: true }); addEventListener('contextmenu', e => e.preventDefault());
function turn(dx, dy) { yaw = wrap(yaw - dx * prefs.sens); pitch = clamp(pitch - dy * prefs.sens, -1.1, .75); look = 1.8; }
if (touch) {
  let st = null, lk = null; const pad = $('pad'), kn = $('knob');
  const start = e => { for (const t of e.changedTouches) { if (t.clientX < innerWidth * .42 && !st) { st = { id: t.identifier, x: t.clientX, y: t.clientY }; pad.style.left = t.clientX + 'px'; pad.style.top = t.clientY + 'px'; pad.classList.add('on'); } else if (!lk) lk = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); };
  const move = e => { for (const t of e.changedTouches) { if (t.identifier === st?.id) { let dx = (t.clientX - st.x) / 48, dy = (t.clientY - st.y) / 48; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } T.x = dx; T.y = -dy; T.run = l > 1.25; kn.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; } else if (t.identifier === lk?.id) { turn((t.clientX - lk.x) * .006, (t.clientY - lk.y) * .005); lk.x = t.clientX; lk.y = t.clientY; } } e.preventDefault(); };
  const end = e => { for (const t of e.changedTouches) { if (t.identifier === st?.id) { st = null; T.x = T.y = 0; T.run = false; kn.style.transform = ''; pad.classList.remove('on'); } else if (t.identifier === lk?.id) lk = null; } };
  view.addEventListener('touchstart', start, { passive: false }); view.addEventListener('touchmove', move, { passive: false }); view.addEventListener('touchend', end); view.addEventListener('touchcancel', end);
  const btn = (id, d, u) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (active()) d(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => u?.()); };
  btn('tFire', () => { firing = trig = true; }, () => { firing = false; }); btn('tJump', () => { P.car ? T.hand = true : jump(); }, () => { T.hand = false; }); btn('tCar', useCar); btn('tUse', interact); btn('tWeapon', () => { const own = WL.filter(w => P.own[w]); equip(own[(own.indexOf(P.weapon) + 1) % own.length]); }); btn('tMap', () => openPanel('carte')); btn('tPause', () => setPause(true));
}
function equip(w) { if (P.own[w] && w !== P.weapon) { P.weapon = w; P.reload = 0; sfx.click(); } }
function jump() { if (!P.air && !P.down) { P.vy = 6.2; P.air = true; } }
function reload() { const w = WEAPONS[P.weapon]; if (w.mag && !P.reload && P.mag[w.id] < w.mag && P.ammo[w.id] > 0) { P.reload = 1.25; sfx.door(); } }
// --- monter / descendre ---
function useCar() {
  if (P.down) return; if (P.car) { if (P.car.speed > 9) { G.msg('Trop rapide pour descendre.'); return; } leaveCar(); return; }
  const c = nearestCar(P.x, P.z, 3.4, c => !c.dead && !(c.sunk > 1)); if (!c) return; const had = c.driver; if (had === 'garde' || c.T.police && c.ai) { crime(3.2); c.ai = null; } else if (had === 'npc') { eject(c).flee = 9; c.ai = null; if (peds.some(p => p.cop && !p.dead) || Math.random() < .8) crime(.7); }
  else if (!c.owned && !c.touched && c.T.police) crime(3); if (had === 'npc') G.msg(`${c.T.name} empruntée à son propriétaire.`); c.touched = c.owned = true; c.driver = 'player'; c.isPlayer = true; c.asleep = false; c.siren = false; c.rev = 0; c.throttle = 0; c.hand = false; P.car = c; P.rig.g.visible = false; sfx.door(); look = 0; if (c.slot) { c.slot.car = null; c.slot = null; }
}
function leaveCar() {
  const c = P.car; if (!c) return; const s = Math.sin(c.h), k = Math.cos(c.h), w = c.T.W / 2 + .65; let ok = null; for (const [a, b] of [[w, 0], [-w, 0], [0, -c.T.L / 2 - .7], [0, c.T.L / 2 + .7]]) { const x = c.x + k * a + s * b, z = c.z - s * a + k * b; let hit = false; collide(x, z, .3, () => { hit = true; }); if (!hit) { ok = [x, z]; break; } }
  [P.x, P.z] = ok || [c.x, c.z]; P.h = c.h; P.y = groundY(P.x, P.z); c.isPlayer = false; c.driver = null; c.throttle = c.steer = 0; c.hand = false; P.car = null; P.rig.g.visible = true; P.sp = 0; sfx.door();
} G.leaveCar = leaveCar;
// --- tirs ---
const ro = new THREE.Vector3(), rd = new THREE.Vector3();
function hitscan(o, d, max) {
  let t = raycast(o, d, max), hit = null;
  for (const p of peds) { if (p.dead) continue; const dx = p.x - o.x, dz = p.z - o.z, a = d.x * d.x + d.z * d.z, b = dx * d.x + dz * d.z, disc = b * b - a * (dx * dx + dz * dz - .12); if (disc < 0) continue; const k = (b - Math.sqrt(disc)) / a, y = o.y + d.y * k - p.y; if (k > 0 && k < t && y > 0 && y < 1.9) { t = k; hit = { ped: p, head: y > 1.55 }; } }
  for (const c of cars) { if (c === P.car) continue; const dx = o.x - c.x, dz = o.z - c.z, s = Math.sin(c.h), q = Math.cos(c.h), lx = dx * q - dz * s, lz = dx * s + dz * q, vx = d.x * q - d.z * s, vz = d.x * s + d.z * q; let a = 0, b = t, ok = true; for (const [p, v, h0, h1] of [[lx, vx, -c.T.W / 2, c.T.W / 2], [o.y - c.y, d.y, .2, c.T.van ? 2.3 : 1.45], [lz, vz, -c.T.L / 2, c.T.L / 2]]) { if (Math.abs(v) < 1e-9) { if (p < h0 || p > h1) ok = false; continue; } let m = (h0 - p) / v, n = (h1 - p) / v; if (m > n) [m, n] = [n, m]; a = Math.max(a, m); b = Math.min(b, n); } if (ok && a <= b && a > 0 && a < t) { t = a; hit = { car: c }; } }
  return { t, hit };
}
function shoot() {
  let w = WEAPONS[P.weapon]; if (P.car && (w.pellets || w.id === 'poings' || w.id === 'carabine')) { if (trig) G.msg('En voiture : pistolet ou Rafale 9 uniquement.'); trig = false; return; } if (P.cool > 0 || P.reload > 0 || !w.auto && !trig) return; trig = false; P.aimT = 1.1;
  if (w.id === 'poings') { P.cool = w.rate; P.punch = .18; P.h = yaw; for (const p of peds) { const d = dist(p.x, p.z, P.x, P.z); if (!p.dead && d < 1.9 && Math.abs(wrap(Math.atan2(p.x - P.x, p.z - P.z) - yaw)) < 1) { sfx.hit(); p.fx = P.x; p.fz = P.z; p.hurt(w.dmg, Math.sin(yaw) * 3, Math.cos(yaw) * 3, true); break; } } return; }
  if (!P.mag[w.id]) { if (P.ammo[w.id] > 0) reload(); else { sfx.click(); G.msg('Plus de munitions. Passe au Comptoir Vega.'); P.cool = .5; } return; }
  P.mag[w.id]--; P.cool = w.rate; if (!P.car) P.h = yaw; sfx.shot(w.pellets ? 1.7 : w.id === 'carabine' ? 1.2 : 1); shake = Math.max(shake, w.kick * 3); pitch = Math.min(.75, pitch + w.kick); cam.getWorldDirection(fw);
  const from = { x: P.x + Math.sin(yaw) * .8 - Math.cos(yaw) * .22, y: P.y + 1.4, z: P.z + Math.cos(yaw) * .8 + Math.sin(yaw) * .22 }; puff(from.x, from.y, from.z, { life: .07, s0: .5, s1: .8, c: [1, .85, .45], a: .9, vy: 0, spread: 0 }); G.panicAt = { x: P.x, z: P.z, r: 55, t: .25 };
  for (let i = 0; i < (w.pellets || 1); i++) {
    rd.copy(fw); const s = w.spread * (P.car ? 2 : 1); rd.x += (Math.random() - .5) * s * 2; rd.y += (Math.random() - .5) * s * 2; rd.z += (Math.random() - .5) * s * 2; rd.normalize(); const near = Math.max(0, (P.x - cam.position.x) * rd.x + (P.y + 1.2 - cam.position.y) * rd.y + (P.z - cam.position.z) * rd.z); ro.copy(cam.position).addScaledVector(rd, near + .3); const { t, hit } = hitscan(ro, rd, w.range), e = ro.clone().addScaledVector(rd, t); if (i < 3) tracer(from, e);
    if (hit?.ped) { hit.ped.hurt(w.dmg * (hit.head ? 2.2 : 1), rd.x * 3, rd.z * 3, true); $('cross').classList.add('hit'); setTimeout(() => $('cross').classList.remove('hit'), 90); sfx.hit(); } else if (hit?.car) { const c = hit.car; c.damage(w.dmg * .3, 'player'); sparks(e.x, e.y, e.z, 3); if (c.ai?.kind === 'traffic') c.ai.flee = 8; if (c.T.police && c.ai) crime(.5); } else if (t < w.range - .1) sparks(e.x, e.y, e.z, 3);
  }
  if (peds.some(p => !p.dead && dist(p.x, p.z, P.x, P.z) < 45)) crime(.12);
}
Car.onExplode = c => { shake = 1; for (const p of [...peds]) { const d = dist(p.x, p.z, c.x, c.z); if (d < 8) p.hurt(90, (p.x - c.x) * 1.5, (p.z - c.z) * 1.5, c.lastBy === 'player'); } for (const o of cars) if (o !== c) { const d = dist(o.x, o.z, c.x, c.z); if (d < 8) { o.damage(45 - d * 4, c.lastBy); } } if (c.lastBy === 'player' && !c.isPlayer) crime(1.2); const d = dist(P.x, P.z, c.x, c.z); if (c.isPlayer) { leaveCar(); hurtPlayer(200); } else if (d < 8) hurtPlayer(70 - d * 7); G.panicAt = { x: c.x, z: c.z, r: 45, t: .3 }; };
Car.onCrash = (a, b, v) => { const me = a.isPlayer ? b : b.isPlayer ? a : null; if (!me) return; shake = Math.max(shake, v / 30); if (v > 14) hurtPlayer((v - 14) * .8); if (me.T.police && me.ai && v > 5) crime(.9); else if (me.driver === 'npc' && v > 8) crime(.15); };
Car.onProp = c => { if (c.isPlayer) shake = Math.max(shake, .35); };
function hurtPlayer(d) { if (P.down || state !== 'play') return; hurt = 1; const a = Math.min(P.armor, d * .75); P.armor -= a; P.hp -= d - a; if (P.hp <= 0) { P.hp = 0; knock('hopital', 'Hors service', .1); } } police.hurtPlayer = hurtPlayer; police.bust = () => knock('commissariat', 'Interpellation', .15);
function knock(where, title, cut) {
  if (P.down) return; if (P.car) { const c = P.car; leaveCar(); c.touched = true; } P.down = 3.6; P.where = where; const loss = Math.min(2500, Math.round(G.money * cut)); G.money -= loss; if (M.cur) failMission(title === 'Interpellation' ? 'La Garde t’a rattrapée.' : 'Tu es hors service.'); G.big(title, loss ? `Frais : ${loss} $` : 'Rien à payer, cette fois.', 'ko'); $('fade').classList.add('on');
}
function revive() { const p = world.places[P.where]; resetPolice(); P.x = p.x; P.z = p.z; P.y = .15; P.hp = 100; P.down = 0; P.vy = 0; P.air = false; P.rig.g.rotation.x = 0; yaw = Math.PI / 2; $('fade').classList.remove('on'); save(); }

// --- lieux ---
const rings = {}; function ring(col) { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.2, 36, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { c: { value: new THREE.Color(col) } }, vertexShader: 'varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;uniform vec3 c;void main(){gl_FragColor=vec4(c*1.6,pow(1.-y,2.2)*.75);}' })); a.position.y = 1.1; g.add(a); const d = new THREE.Mesh(new THREE.OctahedronGeometry(.3), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .5, roughness: .2 })); d.position.y = 2.7; d.scale.y = 1.5; g.add(d); g.d = d; scene.add(g); return g; }
for (const k of ['armurerie', 'garage', 'vol', 'livraison', 'fuite']) { const p = world.places[k]; rings[k] = ring(p.col); rings[k].position.set(p.x, .16, p.z); } const goal = ring('#ff4fa0'); goal.scale.set(2, 2.2, 2);
let near = null; function findNear() { near = null; for (const k in rings) { if (GIVERS[k] && M.cur) continue; const p = world.places[k]; if (dist(P.x, P.z, p.x, p.z) < (P.car ? 7.5 : 2.6) && (!P.car || P.car.speed < 4)) near = k; } }
function interact() { findNear(); if (!near || P.down) return; if (GIVERS[near]) { if (G.wanted) { G.msg('Sème la Garde avant de parler affaires.'); return; } startMission(near); return; } if (near === 'armurerie') { if (P.car) { G.msg('Descends de voiture pour entrer.'); return; } openPanel('boutique'); return; }
  if (!P.car) { G.msg('Amène un véhicule à l’atelier.'); return; } if (G.wanted && G.seen) { G.msg('Pas sous les yeux de la Garde !'); return; } if (G.money < 200) { G.msg('Il faut 200 $ pour l’atelier.'); return; } G.money -= 200; const c = P.car; c.hp = 100; if (!c.T.police && !c.T.taxi) c.setColor(PAINTS[(PAINTS.indexOf(c.color) + 1 + Math.floor(Math.random() * 8)) % PAINTS.length]); setWanted(0); G.heat = 0; sfx.win(); G.msg('Carrosserie réparée, peinture fraîche, casier oublié.'); save(); }
// --- panneaux ---
function openPanel(n) { panel = n; firing = false; for (const k in K) K[k] = false; $('panel').hidden = false; for (const s of ['carte', 'boutique']) $(s).hidden = s !== n; document.exitPointerLock?.(); if (n === 'carte') drawBigMap(); else drawShop(); $('close').focus(); }
function closePanel() { panel = null; $('panel').hidden = true; lock(); } $('close').onclick = closePanel; $('map').onclick = mapClick;
function drawShop() {
  $('cash').textContent = G.money.toLocaleString('fr-FR') + ' $'; const items = []; for (const w of WL.slice(1).map(k => WEAPONS[k])) P.own[w.id] ? items.push([w.name, `${w.pack} munitions (tu en as ${P.ammo[w.id] + P.mag[w.id]})`, w.packPrice, () => { P.ammo[w.id] += w.pack; }]) : items.push([w.name, `Dégâts ${w.dmg}${w.pellets ? ' × ' + w.pellets : ''}, portée ${w.range} m, chargeur ${w.mag}`, w.price, () => { P.own[w.id] = true; P.mag[w.id] = w.mag; P.ammo[w.id] += w.pack; P.weapon = w.id; }]);
  items.push(['Gilet renforcé', 'Armure remise à 100 %', 400, () => { P.armor = 100; }, P.armor >= 100], ['Trousse de soins', 'Santé remise à 100 %', 120, () => { P.hp = 100; }, P.hp >= 100]);
  const L = $('items'); L.textContent = ''; for (const [n, d, c, f, no] of items) { const b = document.createElement('button'), i = document.createElement('span'), t = document.createElement('b'), s = document.createElement('small'), pr = document.createElement('em'); t.textContent = n; s.textContent = d; pr.textContent = c.toLocaleString('fr-FR') + ' $'; i.append(t, s); b.append(i, pr); b.disabled = no || G.money < c; b.onclick = () => { if (G.money < c) return; G.money -= c; f(); sfx.coin(); save(); drawShop(); }; L.append(b); }
}
function setPause(v) { if (state !== 'play') return; paused = v; $('pause').hidden = !v; firing = false; for (const k in K) K[k] = false; if (v) { document.exitPointerLock?.(); $('stat').textContent = `${G.done} missions réussies, ${G.stats.fuites} poursuites semées, ${G.money.toLocaleString('fr-FR')} $`; $('resume').focus(); } else lock(); }
$('resume').onclick = () => setPause(false); $('saveB').onclick = () => { $('saveB').textContent = save() ? 'Partie sauvegardée' : 'Sauvegarde indisponible ici'; setTimeout(() => { $('saveB').textContent = 'Sauvegarder'; }, 1600); }; $('quitM').onclick = () => { if (M.cur) failMission('Mission abandonnée.'); setPause(false); };
$('sens').value = prefs.sens; $('vol').value = prefs.vol; $('hq').checked = prefs.hq; $('sens').oninput = e => { prefs.sens = +e.target.value; savePrefs(); }; $('vol').oninput = e => { prefs.vol = +e.target.value; setVolume(prefs.vol); savePrefs(); }; $('tod').value = prefs.tod; $('dof').checked = prefs.dof; $('tod').onchange = e => { prefs.tod = e.target.value; savePrefs(); if (TOD[prefs.tod] != null) setSky(TOD[prefs.tod]); }; $('dof').onchange = e => { prefs.dof = e.target.checked; savePrefs(); }; $('hq').onchange = e => { prefs.hq = e.target.checked; savePrefs(); resize(); };
G.onStar = () => sfx.star();
function begin(s) { applySave(s); state = 'play'; G.playing = true; $('menu').hidden = true; $('hud').hidden = false; initAudio(); lock(); if (!s) { const c = new Car('varga', 263.4, P.z - 7, Math.PI, '#1c7f86'); c.touched = c.owned = true; c.keep = false; } manageAll(true); G.msg(s ? 'Content de te revoir à Costa Brisa.' : `Suis un point L, V ou F sur la carte pour travailler. ${touch ? 'Bouton Auto' : 'F'} pour monter en voiture.`); if (!s) { const p = world.places.livraison; hud.waypoint = { x: p.x, z: p.z }; } yaw = Math.PI; }
$('cont').hidden = !s0; if (s0) $('cont').lastElementChild.textContent = `${(+s0.money || 0).toLocaleString('fr-FR')} $, ${s0.done || 0} missions`; $('cont').onclick = () => begin(s0); let sure = false; $('new').onclick = () => { if (s0 && !sure) { sure = true; $('new').textContent = 'Effacer et recommencer ?'; return; } wipe(); begin(null); };

// --- boucle ---
const fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 3); const unseen = (x, z) => { sph.center.set(x, 1, z); return !fr.intersectsSphere(sph); };
let mT = 0; function manageAll(full) { for (let i = 0; i < (full ? 25 : 1); i++) { manageTraffic(touch ? 13 : 19, touch ? 9 : 15, full ? () => true : unseen); spawnPeds(touch ? 14 : 24, full ? () => false : (x, z) => !unseen(x, z)); } }
const ax = (a, b, c, d) => (K[a] || K[b] ? 1 : 0) - (K[c] || K[d] ? 1 : 0);
function stepPlayer(dt) {
  P.cool -= dt; P.punch -= dt; P.aimT -= dt; if (P.reload > 0 && (P.reload -= dt) <= 0) { P.reload = 0; const w = WEAPONS[P.weapon], n = Math.min(w.mag - P.mag[w.id], P.ammo[w.id]); P.mag[w.id] += n; P.ammo[w.id] -= n; }
  if (P.down) { P.down -= dt; P.rig.pose(dt * .1, 0, { hands: P.where !== 'hopital' }); if (P.where === 'hopital') { P.rig.g.rotation.x = Math.max(-1.5, P.rig.g.rotation.x - dt * 4); } if (P.down <= 0) revive(); return; }
  const f = clamp(ax('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown') + T.y, -1, 1), r = clamp(ax('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft') + T.x, -1, 1), run = K.ShiftLeft || K.ShiftRight || T.run; if (firing) shoot();
  if (P.car) { const c = P.car; c.throttle = f; c.steer = r; c.hand = !!(K.Space || T.hand); P.x = c.x; P.z = c.z; P.y = c.y; P.h = c.h; P.sp = c.speed; if (c.sunk > 2.2) { leaveCar(); G.msg('Le véhicule prend l’eau !'); } if (c.crash > 13) hurtPlayer((c.crash - 13) * .9); c.crash = 0; return; }
  const l = Math.min(1, Math.hypot(f, r)), swim = P.y < SEA - .55; P.stam = clamp(P.stam + (run && l > .1 ? -dt * .07 : dt * .2), 0, 1); const top = swim ? 2.4 : run && P.stam > .02 ? 7.4 : 4; P.sp = damp(P.sp, l * top, P.air ? 2 : 9, dt); const dir = yaw + Math.atan2(-r, f); if (l > .05) P.md = dir; const face = P.aimT > 0 ? yaw : P.md ?? P.h; if (l > .05 || P.aimT > 0) P.h = wrap(P.h + wrap(face - P.h) * Math.min(1, dt * 14));
  if (P.sp > .05 && P.md != null) { P.x += Math.sin(P.md) * P.sp * dt; P.z += Math.cos(P.md) * P.sp * dt; }
  for (let i = 0; i < 2; i++) collide(P.x, P.z, .32, (nx, nz, d, o) => { if (o.h && P.y > o.h - .2) return; P.x += nx * d; P.z += nz * d; });
  for (const c of cars) if (Math.abs(c.x - P.x) < 5 && Math.abs(c.z - P.z) < 5) for (const [x, z] of c.circles()) { const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz), o = c.r + .3 - d; if (o > 0 && d > .001 && P.y < 1.5) { P.x += dx / d * o; P.z += dz / d * o; if (c.speed > 5.5) { hurtPlayer(c.speed * 1.6); c.vx *= .6; c.vz *= .6; P.x += c.vx * .08; P.z += c.vz * .08; } } }
  P.x = clamp(P.x, X0 + 1, XMAX); P.z = clamp(P.z, Z0 + 1, Z1 - 1); let fl = Math.max(groundY(P.x, P.z), SEA - 1.15); for (const b of boxes) if (b.on && b.h < 2.7 && b.y0 < 1 && P.x > b.x0 - .2 && P.x < b.x1 + .2 && P.z > b.z0 - .2 && P.z < b.z1 + .2 && P.y > b.h - .25) fl = Math.max(fl, b.h);
  if (P.air || P.y > fl + .3) { P.air = true; P.vy -= 17 * dt; P.y += P.vy * dt; if (P.y <= fl) { P.y = fl; P.air = false; if (P.vy < -11) hurtPlayer((-P.vy - 11) * 6); P.vy = 0; } } else { P.y = damp(P.y, fl, 18, dt); P.vy = 0; }
  const g = P.rig.g; g.position.set(P.x, P.y, P.z); g.rotation.set(swim ? .9 : 0, P.h, 0); P.rig.gun(P.weapon); P.rig.pose(dt, P.sp, { air: P.air, aim: P.aimT > 0 && P.weapon !== 'poings', pitch, punch: P.punch > 0 });
}
function stepCam(dt) {
  if (game.vue) { game.vue(cam); return; }
  shake = Math.max(0, shake - dt * 2.5); look -= dt; hurt = Math.max(0, hurt - dt * 2);
  if (state === 'menu') { const a = G.t * .05; cam.position.set(272.5 + Math.sin(a) * 3, 2.6 + Math.sin(a * .7) * .8, 175 - (G.t * 1.6) % 150); cam.lookAt(cam.position.x - 7, 4.6, cam.position.z - 30); return; }
  const c = P.car; let D, H, side = 0; if (c) { if (look <= 0 && c.speed > 2) { const b = c.fwd < -2 ? c.h : Math.atan2(c.vx * .5 + Math.sin(c.h) * c.speed, c.vz * .5 + Math.cos(c.h) * c.speed); yaw = wrap(yaw + wrap(b - yaw) * (1 - Math.exp(-3.2 * dt))); pitch = damp(pitch, -.13, 2.5, dt); } D = c.T.L + 1.7 + c.speed * .035; H = c.T.van ? 2.3 : 1.55; } else { D = P.aimT > 0 && P.weapon !== 'poings' ? 2.1 : 2.95; H = 1.5; side = P.aimT > 0 ? .55 : .46; }
  camD = damp(camD, D, 5, dt); G.camYaw = yaw; const cy = Math.cos(pitch), dx = Math.sin(yaw) * cy, dy = Math.sin(pitch), dz = Math.cos(yaw) * cy; ct.set(P.x - Math.cos(yaw) * side, P.y + H, P.z + Math.sin(yaw) * side); rd.set(-dx, -dy, -dz); const t = Math.max(.6, raycast(ct, rd, camD + .3) - .3); cp.copy(ct).addScaledVector(rd, Math.min(camD, t)); cp.y = Math.max(cp.y, groundY(cp.x, cp.z) + .25, SEA + .3); cam.position.copy(cp); if (shake > .01) { cam.position.x += (Math.random() - .5) * shake * .25; cam.position.y += (Math.random() - .5) * shake * .25; }
  cam.lookAt(cam.position.x + dx, cam.position.y + dy, cam.position.z + dz); const fov = (c ? 62 : 54) + (c ? clamp(c.speed - 12, 0, 35) * .5 : 0); if (Math.abs(cam.fov - fov) > .05) { cam.fov = damp(cam.fov, fov, 4, dt); cam.updateProjectionMatrix(); }
}
let lt = 0, sv = 0; function step(dt) {
  G.t += dt; stepPlayer(dt); if (G.panicAt && (G.panicAt.t -= dt) <= 0) G.panicAt = null; for (const c of [...cars]) { c.near = dist(c.x, c.z, P.x, P.z) < 60; if (c.dead) { c.throttle = 0; c.ai = c.ai?.kind === 'traffic' ? null : c.ai; } else if (c.ai?.kind === 'traffic') trafficAI(c, dt); c.update(dt); c.flash(G.t); if (c.siren && c.dead) c.siren = false; } carCollisions();
  if (P.car) { P.x = P.car.x; P.z = P.car.z; P.y = P.car.y; } for (const p of [...peds]) p.update(dt); if (state === 'play') { updatePolice(dt, unseen); updateMission(dt); if ((sv += dt) > 20 && !P.down && !M.cur) { sv = 0; save(); } } if ((mT -= dt) <= 0) { mT = .25; manageAll(); } if ((lt -= dt) <= 0) { lt = .25; world.updateLights(G.t); } world.update(dt, G.t, cars); updateFx(dt);
  for (const k in rings) { rings[k].d.rotation.y = G.t * 1.6; rings[k].visible = !(GIVERS[k] && M.cur); } const tg = M.target || hud.waypoint; goal.visible = !!tg; if (tg) { goal.position.set(tg.x, groundY(tg.x, tg.z), tg.z); goal.d.rotation.y = G.t * 2; }
  findNear(); const nc = !P.car && state === 'play' && nearestCar(P.x, P.z, 3.4, c => !c.dead); const pr = near ? (GIVERS[near] ? `Parler à ${world.places[near].name}` : near === 'armurerie' ? 'Entrer au Comptoir Vega' : 'Réparer et repeindre, 200 $') : nc ? `Monter : ${nc.T.name}` : ''; $('prompt').hidden = !pr || P.down > 0; if (pr) { $('pk').textContent = near ? 'E' : 'F'; $('pt').textContent = pr; } $('tUse').hidden = !near;
}
function draw(dt) {
  if (prefs.tod === 'cycle') { const a = (G.t / 720 + .47) % 1 * Math.PI * 2; setSky(Math.sin(a) * (Math.sin(a) > 0 ? .95 : .4)); } stepCam(dt); dynLights(dt); world.cull(cam.position); for (const p of peds) p.rig.lod(dist(p.x, p.z, cam.position.x, cam.position.z)); for (const r of drivers) if (r.in) r.lod(Math.max(10, dist(r.in.x, r.in.z, cam.position.x, cam.position.z))); for (const c of cars) c.lod(dist(c.x, c.z, cam.position.x, cam.position.z)); cam.updateMatrixWorld(); fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); sky.position.copy(cam.position); const f = state === 'menu' ? { x: 266, z: cam.position.z - 45 } : { x: P.x + Math.sin(yaw) * 38, z: P.z + Math.cos(yaw) * 38 }, q = .5; sun.target.position.set(Math.round(f.x / q) * q, 0, Math.round(f.z / q) * q); sun.position.copy(sun.target.position).addScaledVector(SUN, 420);
  const u = fin.uniforms; u.blur.value = P.car && state === 'play' ? clamp((P.car.speed - 9) / 32, 0, 1) * .17 : 0; u.hurt.value = Math.max(hurt * .55, state === 'play' ? clamp((25 - P.hp) / 25, 0, 1) * .45 : 0); R.setRenderTarget(rt); R.render(scene, cam); post();
  if (state === 'play') { drawMini(dt); updateHud(dt, WEAPONS[P.weapon]); }
  let si = 0; for (const c of cars) if (c.siren && c.ai) si = Math.max(si, 1 - dist(c.x, c.z, P.x, P.z) / 130); updateAudio({ driving: !!P.car && !P.car.dead, speed: P.car ? P.car.speed : 0, throttle: P.car ? Math.abs(P.car.throttle) : 0, siren: active() ? Math.max(0, si) : 0, sea: clamp((P.x - BX + 90) / 120, 0, 1) }, G.t);
}
let last = 0, manual = false, slow = 0, fc = 0; function frame(now) {
  requestAnimationFrame(frame); if (manual) return; const vrai = (now - last) / 1000 || .016, raw = Math.min(.1, vrai); last = now; if (document.hidden) return;
  if (!paused && !panel) { const n = raw > .034 ? Math.ceil(raw / .034) : 1; for (let i = 0; i < n; i++) step(raw / n); } draw(raw);
  if (active() && !paused && !panel && vrai < .6) { slow = lerp(slow || vrai, vrai, .06); if (++fc > (slow > .06 ? 12 : 40)) {
    if (slow > .0205 && qual > .56) { plafond = Math.min(plafond, qual); qual = Math.max(.55, qual * (slow > .03 ? .75 : .87)); fc = 0; bons = 0; slow = 0; resize(); }
    else if (slow > .03 && prefs.hq && fc > (slow > .06 ? 20 : 150)) { prefs.hq = false; $('hq').checked = false; fc = 0; slow = 0; resize(); G.msg('Effets réduits pour rester fluide.'); }
    else if (slow < .0175 && ++bons > 300) { bons = 0; fc = 0; const q = Math.min(1, qual * 1.12); if (q < plafond || plafond === 1 && qual < 1) { qual = q; resize(); } } } }
}
setSky(TOD[prefs.tod] ?? .13); P.x = 262; P.z = 60; P.rig.g.visible = false; manageAll(true); P.x = sp.x; P.z = sp.z; P.rig.g.visible = true; $('load').hidden = true; $('menuB').hidden = false; requestAnimationFrame(frame);
addEventListener('pagehide', () => { if (state === 'play' && !P.down) save(); });
window.game = { G, P, M, K, cars, peds, units, world, police, WEAPONS, step, draw, begin, useCar, interact, startMission, setWanted, roadblock, shoot, save, load, hurtPlayer, openPanel, closePanel, drawShop, Car, inWater, R, cam, setSky, TOD, set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; }, set look(v) { look = v; }, fire(v) { firing = trig = v; }, set manual(v) { manual = v; } };
