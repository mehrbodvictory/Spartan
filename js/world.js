/* @sd-source js/world.js */
/* Shared by the arena modes. */
var PlayerAudio=(()=>{
 const key='sd-audio-options',options={master:1,effects:1,ambience:1};
 try{
  const master=localStorage.getItem('sdrill-vol');
  if(master!==null&&Number.isFinite(Number(master)))options.master=Math.max(0,Math.min(1,Number(master)));
  const saved=JSON.parse(localStorage.getItem(key))||{};
  for(const channel of ['effects','ambience']){
   if(Number.isFinite(saved[channel]))options[channel]=Math.max(0,Math.min(1,saved[channel]));
  }
 }catch{}
 const contexts=new WeakMap(),levels=new Set(),listeners=new Set();
 function set(name,value){
  if(!Object.prototype.hasOwnProperty.call(options,name))return;
  const next=Math.max(0,Math.min(1,Number(value)));
  if(!Number.isFinite(next)||options[name]===next)return;
  options[name]=next;
  try{
   if(name==='master')localStorage.setItem('sdrill-vol',String(next));
   else localStorage.setItem(key,JSON.stringify({effects:options.effects,ambience:options.ambience}));
  }catch{}
  for(const item of levels){
   if(item.context.state==='closed'){levels.delete(item);continue}
   if(item.channel===name||name==='master'&&item.master){
    item.gain.gain.setTargetAtTime(options[item.channel]*(item.master?options.master:1),item.context.currentTime,.025);
   }
  }
  for(const callback of listeners)callback(name,next);
 }
 function output(context,channel='effects',master=false){
  let buses=contexts.get(context);
  if(!buses){buses=new Map();contexts.set(context,buses)}
  const id=channel+Number(master);
  if(buses.has(id))return buses.get(id);
  const gain=context.createGain();
  gain.gain.value=options[channel]*(master?options.master:1);
  gain.connect(context.destination);buses.set(id,gain);
  levels.add({context,gain,channel,master});
  return gain;
 }
 function release(context){
  for(const item of levels)if(item.context===context)levels.delete(item);
  contexts.delete(context);
 }
 function subscribe(callback){listeners.add(callback);return ()=>listeners.delete(callback)}
 function bind(root){
  const fields=[...root.querySelectorAll('[data-audio-option]')];
  for(const field of fields){
   const name=field.dataset.audioOption;
   const apply=()=>set(name,field.value);
   field.addEventListener('input',apply);
   field.addEventListener('change',apply);
  }
  const update=()=>{
   for(const field of fields){
    const name=field.dataset.audioOption,value=options[name];
    field.value=value;
    const output=field.parentElement.querySelector('output');
    if(output)output.textContent=Math.round(value*100)+'%';
   }
  };
  update();return subscribe(update);
 }
 function controls(master=false){
  const slider=(name,label)=>`<label class="audio-control"><span>${label}</span><input type="range" min="0" max="1" step="0.05" value="1" aria-label="${label}" data-audio-option="${name}"><output aria-hidden="true">100%</output></label>`;
  return (master?slider('master','Master volume'):'')+slider('effects','Sound effects')+slider('ambience','Ambience');
 }
 return {set,output,release,subscribe,bind,controls,get:key=>options[key],get master(){return options.master}};
})();

;
/* ######## lumen.js ######## */
/* ===================== lumen.js ===================== */
/* ---------- LUMEN: the lighting, material and post-processing engine. It loads right after three.js, before the game.
   1  Materials:   every MeshLambert / MeshPhong material the game asks for becomes a physically based MeshStandardMaterial (metal and polymer guns, matte cloth, shiny skin),
                   lit per pixel, with sky reflections, height fog, world-space dirt variation and optional wind sway.
   2  Textures:    procedural albedo + normal + roughness maps for every surface kind (brick, concrete, asphalt, grass, wood ...), built lazily.
   3  Environment: the sky of each map is baked into a prefiltered reflection / ambient map (PMREM), so metal and glass reflect the real sky.
   4  Sky:         an animated cloud and star dome rides on top of the painted sky.
   5  Models:      LX.bevel() swaps the shared unit cube of small parts for a rounded box of the same world size, so edges catch the light.
   6  Post:        native-resolution HDR color and depth feed contact lighting, a bloom pyramid, and a filmic composite with edge antialiasing.
                   Depth and mip filtering have independent fallbacks.
   Quality (Settings > Graphics): high = everything, med = PBR + shadows but no post-processing, low = the original cheap look. Add ?safe=1 to the address to force low. ---------- */
var LX=window.LX={ver:4,fx:{hit:0,boom:0,shot:0,speed:0,flash:0,dmg:0,heal:0,ca:0,pulse:0,blur:0},ctx:'',frames:0,rbc:{}};
LX.mblur=1;try{LX.mblur=localStorage.getItem('sdrill-mblur')=='0'?0:1}catch(e){}
LX.bright=1;try{LX.bright=Math.max(.6,Math.min(1.6,parseFloat(localStorage.getItem('sdrill-bright'))||1))}catch(e){}
LX.q='high';try{LX.q=localStorage.getItem('sdrill-gfx')||(matchMedia('(pointer:coarse)').matches?'low':'high')}catch(e){}
if(!/^(high|med|low)$/.test(LX.q))LX.q='high';
LX.safe=/[?&]safe=1/.test(location.search);if(LX.safe)LX.q='low';
LX.pbr=LX.q!='low';LX.postOn=LX.q=='high';LX.postDead=false;
LX.U={time:{value:0},fogH:{value:.05},fogD:{value:.012},fogA:{value:.3},wind:{value:1}};
/* Shared sprite textures. Transparent padding keeps the quads invisible even under bloom. */
LX.effectTextures=(()=>{
 let textures;
 const fade=(from,to,value)=>{
  const t=Math.max(0,Math.min(1,(value-from)/(to-from)));
  return t*t*(3-2*t);
 };
 const make=sample=>{
  const size=128,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4;
   pixels[i]=pixels[i+1]=pixels[i+2]=255;
   pixels[i+3]=Math.round(255*sample((x+.5)*2/size-1,(y+.5)*2/size-1));
  }
  const texture=new THREE.DataTexture(pixels,size,size);
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
 };
 const hash=(x,y,seed)=>{
  const n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1274126177)|0;
  return (Math.imul(n^(n>>>13),1274126177)>>>0)/4294967295;
 };
 const noise=(x,y,seed)=>{
  const ix=Math.floor(x),iy=Math.floor(y),u=fade(0,1,x-ix),v=fade(0,1,y-iy);
  const top=hash(ix,iy,seed)*(1-u)+hash(ix+1,iy,seed)*u;
  const bottom=hash(ix,iy+1,seed)*(1-u)+hash(ix+1,iy+1,seed)*u;
  return top*(1-v)+bottom*v;
 };
 const turbulence=(x,y,seed)=>.57*noise(x,y,seed)+.28*noise(2.1*x,2.1*y,seed+1)+.15*noise(4.3*x,4.3*y,seed+2);
 const smoke=seed=>make((x,y)=>{
  const nx=x+.52*(turbulence(x*2.25,y*2.25,seed+5)-.5);
  const ny=y+.52*(turbulence(x*2.25,y*2.25,seed+13)-.5);
  const billow=1-fade(.02,.99,Math.hypot(nx,ny*1.12));
  const detail=turbulence(nx*3.7,ny*3.7,seed);
  const density=fade(.09,.82,billow*(.46+.86*detail));
  return .88*density*(1-fade(.71,.96,Math.hypot(x,y)));
 });
 return ()=>textures||(textures={
  glow:make((x,y)=>{
   const r2=x*x+y*y;
   return (.76*Math.exp(-16*r2)+.24*Math.exp(-5*r2))*(1-fade(.48,.90,r2));
  }),
  flare:make((x,y)=>{
   const r2=x*x+1.4*y*y;
   return (.78*Math.exp(-27*r2)+.22*Math.exp(-6*r2))*(1-fade(.48,.90,x*x+y*y));
  }),
  smoke:[smoke(31),smoke(53),smoke(89)]
 });
})();
/* per-map look: ex exposure, bl bloom, sat, con contrast, vig vignette, ray sun shafts, rc shaft colour, ts/th shadow/highlight tint, haze (ground fog amount), hz fog height falloff, env reflection strength, cl clouds [cover, opacity, speed, scale, lit, shade], st stars */
LX.FX={
 Blockfort:{ex:1,bl:.48,sat:1.16,con:1.07,vig:.22,ray:.52,rc:[1,.9,.69],ts:[0,.033,.095],th:[.11,.058,.005],haze:.19,hz:.058,env:1,cl:[.56,.39,.6,1.6,[1,.96,.86],[.51,.65,.83]],st:0},
 Pillars:{ex:1.04,bl:.58,sat:1.2,con:1.07,vig:.26,ray:.6,rc:[1,.97,.85],ts:[0,.03,.08],th:[.08,.05,.01],haze:.22,hz:.06,env:1.1,cl:[.62,.35,.45,1.3,[1,1,1],[.7,.78,.92]],st:0},
 Canyon:{thr:.86,ex:.98,bl:.8,sat:1.26,con:1.08,vig:.36,ray:1.05,rc:[1,.62,.34],ts:[.06,.0,.1],th:[.14,.07,-.02],haze:.34,hz:.04,env:1.1,cl:[.5,.6,.7,1.5,[1,.62,.4],[.5,.28,.38]],st:.3},
 Suburbia:{ex:1,bl:.5,sat:1.14,con:1.05,vig:.26,ray:.45,rc:[1,.96,.85],ts:[0,.02,.06],th:[.07,.05,.01],haze:.22,hz:.06,env:1,cl:[.5,.5,.5,1.7,[1,1,1],[.66,.74,.88]],st:0},
 Boomtown:{ex:.97,bl:.62,sat:.98,con:1.05,vig:.34,ray:.35,rc:[1,.78,.45],ts:[.04,.02,0],th:[.1,.06,-.02],haze:.55,hz:.035,env:.9,cl:[.38,.7,1.1,1.2,[.9,.72,.5],[.5,.38,.28]],st:0},
 Rust:{ex:1.05,bl:.7,sat:.94,con:1.09,vig:.28,ray:.55,rc:[1,.92,.72],ts:[.02,.02,.04],th:[.08,.05,0],haze:.3,hz:.045,env:1.1,cl:[.72,.22,.35,1.2,[1,.97,.9],[.8,.76,.7]],st:0},
 Decay:{thr:.9,ex:.96,bl:.38,sat:.78,con:1.1,vig:.42,ray:0,rc:[.8,.9,.8],ts:[0,.04,.03],th:[.0,.04,.02],haze:.5,hz:.04,env:.8,cl:[.3,.85,.35,1.4,[.62,.68,.64],[.3,.35,.34]],st:0},
 'Dry Dock':{ex:1.05,bl:.5,sat:1.2,con:1.08,vig:.32,ray:.95,rc:[1,.72,.45],ts:[0,.03,.08],th:[.1,.05,0],haze:.2,hz:.06,env:1.0,cl:[.5,.55,.55,1.6,[1,.9,.8],[.7,.6,.7]],st:0},
 London:{ex:1.03,bl:.46,sat:1.16,con:1.05,vig:.26,ray:.8,rc:[1,.95,.8],ts:[0,.02,.07],th:[.09,.05,0],haze:.2,hz:.05,env:1.05,cl:[.5,.55,.55,1.6,[1,1,1],[.64,.72,.86]],st:0},
 Shardworks:{ex:1.02,bl:.42,sat:1.15,con:1.07,vig:.24,ray:.46,rc:[1,.86,.67],ts:[0,.025,.043],th:[.08,.045,0],haze:.34,hz:.065,env:1.05,cl:[.64,.46,.42,1.7,[1,.92,.77],[.7,.74,.71]],st:0},
 'Practice Range':{ex:1,bl:.33,sat:1.1,con:1.035,vig:.15,ray:.31,rc:[.99,.97,.88],ts:[0,.025,.065],th:[.035,.038,.008],haze:.16,hz:.048,env:.95,cl:[.62,.38,.34,1.5,[1,1,.98],[.67,.8,.9]],st:0},
 'Hollow Estate':{thr:.68,ex:1.2,bl:.95,sat:1.12,con:1.12,vig:.46,ray:.22,rc:[.55,.65,1],ts:[0,.04,.14],th:[.02,.05,.14],haze:.4,hz:.05,env:1.5,cl:[.56,.5,.3,1.5,[.62,.7,.95],[.1,.13,.22]],st:1}};
LX.FX['Jovian Terminus']={ex:1.03,thr:1.1,bl:.34,sat:1.06,con:1.025,vig:.19,ray:0,rc:[1,.74,.49],ts:[0,.02,.045],th:[.038,.015,0],haze:.065,hz:.11,env:.78,cl:[.5,.5,.5,1.5,[1,.87,.76],[.62,.48,.45]],st:0};
LX.FX.Derby={ex:1.03,thr:.94,bl:.56,sat:1.09,con:1.07,vig:.20,ray:0,rc:[.65,.71,1],
 ts:[.015,.023,.092],th:[.074,.036,.011],haze:.18,hz:.078,env:1.05,cl:[.58,.36,.44,1.5,[.68,.63,.95],[.25,.27,.43]],st:.34};
LX.FX.Crash={ex:1.02,thr:.9,bl:.55,sat:1.12,con:1.04,vig:.12,ray:.48,rc:[1,.97,.86],
 ts:[.008,.028,.05],th:[.045,.031,.008],haze:.12,hz:.033,env:.94,cl:[.46,.31,.85,1.6,[1,.99,.95],[.67,.79,.92]],st:0};
LX.FX.Switchyard={ex:1.04,thr:.89,bl:.61,sat:1.11,con:1.07,vig:.22,ray:.70,rc:[1,.72,.48],
 ts:[.014,.033,.085],th:[.108,.055,.012],haze:.34,hz:.055,env:.92,cl:[.55,.62,.55,1.45,[1,.72,.57],[.42,.42,.64]],st:0};
LX.FXD={ex:1,bl:.5,sat:1.1,con:1.05,vig:.3,ray:.4,rc:[1,.95,.8],ts:[0,.02,.06],th:[.07,.05,0],haze:.25,hz:.05,env:1,cl:[.5,.5,.5,1.5,[1,1,1],[.66,.74,.88]],st:0};
/* ---------- GLSL building blocks ---------- */
/* Filterable value noise shared by cloud lighting and the world-space surface weathering.
   Bake both channels once so a cloud sample does not recompute three noise octaves. */
LX.noiseTexture=function(){
 if(LX.noise)return LX.noise;
 const size=512,period=32,grid=new Float32Array(period*period),data=new Uint8Array(size*size*4);
 for(let i=0;i<grid.length;i++){
  let hash=Math.imul(i^0x31ad,1597334677);
  hash=Math.imul(hash^(hash>>>16),2246822519);
  grid[i]=((hash^(hash>>>13))>>>0)/4294967295;
 }
 const at=(x,y)=>grid[(x&(period-1))+(y&(period-1))*period];
 const value=(x,y)=>{
  const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
  const tx=u*u*(3-2*u),ty=v*v*(3-2*v);
  const aa=at(ix,iy),ba=at(ix+1,iy),ab=at(ix,iy+1),bb=at(ix+1,iy+1);
  return (aa+(ba-aa)*tx)*(1-ty)+(ab+(bb-ab)*tx)*ty;
 };
 for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
  const px=(x+.5)*period/size,py=(y+.5)*period/size,base=value(px,py);
  data[i]=Math.round(base*255);
  data[i+1]=Math.round((.55*base+.275*value(px*2+17.1,py*2+9.2)+.1375*value(px*4+51.3,py*4+27.6))*255);
  data[i+3]=255;
 }
 const texture=new THREE.DataTexture(data,size,size);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 return LX.noise=texture;
};
LX.NOISE=`uniform sampler2D uLxNoise;
float lxN(vec2 p){return texture2D(uLxNoise,p/32.0).r;}
float lxFbm(vec2 p){return texture2D(uLxNoise,p/32.0).g;}
`;
LX.MACRO=`float lxMv=lxN(vLxWorld.xz*0.045+vLxWorld.y*0.02)*0.78+lxN(vLxWorld.xz*0.31+vLxWorld.y*0.1)*0.34;
// Broad mineral stains and embedded dirt vary hue as well as lightness.
float lxStain=smoothstep(0.28,0.59,lxMv);
diffuseColor.rgb*=(0.82+0.42*lxMv)*mix(vec3(1.045,0.985,0.925),vec3(0.985,1.015,1.045),lxStain);
`;
LX.FOGC=`#if defined(USE_FOG) && !defined(FOG_EXP2)
 float lxFg=smoothstep(fogNear,fogFar,fogDepth);
 float height=max(0.0,mix(cameraPosition.y,vLxWorld.y,.62));
 float distanceFog=1.0-exp(-fogDepth*uLxFD);
 float lxHz=distanceFog*exp(-height*uLxFH)*uLxFA;
 if(uUltra>0.5){
  vec3 ray=normalize(vLxWorld-cameraPosition);
  float horizon=clamp(1.0-abs(ray.y),0.0,1.0);
  float facing=max(0.0,dot(ray,uUltraSun));
  float scatter=facing*facing;scatter*=scatter;
  vec3 air=mix(uUltraSky,fogColor,.66+.28*horizon)+uUltraSunInk*scatter*.16;
  float opticalDepth=clamp(lxHz+distanceFog*uUltraVolume*.085,0.0,1.0);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,air,1.0-(1.0-lxFg)*(1.0-opticalDepth));
 } else {
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,clamp(lxFg+lxHz,0.0,1.0));
 }
#else
 #include <fog_fragment>
#endif
`;
LX.SWAY=`float lxS=max(position.y+0.15,0.0);
vec4 lxLocal=vec4(transformed,1.0);
#ifdef USE_INSTANCING
 lxLocal=instanceMatrix*lxLocal;
#endif
vec4 lxW=modelMatrix*lxLocal;
transformed.x+=sin(uLxT*1.6+lxW.x*0.35+lxW.z*0.21)*0.05*lxS*uLxWind;transformed.z+=cos(uLxT*1.3+lxW.z*0.31+lxW.x*0.17)*0.045*lxS*uLxWind;
`;
/* Shader variants share by feature, so differently colored materials can reuse programs. */
LX.localLightChunk=THREE.ShaderChunk.lights_fragment_begin.replace(
 /getPointDirectLightIrradiance\( pointLight, geometry, directLight \);([\s\S]*?)RE_Direct\( directLight, geometry, material, reflectedLight \);/,
 `{
  vec3 toLight=pointLight.position-geometry.position;
  float distanceSquared=dot(toLight,toLight);
  bool facesLight=dot(geometry.normal,toLight)>0.0;
  #ifdef CLEARCOAT
   facesLight=facesLight||dot(geometry.clearcoatNormal,toLight)>0.0;
  #endif
  if(facesLight&&any(notEqual(pointLight.color,vec3(0.0))) &&
     (pointLight.distance<=0.0 || pointLight.decay<=0.0 || distanceSquared<pointLight.distance*pointLight.distance)){
   getPointDirectLightIrradiance( pointLight, geometry, directLight );
   $1
   RE_Direct( directLight, geometry, material, reflectedLight );
  }
 }`
).replace(
 /getSpotDirectLightIrradiance\( spotLight, geometry, directLight \);([\s\S]*?)RE_Direct\( directLight, geometry, material, reflectedLight \);/,
 `{
  getSpotDirectLightIrradiance( spotLight, geometry, directLight );
  bool facesLight=dot(geometry.normal,directLight.direction)>0.0;
  #ifdef CLEARCOAT
   facesLight=facesLight||dot(geometry.clearcoatNormal,directLight.direction)>0.0;
  #endif
  if(directLight.visible&&facesLight){
   $1
   RE_Direct( directLight, geometry, material, reflectedLight );
  }
 }`
).replace(
 /getDirectionalDirectLightIrradiance\( directionalLight, geometry, directLight \);([\s\S]*?)RE_Direct\( directLight, geometry, material, reflectedLight \);/,
 `{
  getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );
  bool facesLight=dot(geometry.normal,directLight.direction)>0.0;
  #ifdef CLEARCOAT
   facesLight=facesLight||dot(geometry.clearcoatNormal,directLight.direction)>0.0;
  #endif
  if(facesLight){
   $1
   RE_Direct( directLight, geometry, material, reflectedLight );
  }
 }`
);
const softShadowChunk=THREE.ShaderChunk.shadowmap_pars_fragment.replace(
 /(#if defined\( SHADOWMAP_TYPE_PCF \))[\s\S]*?(#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))/,
 `$1
   vec2 uv=shadowCoord.xy;
   float z=shadowCoord.z;
   vec2 spread=vec2(shadowRadius)/shadowMapSize;
   vec2 a=spread*vec2(.84,.34), b=spread*vec2(-.34,.84);
   float center=texture2DCompare(shadowMap,uv,z);
   float ring=texture2DCompare(shadowMap,uv+a,z)+texture2DCompare(shadowMap,uv-a,z)+
    texture2DCompare(shadowMap,uv+b,z)+texture2DCompare(shadowMap,uv-b,z);
   float visibility=center+ring;
   // In clearly lit or occluded regions the outer ring contributes the same weight.
   if(visibility>0.0&&visibility<5.0){
    float outer=texture2DCompare(shadowMap,uv+a+b,z)+texture2DCompare(shadowMap,uv+a-b,z)+
     texture2DCompare(shadowMap,uv-a+b,z)+texture2DCompare(shadowMap,uv-a-b,z);
    shadow=(center*3.0+ring*2.0+outer)/15.0;
   }else shadow=visibility*.2;
  $2`
);
LX.localLights=function(shader){
 shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',LX.localLightChunk)
  .replace('#include <shadowmap_pars_fragment>',softShadowChunk);
};
const ultraLighting={
 enabled:{value:0},sun:{value:new THREE.Vector3(.4,.8,.3)},sky:{value:new THREE.Color(0xa3caff)},
 ground:{value:new THREE.Color(0x77635e)},volume:{value:.7},sunInk:{value:new THREE.Color(0xffd4a4)},
 probeMap:{value:null},probeStrength:{value:0},probeSpan:{value:1}
};
const studioLighting={value:0};
const ultraLightResolve=`
 if(uUltra>0.5){
  vec3 lxN=inverseTransformDirection(normal,viewMatrix);
  float skyFacing=clamp(lxN.y*.5+.5,0.0,1.0);
  float facing=dot(geometry.viewDir,normal);
  float grazing=1.0-max(0.0,facing);
  float horizon=grazing*grazing;horizon*=horizon;
  float skyReflection=clamp(2.0*facing*lxN.y-dot(geometry.viewDir,viewMatrix[1].xyz),-1.0,1.0);
  vec2 probe=vec2(.76,.78);
  if(uUltraProbeStrength>.001){
   vec2 probeUv=clamp(vLxWorld.xz/uUltraProbeSpan+.5,0.0,1.0);
   probe=mix(probe,texture2D(uUltraProbes,probeUv).rg,uUltraProbeStrength);
  }
  float openSky=mix(.28,1.0,probe.x);
  float enclosure=mix(.55,1.0,probe.y);
  float elevated=smoothstep(-.12,1.7,vLxWorld.y);
  vec3 skyFill=uUltraSky*(.034+.064*skyFacing)*openSky;
  vec3 bounce=uUltraGround*(.026+.047*(1.0-skyFacing))*enclosure;
  vec3 sunBounce=uUltraSunInk*(.018+.024*max(dot(lxN,uUltraSun),0.0))*probe.x;
  reflectedLight.indirectDiffuse*=mix(.79,1.12,elevated)*mix(openSky,enclosure,.42);
  reflectedLight.indirectDiffuse+=(skyFill+bounce+sunBounce)*diffuseColor.rgb;
  reflectedLight.indirectSpecular+=mix(uUltraGround,uUltraSky,.5+.5*skyReflection)*
   (.013+.066*horizon)*(1.0-.66*roughnessFactor)*openSky;
 }
`;
// An analytic diffuse sky replaces the filtered cube lookup on arena
// surfaces. Keep the cube lookup for glossy reflections and studio previews.
const arenaEnvironmentChunk=THREE.ShaderChunk.lights_fragment_maps
 .replace('iblIrradiance += getLightProbeIndirectIrradiance( geometry, maxMipLevel );',`
  if(uUltra>.5){
   float skyFacing=clamp(dot(geometry.normal,viewMatrix[1].xyz)*.5+.5,0.0,1.0);
   iblIrradiance+=PI*envMapIntensity*mix(uUltraGround*.10,uUltraSky*.24,skyFacing);
  }else iblIrradiance+=getLightProbeIndirectIrradiance(geometry,maxMipLevel);
 `)
 .replace('radiance += getLightProbeIndirectRadiance( geometry.viewDir, geometry.normal, material.specularRoughness, maxMipLevel );',`
  if(uUltra>.5&&material.specularRoughness>.62&&metalnessFactor<.18){
   vec3 reflected=reflect(-geometry.viewDir,geometry.normal);
   float skyFacing=clamp(dot(reflected,viewMatrix[1].xyz)*.5+.5,0.0,1.0);
   radiance+=envMapIntensity*mix(uUltraGround*.11,uUltraSky*.31,skyFacing);
  }else radiance+=getLightProbeIndirectRadiance(geometry.viewDir,geometry.normal,material.specularRoughness,maxMipLevel);
 `);
LX.patch=function(material,flags={}){
 const key='lx'+(flags.macro?'m':'')+(flags.sway?'s':'')+(flags.packed?'p':'');
 material.userData.lxFl=flags;
 material.customProgramCacheKey=()=>LX.patchOff?'lx0':key;
 material.onBeforeCompile=function(shader,renderer){
  if(LX.patchOff)return;
  LX.localLights(shader);
  Object.assign(shader.uniforms,{uLxT:LX.U.time,uLxFH:LX.U.fogH,uLxFD:LX.U.fogD,uLxFA:LX.U.fogA,uLxWind:LX.U.wind,
   uUltra:renderer===R?ultraLighting.enabled:studioLighting,
   uUltraSun:ultraLighting.sun,uUltraSky:ultraLighting.sky,uUltraGround:ultraLighting.ground,
   uUltraVolume:ultraLighting.volume,uUltraSunInk:ultraLighting.sunInk,
   uUltraProbes:ultraLighting.probeMap,uUltraProbeStrength:ultraLighting.probeStrength,uUltraProbeSpan:ultraLighting.probeSpan});
  let vertex='varying vec3 vLxWorld;\nuniform float uLxT;\nuniform float uLxWind;\n'+shader.vertexShader;
  if(flags.sway)vertex=vertex.replace('#include <begin_vertex>','#include <begin_vertex>\n'+LX.SWAY);
  shader.vertexShader=vertex.replace('#include <project_vertex>',`
   vec4 lxWorldPosition=vec4(transformed,1.0);
   #ifdef USE_INSTANCING
    lxWorldPosition=instanceMatrix*lxWorldPosition;
   #endif
   vLxWorld=(modelMatrix*lxWorldPosition).xyz;
   #include <project_vertex>
  `);
  let fragment='varying vec3 vLxWorld;\nuniform float uLxFH;\nuniform float uLxFD;\nuniform float uLxFA;\n'+
   'uniform float uUltra;\nuniform vec3 uUltraSun;\nuniform vec3 uUltraSky;\nuniform vec3 uUltraGround;\n'+
   'uniform float uUltraVolume;\nuniform vec3 uUltraSunInk;\nuniform sampler2D uUltraProbes;\nuniform float uUltraProbeStrength;\nuniform float uUltraProbeSpan;\n'+shader.fragmentShader;
  fragment=fragment.replace('#include <lights_fragment_maps>',arenaEnvironmentChunk)
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+ultraLightResolve);
  if(flags.macro){
   shader.uniforms.uLxNoise={value:LX.noiseTexture()};
   fragment=LX.NOISE+fragment.replace('#include <map_fragment>','#include <map_fragment>\n'+LX.MACRO);
  }
  if(flags.packed){
   fragment=fragment.replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=roughness;
    #ifdef USE_NORMALMAP
     vec4 lxSurface=texture2D(normalMap,vUv);
     roughnessFactor*=lxSurface.a;
    #endif
   `).replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replace(
    /texture2D\( normalMap, vUv \)/g,'lxSurface'));
  }
  shader.fragmentShader=fragment.replace('#include <fog_fragment>',LX.FOGC);
 };
 return material;
};
/* ---------- material upgrade ---------- */
LX.OK=['color','map','emissive','emissiveMap','emissiveIntensity','transparent','opacity','side','fog','vertexColors','flatShading','wireframe','alphaTest','depthWrite','depthTest','visible','blending','normalMap','roughnessMap','metalnessMap','envMap','envMapIntensity','roughness','metalness','normalScale','aoMap','alphaMap','premultipliedAlpha','polygonOffset','polygonOffsetFactor','polygonOffsetUnits','name','toneMapped','dithering'];
LX.classify=function(col,ctx){const c=new THREE.Color(col),h=c.getHSL({}),L=h.l,S=h.s,H=h.h;
 if(ctx=='gun'){
  if(L<.24&&S<.4)return[.46,.5];               /* black polymer and parkerized steel */
  if(S<.24)return[L>.6?.26:.34,.88];           /* bare steel and aluminium */
  if(H>.08&&H<.16&&S>.4&&L>.4)return[.26,.95];  /* brass and gold */
  if(H<.1&&H>.03&&S>.3&&L<.45)return[.58,0];    /* wood */
  if(S>.35)return[.5,.15];                       /* painted metal, tinted polymer */
  return[.55,.35]}
 if(ctx=='char'){if(H>.0&&H<.1&&S>.18&&S<.65&&L>.42)return[.5,0];return[.84,0]}
 return[.78,.03]};
LX.upg=function(p,ph){p=p||{};const o={};for(const k in p)if(LX.OK.includes(k)&&p[k]!==undefined)o[k]=p[k];
 const col=p.color==null?0xffffff:p.color,cam=!!(p.map&&p.map.image&&p.map.image.width===64),cl=cam?[.46,.34]:LX.classify(col,LX.ctx);
 o.roughness=o.roughness!=null?o.roughness:ph&&p.shininess!=null?Math.max(.18,1-Math.min(p.shininess,120)/130):cl[0];o.metalness=o.metalness!=null?o.metalness:cl[1];
 const m=new THREE.MeshStandardMaterial(o);m.envMapIntensity=cam||LX.ctx=='gun'?1.3:LX.ctx=='char'?.55:.65;
 if(p.emissive!=null&&p.emissiveIntensity==null)m.emissiveIntensity=1.15;
 if(m.userData===undefined)m.userData={};return LX.patch(m,{macro:!!p.map&&!LX.ctx})};
const nativeLambertMaterial=THREE.MeshLambertMaterial;
if(LX.pbr){LX.Lambert0=nativeLambertMaterial;
 THREE.MeshLambertMaterial=function(p){return LX.upg(p,0)};THREE.MeshLambertMaterial.prototype=THREE.MeshStandardMaterial.prototype;
 THREE.MeshPhongMaterial=function(p){return LX.upg(p,1)};THREE.MeshPhongMaterial.prototype=THREE.MeshStandardMaterial.prototype}
/* run fn with a material context so guns get metal, people get cloth and skin */
LX.within=function(ctx,fn){return function(){const o=LX.ctx;LX.ctx=ctx;try{return fn.apply(this,arguments)}finally{LX.ctx=o}}};
/* ---------- rounded boxes for the shared unit cube ---------- */
LX.rb=function(sx,sy,sz,r){const ax=Math.abs(sx),ay=Math.abs(sy),az=Math.abs(sz);r=Math.min(r,.49*Math.min(ax,ay,az));
 const key=[sx,sy,sz,r].map(v=>v.toFixed(3)).join(','),c=LX.rbc[key];if(c)return c;
 const SEG=r<.02?2:3,g=new THREE.BoxGeometry(1,1,1,SEG,SEG,SEG),ps=g.attributes.position,nr=g.attributes.normal,hs=.5/SEG,rx=r/ax,ry=r/ay,rz=r/az,v=new THREE.Vector3(),n=new THREE.Vector3();
 for(let i=0;i<ps.count;i++){v.set(ps.getX(i),ps.getY(i),ps.getZ(i));n.copy(v);n.x-=Math.sign(n.x)*hs;n.y-=Math.sign(n.y)*hs;n.z-=Math.sign(n.z)*hs;n.normalize();
  ps.setXYZ(i,(.5-rx)*Math.sign(v.x)+n.x*rx,(.5-ry)*Math.sign(v.y)+n.y*ry,(.5-rz)*Math.sign(v.z)+n.z*rz);
  n.set(n.x*sx,n.y*sy,n.z*sz).normalize();nr.setXYZ(i,n.x,n.y,n.z)}
 ps.needsUpdate=true;nr.needsUpdate=true;if(Object.keys(LX.rbc).length>900)LX.rbc={};return LX.rbc[key]=g};
LX.bevel=function(root){if(!LX.pbr||!root||typeof bg=='undefined')return root;
 root.traverse(o=>{if(!o.isMesh||o.geometry!==bg||(o.userData&&o.userData.lxB))return;const s=o.scale,m=Math.min(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z));if(m<.014)return;o.geometry=LX.rb(s.x,s.y,s.z,Math.min(.02,.2*m));o.userData.lxB=1});return root};
/* ---------- procedural PBR textures ---------- */
LX.TT={};
LX.tex=function(kind){if(LX.TT[kind])return LX.TT[kind];const N=LX.q=='low'?128:256,t0=performance.now();
 let sd=kind.length*7919+11;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647,perm=new Uint8Array(256);for(let i=0;i<256;i++)perm[i]=i;for(let i=255;i>0;i--){const j=(rnd()*(i+1))|0,t=perm[i];perm[i]=perm[j];perm[j]=t}
 const hs=(x,y,px,py)=>perm[(perm[(((x%px)+px)%px)&255]+((((y%py)+py)%py)&255))&255]/255;
 /* tileable value noise: u,v in 0..1 repeat after one tile, px/py are the lattice cells per tile */
 const nz=(u,v,px,py)=>{const x=u*px,y=v*py,ix=Math.floor(x),iy=Math.floor(y);let fx=x-ix,fy=y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);const a=hs(ix,iy,px,py),b=hs(ix+1,iy,px,py),c=hs(ix,iy+1,px,py),d=hs(ix+1,iy+1,px,py);return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy};
 const fb=(u,v,p,o,py)=>{let s=0,a=.5,q=p,qy=py||p,t=0;for(let i=0;i<(o||4);i++){s+=a*nz(u,v,q,qy);t+=a;a*=.5;q*=2;qy*=2}return s/t};
 const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 const H=new Float32Array(N*N),A=new Uint8ClampedArray(N*N*4),Rg=new Float32Array(N*N),CR=new Float32Array(N*N);
 const crack=(n,len)=>{for(let k=0;k<n;k++){let x=rnd()*N,y=rnd()*N,a=rnd()*6.28;for(let i=0;i<len;i++){a+=(rnd()-.5)*.7;x+=Math.cos(a)*1.3;y+=Math.sin(a)*1.3;const px=((x|0)%N+N)%N,py=((y|0)%N+N)%N;CR[py*N+px]=1;if(i%3==0){CR[((py+1)%N)*N+px]=.5}}}};
 const o={h:0,a:180,r:.8,nrm:1.2};
 const G={
  brick:(u,v,x,y)=>{const R=12,C=5,r=Math.floor(v*R),cu=(((u*C+(r%2?.5:0))%1)+1)%1,cv=(v*R)%1,ci=Math.floor(u*C+(r%2?.5:0)),d=Math.min(Math.min(cu,1-cu)*N/C,Math.min(cv,1-cv)*N/R),face=sm(2.2,5.2,d),rb=hs(ci+7,r+3,256,256),n=fb(u,v,6,4),p=nz(u,v,128,128),soot=fb(u,v,3,2);
   o.h=face*.78+n*.12+p*.07*face;o.a=face?(130+rb*85)*(.86+.28*n)*(.82+.3*soot)-p*18:104+p*46;o.a=o.a*face+(104+p*46)*(1-face);o.r=.9-face*.12+n*.06;o.nrm=2.2},
  stucco:(u,v)=>{const n=fb(u,v,5,5),g=fb(u,v,48,3),st=fb(u*2,v,3,3,1);o.h=.45+.35*n+.2*g;o.a=188+(n-.5)*42+(g-.5)*28-Math.max(0,st-.52)*90;o.r=.88+.08*g;o.nrm=1.2},
  concrete:(u,v,x,y)=>{const n=fb(u,v,6,5),g=nz(u,v,160,160),ag=nz(u,v,40,40),pit=ag>.84?1:0,sx=x%(N/2),sy=y%(N/2),gm=Math.min(Math.min(sx,N/2-1-sx),Math.min(sy,N/2-1-sy)),gr=gm<1.4?1:0,st=fb(u*2,v,3,3,1),tie=(((x%(N/2))-N*.15)**2+((y%(N/2))-N*.15)**2)<4?1:0,c=CR[y*N+x];
   o.h=.55+.2*n+.12*g-pit*.2-gr*.35-tie*.3-c*.35;o.a=172+(n-.5)*34+(g-.5)*30-pit*34-gr*54-tie*50-c*70-Math.max(0,st-.55)*80;o.r=.86+.1*g-c*.1;o.nrm=1.3},
  asphalt:(u,v,x,y)=>{const g=nz(u,v,170,170),ag=nz(u,v,70,70),sp=ag>.86?1:0,n=fb(u,v,4,4),st=fb(u,v,4,3),c=CR[y*N+x];
   o.h=.5+.25*g+sp*.2+.1*n-c*.35;o.a=134+(g-.5)*60+sp*80+(n-.5)*30-c*64-sm(.58,.7,st)*34;o.r=.9-sm(.58,.7,st)*.38-sp*.1;o.nrm=1.5},
  grass:(u,v)=>{const cl=fb(u,v,5,4),b=nz(u,v,230,38),b2=nz(u,v,160,30),dirt=sm(.62,.74,fb(u,v,3,3));o.h=b*.5+b2*.3+cl*.2;o.a=(112+cl*76+(b-.5)*80+(b2-.5)*40)*(1-dirt*.3);o.r=.92;o.nrm=.9},
  plank:(u,v,x,y)=>{const P=8,r=Math.floor(v*P),pv=(v*P)%1,rb=hs(r+9,3,256,256),gap=Math.min(pv,1-pv)*N/P<1.3?1:0,gr=nz(u+rb,v,3,100)*.6+nz(u*2+rb,v,5,60)*.4,seam=Math.abs(((u+rb*.97)%1)-.5)<.004?1:0,kn=Math.hypot(((u*3+rb*5)%1)-.5,(pv-.5)*P*.35)<.1?1:0,nail=(Math.abs(((u+rb*.97)%1)-.04)*N<2.5&&Math.abs(pv-.5)*N/P<5)?1:0;
   o.h=(1-gap)*(.6+gr*.25-seam*.2-kn*.1)+nail*.1;o.a=(gap||seam)?64:(122+rb*92)*(.78+.4*gr)-kn*50+nail*40;o.r=.78+.12*gr;o.nrm=1.4},
  shingle:(u,v,x,y)=>{const R=8,r=Math.floor(v*R),cu=(((u*5+(r%2?.5:0))%1)+1)%1,cv=(v*R)%1,ci=Math.floor(u*5+(r%2?.5:0)),rb=hs(ci+5,r+1,256,256),gx=Math.min(cu,1-cu)*N/5<1.4?1:0,g=nz(u,v,150,150);
   o.h=.25+.7*cv-gx*.3+g*.05;o.a=(118+rb*90)*(.7+.3*cv)*(gx?.5:1)+(g-.5)*30;o.r=.9;o.nrm=2},
  tile:(u,v,x,y)=>{const T=4,cu=(u*T)%1,cv=(v*T)%1,d=Math.min(Math.min(cu,1-cu),Math.min(cv,1-cv))*N/T,face=sm(1.4,3.4,d),ti=Math.floor(u*T)+Math.floor(v*T)*7,rb=hs(ti+3,ti+5,256,256),g=fb(u,v,10,3),c=CR[y*N+x];
   o.h=face*.85+g*.05-c*.2;o.a=face?(186+rb*54)*(.94+.1*g)-c*60:100;o.r=face?.26+g*.18+c*.3:.92;o.nrm=1.1},
  metal:(u,v,x,y)=>{const br=nz(u,v,6,220),n=fb(u,v,5,3),seam=Math.min(((v*2)%1),1-((v*2)%1))*N/2<1.2||Math.min(((u*2)%1),1-((u*2)%1))*N/2<1.2?1:0,rx=((x%(N/8))-N/16),ry=(((y+N/4)%(N/2))-N/4),riv=(Math.abs(rx)<2.4&&Math.abs(Math.abs(ry)-N/4+3)<2.4)?1:0;
   o.h=.55+br*.1+n*.05-seam*.3+riv*.25;o.a=(176+(br-.5)*54+(n-.5)*30)*(seam?.6:1)+riv*30;o.r=.34+br*.2+n*.12;o.nrm=.8},
  sand:(u,v)=>{const w=fb(u,v,3,3),rip=Math.sin((v*14+w*3)*6.283)*.5+.5,g=nz(u,v,210,210);o.h=rip*.5+g*.15+w*.1;o.a=190+(rip-.5)*22+(g-.5)*30+(w-.5)*20;o.r=.95;o.nrm=.8},
  regolith:(u,v)=>{
   const ash=fb(u,v,5,5),grit=nz(u,v,139,139),chips=nz(u,v,46,46);
   const rock=sm(.73,.95,chips)*(.45+.55*nz(u,v,93,93));
   o.h=.25+ash*.22+grit*.12+rock*.48;
   o.a=144+(ash-.5)*83+(grit-.5)*47-rock*32;
   o.r=.96;o.nrm=1.38;
  },
  rust:(u,v)=>{const rib=Math.sin(u*22*6.283)*.5+.5,rs=fb(u,v,5,5),ru=sm(.5,.63,rs),stv=nz(u,v,70,3),g=nz(u,v,130,130);o.h=rib*.55+ru*.1+g*.06;o.a=(188-ru*78)*(.88+.2*stv)+(g-.5)*22;o.r=.34+ru*.58;o.nrm=1.5},
  cobble:(u,v,x,y)=>{const K=8,gx=u*K,gy=v*K,ix=Math.floor(gx),iy=Math.floor(gy);let d1=9,d2=9,id=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const cx=ix+i,cy=iy+j,hx=hs(cx,cy,256,256),hy=hs(cx+31,cy+17,256,256),dx=cx+.5+(hx-.5)*.55-gx,dy=cy+.5+(hy-.5)*.55-gy,d=Math.hypot(dx,dy);if(d<d1){d2=d1;d1=d;id=hx*7+hy}else if(d<d2)d2=d}
   const e=d2-d1,f=sm(.02,.2,e),g=nz(u,v,120,120),rb=id%1;o.h=f*(.7+.25*(.5-d1))+g*.06;o.a=f?(138+rb*84)*(.9+.2*g):70;o.r=.9-f*.1;o.nrm=2.4},
  def:(u,v)=>{const n=fb(u,v,6,4);o.h=n;o.a=186+(n-.5)*60;o.r=.8;o.nrm=1}};
 const gen=G[kind]||G.def;if(kind=='concrete'||kind=='asphalt'||kind=='tile')crack(kind=='tile'?3:kind=='asphalt'?5:4,kind=='tile'?60:90);
 // Keep the map's paint color while revealing the substrate in mortar, oxidation and exposed aggregate.
 const mineral=kind==='brick'||kind==='cobble',oxidized=kind==='rust',organic=kind==='grass'||kind==='plank';
 let nrm=1;for(let y=0;y<N;y++)for(let x=0;x<N;x++){gen(x/N,y/N,x,y);const i=y*N+x,a=Math.max(0,Math.min(255,o.a));H[i]=o.h;Rg[i]=o.r;A[i*4]=A[i*4+1]=A[i*4+2]=a;if(LX.q==='high'&&(mineral||oxidized||organic)){
   const grain=hs(x>>2,y>>2,64,64)-.5;
   const wear=oxidized?sm(.51,.85,o.r):mineral?sm(.18,.75,o.h):sm(.25,.70,o.h);
   A[i*4]=a*(1+(oxidized?.34:.09)*wear+.035*grain);
   A[i*4+1]=a*(1+(organic?.035:-.035)*wear);
   A[i*4+2]=a*(1-(oxidized?.37:.12)*wear);
  }
  A[i*4+3]=255;nrm=o.nrm}
 const mk=(w)=>{const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d'),im=g.createImageData(N,N);im.data.set(w);g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,(typeof R!='undefined'&&R.capabilities&&R.capabilities.getMaxAnisotropy?R.capabilities.getMaxAnisotropy():4));return t};
 if(!LX.pbr)return LX.TT[kind]={map:mk(A),ms:performance.now()-t0};
 const NM=new Uint8Array(N*N*4);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,xl=y*N+((x+N-1)%N),xr=y*N+((x+1)%N),yu=((y+N-1)%N)*N+x,yd=((y+1)%N)*N+x,dx=(H[xr]-H[xl])*.5*N/16*nrm,dy=(H[yu]-H[yd])*.5*N/16*nrm,l=Math.hypot(dx,dy,1);
  NM[i*4]=Math.round((-dx/l*.5+.5)*255);
  NM[i*4+1]=Math.round((-dy/l*.5+.5)*255);
  NM[i*4+2]=Math.round((1/l*.5+.5)*255);
  NM[i*4+3]=Math.round(Math.max(0,Math.min(255,Rg[i]*255)));
 }
 const map=mk(A),normalMap=new THREE.DataTexture(NM,N,N);
 normalMap.wrapS=normalMap.wrapT=THREE.RepeatWrapping;
 normalMap.magFilter=THREE.LinearFilter;
 normalMap.minFilter=THREE.LinearMipmapLinearFilter;
 normalMap.generateMipmaps=true;
 normalMap.flipY=true;
 normalMap.anisotropy=map.anisotropy;
 normalMap.needsUpdate=true;
 return LX.TT[kind]={map,normalMap,ms:performance.now()-t0};
};
/* A copy with a different repeat for the ground. The owning map releases both copies. */
LX.texRep=function(kind,rx,ry){const b=LX.tex(kind),o={};for(const k of['map','normalMap']){const t=b[k].clone();t.needsUpdate=true;t.repeat.set(rx,ry);o[k]=t}return o};
/* ---------- the post-processing pipeline ---------- */
LX.GL={};
LX.GL.vs='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
// Prefilter the HDR highlights directly into level zero of the bloom pyramid.
const bloomPrefilter=`uniform sampler2D tScene;uniform vec2 uTexel;uniform float uThreshold;
vec3 highlight(vec2 uv){
 vec3 rgb=clamp(texture2D(tScene,uv).rgb,0.0,12.0);
 float peak=max(rgb.r,max(rgb.g,rgb.b));
 float shoulder=clamp((peak-uThreshold+.35)/.7,0.0,1.0);
 return rgb*(max(peak-uThreshold,.35*shoulder*shoulder)/max(peak,.0001));
}
vec3 filterBloom(){
 vec2 radius=uTexel*1.15;
 vec3 corners=highlight(vUv+radius)+highlight(vUv-radius)
  +highlight(vUv+vec2(radius.x,-radius.y))+highlight(vUv+vec2(-radius.x,radius.y));
 return highlight(vUv)*.4+corners*.15;
}`;
LX.GL.rays=`
uniform highp sampler2D tDepth;
uniform sampler2D tScene;
uniform vec2 uSun;
uniform float maskSky,uDens,uDecay,uThr;
varying vec2 vUv;
void main(){
 vec2 stepUV=(uSun-vUv)*uDens/12.0;
 float jitter=fract(dot(floor(gl_FragCoord.xy),vec2(.25,.75)));
 vec2 uv=vUv+stepUV*jitter;
 float weight=1.0;
 vec3 scattered=vec3(0.0);
 for(int i=0;i<12;i++){
  uv+=stepUV;
  if(maskSky<.5||texture2D(tDepth,uv).r>.999995){
   vec3 source=texture2D(tScene,uv).rgb;
   float luma=dot(source,vec3(.2126,.7152,.0722));
   scattered+=min(source,vec3(3.0))*smoothstep(uThr,uThr+.35,luma)*weight;
  }
  weight*=uDecay;
 }
 gl_FragColor=vec4(scattered*.14,1.0);
}`;
// Screen-space ambient occlusion in view-space metres. Estimate the local tangent plane
// from the nearer neighbour on each axis so silhouettes do not produce black outlines.
const contactFilter=`uniform highp sampler2D tDepth;uniform vec4 depthProjection;
uniform vec4 xyProjection;
uniform vec2 pixel;uniform float focal;varying vec2 vUv;
vec2 depthAt(ivec2 cell,ivec2 last){
 float depth=texelFetch(tDepth,clamp(cell,ivec2(0),last),0).r*2.0-1.0;
 float reciprocal=1.0/(depthProjection.x*depth+depthProjection.y);
 return vec2((depthProjection.z*depth+depthProjection.w)*reciprocal,reciprocal);
}
vec3 positionAt(ivec2 cell,ivec2 last){
 vec2 depth=depthAt(cell,last);
 vec2 ndc=(vec2(cell)+.5)*pixel*2.0-1.0;
 return vec3((ndc*xyProjection.xy+xyProjection.zw)*depth.y,depth.x);
}
float filterContact(){
 ivec2 size=textureSize(tDepth,0),last=size-ivec2(1);
 vec2 screen=vUv*vec2(size);
 ivec2 center=ivec2(screen);
 vec3 p=positionAt(center,last);
 vec3 dx=dFdx(p),dy=dFdy(p);
 if(-p.z>65.0)return 1.0;
 // Adjacent fragments already have their view-space positions on smooth surfaces.
 // At silhouettes, choose the nearest one-sided gradient to avoid a dark outline.
 float edge=max(.025,-p.z*.003);
 if(abs(dx.z)>edge||abs(dy.z)>edge){
  vec3 l=p-positionAt(center-ivec2(1,0),last),r=positionAt(center+ivec2(1,0),last)-p;
  vec3 b=p-positionAt(center-ivec2(0,1),last),t=positionAt(center+ivec2(0,1),last)-p;
  dx=abs(l.z)<abs(r.z)?l:r;dy=abs(b.z)<abs(t.z)?b:t;
 }
 vec3 n=cross(dx,dy);
 n*=inversesqrt(max(dot(n,n),1e-18));
 float blocked=0.0;
 float radius=min(100.0,focal*.95/max(.35,-p.z));
 const vec2 spiral[12]=vec2[12](
  ${Array.from({length:12},(_,i)=>{const t=i+.5,a=t*2.39996,r=Math.sqrt(t/12);return 'vec2('+ (r*Math.cos(a)).toFixed(8)+','+(r*Math.sin(a)).toFixed(8)+')'}).join(', ')});
 for(int i=0;i<12;i++){
  ivec2 cell=ivec2(clamp(screen+radius*spiral[i],vec2(1.0),vec2(last)));
  vec2 depth=depthAt(cell,last);
  float dz=depth.x-p.z;
  if(abs(dz)>=1.1)continue;
  vec2 ndc=(vec2(cell)+.5)*pixel*2.0-1.0;
  vec3 delta=vec3((ndc*xyProjection.xy+xyProjection.zw)*depth.y-p.xy,dz);
  float distanceSquared=dot(delta,delta);
  if(distanceSquared>=1.21)continue;
  float distanceToSample=sqrt(distanceSquared);
  blocked+=max(0.0,dot(n,delta)/max(.012,distanceToSample)-.09)*(1.0-smoothstep(.09,1.1,distanceToSample));
 }
 return clamp(1.0-blocked*.22,.47,1.0);
}`;
LX.GL.prefilter='varying vec2 vUv;\n'+bloomPrefilter+'\nvoid main(){gl_FragColor=vec4(filterBloom()*.25,1.0);}';
LX.GL.depthPrefilter=contactFilter+bloomPrefilter+
 '\nvoid main(){gl_FragColor=vec4(filterBloom()*.25,filterContact());}';
LX.GL.comp=`
uniform sampler2D tScene,tBloom,tRays;
uniform vec2 uRes;
uniform float uTime,uExp,uBloom,uRay,uVig,uGrain,uCA,uSpeed,uDmg,uHeal,uFlash,uPulse,uSat,uCon;
uniform vec3 uRayCol,uTintS,uTintH;
varying vec2 vUv;
const vec3 luminanceWeights=vec3(.2126,.7152,.0722);
float luminance(vec3 rgb){return dot(rgb,luminanceWeights);}
float grain(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}
float lightness(vec3 rgb){float y=luminance(rgb);return y/(1.0+y);}
vec3 resolveEdge(vec3 center,vec2 uv){
 vec2 pixel=1.0/uRes;
 vec3 left=texture2D(tScene,uv-vec2(pixel.x,0.0)).rgb;
 vec3 right=texture2D(tScene,uv+vec2(pixel.x,0.0)).rgb;
 vec3 bottom=texture2D(tScene,uv-vec2(0.0,pixel.y)).rgb;
 vec3 top=texture2D(tScene,uv+vec2(0.0,pixel.y)).rgb;
 float mid=lightness(center),l=lightness(left),r=lightness(right),b=lightness(bottom),t=lightness(top);
 float lo=min(mid,min(min(l,r),min(b,t))),hi=max(mid,max(max(l,r),max(b,t)));
 float contrast=hi-lo;
 if(contrast<max(.035,hi*.12))return max(vec3(0.0),center+.095*(center-(left+right+top+bottom)*.25));
 float acrossX=abs(l-r),acrossY=abs(b-t);
 vec2 normal=vec2(r-l,t-b);
 if(max(acrossX,acrossY)<contrast*.2)return mix(center,(left+right+top+bottom)*.25,.16);
 normal*=inversesqrt(max(dot(normal,normal),1e-6));
 float subpixel=abs((l+r+b+t)*.25-mid)/max(contrast,.001);
 vec3 nearEdge=texture2D(tScene,uv+normal*pixel*.47).rgb;
 vec3 farEdge=texture2D(tScene,uv-normal*pixel*.47).rgb;
 return mix(center,(nearEdge+farEdge)*.5,.42+.5*smoothstep(.1,.65,subpixel));
}
vec3 filmic(vec3 rgb){
 float y=luminance(rgb);
 vec3 toe=rgb*(.90+.10*smoothstep(0.0,.16,y));
 vec3 grade=clamp((toe*(2.32*toe+.055))/(toe*(2.18*toe+.55)+.145),0.0,1.0);
 float peak=max(rgb.r,max(rgb.g,rgb.b));
 return mix(grade,vec3(luminance(grade)),.22*smoothstep(1.0,4.0,peak));
}
void main(){
 vec2 uv=vUv,centered=uv-.5;
 float radius=length(centered);
 vec3 center=texture2D(tScene,uv).rgb;
 vec3 col=resolveEdge(center,uv);
 if(uSpeed>.002){
  vec2 motion=centered*uSpeed*.112;
  vec3 streak=texture2D(tScene,uv-motion*.30).rgb+texture2D(tScene,uv-motion*.65).rgb
   +texture2D(tScene,uv-motion).rgb;
  col=(col+streak)*.25;
 }
 if(uCA!=0.0){
  vec2 offset=centered*uCA*(.25+radius*radius*2.0);
  col+=vec3(texture2D(tScene,uv+offset).r-center.r,0.0,texture2D(tScene,uv-offset).b-center.b);
 }
 #ifdef BLOOM_MIPS
  vec4 local=textureLod(tBloom,uv,0.0);
  vec3 bloom=local.rgb*.68+textureLod(tBloom,uv,1.55).rgb*.8+textureLod(tBloom,uv,3.8).rgb*.95;
  col*=mix(1.0,local.a,.83);
 #else
  vec4 local=texture2D(tBloom,uv);
  vec2 spread=5.0/uRes;
  vec3 bloom=local.rgb*1.4+(texture2D(tBloom,uv+spread).rgb+texture2D(tBloom,uv-spread).rgb)*.38;
  col*=mix(1.0,local.a,.83);
 #endif
 col+=bloom*(4.0*uBloom);
 if(uRay>0.0)col+=texture2D(tRays,uv).rgb*uRay*uRayCol;
 col=(max(col,vec3(0.0))+vec3(1.0,.97,.9)*uFlash)*uExp;
 float y=luminance(col);
 col=mix(vec3(y),col,uSat);
 col=(col-.18)*uCon+.18;
 vec3 tint=mix(uTintS,uTintH,smoothstep(.10,.95,y));
 col=filmic(max(vec3(0.0),col*(1.0+tint*.62)+tint*.018));
 col*=1.0-uVig*smoothstep(.23,.79,radius*(1.0+uPulse));
 col=mix(col,col*vec3(1.0,.34,.3),uDmg*smoothstep(.15,.75,radius*1.4));
 col+=vec3(.02,.1,.05)*uHeal*smoothstep(.2,.8,radius);
 col+=(grain(gl_FragCoord.xy+fract(uTime)*91.7)-.5)*(uGrain+1.0/255.0);
 gl_FragColor=vec4(col,1.0);
}`;
LX.initPost=function(){if(LX.inited||typeof R=='undefined')return;LX.inited=true;
 try{
  const gl2=R.capabilities.isWebGL2;
  LX.hdr=!!(gl2&&R.extensions.has('EXT_color_buffer_float'));
  const shader=(fragment,uniforms,defines={})=>new THREE.ShaderMaterial({
   defines,uniforms,vertexShader:LX.GL.vs,fragmentShader:fragment,depthTest:false,depthWrite:false
  });
  const T=()=>({value:null}),V2=()=>({value:new THREE.Vector2()}),F=value=>({value}),V3=()=>({value:new THREE.Vector3()});
  const highlights={tScene:T(),uTexel:V2(),uThreshold:F(.8)};
  LX.mPrefilter=shader(LX.GL.prefilter,highlights);
  if(gl2)LX.mDepthPrefilter=shader(LX.GL.depthPrefilter,{
   ...highlights,tDepth:T(),depthProjection:{value:new THREE.Vector4()},xyProjection:{value:new THREE.Vector4()},pixel:V2(),focal:F(1)
  });
  LX.mRays=shader(LX.GL.rays,{tDepth:T(),maskSky:F(0),tScene:T(),uSun:V2(),uDens:F(.95),uDecay:F(.91),uThr:F(.61)});
  LX.mComp=shader(LX.GL.comp,{tScene:T(),tBloom:T(),tRays:T(),uRes:V2(),uTime:F(0),uExp:F(1),uBloom:F(.5),
   uRay:F(0),uVig:F(.24),uGrain:F(.007),uCA:F(0),uSpeed:F(0),uDmg:F(0),uHeal:F(0),uFlash:F(0),uPulse:F(0),
   uSat:F(1.1),uCon:F(1.05),uRayCol:V3(),uTintS:V3(),uTintH:V3()});
  const triangle=new THREE.BufferGeometry();
  triangle.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  triangle.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,2,0,0,2],2));
  LX.quad=new THREE.Mesh(triangle,LX.mComp);LX.quad.frustumCulled=false;LX.qs=new THREE.Scene();LX.qs.add(LX.quad);LX.qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  LX.sunV=new THREE.Vector3();LX.mkRT();addEventListener('resize',()=>{if(LX.rtS)LX.mkRT()})}catch(e){LX.fail('init',e)}};
LX.releasePostTargets=function(){
 for(const target of [LX.rtS,LX.rtBloom,LX.rtR])target?.dispose();
 LX.rtS=LX.rtBloom=LX.rtR=null;
};
LX.mkRT=function(){
 try{
  const size=R.getDrawingBufferSize(new THREE.Vector2());
  const w=Math.max(2,size.x),h=Math.max(2,size.y);
  const target=(width,height,depth,type)=>new THREE.WebGLRenderTarget(width,height,{
   minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type,
   depthBuffer:depth,stencilBuffer:false
  });
  LX.releasePostTargets();
  const sceneType=LX.hdr?THREE.HalfFloatType:THREE.UnsignedByteType;
  // The main pass is native resolution and single-sampled. Resolve visible
  // edges during grading to avoid a full-screen color and depth blit.
  LX.rtS=target(w,h,true,sceneType);
  if(LX.mDepthPrefilter&&!LX.contactFailed)LX.rtS.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
  // Bloom is stored scaled in RGBA8 and decoded during grading, so generating
  // mipmaps never depends on half-float texture filtering support.
  LX.rtBloom=target(Math.max(2,w>>1),Math.max(2,h>>1),false,THREE.UnsignedByteType);
  const useMips=R.capabilities.isWebGL2&&!LX.bloomMipsFailed;
  if(useMips){
   LX.rtBloom.texture.generateMipmaps=true;
   LX.rtBloom.texture.minFilter=THREE.LinearMipmapLinearFilter;
   LX.mComp.defines.BLOOM_MIPS=1;
  }else delete LX.mComp.defines.BLOOM_MIPS;
  LX.mComp.needsUpdate=true;
  LX.rtR=target(Math.max(2,w>>2),Math.max(2,h>>2),false,THREE.UnsignedByteType);
  LX.sw=w;LX.sh=h;
  LX.mComp.uniforms.uRes.value.set(w,h);
  LX.checkTargets=true;
 }catch(e){LX.fail('targets',e)}
};
LX.fail=function(why,e){LX.postDead=true;LX.postOn=false;ultraLighting.enabled.value=0;LX.releasePostTargets();LX.applyBrightness();try{console.warn('LUMEN post-processing disabled ('+why+')',e||'')}catch(x){}};
LX.active=function(){return LX.postOn&&!LX.postDead&&LX.inited&&!(R.xr&&R.xr.isPresenting)};
LX.renderPass=function(material,target){
 LX.quad.material=material;
 R.setRenderTarget(target);
 // A single full-screen triangle overwrites the color target, including along the old diagonal.
 const clear=R.autoClear;
 R.autoClear=false;
 try{R.render(LX.qs,LX.qc)}finally{R.autoClear=clear}
};
/* every frame: scene -> HDR target -> bloom chain -> sun shafts -> grade to the screen */
LX.render=function(sc,cam){
 if(sc===S&&run&&mode==='Zombies')jupiterCullSwarm(zq?.jupiter?.quest?.swarm,cam);
 if(LX.postOn&&!LX.inited)LX.initPost();
 if(LX.active()&&!LX.rtS)LX.mkRT();
 if(!LX.active()){renderWorldColor(sc,cam);LX.frames++;if(LX.checkTargets||LX.frames==4||LX.frames%240==0)LX.verify();return}
 try{const U=LX.mComp.uniforms,fx=LX.fx,m=LX.mp||LX.FXD,qd=LX.renderPass;
  const sceneTarget=LX.rtS;
  R.setRenderTarget(sceneTarget);
  renderWorldColor(sc,cam);
  const filter=sceneTarget.depthTexture?LX.mDepthPrefilter:LX.mPrefilter,values=filter.uniforms;
  values.tScene.value=sceneTarget.texture;
  values.uTexel.value.set(1/LX.sw,1/LX.sh);
  values.uThreshold.value=m.thr||.85;
  if(sceneTarget.depthTexture){
   const inv=cam.projectionMatrixInverse.elements;
   values.tDepth.value=sceneTarget.depthTexture;
   values.depthProjection.value.set(inv[11],inv[15],inv[10],inv[14]);
   values.xyProjection.value.set(inv[0],inv[5],inv[12],inv[13]);
   values.focal.value=LX.sh*cam.projectionMatrix.elements[5]*.5;
   values.pixel.value.set(1/LX.sw,1/LX.sh);
  }
  qd(filter,LX.rtBloom);
  /* sun shafts */
  let ray=0;if(m.ray>0&&typeof skyDir=='function'){const d=skyDir(),v=LX.sunV;v.setFromMatrixPosition(cam.matrixWorld);v.set(v.x+d[0]*100,v.y+d[1]*100,v.z+d[2]*100);v.project(cam);
   if(v.z<1){const e=1-Math.min(1,Math.max(0,(Math.max(Math.abs(v.x),Math.abs(v.y))-.8)/1.2));ray=m.ray*e;if(ray>0){const R_=LX.mRays.uniforms;R_.maskSky.value=sceneTarget.depthTexture?1:0;R_.tDepth.value=sceneTarget.depthTexture||null;R_.uSun.value.set(v.x*.5+.5,v.y*.5+.5);R_.tScene.value=LX.rtS.texture;qd(LX.mRays,LX.rtR)}}}
  U.tScene.value=LX.rtS.texture;U.tBloom.value=LX.rtBloom.texture;U.tRays.value=LX.rtR.texture;U.uTime.value=LX.U.time.value;
  U.uExp.value=m.ex*LX.bright;U.uBloom.value=m.bl*.41*(1+fx.boom*.9+fx.shot*.15);U.uRay.value=ray*(1+fx.flash*.5);U.uVig.value=m.vig+fx.dmg*.12;U.uGrain.value=(m.gr==null?.03:m.gr);
  const fringe=fx.ca*.012+fx.boom*.006+fx.dmg*.004;
  U.uCA.value=fringe*Math.max(LX.sw,LX.sh)>=.05?fringe:0;
  U.uSpeed.value=LX.mblur?Math.min(1,fx.speed+fx.blur):0;U.uDmg.value=Math.min(1,fx.dmg);U.uHeal.value=fx.heal;U.uFlash.value=fx.flash;U.uPulse.value=fx.pulse;U.uSat.value=m.sat*(1-fx.dmg*.2);U.uCon.value=m.con;
  U.uRayCol.value.set(m.rc[0],m.rc[1],m.rc[2]);U.uTintS.value.set(m.ts[0],m.ts[1],m.ts[2]);U.uTintH.value.set(m.th[0],m.th[1],m.th[2]);
  qd(LX.mComp,null);
  LX.frames++;if(LX.checkTargets||LX.frames==4||LX.frames%240==0)LX.verify()}catch(e){R.setRenderTarget(null);LX.fail('render',e);R.render(sc,cam)}};
/* diagnostics: broken shader programs and GL errors switch the offending feature off instead of blanking the game */
LX.verify=function(){
 try{
  const failed=material=>material&&R.properties.get(material).currentProgram?.diagnostics?.runnable===false;
  const terrain=mapG?.userData.terrainLayers;
  const terrainMaterial=terrain&&((LX.q==='low'&&lowMaterials.get(terrain.material))||terrain.material);
  if(failed(terrainMaterial)){
   LX.terrainArrayFailed=true;
   releaseTerrainLayers(mapG,true);
   LX.checkTargets=true;
   return;
  }
  if(LX.active()){
   if(LX.rtS?.depthTexture&&failed(LX.mDepthPrefilter)){
    LX.contactFailed=true;LX.mkRT();return;
   }
   if(failed(LX.mComp)&&!LX.bloomMipsFailed){
    LX.bloomMipsFailed=true;LX.mkRT();return;
   }
   if([LX.mPrefilter,LX.mRays,LX.mComp].some(failed))LX.fail('a lighting shader failed to compile');
  }
  if(!LX.patchOff&&R.info.programs.some(p=>
   (p.name==='MeshStandardMaterial'||p.name==='MeshPhysicalMaterial')&&p.diagnostics?.runnable===false)){
   LX.patchOff=true;LX.refresh();
   console.warn('LUMEN: terrain lighting patch disabled (shader error)');
  }
  if(!LX.checkTargets)return;
  LX.checkTargets=false;
  const gl=R.getContext();
  let framebufferError=false,mipmapError=false;
  for(let i=0,error;i<8&&(error=gl.getError());i++){
   framebufferError||=error===gl.INVALID_FRAMEBUFFER_OPERATION;
   mipmapError||=error===gl.INVALID_OPERATION;
  }
  if(mipmapError&&LX.rtBloom?.texture.generateMipmaps){
   LX.bloomMipsFailed=true;LX.mkRT();return;
  }
  if(framebufferError&&LX.rtS?.depthTexture){
   LX.contactFailed=true;LX.mkRT();return;
  }
  if(framebufferError&&LX.active()&&LX.hdr){
   LX.hdr=false;LX.mkRT();return;
  }
  if(framebufferError&&terrain){
   LX.terrainArrayFailed=true;releaseTerrainLayers(mapG,true);LX.checkTargets=true;return;
  }
  if(framebufferError&&LX.active())LX.fail('framebuffer');
 }catch(e){}
};
LX.refresh=function(){try{S.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];for(const m of ms)if(m.onBeforeCompile&&m.userData&&m.userData.lxFl){m.needsUpdate=true}})}catch(e){}};
/* ---------- per-map look + per-frame bookkeeping ---------- */
LX.setMap=function(name){const f=LX.FX[name]||LX.FXD;LX.mp=Object.assign({},f);LX.mp.gr=name=='Hollow Estate'?.019:.009;LX.U.fogA.value=f.haze;LX.U.fogH.value=f.hz*(f.haze>.4?.7:1);LX.U.fogD.value=.012+f.haze*.014;return LX.mp};
LX.tick=function(dt){LX.U.time.value+=dt;const f=LX.fx,k=n=>Math.exp(-n*dt);f.hit*=k(9);f.boom*=k(2.6);f.shot*=k(16);f.flash*=k(3.4);f.ca*=k(7);f.dmg*=k(2.4);f.heal*=k(2.2);f.pulse*=k(5);f.blur*=k(4)};
LX.setQuality=function(q){LX.q=q;LX.postOn=q=='high'&&!LX.postDead&&!LX.safe;ultraLighting.enabled.value=LX.postOn?1:0;if(!LX.postOn)LX.releasePostTargets();LX.applyBrightness();try{localStorage.setItem('sdrill-gfx',q)}catch(e){}};
/* brightness setting: scales post-processing exposure (or tone-mapping exposure when post-processing is off) */
LX.applyBrightness=function(){
 const toneMapping=!LX.postOn&&Math.abs(LX.bright-1)>.01?THREE.LinearToneMapping:THREE.NoToneMapping;
 if(R.toneMapping!==toneMapping){R.toneMapping=toneMapping;LX.refresh()}
 R.toneMappingExposure=LX.bright;
};
LX.setBright=function(v){v=Math.max(.6,Math.min(1.6,+v||1));LX.bright=v;try{localStorage.setItem('sdrill-bright',v)}catch(e){}
 LX.applyBrightness();
 for(const id of['br','br2']){const e=document.getElementById(id);if(e)e.value=v}};
LX.initBright=function(){for(const id of['br','br2']){const e=document.getElementById(id);if(e){e.value=LX.bright;e.oninput=()=>LX.setBright(e.value)}}if(Math.abs(LX.bright-1)>.01&&!LX.postOn&&typeof R!='undefined')LX.setBright(LX.bright)};
/* ---------- studio lighting for the weapon / camo / item preview renderers ----------
   Those previews run in their own WebGL contexts (a texture cannot be shared between contexts) with only a hemisphere and two directional lights; metal needs something to reflect or it renders black.
   The first time any renderer other than the main one draws a scene, it gets its own prefiltered studio environment (soft boxes over a grey cyclorama). */
LX.studio=function(){const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'#d6e4f4');gr.addColorStop(.45,'#a3b0bf');gr.addColorStop(.52,'#707884');gr.addColorStop(1,'#2e343b');g.fillStyle=gr;g.fillRect(0,0,512,256);
 const box=(x,y,w,h,a)=>{const r=g.createRadialGradient(x,y,0,x,y,Math.max(w,h));r.addColorStop(0,'rgba(255,255,255,'+a+')');r.addColorStop(.6,'rgba(255,255,255,'+a*.5+')');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(x-w,y-h,w*2,h*2)};
 box(150,70,64,32,1);box(380,92,44,26,.8);box(40,104,54,22,.5);return c};
LX.envFor=function(r){LX._ev=LX._ev||new WeakMap();let t=LX._ev.get(r);if(t!==undefined)return t;LX._pmBusy=true;
 try{const pm=new THREE.PMREMGenerator(r),tex=new THREE.CanvasTexture(LX.studio());tex.mapping=THREE.EquirectangularReflectionMapping;const rt=pm.fromEquirectangular(tex);tex.dispose();t=rt.texture}catch(e){t=null;console.warn('LUMEN studio env failed',e)}
 LX._pmBusy=false;LX._ev.set(r,t);return t};
if(LX.pbr&&THREE.WebGLRenderer){const r0=THREE.WebGLRenderer.prototype.render;
 THREE.WebGLRenderer.prototype.render=function(sc,cam){if(!LX._pmBusy&&sc&&sc.isScene&&!sc.environment){let main=false;try{main=this===R}catch(e){main=true}if(!main){const e=LX.envFor(this);if(e)sc.environment=e}}return r0.apply(this,arguments)}}

/* ######## core.js ######## */
/* ===================== data.js ===================== */
var $=q=>document.querySelector(q),V=(x,y,z)=>new THREE.Vector3(x,y,z),cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const hasOwn=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
/* ---------- data ---------- */
var W={AR:{n:'KN-115',d:30,r:.075,m:32,sp:.012,rc:1,pel:1,au:1,rl:2,len:.55,col:0x3a4a52},
SMG:{n:'SMG',d:22,r:.055,m:40,sp:.022,rc:.7,pel:1,au:1,rl:1.8,len:.4,col:0x5a4a40},
BR:{n:'Battle Rifle',d:36,r:.24,m:12,sp:.004,rc:2.5,pel:1,au:0,rl:2.2,len:.65,col:0x2f4a3a},
SG:{n:'Shotgun',d:22,r:.62,m:8,sp:.045,rc:5,pel:10,au:0,rl:2.4,len:.5,col:0x555a62},
MG:{n:'Magnum',d:36,r:.26,m:8,sp:.005,rc:3,pel:1,au:0,rl:1.5,len:.5,col:0x1b2027},
MP:{n:'Machine Pistol',d:24,r:.07,m:24,sp:.03,rc:.6,pel:1,au:1,rl:1.4,len:.25,col:0x3a3a4a},
VA:{n:'Vanguard',d:33,r:.10,m:30,sp:.009,rc:1.34,pel:1,au:1,rl:2.27,len:.72,col:0xa49674},
BP:{n:'Breakwater',d:20,r:.82,m:5,sp:.032,rc:5.1,pel:10,au:0,rl:2.9,len:.73,col:0x475f6e,pumpAction:true},
KTS:{n:'Kestrel',d:13,r:.34,m:8,sp:.052,rc:2.85,pel:9,au:0,rl:3.1,len:.65,col:0x627159},
RD:{n:'Rivet',d:25,r:.066,m:48,sp:.029,rc:.91,pel:1,au:1,rl:3.25,len:.57,col:0x664639},
HC:{n:'Monarch',d:60,r:.36,m:7,sp:.012,rc:4.35,pel:1,au:0,rl:1.95,len:.39,col:0x878e98,sidearm:true},
HCA:{n:'Hand Cannon',d:72,r:.47,m:7,sp:.0085,rc:6.05,pel:1,au:0,rl:2.18,len:.48,col:0xb8c6d3,sidearm:true},
OH:{n:'Outrider',d:94,r:.86,m:1,rs:22,sp:.0019,rc:5.15,pel:1,au:0,rl:1.34,len:.89,col:0xa45f37,singleLoad:true}};
Object.assign(W,{
 SW:{n:'Switchback',d:28,r:.085,m:33,sp:.0085,rc:1.22,pel:1,au:1,rl:2.31,len:.72,col:0x6a6057},
 LT:{n:'Lattice',d:21,r:.061,m:42,sp:.017,rc:.69,pel:1,au:1,rl:2.17,len:.51,col:0x3d6863},
 PD:{n:'Pendulum',d:62,r:.34,m:9,sp:.0024,rc:3.1,pel:1,au:0,rl:2.53,len:.86,col:0x566470}
});
W.TEA={n:'The Brew',d:8,r:.1,m:36,rs:3,sp:.003,rc:.2,pel:1,au:1,rl:2.1,len:.55,col:0xc98a3b,ex:{R:3.2,d:6,imp:0,w:'TEA',c:0xd9953f}};
W.AN={...annihilatorStats};
W.KEY={n:'Keyshooter',d:900,r:.34,m:18,rs:4,sp:.0015,rc:.34,pel:1,au:1,rl:2.15,len:.74,col:0x63dfff,pw:1};
W.ULT={n:'Ultima',d:205,r:.078,m:150,rs:4,sp:.012,rc:.45,pel:1,au:1,rl:2.6,len:1.05,col:0xffb257};
var PRI=['AR','SMG','BR','SG','VA','BP','KTS','RD','OH','SW','LT','PD','SN','TEA'],SEC=['MG','MP','HC','HCA','AN','RL','LO'];
const attachmentCategories=['Optics','Muzzle','Barrel','Underbarrel','Magazine','Grip','Stock','Ammunition','Utility'];
const attachmentForm={
 'Micro Reflex':{slot:'Optics',optic:{zoom:1,reticle:'dot'},shape:'reflex'},
 'Holographic Sight':{slot:'Optics',optic:{zoom:1.15,reticle:'ring'},shape:'holo'},
 '2x Prism Scope':{slot:'Optics',optic:{zoom:2,reticle:'chevron'},shape:'prism',fit:'long'},
 '3x Scout Scope':{slot:'Optics',optic:{zoom:3,reticle:'scout'},shape:'scout',fit:'long'},
 '4x Combat Scope':{slot:'Optics',optic:{zoom:4,reticle:'stadia'},shape:'combat',fit:'long'},
 '6x Marksman Scope':{slot:'Optics',optic:{zoom:6,reticle:'mil'},shape:'marksman',fit:'precision'},
 'Compensator':{slot:'Muzzle',shape:'comp'},
 'Compact Suppressor':{slot:'Muzzle',shape:'suppressor'},
 'Vented Brake':{slot:'Muzzle',shape:'brake'},
 'Flash Hider':{slot:'Muzzle',shape:'flash'},
 'Match Crown':{slot:'Muzzle',shape:'crown'},
 'Long Barrel':{slot:'Barrel',shape:'long'},
 'Quickdraw Grip':{slot:'Underbarrel',shape:'quick',fit:'long'},
 'Vertical Grip':{slot:'Underbarrel',shape:'vertical',fit:'long'},
 'Angled Grip':{slot:'Underbarrel',shape:'angled',fit:'long'},
 'Hand Stop':{slot:'Underbarrel',shape:'stop',fit:'long'},
 'Bipod':{slot:'Underbarrel',shape:'bipod',fit:'precision'},
 'Extended Mag':{slot:'Magazine',shape:'extended'},
 'Fast Mag':{slot:'Magazine',shape:'fast',fit:'box'},
 'Drum Mag':{slot:'Magazine',shape:'drum',fit:'drum'},
 'Low-Profile Mag':{slot:'Magazine',shape:'low',fit:'box'},
 'Fast Hands':{slot:'Grip',shape:'wrap'},
 'Stippled Grip':{slot:'Grip',shape:'stipple'},
 'Padded Stock':{slot:'Stock',shape:'pad',fit:'stock'},
 'Hollow Point':{slot:'Ammunition',shape:'hollow'},
 'Anti-Materiel Rounds':{slot:'Ammunition',shape:'armour'},
 'Match Rounds':{slot:'Ammunition',shape:'match'},
 'Laser Sight':{slot:'Utility',shape:'laser'},
 'Dual Wield':{slot:'Utility',shape:'dual'}
};
const opticSidearms=new Set(['MG','MP','HC','HCA','AN','CT','RG']);
const precisionMounts=new Set(['SN','OH','PD','BR','VA','TRB','MVR','AR','CY','TUR']);
const boxMagazineWeapons=new Set(['AR','MVR','TRB','TUR','BR','VA','SMG','VMP','MP','RG','CT','SN','KTS','RD','SW','LT','PD']);
const drumMagazineWeapons=new Set(['AR','MVR','TRB','TUR','SMG','VMP','RD','SW','LT']);
function attachmentFits(k,a){
 if(!W[k]||W[k].noAttachments||!Object.hasOwn(A,a))return false;
 if(a==='Dual Wield')return k==='SMG';
 if(a==='Extended Mag'&&W[k].singleLoad)return false;
 const form=attachmentForm[a],fit=form?.fit,isLong=!opticSidearms.has(k)&&k!=='DS'&&k!=='TEA';
 if(form?.optic&&(k==='DS'||k==='TEA'||k==='RG'))return false;
 if(fit==='long'||fit==='stock')return isLong;
 if(fit==='precision')return precisionMounts.has(k);
 if(fit==='box')return boxMagazineWeapons.has(k);
 if(fit==='drum')return drumMagazineWeapons.has(k);
 return true;
}
function attachmentsConflict(a,b){
 if(a===b)return true;
 const x=attachmentForm[a]?.slot,y=attachmentForm[b]?.slot;
 if(a==='Dual Wield'||b==='Dual Wield'){
  const other=a==='Dual Wield'?y:x;
  return !!other&&['Optics','Underbarrel','Stock'].includes(other);
 }
 return !!x&&x===y;
}
function fittedAttachments(k,list=[]){
 const fitted=[];
 for(const a of list||[])if(attachmentFits(k,a)&&!fitted.some(b=>attachmentsConflict(a,b)))fitted.push(a);
 return fitted;
}
var A={
 'Extended Mag':{m:1.5,t:'+50% magazine capacity'},
 'Compensator':{rc:.55,t:'−45% recoil'},
 'Laser Sight':{sp:.5,t:'−50% shot spread'},
 'Long Barrel':{d:1.12,t:'+12% damage'},
 'Fast Hands':{rl:.65,t:'35% shorter reload'},
 'Hollow Point':{d:1.18,rc:1.25,t:'+18% damage · +25% recoil'},
 'Quickdraw Grip':{ad:1.9,t:'+90% ADS speed'},
 'Anti-Materiel Rounds':{streakDamage:1.65,t:'+65% damage to killstreaks and Derby trucks'},
 'Micro Reflex':{t:'1× · open red dot'},
 'Holographic Sight':{ad:.95,t:'1.15× · ring and dot · −5% ADS speed'},
 '2x Prism Scope':{ad:.9,t:'2× · illuminated chevron · −10% ADS speed'},
 '3x Scout Scope':{ad:.86,t:'3× · duplex crosshair · −14% ADS speed'},
 '4x Combat Scope':{ad:.80,t:'4× · stadia reticle · −20% ADS speed'},
 '6x Marksman Scope':{ad:.73,t:'6× · mil-dot reticle · −27% ADS speed'},
 'Compact Suppressor':{d:.94,t:'Quieter gunfire · −6% damage'},
 'Vented Brake':{rc:.7,ad:.91,t:'−30% recoil · −9% ADS speed'},
 'Flash Hider':{rc:.87,t:'Reduced muzzle flash · −13% recoil'},
 'Match Crown':{sp:.8,t:'−20% shot spread'},
 'Vertical Grip':{rc:.76,ad:.93,t:'−24% recoil · −7% ADS speed'},
 'Angled Grip':{ad:1.28,rc:.92,t:'+28% ADS speed · −8% recoil'},
 'Hand Stop':{ad:1.17,sp:.91,t:'+17% ADS speed · −9% shot spread'},
 'Bipod':{sp:.76,ad:.8,t:'−24% shot spread · −20% ADS speed'},
 'Fast Mag':{rl:.78,t:'22% shorter reload'},
 'Drum Mag':{m:1.75,rl:1.24,t:'+75% magazine capacity · 24% longer reload'},
 'Low-Profile Mag':{m:.78,ad:1.25,t:'−22% magazine capacity · +25% ADS speed'},
 'Stippled Grip':{ad:1.22,rl:.92,t:'+22% ADS speed · 8% shorter reload'},
 'Padded Stock':{rc:.79,ad:.92,t:'−21% recoil · −8% ADS speed'},
 'Match Rounds':{sp:.78,d:1.04,t:'−22% shot spread · +4% damage'}
};
var K={'Marathon':'Move 15% faster','Overshield':'+50 shield','Scavenger':'Kills refill ammo','Spring Legs':'Jump higher','Second Wind':'Shield recharges much faster','Hardline':'Killstreaks need 1 fewer kill','Run & Gun':'Shoot while sprinting','Quick Fix':'Kills instantly restore health and shield'};
var GR={'Frag':{fuse:1.8,R:7,d:110,imp:0,t:'Bounces, 1.8s fuse'},'Impact':{fuse:4,R:5,d:85,imp:1,t:'Explodes on contact'},'Semtex':{fuse:2.6,R:6,d:105,imp:0,stk:1,t:'Sticks to walls, floors and enemies, 2.6s fuse'}};
const RELAY_BREACH='Relay Breach',SWITCHYARD='Switchyard';
const modeLabels=Object.create(null);
const SLAYER_KILLS=31;
var MODES={[RELAY_BREACH]:'Attack two relays, then defend. First to three rounds wins. Reinforcements arrive in waves.','Slayer':`First to ${SLAYER_KILLS} kills.`,'One in the Chamber':'A pistol with one bullet and three lives. Every hit kills and every kill earns a bullet, melee kills too. Last one standing wins.','Survival':'One life. Endless waves.','Time Attack':'Most kills in 90 seconds.','Team Deathmatch':'First team to 50 kills wins.','Capture the Flag':'Steal the enemy flag and bring it back to your base. First to 3 captures.','Kill Confirmed':'Every fallen fighter drops a tag: grab enemy tags to bank the kill, grab your own side\'s tags to deny theirs. First team to 100 confirms.','Hardpoint':'Hold the rotating zone to score. First team to 250 wins.','Domination':'Hold the three zones. Each zone you own earns points. First team to 350 wins.','Zombies':'Survive endless rounds of the undead. Earn points, open doors, use the mystery box, Pack-a-Punch and perks. Solo.'};
/* open maps have no tall walls: the play area is enclosed by one continuous fence (with an invisible tall collision wall above it) */
function barrierLine(a,x0,z0,x1,z1,seed){const hz=Math.abs(x1-x0)>=Math.abs(z1-z0),L=hz?Math.abs(x1-x0):Math.abs(z1-z0),cx=(x0+x1)/2,cz=(z0+z1)/2;
 /* one continuous painted fence with a top rail, plus an invisible tall collision wall above it so nobody can mantle, wall jump or squeeze over */
 a.push([cx,cz,hz?L:.3,hz?.3:L,2.3,0,0xd9d3c0,'plank']);a.push([cx,cz,hz?L:.5,hz?.5:L,2.55,2.3,0x8a7d68,'plank']);a.push([cx,cz,hz?L:.5,hz?.5:L,14,0,0,'n'])}
const ROOM_CHALLENGE='The 1 Room Challenge',JUPITER_MAP='Jovian Terminus';
const LEGACY_JUPITER_MAP='Perijove Station';
const currentMapName=name=>name===LEGACY_JUPITER_MAP?JUPITER_MAP:name;
var MAPS={
'Blockfort':{d:'Walled fort with a raised centre',H:28,sky:0x86b6d8,gr:0x55654f,bc:0x8d99a3,b(){const a=[[-4.5,-7,5,1.2,3],[4.5,-7,5,1.2,3],[-4.5,7,5,1.2,3],[4.5,7,5,1.2,3],[-7,-4.5,1.2,5,3],[-7,4.5,1.2,5,3],[7,-4.5,1.2,5,3],[7,4.5,1.2,5,3],[0,0,5,5,1]];for(const s of[-1,1]){a.push([s*18,18,3,3,1.5],[s*18,-18,3,3,1.5],[s*21,0,2,7,1],[0,s*21,7,2,1]);}return a}},
'Pillars':{d:'Open grid of tall cover',H:34,sky:0xc9a27a,gr:0x6b5a48,bc:0xb09878,b(){const a=[];for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){if(i||j)a.push([i*11,j*11,2.2,2.2,5]);if(i<2&&j<2)a.push([i*11+5.5,j*11+5.5,3,1,1]);}return a}},
'Canyon':{d:'Long walls with stepped ledges',H:36,sky:0x6d8fb0,gr:0x4a5a52,bc:0x7a8590,b(){const a=[[-9,-24,2,12,6],[-9,0,2,16,6],[-9,25,2,12,6],[9,-25,2,10,6],[9,-3,2,14,6],[9,22,2,16,6]];for(const s of[-1,1])a.push([s*20,0,3,6,1],[s*23,0,3,6,2],[s*26,0,3,6,3],[s*22,-18,4,4,1.2],[s*22,18,4,4,1.2]);return a}},
'Suburbia':{d:'Navigate two torn airframes and the damaged houses around Suburbia’s streets and lawns.',H:58,open:1,post:buildSuburbiaWreck,sky:0x9fd0f0,gr:0x6e9e4c,bc:0xcfc8b8,fb:[[-27,0],[27,0]],zn:[[-27,0],[0,0],[27,0]],
 deco(){const a=[],B=(x,z,w,d,h,y0,c,shape)=>a.push([x,z,w,d,h,y0||0,c,shape]);let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647,pal=[0xe8e2d0,0x9fb7c9,0xd9b9a0,0xb9c9a0],rf=[0x6b4a3a,0x4a4f58,0x7a3b32,0x58606a];
  for(let k=0;k<44;k++){const side=k%4,t=-96+((k/4)|0)*17.5+r()*5,d=68+r()*26,x=side<2?t:(side==2?-d:d),z=side<2?(side==0?-d:d):t,i=(r()*4)|0,w=8+r()*4,dd=7+r()*3,h=3.6+r()*1.2;B(x,z,w,dd,h,0,pal[i]);B(x,z,w+1,dd+1,h+.8,h,rf[i])}
  for(let k=0;k<110;k++){const ang=r()*6.283,d=62+r()*60,x=Math.cos(ang)*d,z=Math.sin(ang)*d;if(Math.abs(x)<60&&Math.abs(z)<60)continue;B(x,z,.5,.5,3,0,0x6b4a2b);B(x,z,3.4,3.4,6,2.7,0x4f8a3a,'s')}
  for(let k=0;k<14;k++){const t=k/14*6.283,h=7+r()*8;B(Math.cos(t)*160,Math.sin(t)*160,71,58,h,-h,0x688b58,'s')}return a},
 b(){
 const a=[],vv=(MAPS.Suburbia._v=MAPS.Suburbia._v||[]),B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>vv.push([x,z,w,d,h,y0||0,c,s,t]),pal=[0xe8e2d0,0x9fb7c9,0xd9b9a0,0xb9c9a0],rf=[0x6b4a3a,0x4a4f58,0x7a3b32,0x58606a],wh=0xece8dc,cc=[0xb23a2e,0x2f5f9e,0xd9d4c4,0x3a7a4a];
 /* two crossing streets with sidewalks (flat, walk right over them) */
 B(0,0,116,6.4,.05,0,0x3a3d42);B(0,0,6.4,116,.05,0,0x3a3d42);for(const s of[-1,1]){B(0,s*4.1,116,1.4,.1,0,0xbfbfb6);B(s*4.1,0,1.4,116,.1,0,0xbfbfb6);B(0,s*40,116,6.4,.05,0,0x3a3d42);B(s*40,0,6.4,116,.05,0,0x3a3d42);for(const e of[-1,1]){B(0,s*40+e*4.1,116,1.4,.1,0,0xbfbfb6);B(s*40+e*4.1,0,1.4,116,.1,0,0xbfbfb6)}}
 const car=(x,z,az,len,c,van)=>{const w=1.9;if(van){B(x,z,az?2.3:len,az?len:2.3,2.3,0,c,'metal');V(x,z,az?2.35:len+.05,az?len+.05:2.35,1.9,1.2,0x27333c,'g')}else{B(x,z,az?w:len,az?len:w,1,0,c,'metal');B(x,z,az?w*.9:len*.5,az?len*.5:w*.9,1.65,1,0x27333c,'glass')}
  for(const sx of[-1,1]){for(const sy of[-1,1])V(az?x+sx*(w/2+.02):x+sy*len*.3,az?z+sy*len*.3:z+sx*(w/2+.02),az?.14:.6,az?.6:.14,.5,0,0x111111,'b','metal');V(az?x+sx*.6:x+len/2,az?z+len/2:z+sx*.6,az?.3:.06,az?.06:.3,.7,.45,0xfff2b0,'e');V(az?x+sx*.6:x-len/2,az?z-len/2:z+sx*.6,az?.3:.06,az?.06:.3,.7,.45,0xc02020,'e')}},
  tree=(x,z)=>{
   if(suburbiaWreckTree(x,z)){V(x,z,.64,.64,.38,0,0x785f4a,'c');return}
   B(x,z,.5,.5,3,0,0x6b4a2b,'plank');a.push([x,z,3.6,3.6,6.2,3,0,'n']);V(x,z,3.8,3.8,6.2,2.7,0x3f7d34,'s');V(x+1,z+.5,2.8,2.8,5.4,2.5,0x4a8a3a,'s');V(x-.9,z-.6,2.6,2.6,5.3,2.6,0x3a7230,'s')},
  house=(x,z,w,d,i,fx,fz)=>{const nx=fx||0,nz=fz||0,tx=nz?1:0,tz=nx?1:0,px=x+nx*w/2,pz=z+nz*d/2,L=tx?w:d;
   B(x,z,w,d,3.8,0,pal[i%4],'stucco');B(x,z,w+1,d+1,4.5,3.8,rf[i%4],'shingle');V(x+w*.28,z-d*.2,.9,.9,5.9,3.9,0x8a4a3a,'b','brick');
   B(px+nx*.06,pz+nz*.06,nz?1.2:.12,nz?.12:1.2,2.4,0,0x4a2f20,'plank');B(px+nx*.7,pz+nz*.7,nz?2.2:1.4,nz?1.4:2.2,.35,0,0xaaa8a0);V(px+nx*.15,pz+nz*.15,nz?.3:.1,nz?.1:.3,2.8,2.6,0xffe9a0,'e');
   for(const s of[-1,1]){const o=s*L*.28,wx=px+tx*o+nx*.04,wz=pz+tz*o+nz*.04;B(wx,wz,nz?1.8:.08,nz?.08:1.8,2.7,1.2,0x2a3a4a,'glass');V(wx-nx*.03,wz-nz*.03,nz?2.1:.05,nz?.05:2.1,2.95,1.05,0xf2efe6,'b','plank');V(px+tx*(o+s*1.3)+nx*.05,pz+tz*(o+s*1.3)+nz*.05,nz?.4:.06,nz?.06:.4,2.9,1.1,0x3a5a3a,'b','plank');V(px+tx*o*1.15+nx*1.35,pz+tz*o*1.15+nz*1.35,1.3,1.3,1.3,.1,0x3a6a30,'s')}};
 for(const sx of[-1,1])for(const sz of[-1,1]){const q=(sx>0?1:0)+(sz>0?2:0);
  if(sx!==sz&&sx<0)house(sx*16,sz*12,9,8,q,0,-sz);house(sx*27,sz*12,9,8,q+1,0,-sz);if(sx!==1||sz!==1)house(sx*16,sz*27,9,8,q+2,-sx,0);
  if(sx!==sz&&sx>0)B(sx*9.3,sz*7.2,3.6,4.8,.06,0,0x8a8a86);
  B(sx*8.5,sz*19.5,7,.2,1.2,0,wh);B(sx*27.5,sz*19.5,13,.2,1.2,0,wh);B(sx*21.5,sz*12,.2,8,1.2,0,wh);B(sx*27,sz*5.4,9.5,.15,1,0,wh);
  tree(sx*19.5,sz*6.4);tree(sx*6.6,sz*21);tree(sx*6.6,sz*31);tree(sx*31.5,sz*6.4);
  B(sx*27,sz*27,8.4,6.4,.06,0,0xb59a70);B(sx*27,sz*27,7,5,.1,0,0x3aa0d0);B(sx*32,sz*32,3,3,2.6,0,0x9a4a3a);B(sx*32,sz*32,3.4,3.4,2.9,2.6,0x58606a)}
 /* outer ring: a street of houses on every side, corner parks, and the car + bollard perimeter */
 for(const s of[-1,1])for(const k of[-36,-24,-12,12,24,36]){house(k,s*49.5,9,8,k/12+s+6,0,-s);house(s*49.5,k,9,8,k/12+s+7,-s,0);B(k,s*43.2,3.2,.15,1,0,wh);B(s*43.2,k,.15,3.2,1,0,wh)}
 for(const sx of[-1,1])for(const sz of[-1,1]){tree(sx*50,sz*50);tree(sx*54.5,sz*45);tree(sx*45,sz*54.5);B(sx*50,sz*46,2.2,.6,.5,0,0x7a5a3a)}
 car(-22,38,0,4.4,0xb23a2e);car(22,-38,0,4.4,0x2f5f9e);car(38,-22,1,4.4,0xd9d4c4);car(-38,22,1,4.4,0x3a7a4a);
 /* street furniture: centre lines, crosswalks, lamp posts, stop signs, hydrants */
 for(let k=-54;k<=54;k+=7)if(Math.abs(k)>7){V(k,0,3,.16,.07,0,0xe8c020,'b','asphalt');V(0,k,.16,3,.07,0,0xe8c020,'b','asphalt');for(const s of[-1,1]){V(k,s*40,3,.16,.07,0,0xe8e8e0,'b','asphalt');V(s*40,k,.16,3,.07,0,0xe8e8e0,'b','asphalt')}}
 for(const sx of[-1,1])for(const sz of[-1,1])for(let k=0;k<4;k++){V(sx*7.2,sz*(.4+k*.8),.5,.55,.07,0,0xf0f0e8,'b','asphalt');V(sz*(.4+k*.8),sx*7.2,.55,.5,.07,0,0xf0f0e8,'b','asphalt');V(sx*5.6,sz*5.6,.12,.12,2.6,0,0x777777,'c');V(sx*5.6,sz*5.5,.7,.06,3.2,2.5,0xc02020,'b','metal')}
 for(const k of[-48,-30,-12,12,30,48])for(const s of[-1,1]){V(k,s*5.6,.16,.16,5,0,0x2a2a2e,'c');V(k,s*5.1,.5,.9,5.14,5,0xfff0c0,'e');V(s*5.6,k,.16,.16,5,0,0x2a2a2e,'c');V(s*5.1,k,.9,.5,5.14,5,0xfff0c0,'e')}
 for(const[x,z]of[[14,5.7],[-14,-5.7],[5.7,-14],[-5.7,14],[38,5.7],[-38,-5.7]])V(x,z,.4,.4,.8,0,0xc03030,'c');
 barrierLine(a,-57.6,-56.6,57.6,-56.6,0);barrierLine(a,-57.6,56.6,57.6,56.6,1);barrierLine(a,-56.6,-57.6,-56.6,57.6,2);barrierLine(a,56.6,-57.6,56.6,57.6,0);
 car(-13,2,0,4.4,0xb23a2e);car(2,-14,1,4.4,0xd9b13b);car(-2,14,1,4.4,0x3a7a4a);car(-18,-2,0,4.4,0x8a8d93);car(18,2,0,4.6,0xd9d4c4,1);
 return a
 }}};

MAPS[SWITCHYARD]={
 d:'A working freight depot at dawn. Fight across the turntable, duck through the loading hall, or flank between engines on the running line.',
 H:30,open:1,navGround:true,groundHeight:()=>0,sky:0xc9ad91,gr:0x58616a,gt:'asphalt',bc:0x525157,
 fogN:35,fogF:125,hemi:1,hemiC:0xffe7d3,hemiG:0x4a6578,sunI:1.15,sunC:0xffce96,
 inside:(x,z)=>Math.abs(x)<28.6&&Math.abs(z)<22.6,tb:[-29,-23,29,23],
 fb:[[-25,0],[25,0]],zn:[[-16,6],[0,0],[16,6]],
 b(){
  const a=[],v=MAPS[SWITCHYARD]._v=[];
  const B=(x,z,w,d,h,y0=0,c=0x53606a,k='metal')=>a.push([x,z,w,d,h,y0,c,k]);
  const D=(x,z,w,d,h,y0,c,shape='b',material='metal')=>v.push([x,z,w,d,h,y0,c,shape,material]);
  const brick=0x7b483e,reinforced=0x485966,roof=0x3b4f62,concrete=0x96897b,yellow=0xe2a84c;
  for(const side of [-1,1]){
   B(side*29,0,.5,47,5.6,0,brick,'brick');B(0,side*23,58,.48,4.8,0,brick,'brick');
   B(side*29,0,.6,47,16,5.6,0,'n');B(0,side*23,58,.59,16,4.8,0,'n');
   // Blind approaches shield each home from the central sightline.
   B(side*21.2,-.6,.85,8.8,4.5,0,brick,'brick');
   B(side*23.1,10.7,3.6,1.05,2.3,0,concrete,'concrete');
   B(side*21.1,-12.9,4.7,2.2,2.1,0,reinforced);
   B(side*15.8,2.55,5.8,.76,1.55,0,reinforced);
   B(side*17.1,10.2,3.5,.8,1.23,0,concrete,'concrete');
   B(side*9.1,6.8,1.15,4.2,2.6,0,reinforced);
   B(side*6.7,-3.6,2.4,.83,1.14,0,reinforced);
   B(side*4.35,4.25,1.2,1.45,1.14,0,reinforced);
   // Loading hall. Low doorways give way to a high roof with a daylight slot.
   MK.wall(B,1,side*14,13,28,.42,0,7.35,[[-8,4.8,0,4.3],[5,5.3,0,4.3]],brick,'brick');
   B(side*14,16.75,28,7.85,7.5,7.21,roof);
   B(side*12,17.9,5,1.45,1.2,0,concrete,'concrete');
   B(side*21,19.4,4.5,1.75,1.46,0,reinforced);
   MK.stairs(B,side*19,-20,2.5,8,side>0?'w':'e',concrete,'concrete',.275,.65);
   B(side*10.1,-20,7.4,5.2,2.2,0,concrete,'concrete');
   B(side*12,-11.2,9.6,3.3,3.22,.3,side>0?0x9d4631:0x3c6980,'metal');
   B(side*12,-11.2,6.05,2.9,.55,0,reinforced);
   for(const x of [8.1,16.1]){
    D(side*x,-9.66,1.05,.48,1.19,.13,0x21262c,'c','metal');
    D(side*x,-12.74,1.05,.48,1.19,.13,0x21262c,'c','metal');
   }
   D(side*12,-11.2,3.8,3.16,3.67,3.2,roof);
   D(side*12,-11.2,2.91,3.16,3.85,3.62,roof);
   D(side*16.79,-11.2,.15,3.14,1.22,.77,reinforced);
   for(const offset of [-.89,.89])D(side*16.89,-11.2+offset,.09,.21,2.44,2.24,0xffd99b,'e');
   D(side*17.25,-11.2,.8,2.14,.42,.23,reinforced);
   for(let i=0;i<6;i++)D(side*(8.2+i*.25),-9.53,.105,.07,2.23,1.3,reinforced);
   D(side*12,-9.528,8.6,.07,1.09,.97,yellow);
   D(side*12,-9.53,3.4,.08,2.88,2.17,0x547b88,'g');
   D(side*12,-12.87,3.4,.08,2.88,2.17,0x547b88,'g');
   for(const x of [2,8,14,20,26]){
    D(side*x,14.05,.29,.29,7.22,0,reinforced);
    D(side*x,14.05,2.3,.33,6.94,6.8,0xffc573,'e');
    D(side*x,12.754,.65,.16,7.35,4.3,reinforced);
    D(side*x,22.75,2.7,.13,3.65,2.4,reinforced);
   }
   for(const z of [-11.9,-10.5,-18.1,-16.7])D(side*15,z,27,.08,.035,0,0x55636a);
   for(let x=2.1;x<28;x+=1.18){
    for(const z of [-11.2,-17.4])D(side*x,z,.23,1.79,.015,0,0x403832,'b','plank');
    D(side*x,12.1,.62,.105,.017,0,yellow);
   }
   // Unique gantry profile against the sky. The hoist sits above playable height.
   D(side*6.3,0,.6,.78,9.7,1.15,reinforced);
   D(side*5.55,0,1.2,.66,9.8,9.35,yellow);
   D(side*10.5,-20,8,.18,2.26,2.2,yellow);
   D(side*22,-21,1.1,1.4,5.9,0,reinforced);
   D(side*22,-21,2.5,2.3,6.65,5.9,roof);
   D(side*22,-20.1,1.8,.32,6.66,6.35,0xffb964,'e');
  }
  D(0,0,13.7,.68,10.55,9.75,yellow);
  D(0,-.15,15,.86,9.55,9.18,reinforced);
  D(0,0,2.8,1.5,9.2,8.4,reinforced);
  D(.6,0,.07,.07,8.42,6.85,reinforced);
  D(.6,0,.92,.72,6.94,6.58,yellow);
  D(0,18,5,3.45,7.35,7.18,0x789ba4,'g');
  return a;
 },
 post:buildSwitchyardDetail
};
function buildSwitchyardDetail(root){
 const details=new THREE.Group(),metal=new THREE.MeshLambertMaterial({color:0x59636b});
 const ochre=new THREE.MeshLambertMaterial({color:0xb77935}),matte=new THREE.MeshLambertMaterial({color:0x353c41});
 const tube=cyHi;
 const brace=(from,to,r,material)=>{
  const a=V(...from),edge=V(...to).sub(a),mesh=new THREE.Mesh(tube,material);
  mesh.position.copy(a).addScaledVector(edge,.5);mesh.scale.set(r,edge.length()*.5,r);
  mesh.quaternion.setFromUnitVectors(V(0,1,0),edge.normalize());mesh.castShadow=true;details.add(mesh);
 };
 for(const side of [-1,1]){
  brace([side*6.3,5.9,0],[side*3.7,9.2,0],.14,ochre);
  brace([side*6.3,6.35,0],[side*6.3,9.45,2.1],.125,metal);
  brace([side*6.3,9.45,2.1],[side*6.3,9.45,-2.1],.125,metal);
  for(const z of [-.4,.4]){
   brace([side*28.4,3.9,z-20],[side*28.4,3.9,z+7],.11,ochre);
   brace([side*28.4,3.9,z+7],[side*28.4,1.15,z+9],.11,metal);
  }
  for(const x of [5,18,26]){
   brace([side*x,4.95,14],[side*x,7.09,18],.13,metal);
   brace([side*x,7.09,18],[side*x,4.95,22.5],.13,metal);
   brace([side*x,6.2,14],[side*x,6.2,22.5],.1,metal);
  }
  for(let k=0;k<6;k++){
   const x=side*(7+k*.7);
   brace([x,.28,-17.3],[x+.5,.28,-17.3],.025,matte);
  }
 }
 if(LX.mergeRig)LX.mergeRig(details);
 root.add(details);
 const pad=new THREE.Mesh(new THREE.CircleGeometry(6.2,48),new THREE.MeshLambertMaterial({color:0x323d47}));
 pad.rotation.x=-Math.PI/2;pad.position.y=.019;pad.receiveShadow=true;
 pad.userData.mapResources=[];root.add(pad);
 const rim=new THREE.Mesh(new THREE.RingGeometry(5.75,5.88,48),new THREE.MeshLambertMaterial({color:0xe4af5d}));
 rim.rotation.x=-Math.PI/2;rim.position.y=.031;rim.userData.mapResources=[];root.add(rim);
 const sign=(lines,w,h,x,y,z,angle,face='#233542',ink='#f6c37e')=>{
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=face;ctx.fillRect(0,0,512,160);ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.strokeRect(9,9,494,142);
  ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='900 66px sans-serif';ctx.fillText(lines[0],256,lines[1]?69:82,458);
  if(lines[1]){ctx.font='700 25px monospace';ctx.fillText(lines[1],256,119,458)}
  const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map}));
  mesh.position.set(x,y,z);mesh.rotation.y=angle;mesh.userData.mapResources=[map];root.add(mesh);
 };
 sign(['TURNTABLE','SWITCHYARD FREIGHT'],5.4,1.69,0,9.82,.369,0);
 sign(['TURNTABLE','SWITCHYARD FREIGHT'],5.4,1.69,0,9.82,-.589,Math.PI);
 sign(['LOADING HALL','KEEP TRACK CLEAR'],6,1.88,0,5.55,12.77,Math.PI);
 for(const side of [-1,1]){
  sign([side<0?'ENGINE 47':'ENGINE 31'],4.5,.87,side*12,1.62,-9.49,0,side<0?'#315768':'#77382e','#f8e6c3');
  sign([side<0?'WEST SERVICE':'EAST SERVICE'],4.25,1.15,side*28.72,3.55,0,-side*Math.PI/2);
 }
}

/* Derby. A roofed stadium with a truck circuit around the clay infield. */
const DERBY='Derby';
MAPS[DERBY]={
 d:'An enclosed monster truck stadium. Race trucks take the clay ramps while teams fight across the infield.',
 H:64,open:1,navGround:true,groundHeight:derbyFloor,groundRay:derbyGroundRay,sky:0x272b3b,skyk:'night',fogN:55,fogF:156,gt:'sand',gr:0x756152,bc:0x64544d,
 hemi:.85,hemiC:0xd5d4ff,hemiG:0x694633,sunI:.57,sunC:0xffdca0,
 fb:[[-20,0],[20,0]],zn:[[-23,1],[0,0],[23,-1]],tb:[-49,-39,49,39],
 inside(x,z){return (x/46)**2+(z/37)**2<1},
 lights:[[-20,6,-11,0xffbf7e,1.6,22],[19,7,-11,0x9faeff,1.1,22],[-20,6,11,0xadbaff,1.1,22],[18,7,12,0xffa667,1.4,24]],
 b(){
  const a=[],v=MAPS[DERBY]._v=[];
  const B=(x,z,w,d,h,y0=0,c=0x51484a,k='rust')=>a.push([x,z,w,d,h,y0,c,k]);
  const D=(x,z,w,d,h,y0,c,shape='b',material='metal')=>v.push([x,z,w,d,h,y0,c,shape,material]);
  // The catch fence is visible as barriers and a tall invisible collision strip.
  for(let i=0;i<72;i++){
   const a0=i*2*Math.PI/72,x=(33.7+4.6*Math.cos(a0)**4)*Math.cos(a0),z=27.7*Math.sin(a0);
   if(Math.abs(x)>27&&Math.abs(z)>9&&Math.abs(z)<18)continue;
   B(x,z,2.83,2.43,1.02,0,0x433d49,'concrete');
   B(x,z,2.84,2.44,6,1.02,0,'n');
   if(i%3===0)D(x,z,.12,.12,3.3,1.0,0x55566b,'c');
   if(i%8===0)D(x,z,1.1,.66,1.165,1.02,0xff9f43,'e');
  }
  for(const side of [-1,1]){
   // Each bank has an elevated run and open gaps beneath the sponsorship beam.
   MK.stairs(B,side*17,0,5.4,8,side<0?'e':'w',0x766859,'concrete',.31,.69);
   B(side*9.9,0,3.4,5.4,2.48,0,0x796658,'concrete');
   for(const z of [-7.9,7.9]){
    const paint=side*z>0?0x9d3a27:0x424d93;
    B(side*13,z,4.8,2.22,.71,0,paint);
    B(side*12.7,z,2.6,2.01,1.14,.71,0x3a4151,'metal');
    D(side*12.7,z,2.5,2,1.22,1.13,paint);
    D(side*15.38,z, .14,1.96,.66,.37,0x6a686b);
    D(side*15.46,z-.66,.12,.26,.65,.48,0xe7be89,'e');
    D(side*15.46,z+.66,.12,.26,.65,.48,0xe7be89,'e');
    for(const x of [11.57,14.37])for(const dz of [-1.07,1.07]){
     D(side*x,z+dz,.72,.24,.53,.035,0x252631);
    }
   }
   B(side*17,side*11,2.3,3.4,.82,0,0x302e36,'metal');
   B(side*18,-side*8.9,3.5,1.4,2.35,0,0x726765,'concrete');
   B(side*6,side*10.1,3.2,2.4,1.54,0,0x504555,'concrete');
   B(side*3,-side*11,2.4,2.05,1.19,0,0x9e713f,'metal');
   for(const x of [-24,-8,8,24]){
    D(x,side*27,.44,.44,11,0,0x35354a,'c');
    D(x,side*26.55,1.45,.58,10.95,10.55,0xffe3b7,'e');
   }
  }
  B(0,-3.65,3.1,1.4,1.13,0,0x7b6a60,'concrete');
  B(0,4.1,2.1,1.1,.86,0,0x70667e,'metal');
  for(const row of [...a,...v]){row[0]*=1.61;row[1]*=1.61;row[2]*=1.61;row[3]*=1.61}
  // Small collision steps stop side entry through the tall ramp faces.
  for(const side of [-1,1])for(const z of [-derbyLane,derbyLane]){
   for(let i=0;i<28;i++){
    const x=14+(i+.5)*.56,height=derbyFloor(x,z)-.14;
    if(height>.15)B(side*x,z,.56,derbyRampWidth,height,0,0,'n');
   }
  }
  return a;
 },
 post:buildDerbySpectacle
};
const derbyRampProfile=[[5,0],[7.3,.55],[9.7,.55],[11.7,0],[14,0],[20,2.65],[24.3,2.65],[29.7,0]];
const derbyLane=25,derbyRampWidth=7.4,derbyTruckScale=1.67,derbyTireRadius=1.01;
function derbyFloor(x,z){
 if(Math.abs(Math.abs(z)-derbyLane)>derbyRampWidth/2)return 0;
 x=Math.abs(x);
 for(let i=1;i<derbyRampProfile.length;i++){
  const [end,high]=derbyRampProfile[i],[start,low]=derbyRampProfile[i-1];
  if(x>=start&&x<=end)return low+(high-low)*(x-start)/(end-start);
 }
 return 0;
}
function derbyGroundRay(origin,direction,max){
 let hit=direction.y<0?Math.min(max,-origin.y/direction.y):max;
 for(const sx of [-1,1])for(let i=1;i<derbyRampProfile.length;i++){
  const [start,low]=derbyRampProfile[i-1],[end,high]=derbyRampProfile[i];
  if(!low&&!high)continue;
  const slope=(high-low)/(end-start),denominator=direction.y-slope*sx*direction.x;
  if(Math.abs(denominator)<1e-8)continue;
  const distance=(low+slope*(sx*origin.x-start)-origin.y)/denominator;
  if(distance<0||distance>=hit)continue;
  const x=sx*(origin.x+direction.x*distance),z=origin.z+direction.z*distance;
  if(x>=start&&x<=end&&Math.abs(Math.abs(z)-derbyLane)<=derbyRampWidth/2)hit=distance;
 }
 if(Math.abs(direction.z)>1e-8)for(const center of [-derbyLane,derbyLane])for(const side of [-1,1]){
  const edge=center+side*derbyRampWidth/2,distance=(edge-origin.z)/direction.z;
  if(distance<0||distance>=hit)continue;
  const y=origin.y+direction.y*distance;
  if(y>=0&&y<=derbyFloor(origin.x+direction.x*distance,center))hit=distance;
 }
 return hit;
}
class DerbyCourse extends THREE.Curve{
 getPoint(t,target=new THREE.Vector3()){
  const phase=((t%1+1)%1)*4;
  if(phase<1)return target.set(-30+phase*60,0,-derbyLane);
  if(phase<2){
   const angle=(phase-1)*Math.PI;
   return target.set(30+25*Math.sin(angle),0,-derbyLane*Math.cos(angle));
  }
  if(phase<3)return target.set(30-(phase-2)*60,0,derbyLane);
  const angle=(phase-3)*Math.PI;
  return target.set(-30-25*Math.sin(angle),0,derbyLane*Math.cos(angle));
 }
}
function derbyTrackRibbon(course,inner,outer,y,material){
 const positions=[],indices=[],normal=new THREE.Vector3(),count=240;
 for(let i=0;i<=count;i++){
  const t=i/count,point=course.getPointAt(t);
  normal.subVectors(course.getPointAt((t+.001)%1),course.getPointAt((t+.999)%1)).normalize();
  for(const offset of [inner,outer])positions.push(point.x-normal.z*offset,y,point.z+normal.x*offset);
  if(i<count){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3)}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;mesh.userData.mapResources=[];
 return mesh;
}
function derbySeatPoint(angle,row,height=0){
 const x=Math.cos(angle),z=Math.sin(angle),radius=1/(x**4+z**4)**.25;
 const end=Math.max(0,(Math.abs(x)-.62)/.38);
 return V(x*radius*(56+row*1.52),2.1+5.8*end+row*.85+height,z*radius*(47.5+row*1.55));
}
function buildDerbyTunnels(root,course){
 const concrete=new THREE.MeshStandardMaterial({color:0x4a4a50,roughness:.84,side:THREE.DoubleSide});
 const interior=new THREE.MeshBasicMaterial({color:0x171923,side:THREE.DoubleSide});
 const sign=document.createElement('canvas');sign.width=512;sign.height=96;
 const ctx=sign.getContext('2d');ctx.fillStyle='#201b16';ctx.fillRect(0,0,512,96);ctx.fillStyle='#f1b36b';
 ctx.fillRect(0,5,512,3);ctx.fillRect(0,88,512,3);ctx.font='bold 46px sans-serif';ctx.textAlign='center';
 ctx.fillText('TRUCK ACCESS',256,65);
 const texture=new THREE.CanvasTexture(sign);texture.encoding=THREE.sRGBEncoding;
 const signage=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide});
 const lamps=new THREE.MeshBasicMaterial({color:0xffbc66});
 for(const phase of [1,3]){
  const start=(phase+.178)/4,end=(phase+.822)/4,positions=[],wall=[];
  for(let i=0;i<=32;i++){
   const t=start+(end-start)*i/32,point=course.getPoint(t),axis=course.getPoint(t+.001).sub(course.getPoint(t-.001)).normalize();
   const left=point.clone().addScaledVector(V(-axis.z,0,axis.x),4.55),right=point.clone().addScaledVector(V(axis.z,0,-axis.x),4.55);
   positions.push([left,right]);
   if(i===0||i===32){
    const board=new THREE.Mesh(new THREE.PlaneGeometry(6.5,1.21),signage);
    board.position.set(point.x,6.83,point.z);board.rotation.y=Math.atan2(axis.x,axis.z)+(i===0?Math.PI:0);
    if(phase===1&&i===0)board.userData.mapResources=[texture];root.add(board);
    for(const edge of [left,right]){
     const pillar=new THREE.Mesh(LX.rb(.40,6.65,.43,.07),concrete);
     pillar.position.set(edge.x,3.3,edge.z);pillar.scale.set(.40,6.65,.43);root.add(pillar);
     const lamp=new THREE.Mesh(new THREE.BoxGeometry(.27,.16,.48),lamps);
     lamp.position.set(edge.x,5.8,edge.z);
     if(phase===1&&i===0&&edge===left)lamp.userData.mapResources=[];root.add(lamp);
    }
   }
  }
  for(let i=1;i<positions.length;i++){
   const [a,b]=positions[i-1],[c,d]=positions[i];
   const up=p=>V(p.x,6.2,p.z);
   wall.push([up(a),up(c),up(b),up(d)],[a,c,up(a),up(c)],[b,d,up(b),up(d)]);
  }
  const coordinates=[];
  for(const [a,b,c,d] of wall)for(const p of [a,b,c,b,d,c])coordinates.push(p.x,p.y,p.z);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3));geometry.computeVertexNormals();
  const tunnel=new THREE.Mesh(geometry,concrete);
  if(phase===1)tunnel.userData.mapResources=[];
  root.add(tunnel);
  const liner=tunnel.clone();liner.material=interior;liner.scale.set(.998,.993,1);
  liner.userData.mapResources=[];root.add(liner);
 }
}
function buildDerbyDome(root){
 const panels=64,levels=[-11,-5,0,.055,.15,.25,.36,.48,.61,.74,.81];
 const point=(angle,band)=>{
  const cx=Math.cos(angle),sz=Math.sin(angle);
  const radius=band<0?1:Math.cos(band*Math.PI/2),y=band<0?12+band:12+25*Math.sin(band*Math.PI/2);
  return V(64*Math.sign(cx)*Math.sqrt(Math.abs(cx))*radius,y,64*Math.sign(sz)*Math.sqrt(Math.abs(sz))*radius);
 };
 const steel=new THREE.MeshStandardMaterial({color:0x72879b,emissive:0x2d3848,emissiveIntensity:.58,metalness:.36,roughness:.57});
 const seat=new THREE.MeshLambertMaterial({color:0x384454}),aisle=new THREE.MeshLambertMaterial({color:0x7c766c});
 const amber=new THREE.MeshBasicMaterial({color:0xffc77b}),ice=new THREE.MeshBasicMaterial({color:0xa9d9ff});
 const positions=[],colors=[],shell=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.81,metalness:.21});
 shell.emissive.setHex(0x1c2634);shell.emissiveIntensity=.58;
 const rig=new THREE.Group(),beam=(a,b,width,material)=>{
  const edge=b.clone().sub(a),mesh=new THREE.Mesh(bg,material);
  mesh.position.copy(a).addScaledVector(edge,.5);mesh.scale.set(width,edge.length(),width);
  mesh.quaternion.setFromUnitVectors(V(0,1,0),edge.normalize());rig.add(mesh);
 };
 for(let i=0;i<panels;i++){
  const a=i*2*Math.PI/panels,b=(i+1)*2*Math.PI/panels;
  for(let k=0;k<levels.length-1;k++){
   const low=levels[k],high=levels[k+1],p0=point(a,low),p1=point(b,low),p2=point(a,high),p3=point(b,high);
   const colorsByBand=low<0?[0x323c4a,0x425161]:[0x435065,0x536074];
   const color=new THREE.Color(colorsByBand[i%2]).multiplyScalar(.88+k*.032);
   for(const p of [p0,p2,p1,p1,p2,p3]){positions.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b)}
   if(i%4===0){
    beam(p0,p2,k<2?.56:.36,steel);
    if(k>2&&k<10){
     const inner0=p0.clone().multiply(V(.982,1,.982)),inner2=p2.clone().multiply(V(.982,1,.982));
     beam(inner0,inner2,.17,steel);beam(inner0,p2,.14,steel);
    }
   }
   if(k===2||k===6||k===9)beam(p0,p1,k===2?.6:.28,steel);
   if(k===levels.length-2){
    beam(p2,p3,.65,steel);
    if(i%4!==3)beam(p2.clone().multiply(V(1.013,1,1.013)),p3.clone().multiply(V(1.013,1,1.013)),.16,ice);
   }
   if(k===2){
    const left=p0.clone().multiply(V(.995,1,.995)),right=p1.clone().multiply(V(.995,1,.995));
    if(i%8!==0)beam(left,right,.16,i%4===0?amber:ice);
   }
   if(k===6&&i%2===0){
    const middle=p0.clone().lerp(p1,.5).multiply(V(.992,1,.992));
    const short=p1.clone().lerp(p0,.25).multiply(V(.992,1,.992));
    beam(middle,short,.16,i%4===0?ice:amber);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 const ceiling=new THREE.Mesh(geometry,shell);ceiling.name='Derby dome shell';ceiling.userData.mapResources=[];
 root.add(ceiling);
 for(let row=0;row<5;row++)for(let i=0;i<160;i++){
  const a=i*Math.PI/80,b=(i+1)*Math.PI/80,first=derbySeatPoint(a,row),next=derbySeatPoint(b,row);
  const material=i%10===9?aisle:seat;
  beam(first,next,1.67,material);
  if(row===0||row===4)beam(derbySeatPoint(a,row,1.03),derbySeatPoint(b,row,1.03),.12,steel);
 }
 for(const z of [-19,19]){
  beam(V(-42,24,z),V(42,24,z),.35,steel);
  beam(V(-42,25,z),V(42,25,z),.30,steel);
  for(let i=-40;i<40;i+=5){
   beam(V(i,24,z),V(i+5,25,z),.16,steel);
   const color=i%10===0?ice:amber;
   beam(V(i+.8,23.84,z),V(i+3.9,23.84,z),.19,color);
  }
 }
 LX.mergeRig?.(rig);
 const owned=new Set([steel,amber,ice,seat,aisle]);
 rig.traverse(mesh=>{if(owned.delete(mesh.material))mesh.userData.mapResources=[]});
 root.add(rig);
}
function buildDerbySpectacle(root){
 const scenery=new THREE.Group(),trucks=[],fires=[],course=new DerbyCourse();
 course.arcLengthDivisions=640;
 root.add(scenery);
 for(const [inner,outer,y,color] of [[-3.72,3.72,.025,0x59433d],[-3.88,-3.69,.038,0xce9c65],[3.69,3.88,.038,0xce9c65]]){
  const material=new THREE.MeshLambertMaterial({color,side:THREE.DoubleSide});
  scenery.add(derbyTrackRibbon(course,inner,outer,y,material));
 }
 buildDerbyDome(scenery);buildDerbyTunnels(scenery,course);
 const people=1320,body=new THREE.InstancedMesh(new THREE.BoxGeometry(.39,.59,.37),new THREE.MeshLambertMaterial({color:0xffffff}),people);
 const heads=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.16,0),new THREE.MeshLambertMaterial({color:0xffffff}),people);
 const pose=new THREE.Object3D(),random=MK.rnd(96433),palette=[0xc78452,0x6379a4,0xcfb39a,0x994e48,0x6c8c80,0x7681a5,0xb1bdad];
 let index=0;
 const spectator=(x,y,z,angle)=>{
  pose.position.set(x,y+.34,z);pose.rotation.y=angle+(random()-.5)*.5;pose.scale.setScalar(.86+random()*.26);pose.updateMatrix();
  body.setMatrixAt(index,pose.matrix);body.setColorAt(index,new THREE.Color(palette[Math.floor(random()*palette.length)]));
  pose.position.y+=.44;pose.updateMatrix();
  heads.setMatrixAt(index,pose.matrix);heads.setColorAt(index,new THREE.Color(index%4===0?0x7b5548:0xc7997d));index++;
 };
 for(let row=0;row<5;row++)for(let i=0;i<288;i++){
  if(i%12===11)continue;
  const angle=(i+.5)*Math.PI/144,point=derbySeatPoint(angle,row,.84);
  spectator(point.x,point.y,point.z,Math.PI/2-angle);
 }
 body.frustumCulled=heads.frustumCulled=false;body.userData.mapResources=[];heads.userData.mapResources=[];scenery.add(body,heads);
 const dirtRamp=new THREE.Shape();
 dirtRamp.moveTo(...derbyRampProfile[0]);
 for(const point of derbyRampProfile.slice(1))dirtRamp.lineTo(...point);
 dirtRamp.closePath();
 const rampMaterial=new THREE.MeshStandardMaterial({color:0x997057,map:gTex('sand'),roughness:1,side:THREE.DoubleSide});
 for(const side of [-1,1])for(const z of [-derbyLane,derbyLane]){
  const geometry=new THREE.ExtrudeGeometry(dirtRamp,{depth:derbyRampWidth,bevelEnabled:false});
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.42,uv.getY(i)*.42);
  const ramp=new THREE.Mesh(geometry,rampMaterial);ramp.position.z=z-derbyRampWidth/2;ramp.scale.x=side;
  ramp.castShadow=ramp.receiveShadow=true;if(side<0&&z<0)ramp.userData.mapResources=[];
  scenery.add(ramp);
 }
 const boardCanvas=document.createElement('canvas');boardCanvas.width=512;boardCanvas.height=168;
 const boardContext=boardCanvas.getContext('2d');
 boardContext.fillStyle='#26314a';boardContext.fillRect(0,0,512,168);
 boardContext.fillStyle='#fcc36d';boardContext.fillRect(0,5,512,4);boardContext.fillRect(0,157,512,4);
 boardContext.font='italic 900 104px sans-serif';boardContext.textAlign='center';boardContext.fillText('DERBY',256,104,476);
 boardContext.fillStyle='#e0d5c9';boardContext.font='700 22px monospace';boardContext.fillText('MONSTER TRUCK ARENA',256,138);
 const boardTexture=new THREE.CanvasTexture(boardCanvas);boardTexture.encoding=THREE.sRGBEncoding;
 const boardMaterial=new THREE.MeshBasicMaterial({map:boardTexture});
 for(const side of [-1,1]){
  const board=new THREE.Mesh(new THREE.PlaneGeometry(12,3.94),boardMaterial);
  board.rotation.y=side>0?Math.PI:0;board.position.set(0,10.2,side*30.95*1.61);
  if(side<0)board.userData.mapResources=[boardTexture];
  scenery.add(board);
 }
 const scoreboard=new THREE.Group(),caseMaterial=new THREE.MeshStandardMaterial({color:0x283744,metalness:.46,roughness:.54});
 const edgeMaterial=new THREE.MeshBasicMaterial({color:0xf6b76d});
 const caseMesh=new THREE.Mesh(LX.rb(8.3,3,8.3,.38),caseMaterial);
 caseMesh.scale.set(8.3,3,8.3);caseMesh.userData.mapResources=[];scoreboard.add(caseMesh);
 for(let i=0;i<4;i++){
  const side=new THREE.Group();side.rotation.y=i*Math.PI/2;
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(7.85,2.58),boardMaterial);screen.position.z=4.16;side.add(screen);
  for(const y of [-1.36,1.36]){
   const edge=new THREE.Mesh(new THREE.BoxGeometry(7.4,.075,.065),edgeMaterial);
   edge.position.set(0,y,4.16);edge.userData.mapResources=[];side.add(edge);
  }
  const tether=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,17,6),caseMaterial);
  tether.position.set(2.8,9.72,2.8);side.add(tether);scoreboard.add(side);
 }
 scoreboard.position.set(0,17.5,18);scenery.add(scoreboard);
 const truckPaints=[
  {color:0xa13423,trim:0xffc98a,name:'REDLINE',number:'47'},
  {color:0x214686,trim:0xa4e6ff,name:'AFTERSHOCK',number:'31'},
  {color:0xa6751d,trim:0xfaf7c6,name:'DUST DEVIL',number:'08'},
  {color:0x2e7547,trim:0xcafe9b,name:'VIPER',number:'62'},
  {color:0x693fa4,trim:0xdabaff,name:'NIGHT SHIFT',number:'22'},
  {color:0xa7aeb5,trim:0x74eced,name:'GHOSTLINE',number:'53'}
 ];
 for(const [index,paint] of truckPaints.slice(0,3).entries()){
  const root=new THREE.Group(),chassis=new THREE.Group(),wheels=[];
  root.add(chassis);
  root.scale.setScalar(derbyTruckScale);
  const material=new THREE.MeshStandardMaterial({color:paint.color,emissive:paint.color,emissiveIntensity:.13,metalness:.34,roughness:.38});
  const metal=new THREE.MeshStandardMaterial({color:0x566573,metalness:.69,roughness:.45});
  const chrome=new THREE.MeshStandardMaterial({color:0xa0aab2,metalness:.69,roughness:.3});
  const tire=new THREE.MeshStandardMaterial({color:0x18191d,roughness:.92});
  const tread=new THREE.MeshStandardMaterial({color:0x35343c,roughness:.86});
  const glass=new THREE.MeshStandardMaterial({color:0x253445,metalness:.59,roughness:.23});
  const dark=new THREE.MeshStandardMaterial({color:0x181c23,roughness:.56});
  const trim=new THREE.MeshStandardMaterial({color:paint.trim,metalness:.22,roughness:.46});
  const headlamp=new THREE.MeshBasicMaterial({color:0xffe7b2}),taillamp=new THREE.MeshBasicMaterial({color:0xff492e});
  const decal=document.createElement('canvas');decal.width=512;decal.height=192;
  const design=decal.getContext('2d');
  const drawPaint=paint=>{
   design.clearRect(0,0,512,192);
    design.fillStyle='#'+paint.trim.toString(16).padStart(6,'0');
   design.beginPath();design.moveTo(0,164);design.lineTo(113,105);design.lineTo(160,115);design.lineTo(215,69);
   design.lineTo(205,111);design.lineTo(280,94);design.lineTo(148,153);design.lineTo(102,139);design.closePath();design.fill();
   design.fillStyle='#fbf3df';design.textAlign='center';design.strokeStyle='#202735';design.lineWidth=7;
   design.font='italic 900 68px sans-serif';design.strokeText(paint.number,418,83);design.fillText(paint.number,418,83);
   design.font='italic 900 55px sans-serif';design.strokeText(paint.name,258,156,486);design.fillText(paint.name,258,156,486);
  };
  drawPaint(paint);
  const map=new THREE.CanvasTexture(decal);map.encoding=THREE.sRGBEncoding;
  const livery=new THREE.MeshBasicMaterial({map,alphaTest:.45,side:THREE.DoubleSide});
  const part=(group,geometry,mat,x,y,z)=>{
   const mesh=new THREE.Mesh(geometry,mat);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  const box=(w,h,d,x,y,z,mat,r=.04)=>{
   const mesh=part(chassis,LX.rb(w,h,d,r),mat,x,y,z);mesh.scale.set(w,h,d);return mesh;
  };
  box(2.06,.24,3.58,0,1.53,0,metal);
  box(2.03,.59,3.69,0,1.99,0,material,.14);
  box(1.86,.30,1.31,0,2.33,1.16,material,.11);
  box(1.83,.65,1.48,0,2.70,-.36,glass,.18);
  box(1.91,.14,1.54,0,3.06,-.39,material,.06);
  box(2.01,.12,1.21,0,2.23,-1.27,dark,.05);
  box(.57,.15,.72,0,2.46,.99,dark,.06);
  box(2.22,.24,.28,0,1.64,1.94,metal,.08);
  box(2.11,.18,.23,0,1.75,-1.90,metal,.07);
  box(1.66,.27,.06,0,2.00,1.82,dark);
  for(let j=0;j<8;j++)box(.025,.18,.06,(j-3.5)*.18,2,1.855,chrome,.008);
  for(const side of [-1,1]){
   box(.29,.135,.05,side*.79,2.20,1.849,headlamp,.016);
   box(.35,.105,.06,side*.77,2.05,-1.847,taillamp,.022);
   box(.11,.09,2.85,side*1.04,1.83,0,trim);
   box(.13,.55,.10,side*.85,2.59,.28,material,.024).rotation.x=-.23;
   box(.12,.51,.11,side*.85,2.60,-.97,material,.022);
   box(.14,.13,.23,side*.98,2.56,.26,metal);
   box(.15,.08,.33,side*1.09,1.99,-.55,metal);
   const tailpipe=part(chassis,new THREE.CylinderGeometry(.076,.10,.68,10),chrome,side*.83,2.4,-1.13);
   tailpipe.rotation.x=-.19;
   part(chassis,new THREE.CylinderGeometry(.054,.054,.015,10),dark,side*.83,2.74,-1.196).rotation.x=-.19;
   const graphic=part(chassis,new THREE.PlaneGeometry(1.59,.46),livery,side*1.026,2.08,.04);
   graphic.rotation.y=side*Math.PI/2;graphic.castShadow=false;graphic.receiveShadow=false;
   for(const z of [-1.34,1.33]){
    box(.47,.15,1.73,side*1.13,2.22,z,material,.05);
    const wheel=new THREE.Group();wheel.position.set(side*1.45,derbyTireRadius,z);root.add(wheel);
    part(wheel,new THREE.CylinderGeometry(.963,.963,.68,24),tire,0,0,0).rotation.z=Math.PI/2;
    part(wheel,new THREE.CylinderGeometry(.72,.72,.029,24),tread,side*.348,0,0).rotation.z=Math.PI/2;
    part(wheel,new THREE.CylinderGeometry(.48,.48,.056,18),metal,side*.368,0,0).rotation.z=Math.PI/2;
    part(wheel,new THREE.CylinderGeometry(.34,.34,.024,12),dark,side*.404,0,0).rotation.z=Math.PI/2;
    part(wheel,new THREE.CylinderGeometry(.151,.151,.055,12),chrome,side*.424,0,0).rotation.z=Math.PI/2;
    for(let j=0;j<14;j++)for(const half of [-1,1]){
     const angle=j*Math.PI/7+(half>0?.09:0);
     const lug=part(wheel,LX.rb(.37,.085,.154,.018),tread,half*.163,.963*Math.cos(angle),.963*Math.sin(angle));
     lug.scale.set(.37,.085,.154);lug.rotation.order='XYZ';lug.rotation.x=angle;lug.rotateY(half*.30);
    }
    for(let j=0;j<6;j++){
     const angle=j*Math.PI/3,y=.255*Math.cos(angle),z=.255*Math.sin(angle);
     const spoke=part(wheel,new THREE.BoxGeometry(.029,.238,.066),chrome,side*.424,y,z);
     spoke.rotation.x=angle;
    }
    const shock=part(root,new THREE.CylinderGeometry(.079,.079,1,9),trim,0,0,0);
    const link=part(root,new THREE.CylinderGeometry(.042,.042,1,8),chrome,0,0,0);
    wheel.userData.contact={height:0,velocity:0,ground:0,shock,link,side,z};
    wheels.push(wheel);
   }
  }
  // Each wheel stays separate so it can turn and ride its own suspension.
  if(LX.mergeRig){LX.mergeRig(chassis,{hip:chassis.children.filter(mesh=>mesh.material===livery)});for(const wheel of wheels)LX.mergeRig(wheel)}
  const ownedMaterials=new Set([material,metal,chrome,tire,tread,glass,dark,trim,headlamp,taillamp,livery]);
  root.traverse(mesh=>{
   if(ownedMaterials.delete(mesh.material))mesh.userData.mapResources=mesh.material===livery?[map]:[];
  });
  const repaint=serial=>{
   const paint=truckPaints[(index+3*(serial%2)+Math.floor(serial/2))%truckPaints.length];
   material.color.setHex(paint.color);material.emissive.setHex(paint.color);trim.color.setHex(paint.trim);
   drawPaint(paint);map.needsUpdate=true;
  };
  trucks.push({root,chassis,wheels,index,repaint,serial:0,health:derbyTruckHealth,tunnel:0,distance:0,speed:0,bodyHeight:0,bodyVelocity:0,landing:0,
   position:V(),ahead:V(),axis:V(),mount:V(),end:V(),linkMount:V(),segment:V(),up:V(0,1,0),previous:V()});
  scenery.add(root);
 }
 const material=new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`uniform float uTime;varying vec2 v;void main(){
   float y=v.y,w=.34*(1.-y)+.025;
   float x=abs(v.x-.5+sin(y*11.-uTime*14.)*.095*y+sin(y*28.-uTime*19.)*.045);
   float lick=(1.-smoothstep(0.,w,x))*(1.-smoothstep(.68,1.,y))*smoothstep(0.,.10,y);
   vec3 c=mix(vec3(1.,.9,.43),vec3(1.,.20,.035),y);
   gl_FragColor=vec4(c*1.8,lick*.86);
  }`
 });
 const flamePlane=new THREE.PlaneGeometry(3.2,7);
 for(const [x,z] of [[-30,-16],[30,-16],[-30,16],[30,16],[-8,-34],[8,34],[-34,0],[34,0]]){
  const jet=new THREE.Group();
  for(const angle of [0,Math.PI/2]){
   const flame=new THREE.Mesh(flamePlane,material);flame.rotation.y=angle;flame.position.y=3.5;jet.add(flame);
  }
  jet.position.set(x,.18,z);scenery.add(jet);fires.push(jet);
 }
 fires[0].children[0].userData.mapResources=[];
 root.userData.derby={trucks,fires,material,course,length:course.getLength(),start:gt_,raceTime:0,live:null};
 tickDerby(root.userData.derby,gt_);
}
const derbyPhysicsStep=1/120,derbyTruckHealth=1600;
function derbyWheelGround(x,z,sine,cosine){
 const radius=derbyTireRadius*derbyTruckScale;
 let height=derbyFloor(x,z)+radius;
 for(const step of [-.8,-.55,-.28,.28,.55,.8]){
  const offset=step*radius,cap=Math.sqrt(radius*radius-offset*offset);
  height=Math.max(height,derbyFloor(x+sine*offset,z+cosine*offset)+cap);
 }
 return height;
}
function stepDerbyTruck(derby,truck,dt){
 const {root,chassis,wheels}=truck,reset=dt===0;
 const fraction=truck.distance/derby.length,course=derby.course;
 course.getPointAt(fraction%1,truck.position);
 course.getPointAt((fraction+.002)%1,truck.ahead);
 const axis=truck.axis.subVectors(truck.ahead,truck.position).normalize(),sine=axis.x,cosine=axis.z;
 const {x,z}=truck.position,scale=derbyTruckScale;
 let front=0,rear=0,left=0,right=0,support=0;
 for(const wheel of wheels){
  const contact=wheel.userData.contact,offsetX=wheel.position.x*scale,offsetZ=wheel.position.z*scale;
  const wx=x+offsetX*cosine+offsetZ*sine,wz=z-offsetX*sine+offsetZ*cosine;
  const ground=derbyWheelGround(wx,wz,sine,cosine);
  if(reset){contact.height=ground;contact.velocity=0}
  else{
   const oldHeight=contact.height;
   contact.velocity-=18.5*dt;
   contact.height+=contact.velocity*dt;
   if(contact.height<=ground){
    if(contact.velocity<-3.3&&oldHeight>contact.ground+.07)truck.landing=Math.max(truck.landing,-contact.velocity);
    contact.height=ground;
    contact.velocity=Math.max((ground-contact.ground)/dt*.89,0);
   }
  }
  contact.ground=ground;
  const extension=contact.height-derbyTireRadius*scale;
  if(offsetZ>0)front+=extension/2;else rear+=extension/2;
  if(offsetX>0)right+=extension/2;else left+=extension/2;
  support=Math.max(support,derbyFloor(wx,wz));
 }
 const pitch=Math.atan2(rear-front,2.67*scale),camber=Math.atan2(right-left,2.90*scale);
 const targetBody=(front+rear)*.5+.06;
 if(reset){
  truck.bodyHeight=targetBody;truck.bodyVelocity=0;truck.landing=0;
  chassis.rotation.set(pitch,0,camber);
 }else{
  truck.bodyVelocity+=((targetBody-truck.bodyHeight)*120-truck.bodyVelocity*16)*dt;
  truck.bodyHeight=Math.max(truck.bodyHeight+truck.bodyVelocity*dt,support-1.35);
  chassis.rotation.x+=(pitch-chassis.rotation.x)*Math.min(1,dt*14);
  chassis.rotation.z+=(camber-chassis.rotation.z)*Math.min(1,dt*14);
 }
 root.position.set(x,truck.bodyHeight,z);
 root.rotation.y=Math.atan2(sine,cosine);
 truck.speed=cl(9.8+Math.sin(fraction*Math.PI*8)*.9+pitch*2.3,8.5,12);
 truck.distance+=truck.speed*dt;
}
function poseDerbyTruck(truck){
 const {chassis,wheels,mount,end,linkMount,segment,up}=truck;
 chassis.updateMatrix();
 for(const wheel of wheels){
  const data=wheel.userData.contact;
  wheel.position.y=(data.height-truck.bodyHeight)/derbyTruckScale;
  wheel.rotation.x=truck.distance/(derbyTruckScale*derbyTireRadius)%6.283185;
  mount.set(data.side*.83,1.70,data.z*.88).applyMatrix4(chassis.matrix);
  end.set(data.side*1.34,wheel.position.y,data.z);
  segment.subVectors(end,mount);data.shock.position.copy(mount).addScaledVector(segment,.5);
  data.shock.scale.y=segment.length();
  data.shock.quaternion.setFromUnitVectors(up,segment.normalize());
  linkMount.set(data.side*.48,1.43,data.z*.69).applyMatrix4(chassis.matrix);
  segment.subVectors(end,linkMount);data.link.position.copy(linkMount).addScaledVector(segment,.5);
  data.link.scale.y=segment.length();
  data.link.quaternion.setFromUnitVectors(up,segment.normalize());
 }
}
const derbyHitRay=new THREE.Ray(),derbyHitBox=new THREE.Box3(),derbyHitMatrix=new THREE.Matrix4(),derbyHitPoint=V();
function derbyTruckRay(origin,dir,limit){
 const derby=mapG?.userData.derby;
 if(sel.map!==DERBY||!derby||!derby.live)return null;
 let result=null;
 for(const truck of derby.trucks){
  if(!truck.root.visible||Math.abs(truck.root.position.x)>46)continue;
  truck.root.updateWorldMatrix(true,false);
  derbyHitMatrix.copy(truck.root.matrixWorld).invert();
  derbyHitRay.set(origin,dir).applyMatrix4(derbyHitMatrix);
  for(const [x0,y0,z0,x1,y1,z1] of [[-1.13,.78,-1.95,1.13,3.14,1.98],[-1.82,-.27,-2.35,-1.07,2.19,-.31],[1.07,-.27,-2.35,1.82,2.19,-.31],[-1.82,-.27,.29,-1.07,2.19,2.34],[1.07,-.27,.29,1.82,2.19,2.34]]){
   derbyHitBox.min.set(x0,y0,z0);derbyHitBox.max.set(x1,y1,z1);
   const hit=derbyHitRay.intersectBox(derbyHitBox,derbyHitPoint);
   if(!hit)continue;
   const distance=hit.applyMatrix4(truck.root.matrixWorld).distanceTo(origin);
   if(distance<limit){limit=distance;result={asset:truck,distance,kind:'truck'}}
  }
 }
 return result;
}
function derbyTruckExplosion(point){
 JX.explode?.(point,{R:8,c:0xff8334});
 burst(point,42,0xff9e42,12,1.35,.55);
 burst(point,24,0x313038,7,1.8,.9);
 const distance=point.distanceTo(C.position);
 if(distance<95){
  snd({n:[[.85,'lowpass',620,.42],[.55,'bandpass',1450,.24,.07]],o:[['sine',106,28,.77,.34]]},1-distance/105);
  if(distance<30)shake=Math.max(shake,.9*(1-distance/40));
 }
}
function damageDerbyTruck(truck,amount){
 if(truck.health<=0)return;
 if(netOn&&!isHost){
  netSend({t:'tdh',i:truck.index,s:truck.serial,d:Math.round(Math.min(400,amount))});
  return;
 }
 truck.health=Math.max(0,truck.health-amount);
 if(truck.health>0)return;
 const point=truck.root.position.clone().add(V(0,1.45,0));
 truck.root.visible=false;derbyTruckExplosion(point);feed('Monster truck destroyed');
 if(netOn)netSend({t:'tdx',i:truck.index,s:truck.serial,x:point.x,y:point.y,z:point.z});
}
function derbyNetDamage(packet){
 if(!isHost||!run||over||sel.map!==DERBY)return;
 const truck=mapG?.userData.derby?.trucks[packet.i],actor=bots.find(b=>b.net&&b.id===packet.id&&b.al);
 if(!truck||!actor||truck.serial!==packet.s||Math.abs(truck.root.position.x)>47)return;
 if(truck.root.position.distanceTo(V(actor.x,actor.y,actor.z))<=120)damageDerbyTruck(truck,packet.d);
}
function derbyNetExplosion(packet){
 const truck=mapG?.userData.derby?.trucks[packet.i];
 if(!run||over||!truck||truck.serial!==packet.s||![packet.x,packet.y,packet.z].every(n=>Number.isFinite(n)&&Math.abs(n)<90))return;
 truck.health=0;truck.root.visible=false;
 derbyTruckExplosion(V(packet.x,packet.y,packet.z));feed('Monster truck destroyed');
}
function tickDerby(derby,time){
 if(!derby)return;
 const age=time-derby.start,live=run&&sel.map===DERBY,race=live?t0:age;
 derby.material.uniforms.uTime.value=age;
 if(derby.live!==live||race+1e-7<derby.raceTime){
  derby.raceTime=0;derby.live=live;
  for(const truck of derby.trucks){
   truck.distance=derby.length*(.026+truck.index/3);
   truck.serial=0;truck.repaint(0);truck.health=derbyTruckHealth;truck.tunnel=0;truck.root.visible=true;
   stepDerbyTruck(derby,truck,0);
   truck.previous.copy(truck.root.position);
  }
 }
 for(const truck of derby.trucks)truck.previous.copy(truck.root.position);
 // Keep tire contacts stable at different frame rates.
 const budget=Math.min(32,Math.floor((race-derby.raceTime+1e-7)/derbyPhysicsStep));
 for(let step=0;step<budget;step++){
  for(const truck of derby.trucks)stepDerbyTruck(derby,truck,derbyPhysicsStep);
  derby.raceTime+=derbyPhysicsStep;
 }
 for(const truck of derby.trucks){
  poseDerbyTruck(truck);
  const tx=truck.root.position.x,tz=truck.root.position.z;
  if(Math.abs(tx)>53&&Math.abs(tz)<11&&!truck.tunnel){
   truck.tunnel=Math.sign(tx);truck.serial++;truck.repaint(truck.serial);
   truck.health=derbyTruckHealth;
  }else if(Math.abs(tx)<45)truck.tunnel=0;
  truck.root.visible=truck.health>0;
  if(!truck.root.visible)continue;
  if(!live||paused&&!netOn||breachCombatLocked())continue;
  const {x,y,z}=truck.root.position;
  if(truck.health<derbyTruckHealth*.36&&time>=(truck.smokeAt||0)){
   burst(V(x,y+3,z),3,0x403c43,2,.9,.42);
   truck.smokeAt=time+.12;
  }
  const sine=Math.sin(truck.root.rotation.y),cosine=Math.cos(truck.root.rotation.y);
  if(truck.landing){
   const distance=Math.hypot(C.position.x-x,C.position.z-z);
   if(distance<30&&!paused&&!document.hidden){
    snd({n:[[.19,'lowpass',490,.23],[.16,'bandpass',670,.13,.02]],o:[['sine',78,38,.16,.15]]},1-distance/30);
    burst(V(x,derbyFloor(x,z)+.2,z),8,0xa57b58,3,.55,.16);
   }
   truck.landing=0;
  }
  const hitsTruck=actor=>{
   const dx=actor.x-x,dz=actor.z-z,previous=truck.previous;
   const vertical=actor.y+1.64>Math.min(y,previous.y)+.12&&actor.y<Math.max(y,previous.y)+4.75;
   return vertical&&Math.abs(dx*cosine-dz*sine)<3.0&&Math.abs(dx*sine+dz*cosine)<3.25+Math.hypot(x-previous.x,z-previous.z);
  };
  if(!P.dead&&hitsTruck(P)){feed('Hit by a monster truck');lastAtk='';lastBot=null;die()}
  if(!netOn||isHost)for(const bot of bots){
   if(bot.net||!bot.al||!hitsTruck(bot))continue;
   teamDamage.delete(supportId(bot));bot.al=0;bot.dc=(bot.dc||0)+1;bot.rt=2.5;bodyFall(bot);
  }
 }
 for(let i=0;i<derby.fires.length;i++){
  const phase=(age+i*.71)%5.5,jet=derby.fires[i];
  jet.visible=phase<1.55;
  if(jet.visible)jet.scale.y=.32+.72*Math.sin(Math.PI*phase/1.55);
 }
}

/* the zombie map is only for Zombies, and Zombies only plays on it */
function restoreSel(){if(selKeep){Object.assign(sel,selKeep);selKeep=null}fixZM()}
function mapSupportsMode(map,gameMode){
 if(!map||typeof gameMode!=='string')return false;
 if(gameMode==='arena'||gameMode.startsWith('mod-mode:'))
  return map.modModes?map.modModes.some(value=>value!=='Zombies'):!map.zm;
 return map.modModes?map.modModes.includes(gameMode):!!map.zm===(gameMode==='Zombies');
}
function fixZM(gameMode=sel.mode){
 if(gameMode===RELAY_BREACH&&!window.SD_MOD_SESSION){sel.map=SWITCHYARD;sel.rp=0;return}
 if(gameMode==='Zombies'){
  if(!mapSupportsMode(MAPS[sel.map],'Zombies'))
   sel.map=mapSupportsMode(MAPS[sel.zmap],'Zombies')?sel.zmap:Object.keys(MAPS).find(id=>mapSupportsMode(MAPS[id],'Zombies'))??sel.map;
  sel.rp=0;
 }else if(MAPS[sel.map]&&!mapSupportsMode(MAPS[sel.map],gameMode)){
  sel.map=Object.keys(MAPS).find(id=>mapSupportsMode(MAPS[id],gameMode))??'Blockfort';
 }
}
/* ---------- state ---------- */
var L={p:'AR',s:'MG',pa:['Extended Mag'],sa:[],g:'Frag',pk:['Scavenger']},sel={mode:'Slayer',map:'Blockfort'};
var PRE={'Balanced':{p:'AR',s:'MG',pa:['Extended Mag'],sa:[],g:'Frag',pk:['Scavenger','Marathon']},'Rusher':{p:'SMG',s:'MP',pa:['Compensator','Fast Hands','Extended Mag'],sa:['Fast Hands'],g:'Impact',pk:['Marathon','Spring Legs','Overshield']},'Sharpshooter':{p:'BR',s:'MG',pa:['Long Barrel','Laser Sight','Compensator'],sa:['Hollow Point'],g:'Frag',pk:['Overshield','Scavenger']},'Brawler':{p:'SG',s:'MP',pa:['Extended Mag','Fast Hands','Laser Sight'],sa:[],g:'Impact',pk:['Overshield','Marathon','Scavenger']}};
var LIM={pa:3,sa:2,pk:3};
var cost=()=>1+(L.s?1:0)+L.pa.length+L.sa.length+(L.g?1:0)+L.pk.length;
var desc=w=>`${Math.round(w.d)}${w.pel>1?'×'+w.pel:''} dmg · ${Math.round(60/w.r)} rpm · ${w.m} rounds`;
function chip(a,v,n,t,on){const lk=typeof unlocked=='function'&&!unlocked(v);return`<button class="c ${on?'on':''}${lk?' lk':''}" data-a="${a}" data-v="${v}"><b>${n}</b><i>${lk?'Unlocks at level '+UNL[v]+(prof.tok>0?' · tap to use a token':''):t}</i></button>`}
function ui(){saveSet()}
document.addEventListener('click',e=>{const b=e.target.closest('.c');if(!b)return;if(b.classList.contains('lk')){if(b.dataset.v&&typeof tokenSpend=='function')tokenSpend(b.dataset.v);return}const a=b.dataset.a,v=b.dataset.v;
 if(a==='mode'||a==='map'){
  const f=a==='mode'?'rm':'rp';
  if(v==='?')sel[f]=1;else{sel[a]=v;sel[f]=0;if(a==='mode'&&window.SD_MOD_SESSION)modSelectMode(v)}
  fixZM();saveSet();renderMatchSetup();
  return;
 }
 const o=JSON.stringify(L);
 if(a=='p'){L.p=v;L.pa=L.pa.filter(k=>attachmentFits(v,k))}else if(a=='s'||a=='g'){L[a]=L[a]==v?null:v;if(a==='s')L.sa=L.sa.filter(k=>attachmentFits(L.s,k))}
 else if(a==='pa'||a==='sa'){
  const weapon=a==='pa'?L.p:L.s;
  if(!attachmentFits(weapon,v))return;
  const list=L[a],next=list.filter(part=>!attachmentsConflict(part,v));
  if(!list.includes(v)){
   if(next.length>=LIM[a]){const notice=$('#attachment-feedback');if(notice)notice.textContent='Remove an attachment to free a slot.';return}
   next.push(v);
  }
  L[a]=next;
 }else{const r=L[a],i=r.indexOf(v);if(i>=0)r.splice(i,1);else if(r.length<LIM[a])r.push(v)}
 if(cost()>10){L=JSON.parse(o);ui();const points=$('#loadoutPoints');if(points){points.classList.add('bad');points.textContent='10-point limit reached'}return}
 ui()});
function saveSet(){if(!loadedSet)return;try{localStorage.setItem('sd-load',JSON.stringify({L:L,sel:{...(selKeep||sel),zmap:sel.zmap,zguide:sel.zguide},aa:$('#aa').value,sn:$('#sn').value,fv:$('#fv').value}))}catch(e){}}
var loadedSet=0;function loadSet(){try{const sv=JSON.parse(localStorage.getItem('sd-load'));if(sv){if(sv.L&&W[sv.L.p]&&Array.isArray(sv.L.pa)&&Array.isArray(sv.L.sa)&&Array.isArray(sv.L.pk))L=sv.L;if(sv.sel){const savedMap=currentMapName(sv.sel.map);if(MAPS[savedMap])sel.map=savedMap;const savedZ=currentMapName(sv.sel.zmap||sv.sel.map);if(savedZ==='The Lockbox')sel.zmap=ROOM_CHALLENGE;else if(['Hollow Estate','London',ROOM_CHALLENGE,JUPITER_MAP].includes(savedZ))sel.zmap=savedZ;sel.zguide=sv.sel.zguide==='directed'?'directed':'normal';if(MODES[sv.sel.mode])sel.mode=sv.sel.mode;sel.rm=sv.sel.rm?1:0;sel.rp=sv.sel.rp?1:0}if(sv.aa!=null)$('#aa').value=sv.aa;if(sv.sn!=null)$('#sn').value=sv.sn;if(sv.fv!=null)$('#fv').value=sv.fv}}catch(e){}
loadedSet=1;try{if(typeof sanitize=='function')sanitize()}catch(e){}ui()}

/* ===================== boomtown.js ===================== */
/* ---------- Boomtown (large): bat-wing layout traced from the reference mini-map; two enterable two-story houses, cars on the central street ---------- */
(()=>{const S1=1.4,N=40,H0=40*S1,CS=2*H0/N;
const PO=[[-29.25,-16.35],[-11.6,-10.1],[-6.4,-13.1],[.75,-15],[8.6,-12.75],[12,-11.6],[29.25,-16.1],[34.9,-7.3],[37.9,2.25],[11.25,9.75],[6.75,8.85],[6.4,15.6],[-4.9,15.75],[-5.25,9.75],[-10.5,7.9],[-11.25,10.5],[-37.5,1.9],[-33.75,-9.75]].map(([x,z])=>[x*S1,z*S1]);
const inside=(x,z)=>{let c=0;for(let i=0,j=PO.length-1;i<PO.length;j=i++){const[a,b]=PO[i],[p,q]=PO[j];if((b>z)!=(q>z)&&x<(p-a)*(z-b)/(q-b)+a)c=!c}return c};
MAPS.Boomtown={d:'Large bat-wing suburb: two 2-story houses, cars on the central street',H:H0,sky:0xe3c9a0,gr:0xb59d6c,bc:0xc2b48f,fb:[[-37.8,-1.4],[43.4,-2.8]],zn:[[-37.8,-1.4],[3,-3],[43.4,-2.8]],inside,open:1,facade:1,
 deco(){const a=[];let s=11;const r=()=>(s=(s*16807)%2147483647)/2147483647,near=(x,z)=>{for(const[dx,dz]of[[0,0],[7,0],[-7,0],[0,7],[0,-7],[5,5],[-5,5],[5,-5],[-5,-5]])if(inside(x+dx,z+dz))return 1;return 0};
  for(let k=0;k<500&&a.length<280;k++){const x=(r()*2-1)*135,z=(r()*2-1)*135;if(near(x,z))continue;if(r()<.4){const w=7+r()*5,d=6+r()*4,h=3.2+r()*1.6;a.push([x,z,w,d,h,0,[0x8a6a45,0x9a7a55,0x7a5a3a][(r()*3)|0]]);a.push([x,z,w+.8,d+.8,h+.6,h,0x5a3a2a])}else{a.push([x,z,.5,.5,3,0,0x6b4a2b]);a.push([x,z,3.4,3.4,6,3,0x5a8a3a])}}
  for(let k=0;k<12;k++){const t=k/12*6.283;a.push([Math.cos(t)*160,Math.sin(t)*160,70,70,16+r()*10,0,0xa08a5a])}return a},
 b(){
 const a=[],bxr=(x0,x1,z0,z1,top,y0,col)=>a.push([(x0+x1)/2,(z0+z1)/2,x1-x0,z1-z0,top,y0,col]);
 /* wall along x (hz=1) or z (hz=0) with openings [centre,width,bottom,top] */
 const wall=(hz,cx,cz,len,t,y0,y1,ops,col)=>{const c0=(hz?cx:cz)-len/2;let cur=c0;const add=(s,e,lo,hi)=>{if(e-s<.02||hi-lo<.02)return;const c=(s+e)/2,l=e-s;a.push(hz?[c,cz,l,t,hi,lo,col]:[cx,c,t,l,hi,lo,col])};
  for(const[c,w,b,tp]of ops.slice().sort((p,q)=>p[0]-q[0])){const s=(hz?cx:cz)+c-w/2,e=s+w;add(cur,s,y0,y1);add(s,e,y0,b);add(s,e,tp,y1);cur=e}add(cur,c0+len,y0,y1)};
 /* two-story house; s=+1 when the street is on the +x side, -1 when on the -x side */
 const house=(cx,cz,w,d,s,col,roof)=>{const T=.4,hx=w/2,hz=d/2,xi=cx+s*hx,xo=cx-s*hx,L=(h,x,z,len,y0,y1,ops)=>wall(h,x,z,len,T,y0,y1,ops,col);
  L(0,xi,cz,d,0,3.2,[[-5.5,2,1,2.4],[0,1.9,0,2.5],[5.5,2,1,2.4]]);L(0,xi,cz,d,3.5,6.5,[[-5.5,2.2,4.5,6],[0,2.2,4.5,6],[5.5,2.2,4.5,6]]);
  L(0,xo,cz,d,0,3.2,[[-4,1.9,0,2.5],[4.5,2,1,2.4]]);L(0,xo,cz,d,3.5,6.5,[[-4,2.2,4.5,6],[4.5,2.2,4.5,6]]);
  for(const zz of[cz-hz,cz+hz]){L(1,cx,zz,w,0,3.2,[[0,2,1,2.4]]);L(1,cx,zz,w,3.5,6.5,[[0,2.2,4.5,6]])}
  const xs=xo+s*1.6,zs=cz+hz-.7,zn=zs-6.05;for(let i=0;i<11;i++)bxr(xs-1.1,xs+1.1,zn+.55*i,zn+.55*(i+1),(i+1)*.3,0,0x8a6a45);
  const hx0=xs-1.1,hx1=xs+1.1,hz0=zn,hz1=zs+.3,x0=cx-hx,x1=cx+hx,z0=cz-hz,z1=cz+hz,fl=0x9a948a;
  bxr(x0,hx0,z0,z1,3.5,3.2,fl);bxr(hx1,x1,z0,z1,3.5,3.2,fl);bxr(hx0,hx1,z0,hz0,3.5,3.2,fl);bxr(hx0,hx1,hz1,z1,3.5,3.2,fl);
  bxr(x0,x1,z0,z1,6.8,6.5,roof);bxr(cx-1.7,cx+1.7,cz+1.45,cz+2.55,.9,0,0x6b5b4b);bxr(cx-1,cx+1,cz-2.6,cz-1.4,4.4,3.5,0x5a4a3a)};
 /* cars: lower body + dark cabin (vans are one tall box) */
 const car=(x,z,alongZ,len,col,van)=>{const W=1.9,bw=alongZ?W:len,bd=alongZ?len:W;if(van){a.push([x,z,alongZ?2.3:len,alongZ?len:2.3,2.3,0,col]);return}
  a.push([x,z,bw,bd,1,0,col]);a.push([x,z,alongZ?W*.9:len*.5,alongZ?len*.5:W*.9,1.65,1,0x27333c])};
 for(const[x,z,w,d,h]of[[-31.4,-7.75,5.8,4.3,4],[-26.25,3.9,4.1,4,3.5],[-23.45,-13.5,2.9,2.2,3],[21.9,-12.3,3.35,3.9,3.5],[27.55,4.3,1.9,2.35,3]])a.push([x*S1,z*S1,w*S1,d*S1,h]);
 for(const[x,z]of[[-6,-3],[7,-6],[24,0],[-24,-3]])a.push([x*S1,z*S1,2.6,2.6,1]);
 for(const[x,z,az,l,c,v]of[[2.7,-.3,1,7,0xd9d4c4,1],[-2,8.7,1,4.6,0xb23a2e],[-1.1,-12.3,1,4.6,0x2f5f9e],[1.2,19.5,0,4.6,0xd9b13b],[7,-4,0,4.6,0x3a7a4a],[-6,3,0,4.6,0x8a8d93],[5,13,1,4.6,0xb23a2e],[-4,-7,0,4.6,0xd9b13b]])car(x,z,az,l,c,v);
 house(-18.2,-.7,15,17,1,0x9fc49a,0x6b7a62);house(21.3,-.7,15,17,-1,0xd9c97c,0x7a5a4a);
 /* perimeter along the traced outline: cars and bollards just outside the playable cells */
 const ins=(i,j)=>i>=0&&i<N&&j>=0&&j<N&&inside(-H0+(i+.5)*CS,-H0+(j+.5)*CS);let sd=0;
 for(let j=-1;j<N;j++){let s0=-1,e0=0;for(let i=0;i<=N;i++){const e=i<N&&ins(i,j)!=ins(i,j+1)?(ins(i,j)?1:-1):0;if(s0>=0&&e!=e0){const zz=-H0+(j+1)*CS+e0*.9;barrierLine(a,-H0+s0*CS-.6,zz,-H0+i*CS+.6,zz,sd++);s0=-1}if(e&&s0<0){s0=i;e0=e}}}
 for(let i=-1;i<N;i++){let s0=-1,e0=0;for(let j=0;j<=N;j++){const e=j<N&&ins(i,j)!=ins(i+1,j)?(ins(i,j)?1:-1):0;if(s0>=0&&e!=e0){const xx=-H0+(i+1)*CS+e0*.9;barrierLine(a,xx,-H0+s0*CS-.6,xx,-H0+j*CS+.6,sd++);s0=-1}if(e&&s0<0){s0=j;e0=e}}}
 return a}};
try{const sv=JSON.parse(localStorage.getItem('sd-load'));if(sv&&sv.sel&&(sv.sel.map=='Boomtown'||sv.sel.map=='Nuketown')){sel.map='Boomtown';ui()}}catch(e){}})();

/* ===================== engine.js ===================== */
/* ---------- engine ---------- */
var R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});R.setPixelRatio(Math.min(devicePixelRatio,1.5));R.setSize(innerWidth,innerHeight);document.body.prepend(R.domElement);
R.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||
 (run&&mode!=='Zombies'&&!window.SD_MOD_SESSION?Math.floor(a.z*4096)-Math.floor(b.z*4096):0)||
 a.material.id-b.material.id||a.z-b.z||a.id-b.id);
var S=new THREE.Scene(),C=new THREE.PerspectiveCamera(78,innerWidth/innerHeight,.03,200);C.rotation.order='YXZ';S.add(C);S.updateMatrix();S.matrixAutoUpdate=false;
const lowMaterials=new WeakMap(),lowTerrainMaps=new WeakMap(),weaponEyeSources=new WeakMap();
const lambertFields=['map','alphaMap','lightMap','lightMapIntensity','aoMap','aoMapIntensity',
 'emissiveMap','wireframe','wireframeLinewidth','wireframeLinecap','wireframeLinejoin','skinning',
 'morphTargets','morphNormals'];
function cacheLowMaterial(source,material){
 lowMaterials.set(source,material);
 function disposeLow(){
  source.removeEventListener('dispose',disposeLow);
  lowMaterials.delete(source);
  material.dispose();
 }
 source.addEventListener('dispose',disposeLow);
 return material;
}
function lowDrawMaterial(source){
 let material=lowMaterials.get(source);
 if(!material&&source.isMeshStandardMaterial&&!source.isMeshPhysicalMaterial){
  const eyeSource=weaponEyeSources.get(source);
  if(eyeSource)material=weaponEyeMaterial(lowDrawMaterial(eyeSource));
  else{
   material=new nativeLambertMaterial();
   THREE.Material.prototype.copy.call(material,source);
   for(const field of lambertFields)if(source[field]!==undefined)material[field]=source[field];
   const maps=lowTerrainMaps.get(source);
   if(maps){
    material.customProgramCacheKey=()=> 'low-terrain-layers';
    material.onBeforeCompile=shader=>terrainColorShader(shader,maps);
   }
  }
  // Share colors so live tint and hit flashes update both quality levels.
  material.color=source.color;
  material.emissive=source.emissive;
  cacheLowMaterial(source,material);
 }
 if(!material)return source;
 material.opacity=source.opacity;
 if(material.isMeshLambertMaterial)material.emissiveIntensity=source.emissiveIntensity;
 return material;
}
const drawWorldBuffer=R.renderBufferDirect;
function drawLowWorldBuffer(camera,scene,geometry,material,object,group){
 if(scene===S)material=lowDrawMaterial(material);
 drawWorldBuffer.call(this,camera,scene,geometry,material,object,group);
}
var hemi=new THREE.HemisphereLight(0xffffff,0x445566,.85);S.add(hemi);var sun=new THREE.DirectionalLight(0xffffff,.7);sun.position.set(30,50,20);S.add(sun);
addEventListener('resize',()=>{
 R.setSize(innerWidth,innerHeight);
 C.aspect=innerWidth/Math.max(1,innerHeight);
 C.updateProjectionMatrix();
});
function splitCameraFov(fov,aspect){
 if(!window.SD_SPLIT||aspect<=2.35)return fov;
 const radians=Math.PI/360;
 return Math.atan(Math.tan(fov*radians)*2.35/aspect)/radians;
}
var sg=new THREE.SphereGeometry(1,12,8),bg=new THREE.BoxGeometry(1,1,1);
const FP_REST={x:.185,y:-.169,z:-.608};
// A camera-centred scale preserves the projected pose while keeping held geometry
// inside the player collider. World-space muzzle and tracer queries inherit it.
const viewRig=new THREE.Group();viewRig.scale.setScalar(.18);C.add(viewRig);
function flashTexture(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
 const ctx=canvas.getContext('2d'),glow=ctx.createRadialGradient(48,48,0,48,48,47);
 glow.addColorStop(0,'white');glow.addColorStop(.22,'#fffbd2');glow.addColorStop(.5,'#ffb854a0');glow.addColorStop(1,'#ff791000');
 ctx.fillStyle=glow;ctx.fillRect(0,0,96,96);ctx.fillStyle='#fffdea';ctx.beginPath();
 for(let i=0;i<14;i++){const a=i*Math.PI/7,r=i%2?7:22+(i*7)%22;ctx.lineTo(48+r*Math.cos(a),48+r*Math.sin(a))}
 ctx.closePath();ctx.fill();return new THREE.CanvasTexture(canvas);
}
var gun=new THREE.Group(),gf=new THREE.Sprite(new THREE.SpriteMaterial({map:flashTexture(),color:0xffdd88,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false,fog:false}));
gf.scale.set(.32,.32,1);gf.renderOrder=110;gf.visible=false;gun.add(gf);viewRig.add(gun);
var sdGameRuntime;
var bobP=0,landD=0,cRoll=0,wasOn=1,selKeep=null,relT=0,mapG,bx=[],H=30,bots=[],fx=[],grs=[],wp=[],cur=0,rel=0,nf=0,P={},yaw=0,pitch=0,kick=0,fr=1,AA=1,sens=1,run=0,paused=0,over=0,mode,t0=0,kills=0,deaths=0,shots=0,hits=0,wave=0,tl=90,gc=0,dmA=0,hmT=0,lastHit=0,tg=null;
var key={},CONE=.06;var trig=0,fresh=0;
function combatTrigger(){return !ST.mapOn&&(trig||key.Fire||key.TouchFire||key.FireTap)}
function jumpHeld(){return key.Space||key.TouchJump}
function interactHeld(){return key.KeyF||key.TouchUse}
var ac;function beep(f,d,ty,v){try{ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain();o.type=ty||'square';o.frequency.setValueAtTime(f,ac.currentTime);o.frequency.exponentialRampToValueAtTime(f/2,ac.currentTime+d);g.gain.setValueAtTime((v||.05)*vol,ac.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d);o.connect(g).connect(PlayerAudio.output(ac));o.start();o.stop(ac.currentTime+d)}catch(e){}}
function eff(k,at){
 const attachments=fittedAttachments(k,at),w={...W[k],ad:1,streakDamage:1,k,attachments};
 for(const a of attachments)for(const p in A[a])if(p!=='t')w[p]*=A[a][p];
 w.m=Math.max(1,Math.round(w.m));
 return w;
}
/* head and body hit spheres [headPos, bodyPos, headRadius, bodyRadius] that follow the stance of other players (crouch, slide, prone, dive) and the height they are really at */
function hitPts(b){if(b.isKey)return jupiterKeyHitPoints(b);if(b.practice)return[V(b.x,1.72,b.z),V(b.x,1.02,b.z),.18,.39];if(b.zquestBoss)return zQuestHitPoints(b);if(b.vaultPose)return lockboxVaultHitPts(b);const pc=b.pc||0,psl=b.psl||0,pp=b.pp||0,y=b.y||0,ry=b.ry==null?0:b.ry,fx=Math.sin(ry),fz=Math.cos(ry),sc=b.big?1.35:1;/* brutes are modelled 1.35x larger, so their head sits higher and their body is wider */
 const sh=(1-pp),hy=y+((1.75-.34*pc-.62*psl)*sh+.34*pp)*sc,by=y+((.95-.26*pc-.42*psl)*sh+.26*pp)*sc,hf=.8*pp*sc;
 return[V(b.x+fx*hf,hy,b.z+fz*hf),V(b.x,by,b.z),.3*sc,(.65-.3*pp-.08*pc)*sc]}
function buildMap(){if(typeof skClearChopperWrecks==='function')skClearChopperWrecks();if(sel.map===DERBY)prepareArenaCrowd();resetImpactMarks();sdGameRuntime?.clearWorld();if(mapG){S.remove(mapG);if(typeof gfxDispose=='function')gfxDispose(mapG)}const M=MAPS[sel.map];H=M.H;C.far=M.viewDistance??200;C.updateProjectionMatrix();mapG=new THREE.Group();mapG.matrixAutoUpdate=false;S.add(mapG);S.background=new THREE.Color(M.sky);S.fog=new THREE.Fog(M.fogColor??M.sky,M.fogN??30,M.fogF||(M.open?170:110));bx=[];
 M._v=[];const list=M.b();for(const [x,z,w,d,h,y0=0,,_k] of list)bx.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h,y0,pl:_k=='n'?1:0});
 gfxMap(M,list);if(M.post)M.post(mapG)}
/* Keep movement candidates in map order, and prune long rays with a hierarchy of bounds. */
const collisionCellSize=4,collisionPadding=.5,collisionRowStride=65536,emptyCollisionCell=[];
let indexedBoxes=null,collisionCells,collisionTree,collisionRevision=0,discardedCollisions=0;
function collisionKey(x,z){return Math.floor(z/collisionCellSize)*collisionRowStride+Math.floor(x/collisionCellSize)}
function indexCollisions(){
 if(indexedBoxes===bx)return;
 indexedBoxes=bx;collisionCells=new Map();collisionRevision++;discardedCollisions=0;
 for(let i=0;i<bx.length;i++){
  const b=bx[i],x0=Math.floor((b.x0-collisionPadding)/collisionCellSize),x1=Math.floor((b.x1+collisionPadding)/collisionCellSize),
   z0=Math.floor((b.z0-collisionPadding)/collisionCellSize),z1=Math.floor((b.z1+collisionPadding)/collisionCellSize);
  b.collisionOrder=i;
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const key=z*collisionRowStride+x,cell=collisionCells.get(key);
   if(cell)cell.push(b);else collisionCells.set(key,[b]);
  }
 }
 const solid=bx.filter(b=>!b.pl);
 collisionTree=solid.length?collisionBranch(solid):null;
}
function removeCollisionBoxes(removed){
 const previous=bx;
 bx=bx.filter(b=>!removed.has(b));
 if(indexedBoxes!==previous)return;
 // Reuse stable cell order and ray bounds until enough geometry is gone to compact them.
 discardedCollisions+=removed.size;
 if(discardedCollisions*4>=bx.length)return;
 for(const b of removed)b.collisionRemoved=true;
 indexedBoxes=bx;collisionRevision++;
}
function collisionBranch(boxes){
 const node={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity,y0:Infinity,h:-Infinity};
 for(const b of boxes){
  node.x0=Math.min(node.x0,b.x0);node.x1=Math.max(node.x1,b.x1);
  node.z0=Math.min(node.z0,b.z0);node.z1=Math.max(node.z1,b.z1);
  node.y0=Math.min(node.y0,b.y0||0);node.h=Math.max(node.h,b.h);
 }
 if(boxes.length<=8){node.boxes=boxes;return node}
 const splitX=node.x1-node.x0>=node.z1-node.z0;
 boxes.sort(splitX?(a,b)=>a.x0+a.x1-b.x0-b.x1:(a,b)=>a.z0+a.z1-b.z0-b.z1);
 const mid=boxes.length>>1;
 node.left=collisionBranch(boxes.slice(0,mid));node.right=collisionBranch(boxes.slice(mid));
 return node;
}
function mv(o,dx,dz,r){
 const arena=mode==='Zombies'&&zq?.main?.fight&&zQuestInArena(o.x,o.z);
 const ramp=MAPS[sel.map].rampHeight;
 if(ramp&&(dx||dz)){
  const limit=(o.y||0)+.4;
  if(ramp(o.x+dx,o.z+dz)>limit){
   if(dx&&ramp(o.x+dx,o.z)<=limit)dz=0;
   else if(dz&&ramp(o.x,o.z+dz)<=limit)dx=0;
   else dx=dz=0;
  }
 }
 const meshCollision=mapG?.userData.meshCollision;
 if(meshCollision)meshCollision.move(o,dx,dz,r);else{o.x+=dx;o.z+=dz}
 indexCollisions();
 let key=collisionKey(o.x,o.z),cell=collisionCells.get(key)||emptyCollisionCell,last=-1;
 const y=o.y||0,wide=r>collisionPadding;
 for(let i=0;i<(wide?bx.length:cell.length);i++){
  const b=wide?bx[i]:cell[i],n=b.collisionOrder;
  if(b.collisionRemoved||n<=last||y>=b.h-.31||y+1.8<=(b.y0||0))continue;
  const left=o.x-(b.x0-r),right=b.x1+r-o.x,back=o.z-(b.z0-r),front=b.z1+r-o.z;
  if(left<=0||right<=0||back<=0||front<=0)continue;
  const nearest=Math.min(left,right,back,front);
  if(nearest===left)o.x=b.x0-r;else if(nearest===right)o.x=b.x1+r;
  else if(nearest===back)o.z=b.z0-r;else o.z=b.z1+r;
  const nextKey=collisionKey(o.x,o.z);
  if(!wide&&nextKey!==key){key=nextKey;cell=collisionCells.get(key)||emptyCollisionCell;last=n;i=-1}
 }
 if(arena){
  o.x=cl(o.x,ZMAIN_ARENA_X-ZMAIN_EDGE+r,ZMAIN_ARENA_X+ZMAIN_EDGE-r);
  o.z=cl(o.z,-ZMAIN_EDGE+r,ZMAIN_EDGE-r);return;
 }
 MAPS[sel.map].contain?.(o,r);
 o.x=cl(o.x,-H+r,H-r);o.z=cl(o.z,-H+r,H-r);
 const room=o===P&&MAPS[sel.map].playerRoom;
 if(room){o.x=cl(o.x,-room+r,room-r);o.z=cl(o.z,-room+r,room-r)}}
function gnd(o,maxHeight=Infinity){
 indexCollisions();
 let g=MAPS[sel.map].groundHeight?.(o.x,o.z)??0;
 for(const b of collisionCells.get(collisionKey(o.x,o.z))||emptyCollisionCell){
  if(b.collisionRemoved)continue;
  if(b.h>g&&b.h<=maxHeight&&b.h<=o.y+.31&&o.x>b.x0-.3&&o.x<b.x1+.3&&o.z>b.z0-.3&&o.z<b.z1+.3)g=b.h;
 }
 return mapG?.userData.meshCollision?.floor(o,g,maxHeight)??g;
}
function rb(o,d,b){let t0=0,t1=1e9,a,c,e;e=d.x;if(Math.abs(e)<1e-8){if(o.x<b.x0||o.x>b.x1)return 1e9}else{a=(b.x0-o.x)/e;c=(b.x1-o.x)/e;if(a>c){e=a;a=c;c=e}if(a>t0)t0=a;if(c<t1)t1=c;if(t0>t1)return 1e9}
 e=d.y;if(Math.abs(e)<1e-8){if(o.y<(b.y0||0)||o.y>b.h)return 1e9}else{a=((b.y0||0)-o.y)/e;c=(b.h-o.y)/e;if(a>c){e=a;a=c;c=e}if(a>t0)t0=a;if(c<t1)t1=c;if(t0>t1)return 1e9}
 e=d.z;if(Math.abs(e)<1e-8){if(o.z<b.z0||o.z>b.z1)return 1e9}else{a=(b.z0-o.z)/e;c=(b.z1-o.z)/e;if(a>c){e=a;a=c;c=e}if(a>t0)t0=a;if(c<t1)t1=c;if(t0>t1)return 1e9}return t0}
function castBranch(node,o,d,t){
 if(rb(o,d,node)>=t)return t;
 if(node.boxes){for(const b of node.boxes)if(!b.collisionRemoved)t=Math.min(t,rb(o,d,b));return t}
 t=castBranch(node.left,o,d,t);
 return castBranch(node.right,o,d,t);
}
function castW(o,d,max){const map=MAPS[sel.map];let t=map.groundRay?map.groundRay(o,d,max):d.y<0&&o.y>=0?Math.min(max,-o.y/d.y):max;indexCollisions();if(collisionTree)t=castBranch(collisionTree,o,d,t);t=mapG?.userData.meshCollision?.hit(o,d,t)??t;return map.boardRay?map.boardRay(o,d,t):t}
// One bounded draw batch for wall and ground impacts across sustained fire.
var impactBatch,impactCursor=0;
function resetImpactMarks(){impactCursor=0;if(impactBatch){impactBatch.count=0;impactBatch.visible=false}}
function markSurface(origin,direction,distance){
 if(distance<=.001)return;
 const point=origin.clone().addScaledVector(direction,distance),normal=V(0,1,0);
 const cell=collisionCells.get(collisionKey(point.x,point.z))||emptyCollisionCell;
 let face=false;
 for(const box of cell){
  if(box.pl||box.collisionRemoved||Math.abs(rb(origin,direction,box)-distance)>.0001)continue;
  if(Math.abs(point.x-box.x0)<.001)normal.set(-1,0,0);
  else if(Math.abs(point.x-box.x1)<.001)normal.set(1,0,0);
  else if(Math.abs(point.z-box.z0)<.001)normal.set(0,0,-1);
  else if(Math.abs(point.z-box.z1)<.001)normal.set(0,0,1);
  else normal.y=direction.y<0?1:-1;
  face=true;break;
 }
 if(!face){
  const floor=MAPS[sel.map].groundHeight;
  if(direction.y>=0&&!floor||Math.abs(point.y-(floor?.(point.x,point.z)??0))>.05)return;
  if(floor)normal.set(floor(point.x-.03,point.z)-floor(point.x+.03,point.z),.06,floor(point.x,point.z-.03)-floor(point.x,point.z+.03)).normalize();
 }
 if(!impactBatch){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');ctx.beginPath();
  for(let i=0;i<22;i++){const a=i*Math.PI/11,r=24+7*Math.sin(i*7.23);ctx.lineTo(32+Math.cos(a)*r,32+Math.sin(a)*r)}
  const pit=ctx.createRadialGradient(31,34,1,32,32,29);
  pit.addColorStop(0,'#120e0c');pit.addColorStop(.40,'#1b1512');pit.addColorStop(.56,'#514639');
  pit.addColorStop(.66,'#aba093');pit.addColorStop(.78,'#4f463ebf');pit.addColorStop(1,'#54463900');
  ctx.fillStyle=pit;ctx.closePath();ctx.fill();
  const mat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  impactBatch=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,192);
  impactBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);impactBatch.frustumCulled=false;impactBatch.count=0;S.add(impactBatch);
 }
 const pose=new THREE.Object3D();pose.position.copy(point).addScaledVector(normal,.006);
 pose.quaternion.setFromUnitVectors(V(0,0,1),normal);pose.rotateZ(Math.random()*Math.PI*2);
 pose.scale.setScalar(.10+Math.random()*.055);pose.updateMatrix();
 impactBatch.setMatrixAt(impactCursor,pose.matrix);impactCursor=(impactCursor+1)%192;
 impactBatch.count=Math.min(impactBatch.count+1,192);impactBatch.visible=true;impactBatch.instanceMatrix.needsUpdate=true;
}
function rs(o,d,c,r){const x=o.x-c.x,y=o.y-c.y,z=o.z-c.z,b=x*d.x+y*d.y+z*d.z,D=b*b-(x*x+y*y+z*z-r*r);if(D<0)return 1e9;const t=-b-Math.sqrt(D);return t>0?t:1e9}
var aimDir=()=>{const p=pitch+kick;return V(-Math.sin(yaw)*Math.cos(p),Math.sin(p),-Math.cos(yaw)*Math.cos(p))};
let lastAimTime=-1;
function findT(){
 if(AA<=0)return null;
 const origin=C.position,direction=aimDir();
 let best=null,bestDot=-1;
 for(const b of bots){
  if(!b.al||ally(b))continue;
  const x=b.x-origin.x,y=(b.y||0)+(b.big?1.5:1.1)-origin.y,z=b.z-origin.z;
  const distanceSquared=x*x+y*y+z*z;
  if(distanceSquared>3025||distanceSquared===0)continue;
  const distance=Math.sqrt(distanceSquared),dot=Math.min(1,(x*direction.x+y*direction.y+z*direction.z)/distance);
  const cone=CONE*AA*(1-distance/75);
  if(dot<=bestDot||dot<=Math.cos(cone))continue;
  const v=V(x/distance,y/distance,z/distance);
  if(castW(origin,v,distance)<distance-.9)continue;
  bestDot=dot;best={b,v,a:Math.acos(dot),cone};
 }
 return best;
}

const tracerPool=[],tracerMaterials=new Map();
function releaseMatchEffect(effect){
 const {m}=effect;
 S.remove(m);
 if(effect.tracer)releaseTracer(m);
 else if(effect.line||effect.ownedGeometry)m.geometry.dispose();
 if(effect.fade||effect.sph)m.material.dispose();
}
function tr(o,d,len,col,life,raw,traveling=false){
 let line=tracerPool.pop();
 if(!line){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3).setUsage(THREE.DynamicDrawUsage));
  line=new THREE.Line(geometry);line.frustumCulled=false;
 }
 let material=tracerMaterials.get(col);
 if(!material){material=new THREE.LineBasicMaterial({color:col});tracerMaterials.set(col,material)}
 line.material=material;
 const points=line.geometry.attributes.position,skip=raw?0:.6;
 points.setXYZ(0,o.x+d.x*skip,o.y+d.y*skip-(raw?0:.12),o.z+d.z*skip);
 points.setXYZ(1,o.x+d.x*len,o.y+d.y*len,o.z+d.z*len);points.needsUpdate=true;
 const duration=life||.06;
 S.add(line);fx.push({m:line,l:duration,tracer:true,flight:traveling?{origin:o,axis:d,len,duration}:null});
}
function releaseTracer(line){
 if(tracerPool.length<96)tracerPool.push(line);
 else line.geometry.dispose();
}

/* ===================== bots.js ===================== */
/* ---------- bots ---------- */
var botId=0;
function addBot(hp,df,operator,puppet=false){
 const i=botId++,m=new THREE.Group();
 const rig=mkHuman(m,{operator:operator??botOperator(i)});S.add(m);
 const b={i,m,rig,x:0,z:0,y:0,hp:50,mhp:50,sh:50,msh:50,lh:-9,al:0,cd:1,off:1,ot:0,rt:0,df,team:'e',k:0,nm:'Grunt'};
 bots.push(b);if(!puppet){spawn(b);setHeld(b,BOTGUNS[Math.random()*BOTGUNS.length|0])}return b
}
function spawn(b){b.fall=null;if(typeof ragReset=='function')ragReset(b);b.m.rotation.x=0;[b.x,b.z]=spawnPt(18,b.team,b);b.y=gnd({x:b.x,y:0,z:b.z});b.m.position.set(b.x,b.y,b.z);b.hp=b.mhp;b.sh=b.msh;b.lh=-9;b.al=1;b.cd=1+Math.random();b.m.visible=true;sdGameRuntime?.botSpawn(b)}
const teamDamage=new Map(),teamAssists=new Map();
function supportMode(){return teamMode()&&!window.SD_MOD_SESSION}
function supportId(actor){return actor===P?(myId||'me'):actor?.net&&!actor.hb?actor.id:actor?'b'+actor.i:''}
function supportTeam(id){
 if(id===(myId||'me'))return pTeam();
 return mpTeams?.[id]||bots.find(bot=>supportId(bot)===id)?.team;
}
function noteTeamDamage(victim,attacker,damage){
 if(!supportMode()||netOn&&!isHost||!(damage>0)||!victim||!attacker||victim===attacker)return;
 const sources=teamDamage.get(victim)||new Map(),previous=sources.get(attacker);
 sources.set(attacker,{damage:(previous&&t0-previous.at<=8?previous.damage:0)+damage,at:t0});
 teamDamage.set(victim,sources);
}
function confirmTeamAssist(id,count,victim){
 if(count<=(teamAssists.get(id)||0))return;
 teamAssists.set(id,count);
 if(id===(myId||'me')){
  if(eliminationCue.hidden||t0>=eliminationUntil)mpCombatCue('Assist · '+victim);
  else feed('Assist · '+victim);
  flTone(392,470,.08,.035,0,'triangle');
 }
}
function awardTeamAssists(victim,finisher,victimName){
 if(!supportMode()||netOn&&!isHost)return;
 const sources=teamDamage.get(victim);
 teamDamage.delete(victim);
 if(!sources||!finisher)return;
 const team=supportTeam(finisher);
 if(!team||team===supportTeam(victim))return;
 for(const [id,hit] of sources){
  if(id===finisher||t0-hit.at>8||hit.damage<20||supportTeam(id)!==team)continue;
  const total=(teamAssists.get(id)||0)+1;
  confirmTeamAssist(id,total,victimName);
  if(netOn)netSend({t:'assist',seat:id,total,victim:victimName});
 }
}
function takeDmg(b,d,source=P){if(sdGameRuntime){d=sdGameRuntime.damage(b,d,source,source===P?srcK||null:source?.wk??null);if(d<=0)return}if(!b.net)noteTeamDamage(supportId(b),supportId(source),d);b.lh=t0;if(b.sh>0){const a=Math.min(b.sh,d);b.sh-=a;d-=a}b.hp-=d}
function hitBot(b,d,head,impact){
 if(breachCombatLocked())return;
 if(b.practice)return practiceHit(b,d,head);
 takeDmg(b,d);hits++;
 const bullet=impact?.isVector3===true;
 if(b.net)netSend(b.hb?{t:'bh',i:b.i,d,head:!!head}:{t:'hit',to:b.id,d,head:!!head,...(bullet?{bullet:true}:{})});
 if(bullet)bulletHitCue(b,impact,head);
 else juiceHit(b,d,head);
 if(b.net)return;
 if(!bullet){hudHit.className='on'+(head?' hd':'');hmT=.12;beep(head?900:600,.05,'square',.04)}
 if(b.hp<=0){awardTeamAssists(supportId(b),supportId(P),b.nm);b.al=0;b.dc=(b.dc||0)+1;bodyFall(b);b.rt=2.5;kills++;ts[pTeam()]=(ts[pTeam()]||0)+1;announce(b,P,head);juiceKill(b,head);featKill(b,head);if(L.pk.includes('Scavenger')){for(const w of wp)w.res=Math.min(w.res+Math.ceil(w.m*.4),w.m*(w.rs==null?4:w.rs))}}
}
function hurt(d,b,bullet=false){
 if(breachCombatLocked()||P.dead)return;
 if(mode==='Zombies'&&(zReviveProtected()||jupiterProtected(zMe())))return;
 if(P.sp>t0)d*=.15;
 if(sdGameRuntime){d=sdGameRuntime.damagePlayer(d,b);if(d<=0)return}
 lastBot=b||null;
 if(b&&!lastAtk)noteTeamDamage(supportId(P),supportId(b),d);
 lastHit=t0;
 const shield=P.sh,absorbed=shield>0?Math.min(shield,d):0;
 P.sh-=absorbed;P.hp-=d-absorbed;
 if(bullet&&mode!=='Zombies'&&d>0){
  bulletDamageCue(d,b,shield>0?(P.sh>0?'shield':'break'):'health');
 }else{
  if(b)dirInd(b);
  dmA=.6;shake=Math.max(shake,.3);
  beep(120,.1,'sawtooth',.06);
 }
 if(P.hp<=0)die();
}
function die(){nukeRuns.delete(myId);P.dead=1;clearTouchContacts();deaths++;ks=0;q.length=0;if(mode!='Zombies')startDeath();const by=lastAtk||(lastBot&&!lastBot.net?'b'+lastBot.i:'');awardTeamAssists(supportId(P),by,hname());botScoreOnMe();if(netOn&&mode!=='Zombies'){if(isHost&&lastAtk)credit(lastAtk);netSend({t:'dead',v:myId,by,head:lastAttackHead})}lastAtk='';P.rt=2.5;if(mode=='Survival'&&!netOn)setTimeout(()=>endGame('You were eliminated'),2600);if(mode=='Zombies')zDown();sdGameRuntime?.playerDeath()}
function respawn(){resetBulletDamageCue();endDeath();ctlReset(true);const[x,z]=practiceSession?practiceMap.ps:spawnPt(20,pTeam(),P);P.x=x;P.z=z;P.y=gnd({x,y:0,z});P.on=1;P.vy=P.mx=P.mz=P.wvx=P.wvz=P.jb=P.coy=P.jh=P.jv=P.wj=P.wcd=P.mcd=P.spr=P.sprG=0;P.mt=null;P.hp=P.mhp;P.dead=0;P.sh=P.msh;if(wp.some(w=>w.lunarKit)){
 wp=wp.filter(w=>!w.lunarKit);cur=Math.min(cur,wp.length-1);setGun();
 }for(const w of wp){w.mag=w.m;w.res=w.m*(w.rs==null?4:w.rs)}rel=0;sdGameRuntime?.playerSpawn()}

/* ===================== weapons.js ===================== */
/* ---------- weapons ---------- */
var cw=()=>wp[cur];
var setGun;
/* hits inside shoot() are isolated: an exception in the kill chain can no longer cancel the rest of the shot */
function safeHit(){try{return hitBot.apply(null,arguments)}catch(e){console.error('hit error',e)}}
const keyshooterVolleyStep=.037;
function keyshooterVolleyRays(origin,dir,tier=0){
 const count=3+2*cl(tier|0,0,3),half=(count-1)/2;
 const right=V(-dir.z,0,dir.x).normalize();
 return Array.from({length:count},(_,i)=>{
  const column=i-half,shift=right.clone().multiplyScalar(column),delta=shift.clone().multiplyScalar(keyshooterVolleyStep);
  const ray=dir.clone().add(delta).normalize();
  const room=column===0?.26:castW(origin,shift.clone().normalize(),.26*Math.abs(column));
  const o=origin.clone().addScaledVector(right,Math.sign(column)*Math.max(0,room-.014));
  return {o,ray,wall:castW(o,ray,75),column,right};
 });
}

function fireKeyshooter(w,origin,dir,glassHits){
 const rays=keyshooterVolleyRays(origin,dir,w.pap),hits=new Map();
 sdGameRuntime?.keyVolley(rays,w);
 if(mode==='Zombies')jupiterQuestVolley(origin,dir,rays);
 for(const {o,ray,wall,column} of rays){
  const impacts=[];
  for(const b of bots){
   if(!b.al||ally(b))continue;
   const [head,body,hr,br]=hitPts(b),h=rs(o,ray,head,hr),t=rs(o,ray,body,br);
   if(Math.min(h,t)<wall)impacts.push({b,dist:Math.min(h,t),head:h<t});
  }
  impacts.sort((a,b)=>a.dist-b.dist);
  for(const {b,head} of impacts.slice(0,2)){
   const hit=hits.get(b)||{damage:0,head:false};
   hit.damage+=w.d*zmul(w)*.62*(head?1.65:1);hit.head||=head;
   hits.set(b,hit);
  }
  if(glassHits&&wall<75&&(!impacts[1]||impacts[1].dist>=wall)){
   const pane=crashGlassHit(o,ray,wall);
   if(pane!==null)glassHits.add(pane);
  }
  const end=o.clone().addScaledVector(ray,Math.max(.4,Math.min(wall,impacts[1]?.dist??wall)));
  queueMuzzleShot(w.k,0,end,ray,column===0);
 }
 for(const [b,hit] of hits)safeHit(b,Math.min(4200,hit.damage),hit.head);
 if(netOn){
  const center=rays[rays.length>>1];
  netShot('KEY',origin,dir,center.wall);
 }
}

function jupiterRemoteVolley(origin,dir,distance,tier){
 const count=3+2*cl(tier|0,0,3),half=(count-1)/2,right=V(-dir.z,0,dir.x).normalize();
 for(let column=-half;column<=half;column++){
  const start=origin.clone().addScaledVector(right,column*.049),bolt=dir.clone().addScaledVector(right,column*keyshooterVolleyStep).normalize();
  jupiterKeyShot(start,bolt,distance,column===0);
 }
}

const shotKeyHitPoints=[V(),V(),0,0];
function shotSpread(w){
 const moving=key.KeyW||key.KeyA||key.KeyS||key.KeyD||ST.auto;
 return w.sp*(moving?1.6:1)*(1-.65*ST.ads)*(ST.mount?.5:1)*(ST.steady>0?.6:1)*(ST.crouch?.8:1)*(ST.prone?.65:1);
}
function shotDirection(target){
 const base=aimDir();
 return target?base.lerp(target.v,Math.min(.7,.55*AA*(1-target.a/target.cone*.5))).normalize():base;
}
function shoot(){const w=cw();if(w.k==='LO'){skFireGuided(w);return}src=W[w.k].n;srcK=w.k;w.mag--;shots++;nf=t0+w.r*zfr();gunSnd(w);/* the shot is heard first, whatever happens to the hit afterwards */
 const o=(typeof vrOrg=='function'&&vrOrg())||C.position.clone(),d0=shotDirection(lastAimTime===t0?tg:findT());
 const hand=w.dual&&typeof dsShot==='function'?dsShot(w):0;
 muzzleFlashHand=hand;
 gf.material.rotation=Math.random()*Math.PI;muz.color.copy(gf.material.color);

 const spread=shotSpread(w),cannon=w.k==='HCA';
 const tea=w.k==='TEA',keyshot=w.k==='KEY',ultima=w.k==='ULT',limit=tea&&mode!=='Zombies'?38:120,voxelHits=voxelActive()?new Map():null;
 const assetHits=new Map(),bullet=multiplayerMovement()&&!w.ex&&!keyshot;
 const glassHits=mapG?.userData.crash?new Set():null;
 const pierce=mode==='Zombies'?zq?.perks.line&&w.k!=='SN'&&!tea:tea;
 if(keyshot){fpG.userData.keyPulse=t0;fireKeyshooter(w,o,d0,glassHits)}
 else for(let i=0;i<w.pel;i++){const d=d0.clone().add(V(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(2*spread)).normalize();const wall=castW(o,d,limit),vehicle=sdGameRuntime?.vehicleRay(o,d,wall);const initial=vehicle?.distance??wall,truck=derbyTruckRay(o,d,initial),streakTarget=skTargetRay(o,d,truck?.distance??initial),target=streakTarget||truck;
  const impactAt=distance=>bullet?o.clone().addScaledVector(d,distance):null;
  let tw=target?.distance??initial,bt=1e9,bb=null,hd=0;
  let second=null,secondDist=tw;const through=ultima?[]:null;
  for(const b of bots){if(!b.al||ally(b))continue;const hp_=b.isKey?jupiterKeyHitPoints(b,shotKeyHitPoints):hitPts(b),th=rs(o,d,hp_[0],hp_[2]),tb=rs(o,d,hp_[1],hp_[3]),t=Math.min(th,tb);
   if(through&&t<tw)through.push({b,t,head:th<tb});
   if(t<bt){
    if(pierce&&bt<secondDist){second=bb;secondDist=bt}
    bt=t;bb=b;hd=th<tb;
   }else if(pierce&&t<secondDist){second=b;secondDist=t}
  }
  if(through){
   const count=4;
   through.sort((a,b)=>a.t-b.t);
   for(const hit of through.slice(0,count))safeHit(hit.b,Math.min(4200,w.d*zmul(w)*(hit.head?2:1)),hit.head,impactAt(hit.t)??1);
   if(through.length>=count)tw=through[count-1].t;
  }else if(w.k=='SN'){let any=0;for(const b of bots.slice()){if(!b.al||ally(b))continue;const hp_=hitPts(b),th=rs(o,d,hp_[0],hp_[2]),tb=rs(o,d,hp_[1],hp_[3]),t=Math.min(th,tb);if(t<tw){any=1;safeHit(b,w.d*zmul(w)*(th<tb?2:1)*falloff(w,t),th<tb,impactAt(t)??1)}}if(!any&&tw<119&&i<2)burst(o.clone().add(d.clone().multiplyScalar(tw-.05)),4,0xffd27a,3,.35,.06)}
  else if(bb&&bt<tw){
   const damage=w.d*zmul(w);
   tw=second?secondDist:bt;
   safeHit(bb,damage*(hd&&w.k!='RG'?2:1)*falloff(w,bt),hd,impactAt(bt)??1);
   if(second)safeHit(second,damage*falloff(w,secondDist),false,impactAt(secondDist)??.4);
  }else if(tw<119&&i<2)burst(o.clone().add(d.clone().multiplyScalar(tw-.05)),4,0xffd27a,3,.35,.06);
  if(target&&tw>=target.distance-.001){
   const hit=assetHits.get(target.asset)||{kind:target.kind,asset:target.asset,damage:0};
   hit.damage+=w.d*skMul(w)*falloff(w,target.distance);
   assetHits.set(target.asset,hit);
  }
  if(vehicle&&tw>=vehicle.distance-.001)sdGameRuntime.vehicleHit(vehicle.id,w.d*zmul(w),P);
  if(voxelHits&&tw>=wall-.002&&wall<limit){
   const cell=voxelRay(o,d,wall);
   if(cell)voxelHits.set(cell.i,(voxelHits.get(cell.i)||0)+1);
  }
  const pane=glassHits&&wall<limit&&tw>=wall?crashGlassHit(o,d,wall):null;
  if(pane!==null)glassHits.add(pane);
  if(!tea&&!w.ex&&!vehicle&&pane===null&&wall<limit&&tw>=wall&&(!voxelHits||!voxelRay(o,d,wall))){
   markSurface(o,d,wall);
   if(cannon)cannonImpact(o.clone().addScaledVector(d,Math.max(0,wall-.04)));
  }
  const hitRange=Math.min(tw,limit);
  if(i===0&&mode==='Zombies'&&zq?.train&&!zCli()&&hitRange>=wall-.002)lonTrainImpact(zMe(),o.clone().addScaledVector(d,wall));
  if(i===0&&netOn&&(w.k!=='TEA'||teaNet()))netShot(w.k,o,d,tea?wall:hitRange,hand);
  if(w.ex)boom(o.clone().addScaledVector(d,Math.max(0,hitRange-.3)),{...w.ex,streakDamage:w.streakDamage});
  if(w.k==='TEA'){
   teaBeam(o,d,wall);
   if(mode==='Zombies'){zQuestSteam(o,d,wall);teaPierce(o,d,wall,w,hitRange)}
  }else if(i===0||w.pel>1&&i<3){
   const range=w.k==='RG'?hitRange:Math.min(hitRange,w.pw?150:80);
   queueMuzzleShot(w.k,hand,o.clone().addScaledVector(d,range),d,false,w.ex?0xff8040:passTracer()||(cannon?0xffad55:0xfff0a0));
  }
 }
 if(fpG.userData.rotors)fpG.userData.rotors[0].rotation.z+=keyshot?1.17:.67;
 crashGlassShot(glassHits);
 voxelShot(voxelHits,w);
 const flashStrength=attachmentFlash(w.attachments);
 kick+=w.rc*(cannon?.0105:.0036)*(1-.4*ST.ads)*(ST.mount?.4:1);
 gf.visible=flashStrength>.1;muzzleFlashPending=gf.visible;muzzleFlashUntil=gf.visible?t0+(cannon?.057:.046):-1;
 const flashSize=flashStrength*(cannon?.49:.32);
 gf.scale.set(flashSize,flashSize,1);
 shake=Math.max(shake,w.rc*(cannon?.047:.011));
 flashL=flashStrength*(cannon?1.6:1);
 fk=Math.max(fk,cannon?.93:Math.min(.48,.12+w.rc*.042));if(w.mag<=0)startRel();
 for(const {kind,asset,damage} of assetHits.values()){
  if(kind==='truck'){
   damageDerbyTruck(asset,damage);
   if(lastKillT!==t0){hudHit.className='on';hmT=.12}
  }else skDamageTarget(kind,asset,damage);
 }
 // A trigger pull gets one cue, including collisions with several targets or pellets.
 const hitPlayer=bullet&&bulletHitAt===t0;
 if((hitPlayer||streakHitPending)&&lastKillT!==t0)playBulletHit(hitPlayer&&bulletHitHead,cannon);
 streakHitPending=false;
}
let reloadPlan=null;
function cancelReload(){rel=0;reloadPlan=null}
function startRel(){
 const w=cw();
 if(!w||P.dead||rel>0||w.mag>=w.m||w.res<=0)return;
 const count=Math.min(w.m-w.mag,w.res);
 const kind=RLK[w.k]||'mag',steps=kind==='shell'?Math.min(count,w.k==='SG'?6:12):1;
 reloadPlan={weapon:w,kind,count,steps,loaded:0};
 rel=relT=w.rl*zrl()*(multiplayerMovement()&&kind==='mag'&&w.mag>0?.89:1);
}
function tickReload(dt,interrupt){
 const w=cw(),plan=reloadPlan;
 if(!plan||plan.weapon!==w||(interrupt&&w.mag>0)){cancelReload();return}
 rel=Math.max(0,rel-dt);
 const progress=1-rel/relT;
 // Magazine, round, and rocket reloads commit when the replacement is seated.
 const seat=w.k==='AN'?.84:plan.kind==='round'||plan.kind==='rocket'?.8:.91;
 const cycle=(shellLoadEnd-shellLoadStart)/plan.steps;
 const seated=plan.kind==='shell'
  ?cl(Math.floor((progress-shellLoadStart)/cycle+1-shellSeat),0,plan.steps)
  :Number(progress>=seat);
 const total=Math.floor(plan.count*seated/plan.steps);
 const amount=Math.max(0,Math.min(total-plan.loaded,w.m-w.mag,w.res));
 w.mag+=amount;w.res-=amount;plan.loaded+=amount;
 if(amount&&multiplayerMovement()&&plan.kind!=='shell'){
  flTone(280,151,.075,.035,0,'triangle');
  if(typeof haptic==='function')haptic(.24,45,.16,'right');
 }
 if(rel===0)reloadPlan=null;
}
function swap(i){if(i<0||i>=wp.length||i==cur)return;cur=i;cancelReload();setGun()}
function boom(p,g){if(g.w=='TEA'&&mode=='Zombies'&&!g.zs)g=Object.assign({},g,{d:g.d*7.8,zs:1});if(g.smoke)return smokeBurst(p);if(g.tac)return flashBoom(p);voxelExplosion(p,g);if(g.w){src=W[g.w].n;srcK=g.w}else{src=g.name||'Explosive';srcK=''}if(g.w=='TEA'){beep(260,.3,'sine',.09);noise(.3,900,.35);burst(p,12,0xd9953f,5,.6,.1);if(typeof teaScald=='function')teaScald(p,g.R);shake=Math.max(shake,Math.min(.45,6/(1+p.distanceTo(C.position))));flashL=Math.max(flashL||0,.5)}else if(g.w=='RG'){if(typeof rgPop=='function')rgPop(1);else{beep(170,.26,'sawtooth',.09);noise(.3,700,.34)}burst(p,22,0xff2a14,7,.7,.12);burst(p,8,0xffe6d0,10,.4,.07);shake=Math.max(shake,Math.min(.55,7/(1+p.distanceTo(C.position))));flashL=Math.max(flashL||0,.7)}else{const m=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({color:g.c||0xffa040,transparent:true,opacity:.6}));m.position.copy(p);m.scale.setScalar(.5);S.add(m);fx.push({m,l:.35,grow:g.R*3,sph:1});beep(70,.4,'sawtooth',.12);noise(.5,900,.6);burst(p,40,g.c||0xffa040,9,.7,.18);shake=Math.max(shake,Math.min(1.2,14/(1+p.distanceTo(C.position))));flashL=2}
 sdGameRuntime?.vehicleBlast(p,g);
 if(run&&mode!=='Zombies'&&g.R>0&&g.d>0)skBlastTargets(p,g);
 if(sel.map===DERBY&&g.R>0&&g.d>0&&run){
  for(const truck of mapG?.userData.derby?.trucks||[]){
   if(!truck.root.visible||Math.abs(truck.root.position.x)>46)continue;
   const position=truck.root.position,distance=Math.hypot(position.x-p.x,position.y+1.5-p.y,position.z-p.z);
   if(distance<g.R)damageDerbyTruck(truck,g.d*(1-distance/g.R));
  }
 }
 for(const b of bots){if(!b.al||ally(b))continue;const D=Math.hypot(b.x-p.x,(b.y||0)+1-p.y,b.z-p.z);if(D<g.R)hitBot(b,g.d*(1-D/g.R),0)}
 const D=Math.hypot(P.x-p.x,P.y+1-p.y,P.z-p.z);if(D<g.R*.8&&!g.own)hurt(g.d*.4*(1-D/g.R))}
function throwG(){if(sdGameRuntime?.drivingOnly())return;return typeof eqUse=='function'?eqUse(0):throwG0()}
function throwG0(){const lg=LG();if(!lg||gc<=0||P.dead)return;if(lg=='Claymore'){clayPlace();return}gc--;const d=aimDir(),m=new THREE.Mesh(sg,new THREE.MeshLambertMaterial({color:lg=='Frag'?0x4a7a3a:lg=='Semtex'?0xd8661c:lg=='Smoke'?0x8a8f96:0x62e0f0}));m.scale.setScalar(.13);if(lg=='Semtex'){const led=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({color:0xff2200}));led.scale.setScalar(.35);led.position.y=.9;m.add(led);m.userData.led=led;beep(900,.08,'square',.05)}S.add(m);grs.push({m,p:C.position.clone(),v:d.multiplyScalar(15).add(V(0,3,0)),t:GR[lg].fuse,g:GR[lg],bt:0,spin:Math.random()*6})}

/* ===================== game.js ===================== */
/* ---------- game flow ---------- */
function equipLifeWeapons(){
 const loadout=L;
 const dual=loadout.p==='SMG'&&loadout.pa.includes('Dual Wield'),primary=dual?'DS':loadout.p;
 const primaryAttachments=dual?loadout.pa.filter(item=>item!=='Dual Wield'):loadout.pa;
 wp=[eff(primary,passAttachments(loadout.p,primaryAttachments))];
 if(loadout.s)wp.push(eff(loadout.s,passAttachments(loadout.s,loadout.sa)));
 for(const weapon of wp){weapon.mag=weapon.m;weapon.res=weapon.m*(weapon.rs??4)}
 cur=0;cancelReload();gc=LG()?2:0;setGun();
}
function startGame(){lastAimTime=-1;teamDamage.clear();teamAssists.clear();sdGameRuntime?.begin();if(!practiceSession)fixZM(window.SD_MOD_SESSION?modRules.base??sel.mode:sel.mode);buildMap();ctlReset();for(const b of bots)S.remove(b.m);bots=[];for(const f of fx)releaseMatchEffect(f);fx=[];for(const g of grs)S.remove(g.m);grs=[];
 sanitize();fovBase=+$('#fv').value||80;AA=+$('#aa').value;sens=+$('#sn').value;mode=practiceSession?practiceName:sel.mode;if(!netOn)myTeam='A';kills=deaths=shots=hits=wave=0;tl=window.SD_MOD_SESSION?(modRules?.timeSeconds??90):90;t0=0;nf=0;trig=0;fresh=0;key.Fire=key.FireTap=0;hmT=0;dmA=0;lastHit=-9;
 BHS.hot.length=0;
 P={x:0,y:0,z:0,vy:0,hp:50,mhp:50,sh:50,msh:50+(PK('Overshield')?50:0),dead:0,on:1};P.sh=P.msh;
 equipLifeWeapons();startBreach();
 const[x,z]=(practiceSession||mode=='Zombies')&&MAPS[sel.map].ps?MAPS[sel.map].ps:spawnPt(0,pTeam(),P);P.x=x;P.z=z;P.y=gnd({x,y:sel.map==='London'&&mode==='Zombies'?lonFloor(x,z):0,z});yaw=breachActive()?(pTeam()==='A'?-Math.PI/2:Math.PI/2):0;pitch=kick=0;
 setupBots();zStart();prepareMultiplayerHud();
 if(window.SD_MOD_SESSION)modInitializePlayer();
 $('#menu').style.display=$('#end').style.display='none';$('#hud').style.display='block';over=0;paused=0;run=1;juiceReset();featReset();endDeath();gun.visible=true;if(typeof finStop=='function')finStop();lockPtr()}
function modeTick(dt){if(breachActive())return breachTick(dt);if(practiceSession)return practiceTick(dt);if(mode=='Private')return privTick();if(netOn&&!isHost){setObjectiveText(obText);if(mode=='Zombies')zcTick(dt);if(mode=='Kill Confirmed')kcTick(dt);return}
 if(sdGameRuntime?.modeTick(dt))return;
 if(window.SD_MOD_SESSION){if(modTimeTick())return;if(modRules.objectives)return modObjectiveTick(dt)}
 if(mode=='Zombies')return zomTick(dt);
 if(mode=='One in the Chamber')return oiTick(dt);
 if(mode=='Slayer'||teamMode())return pvpTick(dt);
 if(mode=='Time Attack'){tl-=dt;const l=leader();setObjectiveText(`Time ${Math.max(0,Math.ceil(tl))}s  ·  ${netOn?'Leader '+l.nm+' '+l.k:'Kills '+kills}`);if(tl<=0)endGame(l.me?'Victory':netOn?l.nm+' wins':'Defeat')}
 else{const live=bots.filter(b=>b.al&&!b.net).length;setObjectiveText(`Wave ${wave}  ·  Kills ${kills}  ·  Enemies ${live}`);if(netOn&&P.dead&&!bots.some(b=>b.net&&b.al))return endGame('You were eliminated');
  if(!live&&!sdGameRuntime?.managedBots()){if(window.SD_MOD_SESSION&&wave>0&&wave>=modRules.waveLimit)return endGame('Victory');bots=bots.filter(b=>{if(b.net)return true;S.remove(b.m);return false});wave++;const n=Math.min(12,2+wave*2);for(let i=0;i<n;i++)addBot(50+wave*6,1+wave*.07);msg('Wave '+wave,2.5);gc=Math.min(gc+1,3)}}}
/* Zombies has its own fixed equipment: the Multiplayer loadout (perks, grenade, melee, attachments) never leaks into it */
var PK=n=>mode!='Zombies'&&L.pk.includes(n),LG=()=>mode=='Zombies'?(L.g||'Frag'):L.g,zomOn=()=>!!run&&mode=='Zombies';var sprF=0;
var rng=()=>PK('Run & Gun')||(mode=='Zombies'&&zq&&!!zq.perks.stam);
const viewMotion={pace:0,side:0,drive:0,air:0,landAge:1,landForce:0};
const viewWeaponBase=V().copy(FP_REST);
// Ballistics resolve when the trigger is pulled. Draw the effect from the
// barrel pose used by the next presented frame, after sway, recoil and VR pose.
const pendingMuzzleShots=[];
let muzzleFlashHand=0;
function queueMuzzleShot(key,hand,end,ray,flash,color){
 if(pendingMuzzleShots.length<32)pendingMuzzleShots.push({model:fpG,key,hand,end,ray,flash,color});
}
function drawMuzzleShots(visible){
 if(visible&&gun.visible&&gf.visible){
  gf.position.copy(gun.worldToLocal(weaponMuzzleWorld(fpG,muzzleFlashHand)));
 }
 if(visible)for(const shot of pendingMuzzleShots){
  if(shot.model!==fpG)continue;
  const origin=weaponMuzzleWorld(shot.model,shot.hand);
  const direction=shot.end.sub(origin),distance=direction.length();
  if(distance<=.025||direction.dot(shot.ray)<=0)continue;
  direction.divideScalar(distance);
  if(shot.key==='KEY')jupiterKeyShot(origin,direction,distance,shot.flash);
  else if(shot.key==='RG')rgBeam(origin,direction,distance,true);
  else tr(origin,direction,distance,shot.color,shot.key==='HCA'?.103:.074,true,true);
 }
 pendingMuzzleShots.length=0;
}
let muzzleFlashUntil=-1,muzzleFlashPending=false;
function resetViewMotion(){
 Object.assign(viewMotion,{pace:0,side:0,drive:0,air:0,landAge:1,landForce:0,player:null});
 viewWeaponBase.copy(FP_REST);
 bobP=0;landD=0;cRoll=0;wasOn=1;sprF=0;muzzleFlashUntil=-1;
}
function updateViewMotion(dt,sprint){
 const m=viewMotion,ads=ST.ads||0,velocityX=P.mx||0,velocityZ=P.mz||0;
 const x0=P.x||0,z0=P.z||0;
 const moved=m.player===P?Math.hypot(x0-m.x,z0-m.z)/Math.max(dt,.001):0;
 m.player=P;m.x=x0;m.z=z0;
 const speed=Math.min(Math.hypot(velocityX,velocityZ),moved);
 const ground=P.on&&!P.swimming&&!ST.slide&&!ST.dive;
 const pace=P.dead?0:cl(speed/6,0,1),blend=1-Math.exp(-11*dt);
 const c=Math.cos(yaw),s=Math.sin(yaw);
 m.pace+=((ground?pace:0)-m.pace)*blend;
 m.side+=((P.dead?0:cl((velocityX*c-velocityZ*s)/7,-1,1))-m.side)*blend;
 m.drive+=((P.dead?0:cl((-velocityX*s-velocityZ*c)/7,-1,1))-m.drive)*blend;
 m.air+=((ground||P.swimming?0:cl((P.vy||0)/7,-1,1))-m.air)*(1-Math.exp(-13*dt));
 if(ground)bobP=(bobP+speed*dt*(1.85-.28*sprint))%(Math.PI*2);
 if(ground&&!wasOn){
  const falling=cl(-(P.lvy||0),0,15);
  if(falling>1.8){m.landAge=0;m.landForce=cl(falling/9,.16,1.4);feelLand(falling)}
 }
 wasOn=ground;
 m.landAge+=dt;
 const shock=m.landAge/.065,release=m.landAge/.16;
 landD=m.landForce*(.096*shock*Math.exp(1-shock)-.018*release*release*Math.exp(2-release*2));
 const step=Math.cos(bobP*2),shift=Math.sin(bobP),stride=m.pace;
 cRoll+=(-m.side*.023*(1-.78*ads)-cRoll)*blend;
 if(P.dead){if(mode==='Zombies')zDownCam(dt);else deathCam(dt)}
 else{
  const rise=(step*.008+Math.cos(bobP*4)*.002)*stride*(1+sprint*.58)*(1-ads*.69);
  const lean=ST.optic&&!xrS&&!SK.tablet&&!SK.rc?eas(ads):0;
  const probe=lean?Math.max(0,castW(V(P.x,P.y+ST.eye,P.z),V(-s,0,-c),.15)-.055)*lean:0;
  const rock=shift*stride*.0035*(1-ads*.82);
  C.position.set(P.x+rock*c-s*probe,P.y+ST.eye+(rise-landD)*shk-.027*lean,P.z-rock*s-c*probe);
  const wreck=mapG?.userData.crash;
  const airRoll=wreck&&!wreck.reduced&&!xrS?wreck.roll*(1-ads*.82):0;
  C.rotation.set(pitch+kick,yaw,(cRoll-shift*stride*.004*(1-ads*.85)+(P.swimming?Math.sin(t0*4)*.017:0))*shk-.018*lean+airRoll);
 }
 const hip=1-ads,travel=stride*hip,moving=shift*travel,handStep=step*travel;
 const x=FP_REST.x*hip+ST.ax*ads-rlX()-sprint*.076+.015*moving-.023*m.side*hip;
 const y=FP_REST.y*hip+ST.ay*ads+.015*handStep-sprint*.079+rlY()+bashY()+.027*m.air*hip-landD*.33;
 const z=FP_REST.z*hip+ST.az*ads+sprint*(.074+.020*step)-.016*m.drive*hip+bashZ();
 const arms=1-Math.exp(-dt*(sprint>.2?14:19));
 viewWeaponBase.x+=(x-viewWeaponBase.x)*arms;
 viewWeaponBase.y+=(y-viewWeaponBase.y)*arms;
 viewWeaponBase.z+=(z-viewWeaponBase.z)*arms;
 gun.rotation.x=rlRot()+bashRot()-sprint*(.54+.063*step)+.034*handStep+.060*m.air*hip-landD*.70;
 gf.visible=muzzleFlashPending||t0<muzzleFlashUntil;
 return [moving,handStep];
}
const fpClearPoint=V(),opticEyePoint=V(),opticEyeMatrix=new THREE.Matrix4();
const scopedNearPlane=.009;
function settleOpticEye(){
 const optic=ST.optic;
 if(!optic||ST.ads<.42||P.dead||xrS||!gun.visible||meleeOut()||SK.tablet||SK.rc)return;
 const steadiness=eas(cl((ST.ads-.42)/.58,0,1));
 gun.rotation.x*=1-steadiness*.90;
 gun.rotation.y*=1-steadiness*.90;
 gun.rotation.z*=1-steadiness*.82;
 fpG.updateMatrix();gun.updateMatrix();
 opticEyePoint.set(optic.xt,optic.yt,optic.zr).applyMatrix4(fpG.matrix).applyMatrix4(gun.matrix);
 gun.position.x-=opticEyePoint.x*steadiness;
 gun.position.y-=opticEyePoint.y*steadiness;
 gun.position.z+=(-opticEyeRelief(optic)-opticEyePoint.z)*steadiness;
 const surface=fpG.userData.opticSurface;
 if(!surface||optic.zoom<2)return;
 // The rear edge of the tilted glass can cross the near plane even when
 // its center is in front, especially during reload and the ADS transition.
 gun.updateMatrix();
 opticEyeMatrix.multiplyMatrices(gun.matrix,fpG.matrix);
 const m=opticEyeMatrix.elements;
 opticEyePoint.copy(surface.group.position);
 opticEyePoint.z+=surface.reticle.position.z;
 opticEyePoint.applyMatrix4(opticEyeMatrix);
 const edge=Math.hypot(m[2]*optic.radius,m[6]*surface.halfHeight);
 const clearance=(scopedNearPlane+.0006)/viewRig.scale.z;
 gun.position.z-=Math.max(0,opticEyePoint.z+edge+clearance);
}
function clearViewNearPlane(){
 if(!gun.visible||gun.parent!==viewRig||xrS||!fpG||ST.optic&&ST.ads>.68)return;
 const data=fpG.userData,bounds=data.nearHull??=attMuzzle(fpG,1).bb.clone();
 fpG.updateMatrix();gun.updateMatrix();
 let rear=-Infinity;
 for(let i=0;i<8;i++){
  fpClearPoint.set(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z);
  fpClearPoint.applyMatrix4(fpG.matrix).applyMatrix4(gun.matrix);
  rear=Math.max(rear,fpClearPoint.z);
 }
 const near=-C.near/viewRig.scale.z-.09;
 if(rear>near)gun.position.z-=rear-near;
}
const weaponEyeClearance={value:0};
const weaponEyeMaterials=new WeakMap();
function weaponEyeMaterial(source){
 let material=weaponEyeMaterials.get(source);
 if(material)return material;
 material=source.clone();
 material.customProgramCacheKey=()=>source.customProgramCacheKey()+'|weapon-eye';
 material.onBeforeCompile=function(shader,renderer){
  source.onBeforeCompile.call(this,shader,renderer);
  shader.uniforms.uWeaponEyeClearance=weaponEyeClearance;
  shader.vertexShader='uniform float uWeaponEyeClearance;\n'+shader.vertexShader.replace(
   '#include <project_vertex>',
   `#include <project_vertex>
    if(uWeaponEyeClearance>0.0&&mvPosition.z>-.033){
     // Compress only the geometry around the eye. The optic keeps its original position.
     float intoEye=mvPosition.z+.033;
     float room=.033-uWeaponEyeClearance;
     mvPosition.z=-.033+room*(1.0-exp(-intoEye/room));
     gl_Position=projectionMatrix*mvPosition;
    }`);
 };
 weaponEyeMaterials.set(source,material);
 weaponEyeSources.set(material,source);
 return material;
}
function prepareWeaponEyeClearance(model){
 if(model.userData.eyeClearanceReady)return;
 const opticalSurface=model.userData.opticSurface?.group;
 const visit=node=>{
  if(node===opticalSurface||node.userData.nativeScope||attachmentForm[node.userData.attachmentLabel]?.optic)return;
  if(node.isMesh&&node.material){
   node.material=Array.isArray(node.material)?node.material.map(weaponEyeMaterial):weaponEyeMaterial(node.material);
  }
  for(const child of node.children)visit(child);
 };
 visit(model);
 model.userData.eyeClearanceReady=true;
}
function upd(dt){if(skNukeDetonated())return;t0+=dt;sdGameRuntime?.tick(dt);if(!run)return;if(jupiterIntroActive()){key.FireTap=0;jupiterIntroTick(dt);return}ctlTick(dt);
 if(P.dead){P.rt-=dt;if(P.rt<=0&&mode!='Survival'&&mode!='Zombies'&&!breachActive())respawn()}
 else if(sdGameRuntime?.drive()){trig=0;fresh=0;key.Fire=key.FireTap=0}
 else if(breachCombatLocked()||zQuestCutActive()||jovianInputBlocked()){trig=0;fresh=0;key.Fire=key.FireTap=0;P.mx=P.mz=P.vy=0}
 else{const reviveMove=zReviveApproach(dt),mi=reviveMove||moveCalc(dt),f=mi.f,s=mi.s,spt=mi.spt;phys(dt,f,s,mi.spd*(PK('Marathon')?1.15:1)*zsm()*(sdGameRuntime?.speed()??1));P.spr=(P.spr||0)+((spt?1:0)-(P.spr||0))*Math.min(1,dt*8);
  tg=findT();lastAimTime=t0;fr=(tg?Math.max(.4,1-.4*AA):1)*(1+(aimOptions.ads/100-1)*ST.ads);
  const w=cw(),mp=multiplayerMovement();
  if(mp&&spt&&!rng())ST.fireReadyAt=t0+(w.pel>1?.16:usesPistolGrip(w,w.k)?.10:.135);
  if(window.SD_MOD_SESSION&&modRules.infiniteAmmo){if(w.mag<=0)w.mag=w.m;w.res=w.m*Math.max(1,w.rs??4)}
  const firing=!reviveMove&&combatTrigger();
  if(rel>0)tickReload(dt,spt||firing&&fresh);
  if(rel<=0){
   if(((firing&&((w.au&&!ST.fm[w.k])||fresh))||(BST.n>0&&w.burst))&&t0>=nf&&w.mag>0&&(!spt||rng())&&(!mp||rng()||t0>=(ST.fireReadyAt||0))){shoot();fresh=0}
   else if(firing&&w.mag<=0&&!(typeof MV!='undefined'&&MV.eq))startRel();
  }
  if(t0-lastHit>(PK('Second Wind')?2:4))P.sh=Math.min(P.msh,P.sh+(PK('Second Wind')?65:40)*dt)}
 kick*=Math.exp(-(cw()?.k==='HCA'?7.6:10)*dt);
 const sprint=P.spr||0;
 sprF+=(((combatTrigger()&&rng()&&sprint>.15&&!P.dead)?1:0)-sprF)*(1-Math.exp(-14*dt));
 const carry=sprint*(1-.9*sprF)*(1-ST.ads)*(1-.85*rlBell());
 P.sprG=carry;
 const [sway,step]=updateViewMotion(dt,carry);
 voxelTick(dt);juiceTick(dt);
 gun.rotation.z+=.025*sway-.035*viewMotion.side*(1-ST.ads)-carry*(.24+.048*step);
 gun.rotation.y+=.018*sway+carry*(.27+.033*sway);
 featTick(dt);applyHoldPose(dt);key.FireTap=0;clearViewNearPlane();settleOpticEye();fpUpdate(dt);updBots(dt);
 for(const b of bots){if(!b.practice&&(mode!=='Zombies'||b.net&&!b.hb&&!b.zom))updatePlayerNameplate(b);if(b.al)animBot(b,dt)}
 fallTick(dt);gfxTick(dt);modeTick(dt);
 for(let i=grs.length-1;i>=0;i--){const g=grs[i];g.t-=dt;
  if(g.g.stk){const rate=g.stuck?Math.max(.07,.32*g.t/g.g.fuse):.2;g.bt-=dt;if(g.bt<=0){g.bt=rate;g.blk=!g.blk;if(g.blk&&g.stuck)beep(1900-g.t*180,.03,'square',.03)}const led=g.m.userData.led;if(led)led.material.color.setHex(g.blk?0xffe0a0:0xff2200);g.m.scale.setScalar(.13*(1+(g.blk?.12:0)))
   if(g.stuck){if(g.sb){if(!g.sb.al){g.stuck=0;g.sb=null;g.v.set(0,0,0)}else g.p.set(g.sb.x,(g.sb.y||0)+1.1,g.sb.z)}
    if(g.stuck){g.m.position.copy(g.p);if(g.t<=0){boom(g.p,g.g);S.remove(g.m);grs.splice(i,1)}continue}}}
  g.v.y-=(sdGameRuntime?.gravity()??18)*dt;g.m.rotation.x+=dt*8;g.m.rotation.z+=dt*5;const np=g.p.clone().add(g.v.clone().multiplyScalar(dt));let ex=g.t<=0;
  const terrain=(MAPS[sel.map].groundHeight?.(np.x,np.z)??0)+.13;
  if(np.y<terrain){np.y=terrain;g.v.y*=-.35;g.v.x*=.7;g.v.z*=.7;if(g.g.imp)ex=1;if(g.g.stk){g.stuck=1;g.v.set(0,0,0);burst(np.clone(),6,0xffa040,3,.25,.08)}}
  indexCollisions();
  const local=collisionCells.get(collisionKey(np.x,np.z))||emptyCollisionCell;
  const hitWall=MAPS[sel.map].boardRay?lockboxEquipmentHit(g.p,np):local.some(b=>!b.collisionRemoved&&np.x>b.x0&&np.x<b.x1&&np.z>b.z0&&np.z<b.z1&&np.y<b.h&&np.y>(b.y0||0));
  if(hitWall){if(g.g.imp)ex=1;else if(g.g.stk){g.stuck=1;g.v.set(0,0,0);np.copy(g.p);burst(np.clone(),6,0xffa040,3,.25,.08)}else{g.v.x*=-.3;g.v.z*=-.3;np.copy(g.p)}}
  if(g.g.imp)for(const b of bots)if(b.al&&Math.hypot(b.x-np.x,b.z-np.z)<.8&&np.y<2)ex=1;
  if(g.g.stk&&!g.stuck)for(const b of bots)if(b.al&&Math.hypot(b.x-np.x,b.z-np.z)<.7&&np.y<2.1&&np.y>(b.y||0)){g.stuck=1;g.sb=b;g.v.set(0,0,0);np.set(b.x,(b.y||0)+1.1,b.z);burst(np.clone(),8,0xff5522,3,.3,.1);msg('STUCK!',1)}
  g.p.copy(np);g.m.position.copy(np);if(ex){boom(np,g.g);S.remove(g.m);grs.splice(i,1)}}
 for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.l-=dt;if(f.grow)f.m.scale.addScalar(f.grow*dt);if(f.sph)f.m.material.opacity=Math.max(0,f.l*1.7);if(f.flight&&f.l>0){
  const {origin,axis,len,duration,glow}=f.flight;
  const tail=Math.min(len,(1-f.l/duration)*Math.max(len,19));
  if(glow){
   f.m.position.copy(origin).addScaledVector(axis,(len+tail)*.5);
   f.m.scale.y=Math.max(0,len-tail);
  }else{
   const points=f.m.geometry.attributes.position;
   points.setXYZ(0,origin.x+axis.x*tail,origin.y+axis.y*tail,origin.z+axis.z*tail);
   points.needsUpdate=true;
  }
 }if(f.fade){f.m.material.opacity=f.fade*Math.min(1,f.l/.1);f.m.scale.x=f.m.scale.z=f.r*(.5+f.l/.16)}if(f.l<=0){releaseMatchEffect(f);fx.splice(i,1)}}
 hmT-=dt;
 if(hmT<=0&&hudHit.classList.contains('on')){
  if(hudHit.classList.contains('bullet')||hudHit.classList.contains('eliminated'))hudHit.classList.remove('on');
  else hudHit.className='';
 }
 dmA=Math.max(0,dmA-dt*.8);
 updateBulletDamageCue(dt);
 const damage=String(Math.max(dmA,bulletDamageFlash));if(hudDamage.style.opacity!==damage)hudDamage.style.opacity=damage;
 updateHudHeading();
 const shield=P.msh>0?cl(P.sh/P.msh*100,0,100):0,health=P.mhp>0?cl(P.hp/P.mhp*100,0,100):0;
 if(shield!==hudShieldValue){hudShieldValue=shield;hudShield.style.width=shield+'%'}
 if(health!==hudHealthValue){hudHealthValue=health;hudHealth.style.width=health+'%'}
 hudSet(hudShieldNumber,Math.max(0,Math.ceil(P.sh||0)));
 hudSet(hudHealthNumber,Math.max(0,Math.ceil(P.hp||0)));
 const shieldHidden=!(P.msh>0);
 if(hudShieldRow.hidden!==shieldHidden)hudShieldRow.hidden=shieldHidden;
 const weapon=cw(),tea=weapon?.k==='TEA';
 const ammoLevel=weapon&&!P.dead?Math.round(cl(weapon.mag/Math.max(1,weapon.m),0,1)*100):0;
 if(ammoLevel!==hudAmmoLevel){hudAmmoLevel=ammoLevel;hudCartridges.style.width=ammoLevel+'%'}
 if(sdGameRuntime?.drivingOnly())return;
 if(P.dead||!weapon){
  hudSet(hudMagazine,'');
  hudSet(hudReserve,'');
  hudSet(hudWeaponName,P.dead?(mode==='Zombies'?'Downed':'Respawning…'):'');
  hudSet(hudWeaponStatus,'');
 }else{
  const reserve=tea?'Heat':String(weapon.res);
  hudSet(hudMagazine,tea?Math.round((1-Math.max(0,weapon.mag)/weapon.m)*100)+'%':weapon.mag);
  hudSet(hudReserve,tea?reserve:'/ '+reserve);
  hudSet(hudWeaponName,weapon.pn||(mode!=='Zombies'&&passWeaponData(weapon.k)?.name)||W[weapon.k].n);
  const melee=mode==='Zombies'&&typeof zAmmoX==='function'?zAmmoX():'';
  hudSet(hudWeaponStatus,rel>0?(tea?'Venting steam…':'Reloading…'):melee);
 }
 if(hudAmmo.classList.contains('incapacitated')!==Boolean(P.dead))hudAmmo.classList.toggle('incapacitated',!!P.dead);
}
const hudHit=$('#hm'),hudDamage=$('#dm'),hudDirection=$('#di'),hudCrosshair=$('#cx');
const hudShield=$('#sh'),hudHealth=$('#hp'),hudAmmo=$('#am');
const hudShieldNumber=$('#hud-shield-number'),hudHealthNumber=$('#hud-health-number'),hudShieldRow=hudShield.closest('.hud-vital');
const hudMagazine=hudAmmo.querySelector('.hud-ammo-readout>b'),hudReserve=hudMagazine.nextElementSibling;
const hudWeaponName=hudAmmo.querySelector('strong'),hudWeaponStatus=hudAmmo.querySelector('small');
const hudCartridges=$('.hud-cartridge-track i'),hudHeading=$('#match-heading'),hudHeadingTrack=hudHeading.firstElementChild;
const hudDirections=['N','NE','E','SE','S','SW','W','NW'],hudHeadingPadding=8;
for(let i=-hudHeadingPadding;i<=24+hudHeadingPadding;i++){
 const tick=document.createElement('span'),direction=i%3===0;
 const degrees=(i*15+360)%360;
 tick.className=direction?'bearing-cardinal':'bearing-degree';
 tick.textContent=direction?hudDirections[degrees/45]:i%2===0?String(degrees):'';
 hudHeadingTrack.append(tick);
}
let lastBearing;
function updateHudHeading(){
 const bearing=(Math.round(-yaw*180/Math.PI)%360+360)%360;
 if(bearing===lastBearing)return;
 lastBearing=bearing;
 hudHeadingTrack.style.transform='translateX('+(-(hudHeadingPadding+.5+bearing/15)*22)+'px)';
 hudHeading.setAttribute('aria-label','Heading '+bearing+' degrees');
}
const objectiveText=$('#ob');
function hudSet(element,value){const text=String(value);if(element.textContent!==text)element.textContent=text}
function setObjectiveText(text){hudSet(objectiveText,text)}
let hudShieldValue,hudHealthValue,hudAmmoLevel;
const reticleRay=V(),reticleCorner=V(),reticleRight=V();
const reticleProperties=['--aim-x','--aim-y','--spread-left','--spread-right','--spread-top','--spread-bottom'];
const reticleValues=new Float64Array(reticleProperties.length).fill(NaN);
function reticleTargetTone(origin,direction,limit){
 let target=null,nearest=limit;
 for(const actor of bots){
  if(!actor.al)continue;
  const [head,body,headRadius,bodyRadius]=hitPts(actor);
  const distance=Math.min(rs(origin,direction,head,headRadius),rs(origin,direction,body,bodyRadius));
  if(distance<nearest){nearest=distance;target=actor}
 }
 if(!target||castW(origin,direction,nearest)<nearest)return '';
 return ally(target)?'friendly':'enemy';
}
function updateAimReticle(w){
 if(!w||hudCrosshair.hidden)return;
 const direction=shotDirection(tg?.b?.al?tg:null),view=C.matrixWorldInverse,projection=C.projectionMatrix.elements;
 const tone=reticleTargetTone(C.position,direction,w.k==='TEA'&&mode!=='Zombies'?38:120);
 if(hudCrosshair.className!==tone)hudCrosshair.className=tone;
 const sx=projection[0]*innerWidth*.5,sy=projection[5]*innerHeight*.5;
 reticleRay.copy(direction).transformDirection(view);
 const x=-reticleRay.x/reticleRay.z*sx-projection[8]*innerWidth*.5;
 const y=reticleRay.y/reticleRay.z*sy+projection[9]*innerHeight*.5;
 const volley=w.k==='KEY',guided=w.k==='LO'||w.heavy&&(w.k==='GL'||w.k==='FT');
 const spread=guided?0:shotSpread(w),corners=volley?2:spread>0?8:0;
 if(volley)reticleRight.set(-direction.z,0,direction.x).normalize().multiplyScalar(keyshooterVolleyStep*(1+cl(w.pap|0,0,3)));
 let left=0,right=0,top=0,bottom=0;
 // Pellets sample a cube around the aim ray. Its eight projected corners bound every possible pellet.
 for(let i=0;i<corners;i++){
  reticleCorner.copy(direction);
  if(volley)reticleCorner.addScaledVector(reticleRight,i?1:-1);
  else{
   reticleCorner.x+=i&1?spread:-spread;
   reticleCorner.y+=i&2?spread:-spread;
   reticleCorner.z+=i&4?spread:-spread;
  }
  reticleCorner.transformDirection(view);
  const dx=(-reticleCorner.x/reticleCorner.z+reticleRay.x/reticleRay.z)*sx;
  const dy=(reticleCorner.y/reticleCorner.z-reticleRay.y/reticleRay.z)*sy;
  left=Math.max(left,-dx);right=Math.max(right,dx);
  top=Math.max(top,-dy);bottom=Math.max(bottom,dy);
 }
 hudCrosshair.toggleAttribute('data-spread',corners>0);
 [x,y,left,right,top,bottom].forEach((value,i)=>{
  const pixels=Math.round(value*20)/20;
  if(reticleValues[i]===pixels)return;
  reticleValues[i]=pixels;hudCrosshair.style.setProperty(reticleProperties[i],pixels+'px');
 });
}
var clk=new THREE.Clock(),onGameRender=null;
const fpsLimitMin=30,fpsLimitUnlimited=241;
let frameInterval=0,nextFrameAt=0;
function setFrameLimit(value){
 const fps=Number(value);
 frameInterval=Number.isInteger(fps)&&fps>=fpsLimitMin&&fps<fpsLimitUnlimited?1000/fps:0;
 nextFrameAt=0;
}
function frameDue(now){
 if(!frameInterval)return true;
 if(now+.15<nextFrameAt)return false;
 if(!nextFrameAt||now-nextFrameAt>=frameInterval)nextFrameAt=now;
 nextFrameAt+=frameInterval;
 return true;
}
var hsT=0,hsK=1;function hitStop(sec,k){if(typeof netOn!='undefined'&&netOn)return;hsT=Math.max(hsT,sec);hsK=k}
function gameFrame(draw){
 let dt=Math.min(clk.getDelta(),.05);
 if(document.body.classList.contains('party-mod-active'))return;
 if(document.body.classList.contains('sf-embedded')){if(typeof netOn!=='undefined'&&netOn)netTick(dt);return}
 if(hsT>0){hsT-=dt;dt*=hsK;if(hsT<=0)hsK=1}
 if(typeof inputTick==='function')inputTick(dt);
 syncMouseCaptureHint();refreshArenaTouch();zReviveHud();
 const scenePane=!run&&typeof studioPane==='function'&&studioPane();
 if(run&&nukeFinale)skNukeTick();
 if(run&&(!paused||sdGameRuntime?.keepsRunning()||(typeof netOn!=='undefined'&&netOn)))upd(dt);
 else if(!run&&!scenePane&&typeof menuCam==='function')menuCam(dt);
 if(typeof netOn!=='undefined'&&netOn)netTick(dt);
 if(typeof vrPost==='function')vrPost(dt);
 if(run){
  if(!P.dead&&gun.visible)tickPassCharm(fpG,dt);
  for(const actor of bots)if(actor.net&&actor.al)tickPassCharm(actor.hg,dt);
 }
 if(streakHitPending){
  if(run&&lastKillT!==t0)playBulletHit(false);
  streakHitPending=false;
 }
 if(draw!==false&&!document.hidden){
  const now=performance.now();
  if(lunarFinale&&fs==='vic'){
   LX.render(lunarFinale.scene,lunarFinale.camera);
  }else if(crashFinale&&fs==='vic'){
   LX.render(crashFinale.scene,crashFinale.camera);
  }else if(!scenePane){
   const cut=run?(skNukeCamera()||jupiterIntroCamera()||jupiterLaunchCamera()||zQuestViewCamera()):null,visible=C.visible;
   const scripted=sdGameRuntime?.render(dt),fov=!cut&&!scripted?sdGameRuntime?.fov():null;
   if(cut||scripted)C.visible=false;
   const originalFov=C.fov;
   if(fov!=null){C.fov=fov;C.updateProjectionMatrix()}
   const flight=typeof jovianFlightScene==='function'?jovianFlightScene():null;
   const victory=typeof jovianVictoryCamera==='function'?jovianVictoryCamera():null;
   const camera=cut||scripted||victory||C;
   try{
    const localView=run&&!flight&&camera===C;
    updateSunShadow(localView&&multiplayerMovement());
    const near=localView&&!R.xr.isPresenting&&ST.optic&&ST.ads>.42&&!P.dead?scopedNearPlane:.03;
    if(C.near!==near){C.near=near;C.updateProjectionMatrix()}
    drawMuzzleShots(localView);
    drawTeaBeam(localView);
    if(run&&(mode==='Domination'||mode==='Hardpoint'))for(const zone of zones)if(zone.sign)zone.sign.visible=!!window.SD_MOD_SESSION||R.xr.isPresenting;
    if(!flight&&run&&mode==='Zombies'&&zq?.jupiter)jupiterBatchEnemies(zq.jupiter);
    const scopeRendered=renderOpticFeed(flight||S,camera);
    if(localView&&near===scopedNearPlane&&gun.visible&&gun.parent===viewRig){
     prepareWeaponEyeClearance(fpG);
     weaponEyeClearance.value=near+.004;
    }
    // Both first-person cameras see the same world pose. The optic pass has
    // already propagated the transforms needed by the main view.
    const reuseScenePose=scopeRendered&&localView&&multiplayerMovement()&&S.autoUpdate;
    if(reuseScenePose)S.autoUpdate=false;
    try{LX.render(flight||S,camera)}finally{if(reuseScenePose)S.autoUpdate=true}
    if(!flight)zRenderTeammateOutlines(camera);
    if(localView&&!P.dead&&!R.xr.isPresenting)updateAimReticle(cw());
    skNukeTrackWarhead(camera);
    skNukeRenderWatch();
    tickMultiplayerHud(flight?null:camera);
    muzzleFlashPending=false;
   }
   finally{
    weaponEyeClearance.value=0;
    C.visible=visible;
    if(fov!=null){C.fov=originalFov;C.updateProjectionMatrix()}
   }
   if(onGameRender)onGameRender(now);
  }
  else if(studioFrame(now,scenePane)&&onGameRender)onGameRender(now);
 }
 if(typeof vrAfter==='function')vrAfter();
}
// File-based loading evaluates the classic scripts separately. Start only when all are ready.
addEventListener('sd-ready',()=>{
 requestAnimationFrame(function loop(now){
  requestAnimationFrame(loop);
  if(!R.xr?.isPresenting&&!document.hidden)gameFrame(frameDue(now));
 });
},{once:true});
// Keep online matches running when the browser suspends requestAnimationFrame.
let backgroundMatchWorker=null,backgroundMatchURL=null;
function syncBackgroundMatch(){
 const active=document.hidden&&typeof netOn!=='undefined'&&netOn;
 if(active&&!backgroundMatchWorker){
  try{
   backgroundMatchURL=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'],{type:'text/javascript'}));
   backgroundMatchWorker=new Worker(backgroundMatchURL);
   backgroundMatchWorker.onmessage=()=>{
    if(document.hidden&&netOn&&!R.xr?.isPresenting)gameFrame(false);
   };
  }catch{
   if(backgroundMatchURL)URL.revokeObjectURL(backgroundMatchURL);
   backgroundMatchURL=null;
  }
 }else if(!active&&backgroundMatchWorker){
  backgroundMatchWorker.terminate();
  URL.revokeObjectURL(backgroundMatchURL);
  backgroundMatchWorker=backgroundMatchURL=null;
 }
}
document.addEventListener('visibilitychange',()=>{nextFrameAt=0;syncBackgroundMatch()});

/* ===================== input.js ===================== */
/* ---------- input ---------- */
$('#go').onclick=()=>beginMatchSearch();$('#again').onclick=()=>{
 if(sdGameRuntime?.leaveParty())return;
 if(window.SD_SPLIT){parent.postMessage('spartan-restart-split',location.origin);return}
 if(!partyActive){startGame();return}
 const map=sel.map,m=mode;
 if(isHost){exitNetworkMatch(true);startNetworkMatch(map,m,true,privateRound)}
 else{exitNetworkMatch(true);openGameParty()}
};$('#tomenu').onclick=()=>{jovianResetPresentation();if(window.SD_MOD_SESSION)return exitNetworkMatch();if(window.SD_SPLIT){parent.postMessage('spartan-exit-split',location.origin);return}if(partyActive){exitNetworkMatch(true);return}netClose();for(const b of bots)S.remove(b.m);bots=[];clearFlags();buildMap();showRank();$('#end').style.display=$('#hud').style.display='none';$('#menu').style.display='block'};

document.addEventListener('pointerlockchange',()=>{
 if(!run||SK.tablet||jovianPointerFree()||sdGameRuntime?.uiOpen())return;
 const locked=document.pointerLockElement===R.domElement;
 if(!locked&&ST.mapOn)releaseTacticalKey();
 if(locked)mouseCapturePending=false;
 else if(mouseCapturePending)return;
 syncMouseCaptureHint();
 if(Boolean(paused)===!locked)return;
 paused=!locked;
 (locked?hidePause:showPause)();
});
addEventListener('mousemove',e=>{if(!run||paused||ST.mapOn||SK.tablet||desktopMouse()&&document.pointerLockElement!==R.domElement||jupiterIntroActive()||zQuestCutActive()||jovianInputBlocked()||(typeof EMO!='undefined'&&EMO.open))return;const k=.0022*sens*fr;yaw-=e.movementX*k;pitch=cl(pitch-e.movementY*k,-1.45,1.45);sw.x=cl(sw.x-e.movementX*.0012,-.1,.1);sw.y=cl(sw.y-e.movementY*.0012,-.08,.08)});
addEventListener('mousedown',e=>{
 if(e.button!==0||!run||paused||ST.mapOn||SK.tablet||jovianInputBlocked())return;
 if(e.target.closest?.('#jovian-dossier-open'))return;
 if(desktopMouse()&&document.pointerLockElement!==R.domElement)return;
 if(!isTouch){trig=1;fresh=1;}
});
R.domElement.addEventListener('click',()=>{
 if(run&&!paused&&!over&&mouseCapturePending&&desktopMouse()&&!jovianInputBlocked()&&!sdGameRuntime?.uiOpen())lockPtr();
});
addEventListener('mouseup',e=>{if(e.button==0)trig=0});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if(!run||paused)return;kbDown(e)});
addEventListener('keyup',e=>key[RB(e.code)]=0);
;
;

/* ######## maps.js ######## */
/* ===================== maps.js ===================== */
/* ---------- shared building toolkit + the map Rust ----------
   Box format: [x,z,w,d,top,y0,colour,texture] (collision + visuals). Visual only (V and deco): [x,z,w,d,top,y0,colour,shape,texture], shape b box, e glow, g glass, s sphere, c cylinder, k cone.
   Open maps have no tall walls. The play area is enclosed by a fence with an invisible wall on top (barrierLine) and the rest of the world is detailed beyond the fence. */
var MK={
 rnd(seed){let s=seed||7;return()=>(s=(s*16807)%2147483647)/2147483647},
 /* wall along x (hz) or z with openings ops=[[offset from centre,width,bottom,top]...] measured from y0 */
 wall(B,hz,cx,cz,len,t,y0,y1,ops,c,k){ops=(ops||[]).slice().sort((p,q)=>p[0]-q[0]);let cur=-len/2;
  const put=(a,b,lo,hi)=>{if(b-a<.03||hi-lo<.03)return;const m=(a+b)/2,l=b-a;B(hz?cx+m:cx,hz?cz:cz+m,hz?l:t,hz?t:l,hi,lo,c,k)};
  for(const[o,w,bt,tp]of ops){put(cur,o-w/2,y0,y1);put(o-w/2,o+w/2,y0,y0+bt);put(o-w/2,o+w/2,y0+tp,y1);cur=o+w/2}put(cur,len/2,y0,y1)},
 /* four walls with doors / windows per side (n = -z, s = +z, w = -x, e = +x) and an optional flat roof */
 room(B,o){const{x,z,w,d,h,y0=0,t=.35,c,k,roof=1,rc,rk,rt=.3,dr={},wn={}}=o,ops=s=>[...(dr[s]||[]).map(([f,wd,ht])=>[f,Math.max(2.4,wd||2.4),0,ht||2.4]),...(wn[s]||[]).map(([f,wd])=>[f,wd||1.2,1.1,2.1])],W=MK.wall;
  W(B,1,x,z-d/2+t/2,w,t,y0,y0+h,ops('n'),c,k);W(B,1,x,z+d/2-t/2,w,t,y0,y0+h,ops('s'),c,k);W(B,0,x-w/2+t/2,z,d-2*t,t,y0,y0+h,ops('w'),c,k);W(B,0,x+w/2-t/2,z,d-2*t,t,y0,y0+h,ops('e'),c,k);
  if(roof)B(x,z,w+.2,d+.2,y0+h+rt,y0+h,rc||c,rk||k)},
 /* stairs: n steps rising .3 each, running in direction dir ('n','s','e','w'), starting at (x,z) = bottom centre */
 stairs(B,x,z,wd,n,dir,c,k,rise=.3,run=.62,y0=0){for(let i=0;i<n;i++){const o=(i+.5)*run,top=y0+rise*(i+1),px=dir=='e'?x+o:dir=='w'?x-o:x,pz=dir=='s'?z+o:dir=='n'?z-o:z,hz=dir=='e'||dir=='w';B(px,pz,hz?run:wd,hz?wd:run,top,y0,c,k)}},
 /* a floor slab with a rectangular hole (hx,hz centre, hw,hd size) so a stairwell can pass through */
 slab(B,x,z,w,d,top,y0,c,k,hole){if(!hole){B(x,z,w,d,top,y0,c,k);return}const[hx,hz,hw,hd]=hole,x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,a=hx-hw/2,b=hx+hw/2,e=hz-hd/2,f=hz+hd/2;
  if(a-x0>.05)B((x0+a)/2,z,a-x0,d,top,y0,c,k);if(x1-b>.05)B((b+x1)/2,z,x1-b,d,top,y0,c,k);if(e-z0>.05)B(hx,(z0+e)/2,hw,e-z0,top,y0,c,k);if(z1-f>.05)B(hx,(f+z1)/2,hw,z1-f,top,y0,c,k)}
};

/* The original builders in core.js are replaced by the modern remakes below. */
(()=>{
 const blockfort=MAPS.Blockfort.b(),pillars=MAPS.Pillars.b(),canyon=MAPS.Canyon.b();
 const edgeX=48,edgeZ=56;
 MAPS['Classic Crossroads']={
  d:'The original Blockfort, Pillars and Canyon interlock in one arena',
  H:58,open:1,sky:0xa8c4cc,gr:0x687956,gt:'grass',fogF:155,
  hemi:.96,hemiG:0x73755b,sunI:.92,sunC:0xffebc9,
  inside:(x,z)=>Math.abs(x)<edgeX-1&&Math.abs(z)<edgeZ-1,
  tb:[-edgeX,-edgeZ,edgeX,edgeZ],
  fb:[[-38,0],[34,24]],zn:[[-20,11],[14,-28],[12,24]],
  b(){
   // Blockfort sits west of the forum. A quarter turn opens Canyon's gaps toward both.
   const a=[
    ...blockfort.map(([x,z,w,d,h])=>[x-20,z,w,d,h,0,0x8d99a3,'brick']),
    ...pillars.map(([x,z,w,d,h])=>[x+14,z-28,w,d,h,0,0xb09878,'concrete']),
    ...canyon.map(([x,z,w,d,h])=>[12-z,24+x,d,w,h,0,0x9c795b,'sand'])
   ];
   const cover=(x,z,w,d,h)=>a.push([x,z,w,d,h,0,0x8a8374,'brick']);
   cover(-32,-33,5,1.4,1.35);
   cover(-25,-43,1.4,4,1.55);
   cover(-15,-28,4,1.4,1.15);
   cover(-33,28,4,1.4,1.35);
   cover(-28,40,1.4,5,1.55);
   cover(38,-5,1.4,4,1.35);
   cover(32,46,4,1.4,1.35);

   const v=this._v=[];
   const ground=(x,z,w,d,h,color,texture)=>v.push([x,z,w,d,h,0,color,'b',texture]);
   ground(14,-28,50,50,.025,0x998d72,'cobble');
   ground(12,26,70,50,.025,0xa78965,'sand');
   ground(-20,0,19,19,.05,0x7c8270,'cobble');
   ground(-5,-12,12,4,.045,0x928972,'cobble');
   ground(-10,11,14,4,.045,0x928972,'cobble');
   ground(3,8,4,42,.04,0x928972,'cobble');

   barrierLine(a,-edgeX,-edgeZ,edgeX,-edgeZ,0);
   barrierLine(a,-edgeX,edgeZ,edgeX,edgeZ,1);
   barrierLine(a,-edgeX,-edgeZ,-edgeX,edgeZ,2);
   barrierLine(a,edgeX,-edgeZ,edgeX,edgeZ,0);
   return a;
  }
 };
})();

/* ===================== RUST ===================== */
/* An abandoned desert oil refinery. Layout traced from the reference top-down map (1 map pixel = .075 m): a central drilling tower with a conveyor stair, a tank farm top right,
   sheds on the left, a pit and low barriers right of centre, a tanker truck and pickup bottom right. Play area 51 x 59 m inside a fence; dunes, a pipeline, a derrick,
   a rail line with train cars, containers, rocks and pylons surround it. */
MAPS.Rust={d:'Desert oil refinery: tower with a conveyor stair, tank farm, sheds and a pit',H:31,open:1,sky:0xdcc79f,gr:0xcdb78a,gt:'sand',bc:0xc4a878,hemi:.95,hemiC:0xfff2d8,hemiG:0x8a7650,sunI:.95,sunC:0xfff0d0,fogF:150,
 fb:[[-6,-27],[6,27]],zn:[[-10,14],[2,-3],[17,-10]],tb:[-25.8,-29.8,25.8,29.8],
 inside:(x,z)=>Math.abs(x)<24&&Math.abs(z)<28,
 lights:[[-2.6,17.2,-5.3,0xff8a30,1.6,46],[-2.6,4,-5,0xffd9a0,.5,14]],
 b(){const a=[],v=MAPS.Rust._v,B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>v.push([x,z,w,d,h,y0||0,c,s||'b',t]),X=p=>(p-948)*.075,Z=p=>(p-945)*.075,R=(x0,y0,x1,y1)=>[(X(x0)+X(x1))/2,(Z(y0)+Z(y1))/2,(x1-x0)*.075,(y1-y0)*.075],rnd=MK.rnd(11),TAN=0xc9ad7c,RUST=0x8a4a2a,DRUST=0x5a3320,STEEL=0x7a8087,RED=0xa03a2a,WHITE=0xd9d4c4,CONC=0xb5ac98,YEL=0xd7a82a,BLK=0x222426;
  const barrel=(x,z,c)=>{B(x,z,.7,.7,1.05,0,c||RUST,'rust');V(x,z,.74,.74,1.05,0,c||RUST,'c','rust');V(x,z,.78,.78,.08,.5,0x2a2a2a,'c')},
   crate=(x,z,w,d,h,c)=>{B(x,z,w,d,h,0,c||0x9a7a4a,'plank')},
   jersey=(x,z,hz,n)=>{for(let i=0;i<n;i++){const p=(i-(n-1)/2)*3.1,bx=hz?x+p:x,bz=hz?z:z+p;B(bx,bz,hz?3:.7,hz?.7:3,1.05,0,CONC,'concrete');V(bx,bz,hz?2.9:.9,hz?.9:2.9,.5,0,CONC,'b','concrete')}},
   sand=(x,z,w,d)=>{B(x,z,w,d,1.0,0,0xb89a60);V(x,z,w+.1,d+.1,1.1,.55,0xa88a52,'s')},
   container=(x,z,hz,c,h0)=>{const L=6,Wd=2.5,y=h0||0;B(x,z,hz?L:Wd,hz?Wd:L,y+2.6,y,c,'rust');for(let i=-2;i<=2;i++)V(hz?x+i*1.1:x,hz?z:z+i*1.1,hz?.08:Wd+.04,hz?Wd+.04:.08,y+2.55,y+.1,0x00000000+(c==RED?0x7a2a1e:0x4a4a3a),'b')};
  /* ---- ground: tarmac patches, oil stains, tracks and cracks ---- */
  const pad=(x0,y0,x1,y1,c)=>{const r=R(x0,y0,x1,y1);V(r[0],r[1],r[2],r[3],.05,0,c||0x7d7466,'b','concrete')};
  pad(860,800,1100,1100);pad(640,1080,800,1260,0x8a8070);pad(1090,1090,1280,1260,0x8a8070);pad(1100,640,1280,800,0x8f8574);pad(700,640,860,780,0x8a8070);
  for(let i=0;i<26;i++){const x=(rnd()-.5)*46,z=(rnd()-.5)*54;V(x,z,1+rnd()*3.5,1+rnd()*3,.04,0,0x3a2c22,'s')}
  for(let i=0;i<14;i++)V((rnd()-.5)*44,(rnd()-.5)*54,.12,2+rnd()*4,.045,0,0x5a4e3a,'b','concrete');
  for(let i=0;i<30;i++)V((rnd()-.5)*48,(rnd()-.5)*56,.5+rnd()*1.2,.5+rnd()*1.2,.3+rnd()*.3,0,0xbfa574,'s');
  /* ---- the central tower: open bay under a steel deck, a tall body above, and a conveyor stair up the south side ---- */
  const T=R(870,830,960,925),TB=R(897,852,943,903);
  for(const sx of[-1,1])for(const sz of[-1,1]){B(T[0]+sx*(T[2]/2-.45),T[1]+sz*(T[3]/2-.45),.7,.7,3.2,0,RUST,'rust');V(T[0]+sx*(T[2]/2-.45),T[1]+sz*(T[3]/2-.45),.9,.9,3.2,0,DRUST,'b','rust')}
  B(T[0],T[1],.7,.7,3.2,0,RUST,'rust');B(T[0]-2.4,T[1],.6,.6,3.2,0,RUST,'rust');B(T[0]+2.4,T[1],.6,.6,3.2,0,RUST,'rust');
  B(T[0],T[1],T[2],T[3],3.6,3.2,STEEL,'metal');                                   /* deck */
  B(TB[0],TB[1],TB[2],TB[3],14.5,3.6,TAN,'metal');                                 /* tower body */
  V(TB[0],TB[1],TB[2]+.4,TB[3]+.4,9.5,3.6,0x7d8590,'b','metal');V(TB[0],TB[1]+TB[3]/2+.25,3,.1,12.6,6.5,0xf2f0e6,'b','plank');V(TB[0],TB[1]+TB[3]/2+.32,2,.05,11.6,8.0,0xc8362a,'e');
  for(const sx of[-1,1])for(let i=0;i<4;i++){V(TB[0]+sx*(TB[2]/2+.05),TB[1]-1.4+i*1.1,.08,.7,6.6,4.6,0x1b2430,'g');V(TB[0]-1.2+i*.8,TB[1]-TB[3]/2-.05,.5,.08,9.2,5.6,0x1b2430,'g')}
  /* upper section with railings, two tall exhaust stacks with a flame */
  V(TB[0],TB[1],TB[2]-1,TB[3]-1,18,14.5,0x8a8f96,'b','metal');V(TB[0]-.8,TB[1],.9,.9,22,18,0xb9a070,'c','metal');V(TB[0]+.8,TB[1],.9,.9,22,18,0xb9a070,'c','metal');V(TB[0]-.8,TB[1],.5,.5,24.5,22,0xff8a30,'k');V(TB[0]-.8,TB[1],.3,.3,25.5,22.6,0xffd070,'e');
  for(let i=0;i<10;i++){const q=i/10*6.28;V(TB[0]+Math.cos(q)*2.5,TB[1]+Math.sin(q)*2.5,.1,.1,15.6,14.5,0x2a2a2e,'b','metal')}V(TB[0],TB[1]-2.5,5.2,.08,15.5,15.4,0x2a2a2e,'b');V(TB[0],TB[1]+2.5,5.2,.08,15.5,15.4,0x2a2a2e,'b');
  /* catwalk bracing under the deck and a ladder up the west leg */
  for(let i=0;i<8;i++){V(T[0]-T[2]/2+.2,T[1]+T[3]/2-.4-i*.8,.05,.05,.3+i*.4,0,YEL,'b')}
  for(let i=0;i<9;i++)V(T[0]-T[2]/2-.12,T[1]+T[3]/2-.8,.04,.5,.4+i*.38,.3+i*.38,YEL,'b');
  crate(T[0]-1.8,T[1]+1.2,1.4,1.4,1.4);crate(T[0]+2,T[1]-1.6,1.2,1.2,1.1,0x6a5a3a);barrel(T[0]+1.3,T[1]+2,DRUST);barrel(T[0]+.5,T[1]+2.4,0x8a2a1a);barrel(T[0]-2.4,T[1]-1.8,0x2a4a6a);
  B(T[0]+1.8,T[1]+1.5,.9,.9,1.2,0,0x6a6a60,'metal');V(T[0]+1.8,T[1]+1.5,.95,.95,1.25,0,0x6a6a60,'b','metal');
  /* conveyor stair: 12 steps (.3 each) up to a bridge that meets the deck at 3.6 */
  const SX=-1.6;MK.stairs(B,SX,Z(1095),2.4,12,'n',0x8a8f96,'metal',.3,.625);
  B(SX,(Z(995)+Z(925))/2,2.4,Z(995)-Z(925),3.6,3.2,0x8a8f96,'metal');
  for(const sd of[-1,1]){V(SX+sd*1.25,(Z(1095)+Z(925))/2+1.2,.08,Z(1095)-Z(925)-2.4,1.1,0,0x6a6f76,'b','metal');for(let i=0;i<12;i++)V(SX+sd*1.25,Z(1095)-.4-i*.625,.08,.08,.3*(i+1)+1.0,.3*i,0x2a2a2e,'b');V(SX+sd*1.25,(Z(995)+Z(925))/2,.08,Z(995)-Z(925),4.7,4.6,0x2a2a2e,'b')}
  for(let i=0;i<6;i++){V(SX,Z(1095)-1+i*1.2,2.5,.14,.3*(2*i+3)+.02,.3*(2*i+3),0xd7a82a,'b')}
  B(SX-1.0,Z(990),.5,.5,3.2,0,RUST,'rust');B(SX+1.0,Z(990),.5,.5,3.2,0,RUST,'rust');B(SX,Z(935),.5,.5,3.2,0,RUST,'rust');
  V(SX,Z(945),.5,.7,.04,0,0x7a2a1e,'b');
  /* ---- tank farm top right: concrete bund, three tanks, pipes and a ramp ---- */
  const TF=R(1130,640,1250,785);V(TF[0],TF[1],TF[2],TF[3],.35,0,0xa8a08c,'b','concrete');
  for(const[px,py]of[[1172,692],[1218,692],[1195,744]]){const x=X(px),z=Z(py);B(x,z,4.2,4.2,7,0,RUST,'rust');V(x,z,4.4,4.4,7,0,0x8c5030,'c','rust');V(x,z,4.3,4.3,7.7,7,0x6a3a24,'k');V(x,z,4.6,4.6,.2,5.2,DRUST,'c');V(x,z,4.6,4.6,.2,2.4,DRUST,'c');V(x+2.4,z,.25,.25,5.5,.3,0x5a5a60,'c')}
  B(TF[0]-2.8,TF[1]+5.2,6,.4,1.0,0,CONC,'concrete');B(TF[0]+4.5,TF[1]+5.2,5,.4,1.0,0,CONC,'concrete');crate(TF[0]-4,TF[1]+3,1.6,1.6,1.3);barrel(TF[0]+5,TF[1]-1,RED);barrel(TF[0]+5.8,TF[1]-.5,RUST);
  V(TF[0],TF[1]-4,10,.35,2.3,1.9,0x5a5a60,'b','metal');for(let i=-4;i<=4;i+=2)V(TF[0]+i,TF[1]-4,.2,.2,2,0,0x4a4a50,'b');
  /* ---- top left sheds (two) ---- */
  const s1=R(748,683,792,767),s2=R(795,688,830,767);
  MK.room(B,{x:s1[0],z:s1[1],w:s1[2],d:s1[3],h:3.2,c:TAN,k:'rust',rc:DRUST,rk:'metal',dr:{s:[[-.4,1.9]],e:[[.8,1.6]]},wn:{n:[[0,1.2]],w:[[-1.4,1.2]]}});
  MK.room(B,{x:s2[0],z:s2[1],w:s2[2],d:s2[3],h:3.0,c:0xb8997a,k:'rust',rc:DRUST,rk:'metal',dr:{s:[[.4,1.9]],w:[[.8,1.6]]},wn:{n:[[0,1.2]],e:[[-1,1.2]]}});
  crate(s1[0]-.3,s1[1]-1.5,1.3,1.3,1.2);barrel(s2[0]+.6,s2[1]-1.8);barrel(s2[0]-.2,s2[1]-1.6,0x2a4a6a);
  /* ---- big shed bottom left with two doors, windows and crates inside ---- */
  const bs=R(683,1090,773,1183);
  MK.room(B,{x:bs[0],z:bs[1],w:bs[2],d:bs[3],h:3.8,c:0xcfb58a,k:'rust',rc:0x6a4a30,rk:'metal',dr:{n:[[.8,2.2]],e:[[-.5,2.2]],w:[[1.5,1.8]]},wn:{s:[[-1.5,1.4],[1.5,1.4]],n:[[-2,1.2]],e:[[2.1,1.2]]}});
  crate(bs[0]-1.8,bs[1]+1.6,1.6,1.6,1.5);crate(bs[0]-1.8,bs[1]+.1,1.2,1.2,1.1,0x6a5a3a);crate(bs[0]+1.8,bs[1]+2.2,1.3,2,1.0,0x6a5a3a);barrel(bs[0]+2.2,bs[1]-1.8);B(bs[0],bs[1]+.5,1.6,.5,1.0,0,0x555a5e,'metal');
  V(bs[0],bs[1],bs[2]-.6,bs[3]-.6,.06,0,0x6a5a46,'b','plank');V(bs[0]+1,bs[1]-2.9,.9,.9,3.7,3.4,0xffe0a0,'e');
  /* ---- two containers bottom left, a container stack bottom centre ---- */
  const c1=R(673,1185,728,1215),c2=R(673,1218,728,1245);container(c1[0],c1[1],1,RED);container(c2[0],c2[1],1,0x4a5a6a);
  const c3=R(876,1215,958,1275);container(c3[0],c3[1],1,0x6b6a45);container(c3[0]+.6,c3[1]+.2,1,RED,2.6);for(let i=0;i<5;i++)B(c3[0]-3.3+i*.3,c3[1]+1.7+i*.3,.4,.4,.4+i*.1,0,0x6a4a2a);
  MK.stairs(B,c3[0]-3.3,c3[1]+3.3,1,8,'n',0x6a4a2a,'plank',.3,.34);   /* pallet ramp */
  /* ---- right shed, with a loading dock ---- */
  const rs=R(1190,827,1280,960);
  MK.room(B,{x:rs[0],z:rs[1],w:rs[2],d:rs[3],h:3.6,c:0xd1b894,k:'rust',rc:0x5a3a28,rk:'metal',dr:{w:[[-2,2],[3,2]],s:[[1.4,2.2]]},wn:{e:[[-2.5,1.4],[.5,1.4],[3.2,1.4]],n:[[0,1.4]]}});
  B(rs[0]-4.4,rs[1]+1.6,2,6,.9,0,CONC,'concrete');crate(rs[0]+1,rs[1]-2,1.5,1.5,1.5);crate(rs[0]-1.4,rs[1]-2.6,1.2,1.2,1.2,0x6a5a3a);barrel(rs[0]+2,rs[1]+3);barrel(rs[0]+2.8,rs[1]+3.2,0x8a2a1a);
  /* ---- guard shack mid left ---- */
  const gs=R(753,878,805,922);MK.room(B,{x:gs[0],z:gs[1],w:gs[2],d:gs[3],h:2.8,c:0xc4a878,k:'rust',rc:DRUST,rk:'metal',dr:{e:[[0,1.6]]},wn:{n:[[0,1]],s:[[0,1]],w:[[0,1]]}});B(gs[0]-1,gs[1],.8,1.8,.9,0,0x6a5a3a,'plank');
  /* ---- long walls on the left: a lane with two gaps ---- */
  MK.wall(B,0,X(700),(Z(712)+Z(1000))/2,Z(1000)-Z(712),.45,0,2.4,[[-4,2.4,0,2.4],[3,2.4,0,2.4]],CONC,'concrete');
  MK.wall(B,1,(X(700)+X(850))/2,Z(810),X(850)-X(700),.45,0,2.4,[[-4,2.4,0,2.4]],CONC,'concrete');
  for(let i=0;i<7;i++)V(X(700),Z(715)+i*3,.7,.5,2.6,2.4,0x8f8878,'b','concrete');
  /* ---- pit and low walls right of centre ---- */
  const pt=R(1005,1010,1075,1050);B(pt[0],pt[1]+pt[3]/2-.2,pt[2],.4,1.25,0,CONC,'concrete');B(pt[0]-pt[2]/2+.2,pt[1],.4,pt[3],1.25,0,CONC,'concrete');B(pt[0]+pt[2]/2-.2,pt[1],.4,pt[3],1.25,0,CONC,'concrete');
  V(pt[0],pt[1],pt[2]-.8,pt[3]-.8,.06,0,0x2a2118,'b','concrete');crate(pt[0]+.4,pt[1]-.3,1.4,1.4,1.3);barrel(pt[0]-1.4,pt[1]+.2,BLK);B(pt[0]+pt[2]/2+.6,pt[1]+.2,.5,pt[3]+.4,1.0,0,CONC,'concrete');
  /* ---- barrier strip right of centre ---- */
  jersey(X(1075),Z(965),1,4);jersey(X(1130),Z(965),1,2);
  /* ---- tanker truck and pickup bottom right, derelict car upper left ---- */
  B(18,12.4,2.6,2.6,2.9,0,WHITE,'metal');V(18,11.6,2.5,.1,2.4,1.6,0x2a3a4a,'g');V(18,12.4,2.7,2.7,.2,2.9,0x6a6a60,'b','metal');B(18,17.4,2.6,7,2.7,.4,0x9a5a2a,'rust');V(18,17.4,2.7,7.1,2.9,2.7,0x7a4a26,'b','rust');
  for(const sx of[-1,1])for(const zz of[11.8,16,18.5])V(18+sx*1.4,zz,.35,.9,.9,0,BLK,'c');for(const zz of[14,20.7])V(18,zz,2.65,.15,2.7,.4,0x5a3a20,'b');V(18,14.4,.8,.4,3.4,2.9,0x4a4a50,'c');
  B(7.7,19.3,2.2,4.8,1.1,0,0x4a4f52,'metal');B(7.7,18.2,2,1.8,1.85,.9,0x3a3f42,'metal');V(7.7,17.3,1.9,.08,1.75,1.1,0x1a2430,'g');for(const sx of[-1,1])for(const zz of[17.9,20.5])V(7.7+sx*1.05,zz,.3,.7,.7,0,BLK,'c');
  B(-9,-24,2,4.4,1.3,0,0x6a5a4a,'rust');V(-9,-24,1.95,4.3,1.9,1.2,0x4a3f35,'b','rust');B(14,-3,4.4,2,1.3,0,0x3a4a5a,'rust');V(14,-3,3,1.9,1.95,1.2,0x2a3a4a,'b','rust');
  /* ---- scattered cover: barrels, crates, sandbags, jersey barriers, pallets ---- */
  jersey(-4,-13,1,3);jersey(10,-8,0,2);jersey(-8,5,0,2);jersey(-23,3,0,2);jersey(23,-10,0,2);jersey(0,26,1,3);jersey(-22,-23,1,2);
  sand(-1,15,3.4,1);sand(-9,22,1,3.2);sand(13,6,3.2,1);sand(21,22,1,3.2);sand(-12,-5.8,1,3);
  barrel(-6,9.5);barrel(-6.8,9.8,0x2a4a6a);barrel(3,10,0x8a2a1a);barrel(12,-2.5);barrel(-3,-15.8,DRUST);barrel(-1.8,-16.3);barrel(10.5,24,0x2a4a6a);barrel(22,6,RUST);barrel(22.8,6.4,RED);barrel(-21,-8.5,RUST);
  crate(-2,9,1.6,1.6,1.4);crate(8,12,1.4,1.4,1.2,0x6a5a3a);crate(1.5,-12,1.3,1.3,1.2);crate(-15,-9,1.5,1.5,1.5);crate(-14.5,-7.2,1.2,1.2,1.1,0x6a5a3a);crate(10,26,1.5,1.5,1.4);crate(22,-5,1.3,1.3,1.1,0x6a5a3a);crate(-10,26,1.7,1.7,1.5);
  B(-6.3,-12.8,1.5,.8,.9,0,0x7a7a7a,'metal');B(4,-8,.9,.9,1.9,0,0x5a5a60,'metal');B(12,18.5,.6,.6,2.2,0,0x5a5a60,'metal');
  /* ---- pipes on the ground (low, mantle-able), sign posts, lamps, hazard lines, tyres ---- */
  B(-3,-22,7,.7,.7,0,0x6a4a34,'rust');V(-3,-22,7.2,.8,.8,0,0x7a5a40,'b','rust');B(11,-26,.7,6,.7,0,0x6a4a34,'rust');V(11,-26,.8,6.2,.8,0,0x7a5a40,'b','rust');
  for(const[x,z]of[[-12,-10],[4,-25],[14,10],[-6,19],[22,-17],[-20,24]]){V(x,z,.18,.18,5.2,0,0x3a3a3e,'c');V(x+.5,z,1.2,.5,5.4,4.9,0x2a2a2e,'b');V(x+.9,z,.35,.35,5.0,4.8,0xfff0c0,'e')}
  for(const[x,z]of[[-18.8,-5],[17,-2.6],[2,19]]){for(let i=0;i<3;i++)B(x,z,.9,.9,.5+i*.5,0,0x1b1b1c,'c'),V(x,z,1,1,.5+i*.5,i*.5,0x1b1b1c,'c')}
  for(let i=0;i<6;i++){V(-23+i*2.6,26.3,1.2,.18,.06,0,i%2?YEL:BLK,'b')}for(let i=0;i<6;i++)V(23,-26+i*2.6,.18,1.2,.06,0,i%2?YEL:BLK,'b');
  /* ---- the fence ---- */
  barrierLine(a,-25.6,-29.6,25.6,-29.6,0);barrierLine(a,-25.6,29.6,25.6,29.6,1);barrierLine(a,-25.6,-29.6,-25.6,29.6,2);barrierLine(a,25.6,-29.6,25.6,29.6,0);
  return a},
 /* ---- the world beyond the fence ---- */
 deco(){const o=[],rnd=MK.rnd(23),V=(x,z,w,d,h,y0,c,s,t)=>o.push([x,z,w,d,h,y0||0,c,s||'b',t]),RUST=0x8a4a2a,SD=[0xcdb78a,0xc7b080,0xd3bd90,0xbfa874];
  /* dunes in rings, bigger further out, with a pale crest on top */
  for(let r=0;r<150;r++){const q=rnd()*6.283,d=34+rnd()*100,x=Math.cos(q)*d,z=Math.sin(q)*d*1.05;if(Math.abs(x)<28&&Math.abs(z)<32)continue;const w=14+rnd()*30+d*.12,hh=2+rnd()*7+d*.045;V(x,z,w,w*(.6+rnd()*.8),hh-hh*.4,-hh*.8,SD[r&3],'s','sand')}
  for(let i=0;i<12;i++){const q=i/12*6.283+.2;V(Math.cos(q)*125,Math.sin(q)*125,80,60,34,-8,0xc2a874,'s','sand')}
  for(let r=0;r<80;r++){const q=rnd()*6.283,d=30+rnd()*50,x=Math.cos(q)*d,z=Math.sin(q)*d;if(Math.abs(x)<27.5&&Math.abs(z)<31.5)continue;V(x,z,.6+rnd()*1.6,.5+rnd()*1.4,.5+rnd()*1.1,0,0x8a7a62,'s')}
  /* pipeline along the west side with flanges, supports and a riser */
  for(let i=0;i<6;i++){const z=-52+i*20;V(-34,z+7,2.4,16.4,2.7,.4,0x8a6a4a,'b','rust');V(-34,z-1.5,2.8,.5,2.9,.2,0x5a4a3a,'b');V(-34,z+15,2.8,.5,2.9,.2,0x5a4a3a,'b');for(const dz of[3,11])V(-34,z+dz,.7,.7,.5,0,0x4a3a2a,'b','concrete')}
  V(-34,-60,2.4,2.4,5,.4,0x8a6a4a,'b','rust');V(-34,66,2.4,2.4,5,.4,0x8a6a4a,'b','rust');V(-41,20,2.2,30,2.4,.2,0x7a5a3e,'b','rust');V(-41,36,2.6,.6,2.9,.1,0x4a3a2a,'b');
  /* the derrick: four legs narrowing upward, rings and X braces, crown block and a platform */
  const lat=(x,z,hh,w0)=>{for(let lv=0;lv<10;lv++){const y=lv*hh/10,w=w0*(1-lv*.075),y1=y+hh/10;for(const sx of[-1,1])for(const sz of[-1,1])V(x+sx*w/2,z+sz*w/2,.32,.32,y1,y,0x8a5a3a,'b','rust');V(x,z+w/2,w,.14,y+.2,y,0x7a4a2a,'b');V(x,z-w/2,w,.14,y+.2,y,0x7a4a2a,'b');V(x+w/2,z,.14,w,y+.2,y,0x7a4a2a,'b');V(x-w/2,z,.14,w,y+.2,y,0x7a4a2a,'b');
    for(const sd of[-1,1]){V(x+sd*w*.25,z+w/2,.1,.1,y1,y,0x6a3a22,'b');V(x+sd*w*.25,z-w/2,.1,.1,y1,y,0x6a3a22,'b')}}V(x,z,w0*.4,w0*.4,hh+2.4,hh,0x5a5a60,'b','metal');V(x,z,w0*.8,w0*.8,hh*.62,hh*.6,0x6a6a60,'b','metal')};
  lat(-38,-38,34,7);lat(46,-52,20,4.6);
  /* power pylons on a diagonal, with a catenary of dark cables suggested by thin beams */
  for(let i=0;i<5;i++){const x=-70+i*34,z=60-i*30;lat(x,z,22,3.6);V(x,z,10,.3,21.2,20.6,0x2a2a2e,'b');V(x,z,8,.3,18.5,18,0x2a2a2e,'b')}
  /* the rail line to the east: track, sleepers, tank cars, a locomotive and a boxcar */
  V(40,0,.2,160,.2,0,0x3a3a3e,'b');V(41.6,0,.2,160,.2,0,0x3a3a3e,'b');for(let i=-38;i<38;i++)V(40.8,i*2.1,2.8,.5,.22,0,0x3a2a1e,'b','plank');
  const car=(z,len,c,h)=>{V(40.8,z,2.9,len,h+.6,.7,c,'b','rust');V(40.8,z,2.4,len-1.2,h+1.2,h+.5,0x4a3a2a,'b','rust');for(const dz of[-1,1])for(const dx of[-1,1])V(40.8+dx*1.1,z+dz*len*.32,.4,1.6,.9,0,0x1b1b1c,'c')};
  car(-52,11,0x3a3a3e,2.6);car(-39,11,0x6a2a1e,2.8);car(-26,12,0x2a2a2e,2.4);car(-12,10,0x5a3a22,2.6);car(6,12,0x3a3a3e,2.6);car(24,11,0x6a4a2a,2.8);car(40,12,0x4a4a50,2.6);
  V(40.8,-66,3.4,13,4.6,.7,0x2a2f36,'b','metal');V(40.8,-66,2.8,6,5.6,4.2,0x1b2028,'b');V(40.8,-60.4,3.5,2.2,3.4,.6,0xd7a82a,'b');
  /* shipping containers stacked east and south east beyond the fence */
  for(let i=0;i<6;i++){const c=[0x9a3a2a,0x3a5a6a,0x6b6a45,0x8a5a2a][i&3];V(32,-4+i*6.4,2.7,6.1,2.7,0,c,'b','rust');if(i%2==0)V(32,-4+i*6.4+.5,2.7,6,5.4,2.7,[0x3a5a6a,0x9a3a2a][(i>>1)&1],'b','rust')}
  /* rocky cliff and rubble to the south with scrub and a ruined shed */
  for(let r=0;r<40;r++){const x=(rnd()-.5)*70,z=36+rnd()*18,w=3+rnd()*7;V(x,z,w,w*.8,w*.7,-w*.2,0x8a7a62+((rnd()*20|0)<<8),'s')}
  for(let r=0;r<30;r++){const x=(rnd()-.5)*62,z=33+rnd()*14;V(x,z,.8+rnd(),.8+rnd(),.5+rnd()*.7,0,0x6a6a3a,'s')}
  V(24,40,6,5,3,0,0x9a7a52,'b','rust');V(24,40,6.4,5.4,3.3,3,0x5a3a28,'b','metal');V(-6,45,4,3,2.6,0,0x8a6a4a,'b','rust');
  /* palms near the south east corner and by the fence */
  const palm=(x,z)=>{V(x,z,.35,.35,5,0,0x6a4a2a,'c');for(let i=0;i<7;i++){const q=i/7*6.283;V(x+Math.cos(q)*1.1,z+Math.sin(q)*1.1,2.6,.35,5.4-Math.abs(Math.sin(q))*.2,5,0x4a6a2a,'b')}V(x,z,.7,.7,5.5,4.9,0x3a5a22,'s')};
  palm(36,28);palm(38,31);palm(-30,38);palm(33,-36);for(let i=0;i<8;i++){const q=rnd()*6.283;V(Math.cos(q)*60,Math.sin(q)*60,1.2,1.2,1.4,0,0x6a6a3a,'s')}
  /* fence posts and sagging mesh outside the play wall for atmosphere, warning signs and a gate */
  for(let i=-12;i<=12;i++){V(i*2.1,-30.3,.12,.12,2.6,0,0x6a6a6e,'b');V(i*2.1,30.3,.12,.12,2.6,0,0x6a6a6e,'b')}for(let i=-14;i<=14;i++){V(-26.3,i*2.1,.12,.12,2.6,0,0x6a6a6e,'b');V(26.3,i*2.1,.12,.12,2.6,0,0x6a6a6e,'b')}
  V(0,-30.4,5,.08,2.5,.2,0xc8362a,'b');V(-8,30.4,2.4,.08,1.6,.8,0xe8d040,'b');V(26.4,10,.08,2.4,1.6,.8,0xe8d040,'b');
  /* wrecked vehicle and drums west of the fence, a burnt-out bus on the north side */
  V(-30,-12,4.6,2.2,1.5,0,0x4a3f35,'b','rust');V(-30,-12,2.6,2,2.2,1.2,0x2a2a2e,'b');V(-4,-36,10,2.7,3,.3,0x6a5a3a,'b','rust');V(-4,-36,9.2,2.6,3.4,3,0x4a4a46,'b','metal');
  for(let i=0;i<5;i++)V(-29+i*.8,6+(i%2)*.7,.7,.7,1.05,0,i%2?0x8a2a1a:RUST,'c','rust');
  return o}};
;
/* ######## decay.js ######## */
/* ===================== decay.js ===================== */
/* ---------- Decay: an abandoned downtown, years after everyone left. Completely new layout.
   Boulevard east to west with a dry plaza at the crossing, an avenue north and south. Enterable buildings: Saint Aldric church with a ruined tower, Harlow Court apartments,
   a row of shops with a bank vault, the Meridian Hotel with a collapsed east wing and a rubble ramp to its second floor, a half built office skeleton, a parking deck with ramps,
   a market hall full of stalls, a metro entrance, a gas station with a canopy, a warehouse with a mezzanine and a derailed train on the boulevard.
   The play area is fenced (barrierLine: fence plus an invisible wall) and a whole ruined city continues beyond it. ---------- */
MAPS.Decay={d:'Abandoned downtown: ruined hotel, church, market hall, parking deck and a derailed train',H:52,open:1,sky:0x9aa5a3,gr:0x6a6a62,gt:'concrete',bc:0x9a968a,hemi:.8,hemiC:0xdfe6e4,hemiG:0x4a4a42,sunI:.5,sunC:0xf0ece0,fogF:125,
 fb:[[-38,1],[42,-2]],zn:[[-24,1],[-1,9],[24,-9]],tb:[-46,-46,46,46],
 inside:(x,z)=>Math.abs(x)<44&&Math.abs(z)<44,
 lights:[[18,5,-27,0xff3a2a,1.3,22],[-34,6,-30,0xa0c0ff,.9,22],[38,5,-10,0xffd080,1.0,24],[38,6,26,0xffe0b0,1.1,28],[-31,5,18,0xffd8a0,1.0,26],[-12,2.5,1,0xff7a3a,1.0,16],[16,4,-8,0xffb060,.7,16]],
 b(){const a=[],v=MAPS.Decay._v,B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>v.push([x,z,w,d,h,y0||0,c,s||'b',t]),rnd=MK.rnd(5),CONC=0xa8a498,DCON=0x7d7a70,BRK=0x8a5a48,PLS=0xb9b09a,GRN=0x4a6a3a,DG=0x35502e,WOOD=0x6a5a44,BLK=0x1f2022,GLS=0x2a3a42;
  const pick=a_=>a_[rnd()*a_.length|0];
  /* ---------- props ---------- */
  const car=(x,z,hz,c,burnt)=>{const L=4.4,Wd=1.9,l=hz?L:Wd,d=hz?Wd:L;B(x,z,l,d,.95,0,burnt?0x2a2420:c,'concrete');B(x,z,hz?2.4:Wd-.1,hz?Wd-.1:2.4,1.5,.9,burnt?0x1b1816:c,'concrete');V(x,z,hz?2.2:Wd,hz?Wd:2.2,1.46,1.0,GLS,'g');for(const sx of[-1,1])for(const sz of[-1,1])V(x+(hz?sx*1.4:sz*.9),z+(hz?sz*.9:sx*1.4),.7,.7,.7,0,BLK,'c');if(burnt)V(x,z,l*.9,d*.9,1.0,.9,0x3a1a0c,'b','rust')},
   rub=(x,z,r,n,mx)=>{for(let i=0;i<n;i++){const q=rnd()*6.28,dd=rnd()*r,w=.7+rnd()*1.9,h=.3+rnd()*(mx||1.1);B(x+Math.cos(q)*dd,z+Math.sin(q)*dd,w,.7+rnd()*1.6,h,0,pick([CONC,DCON,BRK,PLS]),'concrete')}for(let i=0;i<n*2;i++){const q=rnd()*6.28,dd=rnd()*r*1.1;V(x+Math.cos(q)*dd,z+Math.sin(q)*dd,.3+rnd()*.9,.3+rnd()*.8,.25+rnd()*.4,0,pick([CONC,DCON,0x5a5448]),'s')}},
   tree=(x,z)=>{B(x,z,.5,.5,3.4,0,0x4a3f35,'plank');V(x,z,.7,.7,3.4,0,0x3a3028,'c');for(let i=0;i<6;i++){const q=i*1.05+rnd();V(x+Math.cos(q)*.9,z+Math.sin(q)*.9,1.8,.12,3.2+rnd()*1.4,3+rnd(),0x3a3028,'b')}},
   lamp=(x,z,bent)=>{V(x,z,.16,.16,5.4,0,0x3a3d40,'c');V(x+(bent?-.9:.7),z,1.6,.2,5.5,5.3,0x3a3d40,'b');if(!bent)V(x+1.4,z,.4,.25,5.3,5.15,0xd8d0a8,'e')},
   bench=(x,z,hz)=>{B(x,z,hz?1.8:.5,hz?.5:1.8,.5,0,WOOD,'plank');V(x+(hz?0:-.25),z+(hz?-.25:0),hz?1.8:.1,hz?.1:1.8,.95,.5,WOOD,'b','plank')},
   dump=(x,z,hz,c)=>{B(x,z,hz?2.2:1.2,hz?1.2:2.2,1.3,0,c||0x3a5a3a,'metal');V(x,z,hz?2.3:1.3,hz?1.3:2.3,1.38,1.3,0x2a2a2a,'b')},
   sand=(x,z,hz,L)=>{B(x,z,hz?L:1,hz?1:L,1.0,0,0xa8946a);V(x,z,hz?L+.1:1.1,hz?1.1:L+.1,1.1,.6,0x9a8660,'s')},
   jers=(x,z,hz,n)=>{for(let i=0;i<n;i++){const p=(i-(n-1)/2)*3.1,bx=hz?x+p:x,bz=hz?z:z+p;B(bx,bz,hz?3:.7,hz?.7:3,1.05,0,0xb5b0a2,'concrete')}},
   vine=(x,z,hz,L,h)=>{for(let i=0;i<Math.max(2,L/1.3|0);i++){const o=-L/2+rnd()*L,hh=1+rnd()*(h||5);V(hz?x+o:x,hz?z:z+o,hz?.5+rnd()*.7:.12,hz?.12:.5+rnd()*.7,hh,0,pick([GRN,DG,0x5a7a3a]),'b','grass')}},
   graf=(x,z,hz,L)=>{for(let i=0;i<3;i++){const o=(rnd()-.5)*L*.7;V(hz?x+o:x,hz?z:z+o,hz?.5+rnd()*1.5:.06,hz?.06:.5+rnd()*1.5,1.2+rnd()*1.2,.8,pick([0xc8362a,0x2a7ac8,0xe8c020,0x40c060,0xe8e8e8]),'b')}};
  const ops=(L,skip,lo,hi,step)=>{const r=[];for(let o=-L/2+2;o<L/2-1.3;o+=step||3.4){if(skip.some(([s,w])=>Math.abs(o-s)<Math.max(2.4,w)/2+1.1))continue;if(rnd()<.14)continue;r.push([o,1.3,lo,hi])}return r};
  /* generic building: walls per floor with windows, doors on the ground floor, floor slabs with stairwell holes, stairs, flat roof. o.col collapses the east end */
  const bld=o=>{const{x,z,w,d,fl=2,fh=3.6,t=.4,c=CONC,k='stucco',dr={},wlo=.9,whi=2.4,roof=1,rc=DCON,col=null,nowin=0,gl=0}=o,S=['n','s','w','e'],pos=s=>s=='n'?[x,z-d/2+t/2,1]:s=='s'?[x,z+d/2-t/2,1]:s=='w'?[x-w/2+t/2,z,0]:[x+w/2-t/2,z,0];
   for(let f=0;f<fl;f++){const y0=f*fh;for(const s of S){if(col&&col.side==s&&f>=col.wall)continue;const[px,pz,hz]=pos(s),len=hz?w:d-2*t,dd=(dr[s]||[]).filter(()=>f==0).map(([o,wd,ht])=>[o,Math.max(2.4,wd||2.4),0,ht||2.5]);
      const wn=nowin?[]:ops(len,(dr[s]||[]).map(([o,wd])=>[o,wd||1.8]),wlo,whi,3.4);MK.wall(B,hz,px,pz,len,t,y0,y0+fh,[...dd,...wn],c,k)}}
   /* floors */
   const stw=1.7,run=Math.ceil(fh/.3)*.55;
   for(let f=1;f<=fl;f++){const y=f*fh,last=f==fl;if(last&&!roof)continue;let sx=x,sw=w-2*t,sz=z,sd=d-2*t;if(col&&f>=col.slab){const dp=col.depth;sw-=dp;sx-=dp/2}
          if(!last||roof){const fl_=f-1,flight=(fl_%2==0)?'n':'s',zz=flight=='n'?z-d/2+t+stw/2+.1:z+d/2-t-stw/2-.1,x0=x-w/2+t+.3;
      MK.slab(B,sx,sz,sw,sd,y,y-.35,rc,'concrete',f-1>=0&&f<=fl&&!last?[x0+run/2,zz,run+.4,stw+.3]:null);if(f==fl)B(x,z,w+.3,d+.3,y+.3,y,rc,'concrete')}}
   /* stair flights: floor 0->1 along the north wall rising east, 1->2 along the south wall, ... (the hole above each flight is cut in the slab) */
   for(let f=0;f<fl-1;f++){const flight=(f%2==0)?'n':'s',zz=flight=='n'?z-d/2+t+stw/2+.1:z+d/2-t-stw/2-.1,x0=x-w/2+t+.3;MK.stairs(B,x0,zz,stw,Math.ceil(fh/.3),'e',DCON,'concrete',fh/Math.ceil(fh/.3),.55,f*fh)}
   /* weathering */
   for(const s of S){const[,,hz]=pos(s),len=hz?w:d;if(rnd()<.8)vine(hz?x:x+(s=='e'?1:-1)*(w/2+.1),hz?z+(s=='s'?1:-1)*(d/2+.1):z,hz,len*.8,fl*fh-1);if(rnd()<.4)graf(hz?x:x+(s=='e'?1:-1)*(w/2+.06),hz?z+(s=='s'?1:-1)*(d/2+.06):z,hz,len)}
   V(x,z,w-1,d-1,fl*fh+.7,fl*fh+.3,0x4a4a44,'b','concrete');for(let i=0;i<4;i++)V(x+(rnd()-.5)*w*.7,z+(rnd()-.5)*d*.7,.9+rnd()*1.3,.9+rnd()*1.3,fl*fh+1.1+rnd()*.8,fl*fh+.3,pick([0x5a5448,0x6a665a]),'b','concrete');
   if(gl)for(const s of S){const[px,pz,hz]=pos(s);for(let i=0;i<6;i++){const o=(rnd()-.5)*(hz?w:d)*.8;V(hz?x+o:px,hz?pz:z+o,hz?.7:.05,hz?.05:.7,.5,.0,0x8aa0a8,'g')}}};
  /* ====================== STREETS, GROUND ====================== */
  V(0,1,100,10,.06,0,0x4a4b4a,'b','asphalt');V(-1,-25,10,42,.06,0,0x4a4b4a,'b','asphalt');V(-1,27,10,42,.06,0,0x4a4b4a,'b','asphalt');
  for(const s of[-1,1])for(const[xx,zz,w,d]of[[0,1+s*5.6,100,2.2],[-1+s*5.6,-25,2.2,42],[-1+s*5.6,27,2.2,42]])V(xx,zz,w,d,.14,0,0x8a8678,'b','concrete');
  for(let i=-46;i<46;i+=5){V(i,1,2.6,.18,.07,0,0xd8c030,'b');V(-1,i<-4?i:i+8,.18,2.6,.07,0,0xd8c030,'b')}
  for(let i=0;i<5;i++){V(-1.6+i*.8,-4.6,.45,1.4,.07,0,0xe0e0d8,'b');V(-1.6+i*.8,6.6,.45,1.4,.07,0,0xe0e0d8,'b')}
  for(let i=0;i<28;i++){const x=(rnd()-.5)*88,z=(rnd()-.5)*88;V(x,z,2+rnd()*5,1+rnd()*4,.09,0,pick([GRN,DG,0x5a6a3a]),'b','grass')}
  for(let i=0;i<40;i++)V((rnd()-.5)*90,(rnd()-.5)*90,.14,2+rnd()*6,.075,0,0x2a2a2a,'b');
  for(let i=0;i<10;i++){const x=(rnd()-.5)*80,z=(rnd()-.5)*80;V(x,z,.8,.8,.08,0,0x1b1b1b,'c')}
  /* ====================== PLAZA ====================== */
  const fx=-1,fz=1;for(const s of[-1,1]){B(fx,fz+s*2.6,5.4,.5,.9,0,0x9a9688,'concrete');B(fx+s*2.6,fz,.5,5.4,.9,0,0x9a9688,'concrete')}B(fx,fz,1.2,1.2,2.6,0,0x8a8678,'concrete');V(fx,fz,1.6,1.6,.5,0,0x7a7a70,'c');V(fx,fz,4.4,4.4,.08,.1,0x3a4a38,'b','grass');V(fx,fz+1.6,.3,.3,3,2.6,0x6a6a60,'b');
  for(const[x,z,h]of[[3.5,-3,1],[-5.5,5.2,1],[3.8,5.3,1]])bench(x,z,h);tree(-4.4,-1.8);tree(2.6,4);rub(-6.6,3.8,2,4,.9);
  /* overturned bus */
  MK.room(B,{x:-15,z:1.2,w:10.6,d:2.8,h:2.7,c:0xb8a030,k:'rust',rc:0x8a7a24,rk:'rust',t:.2,dr:{n:[[-1.2,1.3,2.3]],s:[[2.4,1.3,2.3]]},wn:{n:[[-3.6,1.2],[1,1.2],[3.6,1.2]],s:[[-4.2,1.2],[-1.2,1.2],[4.2,1.2]]}});for(let i=0;i<4;i++)B(-18+i*2,1.2,.4,2,.7,0,0x4a3f35,'plank');
  /* news kiosk, bus shelter, phone booth, hydrants */
  B(-8,-3,2.4,1.6,2.4,0,0x6a2a2a,'rust');V(-8,-3,2.6,1.8,2.9,2.4,0x4a4a44,'b','metal');V(-8,-2.1,2,.06,2.1,1.2,GLS,'g');B(7,-3.5,3.6,.4,2.5,0,0x4a5a6a,'metal');B(8.7,-2.7,.2,1.4,2.5,0,0x4a5a6a,'metal');V(7,-2.5,3.8,1.8,2.7,2.5,0x3a4a5a,'b','metal');
  for(const[x,z]of[[-9,6.8],[9,6.8],[4.6,-4.8],[-6.4,-4.8]])V(x,z,.4,.4,.8,0,0xb03030,'c');
  /* ====================== CHURCH ====================== */
  const chx=-36,chz=-33;
  bld({x:chx,z:chz,w:16,d:20,fl:1,fh:9,t:.55,c:0x9a968a,k:'concrete',dr:{s:[[3,2.8,4.2]],e:[[-5,2.4,3.4]],w:[[2,2.2,3]]},wlo:2.2,whi:7,roof:0,nowin:0,gl:1});
  B(chx+4,chz-1,8.5,.2,.1,0,0x000000,'n');B(chx,chz-22.5+12.5+0,1,1,.1,0,0,'n');
  for(const z of[-6,-2.5,1,4.5])for(const s of[-1,1])B(chx+s*3.4,chz+z,2.6,.7,.95,0,WOOD,'plank');
  B(chx,chz-8.4,4.4,1.4,1.2,0,0x8a8678,'concrete');B(chx,chz-9.4,1,1,2.2,0,0x8a8678,'concrete');V(chx,chz-9.6,3.2,.2,6.8,3,0x4a2a24,'b');rub(chx-1,chz+3,3,7,1.2);
  /* roof: two broken slabs and trusses */
  B(chx-5,chz,6,20.4,9.4,9,0x5a5448,'concrete');B(chx+6,chz-6,4,8,9.4,9,0x5a5448,'concrete');for(let i=0;i<8;i++){V(chx,chz-9+i*2.6,16,.3,10.4,9.2,0x3a2f26,'b','plank')}
  /* bell tower, ruined */
  B(chx-6,chz-9,4.8,4.8,20,0,0x8a867a,'concrete');V(chx-6,chz-9,3.4,3.4,24,20,0x7a766a,'b','concrete');V(chx-6,chz-9,.9,.9,29,24,0x5a5448,'k');V(chx-6,chz-6.5,2.4,.1,17,12,0x1b1b1b,'b');V(chx-6,chz-6.5,1.6,.1,17,12.8,0x050505,'b');
  V(chx+8.1,chz,.2,5,7.5,4,0xc89a30,'g');V(chx+8.1,chz,.15,3.5,9.2,7.7,0x2a7ac8,'g');for(let i=0;i<5;i++)V(chx+8.15,chz-6+i*3,.2,1.2,7.4,2.6,0x1a1a1c,'g');
  /* ====================== HARLOW COURT (apartments) ====================== */
  bld({x:-17,z:-33,w:16,d:18,fl:3,fh:3.4,dr:{s:[[0,2.4,2.6]],w:[[4,1.8,2.5]],n:[[-4,1.8,2.5]]},c:BRK,k:'brick',rc:0x6a5a4a,col:{side:'e',wall:2,slab:2,depth:5}});
  rub(-8,-30,4,10,1.4);rub(-9.5,-37,2.5,5,.9);V(-17,-24.1,2.4,.2,3.6,3.4,0xc89a30,'g');
  /* ====================== SHOP ROW NORTH (z -20 .. -6) ====================== */
  for(const[,sx,wd,cl]of[[0,-39.5,9,0xa89a7a],[1,-29.5,9,0x9a8a8a],[2,-19.5,9,0x8a96a0],[3,-10.5,8,0xb0a088]])
   bld({x:sx,z:-13,w:wd,d:14,fl:2,fh:3.6,c:cl,k:'stucco',dr:{s:[[0,3.4,2.8]],n:[[-1.5,1.8,2.4]]},wlo:1.1,whi:2.5,rc:0x5a5448,gl:1});
  /* bank vault in the third shop */
  MK.room(B,{x:-19.5,z:-17.8,w:4,d:3.6,h:3,t:.6,c:0x6a6a70,k:'metal',roof:0,dr:{s:[[1.2,1.4,2.4]]}});V(-19.5,-15.9,1.5,.1,2.4,.2,0x8a8a92,'c','metal');B(-24,-8,.1,.1,.1,0,0,'n');
  /* ====================== HOTEL ====================== */
  bld({x:18,z:-30,w:20,d:24,fl:4,fh:3.6,c:0xb0a894,k:'stucco',dr:{s:[[-3,4.4,3.2],[5,1.8,2.5]],n:[[0,1.8,2.5]],w:[[-4,1.8,2.5]]},wlo:1,whi:2.6,rc:0x5a564c,col:{side:'e',wall:2,slab:2,depth:7},gl:1});
  /* rubble ramp up the east face to the first floor (12 steps of .3) */
  MK.stairs(B,29.2,-18.2,3.4,12,'n',DCON,'concrete',.3,.5,0);rub(31,-21,3,6,1.2);rub(25,-26,3,5,.9);
  /* lobby: desk, pillars, a fallen chandelier, lounge furniture; second floor rooms */
  B(14,-23,6,.9,1.15,0,0x4a3a2e,'plank');for(const px of[11,17,24])B(px,-26,.8,.8,3.6,0,0x9a968a,'concrete');V(20,-27,1.6,1.6,.6,.0,0xc8a040,'s');B(14,-34,4.2,.7,.5,0,0x6a2a2a,'plank');B(22,-33,3.6,1.1,.5,0,0x4a3a5a,'plank');
  for(let i=0;i<4;i++){B(12+i*2.8,-38.5,2.2,.12,3.4,0,0x6a5a46,'plank')}B(16.5,-32,1.7,1.7,3.6,0,0x5a5a62,'metal');B(16.5,-32,1.7,1.7,7.2,3.6,0x5a5a62,'metal');
  V(18,-18.1,6,.12,4,3.3,0xc8362a,'e');V(18,-18.1,5.6,.1,3.8,3.4,0x1b1b1c,'b');
  /* ====================== OFFICE SKELETON ====================== */
  const ox=38.5,oz=-35;for(let f=0;f<3;f++){const y=f*3.8;if(f>0){MK.slab(B,ox,oz,11,14,y,y-.4,0x8a867a,'concrete',f==1?[ox+3,oz-4.5,4.4,4.2]:[ox-3,oz+3,4,4])}}
  for(const px of[-4.6,0,4.6])for(const pz of[-6,-1.6,2.8,6.4])B(ox+px,oz+pz,.8,.8,11.4,0,0x8a867a,'concrete');B(ox+3.8,oz-5,3,3,11.4,0,0x7a766a,'concrete');MK.stairs(B,ox-5.2,oz-5.4,1.7,13,'e',DCON,'concrete',3.8/13,.55,0);MK.stairs(B,ox-5.2,oz+5.4,1.7,13,'e',DCON,'concrete',3.8/13,.55,3.8);
  MK.wall(B,1,ox,oz+6.9,11,.3,0,3.8,[[-3,3.2,0,2.6]],0x9a968a,'concrete');MK.wall(B,0,ox-5.6,oz,10,.3,3.8,7.6,[[0,4,.9,2.4]],0x9a968a,'concrete');
  for(let i=0;i<8;i++)V(ox-5+i*1.4,oz-6.8,.05,.05,12.5,11.4,0x5a3a2a,'b');V(ox,oz,12,15,11.5,11.4,0x2a2a2a,'b');rub(ox,oz+8.5,3,6,1.1);V(ox+1,oz+3,2.4,2.4,12.6,11.4,0xd7a82a,'b');
  /* ====================== PARKING DECK ====================== */
  const px0=38,pz0=-13;for(let f=1;f<3;f++)MK.slab(B,px0,pz0,14,20,f*3.2,f*3.2-.35,0x8a867a,'concrete',[px0-4.5,pz0+7.8,5.5,3.8]);
  for(const cx of[-5.5,0,5.5])for(const cz of[-8,-2.6,2.8,8])B(px0+cx,pz0+cz,.7,.7,6.4,0,0x8a867a,'concrete');
  for(let f=0;f<3;f++){const y=f*3.2;for(const s of[-1,1]){B(px0,pz0+s*9.8,14,.3,y+1.1,y,0x9a968a,'concrete');B(px0+s*6.8,pz0,.3,20,y+1.1,y,0x9a968a,'concrete')}}
  MK.stairs(B,px0-4.5-3.2,pz0+7.8,3.4,11,'e',DCON,'concrete',3.2/11,.58,0);MK.stairs(B,px0+5,pz0+7.8,3.2,11,'w',DCON,'concrete',3.2/11,.58,3.2);
  car(px0-2,pz0-4,1,0x4a5a6a,0);car(px0+2.5,pz0-4,1,0x6a2a2a,1);car(px0-2,pz0+1,1,0x9a9a8a,0);car(px0+1,pz0-4,0,0x2a4a2a,1);
  for(let f=1;f<3;f++){car(px0-3.5,pz0-5,1,pick([0x6a2a2a,0x4a5a6a,0x9a9a8a]),f==2);car(px0+2,pz0+2,1,0x3a3a3a,1)}
  /* ====================== MARKET HALL ====================== */
  const mx=-31,mz=18;bld({x:mx,z:mz,w:26,d:16,fl:1,fh:6,t:.45,c:0x9a8a6a,k:'stucco',dr:{n:[[-9,3.2,4],[0,3.2,4],[9,3.2,4]],e:[[-3,2.2,3]],w:[[-4,2.2,3]]},wlo:2.4,whi:4.8,roof:1,rc:0x5a4a38});
  for(let r=0;r<4;r++)for(let c=0;c<5;c++){if((r+c)%7==3)continue;const x=mx-9+c*4.6,z=mz-4.6+r*3.1;B(x,z,2.4,1.1,1.05,0,WOOD,'plank');V(x,z,2.9,1.8,2.6,2.1,pick([0xb8402a,0x2a6a8a,0xc89a30,0x4a8a4a,0x8a4a8a]),'b');V(x-1,z,.08,.08,2.1,0,0x3a3a3a,'b');V(x+1,z,.08,.08,2.1,0,0x3a3a3a,'b')}
  rub(mx+4,mz+4,3,8,1.3);V(mx,mz,26,16,6.4,6,0x3a3a34,'b');
  /* metro entrance */
  MK.room(B,{x:-11,z:13,w:6,d:7,h:3.4,c:0x6a7078,k:'concrete',rc:0x4a4e54,dr:{n:[[0,2.6,2.8]]},wn:{}});B(-11,12.6,4.6,2,1.9,0,0x4a4a4a,'concrete');V(-11,9.4,5.6,.2,4.2,3.0,0xff4a30,'e');V(-11,9.3,5.2,.12,4,3.2,0x1b1b1c,'b');
  /* ====================== SHOPS SOUTH ====================== */
  for(const[sx,cl]of[[-38.5,0x9a8a7a],[-26.5,0x8a9a90],[-14.5,0xa89a8a]])bld({x:sx,z:37,w:11,d:12,fl:2,fh:3.6,c:cl,k:'stucco',dr:{n:[[0,3.4,2.8]],s:[[-3,1.8,2.4]]},rc:0x5a5448,gl:1});
  /* ====================== GAS STATION ====================== */
  MK.room(B,{x:12,z:24,w:8,d:6,h:3.2,c:0xb8b0a0,k:'stucco',rc:0x5a5448,dr:{e:[[-.8,1.8,2.5]],n:[[2,1.8,2.5]]},wn:{s:[[-2,1.2],[2,1.2]],n:[[-2,1.2]]}});B(12,22.8,5.6,.7,1.1,0,0x4a4a44,'metal');
  for(const sx of[0,1])for(const sz of[0,1])B(20.4+sx*7.2,13+sz*8,.7,.7,4.4,0,0x9a968a,'concrete');B(24,17,10,11.4,4.75,4.4,0xb03a2a,'metal');V(24,17,10.4,11.8,4.9,4.75,0xd8d0c0,'b','metal');
  for(const z of[14,20])for(const x of[21.2,26.8]){B(x,z,.6,1.2,1.3,0,0xb03a2a,'metal');V(x,z,.7,1.3,1.5,1.3,0x2a2a2a,'b')}car(24,16.5,0,0x3a5a7a,1);car(30,28,1,0x2a2a2a,1);V(31,10.5,.5,.5,10,0,0x3a3a3e,'c');V(31,10.5,3.2,.4,12.4,9,0xe8c020,'e');
  /* ====================== WAREHOUSE ====================== */
  const wx=38,wz=26;bld({x:wx,z:wz,w:14,d:30,fl:1,fh:8,t:.45,c:0x6a7078,k:'metal',dr:{w:[[-8,4,4.2],[6,4,4.2]],s:[[0,2.2,3]]},wlo:5.5,whi:7,roof:1,rc:0x4a4e54});
  for(let r=0;r<3;r++)for(let c=0;c<4;c++){if(c==1)continue;B(wx+1.5+r*2.6,wz-11+c*5.4,.9,4.6,3.6,0,0x8a5a2a,'metal');V(wx+1.5+r*2.6,wz-11+c*5.4,1,4.7,3.7,3.6,0x6a4a2a,'b')}
  B(wx+5.2,wz,2.6,24,4.3,4,0x5a5e64,'metal');MK.stairs(B,wx+3.8,wz+11.6,1.6,14,'n',DCON,'concrete',4/14,.58,0);B(wx-4,wz-8,2.4,6,2.6,0,0x9a3a2a,'rust');B(wx-4,wz+6,2.4,6,2.6,0,0x3a5a6a,'rust');B(wx-3,wz-12.5,1.3,2.4,1.7,0,0xc8a030,'metal');
  /* ====================== DERAILED TRAIN ====================== */
  const trainCar=(x0,len,c)=>{MK.room(B,{x:x0+len/2,z:1,w:len,d:3.2,h:3.6,c,k:'rust',rc:0x3a3a3e,rk:'metal',t:.25,dr:{n:[[-2.5,1.5,2.6],[2.5,1.5,2.6]],s:[[0,1.5,2.6]]},wn:{n:[[-5,1.2],[0,1.2],[5,1.2]],s:[[-5,1.2],[-2.5,1.2],[2.5,1.2],[5,1.2]]}});for(let i=0;i<5;i++)B(x0+1.6+i*2,.1,1.1,.5,.6,0,0x4a3a2e,'plank');V(x0+len/2,1,len,3.4,.7,.6,0x1b1b1b,'b')};
  trainCar(10,11.6,0x5a6a7a);trainCar(22.4,11.6,0x7a4a3a);MK.room(B,{x:37.2,z:1,w:6.4,d:3.4,h:3.8,c:0x2a3a4a,k:'metal',rc:0x2a2a2e,t:.3,dr:{w:[[0,1.5,2.6]]},wn:{n:[[1,1.4]],s:[[1,1.4]]}});V(37.2,1,6.4,3.5,4.5,3.8,0x1a1a1c,'b');
  /* ====================== STREET LIFE: cars, wrecks, barricades, trees, lamps, trash ====================== */
  car(-33,-2.2,1,0x6a2a2a,0);car(-28,3.8,1,0x2a4a6a,1);car(-22,-2,1,0x8a8a7a,0);car(-5,-1.8,1,0x3a3a3a,1);car(6,3.8,1,0x5a2a2a,0);car(40,3.8,1,0x4a4a3a,1);car(-1.6,-12,0,0x6a6a2a,0);car(.4,-22,0,0x2a2a2a,1);car(-2,-33,0,0x5a3a2a,0);car(-1.2,15,0,0x4a5a3a,1);car(-2,24,0,0x7a2a2a,0);car(.2,35,0,0x2a3a5a,1);
  car(-6.6,-30,0,0x8a8a6a,0);car(4.3,-38,0,0x3a3a3a,1);car(-8,28,1,0x3a5a3a,1);car(4,32,1,0x6a6a6a,0);car(-44,10,0,0x4a4a4a,1);
  jers(-9.5,-4.6,1,2);jers(7.5,6.6,1,2);jers(-4.4,-18.5,1,1);jers(2.6,-18.5,1,1);jers(-4.4,20.5,1,1);jers(2.6,20.5,1,1);sand(-4,-6,1,5);sand(6,8.4,1,6);sand(-6.2,12,0,5);sand(4.2,-14,0,5);
  for(const[x,z]of[[-42,-2],[-35,-5.6],[-24,-5.8],[-12,-5.8],[10,-5.5],[27,-5.7],[41,-5.6],[-42,8],[-26,8.2],[10,8.4],[34,8.4],[-8,22],[-8,-24],[7,-8],[7,28],[-8,36]])tree(x,z);
  for(const[x,z,b]of[[-42,-4.6,0],[-30,-4.6,1],[-18,-4.6,0],[-6.8,-4.6,0],[6.4,-4.6,1],[20,-4.6,0],[34,-4.6,0],[-42,7,0],[-30,7,1],[-12,7,0],[6.4,7,0],[20,7,1],[34,7,0],[-6.4,-18,0],[4.4,-26,1],[-6.4,26,0],[4.4,18,0]])lamp(x,z,b);
  for(const[x,z,h,c]of[[-6.9,-9,0,0x3a5a3a],[-6.9,-30,0,0x3a5a3a],[6,-19.6,1,0x2a4a6a],[4.6,29,0,0x3a5a3a],[-20,6.8,1,0x2a4a6a],[-44,-7,0,0x5a3a2a],[-9,24,1,0x3a5a3a],[30,7,1,0x5a3a2a]])dump(x,z,h,c);
  for(let i=0;i<10;i++){const x=(rnd()-.5)*84,z=(rnd()-.5)*84;if(!a.some(b=>b[4]>.4&&b[5]<1&&x>b[0]-b[2]/2-1.2&&x<b[0]+b[2]/2+1.2&&z>b[1]-b[3]/2-1.2&&z<b[1]+b[3]/2+1.2))rub(x,z,2,4+(i&3),.8)}
  for(const[x,z]of[[-1,-8],[-1,-27],[-1,12],[-1,30],[-20,1],[22,-1]])rub(x,z,2.4,5,.7);
  for(let i=0;i<8;i++){const x=-42+rnd()*84,z=-4+rnd()*10;V(x,z,.6,.5,.3,0,pick([0xc8c8c0,0x8a8a80,0x7a5a3a]),'b')}
  /* fence around the play area, then the city continues */
  const F=45.8;barrierLine(a,-F,-F,F,-F,0);barrierLine(a,-F,F,F,F,1);barrierLine(a,-F,-F,-F,F,2);barrierLine(a,F,-F,F,F,0);
  return a},
 /* ---------- the ruined city beyond the fence ---------- */
 deco(){const o=[],rnd=MK.rnd(41),V=(x,z,w,d,h,y0,c,s,t)=>o.push([x,z,w,d,h,y0||0,c,s||'b',t]),pick=a=>a[rnd()*a.length|0],GL=0x1c2a34,W=[0x8a867a,0x7a7a74,0x9a9488,0x6f7068,0x8c8274];
  /* ruined towers in rings: window grids with missing panes, ragged tops, rebar, balconies */
  const tower=(x,z,w,d,h,c)=>{V(x,z,w,d,h,0,c,'b','concrete');const rows=Math.floor(h/3.4),cols=Math.max(2,Math.floor(w/2.6)),cd=Math.max(2,Math.floor(d/2.6));
   for(let r=1;r<rows;r++){for(let i=0;i<cols;i++){if(rnd()<.18)continue;const px=x-w/2+(i+.5)*w/cols;V(px,z+d/2+.05,1.4,.1,r*3.4+2.3,r*3.4+.8,rnd()<.2?0x0a0a0c:GL,'g');if(rnd()<.45)V(px,z-d/2-.05,1.4,.1,r*3.4+2.3,r*3.4+.8,GL,'g')}
     for(let i=0;i<cd;i++){if(rnd()<.2)continue;const pz=z-d/2+(i+.5)*d/cd;V(x+w/2+.05,pz,.1,1.4,r*3.4+2.3,r*3.4+.8,GL,'g');if(rnd()<.4)V(x-w/2-.05,pz,.1,1.4,r*3.4+2.3,r*3.4+.8,GL,'g')}
     if(rnd()<.3)V(x,z+d/2+.5,w*.8,1,r*3.4+.2,r*3.4,0x6a665a,'b','concrete')}
   for(let i=0;i<4;i++)V(x+(rnd()-.5)*w*.8,z+(rnd()-.5)*d*.8,w*.3,d*.3,h+1+rnd()*3.5,h,c,'b','concrete');for(let i=0;i<5;i++)V(x+(rnd()-.5)*w,z+(rnd()-.5)*d,.08,.08,h+1.6+rnd()*2,h,0x6a3a24,'b');
   if(rnd()<.5){V(x+w/2,z,w*.15,d*.6,h*.6,h*.3,0x0a0a0c,'b')}for(let i=0;i<3;i++)V(x+(rnd()-.5)*w,z+d/2+.04,.5+rnd()*1.4,.05,h*.9,rnd()*h*.7,pick([GRN_,DG_]),'b','grass')};
  const GRN_=0x4a6a3a,DG_=0x35502e;
  for(let i=0;i<30;i++){const q=i/30*6.283+rnd()*.15,d=62+rnd()*45,x=Math.cos(q)*d,z=Math.sin(q)*d;if(Math.abs(x)<50&&Math.abs(z)<50)continue;tower(x,z,9+rnd()*10,9+rnd()*10,16+rnd()*48,pick(W))}
  for(let i=0;i<22;i++){const q=rnd()*6.283,d=52+rnd()*22,x=Math.cos(q)*d,z=Math.sin(q)*d;if(Math.abs(x)<49&&Math.abs(z)<49)continue;tower(x,z,7+rnd()*8,7+rnd()*8,6+rnd()*14,pick(W))}
  /* rubble fields between the towers and the fence, overgrown with grass and dead trees */
  for(let i=0;i<130;i++){const x=(rnd()-.5)*140,z=(rnd()-.5)*140;if(Math.abs(x)<48&&Math.abs(z)<48)continue;const r=1+rnd()*3.5;V(x,z,r*1.6,r*1.3,r*.5,0,pick([0x7a766a,0x6a665a,0x8a8478,0x5a5448]),'s')}
  for(let i=0;i<50;i++){const x=(rnd()-.5)*130,z=(rnd()-.5)*130;if(Math.abs(x)<48&&Math.abs(z)<48)continue;V(x,z,3+rnd()*7,2+rnd()*5,.12,0,pick([GRN_,DG_,0x5a6a3a]),'b','grass')}
  const dt=(x,z)=>{V(x,z,.6,.6,5,0,0x3a3028,'c');for(let i=0;i<5;i++){const q=i*1.3+rnd();V(x+Math.cos(q)*1.2,z+Math.sin(q)*1.2,2.2,.14,4.6+rnd()*2,4+rnd(),0x3a3028,'b')}};
  for(let i=0;i<40;i++){const x=(rnd()-.5)*130,z=(rnd()-.5)*130;if(Math.abs(x)<49&&Math.abs(z)<49)continue;dt(x,z)}
  /* elevated highway on pillars north of the city with a collapsed span */
  for(let i=-6;i<=6;i++){V(i*14,-62,2.2,2.2,9,0,0x7a766a,'b','concrete');if(i!=2&&i!=3)V(i*14+7,-62,12,9,10.4,9,0x6a665a,'b','concrete');V(i*14+7,-62,12.2,.5,11.4,10.4,0x8a867a,'b','concrete');V(i*14+7,-57.6,12.2,.4,11.2,10.4,0x6a665a,'b')}
  V(34,-62,7,8,5,0,0x5a5448,'s');V(37,-60,6,7,4,0,0x6a665a,'s');V(30.4,-62,5,7,10,9.2,0x6a665a,'b','concrete');
  /* train gantry crane and a water tower to the south, billboard to the west */
  V(-30,70,1.4,1.4,34,0,0x8a5a2a,'b','rust');V(-30,70,1.4,1.4,34,0,0x8a5a2a,'b','rust');V(-10,70,1.4,1.4,34,0,0x8a5a2a,'b','rust');V(-20,70,22,1.6,34,32.4,0x8a5a2a,'b','rust');V(-20,70,1,1,32,26,0x5a5a60,'b');V(-20,70,3,2.4,26,23,0x4a4a44,'b','metal');
  for(const sx of[-1,1])for(const sz of[-1,1])V(60+sx*3,-4+sz*3,.5,.5,16,0,0x5a4a3a,'b','rust');V(60,-4,9.4,9.4,22,16,0x6a5a4a,'c','rust');V(60,-4,9.6,9.6,.5,16,0x3a2a22,'c');V(60,-4,9.8,9.8,24.5,22,0x5a4a3a,'k');
  V(-58,-12,.6,.6,10,0,0x4a4a4a,'b');V(-58,12,.6,.6,10,0,0x4a4a4a,'b');V(-58,0,.5,26,16,9.6,0x2a3a4a,'b');V(-58.4,0,.1,22,15,10.4,0x4a6a8a,'b');V(-58.5,-6,.1,3,13,11,0xc8362a,'b');V(-58.5,5,.1,6,12.5,11.5,0xe8c020,'b');
  /* the continuation of the streets beyond the fence, wrecks in them, a bus, bridge pieces and smoke columns */
  V(0,-80,10,70,.06,0,0x4a4b4a,'b','asphalt');V(0,80,10,70,.06,0,0x4a4b4a,'b','asphalt');V(-80,1,70,10,.06,0,0x4a4b4a,'b','asphalt');V(80,1,70,10,.06,0,0x4a4b4a,'b','asphalt');
  for(let i=0;i<22;i++){const t=i%4,d=52+rnd()*30,s=(rnd()<.5?-1:1),x=t==0?(rnd()-.5)*5:t==1?(rnd()-.5)*5:s*d,z=t==0?s*d:t==1?-s*d:1+(rnd()-.5)*5;V(x,z,t<2?1.9:4.4,t<2?4.4:1.9,1.2,0,pick([0x3a3a3a,0x5a2a2a,0x3a4a5a,0x4a4a3a]),'b','rust');V(x,z,t<2?1.7:2.2,t<2?2.2:1.7,1.8,1.1,0x1f2a30,'b')}
  V(-70,40,14,3,3.4,0,0x9a8a30,'b','rust');V(-70,40,13,2.8,3.8,3.4,0x8a7a24,'b','rust');V(60,-30,3,13,3,0,0x2a4a6a,'b','rust');
  for(let i=0;i<4;i++){const x=(rnd()-.5)*140,z=(rnd()-.5)*140;if(Math.abs(x)<60&&Math.abs(z)<60)continue;for(let k=0;k<8;k++)V(x+Math.sin(k)*.5,z+Math.cos(k*2)*.5,2+k*.6,2+k*.6,10+k*8,6+k*8,0x555a58,'s')}
  /* a ring of the playable area's own streets: guard rail posts and warning tape outside the fence */
  for(let i=-22;i<=22;i++){V(i*2.1,-46.7,.12,.12,2.6,0,0x6a6a6e,'b');V(i*2.1,46.7,.12,.12,2.6,0,0x6a6a6e,'b');V(-46.7,i*2.1,.12,.12,2.6,0,0x6a6a6e,'b');V(46.7,i*2.1,.12,.12,2.6,0,0x6a6a6e,'b')}
  for(const[x,z,hz]of[[0,-46.9,1],[20,46.9,1],[-46.9,-12,0],[46.9,18,0]])V(x,z,hz?5:.08,hz?.08:5,2.5,.2,0xe8d040,'b');
  return o}};
;
/* ######## maps2.js ######## */
/* ===================== maps2.js ===================== */
/* ---------- Blockfort, Pillars and Canyon, rebuilt from scratch as detailed, lived-in places (they replace the old simple versions):
   Blockfort: a medieval castle with a keep, gatehouse, barracks, chapel, smithy, stables and market, with a countryside around it.
   Pillars:   a ruined Roman forum with colonnades, an amphitheatre, a temple, baths, a triumphal arch and cypress hills.
   Canyon:    a winding mining gorge with a trestle bridge, a mill, a mine tunnel, a water tower, rail carts, saloon and ledges you can climb. ---------- */
/* multi storey building: walls with windows per floor, door gaps on the ground floor, slabs with a stairwell hole, stairs between floors, roof slab */
function multi(B,o){const{x,z,w,d,fl=2,fh=3.6,t=.45,c,k='stucco',rc,rk,dr={},wn={},roof=1,wlo=1.1,whi=2.4,step=3.4}=o,S=['n','s','w','e'],
 pos=s=>s=='n'?[x,z-d/2+t/2,1,w]:s=='s'?[x,z+d/2-t/2,1,w]:s=='w'?[x-w/2+t/2,z,0,d-2*t]:[x+w/2-t/2,z,0,d-2*t];
 for(let f=0;f<fl;f++){const y0=f*fh;for(const s of S){const[px,pz,hz,len]=pos(s),dd=f==0?(dr[s]||[]).map(([q,wd,ht])=>[q,Math.max(2.4,wd||2.4),0,ht||2.5]):[],ww=[];if(wn[s]!==0){for(let q=-len/2+2;q<len/2-1.3;q+=step){if((dr[s]||[]).some(([a,b])=>f==0&&Math.abs(q-a)<Math.max(2.4,b||2.4)/2+1.1))continue;ww.push([q,1.2,wlo,whi])}}MK.wall(B,hz,px,pz,len,t,y0,y0+fh,[...dd,...ww],c,k)}}
 const stw=1.7,n=Math.ceil(fh/.3),run=n*.55;
 for(let f=1;f<=fl;f++){const y=f*fh,fl_=f-1,north=fl_%2==0,zz=north?z-d/2+t+stw/2+.1:z+d/2-t-stw/2-.1,x0=x-w/2+t+.3;if(f<fl)MK.slab(B,x,z,w-2*t,d-2*t,y,y-.35,rc||c,'concrete',[x0+run/2,zz,run+.4,stw+.3]);else if(roof)B(x,z,w+.3,d+.3,y+.3,y-.1,rc||c,rk||'concrete')}
 for(let f=0;f<fl-1;f++){const north=f%2==0,zz=north?z-d/2+t+stw/2+.1:z+d/2-t-stw/2-.1,x0=x-w/2+t+.3;MK.stairs(B,x0,zz,stw,n,'e',rc||c,'concrete',fh/n,.55,f*fh)}}
var EDGE=(a,x0,z0,x1,z1,h,c,k,t=1.2)=>{const hz=Math.abs(x1-x0)>=Math.abs(z1-z0),L=hz?Math.abs(x1-x0):Math.abs(z1-z0),cx=(x0+x1)/2,cz=(z0+z1)/2;a.push([cx,cz,hz?L:t,hz?t:L,h,0,c,k]);a.push([cx,cz,hz?L:t,hz?t:L,14,0,0,'n'])};

/* =============================== BLOCKFORT =============================== */
MAPS.Blockfort={d:'Medieval castle: keep, gatehouse, barracks, chapel, smithy, stables and a market court',H:40,open:1,sky:0x9ec9ea,gr:0x5f7f48,gt:'grass',bc:0x9a958a,hemi:.91,hemiC:0xc6deff,hemiG:0x61533b,sunI:.98,sunC:0xffe5b1,fogF:140,
 fb:[[-27,5],[26,0]],zn:[[-21,8],[0,-9],[21,9]],tb:[-35,-30,35,30],inside:(x,z)=>Math.abs(x)<32&&Math.abs(z)<27.5,
 lights:[[-24,2.6,17,0xff7a2a,1.5,16],[18,5,-6,0xffc070,.9,18],[-20,5,-12,0xffc070,.9,18],[0,3.6,26,0xffa040,1.0,14],[0,3.6,-26.5,0xffa040,.8,14],[26,4.5,12,0xffd9a0,.8,14]],
 b(){const a=[],v=MAPS.Blockfort._v,B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>v.push([x,z,w,d,h,y0||0,c,s||'b',t]),rnd=MK.rnd(3),pick=q=>q[rnd()*q.length|0],
  STN=0x9a958a,DST=0x7a766c,WD=0x6a4a30,RF=[0x8a3a2a,0x6a4a3a,0x5a5a60],COL=[0xb83a2a,0x2a5aa8,0xd8a020,0x3a8a4a,0x7a3a8a];
  const barrel=(x,z)=>{B(x,z,.8,.8,1.1,0,WD,'plank');V(x,z,.85,.85,1.1,0,WD,'c','plank');V(x,z,.9,.9,.1,.3,0x2a2a2a,'c');V(x,z,.9,.9,.1,.8,0x2a2a2a,'c')},
   crate=(x,z,s)=>{B(x,z,s,s,s*.9,0,0x8a6a3a,'plank')},hay=(x,z)=>{B(x,z,1.5,1,.9,0,0xc8a850,'plank');V(x,z,1.6,1.1,.95,0,0xd8b860,'b','plank')},
   torch=(x,z,h=2.4)=>{V(x,z,.12,.12,h,0,WD,'c');V(x,z,.3,.3,h+.5,h,0xff8a30,'e');V(x,z,.15,.15,h+.9,h+.4,0xffd060,'k')},
   banner=(x,z,hz,c,h=4.4)=>{V(x,z,.14,.14,h+.9,0,WD,'c');V(x+(hz?0:.34),z+(hz?.34:0),hz?.9:.06,hz?.06:.9,h,h-2,c,'b')},
   tree=(x,z,s=1)=>{B(x,z,.7,.7,2.4*s,0,0x5a4030,'plank');V(x,z,.8,.8,2.6*s,0,0x5a4030,'c');V(x,z,4*s,4*s,5.4*s,1.8*s,0x3f7a34,'s');V(x+.8,z+.6,3*s,3*s,6*s,3*s,0x4f8a3c,'s')},
   stall=(x,z,c)=>{B(x,z,2.6,1.1,1.0,0,WD,'plank');for(const s of[-1,1])V(x+s*1.2,z-.4,.1,.1,2.4,0,WD,'b');V(x,z-.1,2.9,1.8,2.7,2.35,c,'b');V(x,z,2.2,.9,1.18,1,pick(COL),'b'),V(x-.5,z,.4,.4,1.3,1,0xc83a2a,'s'),V(x+.5,z,.4,.4,1.3,1,0xe0c040,'s')},
   dummy=(x,z)=>{V(x,z,.14,.14,1.8,0,WD,'c');V(x,z,.8,.14,1.5,1.3,WD,'b');V(x,z,.4,.4,2.1,1.7,0xc8b080,'s');B(x,z,.4,.4,1.8,0,WD,'plank')},
   cart=(x,z,hz)=>{B(x,z,hz?2.6:1.6,hz?1.6:2.6,.9,.4,WD,'plank');for(const s of[-1,1])V(x+(hz?0:s*.9),z+(hz?s*.9:0),hz?1:.14,hz?.14:1,1,0,0x3a2a1a,'c');V(x,z,hz?2.4:1.4,hz?1.4:2.4,1.2,.9,0xc8a850,'b','plank')};
  /* ground: cobbled courts, dirt tracks, grass tufts, puddles */
  V(0,0,62,52,.07,0,0x8a8070,'b','cobble');V(0,27.5,8,6,.08,0,0x6a5a46,'b','concrete');V(0,36,6,18,.06,0,0x7a6a50,'b','concrete');V(36,-3,16,6,.06,0,0x7a6a50,'b','concrete');
  for(let i=0;i<30;i++)V((rnd()-.5)*58,(rnd()-.5)*48,.8+rnd()*2,.8+rnd()*2,.08,0,pick([0x4a6a3a,0x5a7a40]),'b','grass');for(let i=0;i<8;i++)V((rnd()-.5)*50,(rnd()-.5)*40,1.5+rnd(),1+rnd(),.075,0,0x4a5a68,'s');
  /* curtain wall: stone, 4 m high, with four gates; crenellations, buttresses and a wall walk on the inside of the north and west walls */
  const wallLine=(x0,z0,x1,z1,gaps)=>{const hz=z0==z1,L=hz?x1-x0:z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2;MK.wall(B,hz,cx,cz,L,1.4,0,4.2,gaps.map(g=>[g[0],g[1],0,g[2]||4.2]),STN,'brick');
   B(cx,cz,hz?L:1.4,hz?1.4:L,14,0,0,'n');for(let q=-L/2+1;q<L/2;q+=2.2){if(gaps.some(g=>Math.abs(q-g[0])<g[1]/2+.6))continue;V(hz?cx+q:cx,hz?cz:cz+q,hz?1.1:1.5,hz?1.5:1.1,5.0,4.2,STN,'b','brick')}for(let q=-L/2+3;q<L/2;q+=7){if(gaps.some(g=>Math.abs(q-g[0])<g[1]/2+1.2))continue;V(hz?cx+q:cx,hz?cz:cz+q,hz?1.2:2.4,hz?2.4:1.2,3.6,0,DST,'b','brick')}};
  wallLine(-33,-28,33,-28,[[-13,2.6],[10,0.01]]);wallLine(-33,28,33,28,[[0,6]]);wallLine(-33,-28,-33,28,[[11.5,2.8]]);wallLine(33,-28,33,28,[[0,5.2]]);
  /* gate arches and gate towers */
  B(0,28,6.4,1.4,8.4,5.2,STN,'brick');for(const s of[-1,1]){multi(B,{x:s*6.6,z:25.8,w:5,d:5,fl:2,fh:4,c:STN,k:'brick',rc:DST,dr:{n:[[0,1.8,2.5]]},wn:{s:0,w:0,e:0}});V(s*3.2,28.9,.3,.3,4.4,1.1,0x3a3a3e,'b','metal')}for(let i=-3;i<=3;i++)V(i*.8,28.8,.1,.1,5,0,0x2a2a2e,'b');V(0,28.8,6,.1,5.2,5,0x2a2a2e,'b');
  B(33,0,1.4,5.4,7.6,4.6,STN,'brick');for(const s of[-1,1])multi(B,{x:30.6,z:s*5.8,w:5,d:5,fl:2,fh:4,c:STN,k:'brick',rc:DST,dr:{w:[[0,1.8,2.5]]},wn:{e:0,n:0,s:0}});
  /* corner towers (two floors, stair, walkable roof with crenels) */
  for(const sx of[-1,1])for(const sz of[-1,1]){const x=sx*31,z=sz*26;multi(B,{x,z,w:7,d:7,fl:2,fh:4.2,c:DST,k:'brick',rc:STN,dr:{[sz>0?'n':'s']:[[0,1.8,2.5]]},wn:{}});for(let i=0;i<8;i++)V(x+(i<4?-3.4+i*2.27:(i%2?3.4:-3.4)),z+(i<4?(i%2?3.4:-3.4):-3.4+(i-4)*2.27),1,1,9.4,8.7,DST,'b','brick');V(x,z,.4,.4,12,8.7,WD,'c');V(x+.8,z,1.5,.06,11.8,10.6,COL[(sx+sz+2)%5],'b')}
  /* wall walks: platform behind the north and west walls, reached by stairs at the corners */
  B(-4,-26,50,2.6,3.4,3.0,0x8a7a5a,'plank');MK.stairs(B,-29,-26,1.8,10,'e',STN,'concrete',.3,.6,0);B(-31.4,-8,2.6,36,3.4,3.0,0x8a7a5a,'plank');MK.stairs(B,-31.4,17,1.8,10,'n',STN,'concrete',.3,.6,0);
  /* keep: raised on a stepped plinth, three floors, battlements */
  const kx=20,kz=-14;for(let i=0;i<3;i++)B(kx,kz,22-i*1.4,18-i*1.4,.28*(i+1),0,STN,'concrete');multi(B,{x:kx,z:kz,w:15,d:12,fl:3,fh:4,c:STN,k:'brick',rc:DST,dr:{s:[[-2,2.8,3.4],[4,1.8,2.5]],w:[[0,1.8,2.5]]},wn:{},wlo:1.6,whi:3});
  for(let i=0;i<14;i++)V(kx-7.5+i*1.15,kz-6,.9,.5,13.8,13.1,DST,'b','brick');for(let i=0;i<14;i++)V(kx-7.5+i*1.15,kz+6,.9,.5,13.8,13.1,DST,'b','brick');V(kx,kz,3,.2,15,12,0xb83a2a,'b');banner(kx+8,kz+3,0,0xb83a2a,10);banner(kx-8,kz-3,0,0x2a5aa8,10);B(kx-2,kz,2,5,1.1,0,WD,'plank');B(kx+3,kz+1,1.4,1.4,1.0,0,WD,'plank');
  /* barracks (west), second barracks, great hall with a long table */
  multi(B,{x:-21,z:-17,w:14,d:8,fl:2,fh:3.6,c:0xa89a7a,k:'stucco',rc:RF[0],rk:'shingle',dr:{s:[[-3,1.8,2.5],[3,1.8,2.5]]}});multi(B,{x:-21,z:-6,w:14,d:7,fl:2,fh:3.6,c:0xa8987a,k:'stucco',rc:RF[1],rk:'shingle',dr:{n:[[-2,1.8,2.5]],s:[[3,1.8,2.5]]}});
  for(let i=0;i<4;i++){B(-25+i*3.3,-17,.9,2,.6,0,WD,'plank')}B(-21,-6,8,1.1,.95,0,WD,'plank');V(-21,-6,8.4,1.4,.1,.95,0x6a5a48,'b','plank');
  /* chapel with bell cote */
  multi(B,{x:22,z:14,w:9,d:13,fl:1,fh:6.4,c:0xb0a890,k:'stucco',rc:RF[2],rk:'shingle',dr:{n:[[0,2.4,3.6]]},wlo:2.2,whi:5});B(22,19.5,1.2,.7,1.0,0,STN,'concrete');for(let i=0;i<3;i++){B(19.4,15+i*1.6,1.6,.6,.8,0,WD,'plank');B(24.6,15+i*1.6,1.6,.6,.8,0,WD,'plank')}V(22,8,1,1,10,7.6,STN,'b','brick');V(22,8,.5,.5,9.6,8.4,0xc8a030,'s');V(22,7.4,.3,.3,12,10,0xc0c0c0,'b');
  /* smithy with a glowing forge, open front, anvil and weapon racks */
  B(-24,17,9,.4,3,0,WD,'plank');B(-28.3,19.5,.4,5.6,3,0,WD,'plank');B(-19.7,19.5,.4,5.6,3,0,WD,'plank');B(-24,19.5,9.4,6.4,3.4,3,RF[0],'shingle');B(-27,20.5,2.2,1.6,1.1,0,0x5a5650,'brick');V(-27,20.5,1.4,.8,1.1,1.0,0xff5a20,'e');B(-23,20,.9,.6,.9,0,0x2a2a2e,'metal');B(-21,21,.8,.8,.7,0,0x4a4a4a,'concrete');V(-24,17.3,.1,2,2.4,.8,0x6a6a70,'b','metal');
  /* stables: roof on posts, stall dividers and hay */
  B(-5,18.5,15,5.6,3.6,3.2,RF[1],'shingle');for(let i=0;i<6;i++){B(-11.5+i*2.5,16,.3,.3,3.2,0,WD,'plank');B(-11.5+i*2.5,21,.3,.3,3.2,0,WD,'plank')}for(let i=1;i<5;i++)B(-11.5+i*2.5,19.8,.12,3.2,1.2,0,WD,'plank');B(-5,22,15,.3,1.6,0,WD,'plank');hay(-9,20.6);hay(-4,20.8);hay(1,20.4);
  /* market court: stalls, a well, carts, barrels, hay, a fountain-plinth in the centre */
  const wx=0,wz=-4;for(const s of[-1,1]){B(wx+s*1.6,wz,.5,3.4,1.0,0,STN,'concrete');B(wx,wz+s*1.6,3.4,.5,1.0,0,STN,'concrete')}V(wx,wz,2.6,2.6,.1,.1,0x2a4a68,'b');V(wx-1.6,wz-1.6,.2,.2,3.4,0,WD,'b');V(wx+1.6,wz-1.6,.2,.2,3.4,0,WD,'b');V(wx,wz-1.6,3.6,.2,3.6,3.2,WD,'b');V(wx,wz,3.8,2.6,3.9,3.5,RF[0],'b','shingle');
  for(let i=0;i<4;i++)B(wx,wz,9-i*1.4,9-i*1.4,.2*(i+1),0,0x8a8576,'concrete');
  stall(-8,2,COL[0]);stall(-4,5,COL[1]);stall(4,5,COL[2]);stall(8,2,COL[3]);stall(-9,-8,COL[4]);stall(9,-8,COL[1]);cart(-12,3,1);cart(12,4,0);cart(-3,-12,1);
  for(const[x,z]of[[-12,-11],[12,-12],[-6,9],[6,9],[-2,-12.8],[3.4,-12],[26,6],[-26,10],[-14,12]])barrel(x,z);for(const[x,z,s]of[[-13,9,1.2],[13,9.6,1.3],[28,-12,1.4],[-28,-12,1.2],[3,13,1.4],[-8,-12,1.1]])crate(x,z,s);for(const[x,z]of[[-12,6.5],[-13.5,6],[10,-10],[11.5,-10.6],[27,3],[-4.5,22.5]])hay(x,z);
  dummy(-12,-22);dummy(-9,-22);dummy(-6,-22);for(const x of[-14,-10,-6]){B(x,-26,1.6,.5,1.8,0,0xc8a850,'plank');V(x,-25.7,1.4,.08,1.7,.4,0xc83a2a,'c')}
  for(const[x,z]of[[-8,9],[8,9],[-16,-1],[16,-1],[0,-17],[11,-3],[-11,-4],[-27,-24],[27,24],[5,22],[-5,14]])torch(x,z);banner(-6,-6,1,COL[0]);banner(6,-6,1,COL[1]);banner(-3,26.6,1,COL[0],5);banner(3,26.6,1,COL[1],5);banner(-27,0,0,COL[3]);banner(27,-12,0,COL[4]);
  for(const[x,z,s]of[[-27,12,1],[-30,-14,1.1],[27,22,1],[10,-24,.9],[-14,24,1],[28,-22,1]])tree(x,z,s);
  /* a moat-like ditch outside the wall is just visual (grass banks); a few cats on walls would be cute but cost polys */
  return a},
 deco(){const o=[],rnd=MK.rnd(61),V=(x,z,w,d,h,y0,c,s,t)=>o.push([x,z,w,d,h,y0||0,c,s||'b',t]),pick=q=>q[rnd()*q.length|0];
  /* countryside: rolling hills, a forest in rings, fields, a river with a bridge, a windmill, a camp with siege engines, distant mountains */
  for(let i=0;i<90;i++){const q=rnd()*6.283,d=40+rnd()*100,x=Math.cos(q)*d*1.15,z=Math.sin(q)*d;if(Math.abs(x)<36&&Math.abs(z)<32)continue;const w=14+rnd()*34,h=3+rnd()*9;V(x,z,w,w*(.6+rnd()*.6),h*.6,-h*.5,pick([0x5f8a48,0x6a9a50,0x557a40,0x7a9a58]),'s','grass')}
  for(let i=0;i<10;i++){const q=i/10*6.283+.3;V(Math.cos(q)*140,Math.sin(q)*130,110,70,42,-10,pick([0x6a7a8a,0x7a8a9a,0x5a6a7a]),'s')}
  for(let i=0;i<150;i++){const q=rnd()*6.283,d=40+rnd()*60,x=Math.cos(q)*d*1.1,z=Math.sin(q)*d;if(Math.abs(x)<35&&Math.abs(z)<31)continue;if(x>-6&&x<6&&z>30)continue;const s=.8+rnd()*1.2;V(x,z,.5*s,.5*s,2*s,0,0x5a4030,'c');V(x,z,3.4*s,3.4*s,6*s,1.4*s,pick([0x2f6a2c,0x3f7a34,0x2a5a2a]),'k')}
  for(let i=0;i<12;i++){const x=-70+i*14,z=-52+((i*7)%3)*3;V(x,z,12,16,.12,0,pick([0xc8b050,0x8aa04a,0x6a8a3a]),'b','grass');for(let k=0;k<6;k++)V(x-5+k*2,z,.15,15,.5,0,0xb89a3a,'b')}
  V(0,52,8,50,.1,0,0x7a6a50,'b','concrete');V(-60,12,10,150,.14,-.02,0x3a6a98,'b');V(-60,12,10.3,150,.1,0,0x6a8aa8,'g');for(let i=0;i<4;i++)V(-60,6+i*1.2,14,1.8,1.6+.4,1.2,0x7a7a72,'b','concrete');V(-60,2,14,.6,2.2,1.5,0x6a4a30,'b','plank');
  V(48,32,.9,.9,12,0,0x8a7a60,'c');V(48,32,5,5,10,0,0xcaba98,'k');for(let k=0;k<4;k++){const q=k*1.5708;V(48+Math.cos(q)*4,32,.5,8,16,8,0xe8dcc0,'b');V(48,32+Math.sin(q)*4,8,.5,16,8.2,0xe8dcc0,'b')}
  for(let i=0;i<7;i++){const x=-58+i*3.4,z=-42+(i%2)*3;V(x,z,3.2,3.2,2.6,0,pick([0xd8d0b8,0xb8a888,0xc8483a]),'b');V(x,z,3.4,3.4,3.8,2.6,pick([0xb83a2a,0x2a5aa8]),'k')}V(-52,-48,6,3,3,.6,0x6a4a30,'b','plank');V(-52,-48,.4,.4,6,3,0x6a4a30,'c');V(-54,-48,7,.4,6.4,5.8,0x6a4a30,'b','plank');V(-48,-47,4,2,.6,.3,0x6a4a30,'b','plank');
  for(let i=0;i<14;i++){V(-38+i*5.6,-33,2.6,2,.5,0,0x6a6a62,'s');V(-38+i*5.6,33,2.4,2,.5,0,0x6a6a62,'s')}
  for(let i=-6;i<=6;i++){V(i*5.5,-34.6,3.2,1.3,4.2,0,0x6a655c,'b','brick');V(i*5.5,34.6,3.2,1.3,4.2,0,0x6a655c,'b','brick')}for(let i=-5;i<=5;i++){V(-37,i*5.5,1.3,3.2,4.2,0,0x6a655c,'b','brick');V(37,i*5.5,1.3,3.2,4.2,0,0x6a655c,'b','brick')}
  return o}};

/* =============================== PILLARS =============================== */
MAPS.Pillars={d:'Ruined Roman forum: colonnades, amphitheatre, temple, baths and a triumphal arch',H:44,open:1,sky:0xa8cdee,gr:0x93885e,gt:'cobble',bc:0xe0d9c6,hemi:1,hemiC:0xfff6e4,hemiG:0x8a7a52,sunI:1,sunC:0xfff0d0,fogF:150,
 fb:[[-31,0],[31,0]],zn:[[-24,-2],[0,12],[24,3]],tb:[-38,-34,38,34],inside:(x,z)=>Math.abs(x)<36&&Math.abs(z)<32,
 lights:[[0,6,-2,0xffe8c0,.5,40]],
 b(){const a=[],v=MAPS.Pillars._v,B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>v.push([x,z,w,d,h,y0||0,c,s||'b',t]),rnd=MK.rnd(9),pick=q=>q[rnd()*q.length|0],
  MAR=0xe4ddcb,DM=0xc9c0a8,OLD=0xb0a68c,BRK=0x9a5a40,GRS=0x5a7a3a,PINK=0xd8a89a;
  const col=(x,z,h,full=1,w=1.7)=>{B(x,z,w+.5,w+.5,.5,0,DM,'concrete');B(x,z,w,w,h,.5,MAR,'concrete');V(x,z,w+.2,w+.2,h,.5,MAR,'c','concrete');for(let i=0;i<3;i++)V(x,z,w+.14,w+.14,h*.2+i*h*.3,h*.1+i*h*.3,0xc8c0a8,'c');if(full){B(x,z,w+.7,w+.7,h+.7,h,DM,'concrete');V(x,z,w+1,w+1,h+.9,h+.4,MAR,'b','concrete')}else{V(x+.4,z+.2,w*.8,w*.7,.5+rnd()*.5,0,DM,'s')}},
   beam=(x,z,hz,L,y)=>{B(x,z,hz?L:1.5,hz?1.5:L,y+1,y,MAR,'concrete');V(x,z,hz?L:1.6,hz?1.6:L,y+1.25,y+.9,DM,'b','concrete')},
   fallen=(x,z,hz,L)=>{B(x,z,hz?L:1.6,hz?1.6:L,1.45,0,MAR,'concrete');V(x,z,hz?L:1.5,hz?1.5:L,1.5,.1,MAR,'c','concrete');V(x+(hz?L/2:0),z+(hz?0:L/2),1.8,1.8,.4,0,DM,'b')},
   plinth=(x,z,s,h,c)=>{B(x,z,s,s,h,0,DM,'concrete');V(x,z,s*.6,s*.6,h+2.4,h,c||MAR,'s','concrete');V(x,z,s*.3,s*.3,h+3.1,h+1.8,c||MAR,'s')},
   cypress=(x,z,s=1)=>{B(x,z,.8,.8,2*s,0,0x4a3a2a,'plank');V(x,z,2.2*s,2.2*s,8*s,.8,0x2a5a2e,'k')},olive=(x,z)=>{B(x,z,.7,.7,2.2,0,0x6a5a42,'plank');V(x,z,.8,.8,2.4,0,0x6a5a42,'c');V(x,z,4,4,4.4,2,0x6a8a5a,'s');V(x+.9,z-.5,3,3,4.8,2.6,0x7a9a68,'s')},
   steps=(x,z,w,d,n,dir,c)=>MK.stairs(B,x,z,dir=='e'||dir=='w'?d:w,n,dir,c||MAR,'concrete',.3,.7),
   ivy=(x,z,hz,L,h)=>{for(let i=0;i<Math.max(3,L/1.1|0);i++)V(hz?x-L/2+rnd()*L:x,hz?z:z-L/2+rnd()*L,hz?.6+rnd():.12,hz?.12:.6+rnd(),.6+rnd()*h,0,pick([GRS,0x3a5a2a,0x6a8a3a]),'b','grass')};
  /* ground: tile mosaics, grass in the cracks, fallen leaves, a dry river bed of pale sand to the south */
  V(0,0,76,64,.07,0,0xa89c80,'b','cobble');for(let i=0;i<34;i++)V((rnd()-.5)*72,(rnd()-.5)*60,2+rnd()*5,1.5+rnd()*4,.09,0,pick([GRS,0x6a8a3a,0x4a6a2e]),'b','grass');V(0,0,60,6.4,.1,0,0xc9bf9e,'b','concrete');V(0,0,8,60,.1,0,0xc9bf9e,'b','concrete');
  for(let i=0;i<20;i++)V((rnd()-.5)*60,(rnd()-.5)*50,2,2,.11,0,pick([0x8a4a3a,0x4a6a8a,0xc8b080]),'b','concrete');
  /* the avenue: two colonnades with a stone entablature on top (walk beneath), some columns broken */
  for(let i=-5;i<=5;i++)for(const s of[-1,1]){const x=i*5.8,br=(i*7+s*3)%11==0;col(x,s*9.5,br?2.4+rnd()*1.5:8,!br);if(!br&&i<5)beam(x+2.9,s*9.5,1,4.1,8.7)}
  /* amphitheatre in the middle: stepped rings around a raised stage, with four stair ramps and a ring of pillars */
  for(let i=0;i<5;i++){const r=20-i*2.6;MK.wall(B,1,0,-r*.72,r*2*.9,1.2,0,.35+i*.3,[[0,4,0,5]],OLD,'concrete');MK.wall(B,1,0,r*.72,r*2*.9,1.2,0,.35+i*.3,[[0,4,0,5]],OLD,'concrete')}
  for(let i=0;i<3;i++)B(0,-2,16-i*2.2,10-i*1.4,.28*(i+1),0,0xd0c6aa,'concrete');B(0,-2,10,5,1.3,.3,0xe0d6ba,'concrete');
  for(const[x,z]of[[-4.4,-4.2],[4.4,-4.2],[-4.4,.2],[4.4,.2]])col(x,z,4.6,1,1.2);V(0,-2,8,3.6,1.34,1.3,0xb0302a,'b');plinth(0,3.4,2.2,.8,0xc8b078);
  /* temple to the north: stylobate steps, six front columns, cella with a door, fallen roof, statue inside */
  const tx=-4,tz=-26;for(let i=0;i<3;i++)B(tx,tz,22-i*1.4,13-i*1.2,.3*(i+1),0,MAR,'concrete');MK.room(B,{x:tx,z:tz-1,w:11,d:9,h:7.4,t:.7,y0:.9,c:MAR,k:'concrete',roof:0,dr:{s:[[0,3,4.6]]},wn:{}});
  for(let i=0;i<6;i++)col(tx-8.8+i*3.52,tz+4.7,i==2?3.6:8,i!=2);for(const s of[-1,1])for(let i=0;i<2;i++)col(tx+s*9.8,tz-1+i*5,8,1);beam(tx,tz+4.7,1,19,9.7);B(tx,tz-1,5,3,8.9,8.3,DM,'concrete');plinth(tx,tz-3,2.6,.9+.4,0xe8e0cc);fallen(tx+6,tz+8.5,1,6);fallen(tx-9,tz+10.6,1,4);V(tx,tz+6,19,.5,11.8,9.7,DM,'b','concrete');
  /* baths in the south: sunken pool shown as a rim and water, arcaded hall on both sides */
  const bx=3,bz=24;B(bx,bz,15,.7,1,0,MAR,'concrete');B(bx,bz+6.4,15,.7,1,0,MAR,'concrete');B(bx-7.2,bz+3.2,.7,6.4,1,0,MAR,'concrete');B(bx+7.2,bz+3.2,.7,6.4,1,0,MAR,'concrete');V(bx,bz+3.2,14,5.8,.7,.1,0x4a9ab8,'g');
  for(const s of[-1,1]){MK.wall(B,0,bx+s*11,bz+3,16,.9,0,5.6,[[-4.6,2.8,0,3.6],[0,2.8,0,3.6],[4.6,2.8,0,3.6]],PINK,'stucco');B(bx+s*11,bz+3,1.2,16.4,6.1,5.6,DM,'concrete');for(let i=0;i<3;i++)V(bx+s*(11+.5),bz-2.3+i*4.6+3,.2,2.6,4.8,3.4,0x2a2a2a,'b')}
  B(bx,bz+9,28,.9,5.6,0,PINK,'stucco');for(let i=0;i<5;i++)V(bx-10+i*5,bz+8.4,2.4,.2,3.6,.1,0x2a2a2a,'b');
  /* stoas: long covered halls east and west with doorways */
  for(const s of[-1,1])MK.room(B,{x:s*28,z:-18,w:6,d:20,h:5.4,t:.6,c:OLD,k:'concrete',rc:BRK,rk:'shingle',dr:{w:[[-5,2.6,3.6],[5,2.6,3.6]],e:[[-5,2.6,3.6],[5,2.6,3.6]],n:[[0,2.4,3]]},wn:{[s>0?'e':'w']:[[-6,1.4],[0,1.4],[6,1.4]]}});
  /* triumphal arch at the east end of the avenue: two piers and a lintel high enough to walk under */
  for(const s of[-1,1]){B(33.5,s*3.6,5,3.2,10,0,MAR,'concrete');V(33.5,s*3.6,5.4,3.6,10.2,7,DM,'b','concrete')}B(33.5,0,5,10.4,11.4,7.4,MAR,'concrete');V(33.5,0,5.4,10.8,12,11.2,DM,'b','concrete');V(33.5,0,2,3,13.6,12,0xc8a24a,'b');for(const s of[-1,1])steps(30.4,s*3.6,1,3.2,3,'e');
  /* statues on plinths, fountains, fallen columns, broken walls, benches of stone, cypress and olive groves */
  for(const[x,z]of[[-14,-3],[14,-3],[-14,3],[14,3],[-26,16],[26,16],[-24,-30],[18,-30]])plinth(x,z,2.4,1.3);
  for(const[x,z]of[[-20,-1],[20,2]]){B(x,z,4.4,4.4,.9,0,MAR,'concrete');V(x,z,3.6,3.6,.3,.7,0x4a9ab8,'g');B(x,z,.8,.8,2.8,0,MAR,'concrete')}
  fallen(-14,13,1,6);fallen(-23,-12,0,6.5);fallen(12,-13,1,5.5);fallen(25,12,0,6);fallen(-30,9,1,5);fallen(8,12,0,5);fallen(19,23,1,6);
  for(const[x,z,w,d]of[[-12,17,5,.8],[-29,-6,.8,6],[28,9,.8,7],[15,-11,5,.8],[-20,13,.8,5],[-8,-12,.8,4.5],[22,-8,.8,4]]){B(x,z,w,d,1.2+rnd()*1.2,0,OLD,'concrete');ivy(x,z,w>d,Math.max(w,d),1.8)}
  for(const[x,z,h]of[[-16,10.5,1],[16,10.5,1],[-16,-10.5,1],[16,-10.5,1],[-8,16,0],[8,18,0]])B(x,z,h?2.2:.6,h?.6:2.2,.55,0,MAR,'concrete');
  for(const[x,z]of[[-32,-25],[-32,-12],[-32,24],[32,-26],[32,22],[10,-33],[-14,-33],[-34,6],[34,10],[-18,28],[24,28]])cypress(x,z,1+rnd()*.4);for(const[x,z]of[[-23,24],[-27,22],[-26,28],[24,-27],[28,-24],[22,-30],[-10,29],[14,30]])olive(x,z);
  /* the edge of the site: an old low wall covered in ivy with an invisible barrier above it */
  EDGE(a,-37,-33,37,-33,2.2,OLD,'concrete',1.1);EDGE(a,-37,33,37,33,2.2,OLD,'concrete',1.1);EDGE(a,-37,-33,-37,33,2.2,OLD,'concrete',1.1);EDGE(a,37,-33,37,33,2.2,OLD,'concrete',1.1);
  for(let i=-18;i<=18;i++){ivy(i*2,-33,1,2,2);ivy(i*2,33,1,2,2)}for(let i=-15;i<=15;i++){ivy(-37,i*2.1,0,2,2);ivy(37,i*2.1,0,2,2)}for(let i=-17;i<=17;i++){V(i*2.2,-33,1.3,1.4,2.7,2.2,OLD,'b','concrete');V(i*2.2,33,1.3,1.4,2.7,2.2,OLD,'b','concrete')}
  return a},
 deco(){const o=[],rnd=MK.rnd(77),V=(x,z,w,d,h,y0,c,s,t)=>o.push([x,z,w,d,h,y0||0,c,s||'b',t]),pick=q=>q[rnd()*q.length|0];
  /* hills with terraces and vineyards, an aqueduct, villas with red roofs, cypress rows, a coast line to the south and mountains */
  for(let i=0;i<100;i++){const q=rnd()*6.283,d=44+rnd()*90,x=Math.cos(q)*d*1.15,z=Math.sin(q)*d;if(Math.abs(x)<38&&Math.abs(z)<35)continue;const w=14+rnd()*34,h=3+rnd()*10;V(x,z,w,w*(.6+rnd()*.7),h*.6,-h*.5,pick([0x8a9a5a,0x7a8a50,0x9aa868,0x6a7a48]),'s','grass')}
  for(let i=0;i<10;i++){const q=i/10*6.283+.1;V(Math.cos(q)*150,Math.sin(q)*140,110,80,50,-12,pick([0x8a8a9a,0x9a9aaa,0x7a7a8a]),'s')}
  for(let i=-8;i<=8;i++){V(i*7,-62,2.6,2.6,14,0,0xcbbf9e,'b','concrete');if(i<8){V(i*7+3.5,-62,4.4,2.2,12,0,0x1a1a1a,'b');V(i*7+3.5,-62,7,2.8,15.6,12.2,0xcbbf9e,'b','concrete')}V(i*7,-62,2.8,3,15.8,14,0xdacdac,'b','concrete')}
  for(let i=0;i<16;i++){const x=-70+i*9.4,z=48+rnd()*10;V(x,z,6,6,4,0,pick([0xe8dcc0,0xd8c8a8]),'b','stucco');V(x,z,6.6,6.6,5.6,4,0xb8503a,'k');for(let k=0;k<3;k++)V(x-2+k*2,z+3.05,.9,.1,3,1.4,0x2a3a4a,'g')}
  for(let i=0;i<8;i++){const x=-80+i*21;for(let k=0;k<18;k++)V(x+k*1.1,-48,.8,.8,3.4,0,0x3a5a2e,'c');V(x+10,-42,22,4,.12,0,pick([0x8aa04a,0x6a8a3a]),'b','grass');for(let k=0;k<10;k++)V(x+k*2.2,-42,.15,4,.5,0,0x7a6a3a,'b')}
  V(0,100,300,50,.2,-.1,0x3a7aa8,'b');V(0,100,300,50,.1,0,0x6aa8d0,'g');for(let i=0;i<9;i++)V(-60+i*18,86+(i%2)*3,9,3,2,0,0x8a7a62,'s');
  for(let i=0;i<60;i++){const q=rnd()*6.283,d=40+rnd()*60,x=Math.cos(q)*d*1.15,z=Math.sin(q)*d;if(Math.abs(x)<38&&Math.abs(z)<35)continue;V(x,z,2.2,2.2,8,.8,0x2a5a2e,'k');V(x,z,.7,.7,1,0,0x4a3a2a,'c')}
  for(let i=0;i<12;i++){const x=(rnd()-.5)*120,z=(rnd()-.5)*110;if(Math.abs(x)<38&&Math.abs(z)<35)continue;V(x,z,1.7,1.7,7,.4,0xe4ddcb,'c','concrete');V(x,z,2.4,2.4,7.6,7,0xc9c0a8,'b','concrete')}
  return o}};

/* =============================== CANYON =============================== */
MAPS.Canyon={d:'Mining gorge: trestle bridge, mill, mine tunnel, water tower, rail carts and climbable ledges',H:44,open:1,sky:0xe0a070,gr:0xb4693e,gt:'sand',bc:0xb9774c,hemi:.85,hemiC:0xffc8a0,hemiG:0x8a4a3a,sunI:1.05,sunC:0xffb070,fogF:150,
 fb:[[-33,8],[33,-6]],zn:[[-26,6],[0,-2],[27,-4]],tb:[-44,-44,44,44],inside:(x,z)=>Math.abs(x)<40&&Math.abs(z)<40,
 lights:[[30,3.6,-18,0xffa040,1.2,16],[-6,3.2,-12,0xffd9a0,.9,16],[22,2.5,-30,0xffa040,1,14],[-20,3,16,0xffc070,.9,16]],
 b(){const a=[],v=MAPS.Canyon._v,B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>v.push([x,z,w,d,h,y0||0,c,s||'b',t]),rnd=MK.rnd(17),pick=q=>q[rnd()*q.length|0],RK=[0xb9774c,0xa8683e,0xc98858,0x9a5a38,0xd09868],WD=0x7a5a3a,WDL=0x9a7a52,RS=0x8a4a2a;
  const rock=(x,z,w,d,h,y0)=>{B(x,z,w,d,h,y0||0,pick(RK),'sand');const s=Math.min(w,d);for(let i=0;i<3;i++)V(x+(rnd()-.5)*w*.8,z+(rnd()-.5)*d*.8,s*.5,s*.4,h+.2+rnd()*.5,h-.4,pick(RK),'s','sand')},
   /* a terraced cliff: n ledges stepping away from the canyon floor, each one .3 up from the last for the first few so they can be climbed */
   cliff=(x0,z0,len,hz,dir,steps)=>{for(let i=0;i<steps.length;i++){const[off,wd,h]=steps[i],px=hz?x0+len/2:x0+dir*(off+wd/2),pz=hz?z0+dir*(off+wd/2):z0+len/2;rock(px,pz,hz?len:wd,hz?wd:len,h)}},
   cactus=(x,z)=>{B(x,z,.6,.6,2.4,0,0x4a7a3a,'plank');V(x,z,.7,.7,2.5,0,0x4a7a3a,'c');V(x-.6,z,.6,.3,1.9,1.5,0x4a7a3a,'c');V(x+.6,z,.6,.3,1.5,1.1,0x4a7a3a,'c')},
   boulder=(x,z,r)=>{B(x,z,r,r,r*.7,0,pick(RK),'sand');V(x,z,r*1.1,r*1.05,r*.8,0,pick(RK),'s','sand')},
   barrel=(x,z,c)=>{B(x,z,.8,.8,1.1,0,c||WD,'plank');V(x,z,.85,.85,1.1,0,c||WD,'c','plank');V(x,z,.9,.9,.1,.5,0x2a2a2a,'c')},crate=(x,z,s)=>B(x,z,s,s,s*.9,0,0x9a7a4a,'plank'),
   dead=(x,z)=>{B(x,z,.5,.5,2.6,0,0x5a4a3a,'plank');V(x,z,.5,.5,3,0,0x5a4a3a,'c');for(let i=0;i<4;i++){const q=i*1.6+rnd();V(x+Math.cos(q)*.8,z+Math.sin(q)*.8,1.8,.12,2.6+rnd()*1.2,2.2+rnd(),0x4a3a2a,'b')}},
   cart=(x,z,hz,full)=>{B(x,z,hz?2.6:1.5,hz?1.5:2.6,1.15,.3,0x5a5a60,'metal');V(x,z,hz?2.7:1.6,hz?1.6:2.7,1.2,1.0,0x3a3a3e,'b','metal');if(full)V(x,z,hz?2.3:1.2,hz?1.2:2.3,1.5,1.1,0x2a2a2e,'s');for(const s of[-1,1])V(x+(hz?s*.9:0),z+(hz?0:s*.9),.5,.5,.5,0,0x1b1b1c,'c')},
   shack=(x,z,w,d,fl,dr)=>multi(B,{x,z,w,d,fl,fh:3.4,c:WDL,k:'plank',rc:0x6a4a30,rk:'plank',dr,step:3,wlo:1.1,whi:2.2});
  /* ground: wheel ruts, railway, scrub, dry riverbed in pale sand */
  V(0,0,92,92,.06,0,0xb4693e,'b','sand');V(-2,2,80,10,.07,0,0xd0a870,'b','sand');V(14,-12,10,50,.07,0,0xd0a870,'b','sand');V(-22,18,30,8,.07,0,0xd0a870,'b','sand');
  for(let i=0;i<36;i++){const x=(rnd()-.5)*86,z=(rnd()-.5)*86;V(x,z,1+rnd()*3,.8+rnd()*2,.08,0,pick([0x8a9a4a,0x6a7a3a,0xa0a050]),'b','grass')}
  V(-1,-9,80,.2,.12,0,0x4a4a4e,'b');V(-1,-7.6,80,.2,.12,0,0x4a4a4e,'b');for(let i=-19;i<=19;i++)V(-1+i*2.1,-8.3,.5,2.2,.14,0,0x5a3a22,'b','plank');
  /* canyon walls: terraced on the north and south with climbable ledges and rock tops; east and west are wide cliff masses with gaps */
  const N=[[0,3,.3],[3,3,.6],[6,3,.9],[9,3,1.2],[12,4,3.4],[16,4,5.4],[20,5,8.6]],M=[[0,3,.3],[3,3,.6],[6,3,.9],[9,4,3],[13,4,5],[17,6,9]];
  cliff(-40,-40,28,1,1,N.map(([o,w,h])=>[o,w,h]));cliff(12,-40,28,1,1,N.map(([o,w,h])=>[o+(0),w,h*(1+(rnd()<.5?0:.2))]));cliff(-40,40,34,1,-1,M);cliff(-2,40,42,1,-1,M);
  rock(-40,-24,6,28,10);rock(-40,24,6,28,11);rock(40,-26,6,26,10);rock(40,18,6,34,10);rock(-37,0,4,10,4);rock(37,-4,4,8,3);rock(-34.5,-6,3,5,2);
  /* gaps in the south cliff form two side canyons; a pair of ledges lets you climb out of the north side onto a mesa shelf */
  B(-24,-31,12,4,4.6,0,pick(RK),'sand');B(-10,-33,10,5,6.2,0,pick(RK),'sand');MK.stairs(B,-20,-27,3,15,'n',pick(RK),'sand',.3,.6,0);rock(-4,-35,8,4,6.8);
  /* mine tunnel through the east cliff: timber frames and a roof high above the rails */
  const mx=34,mz=-18;B(mx,mz-4.5,14,4,3,0,pick(RK),'sand');B(mx,mz+4.5,14,4,3,0,pick(RK),'sand');B(mx,mz,14,5,14,3.6,pick(RK),'sand');B(mx+2,mz,10,5.2,14,3.6,pick(RK),'sand');for(let i=0;i<5;i++){V(mx-5.5+i*2.8,mz-2.4,.5,.5,3.4,0,WD,'b','plank');V(mx-5.5+i*2.8,mz+2.4,.5,.5,3.4,0,WD,'b','plank');V(mx-5.5+i*2.8,mz,.5,5.2,3.7,3.3,WD,'b','plank')}
  V(mx,mz,12,2,.14,0,0x4a4a4e,'b');for(let i=0;i<8;i++)V(mx-5+i*1.5,mz,.4,2.4,.15,0,0x5a3a22,'b','plank');V(mx,mz-1.6,8,.9,1.2,.1,0x2a2a2e,'s');B(mx-3,mz+1.6,1.4,1.2,1.0,0,0x5a5a60,'metal');V(mx-6.6,mz,.1,3,3,.2,0xffd9a0,'e');
  /* water tower on legs with a tank (walk under it); stairs up to a catwalk */
  const wt=[-14,-16];for(const sx of[-1,1])for(const sz of[-1,1]){B(wt[0]+sx*2.4,wt[1]+sz*2.4,.6,.6,8,0,WD,'plank')}B(wt[0],wt[1],6.2,6.2,8.4,8,WD,'plank');V(wt[0],wt[1],6,6,13,8.4,0x7a5a3a,'c','plank');V(wt[0],wt[1],6.3,6.3,14.4,13,0x5a3a22,'k');for(let i=0;i<4;i++)V(wt[0],wt[1],6.1,6.1,.25,9+i*1.2,0x3a3a3a,'c');MK.stairs(B,wt[0]-3.4,wt[1]+3.4,1.4,26,'n',WD,'plank',.31,.45,0);for(const[dx,dz]of[[-2.4,0],[2.4,0],[0,-2.4],[0,2.4]])V(wt[0]+dx,wt[1]+dz,dx?.1:4.8,dx?4.8:.1,6.5,.4,0x4a3a2a,'b');
  /* ore mill: three floors with a hopper, a chute and a big wheel */
  multi(B,{x:-4,z:-17,w:12,d:9,fl:3,fh:3.8,c:0x8a7a62,k:'plank',rc:0x5a4a38,rk:'plank',dr:{s:[[-2,2.6,3.2]],e:[[0,1.8,2.6]]},step:3.4});V(-4,-12.3,10,1,12,3,0x5a4a38,'b','plank');V(-10.4,-17,.5,5,5.4,.5,0x4a3a2a,'c','plank');V(-10.4,-17,.4,8,7,3,RS,'c','rust');B(-4,-23.6,3,3,7,0,WD,'plank');V(-4,-23.6,3.4,3.4,9,7,RS,'k','rust');V(1.2,-13.5,3,.6,2.4,.2,0x4a3a2a,'b','plank');
  /* saloon and boarding house with covered porch, hotel and bank facades along the main street */
  multi(B,{x:-22,z:-2,w:14,d:9,fl:2,fh:3.6,c:0xa86a46,k:'plank',rc:0x6a4a30,rk:'plank',dr:{s:[[-3,2.4,2.8],[3,1.8,2.5]],n:[[0,1.8,2.5]]},step:3.4});B(-22,3.5,14.6,2.6,3.2,3,0x6a4a30,'plank');for(let i=0;i<5;i++)B(-28+i*3,4.6,.3,.3,3,0,WD,'plank');V(-22,-6.6,10,.1,5.4,4.4,0xe8d4a0,'b','plank');B(-22,-5,5,.1,5.2,3.8,0,'n');
  multi(B,{x:-8,z:3,w:9,d:8,fl:2,fh:3.6,c:0x9a8a6a,k:'plank',rc:0x5a4a38,rk:'plank',dr:{n:[[-1,2.4,2.8]],e:[[0,1.8,2.5]]}});shack(10,-24,7,6,1,{s:[[0,1.8,2.5]]});shack(-30,24,8,6,1,{n:[[0,1.8,2.5]],e:[[0,1.8,2.5]]});shack(8,22,7,7,2,{w:[[0,1.8,2.5]],n:[[2,1.8,2.5]]});shack(24,12,6,5,1,{w:[[0,1.8,2.5]]});
  MK.room(B,{x:-34,z:-24,w:3.4,d:3.4,h:2.6,c:0x6a4a30,k:'plank',rc:0x4a3a28,dr:{e:[[0,1.2,2.2]]},wn:{}});V(-34,-24,3.8,3.8,3.5,2.6,0xc8362a,'b');
  /* trestle bridge across the gulch at height 5: timber legs, a deck with rails, stairs up at both ends */
  const bz=-30,b0=-32,b1=6;for(let x=b0;x<=b1;x+=4)for(const s of[-1,1]){B(x,bz+s*1.5,.7,.7,4.6,0,WD,'plank');V(x,bz+s*1.5,.9,.9,4.7,0,0x5a3a22,'b','plank')}for(let x=b0+2;x<b1;x+=4){V(x,bz,.3,3.4,3.8,.8,WDL,'b');V(x,bz,.2,4,3.2,2.6,0x5a3a22,'b')}B((b0+b1)/2,bz,b1-b0+2,3.6,5,4.6,WDL,'plank');for(const s of[-1,1])for(let x=b0;x<=b1;x+=2)V(x,bz+s*1.7,.12,.12,6.1,5,0x4a3a2a,'b');for(const s of[-1,1])V((b0+b1)/2,bz+s*1.7,b1-b0+2,.1,6,5.9,0x4a3a2a,'b');
  MK.stairs(B,b0-1.8,bz,3.2,16,'e',WDL,'plank',.2875,.62,0);MK.stairs(B,b1+1.8,bz,3.2,16,'w',WDL,'plank',.2875,.62,0);
  /* corral, cart track, cargo stacks, dynamite shed, windmill and plenty of scatter */
  for(let i=0;i<6;i++){B(18+i*2.2,28,.2,.2,1.5,0,WD,'plank');B(18+i*2.2,36,.2,.2,1.5,0,WD,'plank')}for(let i=0;i<4;i++){B(18+i*2.2+1.1,28,2.2,.1,1.2,.5,WD,'plank');B(18+i*2.2+1.1,36,2.2,.1,1.2,.5,WD,'plank')}
  for(const[x,z,h,f]of[[6,-8.3,1,1],[10,-8.3,1,0],[14,-8.3,1,1],[-12,-8.3,1,0],[24,-8.3,1,1]])cart(x,z,h,f);
  for(const[x,z]of[[-10,10],[-6,14],[10,12],[20,2],[26,-10],[2,18],[-18,24],[16,-30],[-26,12],[30,20],[22,-22],[0,-24]])boulder(x,z,1.6+rnd()*1.8);
  for(const[x,z]of[[-30,10],[-16,8],[6,6],[28,6],[32,-8],[-8,22],[14,30],[-34,18],[24,-34],[4,-14],[-20,-14]])cactus(x,z);for(const[x,z]of[[-27,-12],[12,-14],[26,24],[-14,30],[30,-26]])dead(x,z);
  for(const[x,z]of[[-28,-6],[-27,-6.9],[-27.8,-7.8],[6,12],[6.9,12.6],[12,-22],[12.8,-22.8],[24,20],[-16,22],[-15,22.8]])barrel(x,z,pick([WD,RS,0x2a4a6a]));for(const[x,z,s]of[[-1,12,1.4],[1,12.6,1.2],[2.2,-3,1.5],[-12,6,1.4],[22,8,1.3],[-6,-4,1.2],[8,-18,1.4],[28,-10,1.5]])crate(x,z,s);
  for(const[x,z]of[[-24,-8],[-12,12],[16,6],[30,-14],[-34,12]]){V(x,z,.14,.14,3.6,0,WD,'c');V(x,z,1.4,.08,3.5,2.8,0xe8d4a0,'b','plank');V(x,z,.3,.3,3.9,3.6,0xffc060,'e')}
  /* the railroad ends in buffers; a small signal; a mine office with a safe */
  B(-40.5,-8.3,1.6,3.2,1.6,0,0x5a5a60,'metal');for(const x of[-30,-6,18,36])V(x,-10.4,.14,.14,3.2,0,0x3a3a3e,'c'),V(x,-10.4,.7,.1,3.2,2.6,0x8a2a1a,'b');
  return a},
 deco(){const o=[],rnd=MK.rnd(33),V=(x,z,w,d,h,y0,c,s,t)=>o.push([x,z,w,d,h,y0||0,c,s||'b',t]),pick=q=>q[rnd()*q.length|0],RK=[0xb9774c,0xa8683e,0xc98858,0x9a5a38,0xd09868,0x8a4a30];
  /* the gorge continues: huge terraced mesas on every side, spires, arches, a distant river and desert scrub, vultures, wind-carved ridges */
  for(let i=0;i<60;i++){const q=rnd()*6.283,d=52+rnd()*95,x=Math.cos(q)*d*1.1,z=Math.sin(q)*d;if(Math.abs(x)<44&&Math.abs(z)<44)continue;const w=10+rnd()*30,h=10+rnd()*34;V(x,z,w,w*(.7+rnd()*.6),h,0,pick(RK),'b','sand');V(x,z,w*.78,w*.7,h+h*.3,h,pick(RK),'b','sand');V(x,z,w*.5,w*.5,h*1.5,h*1.3,pick(RK),'b','sand')}
  for(let i=0;i<26;i++){const q=rnd()*6.283,d=48+rnd()*60,x=Math.cos(q)*d,z=Math.sin(q)*d;if(Math.abs(x)<44&&Math.abs(z)<44)continue;V(x,z,3+rnd()*3,3+rnd()*3,12+rnd()*18,0,pick(RK),'c','sand');V(x,z,5,5,13+rnd()*19,11,pick(RK),'s','sand')}
  for(let i=0;i<8;i++){const x=-60+i*16,z=-62;V(x,z,3,3,14,0,pick(RK),'b','sand');V(x+4,z,3,3,14,0,pick(RK),'b','sand');V(x+2,z,9,3.4,17,14,pick(RK),'b','sand')}
  for(let i=0;i<90;i++){const q=rnd()*6.283,d=40+rnd()*80,x=Math.cos(q)*d*1.1,z=Math.sin(q)*d;if(Math.abs(x)<44&&Math.abs(z)<44)continue;V(x,z,.8,.8,1.6+rnd()*1.2,0,0x4a7a3a,'c')}
  V(0,100,300,40,.2,-.1,0x3a7aa8,'b');for(let i=0;i<6;i++)V(-50+i*20,-80,.3,.3,34+i*3,28,0x1a1a1a,'s');
  for(let i=-8;i<=8;i++){V(-1+i*5,-52.6,.5,.5,3.8,0,0x6a5a42,'b','plank')}for(let i=0;i<5;i++)V(-46+i*22,-54,4,2,.8,0,0x5a5a60,'b','metal');
  V(-58,-8,24,.14,.2,0,0x3a3a3e,'b');V(-58,-6.6,24,.14,.2,0,0x3a3a3e,'b');
  return o}};
;
/* ######## lanes.js ######## */
/* ===================== lanes.js ===================== */
/* ---------- the three lane layout ----------
   Every multiplayer map is built as three main pathways running from one team's side to the other: a north lane, a middle lane and a south lane. Long dividers (shipping containers, wrecks,
   stone walls, ruined walls, rock ridges, hedges, adobe walls, depending on the map) separate the lanes, with crossover gaps every so often so players can rotate between lanes. Each lane
   also gets its own tint on the ground so it reads at a glance. Dividers are only placed where nothing already stands, so the map's own buildings act as divider pieces too.
   The Hollow Estate zombies map is a survival layout and is not divided. ---------- */
var LANES={
 Rust:{zs:[-10,10],x:[-20,20],style:'container',seg:6,gap:4.4,col:[0x9a3a2a,0x3a5a6a,0x6b6a45,0x8a5a2a],tint:[0x8a7a5a,0x9a8660,0x7a7258]},
 Decay:{zs:[-15,16],x:[-40,40],style:'wreck',seg:8,gap:4.6,col:[0x6a6a2a,0x3a4a5a,0x5a2a2a,0x4a4a4a],tint:[0x5a5a52,0x4e4e4a,0x56564c]},
 Blockfort:{zs:[-9.5,9.5],x:[-27,27],style:'stone',seg:8,gap:4.4,col:[0x9a958a],tint:[0x6a6a60,0x7a7468,0x6a6a60]},
 Pillars:{zs:[-11,11],x:[-31,31],style:'ruin',seg:7,gap:4.6,col:[0xd0c8b0,0xc0b69c],tint:[0xb0a688,0xc2b894,0xb0a688]},
 Canyon:{zs:[-6,8.5],x:[-34,34],style:'rock',seg:8,gap:5,col:[0xb9774c,0xa8683e,0xc98858],tint:[0xc08a58,0xd0a070,0xb87a4a]},
 Suburbia:{zs:[-19,19],x:[-45,45],style:'hedge',seg:9,gap:5,col:[0x3f7a34],tint:[0x5a8a46,0x66954e,0x5a8a46]},
 Boomtown:{zs:[-8,8],x:[-44,44],style:'adobe',seg:9,gap:5,col:[0xc2a878,0xb8996a],tint:[0xb59d6c,0xc0a878,0xb59d6c]}};
MK.lanes=function(a,v,name){const C_=LANES[name];if(!C_)return;const rnd=MK.rnd(name.length*31+7),B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V_=(x,z,w,d,h,y0,c,s,t)=>v.push([x,z,w,d,h,y0||0,c,s||'b',t]),pick=q=>q[rnd()*q.length|0];
 const free=(x,z,w,d,m)=>!a.some(b=>b[4]>.5&&(b[5]||0)<2&&Math.abs(x-b[0])<(w+b[2])/2+m&&Math.abs(z-b[1])<(d+b[3])/2+m);
 const M=MAPS[name],hx=M.H||40;
 /* ground tint ribbons: one per lane */
 const zb=[-hx,C_.zs[0],C_.zs[1],hx],ext=C_.x[1]*1.15;for(let i=0;i<3;i++){const z0=Math.max(zb[i],-(M.H-4)),z1=Math.min(zb[i+1],M.H-4);V_(0,(z0+z1)/2,ext*2,z1-z0-.6,.045,0,C_.tint[i],'b','concrete')}
 const piece=(x,z,len,zi)=>{const c=pick(C_.col);
  if(C_.style=='container'){B(x,z,len,2.5,2.6,0,c,'rust');for(let i=-2;i<=2;i++)V_(x+i*1.15,z,.08,2.56,2.55,.1,0x2a2a2a,'b');if(rnd()<.4)V_(x,z,len-.4,2.4,2.7,2.6,pick(C_.col),'b','rust')}
  else if(C_.style=='wreck'){B(x,z,len,2.8,2.8,0,c,'rust');V_(x,z,len-.3,2.9,3.0,2.8,0x2a2a2e,'b','metal');for(let i=-3;i<=3;i++)V_(x+i*1.1,z+1.42,.9,.05,2.4,1.4,0x1a2a32,'g');B(x+len/2+.9,z+.2,1.8,.8,1.05,0,0xb5b0a2,'concrete')}
  else if(C_.style=='stone'){B(x,z,len,1.3,3.6,0,c,'brick');for(let i=-len/2+.6;i<len/2;i+=1.5)V_(x+i,z,.9,1.5,4.3,3.6,c,'b','brick');V_(x,z-.8,len,.2,.9,0,0x4a4a44,'b','concrete')}
  else if(C_.style=='ruin'){B(x,z,len,1.2,2.6+rnd()*1.6,0,pick(C_.col),'concrete');for(let i=0;i<5;i++)V_(x+(rnd()-.5)*len,z+(rnd()>.5?.65:-.65),.5+rnd(),.1,.8+rnd()*2.4,0,pick([0x4f7a3a,0x3a5a2a,0x6a8a3a]),'b','grass')}
  else if(C_.style=='rock'){B(x,z,len,3.2,3.4+rnd()*1.6,0,c,'sand');for(let i=0;i<3;i++)V_(x+(rnd()-.5)*len*.8,z+(rnd()-.5)*2,2.4,2,4.6+rnd()*1.2,2,pick(C_.col),'s','sand')}
  else if(C_.style=='hedge'){B(x,z,len,1.4,2.2,0,0x3f7a34,'grass');V_(x,z,len+.2,1.6,2.35,1.4,0x4f8a3c,'b','grass');for(let i=0;i<6;i++)V_(x+(rnd()-.5)*len,z+(rnd()-.5)*1.2,.6,.6,2.5,2,pick([0xe8c030,0xd84a6a,0xffffff]),'s')}
  else{B(x,z,len,1.2,3,0,c,'stucco');V_(x,z,len+.1,1.4,3.3,3,0x9a8460,'b','concrete');for(let i=-len/2+1.2;i<len/2;i+=3)V_(x+i,z-.65,.9,.05,2.2,.9,0x5a3a22,'b')}};
 for(let k=0;k<2;k++){const z=C_.zs[k],step=C_.seg+C_.gap*2.4;let x=C_.x[0]+(k?step*.5:0);/* isolated blocks (a container stack, a wreck, a wall stub, a ruin) with wide open ground between them: the lanes are three routes you can walk through, not walls */while(x+C_.seg<=C_.x[1]){const len=C_.seg*(.8+.4*rnd()),cx=x+len/2,jz=z+(rnd()-.5)*.8;if(free(cx,jz,len,2.2,1.0))piece(cx,jz,len,k);x+=step}}}
for(const n of Object.keys(LANES)){const M=MAPS[n];if(!M||!M.b)continue;const _b=M.b;M.b=function(){const a=_b.apply(this,arguments);this._v=this._v||[];MK.lanes(a,this._v,n);return a}}
;

/* ===================== DRY DOCK =====================
   The smallest map in the game: a 34 x 34 m shipyard at golden hour. A ship's hull sits on keel blocks in the middle: a tunnel runs underneath it from end to end and a railed deck runs on top, with stairs up at both ends
   (and crate steps onto the container roofs in the corners). Each corner is a different container stack, a control hut on stilts overlooks the north east, and a gantry crane and a ring of bollards frame the quay.
   Everything is within a sprint of everything else: it is built for fast, close fights. ===================== */
MAPS['Dry Dock']={d:'Tiny shipyard at golden hour: a hull on blocks with a tunnel under it and a deck on top, container stacks and a control hut. The smallest map',H:17,open:1,sky:0xf2b27a,gr:0x6a6a68,gt:'concrete',bc:0x9a8f80,hemi:.9,hemiC:0xffe2c0,hemiG:0x5a5048,sunI:1.05,sunC:0xffc890,fogF:120,
 fb:[[-12.6,-2.4],[12.6,-2.4]],zn:[[-6.15,-8.9],[1.85,10.1],[9.85,-5.15]],inside:(x,z)=>Math.abs(x)<14.6&&Math.abs(z)<14.6,
 lights:[[0,1.5,0,0xffb870,.8,9],[-9,5.4,-10.5,0xffb060,1.3,26],[9.5,5.4,10.5,0xffb060,1.3,26],[0,5,0,0xffe0b0,.6,18],[10.5,3.6,-10.5,0xfff0c0,.9,12]],
 b(){const a=[],vv=(MAPS['Dry Dock']._v=MAPS['Dry Dock']._v||[]);vv.length=0;const B=(x,z,w,d,h,y0,c,k)=>a.push([x,z,w,d,h,y0||0,c,k]),V=(x,z,w,d,h,y0,c,s,t)=>vv.push([x,z,w,d,h,y0||0,c,s||'b',t]),RED=0xa83a2c,BLUE=0x2f5f9e,GRN=0x3a7a4a,ORG=0xd08a2a,GRY=0x7a8087,YEL=0xd7b02a,HULL=0x46607a,DECK=0x8a7a60,WOOD=0x7a5a3a,CONC=0x9a968a;
  /* the hull: keel blocks, two side plates (a tunnel between them), the deck, a bow and a stern, rails with gaps, stairs at both ends */
  for(let i=-4;i<=4;i++){B(i*2.1,-3.1,.7,.7,.7,0,WOOD,'plank');B(i*2.1,3.1,.7,.7,.7,0,WOOD,'plank')}
  /* the side plates have two doorways each (between the keel blocks, 1.4 m wide) so the tunnel under the hull can be entered; before, it was sealed */
  for(const s of[-1,1])for(const[x0,x1]of[[-9.1,-5.95],[-4.55,4.55],[5.95,9.1]]){B((x0+x1)/2,s*3.1,x1-x0,.45,2,.7,HULL,'metal');B((x0+x1)/2,s*3.1,x1-x0+.1,.12,2.05,.65,0x2a3a4a,'metal')}
  B(0,0,18.6,7,2.4,2,DECK,'plank');
  B(-9.35,0,.5,6.2,1.8,.7,HULL,'metal');B(9.35,0,.5,6.2,1.8,.7,HULL,'metal');
  for(const[rx,rz,rw,rd]of[[-6.4,-3.2,5.2,.14],[3.6,-3.2,9.6,.14],[-3.2,3.2,9.6,.14],[6.8,3.2,4.4,.14],[-9.2,-1,.14,4.2],[-9.2,2.4,.14,1.6],[9.2,-2.4,.14,1.6],[9.2,1,.14,4.2]])B(rx,rz,rw,rd,3.3,2.4,0xc8c2b0,'metal');
  MK.stairs(B,-9.3,0,2.6,8,'w',0x6a655a,'metal',.3,.55,0);MK.stairs(B,9.3,0,2.6,8,'e',0x6a655a,'metal',.3,.55,0);
  B(-3.4,1.7,1.8,1,3.4,2.4,0x6a4a2a,'plank');B(3.8,-1.5,1,1.8,3.4,2.4,0x6a4a2a,'plank');B(0.4,-2.4,.9,.9,3.2,2.4,RED,'metal');
  V(-2.2,0,1.4,1.4,6.4,2.4,0x555a60,'c','metal');V(-2.2,0,1.7,1.7,.3,6.2,0x2a2c30,'c');V(6.2,0,2.6,1.6,3.6,2.4,0xcfc9b6,'b','stucco');V(6.2,0,2.7,1.7,.2,6,0x6a4a3a,'b');
  for(let i=-8;i<=8;i++)V(i*1.1,-3.62,.18,.06,.5,-.1,0x2a3a4a,'b');
  V(0,-3.5,18.4,.06,.25,.9,0x9a2a20,'b','metal');V(0,3.5,18.4,.06,.25,.9,0x9a2a20,'b','metal');
  /* four corners, four different container stacks; crate steps up to each stack's roof */
  const C=(x,z,w,d,c,y0)=>{B(x,z,w,d,(y0||0)+2.4,y0||0,c,'metal');for(const s of[-.42,-.14,.14,.42]){V(x+(w>d?w*s:0),z+(w>d?0:d*s),w>d?.05:w+.06,w>d?d+.06:.05,2.3,(y0||0)+.06,0x00000030,'b')}};
  /* north west: two containers in an L, steps on the north side */
  C(-10.2,-11.6,6,2.4,RED);C(-13,-8.4,2.4,6,BLUE);B(-7,-12.8,1.3,1.3,.8,0,WOOD,'plank');B(-7,-11.4,1.3,1.3,1.6,0,WOOD,'plank');B(-8.4,-9.6,1.2,1.2,.8,0,WOOD,'plank');
  /* south west: a gap you can run through, one container stacked on another */
  C(-11.5,10.5,2.4,6,GRN);C(-8.2,12.6,6,2.4,ORG);C(-8.2,12.6,6,2.4,GRY,2.4);B(-12.8,7,1.3,1.3,.8,0,WOOD,'plank');B(-11.4,6.3,1.3,1.3,1.6,0,WOOD,'plank');
  /* south east: three short containers in a row facing the deck */
  for(let i=0;i<3;i++)C(11.8,6.2+i*2.7,2.4,2.4,[ORG,RED,BLUE][i]);B(9.2,7.2,1.2,1.2,.8,0,WOOD,'plank');B(9.2,8.4,1.2,1.2,1.6,0,WOOD,'plank');
  /* north east: the control hut on stilts, stairs up on its west side, crates beneath */
  for(const[px,pz]of[[8.6,-12.1],[12.4,-12.1],[8.6,-8.9],[12.4,-8.9]])B(px,pz,.4,.4,2.6,0,0x6a655a,'metal');
  MK.room(B,{x:10.5,z:-10.5,w:4.4,d:3.6,h:2.5,y0:2.6,c:0xc9c2b0,k:'stucco',roof:1,rc:0x6a4a3a,rk:'shingle',dr:{w:[[0,1.2,2.2]]},wn:{n:[[-.9,1.2],[1,1]],e:[[0,1.4]],s:[[0,1.6]]}});
  B(10.5,-10.5,4.4,3.6,2.6,2.2,0x555a60,'plank');
  MK.stairs(B,3.8,-10.5,1.6,8,'e',0x6a655a,'metal',.325,.55,0);B(10.5,-10.5,.8,.8,3.0,2.6,0x3a3c40,'metal');
  B(6.4,-6.6,1.6,1.6,1.2,0,WOOD,'plank');B(7.6,-5.4,1.2,1.2,.8,0,WOOD,'plank');B(13,-6,1.3,3.2,1.3,0,GRN,'metal');
  /* low cover around the deck so the middle has places to hide */
  B(-4.8,-6.4,1.6,1.1,1.1,0,WOOD,'plank');B(4.2,6.6,1.6,1.1,1.1,0,WOOD,'plank');B(-5.6,6.2,1.2,1.2,.9,0,GRY,'metal');B(5.8,-7,1.2,1.2,.9,0,GRY,'metal');B(0,-9.4,3.2,.6,1,0,CONC,'concrete');B(0,9.6,.6,3.2,1,0,CONC,'concrete');
  /* a forklift parked by the stern stairs */
  B(-12.4,3.2,2.4,1.2,1.1,0,YEL,'metal');V(-12.4,3.2,1.2,1.1,1.6,1.1,0x2a2c30,'b');V(-13.9,3.2,.2,.9,2.2,0,0x6a6a6e,'b');V(-11.6,2.6,.3,.3,.8,.05,0x111111,'c');V(-11.6,3.8,.3,.3,.8,.05,0x111111,'c');
  /* ---- dressing outside the play area: quay edge, bollards, the gantry crane, distant stacks ---- */
  for(let i=-8;i<=8;i++){V(i*2,-16.2,.16,.16,1,0,0x2a2a2a,'c');V(i*2,16.2,.16,.16,1,0,0x2a2a2a,'c');V(-16.2,i*2,.16,.16,1,0,0x2a2a2a,'c');V(16.2,i*2,.16,.16,1,0,0x2a2a2a,'c')}
  for(const s of[-1,1]){V(s*15.4,-15.6,1,1,13,0,YEL,'b','metal');V(s*15.4,15.6,1,1,13,0,YEL,'b','metal')}V(0,-15.6,31,1.1,1.1,13,YEL,'b','metal');V(0,15.6,31,1.1,1.1,13,YEL,'b','metal');V(-4,-15.6,2.4,1.4,1.4,11.6,0x2a2c30,'b');V(5,15.6,2.4,1.4,1.4,11.6,0x2a2c30,'b');
  for(let i=0;i<7;i++){const c=[RED,BLUE,GRN,ORG,GRY][i%5];V(-30+i*2.6,-22,2.4,6,2.4,0,c,'b','metal');V(-29.5+i*2.7,-22,2.4,6,2.4,2.4,[GRN,ORG,RED,GRY,BLUE][i%5],'b','metal')}
  for(let i=0;i<5;i++)V(24+i*2.6,24,2.4,6,2.4,0,[BLUE,RED,ORG,GRN,GRY][i%5],'b','metal');
  V(0,-30,60,30,.04,-.2,0x2f5f7a,'b');V(0,34,60,26,.04,-.2,0x2f5f7a,'b');
  return a}};
;

/* Fixed voxel IDs let a match host synchronize the same structures on every peer. */
const VOXEL_SIZE=.72;
const voxelMaterials={
 clay:{color:0xb96645,hp:48},slate:{color:0x576e7d,hp:75},alloy:{color:0x99b4bc,hp:100},
 paint:{color:0xda9e4a,hp:64},teal:{color:0x489790,hp:64},crystal:{color:0x82c6ae,hp:59}
};
let voxelWorld=null;
const voxelKey=(x,y,z)=>x+':'+y+':'+z;
const quarryRiver=[
 [-32,6],[-26,6.8],[-20,6.6],[-15,4.8],[-10,5.6],[-5,7.6],[0,10],
 [5,11.7],[10,14.1],[15,15.6],[20,15.3],[25,16.3],[32,18]
];
const riverBottom=-2.08,riverSurface=-.31,riverInner=1.07,riverOuter=2.95;
const riverBank=riverOuter-(riverOuter-riverInner)*riverSurface/riverBottom;
const riverBridges=[-23.6,.62,23.6];
const riverSegments=quarryRiver.slice(1).map(([x1,z1],i)=>{
 const [x0,z0]=quarryRiver[i],slope=(z1-z0)/(x1-x0);
 return {x0,x1,z0,slope,offset:z0-slope*x0};
});

function riverCenter(x){
 for(const segment of riverSegments)if(x<=segment.x1)return segment.offset+segment.slope*x;
 return quarryRiver[quarryRiver.length-1][1];
}
function riverGround(x,z){
 const offset=Math.min(Math.abs(z-riverCenter(x)),riverOuter);
 return riverBottom*Math.max(0,(riverOuter-Math.max(offset,riverInner))/(riverOuter-riverInner));
}
function riverGroundRay(origin,dir,far){
 let nearest=far;
 if(dir.y<0&&origin.y>=0){
  const ground=-origin.y/dir.y;
  if(ground<nearest&&riverGround(origin.x+dir.x*ground,origin.z+dir.z*ground)>=0)nearest=ground;
 }
 if(origin.y+dir.y*nearest>=0&&origin.y>=0)return nearest;
 if(dir.y<0){
  const floor=(riverBottom-origin.y)/dir.y;
  if(floor>=0&&floor<nearest&&Math.abs(origin.z+dir.z*floor-riverCenter(origin.x+dir.x*floor))<=riverInner)nearest=floor;
 }
 if(nearest<=0)return nearest;
 for(const segment of riverSegments){
  const end=origin.x+dir.x*nearest;
  if(Math.max(origin.x,end)<segment.x0||Math.min(origin.x,end)>segment.x1)continue;
  const from=origin.z-segment.offset-segment.slope*origin.x,to=dir.z-segment.slope*dir.x;
  for(const side of [-1,1]){
   const steep=side*(-riverBottom)/(riverOuter-riverInner),denom=dir.y-steep*to;
   if(denom>=-1e-7)continue;
   const t=(riverBottom+steep*(from-riverInner*side)-origin.y)/denom;
   if(t<0||t>=nearest)continue;
   const x=origin.x+dir.x*t,across=side*(from+to*t);
   if(x>=segment.x0&&x<=segment.x1&&across>=riverInner&&across<=riverOuter)nearest=t;
  }
 }
 return nearest;
}
function riverGroundMesh(){
 const p=[],uv=[],indices=[],bands=[-32,-riverOuter,-riverInner,riverInner,riverOuter,32];
 for(const [x,center] of quarryRiver)for(let k=0;k<bands.length;k++){
  const outside=k===0||k===bands.length-1,z=outside?bands[k]:center+bands[k],y=k===2||k===3?riverBottom:0;
  p.push(x,y,z);uv.push((x+32)/64,(32-z)/64);
 }
 for(let i=0;i<quarryRiver.length-1;i++)for(let k=0;k<bands.length-1;k++){
  const a=i*bands.length+k,b=a+bands.length;
  indices.push(a,a+1,b,b,a+1,b+1);
 }
 const mesh=new THREE.BufferGeometry();
 mesh.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 mesh.setIndex(indices);mesh.computeVertexNormals();return mesh;
}
function riverAcrossBridge(x,z){
 return riverBridges.some(bridge=>Math.abs(x-bridge)<1.38&&Math.abs(z-riverCenter(bridge))<3.95);
}
function riverObstacles(walls){
 for(const x of riverBridges){
  const z=riverCenter(x);
  walls.push([x,z,2.85,8,.49,.32,0x68817d,'metal']);
  for(const side of [-1,1]){
   walls.push([x,z+side*4.14,2.85,.52,.24,0,0x768078,'concrete']);
   for(const across of [-1,1])walls.push([x+across*1.29,z+side*3.55,.24,.35,.33,0,0x354b50,'metal']);
  }
  for(const side of [-1,1])for(let post=-3;post<=3;post++){
   // The deck is the crossing surface. Railings stay visual so the river stays accessible.
   MAPS.Shardworks._v.push([x+side*1.39,z+post*1.12,.081,.081,1.13,.49,0xc0a666,'b','metal']);
   if(post<3)MAPS.Shardworks._v.push([x+side*1.39,z+(post+.5)*1.12,.06,1.15,1.07,.99,0xd5b87f,'b','metal']);
  }
 }
}
let riverVisual=null,riverOverlay=false;
function riverBanks(root){
 const random=MK.rnd(283),pose=new THREE.Object3D(),tint=new THREE.Color();
 const gravel=new THREE.IcosahedronGeometry(1,0),reed=new THREE.ConeGeometry(1,1,3);
 const material=new THREE.MeshLambertMaterial({color:0xffffff});
 const rocks=new THREE.InstancedMesh(gravel,material,54),reeds=new THREE.InstancedMesh(reed,material,120);
 let stones=0,plants=0;
 for(let i=0;i<54;i++){
  const x=-29+58*random();
  if(riverBridges.some(bridge=>Math.abs(x-bridge)<2.1))continue;
  const z=riverCenter(x)+(i%2?-1:1)*(2.57+random()*.55),bottom=riverGround(x,z);
  pose.position.set(x,bottom+.045,z);pose.scale.set(.17+random()*.25,.09+random()*.18,.14+random()*.22);
  pose.rotation.set(random()*.2,random()*Math.PI,random()*.4);
  pose.updateMatrix();rocks.setMatrixAt(stones,pose.matrix);
  rocks.setColorAt(stones++,tint.setHex(i%3?0x746553:0x998c71));
  if(i%2!==0)continue;
  for(let j=0;j<4;j++){
   const height=.25+random()*.43,dx=(random()-.5)*.31,dz=(random()-.5)*.32;
   pose.position.set(x+dx,bottom+height*.41,z+dz);
   pose.scale.set(.039+random()*.032,height,.045);
   pose.rotation.set(dx*2,random()*Math.PI,dz*1.7);
   pose.updateMatrix();reeds.setMatrixAt(plants,pose.matrix);
   reeds.setColorAt(plants++,tint.setHex(j===0?0x9a8747:0x6e854c));
  }
 }
 rocks.count=stones;reeds.count=plants;
 for(const batch of [rocks,reeds]){
  batch.frustumCulled=false;batch.receiveShadow=true;batch.matrixAutoUpdate=false;root.add(batch);
 }
 root.addEventListener('removed',()=>{
  rocks.dispose?.();reeds.dispose?.();material.dispose();
 });
}
function quarryRidge(root){
 const geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshLambertMaterial({color:0xffffff});
 const ridge=new THREE.InstancedMesh(geometry,material,196),pose=new THREE.Object3D(),tint=new THREE.Color();
 const random=MK.rnd(583),colors=[0x9b8068,0x8c7062,0xb39a78,0x776a5d];
 let count=0;
 function slab(x,z,w,d,y,h,color){
  pose.scale.set(w,h,d);pose.position.set(x,y+h*.5,z);pose.updateMatrix();
  ridge.setMatrixAt(count,pose.matrix);ridge.setColorAt(count++,tint.setHex(color));
 }
 for(const side of [-1,1])for(const axis of [0,1]){
  // Ridge blocks sit outside the play area, behind the barricades.
  for(let i=0;i<11;i++){
   const at=(i-5)*7.8+(random()-.5)*2.7;
   const setback=40+i%2*1.6+random()*5.5,base=7+random()*8;
   const x=axis?side*setback:at,z=axis?at:side*setback;
   slab(x,z,10.5,10.5,-1.1,base,colors[(i+axis)%colors.length]);
   slab(x+1.1,z-.65,8.8,8.2,base-1.3,2.4+random()*2,colors[(i+3)%colors.length]);
   if(i%3!==1)slab(x+.68,z-1.2,6.4,6.1,base+1.1,2+random()*4,colors[(i+2)%colors.length]);
   if(side<0&&i%3===0)slab(x-.8,z-.3,3.7,3.6,base+4.2,2+random()*3,0xc0a486);
  }
 }
 ridge.count=count;ridge.frustumCulled=false;ridge.matrixAutoUpdate=false;root.add(ridge);
 root.addEventListener('removed',()=>{ridge.dispose?.();material.dispose()});
}
function riverDecorate(root){
 const p=[],uv=[],indices=[];
 for(const [i,[x,z]] of quarryRiver.entries()){
  p.push(x,riverSurface,z-riverBank,x,riverSurface,z+riverBank);
  uv.push(0,x,1,x);
  if(i){const b=i*2;indices.push(b-2,b-1,b,b,b-1,b+1)}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
 const material=new THREE.ShaderMaterial({
  uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),time:{value:0}},fog:true,
  transparent:true,depthWrite:false,side:THREE.DoubleSide,
  vertexShader:`
   varying vec2 riverUV;
   varying vec3 point;
   #include <fog_pars_vertex>
   void main(){
    riverUV=uv;point=(modelMatrix*vec4(position,1.)).xyz;
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }`,
  fragmentShader:`
   uniform float time;
   varying vec2 riverUV;
   varying vec3 point;
   #include <fog_pars_fragment>
   void main(){
    vec2 p=point.xz;float t=time*.75;
    float wave=sin(p.x*2.9+p.y*4.6-t*4.)*.46+
     sin(p.x*6.3-p.y*3.4-t*2.5)*.25+sin(p.x*1.6+p.y*9.1+t*3.1)*.14;
    vec3 normal=normalize(vec3(.16*cos(p.x*2.9+p.y*4.6-t*4.),1.,.17*wave));
    vec3 view=normalize(cameraPosition-point);vec3 light=normalize(vec3(-.5,.7,.33));
    float fresnel=pow(1.-max(0.,dot(view,normal)),3.);
    float sheen=pow(max(0.,dot(reflect(-light,normal),view)),52.);
    float edge=min(riverUV.x,1.-riverUV.x);
    float foam=(1.-smoothstep(.006,.047,edge+wave*.009))*smoothstep(-.47,.3,wave);
    float current=smoothstep(.57,.8,wave+sin(p.x*1.3-t*2.4)*.16)*.21;
    vec3 base=mix(vec3(.035,.29,.31),vec3(.19,.53,.49),smoothstep(-.68,.68,wave));
    vec3 reflected=mix(base,vec3(.52,.69,.71),fresnel*.55);
    vec3 color=mix(reflected,vec3(.73,.92,.88),clamp(foam*.8+current+sheen*.57,0.,1.));
    gl_FragColor=vec4(color,view.y<0.?.63:.73+fresnel*.22+foam*.04);
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <encodings_fragment>
   }`
 });
 riverBanks(root);
 const river=new THREE.Mesh(geometry,material);
 river.updateMatrix();river.matrixAutoUpdate=false;root.add(river);riverVisual=river;
 root.addEventListener('removed',()=>{if(riverVisual===river)riverVisual=null;material.dispose();riverView(false)});
}
function riverView(underwater){
 if(riverOverlay===underwater)return;
 riverOverlay=underwater;document.body.classList.toggle('quarry-underwater',underwater);
}
function drawQuarryRiverOnMap(ctx,x,z,scale){
 ctx.beginPath();
 for(const [i,[across,center]] of quarryRiver.entries()){
  if(i)ctx.lineTo(x(across),z(center));
  else ctx.moveTo(x(across),z(center));
 }
 ctx.strokeStyle='#326769';ctx.lineWidth=riverBank*2*scale;ctx.stroke();
}
function quarrySwim(dt,f,s){
 const bottom=riverGround(P.x,P.z);
 if(bottom>riverSurface-.34||P.y>riverSurface-.09){
  if(P.swimming)noise(.12,870,.065);
  P.swimming=false;return false;
 }
 if(!P.swimming){
  const impact=Math.min(14,Math.abs(P.vy));
  noise(.23,1250,.08+impact*.006);P.swimming=true;P.swimWake=0;
  burst(V(P.x,riverSurface+.04,P.z),12,0x8acec7,2+impact*.2,.35,.053);
  if(!P.swimHint){P.swimHint=true;msg('Swim forward while looking down to dive. Jump to surface.',3)}
 }
 const n=Math.max(1,Math.hypot(f,s)),cos=Math.cos(yaw),sin=Math.sin(yaw);
 const speed=ST.ads>.4?2.65:3.9,blend=1-Math.exp(-7*dt);
 P.mx+=(speed*(-sin*f+cos*s)/n-P.mx)*blend;
 P.mz+=(speed*(-cos*f-sin*s)/n-P.mz)*blend;
 const here=P.x;
 mv(P,(P.mx+.37)*dt,P.mz*dt,.4);
 const dive=!jumpHeld()&&f>.15&&pitch<-.28;
 const target=riverSurface-(dive?1.88:jumpHeld()?1.18:1.35)+Math.sin(t0*4)*.04;
 const next=riverGround(P.x,P.z);
 P.y=Math.max(next,P.y+(target-P.y)*(1-Math.exp(-8*dt)));
 P.on=false;P.vy=0;P.coy=P.jb=P.jv=P.wvx=P.wvz=0;P.jh=!!jumpHeld();
 ST.crouch=ST.prone=ST.slide=ST.dive=ST.tac=ST.mount=0;
 P.swimWake-=dt;
 if(P.swimWake<=0&&Math.abs(P.x-here)+Math.abs(P.mz*dt)>.028&&!dive){
  P.swimWake=.35;
  burst(V(P.x,riverSurface+.035,P.z),3,0x9fe2d5,1.5,.21,.041);
  noise(.13,650,.038);
 }
 return true;
}
function quarryBotDepth(bot,dt){
 const bottom=riverGround(bot.x,bot.z);
 const target=riverAcrossBridge(bot.x,bot.z)?.49:Math.max(bottom,riverSurface-1.33);
 bot.y+=(target-bot.y)*Math.min(1,dt*9);
}

MAPS.Shardworks={
 d:'Destructible voxel quarry with loading depots, elevated conveyors, and a river you can swim or cross by bridge.',
 H:32,sky:0xc2c2a6,gr:0x867e70,gt:'concrete',bc:0x4b6972,skyk:'day',day:1,
 hemi:1.05,hemiC:0xe6f7f6,hemiG:0x5e7681,sunI:1.16,sunC:0xffdbac,fogF:122,
 fb:[[-23,22],[23,-22]],zn:[[-17,12],[0,0],[17,-12]],
 groundGeometry:riverGroundMesh,groundHeight:riverGround,groundRay:riverGroundRay,swim:true,
 b(){
  const walls=[],add=(x,z,w,d,h,color,kind='concrete')=>walls.push([x,z,w,d,h,0,color,kind]);
  for(const sign of [-1,1]){
   add(sign*31.7,0,.95,64,8.1,0x4e666f,'metal');add(0,sign*31.7,62.5,.95,8.1,0x4e666f,'metal');
   add(0,sign*23.6,62,3.25,.055,0x44535b,'asphalt');
   const x=sign*23.6,z=riverCenter(x);
   for(const [from,to] of [[-31,z-3.45],[z+3.45,31]])add(x,(from+to)/2,3.25,to-from,.057,0x44535b,'asphalt');
   for(let p=-26;p<=26;p+=4){
    add(p,sign*23.6,1.92,.11,.073,0xd6ae68);
    if(riverGround(sign*23.6,p)===0)add(sign*23.6,p,.11,1.92,.074,0xd6ae68);
   }
  }
  add(0,-2.1,15,11,.045,0x696d68);
  riverObstacles(walls);
  return walls;
 },
 post(root){quarryRidge(root);voxelBuild(root);riverDecorate(root)}
};

function voxelBuild(root){
 const cells=new Map(),blocks=[];
 function put(x,y,z,type){
  const key=voxelKey(x,y,z);if(cells.has(key))return;
  const size=VOXEL_SIZE;
  if(riverGround((x+.5)*size,(z+.5)*size)<-.04)return;
  const mat=voxelMaterials[type],i=blocks.length;
  const bounds={x0:x*size,x1:(x+1)*size,y0:y*size,h:(y+1)*size,z0:z*size,z1:(z+1)*size};
  const block={i,x,y,z,key,bounds,type,hp:mat.hp,color:mat.color,alive:true};
  cells.set(key,block);blocks.push(block);bx.push(bounds);
 }
 function fill(x0,x1,y0,y1,z0,z1,type){
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++)put(x,y,z,type);
 }
 for(const sign of [-1,1]){
  const l=sign===-1?-26:15,r=l+11,near=sign===-1?-16:6,far=near+10;
  const color=sign===-1?'paint':'teal';
  for(let x=l;x<=r;x++)for(let y=0;y<8;y++)for(let z=near;z<=far;z++){
   const side=x===l||x===r,front=z===near||z===far;
   const door=Math.abs(x-(l+5))<2&&y<4,window=y>=3&&y<=5&&z>near+2&&z<far-1;
   if(front&&!door||side&&!window||y===7&&x%3!==0&&z>near&&z<far)
    put(x,y,z,y===6||y===0?color:y===7?'alloy':(x+y+z)%4===0?'slate':'clay');
  }
  const u=sign===-1?-27:20,t=sign===-1?15:-23;
  fill(u,u+6,0,2,t,t+5,'slate');fill(u+1,u+5,3,5,t+1,t+4,color);fill(u+2,u+4,6,7,t+2,t+3,'alloy');
  const tx=sign===-1?-6:6,zz=sign===-1?15:-16;
  for(const k of [tx,tx+3]){
   fill(k,k+1,0,6,zz,zz+1,'slate');fill(k,k+1,0,6,zz+5,zz+6,'slate');
  }
  fill(tx,tx+4,7,7,zz,zz+6,'alloy');
  fill(tx,tx+4,8,8,zz,zz,color);fill(tx,tx+4,8,8,zz+6,zz+6,color);
  for(let step=0;step<7;step++)fill(tx+1,tx+3,0,step,zz+step-7,zz+step-7,step%3===0?color:'slate');
 }
 // Four gates lead into the central ore washer.
 for(let x=-6;x<=5;x++)for(let z=-6;z<=5;z++)for(let y=0;y<=10;y++){
  const edgeX=x===-6||x===5,edgeZ=z===-6||z===5;
  const gateX=edgeX&&z>=-2&&z<2,gateZ=edgeZ&&x>=-2&&x<2;
  const ring=(edgeX||edgeZ)&&y<=8&&(y>=5||(!gateX&&!gateZ));
  if(ring||y>=9&&Math.abs(x+.5)+Math.abs(z+.5)<(y===9?12:9))
   put(x,y,z,y===5||y>=9?'alloy':(x+y+z)%5===0?'paint':'slate');
 }
 for(let y=11;y<=16;y++){
  const width=y<14?3:2;
  for(let x=-width;x<width;x++)for(let z=-width;z<width;z++)
   if(Math.abs(x+.5)+Math.abs(z+.5)<=width+(y%2?.25:1))put(x,y,z,y%3?'crystal':'teal');
 }
 for(const [x,z] of [[-16,-33],[17,29],[-37,-3],[32,3],[-10,29],[8,-32]]){
  fill(x,x+3,0,1,z,z+3,'clay');fill(x+1,x+2,2,3,z+1,z+2,'paint');
 }
 for(const turn of [false,true]){
  const accent=turn?'teal':'paint';
  // Mirror both coordinates to give each team the same approaches.
  function build(x0,x1,y0,y1,z0,z1,type){
   if(turn)fill(-x1-1,-x0-1,y0,y1,-z1-1,-z0-1,type);
   else fill(x0,x1,y0,y1,z0,z1,type);
  }
  // Raised conveyor with open passages below and a stair at each end.
  for(const x of [12,26])for(const z of [-9,-5]){
   build(x,x+1,0,2,z,z+1,'slate');
   build(x,x+1,3,3,z,z+1,accent);
   build(x,x+1,4,4,z,z+1,'slate');
  }
  build(12,27,5,5,-9,-4,'alloy');
  for(let x=13;x<27;x+=3){
   build(x,x+1,6,6,-9,-9,accent);build(x,x+1,6,6,-4,-4,accent);
  }
  for(let step=0;step<5;step++){
   build(7+step,7+step,0,step,-8,-5,step===4?accent:'slate');
   build(32-step,32-step,0,step,-8,-5,step===4?accent:'slate');
  }
  // Loading shed with three open doors and a broken roofline.
  for(let x=5;x<=15;x++)for(let z=24;z<=34;z++){
   const end=z===24||z===34,flank=x===5||x===15;
   const doorway=end&&x>=9&&x<=11||x===5&&z>=27&&z<=30;
   if(end||flank)build(x,x,doorway?4:0,6,z,z,(x+z)%3?accent:'slate');
   if(x<=8||x>=12||z%4===0)build(x,x,7,7,z,z,'alloy');
  }
  build(12,14,0,1,27,30,'clay');
  build(13,14,2,2,28,29,'slate');
  // Stagger short walls with wide gaps so the perimeter stays traversable.
  for(const [x,z,w,d] of [[33,-16,5,2],[29,-24,2,6],[21,-31,6,2],[13,-22,2,6],[7,17,4,2],[27,22,4,2]]){
   build(x,x+w-1,0,1,z,z+d-1,'clay');
   build(x,x+w-1,2,2,z,z+d-1,accent);
  }
  for(let step=0;step<4;step++){
   build(38+step,38+step,0,step,1,12,'slate');
   build(38+step,38+step,0,step+1,-step,0,'slate');
  }
 }
 const geometry=new THREE.BoxGeometry(.705,.705,.705);
 const material=new THREE.MeshLambertMaterial({color:0xffffff,map:gTex('concrete')});
 const debris=new THREE.InstancedMesh(geometry,material,84);
 debris.setColorAt(0,new THREE.Color(0xffffff));debris.count=0;
 debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);debris.frustumCulled=false;root.add(debris);
 const pose=new THREE.Object3D(),tint=new THREE.Color(),sectors=new Map(),bounds=new THREE.Box3();
 for(const block of blocks){
  const key=Math.floor(block.x/16)+':'+Math.floor(block.z/16);
  let sector=sectors.get(key);
  if(!sector)sectors.set(key,sector={blocks:[],mesh:null});
  block.sector=sector;block.slot=sector.blocks.length;sector.blocks.push(block);
 }
 for(const sector of sectors.values()){
  const batchGeometry=geometry.clone(),mesh=new THREE.InstancedMesh(batchGeometry,material,sector.blocks.length);
  bounds.makeEmpty();
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow=mesh.receiveShadow=mesh.frustumCulled=true;
  for(const block of sector.blocks){
   pose.position.set((block.x+.5)*VOXEL_SIZE,(block.y+.5)*VOXEL_SIZE,(block.z+.5)*VOXEL_SIZE);
   pose.updateMatrix();mesh.setMatrixAt(block.slot,pose.matrix);
   bounds.expandByPoint(pose.position);
   const shade=.87+((Math.imul(block.i+7,139)>>>0)%27)*.009;
   mesh.setColorAt(block.slot,tint.setHex(block.color).multiplyScalar(shade));
  }
  batchGeometry.boundingSphere=bounds.expandByScalar(.353).getBoundingSphere(new THREE.Sphere());
  sector.mesh=mesh;root.add(mesh);
 }
 const links=new Int32Array(blocks.length*6).fill(-1),ground=[];
 for(const b of blocks){
  if(!b.y)ground.push(b.i);
  for(const [slot,[dx,dy,dz]] of voxelNeighbors.entries()){
   const adjacent=cells.get(voxelKey(b.x+dx,b.y+dy,b.z+dz));
   if(adjacent)links[b.i*6+slot]=adjacent.i;
  }
 }
 const support={links,ground,queue:new Int32Array(blocks.length),visited:new Uint32Array(blocks.length),stamp:0};
 voxelWorld={root,blocks,cells,debris,pose,tint,support,swapMatrix:new THREE.Matrix4(),removed:new Set(),chips:[],navAt:0,dirty:false};
 root.addEventListener('removed',()=>{
  if(voxelWorld?.root===root)voxelWorld=null;
  material.dispose();
 });
}
function voxelActive(){return voxelWorld?.root===mapG&&voxelWorld}
function voxelRay(o,d,range){
 const field=voxelActive();if(!field)return null;
 const p=o.clone().addScaledVector(d,range+.025),size=VOXEL_SIZE;
 return field.cells.get(voxelKey(Math.floor(p.x/size),Math.floor(p.y/size),Math.floor(p.z/size)))||null;
}
function voxelChip(field,b,force){
 for(let i=0;i<2&&field.chips.length<84;i++){
  field.chips.push({x:(b.x+.5)*VOXEL_SIZE,y:(b.y+.5)*VOXEL_SIZE,z:(b.z+.5)*VOXEL_SIZE,
   vx:(Math.random()-.5)*force,vy:1.5+Math.random()*force,vz:(Math.random()-.5)*force,
   spin:(Math.random()-.5)*8,scale:.22+Math.random()*.37,t:.55+Math.random()*.45,color:b.color});
 }
}
function voxelShowDamage(field,b){
 const {mesh}=b.sector;
 mesh.setColorAt(b.slot,field.tint.setHex(b.color).multiplyScalar(.55+.4*b.hp/voxelMaterials[b.type].hp));
 mesh.instanceColor.needsUpdate=true;
}
function voxelRemove(field,ids,visual=true){
 if(!ids.length)return;
 const dead=new Set();
 for(const i of ids){
  const b=field.blocks[i];if(!b?.alive)continue;
  b.alive=false;field.cells.delete(b.key);field.removed.add(i);dead.add(b.bounds);
  const {mesh,blocks}=b.sector,last=blocks.pop();
  // Keep instance slots dense as blocks are destroyed. Network IDs stay tied to blocks.
  if(last!==b){
   mesh.getMatrixAt(last.slot,field.swapMatrix);mesh.setMatrixAt(b.slot,field.swapMatrix);
   mesh.getColorAt(last.slot,field.tint);mesh.setColorAt(b.slot,field.tint);
   blocks[b.slot]=last;last.slot=b.slot;
   mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
  }
  mesh.count=blocks.length;
  if(visual)voxelChip(field,b,5.8);
 }
 if(!dead.size)return;
 removeCollisionBoxes(dead);
 field.dirty=true;
}
const voxelNeighbors=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
function voxelUnsupported(field){
 const {blocks,support}=field,{links,ground,queue,visited}=support,stamp=++support.stamp;
 let size=0;
 for(const id of ground)if(blocks[id].alive){visited[id]=stamp;queue[size++]=id}
 for(let i=0;i<size;i++){
  const at=queue[i]*6;
  for(let slot=at;slot<at+6;slot++){
   const id=links[slot];
   if(id<0||visited[id]===stamp||!blocks[id].alive)continue;
   visited[id]=stamp;queue[size++]=id;
  }
 }
 if(size===field.cells.size)return [];
 const unsupported=[];
 for(const b of blocks)if(b.alive&&visited[b.i]!==stamp)unsupported.push(b.i);
 return unsupported;
}
function voxelApply(field,hits,force=6){
 const lost=[];
 for(const [id,amount] of hits){
  const b=field.blocks[id];if(!b?.alive||amount<=0)continue;
  b.hp=Math.max(0,b.hp-amount);
  if(b.hp===0)lost.push(id);
  else{voxelShowDamage(field,b);voxelChip(field,b,force*.35)}
 }
 if(lost.length){
  voxelRemove(field,lost);
  const unstable=voxelUnsupported(field);voxelRemove(field,unstable);lost.push(...unstable);
 }
 if(netOn&&isHost&&(hits.length||lost.length))
  netSend({t:'vox-update',gone:lost,damage:hits.flatMap(([id])=>field.blocks[id]?.alive?[[id,field.blocks[id].hp]]:[])});
}
const voxelImpact=w=>w.k==='TEA'?9:Math.max(6,w.d*.87);
function voxelShot(hits,w){
 const field=voxelActive();if(!field||!hits?.size)return;
 const list=[...hits];
 if(netOn&&!isHost){netSend({t:'vox-shots',w:w.k,hits:list});return}
 voxelApply(field,list.map(([id,count])=>[id,voxelImpact(w)*count]),3);
}
function voxelExplosion(p,g){
 const field=voxelActive();
 if(!field||g.w==='TEA'||g.R<.75||g.d<=0||!Number.isFinite(p.x+p.y+p.z+g.R+g.d))return;
 const radius=Math.min(8,g.R),force=Math.min(245,g.d);
 if(netOn&&!isHost){netSend({t:'vox-blast',x:p.x,y:p.y,z:p.z,r:radius,f:force});return}
 const cells=[],size=VOXEL_SIZE,n=Math.ceil(radius/size);
 const [x,y,z]=[p.x,p.y,p.z].map(v=>Math.floor(v/size));
 for(let dx=-n;dx<=n;dx++)for(let dz=-n;dz<=n;dz++)for(let dy=Math.max(-y,-n);dy<=n;dy++){
  const b=field.cells.get(voxelKey(x+dx,y+dy,z+dz));if(!b)continue;
  const distance=Math.hypot((b.x+.5)*size-p.x,(b.y+.5)*size-p.y,(b.z+.5)*size-p.z);
  if(distance<radius)cells.push([b.i,force*(1-distance/(radius*1.36))]);
 }
 voxelApply(field,cells);
}
function voxelNet(d,cn){
 const field=voxelActive();if(!field||!netOn||!cn?.vf)return;
 if(!isHost){
  if(d.t!=='vox-update'||cn.peer!==hostPid||d.id!==hostPid||!Array.isArray(d.gone)||!Array.isArray(d.damage))return;
  voxelRemove(field,d.gone,!d.full);
  for(const [id,hp] of d.damage){
   const b=field.blocks[id];if(!b?.alive||!Number.isFinite(hp)||hp>=b.hp||hp<=0)continue;
   b.hp=hp;voxelShowDamage(field,b);if(!d.full)voxelChip(field,b,1.7);
  }
  return;
 }
 const player=bots.find(b=>b.net&&b.al&&b.id===cn.peer);if(!player)return;
 const eye=V(player.x,(player.y||0)+1.45,player.z),now=performance.now();
 if(d.t==='vox-shots'&&hasOwn(W,d.w)&&Array.isArray(d.hits)&&d.hits.length<=12){
  const weapon=W[d.w];let count=0;const hits=[];
  if(now<(cn.voxNext||0))return;cn.voxNext=now+Math.max(28,weapon.r*550);
  for(const item of d.hits){
   if(!Array.isArray(item))return;
   const [id,pellets]=item,b=field.blocks[id];
   if(!Number.isInteger(id)||!Number.isInteger(pellets)||pellets<1)return;
   count+=pellets;if(count>weapon.pel)return;
   if(!b?.alive)continue;
   const target=V((b.x+.5)*VOXEL_SIZE,(b.y+.5)*VOXEL_SIZE,(b.z+.5)*VOXEL_SIZE),dir=target.clone().sub(eye),range=dir.length();
   if(range<.1||range>(d.w==='TEA'?39:122))continue;
   dir.divideScalar(range);
   if(castW(eye,dir,range)<range-1.02)continue;
   hits.push([id,voxelImpact({k:d.w,d:weapon.d})*pellets]);
  }
  voxelApply(field,hits,3);
 }else if(d.t==='vox-blast'){
  if(now<(cn.voxBlast||0)||![d.x,d.y,d.z,d.r,d.f].every(Number.isFinite))return;
  const point=V(d.x,d.y,d.z);
  if(Math.abs(point.x)>H||Math.abs(point.z)>H||Math.abs(point.y)>25||point.distanceTo(eye)>120)return;
  cn.voxBlast=now+190;voxelExplosion(point,{R:cl(d.r,.75,8),d:cl(d.f,0,190)});
 }
}
function voxelSync(link){
 const field=voxelActive();if(!field||!netOn||!isHost||!link?.open)return;
 sendMatchPacket(link,{t:'vox-update',gone:[...field.removed],full:true,
  damage:field.blocks.filter(b=>b.alive&&b.hp<voxelMaterials[b.type].hp).map(b=>[b.i,b.hp])});
}
function voxelTick(dt){
 const field=voxelActive();if(!field)return;
 if(riverVisual){
  riverVisual.material.uniforms.time.value=gt_;
  riverView(run&&!P.dead&&C.position.y<riverSurface&&riverGround(C.position.x,C.position.z)<riverSurface);
 }
 field.navAt-=dt;
 if(field.dirty&&field.navAt<=0){field.dirty=false;field.navAt=.26;navBuild()}
 if(!field.chips.length){field.debris.count=0;return}
 const {chips,pose,tint,debris}=field;
 for(let i=chips.length-1;i>=0;i--){
  chips[i].t-=dt;if(chips[i].t<=0)chips.splice(i,1);
 }
 for(const [i,c] of chips.entries()){
  c.vy-=17*dt;c.x+=c.vx*dt;c.y+=c.vy*dt;c.z+=c.vz*dt;
  if(c.y<.13){c.y=.13;c.vy=Math.abs(c.vy)*.21;c.vx*=.72;c.vz*=.72}
  pose.position.set(c.x,c.y,c.z);pose.rotation.set(c.t*c.spin,c.t*c.spin*.74,c.t*c.spin*1.25);
  pose.scale.setScalar(c.scale*Math.min(1,c.t*5));pose.updateMatrix();
  debris.setMatrixAt(i,pose.matrix);debris.setColorAt(i,tint.setHex(c.color));
 }
 debris.count=chips.length;debris.instanceMatrix.needsUpdate=true;
 if(debris.instanceColor)debris.instanceColor.needsUpdate=true;
}

/* @sd-end */
;
/* @sd-source js/systems.js */
/* Rear and front mounting profiles for the physical sights. Profiles are in millimetres
   relative to the sightline. The model's mounting coordinates are supplied by its builder. */
const IRON_SIGHTS={
 AR:{rear:[[-25,11],[-17,9],[-11,-9],[11,-9],[17,9],[25,11]],front:[[-14,7],[-12,-7],[12,-7],[14,7]]},
 SMG:{rear:[[0,16],[11,12],[16,0],[11,-12],[0,-16],[-11,-12],[-16,0],[-11,12],[0,16]],front:[[-14,3],[-8,-8],[8,-8],[14,3]]},
 BR:{rear:[[-24,8],[-12,8],[-12,-8],[12,-8],[12,8],[24,8]],front:[[-18,4],[-18,-10],[18,-10],[18,4]]},
 SG:{rear:[[-15,-12],[-7,-12],[0,-5],[7,-12],[15,-12]],front:[[-10,-11],[-5,-7],[5,-7],[10,-11]]},
 MG:{rear:[[-20,6],[-10,6],[-7,-5],[7,-5],[10,6],[20,6]],front:[[-10,-10],[0,-5],[10,-10]]},
 MP:{rear:[[-16,3],[-16,-11],[16,-11],[16,3]],front:[[-12,-1],[-12,-9],[12,-9],[12,-1]]},
 VA:{rear:[[-17,-9],[-17,8],[-9,16],[9,16],[17,8],[17,-9],[9,-16],[-9,-16],[-17,-9]],front:[[-17,5],[-13,10],[-9,-8],[9,-8],[13,10],[17,5]]},
 BP:{rear:[[-24,6],[-19,-11],[19,-11],[24,6]],front:[[-15,0],[-12,-10],[0,-13],[12,-10],[15,0]]},
 KTS:{rear:[[-24,5],[-16,11],[-9,-6],[0,-12],[9,-6],[16,11],[24,5]],front:[[-13,8],[-10,-2],[0,-9],[10,-2],[13,8]]},
 RD:{rear:[[-20,-7],[-15,-17],[15,-17],[20,-7],[20,10],[13,13],[-13,13],[-20,10],[-20,-7]],front:[[-15,-6],[-9,-12],[9,-12],[15,-6]]},
 AN:{rear:[[-23,5],[-14,5],[-8,-9],[8,-9],[14,5],[23,5]],front:[[-13,1],[-8,-10],[8,-10],[13,1]]},
 HC:{rear:[[-24,8],[-12,8],[-12,-6],[12,-6],[12,8],[24,8]],front:[[-13,-3],[-7,-10],[7,-10],[13,-3]]},
 HCA:{rear:[[-25,4],[-16,8],[-11,-8],[11,-8],[16,8],[25,4]],front:[[-9,2],[-13,-11],[13,-11],[9,2]]},
 OH:{rear:[[-23,4],[-16,8],[-10,-4],[0,-13],[10,-4],[16,8],[23,4]],front:[[-11,7],[-6,-10],[6,-10],[11,7]]},
 RL:{rear:[[-16,-13],[-16,23],[-8,23],[8,23],[16,23],[16,-13],[-16,-13]],front:[[-17,6],[-12,12],[-6,-8],[6,-8],[12,12],[17,6]]},
 SN:{rear:[[-17,7],[-11,7],[-8,-7],[8,-7],[11,7],[17,7]],front:[[-11,3],[-7,-11],[7,-11],[11,3]]},
 VMP:{rear:[[-19,-8],[-19,5],[-12,14],[0,18],[12,14],[19,5],[19,-8]],front:[[-18,4],[-13,10],[-10,2],[-9,-11],[9,-11],[10,2],[13,10],[18,4]]},
 CY:{rear:[[-30,3],[-22,15],[-15,15],[-15,-12],[15,-12],[15,15],[22,15],[30,3]],front:[[-21,6],[-17,12],[-12,-11],[12,-11],[17,12],[21,6]]},
 RG:{rear:[[0,22],[15,13],[22,0],[15,-13],[0,-20],[-15,-13],[-22,0],[-15,13],[0,22]],front:[[-19,3],[-14,-12],[0,-17],[14,-12],[19,3]]},
 KEY:{rear:[[-11,-4],[-9,6],[-5,10],[5,10],[9,6],[11,-4]],front:[[-8,-5],[0,-8],[8,-5]]},
 ULT:{rear:[[-18,4],[-11,2],[-9,-8],[9,-8],[11,2],[18,4]],front:[[-12,-4],[12,-4]]},
 CT:{rear:[[-19,4],[-9,4],[-9,-6],[9,-6],[9,4],[19,4]],front:[[-8,-13],[8,-13]]},
 MVR:{rear:[[-15,-10],[-15,9],[-8,15],[8,15],[15,9],[15,-10],[8,-16],[-8,-16],[-15,-10]],front:[[-18,-2],[-14,7],[-9,-10],[9,-10],[14,7],[18,-2]]},
 TUR:{rear:[[-22,11],[-15,14],[-15,-12],[-7,-17],[7,-17],[15,-12],[15,14],[22,11]],front:[[-18,6],[-18,-5],[-12,-11],[12,-11],[18,-5],[18,6]]},
 TRB:{rear:[[-14,11],[0,17],[14,11],[14,-8],[0,-14],[-14,-8],[-14,11]],front:[[-13,7],[-9,-10],[0,-14],[9,-10],[13,7]]},
 DS:{rear:[[-14,9],[-20,2],[-14,-10],[14,-10],[20,2],[14,9]],front:[[-14,10],[-10,-10],[10,-10],[14,10]]},
 TEA:{rear:[[-25,4],[-19,12],[-13,-8],[-7,-15],[7,-15],[13,-8],[19,12],[25,4]],front:[[-18,3],[-13,14],[-9,-12],[9,-12],[13,14],[18,3]]},
 MNG:{rear:[[-26,9],[-22,-8],[-17,-15],[17,-15],[22,-8],[26,9]],front:[[-20,11],[-20,-10],[0,-15],[20,-10],[20,11]]},
 GL:{rear:[[-19,-11],[-19,21],[-12,21],[-12,-5],[12,-5],[12,21],[19,21],[19,-11]],front:[[-16,4],[-10,-6],[0,-11],[10,-6],[16,4]]},
 FT:{rear:[[-23,13],[-26,5],[-19,-10],[0,-17],[19,-10],[26,5],[23,13]],front:[[-19,1],[-14,-8],[-7,-12],[7,-12],[14,-8],[19,1]]}
};

function mkSights(g,key,{yt,yb,yf,zr,zf,xt=0}){
 const profile=IRON_SIGHTS[key];
 if(!profile)return;
 const palette=mkSights.palette||(mkSights.palette={
  steel:new THREE.MeshLambertMaterial({color:0x283239}),
  trim:new THREE.MeshLambertMaterial({color:0x535c62})
 });
 const mount=new THREE.Group();
 mount.name=key+' iron sights';mount.position.x=xt;mount.userData.ironSights=key;g.add(mount);
 const place=(geo,x,y,z,m,rz=0)=>{
  const part=new THREE.Mesh(geo,m);part.position.set(x,y,z);part.rotation.z=rz;
  part.userData.sightPart=true;
  mount.add(part);return part;
 };
 const box=(w,h,d,x,y,z,m=palette.steel,rz=0)=>{
  const part=place(bg,x,y,z,m,rz);part.userData.lxB=1;part.scale.set(w,h,d);
 };
 const trace=(points,z,thickness,depth)=>{
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i],dx=(u-x)*.001,dy=(v-y)*.001;
   box(Math.hypot(dx,dy)+thickness*.7,thickness,depth,(x+u)*.0005,yt+(y+v)*.0005,z,palette.steel,Math.atan2(dy,dx));
  }
 };
 const base=(points,z,y,width)=>{
  const top=yt+Math.min(...points.map(p=>p[1]))*.001;
  box(width,.008,.021,0,y+.003,z,palette.trim);
  if(top>y+.006)box(.013,top-y,.013,0,(top+y)/2,z);
 };
 base(profile.rear,zr,yb,.041);base(profile.front,zf,yf,.028);
 trace(profile.rear,zr,key==='SG'?.003:.0045,.012);
 trace(profile.front,zf,.0036,.011);
 if(key==='RL'||key==='GL')for(const offset of [.015,.007,-.007])for(const side of [-1,1])box(.006,.002,.013,side*.013,yt+offset,zr,palette.trim);
 const h=Math.max(.009,yt-yf-.004);
 box(.0045,h,.007,0,yt-h/2-.002,zf);
 g.userData.sight={xt,yt,zr};
}

/* ######## systems.js ######## */
/* ===================== juice.js ===================== */
/* ---------- juice: particles, shake, sounds, medals, best scores ---------- */
var pts=[],mc={},sw={x:0,y:0},muz=new THREE.PointLight(0xffc060,0,12);muz.position.set(.2,-.15,-1);C.add(muz);
const burstCapacity=320,burstPool=[],burstMatrix=new THREE.Matrix4(),burstMaterials=new Map();
const burstMesh=R.capabilities.isWebGL2||R.extensions.has('ANGLE_instanced_arrays')?
 new THREE.InstancedMesh(bg,new THREE.MeshBasicMaterial({color:0xffffff}),burstCapacity):null;
if(burstMesh){
 burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 burstMesh.setColorAt(0,new THREE.Color(0xffffff));
 burstMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
 burstMesh.count=0;burstMesh.visible=false;burstMesh.frustumCulled=false;S.add(burstMesh);
}
var shake=0,flashL=0,fk=0,streak=0,lastKillT=-9;
function burst(p,n,col,sp,life,sz){
 if(pts.length>=burstCapacity||n<=0)return;
 const color=mc[col]||(mc[col]=new THREE.Color(col));
 for(let i=0;i<n&&pts.length<burstCapacity;i++){
  const part=burstPool.pop()||{p:V(),v:V()};
  part.p.copy(p);part.s=sz*(.5+Math.random());
  part.v.set(Math.random()-.5,Math.random()*.9+.1,Math.random()-.5).normalize().multiplyScalar(sp*(.3+Math.random()));
  part.l=part.life=life;part.color=color;
  if(burstMesh){
   burstMesh.setMatrixAt(pts.length,burstMatrix.makeScale(part.s,part.s,part.s).setPosition(part.p));
   burstMesh.setColorAt(pts.length,color);
  }else{
   if(!burstMaterials.has(color))burstMaterials.set(color,new THREE.MeshBasicMaterial({color}));
   const mesh=part.mesh||(part.mesh=new THREE.Mesh(bg));
   mesh.material=burstMaterials.get(color);mesh.position.copy(part.p);mesh.scale.setScalar(part.s);S.add(mesh);
  }
  pts.push(part);
 }
 if(burstMesh){
  burstMesh.count=pts.length;burstMesh.visible=true;
  burstMesh.instanceMatrix.needsUpdate=true;burstMesh.instanceColor.needsUpdate=true;
 }
}
function noise(d,f,v){try{ac=ac||new AudioContext();const n=ac.sampleRate*d,b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);const s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();s.buffer=b;fl.type='lowpass';fl.frequency.value=f;g.gain.value=v*vol;s.connect(fl).connect(g).connect(PlayerAudio.output(ac));s.start()}catch(e){}}
/* every weapon has its own synthesized shot: n = noise layers [dur, filter, freq, vol, delay, Q, decay], o = tone layers [wave, f0, f1, dur, vol, delay] */
var GS={
 AR:{n:[[.09,'lowpass',4200,.32],[.03,'highpass',3000,.2]],o:[['square',230,90,.07,.1]]},
 MVR:{n:[[.2,'lowpass',2300,.5,0,.7,1.3],[.04,'highpass',2600,.28],[.34,'lowpass',700,.22,.05,.7,2.4]],o:[['sawtooth',150,42,.17,.24],['sine',80,32,.2,.3]]},
 SMG:{n:[[.05,'lowpass',6500,.22],[.02,'highpass',4500,.14]],o:[['triangle',420,200,.04,.1]]},
 BR:{n:[[.14,'lowpass',3000,.42],[.03,'highpass',2400,.3],[.2,'bandpass',900,.16,.04]],o:[['square',140,48,.13,.16],['sine',70,30,.15,.2]]},
 SG:{n:[[.3,'lowpass',1500,.62,0,.7,1.2],[.14,'bandpass',2600,.3,.03],[.35,'lowpass',500,.25,.06,.7,2.2]],o:[['sine',75,32,.28,.34]]},
 MG:{n:[[.22,'lowpass',3800,.5],[.03,'highpass',3200,.35],[.45,'lowpass',900,.22,.05,.7,2.5]],o:[['sine',120,38,.25,.3],['triangle',900,300,.05,.1]]},
 MP:{n:[[.04,'lowpass',5200,.2],[.02,'bandpass',3500,.18,0,3]],o:[['sawtooth',560,250,.04,.12]]},
 SN:{n:[[.07,'highpass',2800,.42],[.7,'lowpass',650,.34,.02,.7,2.8],[.2,'bandpass',1800,.22,.12,1.2,2]],o:[['sine',95,28,.4,.34],['square',1400,300,.04,.1]]},
 RL:{n:[[.7,'lowpass',500,.55,0,.7,1.1],[.5,'bandpass',1300,.2,.1,.8,1.8]],o:[['sawtooth',110,34,.5,.2],['sine',55,26,.45,.3]]},
 VMP:{n:[[.055,'lowpass',2300,.26],[.02,'highpass',5200,.1]],o:[['triangle',320,120,.05,.12],['sine',900,500,.02,.03]]},
 CY:{n:[[.13,'lowpass',2300,.42],[.03,'highpass',2000,.22],[.18,'lowpass',600,.2,.03,.7,2]],o:[['square',105,55,.1,.18],['sine',60,30,.12,.2]]},
 CT:{n:[[.1,'lowpass',4800,.4],[.025,'highpass',3600,.3],[.18,'bandpass',1100,.14,.03]],o:[['square',210,75,.09,.14],['triangle',1600,600,.02,.06,.01]]},
 SW:{n:[[.085,'bandpass',3080,.49],[.16,'lowpass',790,.21,.01]],o:[['triangle',155,57,.11,.1]]},
 LT:{n:[[.057,'bandpass',4200,.45],[.081,'highpass',1190,.19,.009]],o:[['sine',144,86,.066,.08]]},
 PD:{n:[[.14,'lowpass',1450,.62],[.045,'bandpass',2420,.26],[.16,'highpass',1330,.15,.088]],o:[['triangle',133,36,.17,.2]]},
 VA:{n:[[.09,'bandpass',3350,.43],[.18,'lowpass',870,.23,.018]],o:[['triangle',188,63,.13,.12]]},
 BP:{n:[[.28,'lowpass',1300,.63],[.09,'bandpass',2300,.31],[.06,'bandpass',1250,.12,.29],[.035,'highpass',2200,.12,.45]],o:[['sine',69,29,.25,.33]]},
 KTS:{n:[[.19,'lowpass',1880,.6],[.065,'bandpass',2950,.29],[.03,'bandpass',1650,.14,.1]],o:[['sine',91,41,.17,.23]]},
 RD:{n:[[.08,'bandpass',2500,.34],[.035,'highpass',4050,.2]],o:[['triangle',265,118,.062,.12]]},
 HC:{n:[[.2,'lowpass',2100,.57],[.035,'highpass',4050,.32],[.22,'lowpass',615,.16,.045]],o:[['sawtooth',147,42,.13,.18]]},
 HCA:{
  n:[[.019,'highpass',2860,.54,0,.8,2.7],[.16,'lowpass',1270,.61,0,.82,1.9],
   [.19,'bandpass',440,.205,.019,1.0,2.4],[.045,'bandpass',2440,.125,.039,1.8,3],
   [.28,'lowpass',590,.11,.055,.72,2.5]],
  o:[['triangle',285,88,.113,.21,.001],['sine',142,44,.185,.30,.002],['triangle',1530,550,.039,.063,.042]]
 },
 OH:{n:[[.045,'highpass',3500,.51],[.33,'lowpass',695,.37,.025],[.17,'bandpass',1850,.2,.045]],o:[['sine',105,32,.21,.27]]},
 MNG:{n:[[.05,'lowpass',5000,.2],[.02,'highpass',3000,.12]],o:[['square',300,160,.04,.08]]},
 GL:{n:[[.25,'lowpass',900,.4],[.1,'bandpass',1800,.2,.03]],o:[['sine',100,40,.25,.3],['square',200,60,.1,.1]]},
 FT:{n:[[.25,'bandpass',1400,.3,0,.5,.6],[.2,'lowpass',500,.25]],o:[['sawtooth',90,60,.2,.08]]}};
const shotNoiseEnvelopes=new Map();
function snd(p,a,context,output,master=vol){try{const audio=context||(ac??=new AudioContext()),bus=output||PlayerAudio.output(audio);const t=audio.currentTime,v=(a==null?1:a)*master;
 for(const n of p.n||[]){
  const len=Math.max(8,audio.sampleRate*n[0]|0),ex=n[6]||1.6,key=len+'/'+ex;
  let envelope=shotNoiseEnvelopes.get(key);
  if(!envelope){
   envelope=new Float32Array(len);
   for(let i=0;i<len;i++)envelope[i]=Math.pow(1-i/len,ex);
   if(shotNoiseEnvelopes.size>=128)shotNoiseEnvelopes.delete(shotNoiseEnvelopes.keys().next().value);
   shotNoiseEnvelopes.set(key,envelope);
  }
  const b=audio.createBuffer(1,len,audio.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*envelope[i];
  const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();s.buffer=b;f.type=n[1];f.frequency.value=n[2];f.Q.value=n[5]||.7;g.gain.value=n[3]*v;s.connect(f).connect(g).connect(bus);s.start(t+(n[4]||0))}
 for(const o of p.o||[]){const os=audio.createOscillator(),g=audio.createGain(),dl=o[5]||0;os.type=o[0];os.frequency.setValueAtTime(o[1],t+dl);os.frequency.exponentialRampToValueAtTime(Math.max(20,o[2]),t+dl+o[3]);g.gain.setValueAtTime(o[4]*v,t+dl);g.gain.exponentialRampToValueAtTime(.0001,t+dl+o[3]);os.connect(g).connect(bus);os.start(t+dl);os.stop(t+dl+o[3]+.03)}}catch(e){}}
/* Arena ambience shares the match audio context and the player's ambience volume. */
const arenaSoundscapes={
 Derby:[['bandpass',470,.21],['lowpass',118,.17]],
 Switchyard:[['lowpass',230,.23],['bandpass',850,.086]],
 Crash:[['lowpass',390,.31],['bandpass',1070,.135]],
 'Dry Dock':[['lowpass',300,.25],['bandpass',1080,.16]],
 'Classic Crossroads':[['lowpass',260,.18],['bandpass',840,.085]],
 Boomtown:[['lowpass',245,.22],['bandpass',520,.13]],
 Rust:[['lowpass',180,.25],['bandpass',660,.105]],
 Decay:[['lowpass',210,.20],['bandpass',1150,.078]],
 'Selenic Outpost':[['lowpass',96,.098],['bandpass',431,.023]],
 Shardworks:[['lowpass',300,.22],['bandpass',1320,.13]],
 'Hollow Estate':[['lowpass',210,.17],['bandpass',600,.092]],
 London:[['lowpass',135,.27],['bandpass',330,.12]],
 [ROOM_CHALLENGE]:[['lowpass',155,.23],['bandpass',450,.10]],
 [JUPITER_MAP]:[['lowpass',110,.31],['bandpass',640,.12]],
 Suburbia:[['lowpass',290,.17],['bandpass',1150,.078]],
 Canyon:[['lowpass',350,.31],['bandpass',790,.095]],
 Pillars:[['lowpass',290,.25],['bandpass',900,.081]],
 Blockfort:[['lowpass',240,.22],['bandpass',760,.077]]
};
const arenaAir={
 context:null,loop:null,noise:null,crowd:null,cheer:null,nextSpur:0,lastCheer:-Infinity,activeCheer:null,pendingCheer:null
};
function arenaAirContext(){
 ac??=new AudioContext();
 if(arenaAir.context!==ac){
  arenaAir.context=ac;arenaAir.noise=arenaAir.crowd=arenaAir.cheer=null;
 }
 return ac;
}
function arenaAirNoise(context){
 if(arenaAir.noise)return arenaAir.noise;
 const rate=16000,buffer=context.createBuffer(2,rate*8,rate);
 for(let side=0;side<2;side++){
  const samples=buffer.getChannelData(side);
  let rumble=0;
  for(let i=0;i<samples.length;i++){
   const time=i/rate,air=Math.random()*2-1;
   rumble=rumble*.963+air*.037;
   samples[i]=(air*.44+rumble*1.8)*(.62+.19*Math.sin(time*Math.PI*.5)+.13*Math.sin(time*Math.PI*1.25+side));
  }
 }
 return arenaAir.noise=buffer;
}
function synthesizeArenaCrowd(cheering){
 const rate=16000,duration=cheering?3.3:8,length=rate*duration;
 const channels=[new Float32Array(length),new Float32Array(length)];
 for(let side=0;side<2;side++){
  const samples=channels[side];
  for(let voice=0;voice<(cheering?112:105);voice++){
   const start=cheering?Math.random()**1.9*1.85:Math.random()*duration;
   const lengthSeconds=.28+Math.random()*(cheering?1.12:.7);
   const pitch=cheering?175+Math.random()*380:106+Math.random()*195;
   const formant=480+Math.random()*480,upper=1130+Math.random()*850;
   const first=Math.max(1,Math.round(formant/pitch)),second=Math.max(first+1,Math.round(upper/pitch));
   const frequencyWobble=2+Math.random()*4,phaseOffset=Math.random()*6.28;
   const gain=(cheering?.035:.026)*(.45+Math.random()*.55);
   let phase=phaseOffset;
   for(let j=0;j<lengthSeconds*rate;j++){
    const progress=j/(lengthSeconds*rate),t=j/rate;
    const frequency=pitch*(1+.22*Math.sin(Math.PI*progress)-.16*progress+.032*Math.sin(t*frequencyWobble*6.28));
    phase+=frequency*6.283185/rate;
    const amplitude=Math.min(1,progress*11)*(1-progress)**1.5*gain,idx=(Math.floor(start*rate)+j)%length;
    samples[idx]+=amplitude*(.52*Math.sin(phase)+.48*Math.sin(phase*first)+.23*Math.sin(phase*(first+1))+.18*Math.sin(phase*second)+(Math.random()-.5)*.28);
   }
  }
  if(cheering)for(let clap=0;clap<185;clap++){
   const start=Math.floor((.18+Math.random()*2.78)*rate),gain=.012+Math.random()*.032;
   for(let i=0;i<640&&start+i<length;i++)samples[start+i]+=(Math.random()*2-1)*gain*(1-i/640)**3;
  }
 }
 return {rate,channels};
}
const arenaCrowdSamples=new Map();
let arenaCrowdWorker;
function prepareArenaCrowd(){
 if(arenaCrowdWorker!==undefined||arenaCrowdSamples.size===2)return;
 arenaCrowdWorker=null;
 let url;
 try{
  const source=`${synthesizeArenaCrowd.toString()}\nfor(const cheering of [false,true]){
   const result=synthesizeArenaCrowd(cheering);
   postMessage({cheering,...result},result.channels.map(channel=>channel.buffer));
  }`;
  url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const worker=new Worker(url);
  arenaCrowdWorker=worker;
  const stop=()=>{worker.terminate();URL.revokeObjectURL(url);arenaCrowdWorker=null};
  worker.onmessage=({data})=>{arenaCrowdSamples.set(data.cheering,data);if(arenaCrowdSamples.size===2)stop()};
  worker.onerror=stop;
 }catch{if(url)URL.revokeObjectURL(url)}
}
function arenaCrowdBuffer(context,cheering){
 const key=cheering?'cheer':'crowd';
 if(arenaAir[key])return arenaAir[key];
 prepareArenaCrowd();
 let samples=arenaCrowdSamples.get(cheering);
 if(!samples){
  if(arenaCrowdWorker)return null;
  samples=synthesizeArenaCrowd(cheering);arenaCrowdSamples.set(cheering,samples);
 }
 const {channels,rate}=samples,buffer=context.createBuffer(channels.length,channels[0].length,rate);
 channels.forEach((channel,i)=>buffer.copyToChannel(channel,i));
 return arenaAir[key]=buffer;
}
function stopArenaAmbience(keepObjectiveAudio=false){
 const loop=arenaAir.loop;
 if(loop){
  const time=loop.context.currentTime;
  loop.gain.gain.setTargetAtTime(0,time,.045);
  for(const node of loop.sources)node.stop(time+.21);
  arenaAir.loop=null;
 }
 if(!keepObjectiveAudio){
  arenaAir.pendingCheer=null;
  if(arenaAir.activeCheer){arenaAir.activeCheer.stop();arenaAir.activeCheer=null}
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopArenaAmbience()});
const crashAircraft=[
 {x:-5.25,z:-3,accent:0x246b8a,trim:0x72c2d0,number:'07'},
 {x:5.25,z:3,accent:0xa23b23,trim:0xe8a14d,number:'19'}
];
const crashBreaches=[[-15,-7],[-2,7]];
const crashCrossings=[[-13,-9],[1,5]];
const crashWindowTear=[-22,-16];
const crashRoof=4.8;
const crashRoofCrossing=[-7,-3];

const crashCockpitDeck=[
 [-32.55,-30.8,2.78],[-30.8,-28.7,3.38],[-28.7,-26,4.16]
];
const crashWindowRibbon={bottom:1.45,top:2.85,center:2.08,height:.51,halfWidth:.35};
const suburbiaDoors=[
 {side:-1,a:-24,b:-20},{side:1,a:-18,b:-14},
 {side:-1,a:3,b:7},{side:1,a:17.8,b:21.5}
];
function suburbiaDoorGap(plane,side,z,pad=0){
 return Boolean(plane.grounded&&suburbiaDoors.some(door=>door.side===side&&z>=door.a-pad&&z<=door.b+pad));
}
function suburbiaDoorRamps(jet){
 return suburbiaDoors.map(({side,a,b})=>{
  const root=new THREE.Group(),edge=side*1.52;
  root.position.set(side*4.59,.17,(a+b)*.5);
  const dark=0x6c6b5f,trim=0xada393,end=(b-a)*.43;
  const mesh=crashPanelMesh(root,[[0,0,-end],[edge,-.38,-end*.76],[edge,-.38,end*.83],[0,0,end]],
   [[0,1,2,dark],[0,2,3,trim]]);
  mesh.userData.wreckSurface=true;jet.add(root);
  return {root,side};
 });
}
function crashSideSections(plane,side){
 const holes=side===-Math.sign(plane.x)?crashBreaches.map(([a,b])=>[a-plane.z,b-plane.z]):[crashWindowTear];
 if(plane.grounded)for(const {side:owner,a,b} of suburbiaDoors)if(owner===side)holes.push([a,b]);
 const sections=[];let from=-26;
 for(const [a,b] of holes.sort((a,b)=>a[0]-b[0])){
  if(a>from)sections.push([from,a]);
  from=Math.max(from,b);
 }
 if(from<26)sections.push([from,26]);
 return sections;
}
function crashWindowCells(a,b){
 const count=Math.max(1,Math.round((b-a)/1.28));
 return Array.from({length:count},(_,i)=>{
  const start=a+(b-a)*i/count,end=a+(b-a)*(i+1)/count;
  return {start,end,z:(start+end)/2,glazed:end-start>=1.04};
 });
}
const crashCabinDoors=plane=>[
 {z:-25.8,center:0,width:2.28,label:'FLIGHT DECK'},
 {z:-16.55,center:-.36,width:3.2,label:'BUSINESS'},
 {z:plane.x<0?-12.65:-10.15,center:0,width:3.32,label:'ECONOMY'},
 {z:17.65,center:0,width:3.48,label:'REAR SERVICE'}
];
function crashCabinParts(plane){
 const inward=-Math.sign(plane.x),parts=[];
 const add=(x,z,w,d,y0,h,kind)=>parts.push({x,z,w,d,y0,h,kind});
 const section=(x,a,b,w,y0,h,kind)=>add(x,(a+b)/2,w,b-a,y0,h,kind);
 const crossing=(z,d)=>crashCrossings.some(([a,b])=>z+plane.z+d/2>a-.39&&z+plane.z-d/2<b+.39);
 section(0,-26,26,9.4,-.34,0,'floor');
 for(const [a,b,half] of crashCockpitDeck){
  section(0,a,b,2*half,-.3,0,'floor');
  for(const side of [-1,1])section(side*half,a,b,.24,0,1.37,'sill');
 }
 for(const side of [-1,1])section(side*4.18,-28.72,-25.98,.25,1.35,4.58,'windowFrame');
 section(0,-28.73,-25.02,7.4,4.22,4.69,'windowFrame');
 add(0,-32.42,5.51,.31,0,1.72,'instrument');
 add(0,-30.7,.61,1.65,0,.89,'pedestal');
 for(const side of [-1,1])add(side*1.34,-30.04,.96,.98,0,1.35,'pilot');
 for(const side of [-1,1]){
  const {bottom,top,center,height,halfWidth}=crashWindowRibbon;
  for(const [a,b] of crashSideSections(plane,side)){
   section(side*4.63,a,b,.27,0,bottom,'wall');
   section(side*4.63,a,b,.27,top,4.22,'wall');
   section(side*4.64,a,b,.27,bottom,center-height,'windowFrame');
   section(side*4.64,a,b,.27,center+height,top,'windowFrame');
   for(const {start,end,z,glazed} of crashWindowCells(a,b)){
    if(glazed){
     section(side*4.64,start,z-halfWidth,.27,center-height,center+height,'windowFrame');
     section(side*4.64,z+halfWidth,end,.27,center-height,center+height,'windowFrame');
    }else section(side*4.64,start,end,.27,center-height,center+height,'windowFrame');
   }
  }
  if(side!==inward){
   const [a,b]=crashWindowTear,edges=[a,...(plane.grounded?suburbiaDoors.flatMap(door=>door.side===side?[door.a,door.b].filter(z=>z>a&&z<b):[]):[]),b].sort((a,b)=>a-b);
   for(let i=1;i<edges.length;i++){
    const start=edges[i-1],end=edges[i];
    if(suburbiaDoorGap(plane,side,(start+end)/2))continue;
    section(side*4.63,start,end,.27,0,1.48,'wall');
    section(side*4.63,start,end,.27,3.06,4.22,'wall');
   }
  }
  section(side*3.78,-25,25,.23,4.07,4.75,'shoulder');
 }
 add(0,25.85,9.2,.29,0,4.18,'bulkhead');
 for(const {z,center,width} of crashCabinDoors(plane)){
  if(crossing(z,.32))continue;
  const left=center-width/2,right=center+width/2;
  add((-4.6+left)/2,z,left+4.6,.26,0,4.2,'divider');
  add((4.6+right)/2,z,4.6-right,.26,0,4.2,'divider');
  add(center,z,width,.26,2.82,4.2,'header');
 }
 for(const [a,b] of [[-25,3.3],[17,25]])section(0,a,b,7.7,4.55,crashRoof,'roof');
 for(const side of [-1,1])section(side*2.66,3.3,17,2.38,4.55,crashRoof,'roof');
 for(let step=1;step<=20;step++){
  const z=17-step*.66;
  add(0,z,2.85,.67,step*.24-.24,step*.24,'step');
 }
 for(const side of [-1,1]){
  for(const z of [-23.25,-20.65,-18.05]){
   if(!suburbiaDoorGap(plane,side,z,.8))add(side*2.8,z,1.64,1.13,0,1.5,'suite');
  }
  for(const z of [-8.25,-6.15,-4.05,-1.95,.15,2.25,5,7.25,9.5]){
   if(!suburbiaDoorGap(plane,side,z,.65)&&(side!==inward||z<3.3&&!crossing(z,1.0)))add(side*3.05,z,2.22,1.0,0,1.33,'seat');
  }
  if(!suburbiaDoorGap(plane,side,-13.62,1.15)&&(side!==inward||!crossing(-13.62,2.24)))add(side*3.9,-13.62,1.21,2.24,0,side===inward?1.29:2.65,'galley');
  if(!suburbiaDoorGap(plane,side,15.6,1.2))add(side*4.03,15.6,1.07,2.34,0,2.55,side===inward?'galley':'lavatory');
 }
 for(const [x,z,w,d] of [[-2.86,19.75,1.9,2.1],[2.86,21.34,1.9,2.65],[-2.88,23,1.95,2.3]]){
  if(!suburbiaDoorGap(plane,Math.sign(x),z,d/2+.4))add(x,z,w,d,0,2.06,'cargo');
 }
 return parts;
}
function crashBox(x,z,w,d,y0,h,kind){return {x,z,w,d,y0,h,kind}}
const crashDeckBridges=[
 ...crashCrossings.map(([a,b])=>crashBox(0,(a+b)/2,1.24,b-a,-.28,0,'bridge')),
 crashBox(0,(crashRoofCrossing[0]+crashRoofCrossing[1])/2,2.8,crashRoofCrossing[1]-crashRoofCrossing[0],4.5,crashRoof,'bridge')
];
function crashDeckInside(x,z){
 return crashAircraft.some(plane=>{
  const px=Math.abs(x-plane.x),pz=z-plane.z;
  return px<=4.7&&Math.abs(pz)<=26||crashCockpitDeck.some(([a,b,half])=>pz>=a&&pz<=b&&px<=half);
 })||
  Math.abs(x)<=.62&&crashCrossings.some(([a,b])=>z>=a&&z<=b);
}
function crashDeckBoxes(){
 const boxes=[];
 const push=({x,z,w,d,h,y0,kind},dx,dz)=>{
  if(kind==='floor'||kind==='bridge'&&h===0)return;
  boxes.push([x+dx,z+dz,w,d,h,y0,0,'invisible']);
 };
 for(const plane of crashAircraft)for(const part of crashCabinParts(plane))push(part,plane.x,plane.z);
 for(const part of crashDeckBridges)push(part,0,0);
 return boxes;
}
function crashDeckRay(origin,dir,max){
 if(dir.y===0)return max;
 const distance=-origin.y/dir.y;
 return distance>=0&&distance<max&&crashDeckInside(origin.x+dir.x*distance,origin.z+dir.z*distance)?distance:max;
}
MAPS.Crash={
 d:'Fight through passenger cabins, open flight decks and torn crossings on two plummeting airliners.',
 H:43,open:1,navGround:true,inside:crashDeckInside,fallLimit:-13,viewDistance:1800,headroom:crashCockpitHeadroom,
 groundHeight:(x,z)=>crashDeckInside(x,z)?0:-40,groundRay:crashDeckRay,
 groundGeometry:()=>new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([],3)),
 gt:'metal',sky:0xa5d5ef,gr:0x6d737c,bc:0x87919c,
 fogColor:0xa9cee1,fogN:85,fogF:1600,hemiC:0xe1f3ff,hemiG:0x798584,hemi:.98,sunC:0xfff1d1,sunI:.84,
 b:crashDeckBoxes,post:buildCrashArena,fb:[[-5.25,-24],[5.25,27]],zn:[[-5.25,-20],[0,-11],[5.25,24]]
};

function crashRandom(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function crashBoxes(root){
 const batches=new Map(),pose=new THREE.Object3D(),color=new THREE.Color();
 const add=(x,y,z,w,h,d,paint,rx=0,ry=0,rz=0,light=false)=>{
  const instances=batches.get(light)||[];
  if(!batches.has(light))batches.set(light,instances);
  pose.position.set(x,y,z);pose.rotation.set(rx,ry,rz);pose.scale.set(w,h,d);pose.updateMatrix();
  instances.push([pose.matrix.clone(),paint]);
 };
 return {add,finish(){
  for(const [light,instances] of batches){
   const material=light?new THREE.MeshBasicMaterial({color:0xffffff}):
    new THREE.MeshLambertMaterial({color:0xffffff});
   const mesh=new THREE.InstancedMesh(bg,material,instances.length);
   instances.forEach(([matrix,paint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setHex(paint).multiplyScalar(light?1:.76))});
   mesh.userData.mapResources=[];root.add(mesh);
  }
 }};
}
function crashVolumeBox(add,part,color){
 const {x,z,w,d,h,y0}=part;
 add(x,(h+y0)/2,z,w,h-y0,d,color);
}
function crashPanelMesh(root,points,faces,opacity=1){
 const vertices=[],colors=[],color=new THREE.Color();
 for(const [a,b,c,paint] of faces){
  color.setHex(paint).multiplyScalar(.78);
  for(const i of [a,b,c]){vertices.push(...points[i]);colors.push(color.r,color.g,color.b)}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,opacity,transparent:opacity<1,depthWrite:opacity===1}));
 mesh.userData.mapResources=[];root.add(mesh);return mesh;
}
function crashCanopyBoxes([a,b,c,d]){
 const sample=(u,v)=>a.map((p,i)=>(p+(b[i]-p)*u)*(1-v)+(d[i]+(c[i]-d[i])*u)*v);
 const boxes=[];
 // Small overlapping boxes keep the sloping visor solid without boxing in the flight deck.
 for(let x=0;x<4;x++)for(let z=0;z<4;z++){
  const pts=[sample(x/4,z/4),sample((x+1)/4,z/4),sample(x/4,(z+1)/4),sample((x+1)/4,(z+1)/4)];
  const low=i=>Math.min(...pts.map(p=>p[i]))-.038,high=i=>Math.max(...pts.map(p=>p[i]))+.038;
  boxes.push({x0:low(0),x1:high(0),y0:low(1),h:high(1),z0:low(2),z1:high(2)});
 }
 return boxes;
}

function crashPassengerWindows(jet,plane,side,panes){
 const {bottom,top,center,height,halfWidth}=crashWindowRibbon;
 const points=[],faces=[],count=16,lining=0xb5c1bd,seal=0x455760;
 const outerX=y=>4.81+(y-bottom)*.03/(top-bottom);
 const at=(x,y,z)=>[side*x,y,z];
 const ring=(x,z,w,h)=>Array.from({length:count},(_,i)=>{
  const angle=i*Math.PI*2/count,y=center+h*Math.sin(angle);
  return at(typeof x==='function'?x(y):x,y,z+w*Math.cos(angle));
 });
 function band(from,to,color){
  const start=points.length;
  points.push(...from,...to);
  for(let i=0;i<count;i++){
   const a=start+i,b=start+(i+1)%count;
   faces.push([a,b,a+count,color],[b,b+count,a+count,color]);
  }
 }
 for(const [a,b] of crashSideSections(plane,side))for(const {start,end,z,glazed} of crashWindowCells(a,b)){
  const rectangular=(x)=>Array.from({length:count},(_,i)=>{
   const angle=i*Math.PI*2/count,dy=Math.sin(angle),dz=Math.cos(angle);
   const edgeY=dy>=0?top:bottom,edgeZ=dz>=0?end:start,corner=i%4===2;
   const t=Math.min(Math.abs(edgeY-center)/Math.max(.00001,Math.abs(dy)),(end-start)/2/Math.max(.00001,Math.abs(dz)));
   const y=corner?edgeY:center+t*dy;
   return at(typeof x==='function'?x(y):x,y,corner?edgeZ:z+dz*t);
  });
  if(!glazed){
   for(const [x,color] of [[outerX,plane.accent],[4.57,lining]]){
    const edge=rectangular(x),p=points.length;points.push(...edge);
    for(let i=1;i<count-1;i++)faces.push([p,p+i,p+i+1,color]);
   }
   continue;
  }
  const outside=ring(outerX,z,halfWidth+.075,height+.065),rim=ring(outerX,z,halfWidth,height);
  const inside=ring(4.57,z,halfWidth+.055,height+.038),glass=ring(4.72,z,halfWidth,height);
  band(rectangular(outerX),outside,plane.accent);band(outside,rim,0x97abae);band(rim,glass,seal);
  band(rectangular(4.57),inside,lining);band(inside,glass,0x7d9397);
  const x=side*4.72;
  panes.push({outline:glass,boxes:[{x0:x-.15,x1:x+.15,z0:z-halfWidth,z1:z+halfWidth,y0:center-height,h:center+height}],color:0x83aebd});
 }
 crashPanelMesh(jet,points,faces);
}

function crashGlassLayer(jet,panes){
 const points=[],faces=[],lines=[];
 for(const pane of panes){
  const {outline,color}=pane,first=points.length,n=outline.length;
  points.push(...outline);
  pane.first=faces.length*9;
  for(let i=1;i<n-1;i++)faces.push([first,first+i,first+i+1,color]);
  pane.end=faces.length*9;
  const c=outline.reduce((sum,p)=>sum.map((v,i)=>v+p[i]/n),[0,0,0]);
  const normal=V(...outline[1]).sub(V(...outline[0])).cross(V(...outline[2]).sub(V(...outline[0]))).normalize();
  const rays=outline.filter((_,i)=>n===4||i%3===0);
  const marks=[];
  for(const sign of [-1,1]){
   const shift=normal.clone().multiplyScalar(sign*.012);
   const at=(p,t)=>p.map((v,i)=>c[i]+(v-c[i])*t+shift.getComponent(i));
   for(let i=0;i<rays.length;i++){
    const next=rays[(i+1)%rays.length],edge=rays[i];
    const mid=at(edge,i%2?.51:.42),other=at(next,i%2?.42:.51);
    marks.push(...at(edge,0),...mid,...mid,...at(edge,.98),...mid,...other);
   }
  }
  pane.crackAt=lines.length;pane.crack=marks;pane.state=0;pane.center=c;
  lines.push(...new Array(marks.length).fill(0));
 }
 crashPanelMesh(jet,points,faces,.42);
 const surface=jet.children[jet.children.length-1];
 surface.renderOrder=3;
 const cracks=new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),
  new THREE.LineBasicMaterial({color:0xd5edf0,transparent:true,opacity:.92,depthWrite:false}));
 cracks.renderOrder=4;cracks.frustumCulled=false;cracks.userData.mapResources=[];jet.add(cracks);
 return {panes,positions:surface.geometry.attributes.position,cracks:cracks.geometry.attributes.position};
}
function crashCockpitHeadroom(o,rise){
 const aircraft=crashAircraft.find(plane=>Math.abs(o.x-plane.x)<4.3&&o.z-plane.z>-34&&o.z-plane.z<-25.02);
 return aircraft?castW(V(o.x,o.y+1.79,o.z),V(0,1,0),rise):rise;
}
function crashGlassHit(o,d,dist){
 const cell=collisionCells.get(collisionKey(o.x+d.x*dist,o.z+d.z*dist))||emptyCollisionCell;
 for(const box of cell)if(box.crashPane!=null&&!box.collisionRemoved&&Math.abs(rb(o,d,box)-dist)<.001)return box.crashPane;
 return null;
}
function crashGlassChange(glass,updates,quiet=false){
 const dead=new Set(),positions=new Set(),cracks=new Set();
 for(const [id,stage] of updates){
  const pane=glass[id];
  if(!pane||pane.state>=stage)continue;
  const {layer,center}=pane;
  pane.state=stage;
  if(stage===2){
   layer.positions.array.fill(0,pane.first,pane.end);positions.add(layer.positions);
   layer.cracks.array.fill(0,pane.crackAt,pane.crackAt+pane.crack.length);
   for(const box of pane.worldBoxes)dead.add(box);
  }else layer.cracks.array.set(pane.crack,pane.crackAt);
  cracks.add(layer.cracks);
  if(!quiet){
   const hit=V(...center).add(pane.jet.position);
   burst(hit,stage===2?14:4,0xbfe5ec,stage===2?5.5:2.5,.46,.065);
   noise(stage===2?.21:.065,stage===2?5150:3850,stage===2?.084:.038);
  }
 }
 if(dead.size)removeCollisionBoxes(dead);
 for(const attr of [...positions,...cracks])attr.needsUpdate=true;
}
function crashGlassShot(ids){
 const glass=mapG?.userData.crash?.glass;
 if(!glass||!ids?.size)return;
 if(netOn&&!isHost){
  netSend({t:'crash-glass-hit',panes:[...ids].slice(0,16)});
  return;
 }
 const updates=[...ids].flatMap(id=>glass[id]?.state<2?[[id,glass[id].state+1]]:[]);
 crashGlassChange(glass,updates);
 if(netOn&&updates.length)netSend({t:'crash-glass-state',panes:updates});
}
function crashGlassSync(link){
 const glass=mapG?.userData.crash?.glass;
 if(!glass||!netOn||!isHost||!link?.open)return;
 const panes=glass.flatMap((pane,id)=>pane.state?[[id,pane.state]]:[]);
 for(let i=0;i<panes.length;i+=16)sendMatchPacket(link,{t:'crash-glass-state',panes:panes.slice(i,i+16),full:true});
}
function crashGlassNet(data,cn){
 const glass=mapG?.userData.crash?.glass,items=data.panes;
 if(!run||!glass||!netOn||!cn?.vf||!Array.isArray(items)||items.length>16)return;
 if(!isHost){
  if(data.t!=='crash-glass-state'||cn.peer!==hostPid||data.id!==hostPid)return;
  crashGlassChange(glass,items.filter(item=>Array.isArray(item)&&netInteger(item[0],glass.length-1)&&(item[1]===1||item[1]===2)),data.full===true);
  return;
 }
 const player=bots.find(bot=>bot.net&&bot.al&&bot.id===cn.peer),now=performance.now();
 if(data.t!=='crash-glass-hit'||!player||now<(cn.crashGlassNext||0))return;
 cn.crashGlassNext=now+30;
 const eye=V(player.x,(player.y||0)+1.59,player.z),ids=new Set();
 for(const id of items){
  if(!netInteger(id,glass.length-1)||glass[id].state===2)continue;
  const pane=glass[id],delta=V(...pane.center).add(pane.jet.position).sub(eye),range=delta.length();
  if(range<.01||range>120)continue;
  const direction=delta.multiplyScalar(1/range);
  if(crashGlassHit(eye,direction,castW(eye,direction,range+.2))===id)ids.add(id);
 }
 crashGlassShot(ids);
}

function crashPassengerSeat(box,{x,z,w,h,kind},accent,trim){
 const suite=kind==='suite',pilot=kind==='pilot',seats=suite||pilot?1:3;
 const width=w/seats,base=suite?0x3d5158:0x404851,cover=pilot?0x263d43:suite?accent:0x354e63;
 const shell=suite?0xd2c8b0:0x7e8b8b;
 for(let i=0;i<seats;i++){
  const px=x+(i-(seats-1)*.5)*width;
  box(px,.2,z,width*.67,.3,.68,base);
  box(px,.47,z-.09,width*.84,.19,.66,cover);
  box(px,.91,z+.26,width*.84,.85,.21,shell,-.13);
  box(px,.88,z+.144,width*.76,.73,.16,cover,-.13);
  box(px,h-.12,z+.295,width*.57,.215,.27,suite?0xe1d6ba:trim,-.13);
  box(px,.581,z-.21,width*.55,.035,.053,0x273238,0,.19);
  box(px,.607,z-.19,.104,.043,.074,0x9ba9a7);
  if(pilot)continue;
  box(px,.984,z+.391,width*.52,.26,.041,0x25333a,-.13);
  box(px,.98,z+.416,width*.413,.167,.014,0x577b86,-.13);
  box(px,.717,z+.36,width*.62,.16,.055,0xa3afa6,-.13);
 }
 for(let i=0;i<=seats;i++){
  const px=x+(i-seats/2)*width;
  box(px,.67,z-.051,suite?.125:.072,.095,.67,shell);
 }
 if(suite){
  const edge=x+Math.sign(x)*.66;
  box(edge,.76,z,.18,.95,1.12,shell);
  box(edge,.76,z-.38,.31,.075,.38,0x423f34);
  box(x,.66,z-.54,w*.71,.21,.13,0xb7ad92);
 }
}
function crashInteriorSigns(jet,doors){
 const rows=doors.map(door=>door.label),canvas=document.createElement('canvas');
 canvas.width=256;canvas.height=64*rows.length;
 const ctx=canvas.getContext('2d');
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 29px sans-serif';
 for(const [i,label] of rows.entries()){
  ctx.fillStyle=i===0?'#233946':'#354c51';ctx.fillRect(9,i*64+7,238,50);
  ctx.fillStyle=i===0?'#ffdb98':'#eee6d7';ctx.fillText(label,128,i*64+33,221);
 }
 const texture=new THREE.CanvasTexture(canvas);
 const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
 function sign(index,x,y,z,w,h,angle){
  const geometry=new THREE.PlaneGeometry(w,h),uv=geometry.attributes.uv;
  for(let j=0;j<uv.count;j++)uv.setY(j,(rows.length-index-1+uv.getY(j))/rows.length);
  const mesh=new THREE.Mesh(geometry,material);mesh.rotation.y=angle;mesh.position.set(x,y,z);
  mesh.userData.mapResources=index===0&&angle===0?[texture]:[];jet.add(mesh);
 }
 doors.forEach(({z,center},i)=>{
  sign(i,center,3.16,z+.145,1.63,.405,0);
  if(i!==0)sign(i,center,3.16,z-.145,1.63,.405,Math.PI);
 });
}
function crashAirliner(plane){
 const jet=new THREE.Group(),{x,z,accent,trim,number}=plane,inward=-Math.sign(x);
 const parts=crashCabinParts(plane),batch=crashBoxes(jet),box=batch.add;
 const white=0xe6e6df,alloy=0x9caaac,rib=0xc0c7c4,deck=0x48565b,dark=0x222d32,amber=0xeec282;
 const random=crashRandom(x<0?145:581);
 const profile=[[-3.85,4.68],[-4.63,4.18],[-4.84,2.85],[-4.81,1.45],[-4.7,0],
  [-3.6,-2],[-1.9,-2.85],[1.9,-2.85],[3.6,-2],[4.7,0],[4.81,1.45],[4.84,2.85],[4.63,4.18],[3.85,4.68]];
 const cuts=crashBreaches.flat().map(c=>c-z);
 if(plane.grounded)for(const door of suburbiaDoors)cuts.push(door.a,door.b);
 const stations=[[-35,.10],[-34.5,.31],[-33.7,.50],[-32.3,.67],[-30.7,.80],[-28.7,.92],[-26,1],
  ...[-23,-20,-17,-14,-11,-8,-5,-2,1,4,7,10,13,16,19,22,25,...crashWindowTear,...cuts].sort((a,b)=>a-b).map(c=>[c,1]),
  [26,1],[28,.94],[30,.81],[32,.63],[34,.42],[36,.18],[37,.07]];
 const points=[],faces=[],panes=[];
 for(const [station,scale] of stations)for(const [px,py] of profile){
  points.push([px*scale,1.14+(py-1.14)*scale,station]);
 }
 for(let s=0;s<stations.length-1;s++){
  const aZ=stations[s][0],bZ=stations[s+1][0],mid=(aZ+bZ)/2,n=profile.length;
  const breach=crashBreaches.some(([a,b])=>mid+z>a&&mid+z<b);
  for(let i=0;i<n;i++){
   const j=(i+1)%n,a=s*n+i,b=s*n+j,c=(s+1)*n+j,d=(s+1)*n+i;
   const px=(profile[i][0]+profile[j][0])/2,py=(profile[i][1]+profile[j][1])/2;
   if(i===n-1&&Math.abs(mid)<26||py>-.7&&(breach&&Math.sign(px)===inward||suburbiaDoorGap(plane,Math.sign(px),mid))||
      mid>-26&&mid<26&&py>2.03&&py<2.27)continue;
   if(mid>-34.5&&mid<-29.5&&py>3.4){
    const quad=[a,b,c,d],center=quad.reduce((pos,k)=>pos.map((v,axis)=>v+points[k][axis]/4),[0,0,0]);
    const pane=quad.map(k=>points.push(points[k].map((v,axis)=>center[axis]+(v-center[axis])*.88))-1);
    const corners=pane.map(k=>points[k]);
    panes.push({outline:corners,boxes:crashCanopyBoxes(corners),color:0x719aa9});
    for(let k=0;k<4;k++){
     const n=(k+1)%4;
     faces.push([quad[k],quad[n],pane[k],0x374954],[quad[n],pane[n],pane[k],0x374954]);
    }
    continue;
   }
   const color=py>=2.1&&py<2.9?accent:py<-.7?alloy:(s+i)%5===0?0xd7deda:white;
   faces.push([a,b,d,color],[b,c,d,color]);
  }
 }
 crashPanelMesh(jet,points,faces).userData.wreckSurface=true;
 for(const side of [-1,1])crashPassengerWindows(jet,plane,side,panes);
 jet.userData.glass=crashGlassLayer(jet,panes);

 for(const part of parts){
  const {x:px,z:pz,w,d,h,y0,kind}=part;
  if(kind==='wall'){
   box(px,(h+y0)*.5,pz,.12,h-y0,d,0xb5c1bd);
   if(y0===0)box(px-Math.sign(px)*.085,.48,pz,.1,.73,d,0x76888b);
   if(h===1.48)box(px,1.49,pz,.22,.07,d,trim);
   if(y0===3.06)box(px,3.045,pz,.23,.095,d,alloy);
   continue;
  }
  if(kind==='shoulder'||kind==='windowFrame')continue;
  if(kind==='seat'||kind==='suite'||kind==='pilot'){
   crashPassengerSeat(box,part,accent,trim);
   continue;
  }
  crashVolumeBox(box,part,{floor:deck,roof:white,step:alloy,cargo:0x7c826e,bulkhead:0xaab8b6,galley:0x7c9193,
   divider:0xbebbb0,header:0xaaa99e,sill:0x53666b,instrument:0x2e484d,pedestal:0x455659,lavatory:0xaaa897}[kind]);
  if(kind==='divider'||kind==='header'){
   const edge=px-Math.sign(px)*w/2;
   if(kind==='divider'){
    box(edge,1.41,pz,.065,2.82,d+.06,0x44585d);
    box(px,.23,pz,w,.32,d+.03,0x687575);
    box(px,1.13,pz,w,.038,d+.04,trim);
   }else box(px,2.804,pz,w,.054,d+.06,0x44585d);
  }
  if(kind==='lavatory'){
   const sign=Math.sign(px),face=px-sign*w/2;
   box(face,1.33,pz,.062,2.42,1.54,0x536266);
   box(face-sign*.043,1.31,pz,.037,2.26,1.39,0xc9c8ba);
   box(face-sign*.073,1.22,pz+.51,.069,.077,.25,dark);
   box(face-sign*.075,1.89,pz,.016,.21,.22,0x426f79);
   box(face-sign*.08,1.89,pz,.014,.128,.036,white);
  }
  if(kind==='instrument'){
   box(0,h+.067,pz+.1,w,.17,.52,0x344b50,-.24);
   for(const side of [-1,1]){
    for(const [k,paint] of [[0,0x4a899e],[1,0x5d9f8a],[2,0xad9460]]){
     const sx=side*(.54+k*.75);
     box(sx,1.42,pz+.212,.65,.45,.12,0x161f21,-.16);
     box(sx,1.46,pz+.281,.52,.296,.026,paint,-.16,0,0,true);
     box(sx,1.46,pz+.3,.38,.013,.015,0xa6dbcb,-.16,0,0,true);
     box(sx,1.38,pz+.282,.24,.018,.019,0x25393c);
    }
    box(side*1.34,1.10,pz+.58,.10,.10,.68,0x414b4a);
    box(side*1.34,1.23,pz+.87,.53,.068,.078,0x283236);
    for(const dx of [-.25,.25])box(side*1.34+dx,1.31,pz+.85,.077,.24,.083,0x283236);
   }
  }
  if(kind==='pedestal'){
   box(0,h+.025,pz,w,.06,d,0x354247);
   for(const side of [-1,1]){
    box(side*.093,h+.17,pz-.24,.046,.29,.038,0x91a3a0,-.27);
    box(side*.093,h+.302,pz-.29,.103,.065,.072,0x182529);
   }
   for(let j=0;j<8;j++)box((j%2-.5)*.18,h+.068,pz+.19+(j>>1)*.132,.047,.024,.041,j%3===0?0xe0aa64:0x90b1ab,0,0,0,true);
  }
  if(kind==='step'){
   box(px,h+.009,pz-d*.34,w,.018,.055,amber);
   box(px,h+.011,pz+d*.2,w*.87,.023,.12,dark);
  }
  if(kind==='cargo'){
   for(const dx of [-.35,.35]){
    box(px+w*dx,h+.015,pz,.1,.04,d,amber);
    box(px+w*dx,h*.57,pz-d/2,.105,h*.86,.07,amber);
   }
   for(const dy of [.24,.7])box(px,dy,pz-d/2,w,.16,.09,dark);
   box(px,h+.017,pz,d*.37,.04,.31,alloy);
  }
  if(kind==='galley'){
   box(px,h+.018,pz,w+.08,.053,d+.1,alloy);
   for(const side of [-1,1]){
    box(px,h*.52,pz+side*d*.51,w*.9,.049,.024,dark);
    box(px,h*.70,pz+side*d*.515,.45,.065,.045,trim);
    box(px,h*.18,pz+side*d*.52,w*.92,.085,.048,0x45585c);
   }
  }
  if(kind==='bulkhead'){
   box(px,2.05,pz+Math.sign(pz)*-.15,1.46,3.32,.045,dark);
   box(px,2.03,pz+Math.sign(pz)*-.18,1.22,3.1,.045,0x84969a);
   box(px,3.69,pz+Math.sign(pz)*-.2,.73,.12,.055,0x79ceab,0,0,0,true);
  }
  if(kind==='roof'){
   for(let p=pz-d*.5+.7;p<pz+d*.5-.1;p+=1.5)box(px,h+.013,p,w*.98,.024,.035,alloy);
   box(px,h+.017,pz,w*.79,.024,.075,trim);
   for(let p=pz-d*.5+.7;p<pz+d*.5-.1;p+=2.4){
    const dx=(random()-.5)*w*.83;
    box(px+dx,h+.019,p,.1+random()*.19,.021,.34+random()*.69,0x939a92,0,random()*.78);
   }
  }
 }
 const doors=crashCabinDoors(plane).filter(({z})=>parts.some(part=>part.kind==='header'&&part.z===z));
 crashInteriorSigns(jet,doors);
 for(const [a,b,w,color] of [[-32.47,-25.9,2.1,0x37464b],[-25.75,-16.7,3.85,0x556677],
  [-16.35,-10.3,3.04,0x696b63],[-9.95,3.29,3.18,0x445b64],[17.8,25.65,4.29,0x5b655c]]){
  box(0,.016,(a+b)*.5,w,.028,b-a,color);
  for(const side of [-1,1])box(side*w*.484,.032,(a+b)*.5,.043,.013,b-a,trim);
 }
 for(let p=-25.45;p<25.5;p+=.95){
  box(0,.012,p,9.33,.02,.037,0x333f42);
  if(Math.abs(p-22)<4)for(const x of [-1.65,-.72,.72,1.65])box(x,.034,p,.52,.014,.11,0x7d8b8d);
 }
 for(let i=0;i<28;i++){
  const z=-24+random()*48,x=(random()-.5)*8.5;
  box(x,.027,z,.073+random()*.13,.017,.05+random()*.2,i%3===0?0xbda68e:i%3===1?0x334145:alloy,0,random()*7);
 }
 const damagedWings=[],damagedEngines=[];
 for(const side of [-1,1]){
  box(side*.99,.017,-3,.055,.025,38,0xc7a875);
  box(side*2.14,.018,21.1,.13,.022,8.6,amber);
  for(let p=-24;p<25;p+=1.24)box(side*3.83,.018,p,.063,.026,.32,0xf0c480,0,0,0,true);
  for(const p of [-24,-20,-16,-12,-8,-4,0,4,8,12,16,20,24]){
   if(suburbiaDoorGap(plane,side,p,.2)||side===inward&&crashBreaches.some(([a,b])=>p+z>a&&p+z<b))continue;
   if(side!==inward&&p>crashWindowTear[0]&&p<crashWindowTear[1]){
    box(side*4.47,3.52,p,.14,.89,.11,rib,.18);
    box(side*4.44,1.39,p,.18,.28,.12,rib,.39);
   }else{
    box(side*4.46,.69,p,.17,1.37,.12,rib);
    box(side*4.46,3.32,p,.17,.83,.12,rib);
   }
   box(side*4.09,3.66,p,.17,1.04,.13,rib,0,0,side*.49);
   box(side*3.6,4.13,p,.75,.09,.15,rib);
   box(side*3.15,4.41,p,1.11,.055,.09,amber,0,0,0,true);
   if(p<7){
    box(side*4.29,3.66,p,.46,.45,2.9,0xaebfb9);
    box(side*4.04,3.62,p,.036,.045,2.86,0x536568);
    box(side*4.016,3.67,p,.043,.069,.41,0xdde0ca);
   }
  }
  box(side*1.51,3.26,10.25,.08,.09,13.1,amber,.349);
  for(const p of [4.4,6.8,9.2,11.6,14,16.4]){
   const level=cl((17-p)/.66,1,20)*.24;
   box(side*1.5,level+.44,p,.073,.92,.073,alloy);
  }
  // The outer wing remains attached. The inward wing was sheared off at the impact line.
  const outer=side!==inward,w=outer?25:5.25;
  let wingParts=jet,wingBatch;
  if(plane.grounded&&outer){
   const hinge=new THREE.Group(),anchor=side*4.38;
   wingParts=new THREE.Group();wingParts.position.x=-anchor;
   hinge.position.x=anchor;hinge.add(wingParts);jet.add(hinge);
   wingBatch=crashBoxes(wingParts);damagedWings.push({hinge,side});
  }
  const wingBox=wingBatch?.add||box;
  const wing=[[side*4.38,-.3,-5],[side*w,-.51,12],[side*(w-.45),-.59,14.5],[side*4.36,-.51,8],
   [side*4.38,-.81,-5],[side*w,-.68,12],[side*(w-.45),-.79,14.5],[side*4.36,-1.11,8]];
  crashPanelMesh(wingParts,wing,[[0,1,3,white],[1,2,3,rib],[4,7,5,alloy],[5,7,6,alloy],
   [0,4,1,trim],[1,4,5,trim],[1,5,2,accent],[2,5,6,accent],[2,6,3,alloy],[3,6,7,alloy]]).userData.wreckSurface=true;
  if(!outer)continue;
  crashPanelMesh(jet,[[side*1.65,1.45,26],[side*10.8,1.25,32.8],[side*10.3,1.22,35.45],[side*1.09,1.41,33],
   [side*1.65,1.2,26],[side*10.8,1.13,32.8],[side*10.3,1.08,35.45],[side*1.09,1.19,33]],
   [[0,1,3,white],[1,2,3,rib],[4,7,5,alloy],[5,7,6,alloy],[0,4,1,accent],[1,4,5,accent],
    [1,5,2,trim],[2,5,6,trim],[2,6,3,alloy],[3,6,7,alloy]]);
  for(const [u,p,ww] of [[7,4.8,1.9],[9.9,6.03,2.15],[13.1,7.61,2.4],[17,9.5,3.07],[21.2,11.5,3.16]]){
   wingBox(side*u,-.4-(u-7)*.007,p,ww,.054,.61,0x839195,0,-side*.46,-side*.008);
   wingBox(side*u,-.397-(u-7)*.007,p-.41,ww*.92,.042,.072,0x4d646b,0,-side*.46,-side*.008);
  }
  const engineMat=new THREE.MeshLambertMaterial({color:white});
  for(const [ex,ez] of [[9.6,1],[15.6,5.5]]){
   const engine=new THREE.Group(),engineBatch=crashBoxes(engine);
   engine.position.set(side*ex,-1.78,ez);jet.add(engine);
   const pod=new THREE.Mesh(new THREE.CylinderGeometry(1.24,1.08,3.84,18),engineMat);
   pod.rotation.x=-Math.PI/2;pod.userData.mapResources=[];pod.userData.wreckSurface=true;engine.add(pod);
   for(const [r,depth,color,offset] of [[1.26,.2,alloy,-1.86],[1.06,.08,dark,-2],[.26,.17,0x858e8b,-2.08]]){
    const piece=new THREE.Mesh(new THREE.CylinderGeometry(r,r,depth,20),new THREE.MeshLambertMaterial({color}));
    piece.rotation.x=Math.PI/2;piece.position.z=offset;piece.userData.mapResources=[];engine.add(piece);
   }
   for(let i=0;i<11;i++){
    const a=i*Math.PI*2/11;
    engineBatch.add(Math.cos(a)*.64,Math.sin(a)*.64,-2.045,.78,.09,.04,0x4a5557,0,0,a+.15);
   }
   engineBatch.finish();
   if(plane.grounded)damagedEngines.push({engine,side,ex,ez});
  }
  wingBox(side*(w-.58),-.5,12.95,.29,.19,.24,side<0?0xf45236:0x61eda0,0,0,0,true);
  wingBatch?.finish();
 }
 const tail=[[-.28,3.37,24],[-.18,11.8,32],[-.16,11.8,35],[-.13,2.18,35],
  [.28,3.37,24],[.18,11.8,32],[.16,11.8,35],[.13,2.18,35]];
 crashPanelMesh(jet,tail,[[0,1,3,accent],[1,2,3,trim],[4,7,5,accent],[5,7,6,trim],
  [0,4,1,accent],[1,4,5,accent],[1,5,2,white],[2,5,6,white],[2,6,3,accent],[3,6,7,accent]]);
 for(const [a,b] of crashBreaches){
  for(const edge of [a,b]){
   const sign=edge===a?1:-1;
   const local=edge-z;
   box(inward*4.57,2.05,local,.29,3.9,.18,alloy,0,0,inward*.12);
   for(let i=0;i<6;i++){
    const yy=.49+i*.61,reach=.27+random()*.65;
    box(inward*(4.65-random()*.16),yy,local+sign*reach*.35,.16+random()*.32,.37,reach,
     i%2?alloy:accent,(random()-.5)*.65,(random()-.5)*.65,(random()-.5)*.4);
   }
   box(inward*4.03,4.12,local+.27*sign,.088,.083,1.6,0xdd793d,.2,sign*.42);
   box(inward*4.29,3.9,local+.34*sign,.068,.065,1.23,dark,.36,sign*.35);
   const peel=[],tear=[];
   for(let i=0;i<6;i++){
    const y=.55+i*.65,fan=.58+random()*.96;
    const k=peel.length;
    peel.push([inward*4.81,y,local-sign*.16],[inward*(4.85+random()*.64),y+.13,local+sign*fan],
     [inward*(4.63+random()*.5),y+.53,local-sign*.22]);
    tear.push([k,k+1,k+2,i%3===0?accent:i%3===1?0x758481:0xc6c7bd]);
    box(inward*4.65,y-.13,local-sign*.46,.17,.21,.53,0x5c6056,.29+random()*.28);
   }
   crashPanelMesh(jet,peel,tear);
  }
 }
 // Different warning markings keep both aircraft readable across the wreck.
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=88;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#'+new THREE.Color(accent).getHexString();
 ctx.font='bold 60px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(number,160,46);
 const texture=new THREE.CanvasTexture(canvas);
 const decal=new THREE.Mesh(new THREE.PlaneGeometry(5.2,1.4),new THREE.MeshBasicMaterial({
  map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3
 }));
 decal.rotation.x=-Math.PI/2;decal.position.set(0,crashRoof+.028,-17);decal.userData.mapResources=[texture];jet.add(decal);
 batch.finish();
 if(plane.grounded){jet.userData.ramps=suburbiaDoorRamps(jet);jet.userData.walkParts=parts;jet.userData.damagedWings=damagedWings;jet.userData.damagedEngines=damagedEngines}
 jet.position.set(x,0,z);
 return jet;
}
function crashPair(grounded=false){
 const [first,second]=crashAircraft.map(plane=>crashAirliner(grounded?{...plane,grounded}:plane)),pair=new THREE.Group();
 const junction=new THREE.Group(),batch=crashBoxes(junction),box=batch.add;
 for(const bridge of crashDeckBridges){
  const {x,z,w,d,h}=bridge;
  crashVolumeBox(box,bridge,0x8d9692);
  for(let p=z-d*.46;p<z+d*.49;p+=.22)box(x,h+.014,p,w,.021,.07,0x566269);
  for(const side of [-1,1]){
   box(x,h+.055,z+side*d*.47,w+.06,.11,.091,0xe6ad5f);
   box(x,h-.13,z+side*d*.36,w+.24,.18,.12,0x48555a,0,side*.19,side*.08);
   box(side*w*.42,h-.03,z+side*d*.46,.28,.14,.45,0xc3cac1,0,side*.25);
  }
 }
 for(const [x,z,a] of [[-.76,-13.5,-.2],[.82,-8.6,.45],[-.68,5.4,.3],[.63,.66,-.38]]){
  box(x,.1,z,.38,.25,.85,0x9ca9a4,0,a,.43);
  box(x,-.57,z+.19,.16,.2,1.42,0xa25a39,0,a,1.13);
 }
 batch.finish();pair.add(first,second,junction);
 return {pair,first,second,junction};
}

const suburbiaImpact={x:1.1,z:3};
const suburbiaAirframes=[
 {x:-8.8,y:.17,z:-10.2,yaw:-.16,roll:.036},
 {x:8.65,y:.18,z:1.5,yaw:.15,roll:-.031}
];
function suburbiaWreckTree(x,z){
 return suburbiaAirframes.some(body=>{
  const dx=x-body.x,dz=z-body.z,c=Math.cos(body.yaw),s=Math.sin(body.yaw);
  return Math.abs(dx*c-dz*s)<5.15&&Math.abs(dx*s+dz*c)<33;
 });
}
function placeSuburbiaWreck({pair,first,second,junction},fall=0,skid=1){
 const slide=1-skid;
 pair.position.set(0,fall*234,fall*170);
 pair.rotation.set(-slide*(.52-.29*fall),slide*.23,-slide*.17);
 for(const [index,jet] of [first,second].entries()){
  const start=crashAircraft[index],end=suburbiaAirframes[index];
  jet.position.set(THREE.MathUtils.lerp(end.x,start.x,slide),end.y+slide*7.3,THREE.MathUtils.lerp(end.z,start.z+9,slide));
  jet.rotation.set(.05*skid*slide,end.yaw*skid,end.roll*skid);
  for(const {root,side} of jet.userData.ramps)root.rotation.z=side*slide*.98;
  for(const {hinge,side} of jet.userData.damagedWings)hinge.rotation.z=side*skid*.18;
  for(const {engine,side,ex,ez} of jet.userData.damagedEngines){
   engine.position.set(side*(ex+(ex>12?1.35:.55)*skid),-1.78+2.42*skid,ez-(ex>12?5.7:3.1)*skid);
   engine.rotation.set(skid*.18,side*skid*(ex>12?.43:-.23),side*skid*.16);
  }
 }
 junction.position.set(-.9*skid,.18*skid,1.7*skid);
 junction.rotation.set(0,.59*skid,.13*skid);
}
function suburbiaCrashScars(){
 const group=new THREE.Group(),points=[],faces=[],random=crashRandom(718);
 for(const piece of suburbiaAirframes){
  const start=points.length,n=30;
  for(let i=0;i<=n;i++){
   const k=i/n,along=(k-.5)*75,side=Math.cos(piece.yaw),front=Math.sin(piece.yaw);
   const x=piece.x+along*front,z=piece.z+along*side;
   const half=Math.sin(k*Math.PI)*5.35+.26;
   points.push([x-side*(half+random()*.75),.129,z+front*half],[x,.13,z],
    [x+side*(half+random()*.75),.129,z-front*half]);
   if(i){
    const a=start+(i-1)*3,b=a+3;
    for(let j=0;j<2;j++){
     const paint=random()>.56?0x554a3c:0x413a34;
     faces.push([a+j,b+j,a+j+1,paint],[a+j+1,b+j,b+j+1,paint]);
    }
   }
  }
 }
 crashPanelMesh(group,points,faces);
 return group;
}
function suburbiaRuinedHouse(x,z,openNorth=false){
 const group=new THREE.Group(),points=[],faces=[],random=crashRandom(706+(x<0?14:0));
 const quad=(a,b,c,d,paint)=>{const i=points.length;points.push(a,b,c,d);faces.push([i,i+1,i+2,paint],[i,i+2,i+3,paint])};
 const wall=(x,z,toX,toZ,h1,h2)=>{
  const d=Math.hypot(toX-x,toZ-z),dx=(toZ-z)*.19/d,dz=-(toX-x)*.19/d;
  const a=[x,.15,z],b=[toX,.15,toZ],c=[toX,h2,toZ],d0=[x,h1,z];
  const off=p=>[p[0]+dx,p[1],p[2]+dz],stucco=0xb0a08b,core=0x886658;
  quad(a,b,c,d0,stucco);quad(off(a),off(b),off(c),off(d0),core);
  quad(d0,c,off(c),off(d0),0x746052);quad(b,off(b),off(c),c,core);
 };
 if(!openNorth){
  wall(-4.43,-3.9,-4.43,-1.2,3.04,1.12);
  wall(-4.43,-3.9,-1.8,-3.9,3.1,2.05);
  wall(-1.8,-3.9,.09,-3.9,2.05,.63);
 }
 wall(1.68,3.8,4.35,3.8,1.12,2.19);
 wall(4.35,3.8,4.35,1.65,2.18,1.51);
 quad([-4.45,.052,-3.87],[-4.45,.052,3.77],[4.35,.052,3.77],[4.35,.052,-3.87],0x706050);
 for(let i=0;i<26;i++){
  const a=(random()-.5)*7.2,b=(random()-.5)*6.45,w=.14+random()*.53,d=.18+random()*.52,y=.13+random()*.34;
  quad([a-w,.062,b-d],[a+w,.061,b-d],[a+w,y*.75,b+d],[a-w,y,b+d],i%3===0?0x936f5b:0x7d7468);
 }
 const roofZ=openNorth?3.1:0;
 quad([-4.1,2.2,roofZ-3.75],[-2.2,2.57,roofZ-3.74],[.1,.81,roofZ-1.8],[-2.3,.96,roofZ-1.5],0x69564e);
 crashPanelMesh(group,points,faces);group.userData.wreckStructure=group.children[0];
 group.position.set(x,0,z);
 return group;
}

function buildSuburbiaRuins(){
 const group=new THREE.Group();
 for(const sign of [-1,1])group.add(suburbiaRuinedHouse(sign*16,sign*12));
 group.add(suburbiaRuinedHouse(16,27,true),suburbiaRuinedHouse(16,-12,true));
 return group;
}
function suburbiaWreckDamage({first,second}){
 const panels=[];
 for(const [i,aircraft] of (second?[first,second]:[first]).entries()){
  const panel=new THREE.Group(),random=crashRandom(154+i*311),points=[],faces=[];
  const side=i===0?1:-1;
  for(let j=0;j<23;j++){
   const z=-13.7+j*.69,x=side*(2.64+(random()-.5)*.53),w=.38+random()*.53,d=.25+random()*.72,k=points.length;
   points.push([x-w,crashRoof+.039,z],[x+.44*w,crashRoof+.039,z-d],[x+w,crashRoof+.039,z+d*.58],
    [x-w*.63,crashRoof+.039,z+d]);
   const shade=[0x665850,0x4b4944,0x303539,0x77695d][j%4];
   faces.push([k,k+1,k+2,shade],[k,k+2,k+3,shade]);
  }
  crashPanelMesh(panel,points,faces,.8);aircraft.add(panel);panels.push(panel);
 }
 return panels;
}
function buildWreckCollision(root){
 root.updateWorldMatrix(true,true);
 const parts=[],chunks=new Map();
 function triangle(a,b,c){
  const normal=b.clone().sub(a).cross(c.clone().sub(a));
  if(normal.lengthSq()<1e-10)return;
  const key=Math.floor((a.x+b.x+c.x)/18)+'/'+Math.floor((a.z+b.z+c.z)/18);
  let part=chunks.get(key);
  if(!part){part={triangles:[],bounds:new THREE.Box3()};chunks.set(key,part);parts.push(part)}
  for(const p of [a,b,c])part.bounds.expandByPoint(p);
  part.triangles.push({a,b,c,flat:Math.abs(normal.y)/normal.length()>.58});
 }
 function read(geometry,matrix){
  const pos=geometry.attributes.position,index=geometry.index,count=index?index.count:pos.count;
  for(let i=0;i<count;i+=3){
   const points=[0,1,2].map(k=>V().fromBufferAttribute(pos,index?index.getX(i+k):i+k).applyMatrix4(matrix));
   triangle(...points);
  }
 }
 const boxMatrix=new THREE.Matrix4(),pieceMatrix=new THREE.Matrix4();
 root.traverse(node=>{
  if(node.userData.wreckSurface)read(node.geometry,node.matrixWorld);
  if(node.userData.wreckStructure)read(node.userData.wreckStructure.geometry,node.userData.wreckStructure.matrixWorld);
  if(!node.userData.walkParts)return;
  for(const {x,z,w,d,y0,h,kind} of node.userData.walkParts){
   if(kind==='wall'||kind==='windowFrame'||kind==='shoulder'||kind==='sill')continue;
   boxMatrix.makeScale(w,h-y0,d).setPosition(x,(y0+h)/2,z);
   pieceMatrix.multiplyMatrices(node.matrixWorld,boxMatrix);
   read(bg,pieceMatrix);
  }
 });
 const r=new THREE.Ray(),intersection=V(),landOrigin=V(),down=V(0,-1,0),
  origin=V(),direction=V(),low=V(),high=V(),movementBounds=new THREE.Box3();
 function hit(o,d,max,filter){
  r.set(o,d);
  for(const {bounds,triangles} of parts){
   const entry=r.intersectBox(bounds,intersection);
   if(!entry||!bounds.containsPoint(o)&&entry.distanceToSquared(o)>max*max)continue;
   for(const tri of triangles){
    if(filter!==undefined&&tri.flat!==filter)continue;
    const p=r.intersectTriangle(tri.a,tri.b,tri.c,false,intersection);
    if(p)max=Math.min(max,Math.sqrt(p.distanceToSquared(o)));
   }
  }
  return max;
 }
 function move(o,dx,dz,radius){
  if(!dx&&!dz)return;
  low.set(o.x+Math.min(dx,0)-radius,o.y+.12,o.z+Math.min(dz,0)-radius);
  high.set(o.x+Math.max(dx,0)+radius,o.y+1.72,o.z+Math.max(dz,0)+radius);
  movementBounds.set(low,high);
  if(!parts.some(part=>part.bounds.intersectsBox(movementBounds))){o.x+=dx;o.z+=dz;return}
  for(const [axis,delta] of [[0,dx],[2,dz]]){
   if(!delta)continue;
   const across=axis===0?2:0,sign=Math.sign(delta),distance=Math.abs(delta);
   let travel=distance+radius;
   direction.set(0,0,0).setComponent(axis,sign);
   for(const y of [.33,1.01,1.68])for(const side of [0,-.69,.69]){
    origin.set(o.x,o.y+y,o.z).setComponent(across,(across===0?o.x:o.z)+side*radius);
    travel=hit(origin,direction,travel,false);
   }
   o[axis===0?'x':'z']+=sign*Math.min(distance,Math.max(0,travel-radius));
  }
 }
 return {parts,hit,move,
  floor(o,base,maxHeight){
   const from=Math.min(o.y+.31,maxHeight);
   if(from<=base)return base;
   return from-hit(landOrigin.set(o.x,from,o.z),down,from-base,true);
  },
  blocked(x,z){
   if(!parts.some(({bounds:b})=>x>b.min.x-.65&&x<b.max.x+.65&&z>b.min.z-.65&&z<b.max.z+.65))return false;
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    direction.set(dx,0,dz);
    for(const y of [.42,1.25])if(hit(origin.set(x,y,z),direction,.64,false)<.64)return true;
   }
   return false;
  }
 };
}

function buildSuburbiaWreck(root){
 const wreck=crashPair(true),ruins=buildSuburbiaRuins(),grounded=new THREE.Group();
 placeSuburbiaWreck(wreck);suburbiaWreckDamage(wreck);
 grounded.add(wreck.pair,ruins);
 root.add(grounded,suburbiaCrashScars());
 root.userData.suburbiaAircraft=[wreck.first,wreck.second];
 root.userData.meshCollision=buildWreckCollision(grounded);
}

function buildCrashSuburbiaScene(root){
 const map=MAPS.Suburbia;
 const { _v, _rm, _tune }=map;
 try{
  map._v=[];map._tune=[];
  const list=map.b();
  gfxMapGeometry(map,list,root,'Suburbia',false,true);
 }finally{
  map._v=_v;map._rm=_rm;map._tune=_tune;
 }
}

function crashTerrainHeight(x,z){
 return Math.sin(x*.014+z*.009)*6+Math.cos(z*.023-x*.011)*3+
  45*Math.pow(Math.max(0,Math.sin(x*.0041+z*.0013))*.73,1.9);
}
function crashLandscape(span,segments){
 const group=new THREE.Group(),geometry=new THREE.PlaneGeometry(span,span,segments,segments);
 geometry.rotateX(-Math.PI/2);
 const positions=geometry.attributes.position,colors=[],color=new THREE.Color();
 const riverX=z=>-span*.24+Math.sin(z*.008)*span*.071+Math.sin(z*.003)*span*.13;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),z=positions.getZ(i),river=Math.abs(x-riverX(z));
  const y=crashTerrainHeight(x,z);
  positions.setY(i,y);
  const forest=Math.sin(x*.017+Math.cos(z*.009)*2)*Math.cos(z*.014);
  const field=Math.sin(Math.floor(x/47)*2.2+Math.floor(z/41)*3.2);
  if(river<span*.013)color.setHex(0x638f9c);
  else if(forest<-.14)color.setHex(0x899965).multiplyScalar(.86+field*.12);
  else color.setHex(0x526f50).multiplyScalar(.88+.16*forest+.08*field);
  colors.push(color.r,color.g,color.b);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 const terrain=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({vertexColors:true}));
 terrain.userData.mapResources=[];group.add(terrain);
 const points=[],faces=[];
 for(let i=0;i<=240;i++){
  const z=span*(i/240-.5),x=riverX(z),w=13+4*Math.sin(i*.39);
  points.push([x-w,crashTerrainHeight(x-w,z)+1.66,z],[x+w,crashTerrainHeight(x+w,z)+1.66,z]);
  if(i){const a=i*2-2;faces.push([a,a+2,a+1,0x73a2b1],[a+1,a+2,a+3,0x527e91])}
 }
 crashPanelMesh(group,points,faces);
 return group;
}
function crashClouds(root){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
 const ctx=canvas.getContext('2d'),random=crashRandom(878);
 for(let i=0;i<36;i++){
  const x=128+(random()-.5)*164,y=67+(random()-.5)*(1-Math.abs(x-128)/128)*61,r=12+random()*29;
  const puff=ctx.createRadialGradient(x,y,2,x,y,r);
  puff.addColorStop(0,i%4?'rgba(255,253,244,.83)':'rgba(191,213,228,.71)');
  puff.addColorStop(.54,'rgba(237,246,251,.46)');puff.addColorStop(1,'rgba(230,242,251,0)');
  ctx.fillStyle=puff;ctx.fillRect(x-r,y-r,r*2,r*2);
 }
 const texture=new THREE.CanvasTexture(canvas);
 const far=new THREE.SpriteMaterial({map:texture,opacity:.92,transparent:true,depthWrite:false,fog:false});
 const near=far.clone();near.opacity=.65;
 const puffs=[];
 for(let i=0;i<57;i++){
  const close=i<17,angle=random()*Math.PI*2,r=close?34+random()*53:102+random()*660;
  const puff=new THREE.Sprite(close?near:far),w=close?16+random()*33:70+random()*135;
  puff.scale.set(w,w*(.29+random()*.14),1);
  puff.material.rotation=close?-.15:.04;
  if(i<2)puff.userData.mapResources=i===0?[texture]:[];
  root.add(puff);
  puffs.push({puff,x:Math.cos(angle)*r,z:Math.sin(angle)*r,offset:random(),close});
 }
 return puffs;
}
function buildCrashArena(root){
 const {pair,first,second}=crashPair(),glass=[],paneBoxes=[];
 for(const jet of [first,second]){
  const layer=jet.userData.glass;
  for(const pane of layer.panes){
   const id=glass.length,{x,z}=jet.position;
   const boxes=pane.boxes.map(({x0,x1,z0,z1,y0,h})=>({x0:x0+x,x1:x1+x,z0:z0+z,z1:z1+z,y0,h,crashPane:id}));
   glass.push({...pane,jet,layer,worldBoxes:boxes});
   paneBoxes.push(...boxes);
  }
 }
 bx=bx.concat(paneBoxes);
 root.add(pair);
 const terrain=crashLandscape(2550,122);
 terrain.traverse(obj=>obj.userData.radarHidden=true);
 root.add(terrain);
 const puffs=crashClouds(root);
 const material=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.49,depthWrite:false});
 const fragments=new THREE.InstancedMesh(bg,material,52),random=crashRandom(771),debris=[];
 const pose=new THREE.Object3D();
 for(let i=0;i<fragments.count;i++){
  const side=i%2?-1:1;
  debris.push({x:i<18?(random()-.5)*2:side*(10+random()*21),z:i<18?3+random()*6:(random()-.5)*52,
   offset:random(),speed:21+random()*25,spin:random()*6.28,size:.035+random()*.11});
  fragments.setColorAt(i,new THREE.Color([0xcaccc3,0xc36a37,0xecdbc2,0x59666a][i%4]));
 }
 fragments.userData.mapResources=[];fragments.frustumCulled=false;root.add(fragments);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 root.userData.crash={pair,puffs,terrain,fragments,debris,pose,reduced,glass,time:0,roll:0};
 tickCrashArena(root.userData.crash,0);
}
function tickCrashArena(arena,dt){
 if(!arena)return;
 arena.time+=dt;
 const {time,puffs,terrain,fragments,debris,pose}=arena;
 const altitude=920-710*(1-Math.exp(-time*.0135));
 arena.roll=Math.sin(time*.77)*.024+Math.sin(time*1.81)*.014;
 terrain.rotation.z=arena.roll;
 terrain.rotation.x=.04+Math.sin(time*.42)*.031;
 terrain.position.set(Math.sin(time*.042)*94,-altitude,350*(1-Math.exp(-time*.016))-190);
 for(const {puff,x,z,offset,close} of puffs){
  const span=close?227:620,speed=close?44:21;
  const y=((offset*span+time*speed)%span)-span+(close?30:-50);
  puff.visible=!close||y<-13||y>11;
  puff.position.set(x+Math.sin(time*.82+offset*12)*(close?3:9),y+arena.roll*x,z+y*(close?.29:.16)+offset*19);
 }
 for(let i=0;i<debris.length;i++){
  const {x,z,offset,speed,spin,size}=debris[i],phase=(offset+time*speed/76)%1;
  const rise=phase*76-42;
  pose.position.set(x+Math.sin(rise*.21+spin)*.65,rise,z+rise*.37);
  pose.rotation.set(spin+time*4,spin+time*3,spin);
  pose.scale.set(size,size*.49,size*1.7);pose.updateMatrix();fragments.setMatrixAt(i,pose.matrix);
 }
 fragments.instanceMatrix.needsUpdate=true;
}

function tickArenaAmbience(){
 if(!run||paused||document.hidden||practiceSession)return;
 const map=sel.map,definition=MAPS[map],derby=mapG?.userData.derby;
 if(arenaAir.loop?.map!==map||arenaAir.loop.context!==ac){
  stopArenaAmbience();
  try{
   const context=arenaAirContext(),now=context.currentTime,gain=context.createGain(),sources=[];
   gain.gain.value=0;gain.gain.setTargetAtTime(1,now,.48);
   gain.connect(PlayerAudio.output(context,'ambience',true));
   const air=context.createBufferSource();
   air.buffer=arenaAirNoise(context);air.loop=true;sources.push(air);
   const profile=arenaSoundscapes[map]||(definition.zm?[['lowpass',190,.17],['bandpass',430,.085]]:[['lowpass',240,.22],['bandpass',870,.1]]);
   for(const [type,frequency,level] of profile){
    const filter=context.createBiquadFilter(),layer=context.createGain();
    filter.type=type;filter.frequency.value=frequency;layer.gain.value=level;
    air.connect(filter).connect(layer).connect(gain);
   }
   air.start();
   let river=null;
   if(definition.swim){
    const filter=context.createBiquadFilter();
    river=context.createGain();filter.type='bandpass';filter.frequency.value=720;river.gain.value=0;
    air.connect(filter).connect(river).connect(gain);
   }
   const engines=[];
   if(derby){
    for(const truck of derby.trucks){
     const engine=context.createOscillator(),exhaust=context.createBiquadFilter(),volume=context.createGain();
     const pan=context.createStereoPanner?.();
     engine.type='sawtooth';exhaust.type='lowpass';exhaust.frequency.value=215;volume.gain.value=0;
     engine.connect(exhaust).connect(volume);
     if(pan)volume.connect(pan).connect(gain);else volume.connect(gain);
     engine.start();sources.push(engine);engines.push({truck,engine,exhaust,volume,pan,distance:null});
    }
   }
   arenaAir.loop={map,context,gain,sources,engines,river,crowdStarted:false,nextMix:now,lastMix:now-1/60};
   arenaAir.nextSpur=now+2+Math.random()*3;
  }catch{return}
 }
 const loop=arenaAir.loop,time=loop.context.currentTime;
 if(derby&&!loop.crowdStarted){
  const buffer=arenaCrowdBuffer(loop.context,false);
  if(buffer){
   const crowd=loop.context.createBufferSource(),level=loop.context.createGain();
   crowd.buffer=buffer;crowd.loop=true;level.gain.value=.58;
   crowd.connect(level).connect(loop.gain);crowd.start();loop.sources.push(crowd);loop.crowdStarted=true;
  }
 }
 if(derby&&arenaAir.pendingCheer===mapG)playArenaCheer(loop.context);
 if(time<loop.nextMix)return;
 const mixInterval=Math.max(1/60,time-loop.lastMix);
 loop.lastMix=time;
 loop.nextMix=time+1/30;
 if(loop.river){
  const distance=Math.abs(C.position.z-riverCenter(C.position.x));
  loop.river.gain.setTargetAtTime(.35/(1+(distance/7)**2),time,.25);
 }
 for(const e of loop.engines){
  const position=e.truck.root.position,dx=position.x-C.position.x,dz=position.z-C.position.z,distance=Math.hypot(dx,dz);
  const angle=Math.atan2(dx,-dz)+yaw,previous=e.distance??distance;
  e.distance=distance;
  const speed=e.truck.speed||9,varied=Math.sin(e.truck.distance*.18)*7;
  e.engine.frequency.setTargetAtTime(37+speed*3.25+varied+cl((previous-distance)*.267/mixInterval,-12,12),time,.14);
  e.exhaust.frequency.setTargetAtTime(160+speed*14,time,.2);
  e.volume.gain.setTargetAtTime((e.truck.root.visible?e.truck.tunnel?.055:.14:0)/(1+(distance/17)**2),time,.15);
  e.pan?.pan.setTargetAtTime(Math.sin(angle)*.84,time,.12);
 }
 if(time<arenaAir.nextSpur)return;
 arenaAir.nextSpur=time+4+Math.random()*6;
 if(derby){
  if(Math.random()<.44)snd({n:[[.66,'lowpass',360,.21,0,.82,.82],[.23,'bandpass',980,.075,.08]]},1,loop.context,loop.gain,1);
 }else if(map==='Dry Dock'||definition.swim){
  snd({n:[[1.5,'bandpass',550,.19,0,.85,.62],[.57,'bandpass',1680,.13,.24,.71,1.15]]},1,loop.context,loop.gain,1);
 }else if(map===SWITCHYARD||map==='Classic Crossroads'||map==='Rust'||map==='Boomtown'||map===JUPITER_MAP){
  snd({n:[[.85,'bandpass',320,.13,0,3.5,.82],[.47,'bandpass',1730,.068,.09,4.2]],
   o:[['triangle',132,103,.74,.026],['sine',710,530,.39,.018,.16]]},1,loop.context,loop.gain,1);
 }else if(definition.zm||map==='Decay'){
  snd({n:[[1.35,'bandpass',480,.18,0,3,.72]],o:[['triangle',190,93,.92,.025,.19]]},1,loop.context,loop.gain,1);
 }else{
  snd({n:[[.95,'bandpass',720,.16,0,1,.85]],
   o:[['sine',1780,2230,.17,.044,.13],['sine',1960,1470,.16,.035,.35],['sine',1860,2140,.12,.026,.57]]},1,loop.context,loop.gain,1);
 }
}
function playArenaCheer(context){
 const now=context.currentTime;
 if(now-arenaAir.lastCheer<2.2&&arenaAir.activeCheer){arenaAir.pendingCheer=null;return}
 const buffer=arenaCrowdBuffer(context,true);
 if(!buffer){arenaAir.pendingCheer=mapG;return}
 arenaAir.pendingCheer=null;
 if(arenaAir.activeCheer)arenaAir.activeCheer.stop();
 const source=context.createBufferSource(),level=context.createGain();
 source.buffer=buffer;level.gain.value=1.2;
 source.connect(level).connect(PlayerAudio.output(context,'ambience',true));
 arenaAir.activeCheer=source;arenaAir.lastCheer=now;
 source.onended=()=>{if(arenaAir.activeCheer===source)arenaAir.activeCheer=null};
 source.start();

}
function arenaObjectiveSound(){
 if(!run||paused||document.hidden)return;
 if(sel.map!==DERBY){
  snd({o:[['triangle',410,535,.125,.058],['sine',680,610,.21,.058,.085]]});
  return;
 }
 try{
  const context=arenaAirContext();
  if(context.currentTime-arenaAir.lastCheer<2.2&&arenaAir.activeCheer)return;
  playArenaCheer(context);
  snd({o:[['triangle',490,580,.17,.06],['triangle',720,630,.32,.048,.105]]});
 }catch{}
}
const suppressedShot={n:[[.092,'bandpass',1450,.20],[.16,'lowpass',560,.13,.014]],o:[['triangle',156,66,.12,.063]]};
function attachmentFlash(parts){
 return parts?.includes('Compact Suppressor')?.10:parts?.includes('Flash Hider')?.34:1;
}
// The muzzle report supplies the attack. This short layer supplies the action and weight.
const shotActionSounds={
 light:{n:[[.022,'highpass',2800,.13,.013,.75,3]],o:[['triangle',320,180,.023,.028,.011]]},
 heavy:{n:[[.032,'bandpass',2200,.20,.019,1.1,2.8]],o:[['sine',115,61,.063,.12,.003]]},
 suppressed:{n:[[.025,'bandpass',3700,.16,.009,1.25,2.6]]}
};
function gunSnd(w){
 const suppressed=w.attachments?.includes('Compact Suppressor');
 if(multiplayerMovement()&&!w.ex&&!w.heavy&&w.k!=='HCA'&&w.k!=='LO'&&w.k!=='KEY'&&w.k!=='TEA'&&w.k!=='RG'){
  const heavy=w.pel>1||w.rc>=3.5;
  snd(shotActionSounds[suppressed?'suppressed':heavy?'heavy':'light']);
 }
 if(suppressed)return snd(suppressedShot,.8);
 if(w.k==='LO')return snd(GS.RL,.8);
 if(w.k==='KEY')return keyshooterSound();
 if(w.pap&&typeof papSnd==='function'&&mode==='Zombies'){
  if(w.k==='RG')pew();
  return papSnd(w,w.k==='RG');
 }
 if(w.k==='TEA')return;
 if(w.k==='RG')return pew();
 if(GS[w.k])return snd(GS[w.k]);
 noise(w.pel>1?.22:.1,w.pel>1?1800:3500,.3);
 beep(w.pel>1?90:140,.08,'sine',.12);
}
/* Match notifications sit below the scoreboard. Kill medals appear below the crosshair. */
let activeNote=null;
function positionNotes(){
 const bar=$('#tbar'),rect=bar?.firstChild?bar.getBoundingClientRect():null;
 document.documentElement.style.setProperty('--ntop',((rect?.height?rect.bottom:34)+12)+'px');
}
(function(){
 const hud=$('#hud');if(!hud)return;
 const notes=document.createElement('div');notes.id='notes';hud.appendChild(notes);
 const points=document.createElement('div');points.id='pts';hud.appendChild(points);
 addEventListener('resize',positionNotes);
})();
var ntKind=t=>/\bflag\b|captur|zone|hill|hardpoint|domination|objective|secured|contested/i.test(t)?'obj':/ready|streak|uav|airstrike|nuke|care package|available|earned|unlocked|prestige|level/i.test(t)?'streak':/warning|danger|low|died|eliminated|lost/i.test(t)?'warn':'info';
function dismissNote(){
 if(!activeNote)return;
 const {el,timer}=activeNote;activeNote=null;
 clearTimeout(timer);el.classList.add('out');
 setTimeout(()=>el.remove(),350);
}
function ntShow(html,kind,secs,key,card){
 const box=$('#notes');if(!box)return;
 if(activeNote?.key!==key){
  dismissNote();
  positionNotes();
  const el=document.createElement('div');
  el.className='nt '+kind+(card?' card':'');
  el.innerHTML=(card?'':'<i></i>')+html;
  box.appendChild(el);activeNote={el,key,timer:0};
 }
 clearTimeout(activeNote.timer);
 activeNote.timer=setTimeout(dismissNote,secs*1000);
}
var esc_=x=>String(x).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function msg(t,s){t=String(t==null?'':t);if(!t)return;
 if(/^(\+\d+ Kill|Headshot!|Double Kill!|Triple Kill!|Overkill!|Killing Spree!)/i.test(t)){const p=$('#pts');if(!p)return;p.textContent='';const e=document.createElement('div');e.className='pt'+(/Headshot/i.test(t)?' hs':t[0]=='+'?'':' multi');e.textContent=t;p.appendChild(e);setTimeout(()=>e.remove(),1150);return}
 ntShow('<span>'+esc_(t)+'</span>',ntKind(t),Math.max(1.6,Math.min(4,(s||2)+.4)),t,0)}
function popup(t,sub){
 if(typeof t!=='string'||typeof sub!=='string')return;
 t=t.slice(0,120);sub=sub.slice(0,180);
 ntShow('<strong>'+esc_(t)+'</strong><em>'+esc_(sub)+'</em>',ntKind(t+' '+sub),4,'p:'+t+sub,1);
 beep(880,.12,'triangle',.05);setTimeout(()=>beep(1320,.16,'triangle',.045),100);
};

function floatTxt(p,t,c){const q=p.clone().project(C);if(q.z>1)return;const e=document.createElement('div');e.className='ft';e.textContent=t;e.style.cssText=`left:${(q.x*.5+.5)*innerWidth}px;top:${(-q.y*.5+.5)*innerHeight}px;color:${c}`;$('#hud').appendChild(e);setTimeout(()=>e.remove(),800)}
const hitmarkerSounds={
 body:{
  n:[[.029,'bandpass',2750,.48,.009,1.1,2.8],[.046,'bandpass',780,.22,.011,1.0,2.5]],
  o:[['triangle',565,310,.046,.17,.012]]
 },
 head:{
  n:[[.025,'bandpass',3450,.51,.009,1.55,3.1],[.037,'bandpass',960,.16,.011,1.0,2.6]],
  o:[['triangle',1030,740,.057,.19,.012],['sine',1660,1360,.051,.078,.023]]
 }
};
const eliminationSound={
 n:[[.048,'bandpass',2150,.4,0,1.25,2.5],[.078,'lowpass',810,.24,0,.8,2.2]],
 o:[['triangle',247,113,.113,.20],['sine',630,812,.125,.13,.038]]
};
const eliminationAccent={
 head:{o:[['triangle',1320,1170,.084,.095,.034]]},
 chain:{o:[['triangle',810,1040,.122,.108,.082]]}
};
let bulletHitAt=-1,bulletHitHead=false,bulletHitAnimation,streakHitPending=false;
const cannonHitSound={n:[[.04,'bandpass',1250,.22,.012,1,2.8]],o:[['triangle',280,115,.069,.16,.011]]};
function cannonImpact(point){
 burst(point,10,0xff9d46,7,.31,.083);
 burst(point,4,0xffedd2,10,.17,.058);
}
function bulletHitCue(b,point,head){
 const first=b.bulletHitAt!==t0;
 if(first||head&&!b.bulletHitHead){
  b.bulletHitAt=t0;b.bulletHitHead=head;b.fl=.14;
  if(cw()?.k==='HCA')cannonImpact(point);
  else burst(point,head?9:6,head?0xffcc80:0xffe7c2,4,.23,head?.078:.057);
 }
 if(bulletHitAt!==t0)bulletHitHead=false;
 bulletHitAt=t0;bulletHitHead||=head;
}
function playBulletHit(head,cannon=false){
 snd(hitmarkerSounds[head?'head':'body']);
 if(cannon)snd(cannonHitSound);
 if(hudHit.classList.contains('eliminated')&&hudHit.classList.contains('on'))return;
 hudHit.className='on bullet'+(head?' hd':'');hmT=head?.18:.135;
 bulletHitAnimation?.cancel();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  bulletHitAnimation=hudHit.animate?.([{transform:'scale(1.38)'},{transform:'scale(1)'}],{duration:95,easing:'ease-out'});
 }
}
let bulletDamageFlash=0,bulletDamageSource=null,bulletDirectionTime=0,bulletDamageSound=-1;
function bulletDamageCue(d,source,kind){
 const strength=cl(d/55,.12,1),shieldBreak=kind==='break';
 hudDamage.dataset.bullet=kind;
 bulletDamageFlash=Math.max(bulletDamageFlash,.51+strength*.33+(shieldBreak?.12:0));
 shake=Math.max(shake,.26+strength*.34);
 if(source){
  bulletDamageSource={x:source.x,z:source.z};bulletDirectionTime=.56;
  hudDirection.style.animation='none';
  hudDirection.dataset.bullet=kind;
 }
 if(shieldBreak||t0-bulletDamageSound>=.045){
  bulletDamageSound=t0;
  flTone(kind==='shield'?345:171,kind==='shield'?144:65,.10,.15,0,'sine');
  flNoise(.075,shieldBreak?5100:kind==='shield'?2900:1680,kind==='shield'?920:450,.12,'bandpass',1.1);
  if(shieldBreak)flTone(1390,390,.18,.09,.012,'triangle');
  if(typeof haptic==='function')haptic(.27+strength*.32,shieldBreak?110:65,.23,'both');
 }
}
function updateBulletDamageCue(dt){
 bulletDamageFlash*=Math.exp(-8*dt);
 if(bulletDamageFlash<.012){bulletDamageFlash=0;if(hudDamage.dataset.bullet)delete hudDamage.dataset.bullet}
 if(!bulletDamageSource)return;
 bulletDirectionTime=Math.max(0,bulletDirectionTime-dt);
 const r=Math.atan2(bulletDamageSource.x-P.x,bulletDamageSource.z-P.z)-yaw-Math.PI;
 hudDirection.style.transform=`rotate(${r}rad)`;
 hudDirection.style.opacity=Math.min(1,bulletDirectionTime*3);
 if(!bulletDirectionTime){bulletDamageSource=null;delete hudDirection.dataset.bullet;hudDirection.style.opacity=''}
}
function resetBulletDamageCue(){
 bulletDamageFlash=0;bulletDirectionTime=0;bulletDamageSource=null;bulletDamageSound=-1;
 delete hudDamage.dataset.bullet;delete hudDirection.dataset.bullet;
 hudDamage.style.opacity='';hudDirection.style.opacity='';hudDirection.style.animation='none';
}
function juiceHit(b,d,head){b.fl=.08;burst(V(b.x,head?1.75:1,b.z),head?9:5,head?0xffd24a:0xffffff,4,.3,.07);floatTxt(V(b.x+(Math.random()-.5)*.6,2.2,b.z),Math.round(d)+(head?'!':''),head?'#ffd24a':'#ffffff')}
const eliminationCue=$('#mp-elimination');
let eliminationUntil=0;
function tickCombatCues(){
 if(eliminationCue.hidden)return;
 if(!run||t0>=eliminationUntil){eliminationCue.hidden=true;return}
 if(t0<eliminationUntil-.20||eliminationCue.classList.contains('leaving'))return;
 eliminationCue.classList.add('leaving');
}
function mpCombatCue(title,look){
 const card=eliminationCue.firstElementChild;
 card.firstElementChild.textContent=title;
 card.lastElementChild.innerHTML=look?idrEliminationArt(look):'';
 eliminationCue.classList.toggle('has-identity',!!look);
 eliminationCue.classList.remove('leaving');
 eliminationCue.hidden=false;
 eliminationUntil=t0+(look?2.15:1.6);
 card.getAnimations?.().forEach(animation=>animation.cancel());
 if(card.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  card.animate([
   {transform:'translateY(7px) scale(.94)',opacity:0},
   {transform:'scale(1.02)',opacity:1,offset:.6},
   {transform:'none',opacity:1}
  ],{duration:190,easing:'ease-out'});
 }
}
function juiceKill(b,head){
 shake=Math.max(shake,.3);
 streak=t0-lastKillT<3.5?streak+1:1;lastKillT=t0;
 if(multiplayerMovement()){
  const id=supportId(b),name=b.nm||'Opponent';
  const [headPoint,bodyPoint]=hitPts(b),point=head?headPoint:bodyPoint;
  burst(point,14,head?0xffb45c:0xf1b995,5,.32,.084);
  burst(point,5,0xffedce,3,.24,.055);
  mpCombatCue('ELIMINATED '+name,(b.net&&!b.hb&&peerLooks.get(id))||ballotLook(b.nm||id));
  bulletHitAnimation?.cancel();
  hudHit.className='on eliminated'+(head?' hd':'');hmT=.245;
  snd(eliminationSound);
  if(head)snd(eliminationAccent.head);
  if(streak>1)snd(eliminationAccent.chain);
  if(typeof haptic==='function')haptic(.38,80,.22,'right');
  return;
 }
 burst(V(b.x,1,b.z),26,0xb5452e,7,.9,.18);
 burst(V(b.x,1.4,b.z),8,0x62e0f0,5,.7,.1);
 beep(1200,.12,'triangle',.07);setTimeout(()=>beep(1700,.14,'triangle',.06),70);
 const names=['','Headshot!','Double Kill!','Triple Kill!','Overkill!','Killing Spree!'];
 msg(streak>1?names[Math.min(streak,5)]:head?names[1]:'+1 Kill',1.3);
}
let controlsHintTimer=0;
function juiceReset(){
 resetBulletDamageCue();bulletHitAt=-1;bulletHitHead=false;streakHitPending=false;bulletHitAnimation?.cancel();hudHit.className='';
 if(burstMesh){burstMesh.count=0;burstMesh.visible=false}
 else for(const part of pts)S.remove(part.mesh);
 burstPool.push(...pts);pts.length=0;streak=0;lastKillT=-9;shake=0;
 eliminationCue.hidden=true;eliminationUntil=0;
 const hint=$('#hint'),briefed=!mpRoundOpening.hidden;
 clearTimeout(controlsHintTimer);
 const showControls=!briefed||isTouch||usingPad;
 hint.style.opacity=showControls?1:0;
 if(showControls)controlsHintTimer=setTimeout(()=>{hint.style.opacity=0},11000);
 if(briefed)$('#notes')?.replaceChildren();
 else msg(practiceSession?'Static and moving targets from 10 to 50 m':MODES[mode]||'First to 15 kills',3);
}
function juiceTick(dt){
 shake*=Math.exp(-9*dt);
 if(shake>.01){
  const weight=shake*shk;
  C.position.x+=weight*(Math.sin(t0*57)*.025+Math.sin(t0*89)*.008);
  C.position.y+=weight*(Math.sin(t0*72)*.026+Math.sin(t0*103)*.006);
  C.rotation.z+=weight*Math.sin(t0*66)*.017;
 }
 fk*=Math.exp(-10*dt);
 const targetFov=fovBase*(1-ST.ads*ST.zoom)+fk*2.4+(P.sprG||0)*3.8;
 const nextFov=splitCameraFov(targetFov,C.aspect),fovDelta=nextFov-C.fov;
 if(Math.abs(fovDelta)>.0001){C.fov+=fovDelta*Math.min(1,dt*10);C.updateProjectionMatrix()}
 flashL*=Math.exp(-28*dt);muz.intensity=flashL*3;sw.x*=Math.exp(-8*dt);sw.y*=Math.exp(-8*dt);gun.rotation.y=sw.x;gun.rotation.z=sw.x*.5+sw.y*.3+rlRoll();
 if(P.hp<P.mhp*.35&&!P.dead)dmA=Math.max(dmA,.22+.12*Math.sin(t0*6));
 for(const b of bots)if(b.fl>0){b.fl-=dt;for(const c of b.m.children)if(c.material&&c.material.emissive)c.material.emissive.setHex(b.fl>0?0x999999:0)}
 if(pts.length){
  let count=0,compacted=false;
  for(let i=0;i<pts.length;i++){
   const part=pts[i];part.l-=dt;
   if(part.l<=0){if(part.mesh)S.remove(part.mesh);burstPool.push(part);compacted=true;continue}
   part.v.y-=16*dt;part.p.addScaledVector(part.v,dt);
   if(part.p.y<.05){part.p.y=.05;part.v.multiplyScalar(.4);part.v.y=0}
   const scale=part.s*Math.min(1,part.l/part.life*1.6);
   if(burstMesh){
    burstMesh.setMatrixAt(count,burstMatrix.makeScale(scale,scale,scale).setPosition(part.p));
    if(compacted)burstMesh.setColorAt(count,part.color);
   }else{part.mesh.position.copy(part.p);part.mesh.scale.setScalar(scale)}
   pts[count++]=part;
  }
  pts.length=count;
  if(burstMesh){
   burstMesh.count=count;burstMesh.visible=count>0;
   burstMesh.instanceMatrix.needsUpdate=true;
   if(compacted)burstMesh.instanceColor.needsUpdate=true;
  }
 }}
function endGame(t){if(over||nukeFinale&&t!=='Disconnected')return;skNukeClear();skTabletClose();stopArenaLoops(true);if(netOn&&isHost&&(mode!='Private'||NUKE_BY))mpEnd(t);over=1;run=0;paused=0;won=t=='Victory';document.exitPointerLock&&document.exitPointerLock();const sc=mode=='Slayer'?Math.max(0,3000-Math.round(t0*10)):kills*100+(mode=='Survival'?wave*50:mode=='Zombies'&&zq?zq.r*200:0),k='sd-best-'+mode+(sel.map===JUPITER_MAP?LEGACY_JUPITER_MAP:sel.map);let best=0,nb='';try{if(!window.SD_MOD_SESSION){best=+localStorage.getItem(k)||0;if(sc>best){localStorage.setItem(k,sc);nb=' · New best!'}}}catch(e){}
 const xp=awardXP();
 passFinishMatch(t);
 if(!window.SD_MOD_SESSION&&mode!='Zombies'&&mode!='Survival'){chEv('matches');if(won)chEv('wins')}
 saveCombatRecord(t);clearSquadMarks();finStart(t,sc,nb,xp);sdGameRuntime?.end(t,sc)}

/* ===================== features.js ===================== */
/* Match feedback, radar, and weapon progression. */
W.RL={n:'Rocket Launcher',d:1,r:1.1,m:2,sp:.002,rc:8,pel:1,au:0,rl:2.5,len:.7,col:0x7a3a2a,noAttachments:true,ex:{R:7,d:140,imp:0,w:'RL'}};
W.LO={n:'Lock-On Rocket Launcher',d:330,r:1.25,m:1,rs:2,sp:0,rc:6,pel:1,au:0,rl:2.75,len:.86,col:0x52675d,noAttachments:true};
W.SN={n:'Sniper Rifle',d:110,r:.9,m:4,sp:.0005,rc:6,pel:1,au:0,rl:3,len:.8,col:0x2a2f4a};
var ks=0,q=[],uav=0,mxp=0,mn=0,src='';
function featReset(){ks=0;q=[];uav=0;mxp=0;mUps=[];mCost=need();mn=0;$('#kf').innerHTML=''}
function feed(t){
 const row=document.createElement('div'),separator=t.indexOf(' ▸ ');
 if(separator>=0){
  const source=document.createElement('span'),target=document.createElement('span'),mark=document.createElement('i');
  source.textContent=t.slice(0,separator);target.textContent=t.slice(separator+3);
  mark.textContent='›';mark.setAttribute('aria-hidden','true');
  row.className='kill-line';row.append(source,mark,target);
 }else row.textContent=t;
 const list=$('#kf');list.prepend(row);
 while(list.children.length>4)list.lastChild.remove();
 setTimeout(()=>row.remove(),4500);
}
function featKill(b,head){ks++;if(PK('Quick Fix')&&run&&!P.dead){const heal=P.hp<P.mhp||P.sh<P.msh;P.hp=P.mhp;P.sh=P.msh;if(heal){beep(740,.07,'sine',.07);beep(1100,.1,'sine',.06);const f=$('#flash');if(f){f.style.transition='none';f.style.background='rgba(70,255,140,.35)';f.style.opacity=1;requestAnimationFrame(()=>{f.style.transition='opacity .5s';f.style.opacity=0})}msg('QUICK FIX',1)}}wkill(srcK);const x=killXP(head);feed(`You ▸ ${b.hb?b.nm:b.net?names[b.id]:b.nm||'Grunt'}  [${src}]${head?' ★':''}${x?'  +'+x:''}`);
 if(typeof skAward=='function')skAward()}
var melee;
function dirInd(b){if(!b)return;bulletDamageSource=null;delete hudDirection.dataset.bullet;hudDirection.style.opacity='';lastDir.set(P.x-b.x,0,P.z-b.z).normalize();const r=Math.atan2(b.x-P.x,b.z-P.z)-(yaw+Math.PI),e=$('#di');e.style.transform=`rotate(${r}rad)`;e.style.animation='none';void e.offsetWidth;e.style.animation='di 1s forwards'}
const radarAtlasSize=640;
let radarMap=null,radarAtlases=new Map(),radarTarget=null,radarRefreshAt=0;
function buildRadarAtlas(ceiling,chart=false){
 const extent=H+(sel.map==='Suburbia'?15:4),scene=new THREE.Scene(),materials=new Map();
 const camera=new THREE.OrthographicCamera(-extent,extent,extent,-extent,1,640);
 camera.up.set(0,0,-1);camera.position.set(0,400,0);camera.lookAt(0,0,0);
 scene.background=new THREE.Color(chart?0x171b19:0x131d24);
 mapG.updateWorldMatrix(true,true);
 mapG.traverseVisible(source=>{
  if(!source.isMesh||source===skyM||source.userData.radarHidden||!source.geometry.attributes.position?.count)return;
  const original=Array.isArray(source.material)?source.material[0]:source.material;
  if(!original||original.transparent||original.depthTest===false)return;
  const tint=original.color??new THREE.Color(0x8796a0);
  const colored=Boolean(source.geometry.attributes.color),key=tint.getHexString()+Number(colored);
  let mat=materials.get(key);
  if(!mat){
   mat=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:colored,
    uniforms:{tint:{value:tint},ceiling:{value:ceiling},chart:{value:chart?1:0}},
    vertexShader:`
    varying vec3 shade;
    varying float elevation;
    uniform vec3 tint;
    void main(){
     vec4 p=vec4(position,1.0);
     shade=tint;
     #ifdef USE_COLOR
     shade*=color;
     #endif
     #ifdef USE_INSTANCING
     p=instanceMatrix*p;
     #endif
     #ifdef USE_INSTANCING_COLOR
     shade*=instanceColor;
     #endif
     vec4 world=modelMatrix*p;
     elevation=world.y;
     gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader:`
    varying vec3 shade;
    varying float elevation;
    uniform float ceiling;
    uniform float chart;
    void main(){
     if(elevation>ceiling||elevation<-2.0)discard;
     float light=dot(shade,vec3(.28,.56,.16));
     float vegetation=clamp((shade.g-max(shade.r,shade.b))*3.3,0.0,.82);
     vec3 ground=mix(vec3(.099,.151,.175),vec3(.225,.316,.346),clamp(light,0.0,1.0));
     vec3 elevated=mix(vec3(.306,.402,.442),vec3(.65,.718,.73),clamp(light*.79+elevation*.016,0.0,.95));
     vec3 tone=mix(ground,elevated,smoothstep(.09,2.55,elevation));
     tone=mix(tone,tone*vec3(.79,1.11,.91),vegetation);
     tone+=clamp(shade.r-shade.b,0.0,.58)*vec3(.12,.062,.015)*smoothstep(.18,.75,elevation);
     float level=smoothstep(.12,2.8,elevation);
     vec3 planGround=mix(vec3(.135,.155,.149),vec3(.295,.324,.278),clamp(light,0.0,1.0));
     vec3 planRoof=mix(vec3(.355,.359,.32),vec3(.69,.677,.596),clamp(light*.82+elevation*.013,0.0,.96));
     vec3 plan=mix(planGround,planRoof,level);
     plan=mix(plan,plan*vec3(.84,1.13,.82),vegetation);
     plan+=clamp(shade.r-shade.b,0.0,.61)*level*vec3(.21,.087,.012);
     float heightSample=clamp((elevation+0.01)/24.0,0.0,.98);
     gl_FragColor=vec4(mix(tone,plan,chart),mix(1.0,heightSample,chart));
    }`
   });
   materials.set(key,mat);
  }
  const mesh=source.isInstancedMesh?source.clone(false):new THREE.Mesh(source.geometry,mat);
  mesh.material=mat;mesh.matrixAutoUpdate=false;mesh.matrix.copy(source.matrixWorld);
  mesh.frustumCulled=false;scene.add(mesh);
 });
 radarTarget??=new THREE.WebGLRenderTarget(radarAtlasSize,radarAtlasSize,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
 const pixels=new Uint8Array(radarAtlasSize*radarAtlasSize*4),before=R.getRenderTarget(),xr=R.xr.enabled;
 try{
  R.xr.enabled=false;R.setRenderTarget(radarTarget);R.clear();R.render(scene,camera);
  R.readRenderTargetPixels(radarTarget,0,0,radarAtlasSize,radarAtlasSize,pixels);
 }finally{
  R.setRenderTarget(before);R.xr.enabled=xr;
  for(const mat of materials.values())mat.dispose();
  for(const mesh of scene.children)if(mesh.isInstancedMesh)mesh.dispose();
 }
 const canvas=document.createElement('canvas');canvas.width=canvas.height=radarAtlasSize;
 const context=canvas.getContext('2d'),frame=context.createImageData(radarAtlasSize,radarAtlasSize);
 const stride=radarAtlasSize*4;
 for(let y=0;y<radarAtlasSize;y++)frame.data.set(pixels.subarray((radarAtlasSize-y-1)*stride,(radarAtlasSize-y)*stride),y*stride);
 if(chart){
  // The height channel gives each real roof and wing an offset shadow on the chart.
  const data=frame.data,edgeRange=radarAtlasSize/(extent*2);
  for(let y=0;y<radarAtlasSize;y++)for(let x=0;x<radarAtlasSize;x++){
   const i=y*stride+x*4,h=data[i+3];
   if(h===255)continue;
   let darkness=0;
   for(let k=1;k<=13;k+=2){
    if(x<k||y<k)break;
    const above=data[i-k*(stride+4)+3],threshold=k*3.8/edgeRange;
    if(above!==255&&above>h+threshold)darkness=Math.max(darkness,.34-k*.010);
   }
   const edge=x>0&&y>0?Math.min(data[i-4+3],data[i-stride+3]):h;
   const lit=edge!==255&&h>edge+10?13:0;
   for(let k=0;k<3;k++)data[i+k]=Math.min(255,data[i+k]*(1-darkness)+lit);
  }
  for(let i=3;i<data.length;i+=4)data[i]=255;
 }else{
  // A narrow contour separates rooftops and wreck sections from the ground beneath them.
  for(let y=1;y<radarAtlasSize-1;y++)for(let x=1;x<radarAtlasSize-1;x++){
   const i=y*stride+4*x,g=frame.data[i+1];
   if(g<71)continue;
   const edge=Math.min(frame.data[i-3],frame.data[i+5],frame.data[i-stride+1],frame.data[i+stride+1]);
   if(g-edge>24)for(let j=0;j<3;j++)frame.data[i+j]=Math.min(255,frame.data[i+j]+24);
  }
 }
 context.putImageData(frame,0,0);
 if(MAPS[sel.map].swim){
  const scale=radarAtlasSize/(2*extent),toPixel=x=>(x+extent)*scale;
  drawQuarryRiverOnMap(context,toPixel,toPixel,scale);
 }
 return {canvas,extent};
}
function radarAtlas(upper=(P.y||0)>3.4,chart=false){
 if(radarMap!==mapG){radarMap=mapG;radarAtlases.clear();radarRefreshAt=0}
 upper=sel.map==='Crash'&&upper;
 const key=(chart?'chart-':'')+(upper?'roof':'ground');
 let atlas=radarAtlases.get(key);
 if(!atlas||voxelActive()&&atlas.revision!==collisionRevision&&gt_>radarRefreshAt){
  atlas=buildRadarAtlas(sel.map==='Crash'&&!upper?2.95:215,chart);
  atlas.revision=collisionRevision;radarAtlases.set(key,atlas);radarRefreshAt=gt_+.36;
 }
 return atlas;
}
function radarAperture(c){c.beginPath();c.rect(3,3,144,144)}
function drawRadarTerrain(c,scale){
 const {canvas,extent}=radarAtlas();
 c.save();c.translate(75,75);c.rotate(yaw);c.scale(scale,scale);c.translate(-P.x,-P.z);
 c.drawImage(canvas,-extent,-extent,2*extent,2*extent);
 c.strokeStyle='#9ab2b162';c.lineWidth=.75/scale;c.setLineDash([2,1.7]);
 c.strokeRect(-H,-H,H*2,H*2);c.restore();
}
function radar(){
 if(!mapG)return;
 const canvas=$('#rd'),c=canvas.getContext('2d'),intel=uav>0||SK.prT>0||SK.advT>0,k=68/(intel?70:28),s=Math.sin(yaw),co=Math.cos(yaw);
 c.setTransform(canvas.width/150,0,0,canvas.height/150,0,0);c.clearRect(0,0,150,150);
 c.save();radarAperture(c);c.clip();
 c.fillStyle='#162128';c.fillRect(0,0,150,150);drawRadarTerrain(c,k);
 const shade=c.createRadialGradient(75,75,47,75,75,99);
 shade.addColorStop(0,'#07161f00');shade.addColorStop(1,'#07161fbb');c.fillStyle=shade;c.fillRect(0,0,150,150);
 c.strokeStyle='#c3d8db23';c.lineWidth=.65;
 for(const r of [24,49]){c.beginPath();c.arc(75,75,r,0,Math.PI*2);c.stroke()}
 const project=(x,z)=>{const dx=x-P.x,dz=z-P.z;return[75+(dx*co-dz*s)*k,75+(dx*s+dz*co)*k]};
 const dot=(x,z,col,r,kind)=>{
  const [px,py]=project(x,z);
  if(px<7||px>143||py<7||py>143)return;
  c.beginPath();
  if(kind==='objective'){c.moveTo(px,py-5);c.lineTo(px+5,py);c.lineTo(px,py+5);c.lineTo(px-5,py);c.closePath()}
  else c.arc(px,py,kind==='tag'?2.5:r,0,Math.PI*2);
  c.fillStyle=kind==='objective'?'#10222b':col;c.fill();
  c.strokeStyle=kind==='objective'?col:'#101b20';c.lineWidth=kind==='objective'?1.6:1;c.stroke();
 };
 for(const f of flags)dot(f.x,f.z,f.team==='A'?'#8ccaef':'#ff957b',4,'objective');
 for(const z of zones)dot(z.x,z.z,z.o==='A'?'#8ccaef':z.o==='B'?'#ff957b':'#ecdec0',4,'objective');
 if(typeof kcTags!=='undefined')for(const tag of kcTags)dot(tag.x,tag.z,tag.red?'#ff917c':'#ffd285',3,'tag');
 skRadar(dot,project,c);
 for(const mark of ST.pings)dot(mark.m.position.x,mark.m.position.z,mark.color,3,'objective');
 c.beginPath();c.moveTo(75,67);c.lineTo(80.6,80);c.lineTo(75,77.5);c.lineTo(69.4,80);c.closePath();
 c.fillStyle='#fff3ce';c.strokeStyle='#0b1b23';c.lineWidth=2;c.stroke();c.fill();
 c.restore();radarAperture(c);c.strokeStyle=intel?'#83c3c9':'#c5dad681';c.lineWidth=1.2;c.stroke();
 const northX=75+s*61,northY=75-co*61;
 c.font='bold 10px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
 c.lineWidth=2.4;c.strokeStyle='#10202a';c.strokeText('N',northX,northY);
 c.fillStyle='#e9e2cd';c.fillText('N',northX,northY);
}

function featTick(dt){uav-=dt;
 const w=cw();if(w&&w.pw&&w.k!=='KEY'&&w.mag<=0&&w.res<=0&&rel<=0){wp.splice(cur,1);cur=0;setGun()}
 ksHud();radar();camoFx()}

/* ===================== vmp.js ===================== */
/* ---------- VMP: very fast SMG with a custom model (long mag, top rail, toothed muzzle drum, gold accents) ---------- */
W.VMP={n:'VMP-X',d:24,r:.042,m:36,sp:.03,rc:.5,pel:1,au:1,rl:1.8,len:.55,col:0x23262b};PRI.push('VMP');
var vmpG=new THREE.Group(),dk=new THREE.MeshLambertMaterial({color:0x15171a}),gd=new THREE.MeshLambertMaterial({color:0xc9a94d});
var bp=(g,w,h,d,x,y,z,m,rx)=>{const p=new THREE.Mesh(g||bg,m);if(!g)p.scale.set(w,h,d);p.position.set(x,y,z);if(rx)p.rotation.x=rx;vmpG.add(p);return p};
bp(0,.06,.035,.38,0,.072,-.27,dk);mkSights(vmpG,'VMP',{yt:.125,yb:.09,yf:.09,zr:-.12,zf:-.44});bp(0,.084,.03,.18,0,.03,-.32,gd);
bp(new THREE.CylinderGeometry(.02,.022,.12,10),0,0,0,0,0,-.6,dk,Math.PI/2);bp(new THREE.CylinderGeometry(.05,.05,.07,12),0,0,0,0,0,-.5,dk,Math.PI/2);
bp(0,.06,.11,.2,0,-.01,.1,dk);bp(0,.04,.12,.05,0,-.1,-.08,dk,.25);vmpG.userData.mag=[bp(0,.04,.22,.065,0,-.2,-.15,dk,.12),bp(0,.042,.025,.067,0,-.13,-.15,gd,.12)];

/* ===================== raygun.js ===================== */
/* ---------- RayGun: retro sci-fi blaster secondary. One click = one big red beam with splash damage. 20 rounds max. ---------- */
W.CY={n:'Coyote',d:26,r:.085,m:60,sp:.018,rc:1.3,pel:1,au:1,rl:4.2,len:.7,col:0x2e3238};PRI.push('CY');
W.RG={n:'RayGun',d:48,r:.38,m:20,rs:0,sp:.002,rc:3.5,pel:1,au:0,rl:1.6,len:.45,col:0xb02a22,ex:{R:3.2,d:62,imp:0,w:'RG',c:0xff2a14}};SEC.push('RG');W.CT={n:'1911',d:30,r:.16,m:8,sp:.006,rc:2.2,pel:1,au:0,rl:1.5,len:.32,col:0x1d2128};SEC.push('CT');
var rgG=new THREE.Group(),rm=new THREE.MeshLambertMaterial({color:W.RG.col}),rgSteel=new THREE.MeshLambertMaterial({color:0x9aa0a6}),rgBrass=new THREE.MeshLambertMaterial({color:0xc9a94d}),rgGlow=new THREE.MeshBasicMaterial({color:0xff3030}),rgGauge=new THREE.MeshBasicMaterial({color:0xffb454});
var rp=(g,x,y,z,m,rx,ry,rz,glow)=>{const p=new THREE.Mesh(g,m);p.position.set(x,y,z);p.rotation.set(rx||0,ry||0,rz||0);if(glow)p.userData.glow=1;rgG.add(p);return p},
 rbx=(w,h,d,x,y,z,m,rx)=>{const p=rp(bg,x,y,z,m,rx);p.scale.set(w,h,d)},cy=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,12),tor=(r,t)=>new THREE.TorusGeometry(r,t,6,14),P2=Math.PI/2;
rp(new THREE.SphereGeometry(.075,16,12),0,.015,.03,rm);rbx(.06,.06,.22,0,-.01,-.06,rm);rbx(.018,.05,.16,0,.062,-.1,rm,.15);
rp(cy(.045,.045,.012),-.07,.015,.03,rgGauge,0,0,P2,1);rbx(.004,.03,.004,-.077,.02,.03,rgSteel,0);
rp(cy(.004,.004,.09),-.062,.052,.02,rgBrass,0,0,1.05);rp(cy(.004,.004,.09),.062,.052,.02,rgBrass,0,0,-1.05);rp(cy(.0035,.0035,.07),-.04,.088,.0,rgBrass,P2,0,.5);rp(cy(.0035,.0035,.07),.04,.088,.0,rgBrass,P2,0,-.5);
rp(cy(.032,.032,.22),0,.012,-.22,rgGlow,P2,0,0,1);for(const z of[-.15,-.22,-.29])rp(tor(.043,.008),0,.012,z,rgBrass);
rp(cy(.012,.012,.16),0,.012,-.38,rgSteel,P2);rp(cy(.06,.022,.12),0,.012,-.46,rm,-P2);rp(tor(.058,.005),0,.012,-.515,rgBrass);rp(new THREE.SphereGeometry(.012,8,6),0,.012,-.54,rgGlow,0,0,0,1);
rbx(.045,.15,.06,0,-.115,.03,rm,-.25);for(let i=0;i<5;i++){const y=-.07-.025*i;rbx(.048,.008,.064,0,y,.03-(y+.115)*.25,rgSteel,-.25)}
mkSights(rgG,'RG',{yt:.17,yb:.086,yf:.052,zr:.043,zf:-.36});rbx(.01,.012,.1,0,-.075,-.1,rgSteel);rbx(.01,.045,.012,0,-.098,-.145,rgSteel);
rgG.position.set(0,.02,.05);
{const cell=new THREE.Mesh(bg,rgGlow),cap=new THREE.Mesh(bg,rgBrass);cell.scale.set(.045,.07,.045);cell.position.set(0,.1,.085);cap.scale.set(.05,.014,.05);cap.position.set(0,.14,.085);cell.userData.glow=cap.userData.glow=1;rgG.add(cell,cap);rgG.userData.mag=[cell,cap]}
/* red beam + blaster sound */
var bmG=new THREE.CylinderGeometry(1,1,1,10);
function rgBeam(o,d,len,raw){const s=raw?o.clone():o.clone().add(d.clone().multiplyScalar(.7)).add(V(0,-.12,0)),e=o.clone().add(d.clone().multiplyScalar(len)),mid=s.clone().add(e).multiplyScalar(.5),L=s.distanceTo(e),dir=e.clone().sub(s).normalize();
 for(const[r,c,op]of[[.1,0xff1a0a,.6],[.04,0xffe2c8,.95]]){const m=new THREE.Mesh(bmG,new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:op}));m.position.copy(mid);m.scale.set(r,L,r);m.quaternion.setFromUnitVectors(V(0,1,0),dir);S.add(m);fx.push({m,l:.16,fade:op,r})}}
function pew(a=1,context,output){try{const audio=context||(ac??=new AudioContext());const t=audio.currentTime,out=audio.createGain();out.gain.value=vol*a*.6;out.connect(output||PlayerAudio.output(audio));
 const env=(g,t0,at,pk,hold,dec)=>{g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(pk,t0+at);g.gain.setValueAtTime(pk,t0+at+hold);g.gain.exponentialRampToValueAtTime(.0001,t0+at+hold+dec)},
 nb=pew.nb&&pew.nb.sampleRate==audio.sampleRate?pew.nb:(pew.nb=(()=>{const n=audio.sampleRate*.5|0,b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return b})());
 /* peh: a soft lip-pop */
 {const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();s.buffer=nb;f.type='bandpass';f.frequency.value=1900;f.Q.value=1.3;env(g,t,.002,.55,0,.045);s.connect(f);f.connect(g);g.connect(out);s.start(t);s.stop(t+.06);
  const o=audio.createOscillator(),og=audio.createGain();o.type='sine';o.frequency.setValueAtTime(420,t);o.frequency.exponentialRampToValueAtTime(150,t+.05);env(og,t,.002,.5,0,.05);o.connect(og);og.connect(out);o.start(t);o.stop(t+.07)}
 /* shoe: a breathy swish that falls from bright to dark */
 {const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();s.buffer=nb;f.type='bandpass';f.Q.value=2.2;f.frequency.setValueAtTime(3400,t+.02);f.frequency.exponentialRampToValueAtTime(1000,t+.22);env(g,t+.02,.03,.34,.03,.17);s.connect(f);f.connect(g);g.connect(out);s.start(t+.02);s.stop(t+.3)}
 /* euw: a sawtooth through two moving formants (oo to ee-oh to oo) while its pitch falls from a shriek to a growl */
 {const t0=t+.05,o=audio.createOscillator(),f1=audio.createBiquadFilter(),f2=audio.createBiquadFilter(),g=audio.createGain(),mix=audio.createGain();o.type='sawtooth';o.frequency.setValueAtTime(1100,t0);o.frequency.exponentialRampToValueAtTime(420,t0+.12);o.frequency.exponentialRampToValueAtTime(150,t0+.4);
  f1.type='bandpass';f1.Q.value=5;f1.frequency.setValueAtTime(330,t0);f1.frequency.linearRampToValueAtTime(720,t0+.13);f1.frequency.linearRampToValueAtTime(360,t0+.38);
  f2.type='bandpass';f2.Q.value=6;f2.frequency.setValueAtTime(2300,t0);f2.frequency.linearRampToValueAtTime(1000,t0+.16);f2.frequency.linearRampToValueAtTime(760,t0+.38);
  mix.gain.value=1.6;o.connect(f1);o.connect(f2);f1.connect(mix);f2.connect(mix);env(g,t0,.012,.6,.1,.27);mix.connect(g);g.connect(out);o.start(t0);o.stop(t0+.45);
  const b=audio.createOscillator(),bg=audio.createGain();b.type='sine';b.frequency.setValueAtTime(560,t0);b.frequency.exponentialRampToValueAtTime(75,t0+.4);env(bg,t0,.01,.3,.08,.3);b.connect(bg);bg.connect(out);b.start(t0);b.stop(t0+.45);
  const c=audio.createOscillator(),cg=audio.createGain();c.type='triangle';c.frequency.setValueAtTime(3600,t0);c.frequency.exponentialRampToValueAtTime(900,t0+.14);env(cg,t0,.004,.1,0,.14);c.connect(cg);cg.connect(out);c.start(t0);c.stop(t0+.2)}}catch(e){}}

/* ===================== worldgun.js ===================== */
/* ---------- weapons held by bots and other players: 3D model in their hands, muzzle flash, tracers from the barrel, positional shot sounds ---------- */
var WG={AR:[.95,0x3a4a52,1,0xb8651f],SMG:[.6,0x5a4a40,0,0x222222],BR:[.95,0x2f4a3a,1,0x222222],SG:[.9,0x6a5a2a,1,0x222222],VMP:[.65,0x23262b,1,0x222222],MG:[.5,0x1b2027,0,0x222222],CT:[.35,0x1d2128,0,0x222222],MP:[.4,0x3a3a4a,0,0x222222],CY:[1,0x2e3238,1,0x222222],RL:[1.1,0x7a3a2a,1,0x222222],LO:[1.13,0x52675d,1,0x9df7e4],SN:[1.2,0x2a2f4a,1,0x222222],RG:[.55,0xb02a22,0,0xff3030]};
var fMat=new THREE.MeshBasicMaterial({color:0xffe08a}),fMatR=new THREE.MeshBasicMaterial({color:0xff4040}),BOTGUNS=['AR','SMG','BR','SG','VMP','MG','MP','RG','CY','CT','AN'];
Object.assign(WG,{VA:[.94,W.VA.col,1],BP:[.82,W.BP.col,1],KTS:[.76,W.KTS.col,1],RD:[.62,W.RD.col,1],HC:[.42,W.HC.col,0],HCA:[.5,W.HCA.col,0],OH:[1.07,W.OH.col,1]});
BOTGUNS.push('VA','BP','KTS','RD','HC','OH');
/* magazine per weapon: [width, height, depth, y, z (fraction of gun length), tilt, colour]. Light colours so they read against the dark bodies */
/* pump-action shotgun modelled on the reference picture: ventilated rib barrel, magazine tube with end cap, ribbed wooden pump, steel receiver with brown plate, trigger guard, wooden stock. Built along +z (muzzle at z=.9); the pump pieces are returned in userData.pump so they can slide */
function mkSG(g,rm){const M=c=>new THREE.MeshLambertMaterial({color:c}),steel=rm||M(0x555a62),wood=M(0x9a602b),dwood=M(0x5c3a1c),gm=M(0x2b3037),blk=M(0x14171a),rib=M(0x424950),
  box=(w,h,d,x,y,z,m,rx)=>{const o=new THREE.Mesh(bg,m);o.scale.set(w,h,d);o.position.set(x,y,z);if(rx)o.rotation.x=rx;g.add(o);return o};
 box(.062,.09,.24,0,0,.04,steel);box(.066,.028,.08,0,.02,.09,blk);box(.066,.04,.05,0,-.005,-.03,M(0x7a3f2b));
 box(.04,.04,.78,0,.036,.51,gm);box(.022,.01,.7,0,.061,.5,blk);for(let i=0;i<12;i++)box(.03,.012,.016,0,.066,.2+i*.05,rib);
 box(.05,.05,.024,0,.036,.894,blk);
 const t=new THREE.Mesh(new THREE.CylinderGeometry(.017,.017,.56,10),M(0x3a4047));t.rotation.x=Math.PI/2;t.position.set(0,-.012,.38);g.add(t);box(.044,.044,.03,0,-.012,.675,blk);
 const pump=[box(.074,.066,.26,0,-.016,.36,wood),box(.076,.07,.02,0,-.016,.49,dwood)];for(const z of[.27,.31,.35,.39,.43])pump.push(box(.078,.012,.012,0,-.016,z,dwood));
 box(.012,.012,.09,0,-.068,.02,gm);box(.012,.034,.012,0,-.05,.062,gm);box(.012,.034,.012,0,-.05,-.025,gm);box(.008,.026,.008,0,-.05,.02,steel);
 box(.052,.08,.15,0,-.035,-.15,wood,-.08);box(.048,.115,.3,0,-.07,-.3,wood,-.14);box(.05,.135,.018,0,-.105,-.46,M(0x2a2018),-.14);box(.01,.02,.016,0,-.135,-.37,M(0xaaaaaa));
 mkSights(g,'SG',{yt:.098,yb:.066,yf:.066,zr:.23,zf:.885});g.userData.a={r:[0,-.1,-.06],l:[0,-.075,.36],m:[0,-.1,.08]};g.userData.mags=[];g.userData.pump=pump;return g}
/* Coyote: LMG modelled on the reference picture: blocky muzzle device with two bores, striped shroud, forward handle, big drum magazine and an open-frame stock around an energy tube. Built along +z, muzzle at z=.95 */
function mkCY(g,rm){const M=c=>new THREE.MeshLambertMaterial({color:c}),body=rm||M(0x2e3238),dk=M(0x24282d),md=M(0x3a3f46),lt=M(0x6a6f75),tan=M(0xc9a46a),blk=M(0x0b0b0c),
  box=(w,h,d,x,y,z,m,rx,ry)=>{const o=new THREE.Mesh(bg,m);o.scale.set(w,h,d);o.position.set(x,y,z);if(rx)o.rotation.x=rx;if(ry)o.rotation.y=ry;g.add(o);return o},
  cyl=(r,h,x,y,z,m,ax)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,12),m);if(ax)o.rotation.x=Math.PI/2;o.position.set(x,y,z);g.add(o);return o};
 box(.1,.12,.44,0,0,.1,body);box(.125,.07,.62,0,.095,.42,md);for(const z of[.28,.46,.64])box(.04,.008,.2,0,.134,z,tan,0,.6);
 box(.1,.09,.5,0,-.012,.55,dk);box(.04,.03,.42,0,-.07,.58,lt);box(.02,.05,.02,0,-.1,.42,lt);box(.02,.05,.02,0,-.1,.6,lt);box(.025,.02,.2,0,-.125,.51,lt);
 box(.15,.15,.16,0,0,.87,md);box(.045,.05,.012,-.035,0,.957,blk);box(.045,.05,.012,.035,0,.957,blk);mkSights(g,'CY',{yt:.205,yb:.13,yf:.13,zr:.14,zf:.745});
 box(.05,.14,.07,0,-.13,0,dk,.25);box(.012,.012,.1,0,-.085,.12,dk);box(.012,.035,.012,0,-.07,.17,dk);box(.012,.035,.012,0,-.07,-.05,dk);
 box(.03,.03,.38,0,.08,-.3,dk);box(.03,.03,.34,0,-.06,-.28,dk,-.12);box(.035,.2,.03,0,0,-.47,dk);cyl(.02,.3,0,.01,-.3,M(0xd9b0c4),1);
 box(.1,.05,.1,0,-.095,.3,dk);
 const drum=cyl(.085,.2,0,-.19,.28,md),cap=cyl(.075,.025,0,-.3,.298,dk);drum.rotation.x=cap.rotation.x=-.18;
 g.userData.a={r:[0,-.13,0],l:[0,-.115,.51],m:[0,-.19,.28]};g.userData.mags=[drum,cap];return g}
/* 1911: single-stack semi-auto pistol modelled on the reference picture: blued slide with rear serrations, spur hammer, beavertail, checkered wood grips with screws, trigger guard. Built along +z, muzzle at z=.35 */
function mk1911(g,rm){const M=c=>new THREE.MeshLambertMaterial({color:c}),sl=rm||M(0x1d2128),fr=M(0x2a2f36),wood=M(0x7b3f1d),dwood=M(0x5a2c12),blk=M(0x0c0d0f),steel=M(0x8a9098),
  box=(w,h,d,x,y,z,m,rx)=>{const o=new THREE.Mesh(bg,m);o.scale.set(w,h,d);o.position.set(x,y,z);if(rx)o.rotation.x=rx;g.add(o);return o};
 box(.032,.04,.33,0,.036,.17,sl);box(.034,.004,.3,0,.056,.17,blk);for(let i=0;i<6;i++)box(.034,.034,.006,0,.038,.012+i*.014,blk);
 box(.024,.022,.03,0,.03,.345,fr);mkSights(g,'CT',{yt:.077,yb:.058,yf:.058,zr:.03,zf:.33});
 box(.03,.028,.24,0,.0,.13,fr);box(.034,.01,.1,0,.0,.2,fr);
 box(.03,.1,.052,0,-.07,.0,fr,.26);box(.007,.092,.046,.0185,-.07,.0,wood,.26);box(.007,.092,.046,-.0185,-.07,.0,wood,.26);for(const s of[-1,1])box(.008,.016,.016,s*.0195,-.045,.0,dwood,.26);
 box(.028,.016,.05,0,.018,-.035,fr,-.2);box(.01,.02,.016,0,.054,-.022,sl,.5);
 box(.01,.01,.075,0,-.03,.083,fr);box(.01,.03,.01,0,-.015,.12,fr);box(.006,.02,.008,0,-.018,.063,steel);box(.004,.012,.03,.017,.014,.07,steel);
 const mg=[box(.026,.02,.05,0,-.125,-.012,blk,.26),box(.024,.04,.042,0,-.1,-.004,fr,.26)];
 g.userData.a={r:[0,-.051,-.01],l:[0,-.103,.008],m:[0,-.11,-.008],pd:[0,-.18,-.046],ho:[0,-.023,0]};g.userData.mags=mg;return g}
/* Revolver: 6 inch blued double-action modelled on the reference picture: vented rib barrel with underlug, ramp front sight, fluted cylinder, spur hammer, walnut grips with gold medallion */
function mkRV(g,rm){const M=c=>new THREE.MeshLambertMaterial({color:c}),bl=rm||M(0x1b2027),fr=M(0x242a32),wood=M(0x6a3d1c),dw=M(0x4a2810),blk=M(0x0b0c0e),gold=M(0xd4b24c),
  box=(w,h,d,x,y,z,m,rx)=>{const o=new THREE.Mesh(bg,m);o.scale.set(w,h,d);o.position.set(x,y,z);if(rx)o.rotation.x=rx;g.add(o);return o};
 box(.026,.032,.34,0,.044,.36,bl);box(.014,.01,.34,0,.066,.36,blk);for(let i=0;i<5;i++)box(.016,.012,.03,0,.07,.24+i*.06,fr);box(.026,.03,.27,0,.013,.34,bl);box(.014,.014,.04,0,.018,.505,blk);
 mkSights(g,'MG',{yt:.1,yb:.078,yf:.071,zr:.012,zf:.5});box(.028,.036,.012,0,.043,.535,fr);
 box(.034,.075,.15,0,.03,.07,fr);box(.03,.016,.16,0,.07,.07,bl);
 const cy=new THREE.Mesh(new THREE.CylinderGeometry(.036,.036,.06,12),bl);cy.rotation.x=Math.PI/2;cy.position.set(0,.036,.11);g.add(cy);
 for(let i=0;i<6;i++){const a=i/6*6.283,f=box(.007,.012,.062,Math.sin(a)*.037,.036+Math.cos(a)*.037,.11,blk);f.rotation.z=-a}
 box(.01,.04,.018,0,.07,-.035,fr,-.55);box(.006,.03,.014,0,.05,-.02,fr,-.3);
 box(.034,.108,.062,0,-.065,-.042,wood,.3);box(.01,.08,.012,.0,-.07,-.075,bl,.3);for(const s of[-1,1])box(.006,.016,.016,s*.0195,-.05,-.042,gold,.3);for(const s of[-1,1])box(.004,.09,.05,s*.0185,-.07,-.042,dw,.3);
 box(.01,.01,.09,0,-.03,.068,fr);box(.01,.034,.01,0,-.016,.112,fr);box(.006,.022,.008,0,-.012,.05,blk);box(.014,.016,.03,0,.008,.0,fr);
 g.userData.a={r:[0,-.062,-.05],l:[0,-.108,-.04],m:[0,.036,.11]};g.userData.mags=[];return g}
/* iron sights: thin, not blocky. ap = rear aperture (two uprights + top and bottom bar, hole in the middle) with a front post inside protective ears;
   otherwise a rear notch (two thin blocks with a gap) with a front blade. yt is the height of the sight line (aperture centre / top of the notch and blade tip),
   yb the surface the rear sight stands on, yf the surface the front sight stands on, zr / zf the positions along the gun. Coordinates are in the group's own space. */
function modelWeapon(k,finish,g){
 const build=MODELS[k]||({MG:mkRV,CT:mk1911,SG:mkSG,CY:mkCY,MVR:mkMVR})[k]||MODELS.AR;
 return build(g,finish);
}
const weaponTemplates=new Map();
function gunCopy(template){
 const nodes=new Map();
 function copy(original){
  const node=original.isMesh?new THREE.Mesh(original.geometry,original.material):new THREE.Group();
  nodes.set(original,node);
  node.name=original.name;node.position.copy(original.position);node.quaternion.copy(original.quaternion);node.scale.copy(original.scale);
  node.visible=original.visible;node.castShadow=original.castShadow;node.receiveShadow=original.receiveShadow;node.frustumCulled=original.frustumCulled;
  node.userData={...original.userData};
  for(const child of original.children)node.add(copy(child));
  return node;
 }
 const model=copy(template);
 for(const property of ['mags','pump','units','breakAction','rotors','keyReload','keyGlow'])if(template.userData[property])model.userData[property]=template.userData[property].map(node=>nodes.get(node));
 return model;
}
function buildGun(k,finish){
 const key=k+'|'+(finish?.uuid||'');
 let template=weaponTemplates.get(key);
 if(!template){
  template=modelWeapon(k,finish,new THREE.Group());
  const data=template.userData;
  if(!data.authored)weldModel(template);
  data.fit=holdFit(template);
  if(LX.mergeRig){
   data.mountBounds=attMuzzle(template,1);
   LX.mergeRig(template,{hip:[...(data.mags||[]),...(data.pump||[]),...(data.breakAction||[]),...(data.rotors||[]),...(data.keyReload||[]),...(data.keyGlow||[])]});
  }
  if(weaponTemplates.size>=100)weaponTemplates.delete(weaponTemplates.keys().next().value);
  weaponTemplates.set(key,template);
 }
 return gunCopy(template);
}
/* where a held weapon sits on a character: scaled so the distance from the stock (or grip, for pistols) to the foregrip is within the arm's reach, stock in the shoulder pocket for rifles, arms extended for pistols */
function holdFit(g){const bb=new THREE.Box3().setFromObject(g),A=g.userData.a||{},rz=(A.r||[0,0,0])[2],lz=(A.l||[0,0,rz+.4])[2],minz=bb.min.z,len=Math.max(.2,bb.max.z-minz),s=Math.min(1,.62/Math.max(.3,lz-minz),1.0/len),stock=minz<-.18;return{s,gz:stock?.1-minz*s:.46-rz*s,mz:bb.max.z}}
function setHeld(b,k,cm,at,pap=0){cm=typeof cm==='string'?cm:'';at=Array.isArray(at)?at:[];const ak=at.join(','),charm=b.net&&!b.hb?peerLooks.get(b.id)?.charm:'';if(!hasOwn(W,k)||(b.wk==k&&b.hg&&(b.cm||'')==cm&&(b.at||'')==ak&&b.papStage===pap&&b.charm===charm))return;if(b.hg)b.m.remove(b.hg);b.wk=k;b.cm=cm;b.at=ak;b.charm=charm;b.papStage=pap;b.hg=buildGun(k,pap?zPapMat(pap):camoRm(k,cm));b.hold=b.hg.userData.fit;if(at&&at.length&&typeof attApply=='function')try{attApply(b.hg,k,at,1)}catch(e){}addPassCharm(b.hg,charm);b.hg.position.set(.12,1.3,.18);b.m.add(b.hg)}
function weaponMuzzleLocal(model){
 const data=model.userData;
 if(data.attachmentExit||data.barrelExit)return data.attachmentExit||data.barrelExit;
 if(!data.muzzleBase){
  const source=data.muzzle||attMuzzle(model,1);
  data.muzzleBase={x:source.x||0,y:Number.isFinite(source.y)?source.y:0,
   z:Number.isFinite(source.z??source.tip)?source.z??source.tip:0};
 }
 return data.muzzleBase;
}
function weaponMuzzleWorld(model,hand=0){
 const barrel=model.userData.units?.[hand]||model;
 const point=weaponMuzzleLocal(barrel);
 barrel.updateWorldMatrix(true,false);
 return barrel.localToWorld(V(point.x,point.y,point.z));
}
function muzzle(b,hand=0,k=b.wk){
 if(b.hg&&b.wk===k)return weaponMuzzleWorld(b.hg,hand);
 const l=(WG[k]||WG.AR)[0],r=b.m.rotation.y,ox=.12,oz=.18+l*1.05,s=Math.sin(r),c=Math.cos(r);
 return V(b.x+ox*c+oz*s,(b.y||0)+1.36-.3*(b.pc||0)-.42*(b.psl||0)-1.05*(b.pp||0),b.z-ox*s+oz*c);
}
function muzzleFlash(p,k,strength=1){if(strength<=.1)return;const m=new THREE.Mesh(sg,k=='RG'?fMatR:fMat);m.scale.setScalar((k==='HCA'?.235:W[k]?.pel>1?.22:.13)*strength);m.position.copy(p);S.add(m);fx.push({m,l:.05})}
function otherSnd(k,p,pap=0,suppressed=false){const v=Math.max(0,1-p.distanceTo(C.position)/55);if(v<.06)return;if(suppressed){return snd(suppressedShot,v*.62)}if(k==='KEY')return keyshooterSound(v*.85);if(pap)return papSnd({...W[k],k,pap},k==='RG',v);if(k=='RG')return pew(v);if(GS[k])return snd(GS[k],v*.8);noise(k=='SG'?.22:.1,k=='SG'?1800:3500,.3*v);beep(k=='SG'?90:140,.08,'sine',.12*v)}
function remoteShot(b,k,end,col,hand=0,pap=0){const mz=muzzle(b,hand,k),dv=end.clone().sub(mz),L=dv.length();if(L<.1)return;b.viewShot=t0;dv.divideScalar(L);if(k=='RG'){rgBeam(mz,dv,L,1);rgImpact(end)}else if(k==='KEY'){jupiterRemoteVolley(mz,dv,L,pap);if(b.hg?.userData.keyGlow)b.hg.userData.keyPulse=t0}else if(k=='TEA'&&typeof teaBeam=='function'){teaBeam(mz,dv,L,1);JX.tea&&JX.tea(end,W.TEA.ex)}else tr(mz,dv,L,col||PASS_TRACERS[peerLooks.get(b.id)?.tracer]?.color||(k==='HCA'?0xffad55:0xffd27a),k==='HCA'?.103:.07,1);const strength=attachmentFlash(b.at?.split(','));muzzleFlash(mz,k,strength);otherSnd(k,mz,pap,strength<=.1)}
function falloff(w,d){return w.pw||w.k=='RG'?1:Math.max(w.pel>1?.4:.45,1-d/(w.pel>1?30:140))}

/* ===================== anim.js ===================== */
/* ---------- animation + movement: character rig with IK arms, first-person hands, reload animations, mantling, wall jumps ---------- */
var fpG=new THREE.Group(),fpAnchors=null;gun.add(fpG);fpG.visible=false;
var eas=t=>t*t*(3-2*t),rlP=()=>rel>0&&cw()?1-rel/(relT||cw().rl):-1;
function reloadPresentation(p){
 if(p<0)return 0;
 const raise=eas(cl(p/.22,0,1)),lower=eas(cl((1-p)/.24,0,1));
 return raise*lower*(.82+.18*Math.sin(Math.PI*p));
}
const rlBell=()=>reloadPresentation(rlP());
// Keep the reload hand and magazine animation while settling the weapon on the sight line.
const reloadWeaponMotion=()=>rlBell()*(1-eas(ST.ads));
var rlRot=()=>(cw()?.k==='AN'?.18:.42)*reloadWeaponMotion(),rlRoll=()=>(cw()?.k==='AN'?.16:-.3)*reloadWeaponMotion(),
 rlX=()=>(cw()?.k==='AN'?-.024:.1)*reloadWeaponMotion(),
 rlY=()=>(cw()?.k==='AN'?-.035:.03)*reloadWeaponMotion()-(P.mt?.12*Math.sin(Math.PI*P.mt.t/P.mt.d):0);
/* two-bone arm: upper arm and forearm groups meshes hang along -y; ik() points them so the hand reaches H */
const ikSleeveRoot=V(),ikDelta=V(),ikDirection=V(),ikPlane=V(),ikElbow=V(),ikAxis=V(),ikDown=V(0,-1,0);
function ik(S0,H0,hint,arm){
 if(arm.hand)arm.hand.quaternion.identity();
 const L1=arm.L1,L2=arm.L2,d=ikDelta.subVectors(H0,S0);
 const raw=d.length(),dist=cl(raw,Math.abs(L1-L2)+.014,L1+L2-.003);
 const dir=raw>.0001?ikDirection.copy(d).multiplyScalar(1/raw):ikDirection.set(0,-1,0);
 const a=(L1*L1-L2*L2+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,L1*L1-a*a));
 const pr=ikPlane.copy(hint).addScaledVector(dir,-hint.dot(dir));
 if(pr.lengthSq()<1e-6)pr.set(1,0,0).addScaledVector(dir,-dir.x);
 const elbow=ikElbow.copy(S0).addScaledVector(dir,a).addScaledVector(pr.normalize(),h);
 // Reach correction can slide the virtual shoulder in front of the eye.
 // Fit the visible sleeve from behind the camera to the solved elbow.
 const origin=arm.firstPerson?ikSleeveRoot.set(arm.side*.29,-.60,.22):S0;
 ikAxis.subVectors(elbow,origin);
 if(arm.firstPerson)arm.up.scale.y=ikAxis.length()/L1;
 arm.up.position.copy(origin);arm.up.quaternion.setFromUnitVectors(ikDown,ikAxis.normalize());
 arm.fo.position.copy(elbow);
 arm.fo.quaternion.setFromUnitVectors(ikDown,ikAxis.copy(S0).addScaledVector(dir,dist).sub(elbow).normalize());
}
/* Align the opening of the hand with the grip, then solve for the wrist at the exact contact point. */
const gripX=V(),gripY=V(),gripZ=V(),gripWrist=V(),gripShoulder=V(),gripElbow=V(),gripMatrix=new THREE.Matrix4(),gripTurn=new THREE.Quaternion();
const sleeveX=V(),sleeveY=V(),sleeveZ=V(),reloadWristTurn=new THREE.Quaternion();
function gripArm(shoulder,point,hint,arm,axis,side,wristDirection,alignSleeve=false){
 if(!arm.hand){ik(shoulder,point,hint,arm);return}
 const x=gripX.copy(axis).normalize();
 const y=wristDirection?gripY.copy(wristDirection):gripY.subVectors(shoulder,point);
 y.addScaledVector(x,-y.dot(x));
 if(y.lengthSq()<.0001)y.copy(hint).addScaledVector(x,-hint.dot(x));
 y.normalize();
 const z=gripZ.crossVectors(x,y);
 if(!wristDirection&&z.x*side>0){x.negate();z.negate()}
 gripTurn.setFromRotationMatrix(gripMatrix.makeBasis(x,y,z));
 const size=arm.hand.scale.x,wrist=gripWrist.set(0,-.088*size,.03*size).applyQuaternion(gripTurn).negate().add(point);
 const reach=arm.L1+arm.L2-.006,minimum=Math.abs(arm.L1-arm.L2)+.017,distance=shoulder.distanceTo(wrist);
 if(arm.firstPerson&&(distance>reach||distance<minimum)){
  gripShoulder.subVectors(shoulder,wrist);
  if(distance<.0001)gripShoulder.copy(hint);
  shoulder=gripShoulder.setLength(cl(distance,minimum,reach)).add(wrist);
 }
 const elbowHint=wristDirection&&!alignSleeve?gripElbow.copy(y).addScaledVector(hint,.5):hint;
 ik(shoulder,wrist,elbowHint,arm);
 if(alignSleeve){
  // Keep the wrist plate on the back of the glove as the elbow bends.
  sleeveY.set(0,1,0).applyQuaternion(arm.fo.quaternion);
  sleeveZ.copy(z).addScaledVector(sleeveY,-z.dot(sleeveY));
  if(sleeveZ.lengthSq()>.001){
   sleeveX.crossVectors(sleeveY,sleeveZ.normalize());
   arm.fo.quaternion.setFromRotationMatrix(gripMatrix.makeBasis(sleeveX,sleeveY,sleeveZ));
  }
 }
 if(arm.firstPerson&&side<0&&rel>0){
  const handAxis=sleeveY.set(0,1,0).applyQuaternion(gripTurn);
  const foreAxis=sleeveZ.set(0,1,0).applyQuaternion(arm.fo.quaternion);
  const bend=Math.acos(cl(handAxis.dot(foreAxis),-1,1)),limit=.76;
  if(bend>limit){
   const axis=sleeveX.crossVectors(handAxis,foreAxis);
   if(axis.lengthSq()<1e-8)axis.set(1,0,0);
   gripTurn.premultiply(reloadWristTurn.setFromAxisAngle(axis.normalize(),bend-limit));
   wrist.set(0,-.088*size,.03*size).applyQuaternion(gripTurn).negate().add(point);
   ik(shoulder,wrist,elbowHint,arm);
  }
 }
 arm.hand.quaternion.copy(arm.fo.quaternion).invert().multiply(gripTurn);
}
/* ---------- reload 2.0 ----------
   Each weapon reloads in its own way and the part being loaded really travels with the left hand:
   mag     magazine is pulled out, dropped, a fresh one is fetched from the belt, pushed in and slapped home
   shell   shotgun shells are fetched one at a time and pushed into the port under the receiver, then the pump is racked
   rocket  a rocket is fetched and slid into the rear of the launcher
   Poses are in the local space of the host group (camera-held gun for the player, world gun for bots). fz = -1 / +1 is the gun's forward axis. */
var RLK={CT:'mag',CY:'mag',AR:'mag',SMG:'mag',BR:'mag',VMP:'mag',SN:'mag',MG:'mag',MP:'mag',RG:'mag',SG:'shell',RL:'rocket',LO:'rocket',BP:'shell',KTS:'shell',OH:'round'};
const shellLoadStart=.08,shellLoadEnd=.82,shellSeat=.88;
var mb=m=>m.userData.b0||(m.userData.b0={x:m.position.x,y:m.position.y,z:m.position.z,rx:m.rotation.x});
const localTurn=new THREE.Quaternion();
function toLoc(m,v,host){
 const point=v.clone(),chain=[];
 for(let parent=m.parent;parent&&parent!==host;parent=parent.parent)chain.push(parent);
 for(let i=chain.length-1;i>=0;i--){
  const {quaternion,scale}=chain[i];
  point.applyQuaternion(localTurn.copy(quaternion).invert()).divide(scale);
 }
 return point;
}
function slotC(mags,host){
 if(mags.c)return mags.c;
 const center=V();
 for(const m of mags){
  const b=mb(m),point=V(b.x,b.y,b.z);
  for(let parent=m.parent;parent&&parent!==host;parent=parent.parent){
   parent.updateMatrix();point.applyMatrix4(parent.matrix);
  }
  center.add(point);
 }
 return mags.c=center.divideScalar(mags.length);
}
function rlPose(kind,p,A,fz,n,mags,host,pl,cycles){
 const bk=-fz,L0=V(...A.l),o={h:L0.clone(),mo:V(0,0,0),mr:0,mv:1,pv:0,pp:V(0,0,0),pu:V(0,0,bk*(pl||0)),ev:0,cy:0};
 if(p<0){o.h.add(o.pu);return o}
 const M0=mags.length?slotC(mags,host):V(...A.m),Pq=M0.clone().add(V(-.12,-.28,bk*.26));
 if(kind=='mag'){const HO=V(...(A.ho||[0,-.05,0])),D=V(...(A.pd||[0,-.3,0])),Mh=M0.clone().add(HO),Dh=Mh.clone().add(D),Eh=Dh.clone().add(V(-.12,D.y>0?.06:-.1,bk*.04)),carry=h=>{o.h.copy(h);o.mo.copy(h).sub(Mh);o.cy=1};
  if(p<.14)o.h.copy(L0).lerp(Mh,eas(p/.14));
  else if(p<.3)carry(Mh.clone().lerp(Dh,eas((p-.14)/.16)));
  else if(p<.4)carry(Dh.clone().lerp(Eh,eas((p-.3)/.1)));
  else if(p<.58){const t=(p-.4)/.1;const swing=eas(cl((p-.4)/.18,0,1));o.h.copy(Eh).lerp(Pq,swing);o.h.x-=.063*Math.sin(Math.PI*swing);if(t<1){o.mo.copy(Eh).sub(Mh).add(V(-.06*t,-2*t*t,0));o.mr=1.4*t}else o.mv=0}
  else if(p<.66){o.h.copy(Pq);o.mo.copy(Pq).sub(Mh);o.cy=1}
  else if(p<.84){
   const t=eas((p-.66)/.18),loaded=Pq.clone().lerp(Dh,t);
   loaded.x-=.070*Math.sin(Math.PI*t);
   loaded.z+=fz*.047*Math.sin(Math.PI*t);
   carry(loaded);
  }
  else if(p<.91){
   const seat=cl((p-.84)/.07,0,1);
   carry(Dh.clone().lerp(Mh,seat*seat));
  }
  else{
   const release=eas((p-.91)/.09);
   o.h.copy(Mh).lerp(L0,release);o.h.y-=.036*Math.sin(Math.PI*release);
  }
  o.ev=(p>.3?1:0)+(p>.86?1:0)}
 else if(kind=='shell'){const Mh=M0.clone().add(V(0,-.03,0)),c0=shellLoadStart,c1=shellLoadEnd,cs=(c1-c0)/n;
  if(p<c0)o.h.copy(L0).lerp(Mh,eas(p/c0));
  else if(p<c1){const x=(p-c0)/cs,c=Math.floor(x),u=x-c;o.ev=c;
   if(u<.28)o.h.copy(Mh).lerp(Pq,eas(u/.28));
   else if(u<.4){o.h.copy(Pq);o.pv=1;o.pp.copy(Pq)}
   else if(u<.75){o.h.copy(Pq).lerp(Mh,eas((u-.4)/.35));o.pv=1;o.pp.copy(o.h)}
   else if(u<shellSeat){o.h.copy(Mh);const t=(u-.75)/(shellSeat-.75);o.pp.copy(Mh).add(V(0,.03*t,fz*.05*t));o.pv=t<.8?1:0;o.ev=c+1}
   else{o.h.copy(Mh);o.ev=c+1}
   if(o.pv)o.pp.add(V(0,.02,fz*.03))}
  else{const t=(p-c1)/(1-c1),pl2=!cycles||t<.35?0:.11*Math.sin(Math.PI*Math.min(1,(t-.35)/.6));o.pu=V(0,0,bk*pl2);o.h.copy(Mh).lerp(L0,t<.3?eas(t/.3):1).add(o.pu);o.ev=n}}
 else if(kind==='round'){
  const bolt=M0.clone().add(V(-fz*.04,-.013,bk*.058));
  const slide=eas(cl((p-.08)/.18,0,1))*(1-eas(cl((p-.73)/.18,0,1)));
  o.pu.z=bk*.092*slide;
  if(p<.26)o.h.copy(L0).lerp(bolt,eas(p/.16)).add(o.pu);
  else if(p<.43)o.h.copy(bolt).add(o.pu).lerp(Pq,eas((p-.26)/.17));
  else if(p<.68){o.h.copy(Pq).lerp(M0,eas((p-.43)/.25));o.pp.copy(o.h).add(V(0,.017,fz*.028));o.pv=1}
  else if(p<.91)o.h.copy(M0).lerp(bolt,eas((p-.68)/.13)).add(o.pu);
  else o.h.copy(bolt).lerp(L0,eas((p-.91)/.09));
 }
 else{const Rs=M0.clone().add(V(-.07,-.1,bk*.34)),Rm=M0.clone().add(V(0,0,fz*.2));
  if(p<.15)o.h.copy(L0).lerp(Pq,eas(p/.15));
  else if(p<.3){o.h.copy(Pq);o.pv=1}
  else if(p<.55){o.h.copy(Pq).lerp(Rs,eas((p-.3)/.25));o.pv=1}
  else if(p<.8){const t=eas((p-.55)/.25);o.h.copy(Rs).lerp(Rm,t);o.pv=t<.88?1:0}
  else o.h.copy(Rm).lerp(L0,eas((p-.8)/.2));
  if(o.pv)o.pp.copy(o.h).add(V(0,.02,fz*.16));o.ev=(p>.55?1:0)+(p>.8?1:0)}
 return o}
function mkProp(kind,fz){const g=new THREE.Group(),M=c=>new THREE.MeshLambertMaterial({color:c}),cyl=(r,h,c,z)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,10),M(c));m.rotation.x=Math.PI/2;m.position.z=z;g.add(m)};
 if(kind=='shell'){cyl(.02,.075,0xc23b2c,.01);cyl(.0215,.025,0xc9a94d,-.04)}
 else if(kind==='round'){cyl(.01,.057,0xc9a94d,.006);cyl(.012,.009,0xb19042,-.025);cyl(.006,.024,0x9a694c,.044)}
 else{cyl(.032,.34,0x9aa0a6,0);const n=new THREE.Mesh(new THREE.ConeGeometry(.032,.1,10),M(0xc0392b));n.rotation.x=Math.PI/2;n.position.z=.22;g.add(n);for(let i=0;i<3;i++){const f=new THREE.Mesh(bg,M(0x5a5f66));f.scale.set(.07,.008,.06);f.position.z=-.15;f.rotation.z=i*1.047;g.add(f)}}
 g.rotation.y=fz<0?Math.PI:0;g.userData.kind=kind;g.visible=false;return g}
function propFor(host,kind,fz){let pr=host.userData.prop;if(kind!='shell'&&kind!='rocket'&&kind!='round'){if(pr)pr.visible=false;return null}
 if(!pr||pr.userData.kind!=kind){if(pr)host.remove(pr);pr=mkProp(kind,fz);host.add(pr);host.userData.prop=pr}return pr}
/* keep the hand inside the arm's reach; whatever it carries (mag, shell, rocket) is shifted by the same amount so it never floats free of the hand */
function clampHand(o,S0,tw,q,R){const d=tw(o.h).sub(S0),L=d.length();if(L<=R)return;const sc=tw(V(1,0,0)).sub(tw(V(0,0,0))).length()||1,dv=d.multiplyScalar((R/L-1)/sc).applyQuaternion(q.clone().invert());o.h.add(dv);if(o.cy)o.mo.add(dv);if(o.pv)o.pp.add(dv)}
function applyRl(o,mags,pump,host,kind,fz){
 const active=o.pv||o.mr||!o.mv||o.mo.lengthSq()||o.pu.lengthSq();
 const model=host===gun?fpG:host;
 if(!active&&model.userData.restored)return;
 model.userData.restored=!active;
 for(const m of mags){const b=mb(m),d=toLoc(m,o.mo,host);m.position.set(b.x+d.x,b.y+d.y,b.z+d.z);m.rotation.x=b.rx+o.mr;m.visible=!!o.mv}
 if(host===gun){const gm=typeof attFpModel=='function'&&cw()?attFpModel(cw().k):null,G=gm&&gm.children.find(c=>c.userData.att&&c.userData.mg),pv=G&&G.userData.mg;if(pv){const b=pv.userData.mb,d=toLoc({parent:gm},o.mo,host);pv.position.set(b.x+d.x,b.y+d.y,b.z+d.z);pv.rotation.x=o.mr;pv.visible=!!o.mv}}
 for(const m of pump){const b=mb(m),d=toLoc(m,o.pu,host);m.position.set(b.x+d.x,b.y+d.y,b.z+d.z)}
 const pr=propFor(host,kind,fz);if(pr){pr.visible=!!o.pv;if(o.pv)pr.position.copy(o.pp)}}
// The break-action hand targets live in model space so they follow the same hinge and strip in both rigs.
function annihilatorHandPose(model,progress){
 animateAnnihilatorReload(model,progress);
 const p=Math.max(0,progress),[barrel,,strip]=model.userData.breakAction,A=model.userData.a;
 const r=V(...A.r),rest=V(...A.l),l=rest.clone(),rightAxis=V(0,1,.24);
 const axis=V(.06,1,-.09),side=V(.112,-.124,.025),clear=V(.147,-.121,.046);
 const fore=V(.057,.014,.087).applyQuaternion(barrel.quaternion).add(barrel.position);
 const stripGrip=V(.056,-.019,-.002).applyQuaternion(strip.quaternion).add(strip.position);
 const fetch=V(.229,-.305,-.047);
 const step=(a,b,c,d)=>l.copy(a).lerp(b,eas(cl((p-c)/(d-c),0,1)));
 if(p<.09)step(rest,side,0,.09);
 else if(p<.18)step(side,fore,.09,.18);
 else if(p<.315)l.copy(fore);
 else if(p<.385)step(fore,clear,.315,.385);
 else if(p<.5)step(clear,fetch,.385,.5);
 else if(p<.53)step(fetch,stripGrip,.50,.53);
 else if(p<.75)l.copy(stripGrip);
 else if(p<.82)step(stripGrip,clear,.75,.82);
 else if(p<.902)step(clear,fore,.82,.902);
 else if(p<.906)l.copy(fore);
 else step(fore,rest,.906,1);
 const release=eas(cl(p/.13,0,1))*eas(cl((1-p)/.13,0,1));
 axis.lerp(V(.14,.64,.64),release);
 const load=eas(cl((p-.45)/.085,0,1))*eas(cl((.82-p)/.085,0,1));
 axis.lerp(V(.31,.93,-.29),load);
 return {r,l,rightAxis,axis,wristDirection:V(0,0,-1)};
}

function poseKnuckleCracks(right,left,shoulderR,shoulderL,age,firstPerson){
 const side=Math.floor((age+.08)/.64)%2===0?1:-1,dir=firstPerson?-1:1;
 const timing=((age+.08)%.64)/.64;
 const squeeze=Math.sin(Math.PI*cl((timing-.12)/.63,0,1))**1.6;
 const base=firstPerson?V(.045,-.32,-.49):shoulderR.clone().lerp(shoulderL,.5).add(V(.03,-.30,.36));
 const hand=base.clone().add(V(side*(.04+.035*squeeze),-.015*squeeze,.025*dir*squeeze));
 const press=base.clone().add(V(-side*(.08-.034*squeeze),.058-.053*squeeze,-.025*dir));
 const place=(arm,shoulder,which,point,fold)=>{
  ik(shoulder,point,V(which*.30,-1,-dir*.43),arm);
  arm.hand.rotation.set(fold*(.48+.30*squeeze),which*.54,which*(.53+.36*squeeze));
 };
 place(right,shoulderR,1,side>0?hand:press,side>0?1:-1);
 place(left,shoulderL,-1,side<0?hand:press,side<0?1:-1);
}
const usesPistolGrip=(weapon,key)=>weapon.sidearm||['CT','MG','MP','RG','DS'].includes(key);
function pistolSupport(anchors,direction,key){
 if(key==='MP'||key==='RG')return anchors.l;
 const [x,y,z]=anchors.r;
 return [x-.043,y-.031,z+direction*.020];
}
function gripPistol(shoulder,point,hint,arm,rotation,side,direction,support=true){
 const bracing=side<0&&support;
 const axis=V(bracing?.55:0,bracing?.84:1,direction*.13).multiplyScalar(side*direction).applyQuaternion(rotation);
 const wristDirection=V(bracing?-.48:side*.12,-.29,-direction);
 wristDirection.applyQuaternion(rotation);
 gripArm(shoulder,point,hint,arm,axis,side,wristDirection,true);
}

function latticeHandPose(model,p){
 const data=model.userData,mag=data.mags[0],seat=V(...data.a.m),rest=V(...data.a.l);
 const left=rest.clone(),side=V(.104,.102,.141),grip=V(.037,.112,.142);
 const lifted=grip.clone().add(V(.012,.108,0)),away=lifted.clone().add(V(.20,.016,-.09));
 const belt=away.clone().add(V(.04,-.29,-.07));
 mag.position.copy(seat);mag.visible=true;
 const move=(a,b,start,end)=>left.copy(a).lerp(b,eas(cl((p-start)/(end-start),0,1)));
 if(p>=0){
  if(p<.13)move(rest,side,0,.13);
  else if(p<.21)move(side,grip,.13,.21);
  else if(p<.34)move(grip,lifted,.21,.34);
  else if(p<.48)move(lifted,away,.34,.48);
  else if(p<.58)move(away,belt,.48,.58);
  else if(p<.70)move(belt,away,.58,.70);
  else if(p<.80)move(away,lifted,.70,.80);
  else if(p<.90)move(lifted,grip,.80,.90);
  else if(p<.94)move(grip,side,.90,.94);
  else move(side,rest,.94,1);
  if(p>=.21&&p<.90)mag.position.add(left).sub(grip);
 }
 return {r:V(...data.a.r),l:left,rightAxis:V(0,1,.24),axis:V(0,p>=0?.85:0,1).normalize()};
}
const authoredGrip={LT:latticeHandPose,AN:annihilatorHandPose,KEY:(model,progress)=>keyshooterReloadPose(model,progress)};
function gripAuthoredWeapon(pose,transform,rotate,right,left,shoulderR,shoulderL,hintR,hintL,alignSleeve=false){
 const orientation=right.firstPerson?-1:1;
 if(pose.wristDirection){
  const wristDirection=rotate(pose.wristDirection);
  gripArm(shoulderR,transform(pose.r),hintR,right,rotate(pose.rightAxis.multiplyScalar(orientation)),1,wristDirection,alignSleeve);
  gripArm(shoulderL,transform(pose.l),hintL,left,rotate(pose.axis.multiplyScalar(-orientation)),-1,wristDirection,alignSleeve);
 }else{
  gripArm(shoulderR,transform(pose.r),hintR,right,rotate(pose.rightAxis),1);
  gripArm(shoulderL,transform(pose.l),hintL,left,rotate(pose.axis),-1);
 }
}

/* first-person arms (children of the camera) */
var fpArm;
var curAnch=()=>fpAnchors,curMags=()=>fpG.userData.mags||[];
var pf=1;var _sht=shoot;shoot=function(){const w=cw();_sht();if(w.k=='SG'||w.pumpAction)pf=0};
function fpShoulder(side){
 const ads=ST.ads||0;
 const pose=fpArm?.r.viewPose;
 if(pose==='sidearm')return side>0?V(.242-.02*ads,-.63,.03):V(-.232+.028*ads,-.64,.03);
 if(pose==='weapon')return side>0?V(.255-.023*ads,-.57,.025):V(-.245+.07*ads,-.635,.075);
 return side>0?V(.285-.018*ads,-.56-.024*ads,.095):V(-.278+.055*ads,-.57-.018*ads,.09);
}
function hideFP(){for(const a of[fpArm.r,fpArm.l])a.up.visible=a.fo.visible=false;const pr=gun.userData.prop;if(pr)pr.visible=false}
function fpUpdate(dt){if(skTabletPose()||zReviveFPPose())return;const w=cw(),vis=run&&!P.dead&&!over&&w,k=vis&&w.k;for(const a of[fpArm.r,fpArm.l])a.up.visible=a.fo.visible=!!vis;if(!vis){const pr=gun.userData.prop;if(pr)pr.visible=false;return}
 const p=rlP();
 gun.updateMatrix();
 const pistol=usesPistolGrip(w,k),support=pistol&&!w.dual;
 fpArm.r.hand.scale.setScalar(k==='CT'?.79:pistol||k==='AN'?.85:k==='KEY'?.91:1);
 fpArm.l.hand.scale.setScalar(k==='CT'?.78:pistol||k==='AN'?.83:k==='KEY'?.88:1);
 if(w.dual&&fpG.userData.units){
  const kicks=DS.k;
  for(let i=0;i<2;i++)kicks[i]=Math.max(0,kicks[i]-dt*8);
  const pair=dualWeaponPose(fpG,p,true,kicks);
  fpG.updateMatrix();
  for(let i=0;i<2;i++){
   const side=i===0?1:-1,arm=i===0?fpArm.r:fpArm.l;
   const {point,rotation}=pair[i],q=gun.quaternion.clone().multiply(fpG.quaternion);
   const localRotation=q.clone().multiply(rotation).multiply(fpG.quaternion.clone().invert());
   gripPistol(fpShoulder(side),point.applyMatrix4(fpG.matrix).applyMatrix4(gun.matrix),V(side*.24,-1,-.19),arm,localRotation,side,-1,false);
  }
  if(p>=0)FOL.player(w,k,p,0);else FOL.reset();
  return;
 }
 if(authoredGrip[k]){
  if(p>=0)FOL.player(w,k,p,0);else FOL.reset();
  P.ev=0;const q=gun.quaternion;fpG.updateMatrix();
  gripAuthoredWeapon(authoredGrip[k](fpG,p),point=>point.applyMatrix4(fpG.matrix).applyMatrix4(gun.matrix),
   axis=>axis.applyQuaternion(fpG.quaternion).applyQuaternion(q),fpArm.r,fpArm.l,
   fpShoulder(1),fpShoulder(-1),V(.16,-1,-.16),V(-.25,-1,-.2),k==='AN');
  return;
 }
 if(pf<1)pf=Math.min(1,pf+dt/Math.max(.35,w.r*.9));
 const anchors=curAnch(k);
 const A=support?{...anchors,l:pistolSupport(anchors,-1,k)}:anchors,R0=V(...A.r),kind=RLK[k]||'mag',mg=curMags(k),pm=fpG.userData.pump||[],cycles=kind==='shell'&&pm.length>0,
  pl=cycles&&p<0&&pf<1?.1*Math.sin(Math.PI*cl((pf-.12)/.7,0,1)):0,
  o=rlPose(kind,p,A,-1,p>=0&&reloadPlan?.weapon===w?reloadPlan.steps:cl(w.m-w.mag,1,k==='SG'?6:12),mg,gun,pl,cycles);
 if(p>=0){FOL.player(w,k,p,o.ev);P.ev=o.ev}else{P.ev=0;FOL.reset()}
 const q=gun.quaternion,tw=a=>a.clone().applyMatrix4(gun.matrix);
 
 const shoulder=fpShoulder(-1),normalGrip=tw(p<0?o.h:V(...A.l)),reach=shoulder.distanceTo(normalGrip);
 // The support shoulder rolls forward when a long weapon is carried away from the eye.
 const supportReach=fpArm.l.L1+fpArm.l.L2-(pistol?.055:.12);
 if(reach>supportReach)shoulder.lerp(normalGrip,1-supportReach/reach);
 clampHand(o,shoulder,tw,q,supportReach+.08);applyRl(o,mg,pm,gun,kind,-1);
 if(k==='RG'&&p<0)for(const mag of mg)mag.visible=ST.ads<=.2;
 if(pistol){
  gripPistol(fpShoulder(1),tw(R0),V(.17,-1,-.28),fpArm.r,q,1,-1,support);
  const hint=V(-.22,-1,-.25);
  if(p>=0)gripArm(shoulder,tw(o.h),hint,fpArm.l,V(.30,.95,-.12).applyQuaternion(q),-1,undefined,true);
  else gripPistol(shoulder,tw(o.h),hint,fpArm.l,q,-1,-1,support);
 }else{
  gripArm(fpShoulder(1),tw(R0),V(.30,-1,-.15),fpArm.r,V(0,1,-.24).applyQuaternion(q),1);
  gripArm(shoulder,tw(o.h),V(-.26,-1,-.17),fpArm.l,V(0,0,1).applyQuaternion(q),-1);
 }
}
/* Equip the same geometry used by other players, the arsenal and wall buys. */
setGun=function(){
 const k=cw().k,fit=applyCamo(k),l=WG[k]?.[0]||.6;
 gun.remove(fpG);
 fpG=buildGun(k,fit);fpG.userData.camo=myCamo(k);
 if(mode!=='Zombies')addPassCharm(fpG,passExtra('charm'));
 fpG.rotation.y=Math.PI;
 const pz=fpG.userData.viewOffset??(['SG','CY','MVR'].includes(k)?-.12:-.14+.1*l);
 fpG.position.z=pz;gun.add(fpG);
 const {a}=fpG.userData,flip=([x,y,z])=>[-x,y,-z],position=v=>{const a=flip(v);a[2]+=pz;return a};
 fpAnchors={r:position(a.r),l:position(a.l),m:position(a.m),pd:a.pd&&flip(a.pd),ho:a.ho&&flip(a.ho)};
 gf.material.color.setHex(k==='KEY'?0x8cefff:k==='RG'?0xff4040:k==='HCA'?0xffad62:0xffdd66);gf.visible=false;muzzleFlashUntil=-1;muzzleFlashPending=false;pendingMuzzleShots.length=0;
 gun.position.copy(viewWeaponBase);pf=1;
};
/* third-person character: armoured body, legs that walk, two IK arms holding the weapon */
/* a human built from tapered limbs and spheres: head with face, ears and hair or helmet, neck, oval torso, tactical vest, jointed arms and legs, boots.
   Human characters use the operator roster. Undead have a separate mesh and material palette.
   v2: every limb is BAKED once into a few merged meshes per material (HV.cache, shared by every person), so a detailed soldier costs only a handful of draw calls:
   plate carrier with pouches, radio and hydration pack, belt kit, cargo pants with pockets and a thigh holster, knee pads, laced boots, gloves with knuckle guards and curled fingers, a watch,
   a face with eyes (white, iris, pupil, lids), brows, nose, lips, ears, stubble or beard, three hair styles, a helmet with night-vision mount and goggles, a comms headset and boom mic, shades, face paint.
   Zombies get torn clothes, wounds, exposed ribs, sunken glowing eyes, teeth, a hanging jaw and claws; rig.setGlow(on) lights their eyes and an aura (the Big Ben step of the London easter egg). */
var HV={cache:{},m:{},geo:null,aTex:null};
HV.G=function(){if(HV.geo)return HV.geo;const T=THREE;return HV.geo={bx:new T.BoxGeometry(1,1,1),cy:new T.CylinderGeometry(1,1,1,10),cu:new T.CylinderGeometry(1,.82,1,10),sp:new T.SphereGeometry(1,12,8),ss:new T.SphereGeometry(1,8,5),hm:new T.SphereGeometry(1,12,8,0,Math.PI*2,0,Math.PI*.55)}};
HV.merge=function(parts){let nv=0,ni=0;for(const p of parts){nv+=p.g.attributes.position.count;ni+=p.g.index?p.g.index.count:p.g.attributes.position.count}
 const P=new Float32Array(nv*3),N=new Float32Array(nv*3),U=new Float32Array(nv*2),I=new Uint16Array(ni),m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),pos=new THREE.Vector3(),sc=new THREE.Vector3(),nm=new THREE.Matrix3(),v=new THREE.Vector3();let vo=0,io=0;
 for(const p of parts){if(p.q)q.copy(p.q);else{e.set(p.rx,p.ry,p.rz);q.setFromEuler(e)}pos.set(p.x,p.y,p.z);sc.set(p.sx,p.sy,p.sz);m.compose(pos,q,sc);nm.getNormalMatrix(m);const pa=p.g.attributes.position,na=p.g.attributes.normal,ua=p.g.attributes.uv;
  for(let i=0;i<pa.count;i++){v.set(pa.getX(i),pa.getY(i),pa.getZ(i)).applyMatrix4(m);P[(vo+i)*3]=v.x;P[(vo+i)*3+1]=v.y;P[(vo+i)*3+2]=v.z;v.set(na.getX(i),na.getY(i),na.getZ(i)).applyMatrix3(nm).normalize();N[(vo+i)*3]=v.x;N[(vo+i)*3+1]=v.y;N[(vo+i)*3+2]=v.z;U[(vo+i)*2]=ua.getX(i);U[(vo+i)*2+1]=ua.getY(i)}
  if(p.g.index){for(let i=0;i<p.g.index.count;i++)I[io++]=p.g.index.getX(i)+vo}else for(let i=0;i<pa.count;i++)I[io++]=vo+i;vo+=pa.count}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('uv',new THREE.BufferAttribute(U,2));g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingSphere();return g};
/* bake(key, build): build(a, rod) is called once per key; a(slot, geometry, sx,sy,sz, x,y,z, rx,ry,rz) adds one part, rod(slot, x0,y0,z0, x1,y1,z1, r) adds a thin cylinder between two points */
HV.bake=function(key,build){let c=HV.cache[key];if(c)return c;const by={},up=new THREE.Vector3(0,1,0),d=new THREE.Vector3();
 const a=(s,g,sx,sy,sz,x,y,z,rx,ry,rz)=>{(by[s]||(by[s]=[])).push({g,sx,sy,sz,x,y,z,rx:rx||0,ry:ry||0,rz:rz||0})},
  rod=(s,x0,y0,z0,x1,y1,z1,r)=>{d.set(x1-x0,y1-y0,z1-z0);const L=d.length(),q=new THREE.Quaternion().setFromUnitVectors(up,d.normalize());(by[s]||(by[s]=[])).push({g:HV.G().cy,sx:r,sy:L,sz:r,x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2,q})};
 build(a,rod,HV.G());c=HV.cache[key]={};for(const s in by)c[s]=HV.merge(by[s]);return c};
HV.put=function(parent,key,build,M){const c=HV.bake(key,build),out=[];for(const s in c){const e=new THREE.Mesh(c[s],M[s]||M.dk);e.castShadow=true;parent.add(e);out.push(e)}return out};
HV.auraTex=()=>LX.effectTextures().glow;
var hvR=(sx,sy,sz,r)=>(typeof LX!='undefined'&&LX.rb)?LX.rb(sx,sy,sz,r):HV.G().bx;
/* ---- head ---- */
HV.zombieHead=function(a,rod,G){const {bx,sp,ss,hm}=G;
  a('skin',sp,.105,.125,.115,0,.11,0);a('skin',sp,.09,.06,.1,0,.03,.03);
  for(const s of[-1,1]){a('dk',ss,.03,.027,.018,s*.04,.13,.098);a('skin',ss,.018,.032,.02,s*.108,.11,0);a('hair',bx,.05,.012,.014,s*.04,.165,.1,0,0,-s*.25)}
  a('dk',bx,.02,.04,.03,0,.1,.12);a('wound',ss,.034,.024,.012,.07,.07,.085);a('bone',bx,.02,.012,.006,.072,.074,.094);a('blood',ss,.05,.03,.012,-.04,.19,.07,-.4,0,0);
  a('hair',hm,.1,.108,.112,0,.122,-.008);a('skin',ss,.04,.03,.01,-.03,.2,.05,-.5,0,0);for(const s of[-1,1])a('bone',bx,.012,.012,.006,s*.02,.052,.118);
  for(let i=0;i<6;i++)a('bone',bx,.01,.014,.008,(i-2.5)*.016,.066,.116)};
/* ---- torso ---- */
HV.zombieTorso=function(v){return(a,rod,G)=>{const{bx,sp,ss,cy,cu}=G;
 a('am',cu,.235,.34,.15,0,.42,0);a('am',cu,.2,.26,.13,0,.14,0);for(const s of[-1,1])a('am',sp,.088,.088,.088,s*.276,.52,0);a('am',cy,.26,.05,.15,0,.575,0);
 a('skin',cy,.05,.1,.05,0,.63,0);a('am',cy,.066,.03,.06,0,.585,0);
 const R=(i)=>((Math.sin(i*91.7+v.var*13.1)*43758.5)%1+1)%1;
  for(let i=0;i<9;i++)a('am',bx,.035+R(i)*.03,.09+R(i+9)*.12,.012,-.2+i*.05,.0-R(i+3)*.06,.13,0,0,(R(i+5)-.5)*.4);
  a('wound',sp,.075,.09,.02,-.07,.34,.14);for(let i=0;i<3;i++)a('bone',bx,.1-i*.01,.012,.014,-.07,.3+i*.04,.152,0,0,.05);
  a('blood',sp,.06,.05,.016,.1,.2,.13);a('wound',sp,.05,.06,.02,.09,.55,-.1);for(let i=0;i<6;i++)a('skin',ss,.014,.014,.014,0,.1+i*.075,-.13);
  a('blood',sp,.04,.07,.02,.16,.4,.1,0,.6,0);a('bone',bx,.012,.06,.012,.0,.5,-.125,0,0,.2)}};
/* ---- belt kit (moves with the crouch) ---- */
HV.hip=function(v){return(a,rod,G)=>{const{bx,cy}=G;a('pants',cy,.19,.2,.12,0,.96,0);a('dk',cy,.2,.045,.13,0,1.03,0);
 if(!v.zb){a('metal',bx,.035,.032,.012,0,1.03,.131);for(const s of[-1,1])a('vest2',bx,.06,.075,.05,s*.16,1.0,.06);a('vest2',bx,.13,.07,.04,0,1.0,-.125);a('strap',bx,.01,.07,.006,0,.99,.14)}else a('am',bx,.07,.1,.01,.1,1.0,.12,0,0,.5)}};
/* ---- legs: upper (thigh + knee) and lower (shin + boot) ---- */
HV.legU=function(v,s){return(a,rod,G)=>{const{bx,sp,ss,cy,cu}=G;a('pants',cu,.088,.46,.088,0,-.23,0);a('pants',sp,.076,.076,.076,0,-.46,0);
 if(!v.zb){a('pants2',bx,.035,.13,.085,s*.094,-.24,0);a('pants2',bx,.037,.03,.09,s*.095,-.185,0);a('metal',ss,.007,.007,.007,s*.113,-.195,0);a('strap',cy,.092,.02,.092,0,-.38,0);a('metal',bx,.012,.016,.006,0,-.38,.092);
  if(s<0){a('vest2',bx,.04,.19,.08,-.1,-.3,.03);a('dk',bx,.032,.05,.05,-.1,-.2,.03);a('strap',bx,.008,.1,.006,-.1,-.19,.075,0,0,0)}else a('vest2',bx,.04,.1,.08,.1,-.3,0)}
 else{a('wound',ss,.04,.05,.02,s*.07,-.16,.07);a('pants2',bx,.03,.1,.01,s*.05,-.4,.088,0,0,s*.3)}}};
HV.legL=function(v,s){return(a,rod,G)=>{const{bx,sp,ss,cy,cu}=G;
 if(!v.zb||!v.bare){a('pants',cu,.068,.44,.068,0,-.22,0);a('boots',cy,.076,.1,.076,0,-.36,0);a('pants',sp,.078,.05,.078,0,-.31,0);a('boots',hvR(.12,.1,.27,.02),.12,.1,.27,0,-.43,.05);a('boots',ss,.055,.04,.07,0,-.445,.16);a('dk',bx,.126,.028,.29,0,-.475,.05);
  if(!v.zb){for(let i=0;i<3;i++)a('strap',bx,.04,.005,.01,0,-.34-i*.018,.078);a('vest',hvR(.1,.13,.05,.015),.1,.13,.05,0,-.03,.07);a('metal',ss,.006,.006,.006,.022,-.36,.078)}
  else{for(let i=0;i<4;i++)a('pants2',bx,.02,.07,.01,(i-1.5)*.03,-.36,.07,0,0,(i%2?.3:-.3))}}
 else{a('pants',cu,.068,.22,.068,0,-.11,0);for(let i=0;i<5;i++)a('pants',bx,.02,.08,.01,(i-2)*.027,-.24,.066,0,0,(i%2?.4:-.4));a('skin',cu,.055,.22,.055,0,-.33,0);a('skin',hvR(.1,.06,.24,.02),.1,.06,.24,0,-.44,.06);for(let i=0;i<5;i++)a('bone',bx,.014,.014,.03,(i-2)*.02,-.445,.19);a('wound',ss,.03,.04,.012,s*.03,-.28,.05)}}};
/* ---- arms (the group structure is the old one: up at the shoulder, fo at the elbow, both hang along -y) ---- */
HV.armU=function(v,s){return(a,rod,G)=>{const{bx,sp,ss,cy,cu}=G;a('am',cu,.063,.36,.063,0,-.18,0);a('am',sp,.07,.07,.07,0,0,0);
 if(!v.zb)a('patch',bx,.004,.045,.04,s*.064,-.09,0);else{a('wound',ss,.03,.04,.014,0,-.12,.05);for(let i=0;i<3;i++)a('am',bx,.02,.07,.01,(i-1)*.03,-.34,.05,0,0,(i-1)*.2)}}};
HV.armF=function(v,s){return(a,rod,G)=>{const{bx,sp,ss,cy,cu}=G;
 if(!v.zb){a('am',sp,.055,.055,.055,0,0,0);a('vest',cy,.062,.07,.062,0,0,0);a('am',cu,.052,.28,.052,0,-.15,0);a('dk',cy,.046,.035,.046,0,-.29,0);a('glove',cy,.044,.07,.044,0,-.33,0);
  a('strap',bx,.05,.012,.05,0,-.36,0);
  if(s>0){a('dk',cy,.048,.022,.048,0,-.275,0);a('metal',cy,.05,.004,.05,0,-.264,0)}}
 else{a('skin',sp,.055,.055,.055,0,0,0);a('skin',cu,.05,.34,.05,0,-.19,0);for(let i=0;i<3;i++)a('am',bx,.02,.07,.012,(i-1)*.03,-.04,.045,0,0,(i-1)*.25);a('wound',ss,.03,.04,.014,0,-.2,.04);
  a('skin',hvR(.075,.07,.04,.012),.075,.07,.04,0,-.39,0);for(let i=0;i<5;i++){const x=-.03+i*.015;a('skin',bx,.011,.06,.014,x,-.45,.01+Math.abs(i-2)*.004,.0,0,(i-2)*.12);a('bone',bx,.008,.016,.01,x+(i-2)*.003,-.485,.012)}}}};
function mkArm2(parent,v,s,M){
 const up=new THREE.Group(),fo=new THREE.Group();
 if(v.zb){
  HV.put(up,'auz'+s,HV.armU(v,s),M);
  HV.put(fo,'afz'+s,HV.armF(v,s),M);
 }
 let hand;
 if(!v.zb){
  const keyed=v.style==='keywarden',bare=v.style==='meridian',key=(keyed?'keywarden-grasp':bare?'meridian-grasp':'grasp')+s;
  if(!HV[key]){
   const model=keyed?new THREE.Group():bare?meridianGlove(-s,s===-1,M):mkFpHand(-s,M.glove,M.dk,s===-1,M.dk);
   if(keyed)HV.put(model,key,keywardenHand(-s),M);
   if(LX.mergeRig)LX.mergeRig(model);
   HV[key]=model;
  }
  hand=HV[key].clone();hand.scale.setScalar(.71);hand.position.y=-.36;fo.add(hand);
 }
 parent.add(up,fo);return{up,fo,L1:.36,L2:.36,hand};
}
function mkHuman(m,o={}){o=o||{};
 if(o.zombie&&mode==='Zombies'&&MAPS[sel.map]?.lockbox)return lockboxZombie(m,o);
 m.rotation.order='YXZ';HV.G();
 const pk=palette=>palette[Math.random()*palette.length|0],zb=!!o.zombie;
 const style=zb?null:operatorId(o.operator);
 const sh_=(n,c)=>HV.m[n]||(HV.m[n]=new THREE.MeshLambertMaterial({color:c}));
 const palette=(name,color)=>sh_(name+'-'+color,color);
 const skin=o.skin??pk([0xf7d7ba,0xeab992,0xd6a37c,0xb98059,0x9c6b48]);
 const M={skin:palette('skin',skin),vest:palette('vest',pk([0x2b2f26,0x23262b,0x3b3a2c,0x2d3433]))};
 if(style){
  Object.assign(M,operatorMaterials(style));
  M.am=M.pants=M.fabric;M.pants2=M.armor;
 }else{
  const pants=o.pants??pk([0x3a3f2f,0x2f3238,0x4a4638]);
  M.pants=palette('pants',pants);
  M.pants2=sh_('pants2-'+pants,new THREE.Color(pants).multiplyScalar(.82).getHex());
  M.am=palette('shirt',o.shirt??0xb5452e);
  M.hair=palette('hair',o.hair??pk([0x4a3626,0x6a4a30,0x3a3a3a,0x9a7a40,0xb8a46c]));
 }
 M.vest2=sh_('vest2',0x23261f);M.boots=sh_('boots',0x1c1a18);M.dk=sh_('dk',0x15171a);M.glove=sh_('glove',0x15151a);M.strap=sh_('strap',0x3a3d33);
 M.metal=sh_('metal',0x9aa0a6);
 M.patch=sh_('patch',0xe8e2d0);M.bone=sh_('bone',0xd8d0b8);M.blood=sh_('blood',0x5a0f0f);M.wound=sh_('wound',0x3a0c0c);
 const eyeM=zb?new THREE.MeshBasicMaterial({color:o.eye||0xff2a2a}):null;if(zb)M.eye=eyeM;
 const v={style,zb,var:zb?Math.random()*3|0:0,bare:zb&&Math.random()<.45};
 const sh=new THREE.Group();sh.position.y=1;m.add(sh);
 const hip=HV.put(m,zb?'hip-zombie':style+'-pelvis',zb?HV.hip(v):style==='keywarden'?keywardenHip:style==='meridian'?meridianPelvis:operatorPelvis,M);HV.put(sh,style?'operator-torso-'+style:'z-torso-'+v.var,style?operatorTorso(style):HV.zombieTorso(v),M);
 const head=new THREE.Group();head.position.set(0,style&&style!=='recruit'?.602:.68,0);sh.add(head);HV.put(head,style?'operator-head-'+style:'z-head',style?operatorHead(style):HV.zombieHead,M);
 if(zb){const eg=HV.G().ss;for(const s of[-1,1]){const e=new THREE.Mesh(eg,eyeM);e.scale.set(.02,.018,.012);e.position.set(s*.04,.13,.105);head.add(e)}}
 let jaw=null;if(zb){jaw=new THREE.Group();jaw.position.set(0,.05,.02);head.add(jaw);HV.put(jaw,'jaw',(a,rod,G)=>{a('skin',G.bx,.11,.04,.12,0,-.02,.05);a('blood',G.bx,.08,.02,.08,0,0,.05);for(let i=0;i<6;i++)a('bone',G.bx,.01,.014,.008,(i-2.5)*.016,.006,.108)},M)}
 const leg=(x,s)=>{const l=new THREE.Group(),sg_=new THREE.Group();l.position.set(x,.98,0);if(zb)HV.put(l,'lu'+(zb?'z':'h')+s,HV.legU(v,s),M);sg_.position.set(0,-.46,0);if(zb)HV.put(sg_,'ll'+(zb?'z'+v.bare:'h')+s,HV.legL(v,s),M);l.add(sg_);m.add(l);return[l,sg_]};
 const[legL,shinL]=leg(-.1,-1),[legR,shinR]=leg(.1,1),armR=mkArm2(m,v,-1,M),armL=mkArm2(m,v,1,M);
 if(style)for(const [side,arm,leg,shin] of [[1,armR,legR,shinR],[-1,armL,legL,shinL]]){
  for(const [part,target] of [['arm',arm.up],['forearm',arm.fo],['leg',leg],['shin',shin]])
   HV.put(target,style+'-'+part+side,operatorGear(style,side,part),M);
 }
 m.userData.operator=style;
 const rig={hip,legL,legR,shinL,shinR,armR,armL,sh,head,jaw,keywarden:style==='keywarden',mat:{skin:M.skin,am:M.am,pants:M.pants,hair:M.hair,vest:M.vest},eyeM};
 /* zombies: eyes that can glow yellow with an aura (rig.setGlow), used by the Big Ben step of the London easter egg */
 if(zb){const tx=HV.auraTex(),mk=(sc,op,y,z)=>{const s_=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,color:0xffd21a,transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));s_.scale.set(sc,sc,1);s_.position.set(0,y,z);s_.visible=false;s_.userData.op=op;return s_},
  hs=mk(.55,.95,.13,.1),bs=mk(2.3,.3,.95,0);head.add(hs);m.add(bs);const base=eyeM.color.getHex();let gl=0;
  rig.setGlow=(on,t)=>{if(on){if(!gl){gl=1;eyeM.color.setRGB(2.6,2.1,.15);hs.visible=bs.visible=true}const p=.85+.15*Math.sin((t||0)*7);hs.material.opacity=hs.userData.op*p;bs.material.opacity=bs.userData.op*(.8+.2*Math.sin((t||0)*4+1));hs.scale.setScalar(.55*(.95+.1*Math.sin((t||0)*7)))}
   else if(gl){gl=0;eyeM.color.setHex(base);hs.visible=bs.visible=false}};rig.glowing=()=>!!gl}
 return rig}
/* shoulder position follows the leaning / twisting upper body so the arms stay attached */
var shPos=(r,side)=>V(side*.285,.486*r.sh.scale.y,0).applyEuler(r.sh.rotation).add(r.sh.position);
var angD=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b)),falls=[];
/* ---------- ragdoll: dead players, bots and zombies get thrown by the hit, tumble, collide with walls, land ON the highest thing under them
   and go limp (floppy spring-driven legs, head and arms). b.rag holds the state; bodyFall() is used for humans, zombies call ragStart() themselves ---------- */
var spr_=(l,tg,k,c,dt)=>{l.v+=(k*(tg-l.a)-c*l.v)*dt;l.a+=l.v*dt},mkL=()=>({a:0,v:0});
function ragStart(b,dx,dz,st){if(b.rag)return;const h=Math.hypot(dx,dz)||1;if(h<.001||isNaN(h)){const q=Math.random()*6.28;dx=Math.sin(q);dz=Math.cos(q)}else{dx/=h;dz/=h}st=st==null?3.2:st;
 const fw=b.m.rotation.y,fwd=dx*Math.sin(fw)+dz*Math.cos(fw)>0.15,sg=fwd?1:-1,R=Math.random,
 r={x:b.m.position.x,y:b.m.position.y||0,z:b.m.position.z,vx:dx*st*(.8+R()*.6),vz:dz*st*(.8+R()*.6),vy:3+R()*1.4,pit:b.m.rotation.x||0,wp:sg*(4.5+R()*3),tg:sg*Math.PI/2,roll:0,wr:(R()-.5)*3,wy:(R()-.5)*5,land:0,t:0,lie:0,
  L:{lx:mkL(),rx:mkL(),ls:mkL(),rs:mkL(),hx:mkL(),hz:mkL(),sx:mkL(),lz:mkL(),rz:mkL()},H:[0,1].map(()=>({x:0,y:0,z:0,vx:(R()-.5)*8,vy:R()*6,vz:(R()-.5)*8}))};
 for(const k in r.L)r.L[k].v=(R()-.5)*9;b.rag=r;b.m.visible=true}
function ragReset(b){if(!b.rag&&b.m.rotation.z===0)return;b.rag=null;b.m.rotation.x=b.m.rotation.z=0;b.m.position.y=0;const g=b.rig;if(g){g.legL.rotation.z=g.legR.rotation.z=0;if(g.head)g.head.rotation.set(0,0,0);g.sh.rotation.set(0,0,0);g.sh.position.y=1}}
function ragTick(b,dt){const r=b.rag;if(!r)return;r.t+=dt;const g=b.rig,m=b.m,o=r;
 const air=r.y>gnd({x:r.x,z:r.z,y:r.y})+.3+.02||r.vy>0;
 if(air||r.t<.05){r.vy-=24*dt;r.y+=r.vy*dt;const px=r.x,pz=r.z;mv(o,r.vx*dt,r.vz*dt,.4);if(Math.abs(o.x-px-r.vx*dt)>1e-4)r.vx*=-.2;if(Math.abs(o.z-pz-r.vz*dt)>1e-4)r.vz*=-.2;
  if(Math.abs(r.pit)<Math.abs(r.tg))r.pit+=r.wp*dt;if(Math.abs(r.pit)>Math.abs(r.tg))r.pit=r.tg}
 const gy=gnd({x:r.x,z:r.z,y:r.y})+.3*Math.abs(Math.sin(r.pit))+(0);
 if(r.y<=gy){if(!r.land&&r.vy<-1){r.land=1;for(const k in r.L)r.L[k].v+=(Math.random()-.5)*10;for(const h of r.H){h.vx+=(Math.random()-.5)*9;h.vy+=Math.random()*5;h.vz+=(Math.random()-.5)*9}}
  const bnc=r.vy<-5&&!r.bn;r.y=gy;if(bnc){r.vy=-r.vy*.22;r.bn=1}else r.vy=0;const f=Math.exp(-6*dt);r.vx*=f;r.vz*=f;mv(o,r.vx*dt,r.vz*dt,.4);r.pit+=(r.tg-r.pit)*Math.min(1,dt*12)}
 r.wy*=Math.exp(-2.5*dt);r.wr*=Math.exp(-2.5*dt);m.rotation.y+=r.wy*dt*(Math.abs(r.vx)+Math.abs(r.vz)>.3?1:.2);r.roll+=r.wr*dt;r.roll*=Math.exp(-1.2*dt);
 m.rotation.x=r.pit;m.rotation.z=r.roll;m.position.set(r.x,r.y-(r.sink||0),r.z);
 if(!g)return;const L=r.L,s=Math.sign(r.tg)||1;
 spr_(L.lx,.25,38,5,dt);spr_(L.rx,-.15,38,5,dt);spr_(L.ls,.45*(s>0?1:.5),30,5,dt);spr_(L.rs,.2,30,5,dt);spr_(L.hx,s>0?.5:-.3,34,4.5,dt);spr_(L.hz,.25,30,4,dt);spr_(L.sx,-.08,30,5,dt);spr_(L.lz,.2,30,5,dt);spr_(L.rz,-.22,30,5,dt);
 g.legL.rotation.x=L.lx.a;g.legR.rotation.x=L.rx.a;g.legL.rotation.z=L.lz.a;g.legR.rotation.z=L.rz.a;g.shinL.rotation.x=Math.max(0,L.ls.a);g.shinR.rotation.x=Math.max(0,L.rs.a);
 if(g.head)g.head.rotation.set(L.hx.a,0,L.hz.a);g.sh.rotation.set(L.sx.a,0,0);g.sh.position.y=1;if(g.jaw)g.jaw.rotation.x=.5;
 g.lean=L.sx.a;g.tw=0;g.bob=0;
 for(let i=0;i<2;i++){const sd=i?1:-1,h=r.H[i],tx=sd*.12-h.x*0,ty=-.1;h.vx+=(40*(tx*.0-h.x)-5*h.vx)*dt;h.vy+=(40*(ty*.0-h.y)-5*h.vy)*dt+(-4)*dt;h.vz+=(40*(0-h.z)-5*h.vz)*dt;h.x=Math.max(-.35,Math.min(.35,h.x+h.vx*dt*.1));h.y=Math.max(-.3,Math.min(.2,h.y+h.vy*dt*.1));h.z=Math.max(-.35,Math.min(.35,h.z+h.vz*dt*.1))}
 const sL=shPos(g,-1),sR=shPos(g,1),H=r.H;ik(sR,V(sR.x+.1+H[1].x,sR.y-.6+H[1].y,sR.z+.04+H[1].z),V(.6,-1,-.3),g.armR);ik(sL,V(sL.x-.1+H[0].x,sL.y-.6+H[0].y,sL.z+.04+H[0].z),V(-.6,-1,-.3),g.armL)}
/* killed bots tumble instead of vanishing; zombies start their own in zDamage */
function bodyFall(b,dx,dz){if(b.zom)return;if(dx==null){dx=b.x-P.x;dz=b.z-P.z}ragStart(b,dx,dz);b.fall=0;if(!falls.includes(b))falls.push(b)}
function fallTick(dt){for(let i=falls.length-1;i>=0;i--){const b=falls[i];if(b.fall==null){falls.splice(i,1);continue}b.fall+=dt;ragTick(b,dt);if(b.fall>2.4){b.m.visible=false;ragReset(b);b.fall=null;falls.splice(i,1)}}}
function updatePlayerNameplate(b){
 let tag=b.nameplate;
 if(!b.al||!b.nm){if(tag)tag.visible=false;return}
 if(!tag){
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.font='bold 38px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.strokeStyle='#10151c';ctx.lineWidth=6;ctx.lineJoin='round';
  ctx.strokeText(b.nm,192,32,370);ctx.fillStyle='#fff';ctx.fillText(b.nm,192,32,370);
  const texture=new THREE.CanvasTexture(canvas);
  tag=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthWrite:false}));
  tag.scale.set(2.9,.48,1);b.m.add(tag);b.nameplate=tag;
  const release=()=>{b.m.removeEventListener('removed',release);b.m.remove(tag);texture.dispose();tag.material.dispose();b.nameplate=null};
  b.m.addEventListener('removed',release);
 }
 tag.visible=true;tag.position.y=2.25-(b.pc||0)*.4-(b.pp||0)*1.1;
 tag.material.color.setHex(ally(b)?0x70b9ff:0xff6868);
}
// The stance foot travels back at ground speed. The swing foot lifts before it comes forward.
const gaitAnkle=V(),gaitKnee=V(),gaitAxis=V(),gaitBend=V(),gaitLocal=V(),gaitTurn=new THREE.Quaternion();
function operatorFoot(leg,shin,x,y,z){
 const length=.46;
 gaitAnkle.set(x,y-leg.position.y,z);
 const distance=Math.min(length*2-.002,Math.max(.20,gaitAnkle.length()));
 gaitAxis.copy(gaitAnkle).normalize();gaitAnkle.copy(gaitAxis).multiplyScalar(distance);
 gaitBend.set(0,0,1).addScaledVector(gaitAxis,-gaitAxis.z).normalize();
 gaitKnee.copy(gaitAxis).multiplyScalar(distance*.5).addScaledVector(gaitBend,Math.sqrt(length*length-distance*distance*.25));
 leg.quaternion.setFromUnitVectors(ikDown,gaitLocal.copy(gaitKnee).normalize());
 gaitTurn.setFromUnitVectors(ikDown,gaitLocal.subVectors(gaitAnkle,gaitKnee).normalize());
 shin.quaternion.copy(leg.quaternion).invert().multiply(gaitTurn);
}
function operatorStride(speed){return .80+cl(speed/8,0,1)*.71}
function operatorWalk(rig,phase,speed,forward=1,lateral=0){
 const weight=cl(speed/.85,0,1),stride=operatorStride(speed),strideStep=stride*.27*weight;
 const roll=Math.sin(phase*Math.PI*2)*weight;
 const clearance=.069+cl(speed/8,0,1)*.16;
 const compress=weight*(.018+cl(speed/9,0,1)*.080)*(.78+.22*Math.cos(phase*Math.PI*4));
 for(const [leg,shin,side,offset] of [[rig.legL,rig.shinL,-1,0],[rig.legR,rig.shinR,1,.5]]){
  const cycle=(phase+offset)%1,contact=.59;
  const swing=cl((cycle-contact)/(1-contact),0,1);
  const travel=cycle<contact?1-2*cycle/contact:-1+2*eas(swing);
  const lift=Math.sin(swing*Math.PI)**1.5*clearance*weight;
  leg.position.y=.98-compress+roll*side*.008;
  operatorFoot(leg,shin,side*.018+travel*strideStep*lateral*.78,.059+lift,side*.017+travel*strideStep*forward);
 }
 return compress;
}
function operatorShoulderRecoil(b,w){
 if(b.visualRecoil!=null)return Math.min(1,b.visualRecoil);
 const elapsed=t0-(b.viewShot??-1);
 if(elapsed<0||elapsed>.42)return 0;
 const stroke=elapsed/(w.rc>5?.042:.031);
 return Math.min(1,(w.rc||2)*.14)*stroke*Math.exp(1-stroke);
}
const operatorGripDelta=V();
function fitOperatorGrip(g,anchor,shoulder){
 const delta=operatorGripDelta.fromArray(anchor).multiplyScalar(g.scale.x).applyQuaternion(g.quaternion)
  .add(g.position).sub(shoulder);
 // Leave room for the wrist offset used to wrap the fingers around the grip.
 const reach=.65,distance=delta.length();
 if(distance>reach)g.position.addScaledVector(delta,reach/distance-1);
}

function animBot(b,dt){
 const r=b.rig,g=b.hg;if(!r)return;
 const mdx=b.x-(b.px??b.x),mdz=b.z-(b.pz??b.z),distance=Math.hypot(mdx,mdz);
 const stepTime=Math.max(dt,.001),sp=Math.min(9,distance/stepTime);
 b.px=b.x;b.pz=b.z;
 const tgt=b.tyaw??b.m.rotation.y;
 if(b.ry==null)b.ry=tgt;
 b.ry+=angD(tgt,b.ry)*(1-Math.exp(-dt*(b.zom?8:13)));b.m.rotation.y=b.ry;
 const swimming=!b.zom&&b.y<-.66&&MAPS[sel.map].swim,zb=!!b.zom,sh=r.sh,id=b.i*1.7;
 const blend=1-Math.exp(-dt*13),cos=Math.cos(b.ry),sin=Math.sin(b.ry);
 b.moveSpeed=(b.moveSpeed||0)+(sp-(b.moveSpeed||0))*blend;
 const speed=zb?sp:b.moveSpeed,mvf=Math.min(1,speed/3.4),run=b.poseRun??speed>3.7;
 b.forward=(b.forward??1)+((distance>.0003?(mdx*sin+mdz*cos)/distance:b.forward??1)-(b.forward??1))*blend;
 b.lateral=(b.lateral||0)+((distance>.0003?(mdx*cos-mdz*sin)/distance:0)-(b.lateral||0))*blend;
 const rate=swimming?3.5+speed:zb?speed*1.05:speed/operatorStride(speed)*Math.PI*2;
 b.ph=((b.ph||0)+rate*dt)%(Math.PI*2);
 const ph=b.ph,s=Math.sin(ph),c=Math.cos(ph);
 const za=zb&&typeof zAtkPose=='function'?zAtkPose(b,dt):null;
 const lean=za?.vault?za.lean:(zb?(run?.5:.3):.025+(swimming?.32:.12)*mvf)-(b.fl>0?b.fl*.70:0)+(za?.lean||0);
 const twS=-s*(zb?.22:.11)*mvf+(za?.tw||0);
 let bob=Math.cos(ph*2)*.012*mvf+(za?.bob||0);
 if(zb||swimming){
  const stride=s*(zb?(run?.94:.59):.39)*mvf;
  r.legL.rotation.set(stride,0,0);r.legR.rotation.set(-stride*(zb?.76:1)-(zb?.074*mvf:0),0,0);
  r.shinL.rotation.set(Math.max(0,c)*(zb?.61:.51)*mvf,0,0);
  r.shinR.rotation.set(Math.max(0,-c)*(zb?.43:.51)*mvf,0,0);
  r.legL.position.y=r.legR.position.y=.98+Math.abs(c)*.013*mvf;
 }else{
  bob-=operatorWalk(r,ph/(Math.PI*2),speed,b.forward,b.lateral);
 }
 const breath=Math.sin(t0*1.7+id);
 const bank=zb?s*.12*mvf+Math.sin(t0*.9+id)*.03:-b.lateral*.07*mvf+s*.026*mvf;
 sh.rotation.set(lean+breath*(zb?.037:.011),twS,bank);sh.position.y=1+bob;sh.scale.y=1+.005*breath;
 r.lean=lean;r.tw=twS;r.bob=bob;
 if(r.head)r.head.rotation.set(zb?.25+Math.sin(t0*2.1+id)*.08:-lean*.62,zb?Math.sin(t0*1.3+id)*.25:-twS*.50,zb?.2+Math.sin(t0*.8+id)*.1:-bank*.55);
 if(za&&r.head){r.head.rotation.x+=za.hx;r.head.rotation.y+=za.hy}
 if(za?.vault)lockboxVaultLegs(b,r);
 /* stance and air poses for other players: crouch, slide, jump (legs tucked), prone / dive (whole body tilts, see netTick), looking up and down */
 r.dr=0;if(!zb&&(b.net||b.sa)){const T=b.st||0,tk=Math.min(1,dt*11),up=(k,v)=>{b[k]=(b[k]||0)+(v-(b[k]||0))*tk};up('pc',T==1?1:0);up('psl',T==3?1:0);up('pj',b.aj&&T!=2&&T!=4?1:0);up('pp',T==2||T==4?1:0);up('pis',cl(b.pi||0,-1.2,1.2));
  const pc=b.pc,psl=b.psl,pj=b.pj*(1-pc*.5),w=Math.min(1,pc+psl+pj),dr=.3*pc+.42*psl,mix=(w0,a,bb,j)=>w0*(1-w)+a*pc+bb*psl+j*pj;
  if(w>.01){r.legL.rotation.x=mix(r.legL.rotation.x,-1.0,-1.25,-.6);r.legR.rotation.x=mix(r.legR.rotation.x,-.75,-.85,-.1);r.shinL.rotation.x=mix(r.shinL.rotation.x,1.5,.15,1.05);r.shinR.rotation.x=mix(r.shinR.rotation.x,1.3,1.5,.85)}
  r.dr=dr;r.legL.position.y-=dr;r.legR.position.y-=dr;sh.position.y-=dr;r.bob-=dr;
  sh.rotation.x+=.14*pc-.5*psl+.07*pj-b.pis*.22;
  if(r.head)r.head.rotation.x+=-b.pis*.55;
  if(g)g.userData.pis=b.pis;
 }
 if(!zb)for(const piece of r.hip)piece.position.y=(r.legL.position.y+r.legR.position.y)*.5-.98;
 const sL=shPos(r,-1),sR=shPos(r,1);
 if(zb){const sw=Math.sin(t0*3+id)*.07,lg=b.lunge>0?.22:0;if(lg)b.lunge-=dt;const ay=run?s*.3:sw;let aR=[.02,-.12+ay,.58+lg+(run?.1:0)],aL=[-.02,-.12-ay,.58+lg];if(za){aR=za.R;aL=za.L}
  ik(sR,V(sR.x+aR[0],sR.y+aR[1],sR.z+aR[2]),za?V(za.hR[0],za.hR[1],za.hR[2]):V(.6,-1,-.3),r.armR);ik(sL,V(sL.x+aL[0],sL.y+aL[1],sL.z+aL[2]),za?V(za.hL[0],za.hL[1],za.hL[2]):V(-.6,-1,-.3),r.armL);if(r.jaw)r.jaw.rotation.x=za?za.jaw:.2+.18*Math.sin(t0*5+id)+(lg?.3:0);return}
 if(zReviveThirdPose(b,r))return;
 if(b.net&&Number.isFinite(b.knuckles)&&b.knuckles>=0){
  if(g)g.visible=false;
  poseKnuckleCracks(r.armR,r.armL,sR,sL,b.knuckles,false);
  return;
 }
 if(!g)return;
 if(b.net)g.visible=true;
 const w=W[b.wk]||W.AR,A=g.userData.a||{r:[0,-.1,.1],l:[0,-.05,.5],m:[0,-.15,.3]};let rp=-1;
 if(b.net){if(b.rlOn){b.rlt=(b.rlt||0)+dt;rp=Math.min(1,b.rlt/Math.max(.4,w.rl))}else b.rlt=0}else if(b.rl>0)rp=1-b.rl/Math.max(.4,w.rl);
 const bell=reloadPresentation(rp),recoil=operatorShoulderRecoil(b,w),H3=hold3(b,run,id,dt);
 g.position.set(.12+H3[0]+s*.014*mvf,1.36+H3[1]+r.bob*.57-.043*bell,(b.hold?b.hold.gz:.18)+H3[2]-.074*recoil);
 g.scale.setScalar(b.hold?b.hold.s:1);
 g.rotation.set(-.46*bell-(b.net?(b.pis||0)*.6:0)+H3[3]-.16*recoil,H3[4]+twS*.25,.28*bell+H3[5]+recoil*.045);
 const pistol=usesPistolGrip(w,b.wk),dual=!!w.dual,support=pistol&&!dual;
 const anchors=dual?{...A,r:A.l,l:A.r}:support&&!authoredGrip[b.wk]?{...A,l:pistolSupport(A,1,b.wk)}:A;
 if(pistol){
  // Place the trigger hand relative to the shoulders, then bring the support
  // hand inward. A shared rifle offset can overextend the pistol’s far arm.
  const lead=V(...anchors.r).multiplyScalar(g.scale.x).applyQuaternion(g.quaternion);
  const aim=(b.sidearmAim||0)+((b.poseAim||0)-(b.sidearmAim||0))*blend;
  b.sidearmAim=aim;
  const carry=b.hr||0,grip=sR.clone().lerp(sL,dual?.20:.33);
  grip.y-=.155-.085*aim+.12*bell+.10*carry;
  grip.z+=.465+.041*aim-.09*carry-.07*recoil;
  g.position.copy(grip).sub(lead);
 }else{
  if(rp<0)fitOperatorGrip(g,anchors.l,sL);
  fitOperatorGrip(g,anchors.r,sR);
 }
 const q=g.quaternion,tw=point=>point.clone().multiplyScalar(g.scale.x).applyQuaternion(q).add(g.position);
 if(dual&&g.userData.units){
  const pair=dualWeaponPose(g,rp,false);
  for(let i=0;i<2;i++){
   const side=i===0?1:-1,{point,rotation}=pair[i];
   gripPistol(i===0?sR:sL,tw(point),V(side*.46,-1,-.28),i===0?r.armR:r.armL,q.clone().multiply(rotation),side,1,false);
  }
  return;
 }
 if(authoredGrip[b.wk]){
  gripAuthoredWeapon(authoredGrip[b.wk](g,rp),tw,axis=>axis.applyQuaternion(q),r.armR,r.armL,sR,sL,pistol?V(.54,-.92,-.23):V(.62,-1,-.28),pistol?V(-.61,-.94,-.24):V(-.73,-1,-.3),pistol);
  return;
 }
 const R0=V(...anchors.r),kind=RLK[b.wk]||'mag',mg=g.userData.mags||[],pm=g.userData.pump||[],
  o=rlPose(kind,rp,anchors,1,4,mg,g,0,pm.length>0);
 clampHand(o,sL,tw,q,.7);applyRl(o,mg,pm,g,kind,1);
 if(pistol){
  gripPistol(sR,tw(R0),V(.54,-.93,-.26),r.armR,q,1,1,support);
  const leftHint=V(-.61,-.96,-.2);
  if(rp>=0)gripArm(sL,tw(o.h),leftHint,r.armL,V(-.52,-.85,0).applyQuaternion(q),-1,undefined,true);
  else gripPistol(sL,tw(o.h),leftHint,r.armL,q,-1,1,support);
 }else{
  gripArm(sR,tw(R0),V(.6,-1,-.3),r.armR,V(0,1,.24).applyQuaternion(q),1);
  gripArm(sL,tw(o.h),V(-.6,-1,-.3),r.armL,V(0,0,1).applyQuaternion(q),-1);
 }
}
// Look just past the player's collision radius for a step with room to stand above it.
function autoJumpStep(dx,dz,maxHeight){
 const distance=Math.hypot(dx,dz);
 if(!distance)return false;
 const reach=.54+distance;
 const x=P.x+dx/distance*reach,z=P.z+dz/distance*reach;
 indexCollisions();
 const cell=collisionCells.get(collisionKey(x,z))||emptyCollisionCell;
 const step=cell.find(b=>!b.collisionRemoved&&b.h>P.y+.32&&b.h<=Math.min(P.y+1.05,maxHeight)
  &&(b.y0||0)<=P.y+.31&&x>b.x0&&x<b.x1&&z>b.z0&&z<b.z1);
 return !!step&&!cell.some(b=>!b.collisionRemoved&&b.h>step.h+.03&&(b.y0||0)<step.h+1.85
  &&x>b.x0-.38&&x<b.x1+.38&&z>b.z0-.38&&z<b.z1+.38);
}
/* movement: walk 7, sprint 10.5 with Shift (forward only), smoothed acceleration, mantle ledges while airborne, kick off walls with a fresh jump press */
function phys(dt,f,s,spd){const map=MAPS[sel.map],maxHeight=(map.ceilingY??Infinity)-1.85;
 if(P.mt){if(P.mt.ty<=maxHeight){P.mx=P.mz=0;mantleStep(dt);return}P.mt=null}
 if(map.swim&&quarrySwim(dt,f,s))return;
 const spc=jumpHeld()&&!ST.sj,jp=spc&&!P.jh;P.jh=!!spc;P.coy=P.on?.11:Math.max(0,(P.coy||0)-dt);P.jb=jp?.13:Math.max(0,(P.jb||0)-dt);const mp=multiplayerMovement(),sliding=mp&&ST.slide>0;
 const movementYaw=sliding?ST.slideYaw??yaw:yaw;
 const n=Math.hypot(f,s)||1,cy=Math.cos(movementYaw),sy=Math.sin(movementYaw);
 const ac_=mp?1-Math.exp(-dt*(P.on?(sliding?10:(f||s)?18:22):6.5)):Math.min(1,dt*(P.on?((f||s)?12:16):6.5));P.mx=(P.mx||0)+((-sy*f+cy*s)/n*spd-(P.mx||0))*ac_;P.mz=(P.mz||0)+((-cy*f-sy*s)/n*spd-(P.mz||0))*ac_;let dx=P.mx*dt,dz=P.mz*dt;
 if(P.wvx||P.wvz){dx+=P.wvx*dt;dz+=P.wvz*dt;const k=Math.exp(-4.5*dt);P.wvx*=k;P.wvz*=k;if(Math.hypot(P.wvx,P.wvz)<.3)P.wvx=P.wvz=0}
 const manualJump=(spc||P.jb>0)&&(P.on||P.coy>0);
 const autoJump=!manualJump&&OPT.autoJump&&P.on&&(f||s)&&!ST.crouch&&!ST.prone&&!ST.slide&&!ST.dive
  &&t0>=(P.autoJumpAt||0)&&autoJumpStep(dx,dz,maxHeight);
 mv(P,dx,dz,.4);
 const lunar=sel.map===LUNAR_MAP;
 if((manualJump||autoJump)&&P.vy<=1.5){
  const lifted=lunar&&manualJump&&Math.abs(P.y-(P.x<0?2.55:4.25))<.28&&lunarJumpPads.some(([x,z])=>Math.hypot(P.x-x,P.z-z)<1.48);
  P.vy=lifted?12.35:PK('Spring Legs')?9.4:7.6;P.on=0;P.coy=0;P.jb=0;P.jv=manualJump&&!lifted;
  if(lifted){beep(127,.32,'sine',.087);beep(520,.17,'triangle',.039)}
  if(autoJump)P.autoJumpAt=t0+.85;
  if(typeof feelJump=='function')feelJump();
 }else if(jp&&!P.on)tryWall();
 if(P.jv&&!spc&&!P.on&&P.vy>3.4)P.vy-=P.vy*Math.min(1,dt*9);
 P.vy-=(sdGameRuntime?.gravity()??(lunar?10.8:20))*dt;
 const rise=P.vy*dt,freeRise=rise>0&&map.headroom?map.headroom(P,rise):rise;
 P.y+=freeRise;
 if(freeRise<rise){P.vy=0;P.jv=0}
 if(P.y>maxHeight){P.y=maxHeight;P.vy=Math.min(0,P.vy);P.jb=0;P.coy=0}
 if(map.fallLimit!=null&&P.y<map.fallLimit){die();return}
 const g=gnd(P,maxHeight);if(P.y<=g){P.lvy=P.vy;P.y=g;P.vy=0;P.on=1;P.wj=0;P.jv=0}else P.on=0;
 if(!P.on&&(key.KeyW||touchMove.y>.25)&&P.vy<5&&t0>=(P.mcd||0))tryMantle(maxHeight)}
function tryMantle(maxHeight=Infinity){const fx_=-Math.sin(yaw),fz_=-Math.cos(yaw),px=P.x+fx_*.65,pz=P.z+fz_*.65;
 indexCollisions();
 for(const b of collisionCells.get(collisionKey(px,pz))||emptyCollisionCell){const up=b.h-P.y;if(b.collisionRemoved||up<.55||up>1.45||b.h>maxHeight||(mode=='Zombies'&&b.h>2.6)||(b.y0||0)>P.y+1.2||px<b.x0-.05||px>b.x1+.05||pz<b.z0-.05||pz>b.z1+.05)continue;
  const cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2,hx=Math.max(0,(b.x1-b.x0)/2-.3),hz=Math.max(0,(b.z1-b.z0)/2-.3),tx=cl(P.x+fx_,cx-hx,cx+hx),tz=cl(P.z+fz_,cz-hz,cz+hz);
  const room=MAPS[sel.map].playerRoom;if(room&&(Math.abs(tx)>room-.4||Math.abs(tz)>room-.4))continue;
  const ceiling=collisionCells.get(collisionKey(tx,tz))||emptyCollisionCell;
  if(ceiling.some(o=>o!==b&&!o.collisionRemoved&&tx>o.x0-.35&&tx<o.x1+.35&&tz>o.z0-.35&&tz<o.z1+.35&&(o.y0||0)<b.h+1.7&&o.h>b.h+.05))continue;
  P.mt={sx:P.x,sy:P.y,sz:P.z,tx,ty:b.h,tz,t:0,d:.42};P.vy=0;P.wvx=P.wvz=0;beep(300,.1,'triangle',.05);return}}
function mantleStep(dt){const m=P.mt;m.t+=dt;const k=Math.min(1,m.t/m.d),e=eas(Math.min(1,k/.55)),h=eas(Math.max(0,(k-.35)/.65));P.y=m.sy+(m.ty-m.sy)*e;P.x=m.sx+(m.tx-m.sx)*h;P.z=m.sz+(m.tz-m.sz)*h;P.vy=0;P.on=0;
 if(k>=1){P.x=m.tx;P.y=m.ty;P.z=m.tz;P.on=1;P.mt=null;P.mcd=t0+.4;P.wj=0;shake=Math.max(shake,.15)}}
function tryWall(){if(mode=='Zombies'||(P.wj||0)>=3||t0<(P.wcd||0))return;
 indexCollisions();
 for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const qx=P.x+dx*.55,qz=P.z+dz*.55;
  for(const b of collisionCells.get(collisionKey(qx,qz))||emptyCollisionCell){if(!b.collisionRemoved&&qx>b.x0&&qx<b.x1&&qz>b.z0&&qz<b.z1&&(b.y0||0)<P.y+1&&b.h>P.y+.9){P.vy=7.2;P.wvx=-dx*7;P.wvz=-dz*7;P.wj=(P.wj||0)+1;P.wcd=t0+.25;shake=Math.max(shake,.2);beep(420,.09,'triangle',.05);return}}}}

/* ===================== pvp.js ===================== */
/* Relay Breach. The host owns the clock, relay charge, round wins and reinforcement waves. */
const BREACH_ROUNDS=3,BREACH_WAVE=9;
const breachSites=[[0,0],[-16,6],[16,6]];
let breach=null;
function breachActive(){return mode===RELAY_BREACH&&sel.map===SWITCHYARD}
function breachCombatLocked(){return breachActive()&&breach?.phase!=='live'}
function breachSite(){return breachSites[breach?.sector||0]}
function breachSpawnPoint(team,actor,allowForward=true){
 const sign=team==='B'?1:-1;
 const round=breach?.round||1,attacking=breach?.attack===team,forward=allowForward&&attacking&&breach.sector>0;
 const id=actor===P?(myId||'local'):actor?.id??actor?.i??0;
 const hash=typeof id==='number'?id:[...id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,round);
 const x=sign*(forward?12:25)+(hash%2)*sign*1.23;
 const slots=forward?[4,5.5,7,8.5,10]:[-6.5,-3.25,0,3.25,6.5];
 return [x,slots[Math.floor(hash/2)%slots.length]];
}
function startBreach(){
 breach=null;
 if(!breachActive())return;
 const group=new THREE.Group();
 const frame=new THREE.MeshStandardMaterial({color:0x263b43,roughness:.57,metalness:.55});
 const trim=new THREE.MeshStandardMaterial({color:0xba7d3e,roughness:.58,metalness:.48});
 const terminals=breachSites.map(([x,z])=>{
  const g=new THREE.Group(),m=(geometry,material,x,y,z)=>{
   const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;g.add(mesh);return mesh;
  };
  m(LX.rb(.88,.16,.82,.05),trim,0,.08,0);
  m(LX.rb(.52,1.24,.38,.07),frame,0,.68,0);
  m(LX.rb(.8,.4,.37,.08),frame,0,1.39,0).rotation.x=-.18;
  const signal=new THREE.MeshBasicMaterial({color:0x8dcfe4});
  m(LX.rb(.55,.23,.02,.008),signal,0,1.41,.2).rotation.x=-.18;
  m(new THREE.CylinderGeometry(.035,.035,.49,8),trim,.28,1.72,0);
  const ring=new THREE.Mesh(new THREE.RingGeometry(4.55,4.68,48),new THREE.MeshBasicMaterial({color:0xe9b370,side:THREE.DoubleSide,transparent:true,opacity:.82,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.047;g.add(ring);
  g.position.set(x,0,z);group.add(g);
  return {signal,ring};
 });
 mapG.add(group);
 breach={round:1,attack:'A',phase:'ready',clock:3,sector:0,progress:0,lock:0,
  score:{A:0,B:0},wave:0,waveIn:BREACH_WAVE,A:0,B:0,winner:'',nextSync:0,terminals};
 updateBreachTerminals();
}
function updateBreachTerminals(){
 if(!breach)return;
 const b=breach;
 for(let i=0;i<b.terminals.length;i++){
  const {signal,ring}=b.terminals[i],active=i===b.sector;
  signal.color.setHex(active?(b.attack==='B'?0xff8d70:b.attack==='A'?0x81c9ff:0xffc16e):0x485a5b);
  ring.visible=active;
  ring.material.color.setHex(b.A&&b.B?0xffd175:signal.color.getHex());
 }
}
function stageBreachRound(round){
 const b=breach;
 b.round=round;b.attack=round===5?'':round%2?'A':'B';
 b.phase='ready';b.clock=3;b.sector=0;b.progress=0;b.lock=0;
 b.A=b.B=0;b.winner='';b.wave=0;b.waveIn=BREACH_WAVE;b.nextSync=0;
 for(const grenade of grs)S.remove(grenade.m);
 grs=[];
 for(const grenade of BHS.G)S.remove(grenade.m);
 BHS.G.length=0;
 teamDamage.clear();eqInit();skReset(true);ks=0;q=[];BST.n=0;
 releaseArenaInput();
 respawn();
 delete P.breachDeath;
 yaw=pTeam()==='A'?-Math.PI/2:Math.PI/2;pitch=0;C.rotation.set(0,yaw,0);
 for(const enemy of bots){
  if(enemy.net){enemy.al=0;enemy.m.visible=false;continue}
  if(netOn&&!isHost){enemy.al=0;enemy.m.visible=false;continue}
  spawn(enemy);enemy.cd=.7;enemy.np=null;enemy.nt=0;enemy.tg=null;delete enemy.breachDeath;
 }
 updateBreachTerminals();
}
function closeBreachRound(winner){
 const b=breach;
 if(b.phase!=='live')return;
 b.phase='result';b.clock=3;b.winner=winner;b.nextSync=0;
 if(winner)b.score[winner]++;
 trig=fresh=0;
 beep(winner===pTeam()?620:270,.19,'triangle',.08);
}
function breachReinforcements(){
 const b=breach;
 if(P.dead){
  P.breachDeath??={wave:b.wave,at:t0};
  if(b.phase==='live'&&b.wave>P.breachDeath.wave&&t0-P.breachDeath.at>.5){respawn();delete P.breachDeath}
 }
 if(netOn&&!isHost)return;
 for(const bot of bots){
  if(bot.net||bot.al)continue;
  bot.breachDeath??={wave:b.wave,at:t0};
  if(b.phase==='live'&&b.wave>bot.breachDeath.wave&&t0-bot.breachDeath.at>.5){
   spawn(bot);delete bot.breachDeath;bot.np=null;bot.nt=0;
  }
 }
}
function breachGoal(bot){
 const [x,z]=breachSite(),angle=bot.i*2.39996;
 const radius=bot.team===breach.attack||!breach.attack?2.6:3.6;
 const gx=x+Math.cos(angle)*radius,gz=z+Math.sin(angle)*radius;
 return navOK(gx,gz)?[gx,gz]:[x,z];
}
function breachTick(dt){
 const b=breach;
 if(!b)return;
 breachReinforcements();
 if(netOn&&!isHost){b.clock=Math.max(0,b.clock-dt);if(b.phase==='live')b.waveIn=Math.max(0,b.waveIn-dt);return}
 b.clock-=dt;
 if(b.phase==='ready'){
  if(b.clock<=0){b.phase='live';b.clock=b.attack?75:90;b.nextSync=0;beep(620,.12,'triangle',.065)}
 }else if(b.phase==='result'){
  if(b.clock<=0){
   if(!b.winner||b.score[b.winner]>=BREACH_ROUNDS||b.round===5){
    endGame(!b.winner?'Draw':b.winner===pTeam()?'Victory':'Defeat');return;
   }
   stageBreachRound(b.round+1);
  }
 }else{
  b.waveIn-=dt;
  if(b.waveIn<=0){b.wave++;b.waveIn+=BREACH_WAVE;b.nextSync=0;breachReinforcements()}
  const [x,z]=breachSite();
  b.A=b.B=0;
  const count=(team,px,py,pz)=>{
   const dx=px-x,dz=pz-z;
   if((team==='A'||team==='B')&&py<2.25&&dx*dx+dz*dz<=4.6**2)b[team]++;
  };
  if(!P.dead)count(pTeam(),P.x,P.y,P.z);
  for(const bot of bots)if(bot.al)count(bot.team,bot.net?bot.tx:bot.x,bot.net?bot.ty:bot.y,bot.net?bot.tz:bot.z);
  if(b.attack){
   const attacking=b[b.attack],defending=b[b.attack==='A'?'B':'A'];
   if(attacking&&!defending)b.progress=Math.min(1,b.progress+dt*(1+.28*Math.min(attacking-1,2))/7);
   if(defending&&!attacking)b.progress=Math.max(b.lock,b.progress-dt*.21);
   if(b.progress>=.5)b.lock=.5;
   if(b.progress>=1){
    if(!b.sector){
     b.sector=b.attack==='A'?2:1;b.progress=b.lock=0;b.clock+=25;b.A=b.B=0;b.nextSync=0;
     feedAll('Relay 1 secured · +25 seconds');beep(780,.16,'triangle',.085);
    }else closeBreachRound(b.attack);
   }else if(b.clock<=0&&(!(b.progress>0&&attacking)||b.clock<=-12))closeBreachRound(b.attack==='A'?'B':'A');
  }else{
   if(b.A&&!b.B)b.progress+=dt/7;
   if(b.B&&!b.A)b.progress-=dt/7;
   if(Math.abs(b.progress)>=1){b.progress=cl(b.progress,-1,1);closeBreachRound(b.progress>0?'A':'B')}
   else if(b.clock<=0)closeBreachRound(Math.abs(b.progress)>.015?b.progress>0?'A':'B':'');
  }
 }
 updateBreachTerminals();
 b.nextSync-=dt;
 if(netOn&&b.nextSync<=0){b.nextSync=.16;sendBreachState()}
}
function sendBreachState(){
 const b=breach;
 if(!b||!netOn||!isHost)return;
 netSend({t:'breach',stageRound:b.round,phase:b.phase,clock:Math.max(0,b.clock),sector:b.sector,
  progress:b.progress,score:b.score,wave:b.wave,waveIn:Math.max(0,b.waveIn),A:b.A,B:b.B,winner:b.winner});
}
function receiveBreachState(d){
 if(!run||!breachActive()||!breach||!netInteger(d.stageRound,5)||d.stageRound<breach.round||
    !['ready','live','result'].includes(d.phase)||!netInteger(d.sector,2)||
    ![d.clock,d.progress,d.waveIn].every(Number.isFinite)||d.clock<0||d.clock>120||
    Math.abs(d.progress)>1||d.waveIn<0||d.waveIn>BREACH_WAVE||
    !netInteger(d.wave,24)||!netInteger(d.A,20)||!netInteger(d.B,20))return;
 if(d.stageRound!==breach.round)stageBreachRound(d.stageRound);
 const b=breach;
 if(['ready','live','result'].indexOf(d.phase)<['ready','live','result'].indexOf(b.phase)||d.wave<b.wave)return;
 if(P.dead)P.breachDeath??={wave:b.wave,at:t0};
 Object.assign(b,{phase:d.phase,clock:d.clock,sector:d.sector,progress:d.progress,score:netTeamScores(d.score),
  wave:d.wave,waveIn:d.waveIn,A:d.A,B:d.B,winner:netTeam(d.winner)});
 updateBreachTerminals();
}
function breachPoseAllowed(data,link){
 if(!breachActive())return true;
 if(!breach||data.br!==breach.round)return false;
 const v=link.vt;
 if(v.breachRound===breach.round)return true;
 const [x,z]=breachSpawnPoint(mpTeams[link.peer],{id:link.peer});
 if(Math.hypot(data.x-x,data.z-z)>8){
  const [homeX,homeZ]=breachSpawnPoint(mpTeams[link.peer],{id:link.peer},false);
  if(Math.hypot(data.x-homeX,data.z-homeZ)>8)return false;
 }
 v.breachRound=breach.round;v.last=null;v.deadAt=null;
 recentDamage.delete(link.peer);
 return true;
}

/* ---------- simulated PvP (bots fight each other), Team Deathmatch, Capture the Flag, popups, killstreak panel; solo and private matches ---------- */
var ts={},lastBot=null,ksC='',flags=[],cs={A:0,B:0},myTeam='A',mpTeams={},obText='',fcc=0,zones=[],ds={A:0,B:0},dtk=0,zcc=0;
var teamMode=()=>mode=='Team Deathmatch'||mode=='Kill Confirmed'||mode=='Capture the Flag'||mode=='Domination'||mode=='Hardpoint'||mode===RELAY_BREACH,pTeam=()=>sdGameRuntime?.team()??(teamMode()?myTeam:'p'),ally=b=>mode=='Zombies'?!b.zom:teamMode()&&b.team==pTeam(),hl=()=>PK('Hardline')?1:0,tmOf=e=>e===P?pTeam():e.team,fl=t=>flags.find(f=>f.team==t),tn=t=>t=='A'?'Blue':'Red';
var hname=()=>netOn?myName:'You',feedAll=(t,objective=false)=>{feed(t);if(objective)arenaObjectiveSound();if(netOn&&isHost)netSend({t:'feed',s:t,objective})};
function leader(){const c=[{nm:hname(),k:kills,me:1},...bots.map(b=>({nm:b.nm,k:b.k||0}))];return c.reduce((a,b)=>b.k>a.k?b:a)}
function clearFlags(){for(const f of flags){S.remove(f.m);S.remove(f.ring)}flags=[];clearZones()}
var PBOTS=null;var botN=d=>PBOTS==null?d:PBOTS;
function setupBots(){if(typeof botNameReset=='function')botNameReset();kcReset();ts={};lastBot=null;clearFlags();cs={A:0,B:0};ds={A:0,B:0};dtk=0;if(practiceSession)return practiceSetup();if(mode==='Vehicle Arena'||mode==='Scripted')return;const cli=netOn&&!isHost,mk=(n,team,role)=>{if(cli)return;const b=addBot(60,1);b.team=team;b.nm=queuedBotNames.shift()||(typeof botName=='function'?botName(n,b):n);BHS.used.add(b.nm);b.k=0;b.cf=null;b.role=role;b.ox=(Math.random()-.5)*12;b.oz=(Math.random()-.5)*12;if(team==='A'||team==='B')markOperatorTeam(b.rig,team);spawn(b)};
 if(mode=='Slayer'||mode=='One in the Chamber')for(let i=0;i<botN(6);i++)mk((netOn?'Bot ':'Fighter ')+(i+1),'b'+i);
 if(mode=='Time Attack')for(let i=0;i<botN(8);i++)mk((netOn?'Bot ':'Fighter ')+(i+1),'b'+i);
 if(teamMode()){const hc=t=>Object.values(mpTeams).filter(x=>x==t).length;let nA=netOn?Math.max(0,5-hc('A')):4,nB=netOn?Math.max(0,5-hc('B')):5;if(PBOTS!=null){let cA=hc('A')+(netOn?0:1),cB=hc('B');nA=nB=0;for(let i=0;i<PBOTS;i++){if(cA+nA<=cB+nB)nA++;else nB++}}
  for(let i=0;i<nA;i++)mk((netOn?'Blue ':'Ally ')+(i+1),'A',i%2?'def':'atk');for(let i=0;i<nB;i++)mk((netOn?'Red ':'Enemy ')+(i+1),'B',i%2?'def':'atk');if(mode=='Capture the Flag')setupFlags();if(mode=='Domination')setupZones();if(mode=='Hardpoint')setupHP()}queuedBotNames=[]}
function freeNear(x,z){for(let r=0;r<40;r+=2)for(let a=0;a<6.3;a+=.7){const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;if(Math.abs(px)<H-3&&Math.abs(pz)<H-3&&!bx.some(b=>b.h>.5&&(b.y0||0)<2&&px>b.x0-2&&px<b.x1+2&&pz>b.z0-2&&pz<b.z1+2)&&(!MAPS[sel.map].inside||MAPS[sel.map].inside(px,pz))&&(typeof navOK!='function'||navOK(px,pz)))return[px,pz]}return[x,z]}
const lunarObjectiveY=(x,z)=>sel.map===LUNAR_MAP?lunarFloor(x,z):0;
function setupFlags(){const fb=MAPS[sel.map].fb||[[-H*.7,0],[H*.7,0]];flags=['A','B'].map((team,i)=>{const[hx,hz]=freeNear(...fb[i]),col=team=='A'?0x3d6ad6:0xd9432e,m=new THREE.Group(),pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,3.4,8),new THREE.MeshLambertMaterial({color:0xdddddd})),cloth=new THREE.Mesh(bg,new THREE.MeshBasicMaterial({color:col})),ring=new THREE.Mesh(new THREE.CylinderGeometry(1.8,1.8,.05,24),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.4}));
 pole.position.y=1.7;cloth.scale.set(1.3,.8,.05);cloth.position.set(.7,3,0);m.add(pole,cloth);m.position.set(hx,lunarObjectiveY(hx,hz),hz);ring.position.set(hx,lunarObjectiveY(hx,hz)+.05,hz);S.add(m,ring);return{team,hx,hz,x:hx,z:hz,st:'home',by:null,byk:'',dt:0,m,ring}})}
function retFlag(f,e){f.st='home';f.x=f.hx;f.z=f.hz;f.by=null;feedAll(`${tn(f.team)} flag returned${e?' by '+(e===P?hname():e.nm):''}`)}
function ctfGoal(b){const tm=b.team,EF=fl(tm=='A'?'B':'A'),OF=fl(tm);if(b.cf)return OF.st=='home'?[OF.hx,OF.hz]:[OF.x,OF.z];
 if(OF.st!='home'&&(b.role=='def'||Math.hypot(OF.x-b.x,OF.z-b.z)<30))return[OF.x,OF.z];
 if(b.role=='atk')return EF.st=='carried'&&tmOf(EF.by)==tm?[OF.hx+b.ox*.5,OF.hz+b.oz*.5]:[EF.x,EF.z];return[OF.hx+b.ox,OF.hz+b.oz]}
function ctfTick(dt){for(const f of flags){if(f.st=='carried'){const e=f.by;if(e===P?P.dead:!e.al){f.st='dropped';f.dt=0;e.cf=null;feedAll(tn(f.team)+' flag dropped')}else{f.x=e.x;f.z=e.z}}else if(f.st=='dropped'){f.dt+=dt;if(f.dt>15)retFlag(f)}
  f.m.position.set(f.x,lunarObjectiveY(f.x,f.z),f.z);f.m.visible=!(f.st=='carried'&&f.by===P)}
 for(const e of[...(P.dead?[]:[P]),...bots.filter(b=>b.al)]){const tm=tmOf(e),OF=fl(tm),EF=fl(tm=='A'?'B':'A');
  if(!e.cf&&EF.st!='carried'&&Math.hypot(e.x-EF.x,e.z-EF.z)<1.8){EF.st='carried';EF.by=e;e.cf=EF;feedAll(`${e===P?hname():e.nm} took the ${tn(EF.team)} flag`);if(e===P)msg('You have the flag! Bring it home',2.5)}
  if(OF.st=='dropped'&&Math.hypot(e.x-OF.x,e.z-OF.z)<1.8)retFlag(OF,e);
  if(e.cf&&OF.st=='home'&&Math.hypot(e.x-OF.hx,e.z-OF.hz)<2.5){cs[tm]++;feedAll(tn(tm)+' scored a flag',true);retFlag(e.cf);e.cf=null;if(e===P)bonusXP(.12)}}
 if(netOn&&isHost){fcc+=dt;if(fcc>.12){fcc=0;netSend({t:'f',cs,f:flags.map(f=>[f.st,+f.x.toFixed(1),+f.z.toFixed(1),f.by?(f.by===P?myId:f.by.net?f.by.id:'b'+f.by.i):''])})}}}
/* ---------- Domination: three zones, hold them to score, first team to 350 ---------- */
function clearZones(){
 for(const zone of zones){
  S.remove(zone.m);
  zone.m.traverse(part=>{
   if(part.isMesh)part.geometry.dispose();
   part.material?.map?.dispose();
   part.material?.dispose();
  });
 }
 zones=[];
}
function setupZones(){clearZones();const zp=MAPS[sel.map].zn||[[-H*.62,0],[0,0],[H*.62,0]];
 zones=zp.map(([zx,zz],i)=>{const[x,z]=freeNear(zx,zz),m=new THREE.Group(),R0=5.5,mt=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.28,depthWrite:false}),
  base=new THREE.Mesh(new THREE.CylinderGeometry(R0,R0,.06,40),mt(0xcccccc)),fill=new THREE.Mesh(new THREE.CylinderGeometry(R0,R0,.1,40),mt(0xcccccc)),beam=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,9,10),mt(0xcccccc)),
  cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d');g.font='700 100px Teko,Impact,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText('ABC'[i],64,70);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),depthTest:false,transparent:true}));
  base.position.y=.05;fill.position.y=.07;beam.position.y=4.5;sp.position.y=9.6;sp.scale.set(3,3,1);if(!window.SD_MOD_SESSION&&!R.xr.isPresenting)sp.visible=false;m.add(base,fill,beam,sp);m.position.set(x,lunarObjectiveY(x,z),z);S.add(m);
  const o={n:'ABC'[i],x,z,r:R0,m,base,fill,beam,sign:sp,o:'',cp:0,a:0,b:0};zoneVis(o);return o})}
function zoneVis(z){const col=z.o=='A'?0x62a8ff:z.o=='B'?0xff5a3a:0xcccccc,s=Math.max(.001,Math.abs(z.cp));z.base.material.color.setHex(col);z.beam.material.color.setHex(col);z.fill.material.color.setHex(z.cp>0?0x62a8ff:0xff5a3a);z.fill.scale.set(s,1,s);z.fill.visible=Math.abs(z.cp)>.01}
function domTick(dt){const ents=[...(P.dead?[]:[P]),...bots.filter(b=>b.al)];
 for(const z of zones){let a=0,b=0;for(const e of ents)if(Math.hypot(e.x-z.x,e.z-z.z)<z.r&&(e.y||0)<4+lunarObjectiveY(e.x,e.z)){if(tmOf(e)=='A')a++;else b++}
  z.a=a;z.b=b;if(a&&!b)z.cp=Math.min(1,z.cp+dt*.22*Math.min(a,3));else if(b&&!a)z.cp=Math.max(-1,z.cp-dt*.22*Math.min(b,3));
  let o=z.o;if(z.cp>=1)o='A';else if(z.cp<=-1)o='B';else if((o=='A'&&z.cp<=0)||(o=='B'&&z.cp>=0))o='';
  if(o!=z.o){z.o=o;if(o){feedAll(tn(o)+' captured Zone '+z.n,true);if(o==pTeam())bonusXP(.02)}}
  zoneVis(z)}
 dtk+=dt;while(dtk>=2){dtk-=2;for(const z of zones)if(z.o)ds[z.o]++}
 if(netOn&&isHost){zcc+=dt;if(zcc>.15){zcc=0;netSend({t:'z',ds,z:zones.map(z=>[z.o,+z.cp.toFixed(2)])})}}}
/* ---------- Hardpoint: one scoring zone with a visible perimeter that moves to the next location every 60 seconds. A team scores 1 point per second while at least one of its players is inside
   and nobody from the other team is. First to 250 wins. ---------- */
var hpIdx=0,hpTL=60,hpS=0,hpPos=[];
function hpMake(x,z,idx){const R0=7,mt=(c,o)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide}),m=new THREE.Group(),
 ring=new THREE.Mesh(new THREE.RingGeometry(R0-.45,R0,64),mt(0xffffff,.9)),base=new THREE.Mesh(new THREE.CylinderGeometry(R0,R0,.05,48),mt(0xffffff,.16)),wall=new THREE.Mesh(new THREE.CylinderGeometry(R0,R0,2.2,48,1,true),mt(0xffffff,.12)),beam=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,12,10),mt(0xffffff,.3)),
 cv=document.createElement('canvas');cv.width=256;cv.height=96;const g=cv.getContext('2d');g.font='700 70px Teko,Impact,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText('HARDPOINT',128,50);
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cv),depthTest:false,transparent:true}));ring.rotation.x=-Math.PI/2;ring.position.y=.1;base.position.y=.04;wall.position.y=1.1;beam.position.y=6;sp.position.y=13;sp.scale.set(6,2.25,1);if(!window.SD_MOD_SESSION&&!R.xr.isPresenting)sp.visible=false;m.add(ring,base,wall,beam,sp);m.position.set(x,lunarObjectiveY(x,z),z);S.add(m);
 const o={n:'HP',x,z,r:R0,m,base,fill:ring,beam,wall,ring,sign:sp,o:'',cp:0,a:0,b:0,idx,st:''};hpVis(o);return o}
function hpVis(z){const col=z.st=='A'?0x62a8ff:z.st=='B'?0xff5a3a:z.st=='c'?0xffd24a:0xffffff;for(const k of['ring','base','wall','beam'])z[k].material.color.setHex(col)}
function hpPlace(i){clearZones();hpPos=MAPS[sel.map].zn||[[-H*.62,0],[0,0],[H*.62,0]];hpIdx=i%hpPos.length;const[x,z]=freeNear(hpPos[hpIdx][0],hpPos[hpIdx][1]);zones=[hpMake(x,z,hpIdx)]}
function setupHP(){hpTL=60;hpS=0;hpPlace(Math.random()*3|0)}
function hpApply(h){if(!zones[0]||zones[0].idx!=h.i){clearZones();zones=[hpMake(h.x,h.z,h.i)]}const z=zones[0];z.st=h.st;z.o=h.st=='A'||h.st=='B'?h.st:'';hpTL=h.tl;hpVis(z)}
function hpTick(dt){const z=zones[0];if(!z)return;const ents=[...(P.dead?[]:[P]),...bots.filter(b=>b.al)];let a=0,b=0;for(const e of ents)if(Math.hypot(e.x-z.x,e.z-z.z)<z.r&&(e.y||0)<4+lunarObjectiveY(e.x,e.z)){if(tmOf(e)=='A')a++;else b++}
 const st=a&&b?'c':a?'A':b?'B':'';if(st!=z.st){z.st=st;z.o=st=='A'||st=='B'?st:'';if(z.o&&z.lastControl!==z.o){z.lastControl=z.o;feedAll(tn(z.o)+' secured the Hardpoint',true)}hpVis(z)}
 z.a=a;z.b=b;hpS+=dt;while(hpS>=1){hpS-=1;if(a&&!b)ds.A++;else if(b&&!a)ds.B++}
 const pre=hpTL;hpTL-=dt;if(Math.floor(pre)!=Math.floor(hpTL)&&hpTL<=5&&hpTL>0)beep(700,.08,'square',.05);
 if(hpTL<=0){hpTL=60;hpPlace(hpIdx+1)}
 if(netOn&&isHost){zcc+=dt;if(zcc>.15){zcc=0;const q=zones[0];netSend({t:'z',ds,z:[[q.o,0]],hp:{i:hpIdx,x:q.x,z:q.z,tl:+hpTL.toFixed(1),st:q.st}})}}}
/* bots head for the zone that is nearest and not already theirs; defenders also stay on zones their team owns */
function domGoal(b){if(!zones.length)return null;if(b.zi==null||t0>(b.zr||0)){b.zr=t0+3+Math.random()*3;const tm=b.team;b.zi=zones.map((z,i)=>({i,s:Math.hypot(z.x-b.x,z.z-b.z)+(z.o==tm?(b.role=='def'?0:60):0)+Math.random()*25})).sort((p,q)=>p.s-q.s)[0].i}
 const z=zones[b.zi];return[z.x+b.ox*.3,z.z+b.oz*.3]}
function target(b){let best=null,bd=1e9;for(const t of bots){if(t===b||!t.al||t.team==b.team)continue;const d=Math.hypot(t.x-b.x,t.z-b.z);if(d<bd){bd=d;best=t}}
 if(!P.dead&&b.team!=pTeam()&&Math.hypot(P.x-b.x,P.z-b.z)<bd)best=P;return best}
function botHit(t,d,by,head){takeDmg(t,d,by);t.fl=.08;if(t.hp<=0){awardTeamAssists(supportId(t),supportId(by),t.nm);t.al=0;t.dc=(t.dc||0)+1;bodyFall(t);t.rt=2.5;burst(V(t.x,1,t.z),20,0xb5452e,6,.8,.15);by.k=(by.k||0)+1;ts[by.team]=(ts[by.team]||0)+1;feed(`${by.nm} ▸ ${t.nm}`);announce(t,by,head);if(by.net&&!by.hb)skNukeCredit(by.id)}}
function botScoreOnMe(){const b=lastBot;lastBot=null;if(b&&!b.net){b.k=(b.k||0)+1;ts[b.team]=(ts[b.team]||0)+1;feed(`${b.nm} ▸ You`)}}
function updBots(dt){if(breachCombatLocked()||practiceSession||netOn&&!isHost||sdGameRuntime?.aiDisabled())return;for(const b of bots){if(b.net||b.zom||sdGameRuntime?.aiIdle(b))continue;
 if(!b.al){if(b.rt>0&&mode!='Survival'&&!breachActive()){b.rt-=dt;if(b.rt<=0)spawn(b)}continue}
 if(b.stun>0){b.stun-=dt;continue}
 if(b.sh<b.msh&&t0-b.lh>4)b.sh=Math.min(b.msh,b.sh+40*dt);if(b.rl>0)b.rl-=dt;
 b.ts=(b.ts||0)-dt;if(b.ts<=0||!b.tg||(b.tg===P?P.dead:!b.tg.al)){b.ts=.5;b.tg=target(b)}
 const t=b.tg,g=breachActive()?breachGoal(b):mode=='Capture the Flag'?ctfGoal(b):mode=='Domination'||mode=='Hardpoint'?domGoal(b):mode=='Kill Confirmed'?kcGoal(b):null,td=t?Math.hypot(t.x-b.x,t.z-b.z):1e9,obj=g&&td>=(breachActive()?8:b.cf?7:20);if(!t&&!g)continue;
 const mt=obj?{x:g[0],z:g[1]}:t,dx=mt.x-b.x,dz=mt.z-b.z,dd=Math.hypot(dx,dz),ang=Math.atan2(dx,dz);
 b.ot-=dt;if(b.ot<=0){b.ot=1+Math.random()*1.5;b.off=(Math.random()-.5)*2.2||1}
 const h=obj?ang+b.off*.45:ang+(dd>16?b.off*.3:dd<7?Math.PI+b.off*.3:Math.sign(b.off)*1.4),sp=(obj?4.2:3.4)*Math.min(b.df,1.6)*(b.sm||1),px=b.x,pz=b.z;
 if(obj||dd>14||!navLos(b.x,b.z,mt.x,mt.z)){if(!(obj&&dd<(breachActive()?1:2.5)))navMove(b,dt,mt.x,mt.z,sp)}
 else{mv(b,Math.sin(h)*sp*dt,Math.cos(h)*sp*dt,.45);if(Math.hypot(b.x-px,b.z-pz)<sp*dt*.3&&dd>2.5){b.off=(Math.random()<.5?-1:1)*2.5;b.ot=.8}}
 if(MAPS[sel.map].swim)quarryBotDepth(b,dt);
 if(sel.map===LUNAR_MAP)b.y=gnd(b);
 b.m.position.set(b.x,b.y,b.z);b.m.rotation.y=t?Math.atan2(t.x-b.x,t.z-b.z):ang;b.cd-=dt;
 if(t&&b.cd<=0&&!(b.rl>0)&&td<45&&!sdGameRuntime?.aiPassive(b)){const o=V(b.x,b.y+1.5,b.z),tv=V(t.x,(t.y||0)+1.2,t.z).sub(o),D=tv.length();tv.divideScalar(D);
  if(castW(o,tv,D)>=D-.1){const w=W[b.wk]||W.AR;b.am=(b.am==null||b.amk!=b.wk?w.m:b.am)-1;b.amk=b.wk;if(b.am<=0){b.rl=w.rl;b.am=w.m;FOL.bot(b,w)}b.bn=(b.bn||0)-1;b.cd=w.r*(.9+Math.random()*.3)+(b.bn<=0?.45+Math.random()*.7:0);if(b.bn<=0)b.bn=w.burst?w.burst:w.au?3+(Math.random()*5|0):1;{b.viewShot=t0;const mz=muzzle(b),tp=V(t.x,(t.y||0)+1.2,t.z),ev=tp.clone().sub(mz),L2=ev.length();ev.divideScalar(L2);if(b.wk=='RG'){rgBeam(mz,ev,L2,1);rgImpact(mz.clone().add(ev.clone().multiplyScalar(L2)))}else{tr(mz,ev,L2,b.team==='A'?0x62a8ff:0xff5a3a,.08,1);if(b.wk=='RL'&&JX.explode)JX.explode(mz.clone().add(ev.clone().multiplyScalar(L2)),W.RL.ex)}muzzleFlash(mz,b.wk);otherSnd(b.wk,mz);if(netOn&&isHost)netSend({t:'bsh',i:b.i,w:b.wk,x:+tp.x.toFixed(1),y:+tp.y.toFixed(1),z:+tp.z.toFixed(1)})}
   const ch=Math.max(.12,.5-td/110)*Math.min(1.3,b.df)*(b.hm||1);let n=0;for(let i=0;i<(w.pel||1);i++)if(Math.random()<ch)n++;if(n){const dm=n*(w.d+(w.ex?w.ex.d*.7:0))*falloff(w,td);if(t===P)hurt(dm*(typeof ST!='undefined'?(ST.prone?.7:ST.crouch?.85:1):1),b,!w.ex);else if(t.net)netSend({t:'hit',to:t.id,d:dm,bot:b.i,bullet:!w.ex});else botHit(t,dm,b)}}}}}
function pvpTick(dt){
 const goal=sdGameRuntime?.scoreLimit()??(window.SD_MOD_SESSION?modRules.scoreLimit:undefined);
 if(mode=='Capture the Flag'){const target=goal??3;ctfTick(dt);const A=fl('A'),B=fl('B'),st=f=>f.st=='home'?'safe':f.st=='dropped'?'dropped':'taken';setObjectiveText(`Blue ${cs.A} - ${cs.B} Red  ·  first to ${target}  ·  Blue flag ${st(A)}  ·  Red flag ${st(B)}`);const w=cs.A>=target?'A':cs.B>=target?'B':'';if(w)endGame(w==pTeam()?'Victory':'Defeat');return}
 if(mode=='Hardpoint'){const target=goal??250;hpTick(dt);const z=zones[0];setObjectiveText(`Blue ${ds.A} – ${ds.B} Red  ·  first to ${target}  ·  Hardpoint ${hpIdx+1}/${hpPos.length}  ·  moves in ${Math.max(0,Math.ceil(hpTL))}s  ·  `+(z?z.st=='c'?'CONTESTED':z.st=='A'?'BLUE HOLDING':z.st=='B'?'RED HOLDING':'EMPTY':''));const w=ds.A>=target?'A':ds.B>=target?'B':'';if(w)endGame(w==pTeam()?'Victory':'Defeat');return}
 if(mode=='Domination'){const target=goal??350;domTick(dt);setObjectiveText(`Blue ${ds.A} – ${ds.B} Red  ·  first to ${target}  ·  `+zones.map(z=>z.n+' '+(z.o?z.o=='A'?'blue':'red':'open')).join('  ·  '));const w=ds.A>=target?'A':ds.B>=target?'B':'';if(w)endGame(w==pTeam()?'Victory':'Defeat');return}
 if(mode=='Kill Confirmed'){const target=goal??KC_WIN;kcTick(dt);setObjectiveText(`Blue ${kc.A} – ${kc.B} Red  ·  first to ${target} confirms  ·  tags ${kcTags.length}`);const w=kc.A>=target?'A':kc.B>=target?'B':'';if(w)endGame(w==pTeam()?'Victory':'Defeat');return}
 if(mode=='Team Deathmatch'){const target=goal??50;setObjectiveText(`Blue ${ts.A||0}  ·  Red ${ts.B||0}   (first to ${target})`);const w=(ts.A||0)>=target?'A':(ts.B||0)>=target?'B':'';if(w)endGame(w==pTeam()?'Victory':'Defeat');return}
 if(window.SD_MOD_SESSION&&modRules.base==='Gun Game'){
  setObjectiveText(`${modRules.name}  ·  Weapon ${GG.i+1} / ${GG.lad.length}  ·  ${W[GG.lad[GG.i]].n}`);
  if(bots.some(bot=>bot.k>=GG.lad.length))endGame('Defeat');
  return;
 }
 const target=goal??SLAYER_KILLS,l=leader();setObjectiveText(`${window.SD_MOD_SESSION?modRules.name||'Slayer':'Slayer'}  ·  Leader ${l.nm} ${l.k} / ${target}`);if(l.k>=target)endGame(l.me?'Victory':l.nm+' wins')}
;
/* ######## weapons.js ######## */
/* ===================== weapons.js ===================== */
/* ---------- MVR-67: full-auto assault rifle (unlocked from the start). Excellent accuracy and range, offset by a slower rate of fire.
   Model built from boxes: bronze receiver and M-LOK handguard, black lower, flip-up sights on a top rail, vented muzzle brake,
   amber magazine and an angular folding-style stock with a cheek riser. Built along +z, muzzle at z=.98 ---------- */
W.MVR={n:'MVR-67',d:40,r:.14,m:24,sp:.005,rc:1.6,pel:1,au:1,rl:2.5,len:.7,col:0x8f6e3e};
PRI.splice(1,0,'MVR');WG.MVR=[1,0x8f6e3e,1,0xffb060];RLK.MVR='mag';BOTGUNS.push('MVR');
function mkMVR(g,rm){const M=c=>new THREE.MeshLambertMaterial({color:c}),tan=rm||M(0x8f6e3e),blk=M(0x15171a),dk=M(0x24272c),gr=M(0x3a3e44),amber=M(0xc8782a),steel=M(0x8a9098),
  box=(w,h,d,x,y,z,m,rx,ry)=>{const o=new THREE.Mesh(bg,m);o.scale.set(w,h,d);o.position.set(x,y,z);if(rx)o.rotation.x=rx;if(ry)o.rotation.y=ry;g.add(o);return o};
 /* receiver */
 box(.088,.108,.5,0,.002,.15,tan);box(.092,.03,.34,0,.045,.16,dk);box(.07,.07,.34,0,-.07,.1,blk);box(.09,.02,.08,0,-.03,.34,blk);
 box(.012,.05,.07,.048,.0,.32,blk);box(.012,.03,.05,.048,.02,.1,gr);box(.01,.05,.016,-.049,.02,.02,gr);
 /* ejection port and charging handle */
 box(.004,.04,.1,.045,.03,.1,blk);box(.022,.02,.05,0,.062,-.04,gr);box(.01,.03,.014,.05,.0,.04,steel);
 /* handguard with M-LOK slots, vents and a rail */
 box(.082,.098,.44,0,.004,.62,tan);box(.084,.03,.44,0,.044,.62,dk);for(let i=0;i<5;i++){box(.086,.012,.04,0,-.012,.46+i*.075,blk);box(.012,.03,.045,.044,.014,.46+i*.075,blk);box(.012,.03,.045,-.044,.014,.46+i*.075,blk)}
 box(.07,.02,.4,0,-.052,.62,blk);box(.03,.03,.1,0,-.07,.7,dk,0);
 /* top rail with teeth */
 box(.03,.02,.92,0,.074,.42,blk);for(let i=0;i<14;i++)box(.034,.008,.012,0,.086,-.02+i*.066,dk);
 /* barrel, gas block and muzzle brake */
 box(.03,.03,.2,0,.01,.94,dk);box(.045,.045,.05,0,.01,.78,gr);box(.054,.056,.12,0,.01,1.0,blk);for(let i=0;i<3;i++){box(.058,.012,.014,0,.012,.96+i*.035,tan)}box(.02,.02,.012,0,.01,1.066,dk);
 /* flip-up sights: rear with an aperture, front with a post */
 mkSights(g,'MVR',{yt:.138,yb:.086,yf:.086,zr:.0,zf:.77});
 /* grips */
 box(.046,.15,.06,0,-.15,-.06,blk,.3);box(.05,.02,.07,0,-.225,-.09,dk,.3);box(.012,.1,.05,.026,-.14,-.06,gr,.3);box(.012,.1,.05,-.026,-.14,-.06,gr,.3);
 box(.012,.012,.1,0,-.1,.14,dk);box(.012,.04,.012,0,-.085,.2,dk);box(.012,.04,.012,0,-.085,.08,dk);
 box(.05,.02,.07,0,-.056,.5,gr);box(.034,.06,.1,0,-.09,.52,blk);
 /* amber magazine */
 const mg=[box(.046,.2,.08,0,-.17,.2,amber,.12),box(.05,.02,.088,0,-.275,.188,dk,.12)];
 box(.052,.2,.02,0,-.17,.255,blk,.12);
 /* stock: hinge, skeletal arms, cheek riser and butt pad */
 box(.06,.1,.04,0,0,-.13,dk);box(.04,.025,.26,0,.03,-.28,blk);box(.04,.025,.22,0,-.05,-.26,blk,.12);box(.044,.05,.16,0,.062,-.3,gr);box(.05,.13,.04,0,-.01,-.42,dk);box(.056,.03,.05,0,.062,-.42,blk);
 g.userData.a={r:[0,-.14,-.05],l:[0,-.09,.62],m:[0,-.17,.2]};g.userData.mags=mg;return g}
;
/* ######## models.js ######## */
/* ===================== models.js ===================== */
/* ---------- detailed weapon models for the guns that used to be five blocks: KN-115, SMG, Battle Rifle, Machine Pistol, Sniper Rifle, Rocket Launcher and RayGun.
   Every model is built to be seen from any side (both flanks, top, underside, front and back): rounded barrels, trigger guards and triggers, ejection ports, rails,
   vents, stocks with pads, magazines with base plates, charging handles. Camo material rm replaces the body parts. Built along +z, muzzle at about z = length. ---------- */
function gunKit(g,rm){const cache={},M=c=>cache[c]||(cache[c]=new THREE.MeshLambertMaterial({color:c})),E=c=>cache['e'+c]||(cache['e'+c]=new THREE.MeshBasicMaterial({color:c})),
 add=(m,x,y,z,rx,ry,rz)=>{m.position.set(x,y,z);if(rx||ry||rz)m.rotation.set(rx||0,ry||0,rz||0);g.add(m);return m};
 return{M,E,body:rm,
  box:(w,h,d,x,y,z,mat,rx,ry,rz)=>{const m=new THREE.Mesh(bg,mat);m.scale.set(w,h,d);return add(m,x,y,z,rx,ry,rz)},
  cyl:(r,len,x,y,z,mat,rf,seg,open=false)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(rf==null?r:rf,r,len,seg||14,1,open),mat);m.rotation.x=Math.PI/2;m.position.set(x,y,z);g.add(m);return m},
  cylY:(r,h,x,y,z,mat,rx,rz,rt)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(rt==null?r:rt,r,h,12),mat);return add(m,x,y,z,rx,0,rz)},
  cone:(r,len,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.ConeGeometry(r,len,10),mat);m.rotation.x=Math.PI/2;m.position.set(x,y,z);g.add(m);return m},
  sph:(r,x,y,z,mat,sx,sy,sz)=>{const m=new THREE.Mesh(sg,mat);m.scale.set(r*(sx||1),r*(sy||1),r*(sz||1));return add(m,x,y,z)},
  ring:(r,t,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,16),mat);return add(m,x,y,z)}}}
var MODELS={};
MODELS.SMG=function(g,rm,key='SMG'){const k=gunKit(g,rm),M=k.M,body=rm||M(0x5a4a40),dk=M(0x17181b),gm=M(0x2d2f34),steel=M(0x8a9098),mags=[];
 k.box(.07,.095,.34,0,0,.18,body);k.box(.066,.022,.3,0,.056,.18,gm);k.box(.004,.034,.09,.036,.01,.14,dk);k.box(.014,.014,.04,.038,.025,.07,steel);
 k.cyl(.04,.28,0,.005,.48,gm);for(let i=0;i<5;i++){k.box(.082,.012,.02,0,.005,.38+i*.045,dk);k.box(.012,.05,.02,.04,.005,.38+i*.045,dk);k.box(.012,.05,.02,-.04,.005,.38+i*.045,dk)}
 k.cyl(.014,.14,0,.005,.66,dk);k.cyl(.022,.08,0,.005,.7,dk);k.cyl(.026,.02,0,.005,.745,gm);
 k.box(.05,.012,.28,0,.068,.3,gm);k.box(.04,.12,.04,0,-.1,.08,dk,.3);k.box(.045,.02,.05,0,-.165,.04,gm,.3);k.box(.05,.008,.08,0,-.052,.2,gm);k.box(.004,.026,.07,0,-.066,.205,dk);k.box(.01,.026,.01,0,-.068,.225,steel);
 mags.push(k.box(.036,.2,.062,0,-.17,.24,dk,.04));mags.push(k.box(.04,.016,.066,0,-.274,.236,gm,.04));k.box(.03,.09,.036,0,-.082,.42,gm);k.cylY(.016,.07,0,-.12,.4,dk);
 k.box(.014,.014,.2,.025,.01,-.18,steel);k.box(.014,.014,.2,-.025,.01,-.18,steel);k.box(.06,.1,.02,0,-.01,-.29,gm);k.box(.07,.02,.04,0,.05,-.29,dk);k.box(.014,.12,.014,.03,-.03,-.22,steel,.3);k.box(.014,.12,.014,-.03,-.03,-.22,steel,.3);
 g.userData.a={r:[0,-.12,.06],l:[0,-.1,.42],m:[0,-.17,.24]};g.userData.mags=mags;mkSights(g,key,{yt:.118,yb:.0785,yf:.0785,zr:.1,zf:.54});return g};
/* ---- Battle Rifle: long rounded handguard, flash hider, thumbhole-style stock, straight 20 round magazine, rear leaf sight ---- */
MODELS.BR=function(g,rm){const k=gunKit(g,rm),M=k.M,body=rm||M(0x2f4a3a),dk=M(0x15171a),gm=M(0x2b2e33),steel=M(0x8a9098),wood=M(0x4a3a2a),mags=[];
 k.box(.078,.108,.46,0,0,.2,body);k.box(.072,.028,.42,0,.06,.2,gm);k.box(.004,.04,.1,.04,.012,.16,dk);k.box(.016,.014,.05,.042,.03,.07,steel);
 k.cyl(.04,.46,0,.002,.68,body);for(let i=0;i<6;i++){k.box(.012,.04,.024,.04,.01,.5+i*.07,dk);k.box(.012,.04,.024,-.04,.01,.5+i*.07,dk)}k.cyl(.043,.02,0,.002,.46,gm);k.cyl(.043,.02,0,.002,.9,gm);
 k.cyl(.015,.22,0,.004,1.0,dk);k.cyl(.024,.12,0,.004,1.08,gm);for(let i=0;i<3;i++)k.box(.054,.008,.018,0,.004,1.04+i*.03,dk);k.cyl(.02,.014,0,.004,1.15,dk);
 k.box(.04,.018,.4,0,.078,.52,gm);k.box(.036,.03,.034,0,.075,.18,gm);k.box(.04,.12,.05,0,-.1,.05,dk,.32);k.box(.05,.02,.06,0,-.165,0,gm,.32);k.box(.008,.03,.1,0,-.07,.14,steel);k.box(.01,.028,.012,0,-.07,.17,steel);
 mags.push(k.box(.04,.15,.1,0,-.13,.24,gm,.05));mags.push(k.box(.044,.016,.104,0,-.215,.236,dk,.05));
 k.box(.06,.12,.05,0,.01,-.02,gm);k.box(.05,.09,.36,0,.0,-.26,wood);k.box(.05,.06,.2,0,-.085,-.16,wood,.05);k.box(.054,.13,.04,0,-.02,-.46,dk);k.box(.044,.04,.15,0,.075,-.28,wood);
 k.box(.024,.05,.034,0,.063,.9,gm);k.box(.034,.012,.034,0,.04,.9,dk);
 g.userData.a={r:[0,-.12,.04],l:[0,-.07,.68],m:[0,-.13,.24]};g.userData.mags=mags;mkSights(g,'BR',{yt:.12,yb:.0885,yf:.0885,zr:.06,zf:.9});return g};
/* ---- Machine Pistol: boxy slide with serrations, short barrel, extended stick magazine, folding stabiliser, small front grip ---- */
MODELS.MP=function(g,rm){const k=gunKit(g,rm),M=k.M,body=rm||M(0x3a3a4a),dk=M(0x15171a),gm=M(0x2b2e33),steel=M(0x8a9098),mags=[];
 k.box(.052,.07,.34,0,.02,.14,body);k.box(.056,.014,.3,0,.062,.14,gm);for(let i=0;i<6;i++)k.box(.058,.05,.01,0,.025,.03+i*.016,dk);k.box(.004,.03,.08,.027,.03,.15,dk);
 k.box(.044,.04,.28,0,-.034,.17,gm);k.cyl(.012,.1,0,.03,.37,dk);k.cyl(.018,.05,0,.03,.4,gm);
 k.box(.04,.11,.052,0,-.09,.02,dk,.22);k.box(.044,.014,.06,0,-.15,-.01,gm,.22);k.box(.006,.022,.07,0,-.058,.12,dk);k.box(.01,.022,.01,0,-.058,.14,steel);k.box(.03,.014,.065,0,-.04,.075,gm);
 mags.push(k.box(.032,.19,.052,0,-.14,.17,dk,.02));mags.push(k.box(.036,.014,.056,0,-.24,.168,gm,.02));k.box(.024,.07,.03,0,-.07,.3,gm);k.cylY(.014,.05,0,-.1,.28,dk);
 k.box(.012,.012,.14,.02,.03,-.02,steel);k.box(.012,.012,.14,-.02,.03,-.02,steel);k.box(.05,.05,.014,0,.03,-.1,gm);
 g.userData.a={r:[0,-.1,.02],l:[0,-.08,.3],m:[0,-.14,.17]};g.userData.mags=mags;mkSights(g,'MP',{yt:.1,yb:.0765,yf:.0765,zr:.05,zf:.34});return g};
/* ---- Sniper Rifle: heavy barrel, bolt, solid stock, scope and folded bipod ---- */
const sniperObjectiveGlass=new THREE.MeshPhysicalMaterial({color:0x6ab0ff,roughness:.16,metalness:.32,
 transparent:true,opacity:.18,depthWrite:false,clearcoat:1,side:THREE.DoubleSide});
const sniperObjectiveGeometry=new THREE.CircleGeometry(.036,24);
MODELS.SN=function(g,rm){const k=gunKit(g,rm),M=k.M,body=rm||M(0x2a2f4a),dk=M(0x111316),gm=M(0x2b2e33),steel=M(0x8a9098),mags=[];
 k.box(.07,.1,.5,0,0,.22,body);k.box(.066,.024,.46,0,.06,.22,gm);k.box(.004,.034,.1,.036,.02,.2,dk);k.cyl(.007,.1,.07,.03,.12,steel);k.sph(.018,.07,.03,.06,steel);
 k.cyl(.024,.7,0,.012,.8,dk);k.cyl(.034,.4,0,.012,.52,body);k.cyl(.022,.1,0,.012,1.18,gm);for(let i=0;i<3;i++)k.box(.054,.006,.016,0,.012,1.14+i*.032,dk);k.cyl(.026,.012,0,.012,1.1,gm);
 /* scope on two rings: tube, bells, lens, turrets */
 const scopeStart=g.children.length;
 k.cyl(.027,.34,0,.11,.36,gm,.027,20,true);
 k.cyl(.027,.1,0,.11,.2,gm,.036,20,true);k.cyl(.04,.1,0,.11,.52,gm,.027,20,true);
 k.ring(.033,.003,0,.11,.149,gm);k.ring(.037,.003,0,.11,.571,gm);
 const objective=new THREE.Mesh(sniperObjectiveGeometry,sniperObjectiveGlass);objective.position.set(0,.11,.57);g.add(objective);
 k.cylY(.01,.04,0,.14,.36,dk);k.cylY(.01,.04,.034,.11,.36,dk,0,Math.PI/2);
 for(const z of[.26,.46]){k.box(.01,.05,.024,.02,.075,z,gm);k.box(.01,.05,.024,-.02,.075,z,gm);k.box(.05,.012,.024,0,.052,z,dk)}
 for(const mesh of g.children.slice(scopeStart)){mesh.userData.nativeScope=true;mesh.userData.noMerge=true}
 k.box(.04,.12,.052,0,-.1,.04,dk,.3);k.box(.05,.018,.06,0,-.165,0,gm,.3);k.box(.008,.03,.1,0,-.066,.16,steel);
 mags.push(k.box(.04,.12,.07,0,-.1,.28,dk,.04));mags.push(k.box(.044,.014,.074,0,-.165,.278,gm,.04));
 k.box(.06,.12,.06,0,.0,-.04,gm);k.box(.05,.11,.4,0,.0,-.28,body);k.box(.04,.04,.24,0,.07,-.27,body);k.box(.06,.16,.04,0,-.02,-.5,dk);k.box(.044,.07,.18,0,-.075,-.2,body,.1);
 for(const s of[-1,1]){k.cylY(.006,.18,s*.04,-.05,.62,steel,.55,s*.18);k.box(.012,.02,.02,s*.036,-.025,.6,dk)}
 k.box(.064,.014,.044,.018,.066,.115,gm);k.box(.072,.014,.033,.027,.027,.89,gm);
 mkSights(g,'SN',{xt:.058,yt:.145,yb:.074,yf:.035,zr:.115,zf:.89});
 g.userData.a={r:[0,-.12,.04],l:[0,-.07,.72],m:[0,-.1,.28]};g.userData.mags=mags;return g};
/* ---- Rocket Launcher: shoulder tube with flared rear, loaded warhead, sights, two grips, vents, strap rings ---- */
MODELS.RL=function(g,rm){const k=gunKit(g,rm),M=k.M,body=rm||M(0x7a3a2a),dk=M(0x15171a),gm=M(0x2b2e33),steel=M(0x8a9098),red=M(0xc0392b),oli=M(0x4a5030);
 k.cyl(.07,.98,0,0,.42,body);k.cyl(.078,.12,0,0,.0,gm,.1);k.cyl(.1,.06,0,0,-.08,gm,.078);k.cyl(.076,.06,0,0,.92,gm);k.cyl(.065,.02,0,0,.95,dk);
 k.cone(.05,.16,0,0,1.07,red);k.cyl(.05,.12,0,0,.96,oli,.05);for(const a of[0,1.571,3.142,4.712])k.box(.006,.012,.06,Math.cos(a)*.05,Math.sin(a)*.05,.93,gm);
 for(let i=0;i<4;i++)k.ring(.072,.006,0,0,.2+i*.2,steel).rotation.y=0;
 k.box(.1,.04,.18,0,.085,.25,dk);k.box(.06,.012,.1,0,.09,.5,gm);
 k.box(.044,.14,.06,0,-.12,.2,dk,.3);k.box(.05,.02,.07,0,-.195,.17,gm,.3);k.box(.006,.03,.1,0,-.085,.27,steel);k.box(.01,.03,.012,0,-.085,.31,steel);
 k.box(.04,.1,.04,0,-.12,.62,dk);k.box(.05,.02,.07,0,-.18,.62,gm);for(let i=0;i<5;i++)k.box(.012,.016,.04,.07,.02,.12+i*.07,dk);
 k.box(.12,.14,.04,0,0,-.12,gm);k.box(.13,.16,.02,0,0,-.16,dk);k.cylY(.016,.03,.07,.05,.4,steel,0,Math.PI/2);k.cylY(.016,.03,-.07,.05,.4,steel,0,Math.PI/2);
 g.userData.a={r:[0,-.12,.2],l:[0,-.11,.62],m:[0,0,-.04]};g.userData.mags=[];mkSights(g,'RL',{yt:.154,yb:.102,yf:.059,zr:.177,zf:.91});return g};
MODELS.LO=function(g,finish){
 const k=gunKit(g,finish),body=finish||k.M(0x53695d),frame=k.M(0x2e3941),
 steel=k.M(0x879398),dark=k.M(0x141a20),orange=k.M(0xd1a359),
 lens=k.E(0x54f4db),glass=k.M(0x143439);
 // A square launch cassette sits above a separate optical receiver.
 k.box(.204,.184,.74,0,.014,.46,body);
 k.box(.225,.207,.077,0,.014,.826,frame);
 k.box(.196,.169,.014,0,.014,.870,steel);
 k.cyl(.071,.028,0,.014,.88,dark);
 k.ring(.071,.008,0,.014,.895,steel);
 k.box(.225,.198,.083,0,.014,.09,frame);
 k.cyl(.067,.032,0,.014,.039,dark);
 for(const side of [-1,1]){
  k.box(.018,.056,.67,side*.103,.068,.47,frame);
  k.box(.020,.047,.54,side*.107,-.034,.48,frame);
  k.box(.012,.041,.106,side*.116,.033,.70,orange);
  k.box(.018,.064,.21,side*.075,-.102,.30,steel);
  for(let j=0;j<6;j++)k.box(.006,.025,.024,side*.114,.025,.24+j*.059,dark);
 }
 k.box(.172,.104,.42,0,-.111,.37,frame);
 k.box(.10,.112,.27,0,.158,.27,frame);
 k.box(.081,.071,.012,0,.162,.126,glass);
 k.box(.050,.036,.014,0,.161,.118,lens);
 k.box(.046,.053,.011,0,.172,.41,glass);
 k.box(.007,.013,.067,-.056,.158,.24,lens);
 k.box(.081,.044,.38,0,-.061,-.084,frame);
 k.box(.106,.128,.052,0,-.046,-.272,dark);
 k.box(.076,.039,.176,0,.018,-.136,body);
 k.box(.044,.128,.071,0,-.171,.224,dark,.28);
 k.box(.047,.092,.10,0,-.164,.564,frame,-.15);
 k.box(.044,.013,.114,0,-.142,.31,steel);
 k.box(.044,.034,.014,0,-.127,.366,steel);
 g.userData.a={r:[0,-.153,.224],l:[0,-.15,.566],m:[0,-.04,.07]};
 g.userData.barrelExit={x:0,y:.014,z:.897};
 g.userData.sight={x:0,y:.169,z:.121,front:{x:0,y:.169,z:.80}};
 g.userData.mags=[];
 return g;
};
/* ---- RayGun: rounded alien pistol, fins, glowing emitter and cell, brass fittings ---- */
/* Keep the original geometry for the VMP and RayGun. */
for(const [key,source,size,receiver,anchor,muzzle] of [
 ['VMP',vmpG,[.08,.1,.42],[0,0,-.25],{r:[0,-.1,-.08],l:[0,-.06,-.38],m:[0,-.2,-.15]},[0,0,-.58]],
 ['RG',rgG,[.06,.06,.22],[0,-.01,-.06],{r:[0,-.095,.08],l:[-.02,-.15,.09],m:[0,-.14,0],pd:[0,.24,0],ho:[0,0,0]},[0,0,-.56]]
]){
 const body=new THREE.MeshLambertMaterial({color:W[key].col});
 const flip=([x,y,z])=>[-x,y,-z],rotate=new THREE.Matrix4().makeRotationY(Math.PI);
 MODELS[key]=(g,finish)=>{
  source.updateMatrix();
  const staticPose=new THREE.Matrix4().multiplyMatrices(rotate,source.matrix),copies=new Map();
  for(const part of source.children){
   const m=part.material,keep=part.userData.sightPart||part.userData.glow;
   const mesh=new THREE.Mesh(part.geometry,keep?m:(finish||(m===rm?body:m)));
   part.updateMatrix();
   new THREE.Matrix4().multiplyMatrices(staticPose,part.matrix).decompose(mesh.position,mesh.quaternion,mesh.scale);
   mesh.userData={...part.userData};g.add(mesh);copies.set(part,mesh);
  }
  const base=new THREE.Mesh(bg,finish||body);
  base.position.set(...flip(receiver));base.scale.set(...size);g.add(base);
  const {xt,yt,zr}=source.userData.sight,[x,y,z]=flip(muzzle);
  g.userData.a=Object.fromEntries(Object.entries(anchor).map(([name,value])=>[name,flip(value)]));
  g.userData.mags=source.userData.mag.map(part=>copies.get(part));
  g.userData.sight={xt:-(xt+source.position.x),yt:yt+source.position.y,zr:-(zr+source.position.z)};
  g.userData.muzzle={x,y,z};g.userData.viewOffset=0;
  return g;
 };
}
var weldMat=new THREE.MeshLambertMaterial({color:0x24272c});
function weldModel(g,boxOf){
 if(!boxOf){
  g.updateWorldMatrix(true,true);const inverse=g.matrixWorld.clone().invert(),transform=new THREE.Matrix4(),bounds=new THREE.Box3();
  boxOf=m=>{if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();bounds.copy(m.geometry.boundingBox).applyMatrix4(transform.multiplyMatrices(inverse,m.matrixWorld));return{min:bounds.min.toArray(),max:bounds.max.toArray()}};
 }
 const skip=new Set([...(g.userData.mags||[]),...(g.userData.pump||[])]),ms=[];g.traverse(m=>{if(m.isMesh&&!m.userData.att&&!m.userData.weld&&!m.userData.nativeScope&&!skip.has(m))ms.push(m)});const n=ms.length;if(n<2||n>160)return;
 const bs=ms.map(boxOf).filter(box=>[...box.min,...box.max].every(Number.isFinite));
 const count=bs.length;if(count<2)return;
 const par=[...Array(count).keys()],f=i=>par[i]==i?i:(par[i]=f(par[i])),eps=.004,gap=(a,b)=>{let d2=0;for(let k=0;k<3;k++){const d=Math.max(0,a.min[k]-b.max[k],b.min[k]-a.max[k]);d2+=d*d}return Math.sqrt(d2)};
 for(let i=0;i<count;i++)for(let j=i+1;j<count;j++)if(gap(bs[i],bs[j])<=eps)par[f(i)]=f(j);
 for(let guard=0;guard<60;guard++){const cnt={};for(let i=0;i<count;i++)cnt[f(i)]=(cnt[f(i)]||0)+1;const roots=Object.keys(cnt);if(roots.length<2)break;const main=+roots.sort((a,b)=>cnt[b]-cnt[a])[0];
  let best=null;for(let i=0;i<count;i++){if(f(i)==main)continue;for(let j=0;j<count;j++){if(f(j)!=main)continue;const d=gap(bs[i],bs[j]);if(!best||d<best.d)best={d,i,j}}}if(!best)break;
  const a=bs[best.i],b=bs[best.j],p=[],q=[];for(let k=0;k<3;k++){const lo=Math.max(a.min[k],b.min[k]),hi=Math.min(a.max[k],b.max[k]);if(lo<=hi){p[k]=q[k]=(lo+hi)/2}else if(a.max[k]<b.min[k]){p[k]=a.max[k];q[k]=b.min[k]}else{p[k]=a.min[k];q[k]=b.max[k]}}
  const th=.018,s=new THREE.Mesh(bg,weldMat);s.userData.weld=1;s.scale.set(Math.abs(p[0]-q[0])+th,Math.abs(p[1]-q[1])+th,Math.abs(p[2]-q[2])+th);s.position.set((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);g.add(s);par[f(best.i)]=f(best.j)}}
;

/* ===================== TUR-9 "Cyclone": full-auto assault rifle (uses the original turbine model) ===================== */
/* The original TRB-3 model, now the Cyclone: angular gunmetal body, long top rail with a flip-up ring sight and a swept fin at the front, vented handguard, a big round turbine housing with a brass core on both sides
   behind the receiver, a slab stock, an angled magazine on struts and a flash hider. Built along +z, muzzle at about z = .95. Fully automatic, fast and light. */
W.TUR={n:'TUR-9 Cyclone',d:22,r:.068,m:36,sp:.011,rc:.8,pel:1,au:1,rl:2.2,len:.75,col:0x6a6d6f};
PRI.splice(3,0,'TUR');WG.TUR=[.95,0x6a6d6f,1,0xffcc70];RLK.TUR='mag';BOTGUNS.push('TUR');
MODELS.TUR=function(g,rm){const k=gunKit(g,rm),M=k.M,body=rm||M(0x6c6f70),dk=M(0x1d1f22),gr=M(0x3a3d41),steel=M(0x9aa0a6),brass=M(0xb08a3a),blk=M(0x111214),bolt=M(0xc9c4b0);
 /* receiver, handguard and top rail */
 k.box(.078,.1,.5,0,0,.1,body);k.box(.088,.082,.34,0,-.004,.52,body);k.box(.06,.02,.7,0,.06,.24,dk);for(let i=0;i<14;i++)k.box(.062,.007,.016,0,.073,-.08+i*.047,blk);
 /* slanted vents on both sides of the handguard */
 for(const sx of[-1,1])for(let i=0;i<3;i++)k.box(.006,.05,.018,sx*.045,.004,.42+i*.07,blk,0,0,.5);
 /* ejection port, charging slot, side plates */
 k.box(.006,.04,.12,.04,.02,.1,blk);k.box(.006,.03,.09,-.04,.02,.12,gr);k.box(.02,.02,.05,.0,.075,.02,gr);
 /* front fin: a swept blade standing on the rail at the muzzle end of the handguard */
 for(const sx of[-1,1])k.box(.008,.045,.15,sx*.05,.02,.6,body,-.35);k.box(.012,.02,.12,0,.065,.58,gr);
 /* barrel, sleeve and flash hider */
 k.cyl(.016,.24,0,.006,.84,steel);k.cyl(.024,.06,0,.006,.73,gr);k.cyl(.022,.075,0,.006,.955,dk);for(let i=0;i<3;i++)k.cyl(.0235,.006,0,.006,.925+i*.02,steel);
 /* flip-up ring sight at the back, post at the front */
 mkSights(g,'TUR',{yt:.112,yb:.074,yf:.061,zr:-.02,zf:.7});
 /* turbine housing: a big disc seen from either side, brass core, bolts */
 k.cylY(.07,.108,0,-.02,-.14,body,0,Math.PI/2);k.cylY(.04,.116,0,-.02,-.14,brass,0,Math.PI/2);
 for(const sx of[-1,1]){k.cylY(.05,.01,sx*.057,-.02,-.14,gr,0,Math.PI/2);k.cylY(.014,.012,sx*.062,-.02,-.14,steel,0,Math.PI/2);for(let i=0;i<6;i++){const a=i*Math.PI/3;k.cylY(.006,.008,sx*.06,-.02+Math.sin(a)*.059,-.14+Math.cos(a)*.059,bolt,0,Math.PI/2)}}
 /* slab stock with pad */
 k.box(.07,.13,.12,0,.0,-.29,dk);k.box(.076,.15,.03,0,-.005,-.365,blk);k.box(.05,.03,.1,0,.075,-.27,gr);
 /* pistol grip, trigger and guard */
 k.box(.046,.15,.062,0,-.13,.04,dk,.35);k.box(.05,.02,.07,0,-.205,.01,gr,.35);k.box(.01,.04,.012,0,-.07,.12,steel,.2);k.box(.012,.012,.1,0,-.095,.16,dk);k.box(.012,.04,.012,0,-.075,.21,dk);
 /* angled magazine on two struts */
 const mg=[k.box(.044,.21,.082,0,-.19,.3,gr,-.22),k.box(.05,.02,.09,0,-.295,.325,blk,-.22)];k.box(.012,.12,.014,.026,-.1,.22,steel,.5);k.box(.012,.12,.014,-.026,-.1,.22,steel,.5);
 g.userData.a={r:[0,-.13,.04],l:[0,-.05,.55],m:[0,-.19,.3]};g.userData.mags=mg;return g};

/* ===================== TRB-3 "Turbine": 3-round burst assault rifle ===================== */
/* Rebuilt from the reference image: a bullpup in brushed steel. Big rounded carry handle loop over the receiver with the aperture sight in its rear posts, a tall front post on the long barrel,
   a vented muzzle brake, a sawtooth-textured handguard panel on both sides, pistol grip with the magazine BEHIND it, and a slab butt pad. Built along +z, muzzle at about z = 1.0. 3 rounds per trigger pull. */
W.TRB={n:'TRB-3 Turbine',d:36,r:.055,m:36,sp:.004,rc:.95,pel:1,au:0,burst:3,bd:.14,rl:2.1,len:.75,col:0x9a9ea3};
PRI.splice(2,0,'TRB');WG.TRB=[1,0x9a9ea3,1,0xffcc70];RLK.TRB='mag';BOTGUNS.push('TRB');
MODELS.TRB=function(g,rm){const k=gunKit(g,rm),M=k.M,body=rm||M(0x959a9f),dk=M(0x2a2c2f),blk=M(0x121315),gr=M(0x55595e),steel=M(0xb4b9be);
 /* main body: long slab, lower rear block, tapered nose */
 k.box(.084,.1,.62,0,-.012,0,body);k.box(.078,.082,.22,0,-.016,.39,body);k.box(.07,.06,.1,0,-.03,.53,body,.1);k.box(.088,.12,.1,0,-.02,-.3,dk);
 /* ejection housing, rear dark block and charging slot */
 k.box(.09,.07,.14,0,-.05,-.22,dk);k.box(.006,.045,.1,.043,.0,-.1,blk);k.box(.006,.03,.08,-.043,.0,-.1,gr);
 /* carry handle: a rounded loop. Top bar, two sloped corners at each end, a rear post pair holding the aperture and a front post */
 k.box(.05,.028,.5,0,.168,.0,body);k.box(.054,.012,.5,0,.186,.0,gr);
 k.box(.05,.03,.07,0,.15,.27,body,.7);k.box(.05,.03,.07,0,.15,-.27,body,-.7);
 for(const sx of[-1,1]){k.box(.01,.14,.04,sx*.036,.1,.33,body);k.box(.01,.1,.045,sx*.036,.11,.3,body)}k.box(.05,.016,.04,0,.172,.33,body);
 for(const sx of[-1,1]){k.box(.01,.13,.05,sx*.036,.1,-.305,body);k.box(.01,.06,.05,sx*.036,.13,-.28,gr)}
 /* aperture rear sight between the rear posts and a tall front post on the barrel */
 mkSights(g,'TRB',{yt:.098,yb:.052,yf:.046,zr:-.29,zf:.9});
 /* the loop's inner rail and a thin top rail strip */
 k.box(.034,.008,.44,0,.148,.0,blk);
 /* sawtooth textured panel on the lower handguard, both sides */
 for(const sx of[-1,1]){k.box(.008,.04,.3,sx*.043,-.035,.36,gr);for(let i=0;i<7;i++)k.box(.01,.034,.022,sx*.046,-.026,.22+i*.04,blk,0,0,sx*.55)}
 /* rails on the handguard sides */
 k.box(.09,.012,.22,0,.036,.4,gr);for(let i=0;i<5;i++)k.box(.092,.006,.014,0,.045,.3+i*.045,blk);
 /* barrel, gas block, sleeve and a vented muzzle brake */
 k.cyl(.014,.45,0,.028,.78,steel);k.box(.03,.03,.05,0,.026,.55,dk);k.cyl(.022,.06,0,.028,.6,dk);
 k.cyl(.02,.1,0,.028,.955,dk);for(let i=0;i<4;i++)k.cyl(.0215,.006,0,.028,.92+i*.022,steel);for(let i=0;i<3;i++)k.box(.044,.006,.016,0,.028,.93+i*.025,blk);
 /* pistol grip with trigger and guard, magazine behind the grip (bullpup) */
 k.box(.048,.15,.064,0,-.135,.12,dk,.3);k.box(.052,.02,.07,0,-.21,.095,gr,.3);k.box(.01,.045,.012,0,-.075,.19,steel,.15);k.box(.012,.012,.1,0,-.1,.235,dk);k.box(.012,.045,.012,0,-.078,.285,dk);
 const mg=[k.box(.046,.2,.082,0,-.18,-.1,gr,.08),k.box(.052,.02,.09,0,-.285,-.108,blk,.08)];k.box(.05,.04,.1,0,-.08,-.1,dk);
 /* butt pad and cheek riser */
 k.box(.078,.14,.03,0,-.016,-.375,blk);k.box(.05,.03,.12,0,.065,-.26,dk);
 g.userData.a={r:[0,-.135,.12],l:[0,-.03,.42],m:[0,-.18,-.1]};g.userData.mags=mg;return g};
var BST={n:0};

/* Custom hard-surface parts. Station profiles follow the weapon's +Z axis. */
function weaponLoft(stations){
 const contours=stations.map(([z,width,bottom,top,cut=.008])=>{
  const x=width*.5,b=Math.min(cut,x*.8,(top-bottom)*.42);
  return [[-x+b,bottom,z],[x-b,bottom,z],[x,bottom+b,z],[x,top-b,z],
   [x-b,top,z],[-x+b,top,z],[-x,top-b,z],[-x,bottom+b,z]];
 });
 const pos=[],uv=[],idx=[];
 function face(points,coords){
  const start=pos.length/3;
  for(const point of points)pos.push(...point);
  for(const coordinate of coords)uv.push(...coordinate);
  for(let i=1;i<points.length-1;i++)idx.push(start,start+i,start+i+1);
 }
 for(let i=0;i<contours.length-1;i++){
  const a=contours[i],b=contours[i+1];
  for(let j=0;j<8;j++){
   const next=(j+1)%8,u=j/8,v=(j+1)/8;
   face([a[j],a[next],b[next],b[j]],[[a[j][2],u],[a[j][2],v],[b[j][2],v],[b[j][2],u]]);
  }
 }
 for(const contour of [contours[0].slice().reverse(),contours.at(-1)])face(contour,contour.map(([x,y])=>[x,y]));
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(idx);geometry.computeVertexNormals();
 return geometry;
}
MODELS.AR=function(g,finish){
 const k=gunKit(g,finish),M=k.M;
 const receiver=finish||M(0x434b50),polymer=M(0x22282b),rubber=M(0x151a1a);
 const steel=M(0x59636a),black=M(0x2d3438),bronze=M(0x73583e),copper=M(0x914f2d);
 const shell=(material,stations,x=0,y=0,z=0)=>{
  const m=new THREE.Mesh(weaponLoft(stations),material);
  m.position.set(x,y,z);g.add(m);return m;
 };
 shell(receiver,[[-.095,.053,-.044,.056,.009],[-.065,.071,-.056,.065,.012],[.162,.073,-.060,.063,.014],[.295,.069,-.069,.058,.010],[.334,.065,-.057,.046,.010]]);
 shell(black,[[-.076,.049,.042,.063,.008],[-.011,.065,.045,.084,.008],[.146,.068,.050,.081,.009],[.246,.060,.049,.077,.007],[.292,.052,.045,.068,.007]]);
 shell(black,[[-.093,.053,-.048,.056,.009],[-.074,.061,-.058,.055,.010],[-.054,.061,-.058,.053,.010]]);
 shell(polymer,[[.228,.065,-.037,.041,.009],[.282,.086,-.048,.052,.015],[.495,.087,-.052,.054,.017],[.661,.076,-.047,.054,.015],[.690,.061,-.039,.036,.009]]);
 shell(receiver,[[.288,.063,-.052,-.014,.008],[.320,.081,-.082,-.028,.013],[.577,.080,-.079,-.025,.014],[.665,.067,-.063,-.021,.010]]);
 shell(black,[[.258,.048,.042,.061,.007],[.292,.051,.049,.069,.008],[.693,.049,.042,.064,.007],[.715,.036,.037,.054,.006]]);
 for(let i=0;i<11;i++)k.box(.048,.007,.016,0,.070,.305+i*.034,i%3===0?steel:black);
 for(const side of [-1,1]){
  for(let i=0;i<7;i++){
   const z=.334+i*.046;
   k.box(.005,.009,.028,side*.043,.024,z,rubber,-.23);
   k.box(.004,.005,.020,side*.042,-.034,z+.014,steel,.18);
  }
  for(const z of [-.043,.081,.244,.284]){
   k.cylY(.0042,.0025,side*.037,-.027,z,z===.081?bronze:steel,0,Math.PI/2);
   k.box(.001,.0011,.006,side*.039,-.027,z,rubber);
  }
  k.box(.005,.009,.085,side*.034,.043,-.008,black);
 }
 shell(rubber,[[.055,.033,.013,.039,.005],[.070,.045,.010,.044,.006],[.199,.045,.010,.044,.006],[.215,.037,.013,.039,.006]],-.017);
 k.box(.007,.022,.123,.034,.028,.128,steel);
 k.box(.024,.012,.060,.043,.041,.146,black);
 k.box(.022,.013,.037,.057,.041,.133,steel);
 for(let i=0;i<4;i++)k.box(.004,.004,.009,.068,.041,.118+i*.009,rubber);
 k.cyl(.012,.27,0,.001,.840,black,.012,20);
 k.cyl(.018,.122,0,.036,.748,black,.014,18);
 k.cyl(.019,.054,0,.001,.743,steel,.018,18);
 shell(black,[[.941,.040,-.021,.021,.006],[.967,.051,-.027,.027,.008],[1.064,.052,-.026,.025,.009],[1.089,.043,-.022,.022,.006]]);
 k.cyl(.016,.013,0,0,1.088,steel,.016,20);
 k.cyl(.011,.002,0,0,1.096,rubber,.011,18);
 for(const side of [-1,1])for(let i=0;i<2;i++)k.box(.003,.009,.023,side*.026,.007,.992+i*.038,rubber);

 shell(polymer,[[-.490,.045,-.089,.022,.007],[-.458,.051,-.090,.029,.010],[-.376,.055,-.060,.040,.011],[-.195,.056,-.029,.046,.010],[-.124,.047,-.036,.043,.008],[-.079,.050,-.044,.049,.008]]);
 shell(rubber,[[-.506,.046,-.088,.017,.009],[-.498,.055,-.095,.026,.010],[-.471,.054,-.092,.028,.010]]);
 for(let i=0;i<8;i++)k.box(.056,.003,.010,0,-.081+i*.013,-.498,black,.10);
 shell(black,[[-.444,.027,-.051,.010,.006],[-.425,.033,-.049,.015,.006],[-.237,.037,-.035,.015,.007]],0,.042);
 shell(polymer,[[-.080,.029,-.135,-.048,.005],[-.041,.039,-.173,-.054,.007],[.030,.044,-.153,-.045,.011],[.055,.039,-.084,-.042,.006]]);
 for(const side of [-1,1])for(let i=0;i<7;i++)k.box(.003,.004,.026,side*.021,-.089-i*.009,.002-i*.006,rubber,0,side*.22,.18);
 k.box(.012,.009,.090,0,-.103,.092,black);
 k.box(.012,.038,.009,0,-.087,.137,black,-.12);
 k.box(.005,.027,.012,0,-.077,.090,steel,-.26);

 const mags=[
  shell(finish||copper,[[.079,.036,-.245,-.208,.006],[.103,.045,-.265,-.151,.008],[.143,.045,-.253,-.056,.008],[.210,.044,-.213,-.046,.008],[.244,.039,-.153,-.048,.006],[.251,.032,-.09,-.052,.005]]),
  shell(black,[[.081,.037,-.249,-.232,.006],[.096,.044,-.268,-.242,.006],[.112,.046,-.267,-.241,.006],[.141,.043,-.252,-.230,.006]])
 ];
 for(const side of [-1,1])for(let i=0;i<3;i++){
  mags.push(k.box(.002,.011,.074,side*.023,-.105-i*.034,.185-i*.019,bronze,-.47));
 }
 const mag=new THREE.Group();
 mag.position.set(0,-.153,.177);
 g.add(mag);g.updateMatrixWorld(true);
 for(const panel of mags)mag.attach(panel);
 mkSights(g,'AR',{yt:.117,yb:.081,yf:.064,zr:.106,zf:.750});
 g.userData.a={r:[0,-.112,.003],l:[0,-.068,.514],m:[0,-.152,.180],pd:[0,-.22,-.055],ho:[0,-.04,-.01]};
 g.userData.mags=[mag];
 g.userData.muzzle={x:0,y:0,z:1.099};
 g.userData.viewOffset=-.032;
 return g;
};

const weaponDecals=new Map();
function weaponDecal(label){
 if(weaponDecals.has(label))return weaponDecals.get(label);
 const canvas=document.createElement('canvas');canvas.width=192;canvas.height=64;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#eee5d8';ctx.font='bold 29px monospace';ctx.fillText(label,4,31);
 ctx.fillStyle='#dbab72';
 ctx.fillRect(5,42,25,5);ctx.fillRect(33,42,6,5);
 ctx.fillStyle='#d5d2c7';ctx.font='13px monospace';ctx.fillText('SPARTAN  /  ARMORY',45,49);
 const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;map.anisotropy=2;
 const mat=new THREE.MeshBasicMaterial({map,alphaTest:.4,toneMapped:false});
 weaponDecals.set(label,mat);return mat;
}
const armorTextures=new Map();
function armoryTexture(surface){
 if(armorTextures.has(surface))return armorTextures.get(surface);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(128,128);
 let seed=3128;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 for(let y=0;y<128;y++){
  const grain=random(),ridge=Math.sin(y*.61+Math.sin(y*.14)*2);
  for(let x=0;x<128;x++){
   const noise=random();
   const shade=surface==='wood'?176+28*ridge+22*grain+noise*23:
    surface==='steel'?185+31*grain+noise*32:203+noise*36+((x+y)%3?0:-13);
   image.data.set([shade,shade,shade,255],(y*128+x)*4);
  }
 }
 ctx.putImageData(image,0,0);
 if(surface==='steel')for(let i=0;i<26;i++){
  ctx.fillStyle=i%2?'#fff4':'#1112';ctx.fillRect(random()*128,random()*128,5+random()*32,1);
 }
 const tex=new THREE.CanvasTexture(canvas);
 tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(surface==='wood'?3:5,1);
 tex.anisotropy=2;
 armorTextures.set(surface,tex);return tex;
}
function weaponKit(g,finish,paint,alloy=0x69737a){
 const k=gunKit(g),M=(color,roughness,metalness,surface)=>{
  const mat=new THREE.MeshLambertMaterial({color,map:surface?armoryTexture(surface):null});
  if(mat.isMeshStandardMaterial){mat.roughness=roughness;mat.metalness=metalness;mat.envMapIntensity=.52}
  return mat;
 };
 const body=finish||M(paint,.55,.23,'coating'),frame=M(0x343a40,.5,.51,'steel'),steel=M(alloy,.39,.56,'steel');
 const rubber=M(0x202226,.88,.02,'coating'),recess=M(0x11161d,.86,.19),trim=M(0xb99864,.46,.55,'steel');
 const mount=(geometry,material,x=0,y=0,z=0)=>{
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);g.add(mesh);return mesh;
 };
 const solid=(material,...stations)=>mount(weaponLoft(stations),material);
 const tube=(material,x,y,sections,sides=16)=>{
  const geometry=new THREE.LatheGeometry(sections.map(([z,r])=>new THREE.Vector2(r,z)),sides);
  geometry.rotateX(Math.PI/2);
  return mount(geometry,material,x,y);
 };
 const bore=(y,tip,outer,inner,material=frame,length=.065,sides=16)=>{
  const rear=tip-length;
  const shell=tube(material,0,y,[[rear,outer*.79],[rear+.012,outer],[tip-.006,outer],[tip,outer*.85],[tip,inner],
   [tip-.008,inner*.9],[rear,inner*.87]],sides);
  tube(recess,0,y,[[rear+.001,inner*.94],[rear+.001,0]],sides);
  return shell;
 };
 const web=(material,x,width,outline,cutouts=[],bevel=.003)=>{
  const trace=(path,points)=>{
   path.moveTo(...points[0]);
   for(const point of points.slice(1))path.lineTo(...point);
   path.closePath();return path;
  };
  const shape=trace(new THREE.Shape(),outline);
  shape.holes=cutouts.map(points=>trace(new THREE.Path(),points));
  const geo=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:3});
  geo.translate(0,0,-width/2);geo.rotateY(-Math.PI/2);
  return mount(geo,material,x);
 };
 const pin=(x,y,z,r=.005,material=steel)=>k.cylY(r,.004,x,y,z,material,0,Math.PI*.5,r*.89);
 const rod=(material,r,a,b)=>{
  const start=V(...a),end=V(...b),vector=end.clone().sub(start),mesh=mount(new THREE.CylinderGeometry(r,r,vector.length(),10),material);
  mesh.position.copy(start).lerp(end,.5);
  mesh.quaternion.setFromUnitVectors(V(0,1,0),vector.normalize());return mesh;
 };
 const rail=(z0,z1,y,width=.039)=>{
  solid(frame,[z0,width,y-.006,y+.008],[z0+.012,width,y-.009,y+.01],[z1-.012,width,y-.009,y+.01],[z1,width*.8,y-.006,y+.004]);
  for(let z=z0+.022;z<z1-.012;z+=.026)solid(steel,[z-.007,width*.96,y+.006,y+.011,.003],[z+.007,width*.96,y+.006,y+.011,.003]);
 };
 const grip=(z,material=rubber)=>{
  // Cross-sections through the grip, swept back at the heel.
  const geo=weaponLoft([[.033,.041,-.033,.029,.012],[.016,.039,-.033,.028,.012],[-.027,.038,-.026,.036,.012],[-.102,.038,-.011,.051,.013],[-.122,.039,-.006,.06,.013]].reverse());
  geo.rotateX(-Math.PI/2);geo.translate(0,-.058,z);
  const handle=mount(geo,material);
  for(let i=0;i<5;i++){
   const y=-.087-i*.015;
   k.box(.028,.003,.008,0,y,z+.041-i*.002,frame,-.22);
  }
  return handle;
 };
 const guard=(z,y=-.053,length=.124)=>{
  web(frame,0,.016,[[z-.021,y],[z+length,y],[z+length-.005,y-.06],[z+length-.025,y-.079],[z+.005,y-.079],[z-.021,y-.051]],
   [[[z+.006,y-.014],[z+length-.019,y-.014],[z+length-.023,y-.053],[z+length-.036,y-.064],[z+.016,y-.064],[z+.005,y-.045]]],.0025);
  web(steel,0,.009,[[z+.037,y+.003],[z+.052,y+.002],[z+.067,y-.03],[z+.059,y-.043],[z+.05,y-.037],[z+.053,y-.029]],[],.0015);
 };
 const mark=(label,side,y,z,width=.083,height=.026)=>{
  const mesh=mount(new THREE.PlaneGeometry(width,height),weaponDecal(label),side,y,z);
  mesh.rotation.y=Math.sign(side)*Math.PI*.5;
 };
 const moving=(parts,center,name)=>{
  const part=new THREE.Group();part.name=name;part.position.set(...center);g.add(part);
  for(const mesh of parts){mesh.position.sub(part.position);part.add(mesh)}
  return [part];
 };
 g.userData.authored=true;
 return {...k,body,frame,steel,rubber,recess,trim,M,solid,tube,bore,web,pin,rod,rail,grip,guard,mark,moving};
}

MODELS.VA=function(g,finish){
 const k=weaponKit(g,finish,0xa18d6d),{body,frame,steel,rubber,trim,solid,tube,web,pin,rod,rail,grip,guard,mark,moving}=k;
 // A slim action and a separate floating fore-end leave the fluted barrel visible.
 solid(frame,[-.152,.066,-.055,.048],[-.096,.077,-.067,.063],[.11,.083,-.055,.065],[.33,.079,-.073,.061],[.395,.065,-.066,.036]);
 solid(body,[-.129,.074,.012,.051],[-.077,.089,-.013,.071],[.067,.09,-.02,.071],[.101,.091,-.015,.067],[.102,.062,.018,.064],
  [.245,.062,.019,.065],[.246,.087,-.025,.071],[.347,.082,-.023,.063],[.393,.066,-.018,.034]);
 solid(steel,[.102,.079,.006,.039],[.122,.082,-.009,.046],[.218,.082,-.009,.046],[.238,.07,.006,.039]);
 solid(frame,[.316,.057,-.061,-.028],[.41,.067,-.065,-.031],[.65,.055,-.049,-.022],[.727,.044,-.034,-.01]);
 const slots=Array.from({length:4},(_,i)=>{
  const z=.417+i*.065;return [[z,-.024],[z+.043,-.013],[z+.047,.01],[z+.01,.002]];
 });
 for(const side of [-1,1]){
  const x=side*.035;
  web(body,x,.012,[[.324,.049],[.642,.049],[.735,.006],[.687,-.048],[.343,-.053]],slots);
  pin(side*.046,-.034,.376);pin(side*.045,-.031,.668);
 }
 rail(-.1,.644,.072);
 tube(steel,0,.026,[[.236,.025],[.383,.022],[.714,.014],[.887,.014]],18);
 k.bore(.026,.94,.024,.011,frame,.08,12);
 // Adjustable stock with a diagonal brace and a textured shoulder pad.
 solid(frame,[-.43,.055,-.031,.056],[-.4,.064,-.026,.068],[-.28,.061,.008,.074],[-.137,.058,-.018,.051]);
 web(body,0,.044,[[-.438,-.094],[-.428,.02],[-.174,.045],[-.126,-.006],[-.294,-.033],[-.393,-.101]],
  [[[-.398,-.066],[-.386,-.015],[-.222,.024],[-.211,.003],[-.335,-.026]]],.005);
 solid(rubber,[-.477,.053,-.097,.038],[-.467,.071,-.109,.053],[-.429,.068,-.098,.051],[-.416,.059,-.085,.039]);
 rod(trim,.008,[-.026,-.02,-.344],[-.026,.035,-.205]);
 grip(.007);guard(.007);
 const mag=solid(frame,[.145,.053,-.273,-.215],[.176,.056,-.284,-.133],[.217,.06,-.271,-.071],[.269,.058,-.189,-.043],[.296,.048,-.092,-.048]);
 const cap=solid(rubber,[.148,.057,-.28,-.257],[.175,.061,-.291,-.269],[.228,.061,-.282,-.259],[.233,.046,-.276,-.264]);
 const ribs=[];
 for(const side of [-1,1])for(const z of [.181,.203,.23,.25])ribs.push(web(steel,side*.029,.003,[[z,-.25],[z+.007,-.242],[z+.045,-.097],[z+.036,-.098]],[],.001));
 g.userData.mags=moving([mag,cap,...ribs],[0,-.173,.222],'Curved magazine');
 mark('VANGUARD',-.046,.028,-.008,.13,.031);
 mkSights(g,'VA',{yt:.137,yb:.082,yf:.081,zr:-.052,zf:.635});
 g.userData.a={r:[0,-.113,.001],l:[0,-.058,.539],m:[0,-.173,.222]};
 g.userData.muzzle={y:.026,z:.94};return g;
};

MODELS.BP=function(g,finish){
 const k=weaponKit(g,finish,0x516c7b,0x828884),{body,frame,steel,rubber,solid,tube,web,pin,rod,grip,guard,mark,moving}=k;
 const wood=k.M(0x986951,.66,.04,'wood'),edge=k.M(0x4e352e,.73,.07);
 solid(frame,[-.145,.05,-.046,.038],[-.107,.075,-.067,.055],[.042,.08,-.069,.071],[.23,.075,-.051,.063],[.262,.06,-.045,.039]);
 solid(body,[-.132,.074,-.034,.035],[-.085,.09,-.06,.066],[.007,.094,-.06,.076],[.008,.069,-.031,.071],
  [.148,.069,-.026,.068],[.15,.088,-.053,.064],[.22,.075,-.047,.055],[.247,.064,-.033,.034]);
 solid(steel,[.016,.069,.012,.041],[.026,.077,.005,.05],[.154,.078,.005,.05],[.189,.067,.014,.043]);
 web(frame,0,.06,[[-.455,-.129],[-.438,-.025],[-.161,.03],[-.11,.002],[-.134,-.049],[-.332,-.104]],
  [[[-.4,-.092],[-.385,-.052],[-.184,-.004],[-.167,-.017],[-.334,-.073]]]);
 solid(body,[-.419,.051,-.047,.004],[-.39,.059,-.049,.018],[-.272,.053,-.02,.038],[-.234,.038,-.021,.029]);
 solid(rubber,[-.477,.055,-.125,-.026],[-.465,.071,-.138,-.018],[-.44,.07,-.127,-.018],[-.427,.059,-.112,-.031]);
 grip(-.067);guard(-.067,-.056,.125);
 tube(frame,0,.038,[[.133,.026],[.258,.025],[.302,.023],[.746,.02],[.808,.022]],20);
 tube(steel,0,-.023,[[.16,.019],[.691,.018],[.707,.024],[.738,.024],[.748,.02],[.75,0]],16);
 web(frame,0,.017,[[.224,.053],[.77,.049],[.802,.058],[.799,.07],[.235,.076]],
  Array.from({length:7},(_,i)=>{
   const z=.264+i*.075;return [[z,.055],[z+.048,.053],[z+.052,.065],[z+.006,.067]];
  }),.0017);
 k.bore(.038,.824,.025,.016,frame,.075,18);
 const slide=solid(wood,[.258,.062,-.056,-.004,.014],[.285,.084,-.074,.006,.018],[.48,.086,-.074,.006,.02],[.537,.078,-.064,.001,.016],[.56,.062,-.053,-.009,.013]);
 const strips=[];
 for(let i=0;i<7;i++){
  const z=.297+i*.032;
  strips.push(solid(edge,[z,.085,-.075,-.037,.015],[z+.006,.085,-.075,-.038,.015]));
 }
 for(const side of [-1,1])strips.push(rod(frame,.0045,[side*.031,-.018,.178],[side*.034,-.019,.462]));
 g.userData.pump=moving([slide,...strips],[0,-.034,.415],'Pump and action bars');
 for(const side of [-1,1])for(const z of [-.089,.202])pin(side*.045,-.025,z);
 mark('BREAKWATER',-.046,-.008,.046,.104,.027);
 mkSights(g,'BP',{yt:.101,yb:.074,yf:.07,zr:.082,zf:.775});
 g.userData.a={r:[0,-.112,-.067],l:[0,-.074,.407],m:[0,-.051,.151]};
 g.userData.muzzle={y:.038,z:.824};return g;
};

MODELS.KTS=function(g,finish){
 const k=weaponKit(g,finish,0x69715e,0x858a77),{body,frame,steel,rubber,trim,solid,tube,web,pin,rail,grip,guard,mark}=k;
 solid(frame,[-.155,.047,-.058,.034],[-.106,.071,-.075,.062],[.1,.074,-.072,.072],[.258,.067,-.055,.063],[.318,.064,-.038,.041]);
 const port=[[[.042,.003],[.153,.004],[.194,.021],[.169,.042],[.067,.044]]];
 web(body,.036,.013,[[-.134,.029],[-.067,.067],[.19,.073],[.284,.034],[.261,-.064],[-.083,-.069]],port);
 web(body,-.036,.011,[[-.134,.035],[-.095,.041],[.182,.059],[.285,.032],[.261,-.054],[-.082,-.066]]);
 tube(steel,0,.033,[[.015,.023],[.285,.022],[.332,.021],[.706,.021],[.746,.024]],16);
 k.bore(.038,.766,.031,.018,frame,.07,10);
 tube(frame,0,-.033,[[.203,.019],[.596,.019],[.627,.022],[.69,.025],[.707,.022],[.708,0]],14);
 const drilling=Array.from({length:5},(_,i)=>{
  const z=.324+i*.053;return [[z,-.037],[z+.036,-.034],[z+.047,-.016],[z+.01,-.018]];
 });
 for(const side of [-1,1]){
  web(body,side*.032,.013,[[.231,-.012],[.527,.008],[.657,-.02],[.597,-.071],[.265,-.085]],drilling);
  pin(side*.045,-.053,.278);pin(side*.045,-.041,.567);
 }
 solid(rubber,[.26,.059,-.082,-.053],[.334,.074,-.09,-.054],[.547,.062,-.078,-.042],[.61,.042,-.064,-.04]);
 rail(-.085,.286,.071);
 web(frame,0,.041,[[-.435,-.116],[-.405,.017],[-.127,.041],[-.09,.006],[-.165,-.025],[-.369,-.117]],
  [[[-.39,-.08],[-.373,-.021],[-.162,.018],[-.193,-.004]]]);
 solid(body,[-.395,.056,-.021,.037],[-.374,.062,-.02,.046],[-.241,.058,-.012,.053],[-.216,.047,-.01,.047]);
 solid(rubber,[-.454,.047,-.111,.012],[-.447,.068,-.124,.027],[-.421,.071,-.122,.022],[-.408,.053,-.108,.006]);
 grip(-.047);guard(-.047,-.055,.132);pin(.045,-.029,-.085,.009,trim);
 mark('KESTREL',-.044,-.006,.115,.125,.031);
 mkSights(g,'KTS',{yt:.114,yb:.082,yf:.055,zr:-.054,zf:.699});
 g.userData.a={r:[0,-.113,-.047],l:[0,-.087,.43],m:[0,-.066,.131]};
 g.userData.muzzle={y:.038,z:.766};return g;
};

MODELS.RD=function(g,finish){
 const k=weaponKit(g,finish,0x76524a,0x7b7870),{body,frame,steel,recess,trim,solid,tube,web,pin,rail,grip,guard,mark,moving}=k;
 solid(frame,[-.168,.05,-.055,.038],[-.12,.072,-.066,.064],[.02,.082,-.07,.064],[.214,.077,-.066,.058],[.314,.062,-.035,.047],[.36,.053,-.029,.021]);
 solid(body,[-.167,.062,-.044,.036],[-.132,.08,-.051,.066],[.042,.085,-.054,.072],[.043,.061,-.022,.065],
  [.181,.061,-.019,.062],[.183,.08,-.05,.063],[.291,.075,-.034,.061],[.341,.063,-.029,.036]);
 solid(steel,[.048,.077,-.003,.037],[.073,.082,-.012,.046],[.175,.081,-.011,.045],[.195,.067,.007,.034]);
 web(frame,0,.051,[[-.389,-.107],[-.368,.013],[-.158,.034],[-.125,-.01],[-.218,-.039],[-.334,-.106]],
  [[[-.344,-.072],[-.33,-.027],[-.19,.009],[-.181,-.005],[-.269,-.032]]]);
 solid(body,[-.396,.064,-.109,-.012],[-.383,.073,-.117,.016],[-.36,.071,-.113,.022],[-.346,.061,-.098,.007]);
 grip(-.055,body);guard(-.055,-.053,.127);rail(-.112,.31,.072,.033);
 tube(steel,0,.027,[[.233,.026],[.341,.025],[.372,.018],[.51,.015],[.566,.018]],18);
 k.bore(.027,.628,.027,.014,frame,.095,12);
 solid(body,[.272,.052,-.09,-.034],[.32,.068,-.113,-.043],[.37,.074,-.118,-.045],[.478,.063,-.087,-.025],[.508,.048,-.067,-.016]);
 for(const side of [-1,1])for(const z of [.337,.395,.452])pin(side*.035,-.065,z,.005,trim);
 const drum=tube(frame,0,-.156,[[.16,0],[.16,.074],[.17,.091],[.192,.1],[.252,.1],[.267,.091],[.272,.076],[.272,0]],24);
 const cap=tube(trim,0,-.156,[[.25,.095],[.261,.097],[.27,.085],[.276,.081],[.276,.067],[.272,.066]],24);
 const inner=tube(steel,0,-.156,[[.271,0],[.271,.062],[.279,.055],[.282,.027],[.29,.022],[.29,0]],16);
 const collar=solid(recess,[.156,.056,-.106,-.083],[.166,.069,-.105,-.044],[.26,.07,-.107,-.044],[.283,.059,-.095,-.046]);
 const fasteners=[];
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,x=Math.sin(a)*.071,y=-.156+Math.cos(a)*.071;
  fasteners.push(k.box(.006,.019,.006,x,y,.277,frame,0,0,-a));
 }
 g.userData.mags=moving([drum,cap,inner,collar,...fasteners],[0,-.156,.219],'Ringed drum');
 mark('RIPTIDE',-.043,.016,-.027,.10,.027);pin(.046,-.027,.009,.007,trim);
 mkSights(g,'RD',{yt:.112,yb:.082,yf:.052,zr:-.07,zf:.442});
 g.userData.a={r:[0,-.11,-.055],l:[0,-.101,.429],m:[0,-.156,.219]};
 g.userData.muzzle={y:.027,z:.628};return g;
};

WG.AN=[.42,0x3f4a54,0,0x20262c];
GS.AN={n:[[.19,'lowpass',690,.54],[.14,'bandpass',2070,.48,0,.66,1.2],[.065,'highpass',4700,.18,.018]]};
RLK.AN='break';
WG.ULT=[1.05,0x47505d,1,0xffad56];
GS.ULT={n:[[.11,'lowpass',620,.31,0,1.3],[.075,'bandpass',2620,.25,0,.86,1.2],[.045,'highpass',4700,.18,.016]]};
MODELS.ULT=function(g,finish){
 const k=gunKit(g,finish),body=finish||k.M(0x343d49),black=k.M(0x161921),steel=k.M(0x78828d);
 const brass=k.M(0xd98e36),light=k.E(0xffa13e),cold=k.E(0x84def4);
 const box=(parent,material,w,h,d,x,y,z)=>{
  const part=new THREE.Mesh(bg,material);part.scale.set(w,h,d);part.position.set(x,y,z);parent.add(part);return part;
 };
 const cylinder=(parent,r,d,x,y,z,material)=>{
  const part=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d,18),material);
  part.rotation.x=Math.PI/2;part.position.set(x,y,z);parent.add(part);return part;
 };
 box(g,black,.202,.195,.45,0,.023,.032);
 box(g,body,.235,.136,.24,0,.048,.071);
 box(g,brass,.217,.036,.21,0,.106,.057);
 box(g,steel,.142,.044,.24,0,.092,-.115);
 box(g,black,.05,.125,.066,0,-.075,-.12).rotation.x=-.20;
 box(g,black,.139,.032,.105,-.012,-.086,.367);
 box(g,steel,.06,.046,.086,0,-.089,.32);
 const drum=box(g,body,.242,.135,.253,0,-.124,-.015);
 const feed=box(g,black,.234,.028,.237,0,-.061,.001);
 for(let i=0;i<5;i++)box(g,brass,.022,.022,.037,.121,-.044,-.088+i*.04);
 for(const side of [-1,1]){
  box(g,body,.047,.101,.28,side*.109,.022,.179);
  box(g,light,.012,.019,.153,side*.135,.052,.171);
  box(g,steel,.032,.031,.167,side*.108,.089,.285);
 }
 const rotor=new THREE.Group();rotor.position.y=.036;g.add(rotor);
 cylinder(rotor,.097,.145,0,0,.232,black);
 cylinder(rotor,.094,.059,0,0,.615,steel);
 cylinder(rotor,.099,.025,0,0,.689,black);
 cylinder(rotor,.026,.55,0,0,.511,brass);
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,x=.064*Math.cos(a),y=.064*Math.sin(a);
  cylinder(rotor,.022,.52,x,y,.509,steel);
  cylinder(rotor,.026,.087,x,y,.736,black);
  cylinder(rotor,.011,.003,x,y,.781,cold);
 }
 mkSights(g,'ULT',{yt:.133,yb:.108,yf:.113,zr:-.1,zf:.211});
 g.userData.a={r:[0,-.067,-.12],l:[0,-.086,.36],m:[0,-.124,-.015]};
 g.userData.mags=[drum,feed];g.userData.rotors=[rotor];g.userData.muzzle={x:0,y:.037,z:.79};
 return g;
};

MODELS.AN=function(g,finish){
 buildAnnihilatorModel(THREE,g,finish);
 return g;
};

MODELS.HC=function(g,finish){
 const k=weaponKit(g,finish,0x89949c,0x9ba3a5),{body,frame,steel,rubber,recess,trim,solid,tube,web,pin,guard,mark,moving}=k;
 // The scalloped slide surrounds a real shoulder at the front of the barrel.
 solid(steel,[-.091,.044,.004,.064],[-.071,.054,.001,.079],[.203,.053,.008,.077],[.335,.047,.006,.066],[.396,.039,.016,.055]);
 solid(body,[-.082,.044,.026,.067],[-.06,.063,.015,.084],[.043,.068,.012,.086],[.05,.058,.018,.081],[.169,.058,.018,.081],
  [.173,.064,.013,.086],[.275,.063,.017,.082],[.34,.06,.023,.072],[.395,.046,.024,.059],[.406,.037,.029,.052]);
 solid(frame,[-.127,.026,-.019,.015,.008],[-.099,.043,-.038,.019],[-.035,.056,-.068,.02],
  [.105,.053,-.051,.013],[.293,.051,-.032,.015],[.355,.038,-.021,.01],[.368,.033,-.01,.01]);
 tube(steel,0,.044,[[.06,.018],[.376,.018],[.4,.023],[.414,.021]],16);
 k.bore(.044,.421,.026,.014,steel,.042,14);
 for(const side of [-1,1]){
  const x=side*.033;
  for(let i=0;i<6;i++){
   const z=-.056+i*.016;
   web(recess,x,.0015,[[z,.03],[z+.006,.03],[z+.017,.073],[z+.011,.075]],[],.0008);
  }
  web(frame,side*.028,.003,[[.235,.037],[.342,.036],[.374,.055],[.259,.06]],
   [[[.255,.04],[.276,.04],[.292,.052],[.27,.053]],[[.299,.04],[.322,.04],[.339,.051],[.315,.053]]],.001);
  web(rubber,side*.024,.007,[[-.112,-.041],[-.029,-.046],[.003,-.072],[-.032,-.161],[-.108,-.183],[-.135,-.152]],[],.004);
  pin(side*.034,-.072,-.067,.007,trim);pin(side*.034,-.143,-.095,.006,trim);
  for(let i=0;i<4;i++)web(steel,side*.032,.001,[[-.113,-.123+i*.016],[-.053,-.113+i*.016],[-.056,-.116+i*.016],[-.113,-.127+i*.016]],[],.001);
 }
 web(frame,0,.017,[[-.142,-.146],[-.113,-.038],[-.02,-.042],[.014,-.064],[-.031,-.167],[-.115,-.184]],[],.007);
 guard(-.023,-.038,.132);
 const mag=solid(steel,[-.128,.033,-.179,-.147],[-.11,.043,-.184,-.092],[-.052,.043,-.175,-.057],[-.027,.04,-.106,-.044]);
 const foot=solid(rubber,[-.133,.04,-.186,-.169],[-.123,.052,-.193,-.17],[-.039,.049,-.176,-.161],[-.027,.033,-.167,-.153]);
 g.userData.mags=moving([mag,foot],[0,-.144,-.065],'Heel release magazine');
 mark('MONARCH',-.034,.049,.226,.102,.026);
 mkSights(g,'HC',{yt:.107,yb:.086,yf:.079,zr:-.034,zf:.278});
 g.userData.a={r:[0,-.096,-.067],l:[0,-.138,-.028],m:[0,-.144,-.065]};
 g.userData.muzzle={y:.044,z:.421};return g;
};

MODELS.HCA=function(g,finish){
 const k=weaponKit(g,finish,0xb8c6d3);
 const {recess,solid,web,pin,moving}=k;
 const silver=finish||k.M(0xa9bac9,.32,.64);
 const bright=k.M(0xdce8f4,.26,.64),shade=k.M(0x718294,.42,.55);
 const dark=k.M(0x26303c,.76,.12),gripEdge=k.M(0x3d4b5b,.57,.23);
 // A continuous upper catches the light along its shoulders. Keep the lower frame slim.
 solid(silver,[-.114,.052,.031,.105,.011],[-.088,.072,.023,.118,.011],
  [.169,.068,.026,.117,.011],[.23,.064,.035,.109,.009],[.446,.062,.034,.108,.009],
  [.464,.07,.026,.112,.01],[.486,.077,.022,.117,.011]);
 solid(shade,[-.12,.035,-.017,.036],[-.09,.057,-.036,.039],[-.013,.062,-.048,.036],
  [.147,.055,-.035,.034],[.305,.046,-.018,.033],[.399,.03,.001,.027]);
 solid(bright,[-.097,.052,.065,.102,.009],[-.073,.062,.072,.114,.008],
  [.156,.058,.087,.115,.007],[.241,.055,.088,.111,.007],[.461,.061,.082,.115,.009]);

 const cap=new THREE.Shape();
 cap.moveTo(-.035,.036);cap.lineTo(-.039,.078);
 cap.quadraticCurveTo(-.036,.110,-.016,.116);
 cap.quadraticCurveTo(.007,.122,.025,.111);
 cap.quadraticCurveTo(.039,.100,.04,.078);
 cap.lineTo(.037,.043);cap.quadraticCurveTo(.031,.023,.014,.019);
 cap.lineTo(-.016,.019);cap.quadraticCurveTo(-.03,.022,-.035,.036);
 const opening=new THREE.Path();
 opening.absarc(0,.083,.016,0,2*Math.PI,true);cap.holes.push(opening);
 const nose=new THREE.Mesh(new THREE.ExtrudeGeometry(cap,{depth:.027,steps:1,curveSegments:8,
  bevelEnabled:true,bevelSegments:2,bevelThickness:.006,bevelSize:.005}),bright);
 nose.position.z=.49;nose.scale.x=.95;g.add(nose);
 k.tube(recess,0,.083,[[.5,0],[.5,.015],[.515,.013]],18);

 for(const side of [-1,1]){
  // Thin polished bevel along the flank above a recessed blue-grey channel.
  web(shade,side*.034,.003,[[.019,.044],[.333,.043],[.37,.06],[.049,.063]],[],.0015);
  web(bright,side*.035,.002,[[.022,.058],[.341,.055],[.359,.064],[.042,.069]],[],.0015);
  for(let i=0;i<2;i++){
   const z=.371+i*.041;
   web(recess,side*.033,.002,[[z-.009,.072],[z+.004,.072],[z+.019,.102],[z+.008,.107]],[],.0016);
  }
  for(let i=0;i<6;i++){
   const z=-.092+i*.018;
   web(shade,side*.037,.002,[[z,.033],[z+.006,.034],[z+.033,.098],[z+.025,.103]],[],.0012);
  }
  web(bright,side*.028,.004,[[-.096,-.024],[.079,-.017],[.116,.012],[-.084,.012]],[],.002);
  web(gripEdge,side*.021,.007,[[-.099,-.036],[-.032,-.053],[-.014,-.092],
   [-.065,-.224],[-.122,-.239],[-.142,-.209]],[],.005);
  web(dark,side*.027,.003,[[-.096,-.059],[-.04,-.077],[-.043,-.115],
   [-.078,-.214],[-.121,-.223],[-.131,-.207]],[],.004);
  pin(side*.03,-.090,-.089,.0045,shade);pin(side*.03,-.193,-.11,.0045,shade);
 }
 web(shade,0,.018,[[-.14,-.208],[-.104,-.024],[-.033,-.037],[-.013,-.077],
  [-.065,-.215],[-.117,-.239]],[],.007);
 web(silver,0,.016,[[-.025,-.028],[.144,-.026],[.128,-.083],[.094,-.106],
  [.009,-.109],[-.023,-.083]],
  [[[.002,-.045],[.119,-.044],[.106,-.077],[.077,-.092],[.02,-.091],[.001,-.07]]],.003);
 web(shade,0,.008,[[.023,-.039],[.039,-.041],[.048,-.068],[.069,-.081],
  [.063,-.088],[.041,-.078],[.024,-.061]],[],.0015);

 const mag=solid(shade,[-.137,.032,-.231,-.195],[-.11,.041,-.238,-.131],
  [-.076,.04,-.231,-.092],[-.056,.032,-.162,-.085]);
 const foot=solid(bright,[-.147,.034,-.239,-.224],[-.133,.048,-.247,-.225],
  [-.073,.043,-.236,-.219],[-.061,.033,-.224,-.214]);
 g.userData.mags=moving([mag,foot],[0,-.201,-.099],'Hand Cannon magazine');
 mkSights(g,'HCA',{yt:.13,yb:.116,yf:.117,zr:-.069,zf:.457});
 g.userData.a={r:[0,-.105,-.076],l:[0,-.159,-.064],m:[0,-.201,-.099]};
 g.userData.muzzle={y:.083,z:.524};
 return g;
};

MODELS.OH=function(g,finish){
 const k=weaponKit(g,finish,0x94674b,0x81908d),{frame,steel,rubber,trim,solid,tube,web,pin,rod,mark,moving}=k;
 const body=finish||k.M(0x986949,.68,.05,'wood');
 // Raised cheek comb and sculpted wrist form one continuous stock.
 solid(body,[-.48,.055,-.129,.004,.013],[-.43,.067,-.132,.016,.017],[-.326,.066,-.103,.037,.017],[-.278,.068,-.082,.041,.021],
  [-.181,.061,-.062,.032,.018],[-.086,.045,-.086,.022,.017],[-.024,.049,-.102,.016,.018],
  [.08,.061,-.084,.014,.022],[.168,.068,-.063,.011,.024],[.385,.063,-.068,.012,.022],[.533,.057,-.06,.015,.02],
  [.62,.044,-.048,.008,.016],[.657,.033,-.035,.002,.013]);
 solid(rubber,[-.488,.059,-.129,.004],[-.479,.068,-.137,.009],[-.451,.063,-.127,.011]);
 solid(frame,[-.35,.065,.015,.037,.011],[-.318,.071,.003,.052,.014],[-.225,.069,-.001,.055,.013],[-.189,.046,.008,.039,.012]);
 tube(steel,0,.035,[[-.078,.023],[.036,.033],[.243,.034],[.325,.027],[.43,.019],[.65,.016],[1.031,.013]],18);
 solid(frame,[.043,.06,-.013,.054],[.095,.063,-.017,.064],[.26,.063,-.017,.063],[.303,.052,-.001,.047]);
 web(body,.027,.003,[[-.127,-.008],[-.029,-.022],[.006,-.061],[-.039,-.081],[-.109,-.046]],[],.002);
 k.bore(.035,1.072,.019,.009,frame,.074,14);
 for(const side of [-1,1]){
  web(frame,side*.029,.004,[[.259,.004],[.51,.006],[.575,-.011],[.54,-.041],[.288,-.048]],
   [[ [.328,-.019],[.495,-.012],[.507,-.022],[.346,-.035] ]],.002);
  for(const z of [.277,.538])pin(side*.035,-.025,z,.005,trim);
 }
 k.guard(-.023,-.045,.129);
 // The bolt handle and polished carrier travel together on each reload.
 const cylinder=tube(steel,0,.038,[[.052,.017],[.052,.025],[.091,.025],[.103,.03],[.157,.03],[.163,.022],[.235,.021],[.237,0]],16);
 const handle=rod(steel,.007,[.018,.036,.109],[.056,.015,.106]);
 const stem=rod(steel,.007,[.056,.015,.106],[.076,-.014,.09]);
 const knob=k.sph(.014,.076,-.014,.09,frame,.97,1,1.15);
 g.userData.pump=moving([cylinder,handle,stem,knob],[0,.038,.14],'Bolt carrier and handle');
 mark('OUTRIDER',-.035,-.012,.199,.119,.027);
 mkSights(g,'OH',{yt:.103,yb:.064,yf:.051,zr:.295,zf:.976});
 g.userData.a={r:[0,-.076,-.032],l:[0,-.066,.486],m:[.023,.066,.181]};
 g.userData.muzzle={y:.035,z:1.072};return g;
};

/* Distinct operator meshes share the animation rig, hitboxes and materials within each kit. */
const OPERATORS={
 recruit:{name:'Field Scout',tone:0x424a40,plate:0x686d58,trim:0xbc9e71,optic:0x526a63},
 snowpatrol:{name:'Snow Patrol',tone:0xb7cbd7,plate:0x566f81,trim:0x96e1e3,optic:0x7ccacf},
 northstarSanta:{name:'Northstar Santa',tone:0x6d0d20,plate:0x861b31,trim:0xf1be67,optic:0x486e69},
 breaker:{name:'Bulwark',tone:0x262725,plate:0x464845,trim:0x9b7655,optic:0x573c34},
 peregrine:{name:'Peregrine',tone:0x564d3f,plate:0x76735f,trim:0xa39071,optic:0x58665c},
 lantern:{name:'Lantern',tone:0x524033,plate:0x6f5441,trim:0xba8a59,optic:0x66574a},
 // Keep the reward ID so existing unlocks and equipped skins follow the replacement.
 surveyor:{name:'Captain T',tone:0x193e38,plate:0x355b48,trim:0xc89d64,optic:0x88c9d4},
 crosswind:{name:'Crosswind',tone:0x49464b,plate:0x666066,trim:0x9e8285,optic:0x4e6562},
 machinist:{name:'Machinist',tone:0x43423c,plate:0x626465,trim:0xb89762,optic:0x77553a},
 meridian:{name:'WarPaint',tone:0x65685c,plate:0x1a2026,trim:0x4a504f,optic:0x31516b},
 bellwatch:{name:'Belfry Sentinel',tone:0x30383d,plate:0x4b5252,trim:0xab8256,optic:0x607c7b},
 estatewarden:{name:'Estate Warden',tone:0x47343a,plate:0x485852,trim:0xaa9280,optic:0x7a686f},
 keywarden:{name:'Keywarden',tone:0x703c23,plate:0x977349,trim:0xd6ab5e,optic:0x86bac4}
};
const ZQUEST_OPERATORS={bellwatch:'London',estatewarden:'Hollow Estate',keywarden:JUPITER_MAP};
function operatorId(value){return typeof value==='string'&&hasOwn(OPERATORS,value)?value:'recruit'}
const botOperators=Object.keys(OPERATORS).filter(id=>id!=='snowpatrol'&&id!=='northstarSanta');
function botOperator(index){return botOperators[index%botOperators.length]}

let uniformWeave=null;
function operatorWeave(){
 if(uniformWeave)return uniformWeave;
 const side=16,pixels=new Uint8Array(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const n=(x+y*side)*4,thread=212+((x+y)%2)*17+((x*9+y*11)%12);
  pixels.set([thread,thread,thread,255],n);
 }
 uniformWeave=new THREE.DataTexture(pixels,side,side,THREE.RGBAFormat);
 uniformWeave.wrapS=uniformWeave.wrapT=THREE.RepeatWrapping;
 uniformWeave.repeat.set(3,3);uniformWeave.minFilter=uniformWeave.magFilter=THREE.LinearFilter;
 uniformWeave.needsUpdate=true;
 return uniformWeave;
}
/* Operator builders are loaded after the shared rig. */

/* Original modular weapons. The attachment mounts, reload parts and grip points use this geometry in every view. */
Object.assign(IRON_SIGHTS,{
 SW:{rear:[[-20,10],[-15,-14],[15,-14],[20,10]],front:[[-17,4],[-9,-9],[9,-9],[17,4]]},
 LT:{rear:[[-20,8],[-13,16],[13,16],[20,8],[13,-13],[-13,-13],[-20,8]],front:[[-16,7],[-9,-11],[9,-11],[16,7]]},
 PD:{rear:[[-25,11],[-17,-10],[0,-16],[17,-10],[25,11]],front:[[-15,6],[-10,-8],[0,-12],[10,-8],[15,6]]}
});
Object.assign(WG,{SW:[.85,W.SW.col,1],LT:[.61,W.LT.col,1],PD:[.98,W.PD.col,1]});
BOTGUNS.push('SW','LT','PD');

MODELS.SW=function(g,finish){
 const k=weaponKit(g,finish,0x927a5f,0x747d80),{body,frame,steel,rubber,recess,solid,tube,web,pin,rail,grip,guard,mark,moving}=k;
 const seal=k.M(0x51524f,.67,.1),witness=k.M(0xc88b55,.45,.42);
 // A stepped ceramic shell wraps a steel receiver. The step in the shell is the ejection recess.
 solid(frame,[-.361,.068,-.064,.052],[-.324,.078,-.091,.078],[-.169,.087,-.078,.081],[-.013,.08,-.059,.068],
  [.109,.083,-.054,.069],[.204,.077,-.062,.061],[.29,.063,-.048,.047]);
 solid(body,[-.342,.076,-.071,.051],[-.29,.105,-.092,.088],[-.18,.105,-.079,.092],[-.133,.099,-.074,.092],
  [-.124,.081,-.062,.074],[.014,.081,-.056,.075],[.023,.098,-.063,.085],[.154,.096,-.057,.078],[.222,.076,-.047,.061]);
 solid(steel,[-.151,.09,.016,.048],[-.119,.096,.008,.058],[-.017,.095,.008,.055],[.012,.08,.016,.044]);
 web(recess,.045,.003,[[-.119,.025],[-.022,.024],[-.014,.037],[-.099,.045]],[],.0018);
 solid(rubber,[-.386,.062,-.064,.032],[-.38,.081,-.085,.049],[-.35,.093,-.105,.072],[-.33,.096,-.103,.075],[-.318,.09,-.084,.059]);
 solid(seal,[-.318,.094,.045,.077],[-.286,.107,.059,.096],[-.161,.106,.059,.093],[-.123,.091,.06,.082]);
 const cooling=Array.from({length:4},(_,i)=>{
  const z=.245+i*.076;return [[z,-.009],[z+.037,-.008],[z+.052,.024],[z+.016,.028]];
 });
 for(const side of [-1,1]){
  web(body,side*.034,.012,[[.162,.049],[.271,.058],[.518,.063],[.61,.034],[.617,-.018],[.559,-.046],[.189,-.06]],cooling,.003);
  web(seal,side*.038,.006,[[.196,-.028],[.218,-.046],[.543,-.036],[.574,-.027],[.552,-.014],[.225,-.018]],[],.003);
  pin(side*.049,-.014,.181,.006,steel);pin(side*.045,-.026,.549,.005,witness);
  web(seal,side*.052,.002,[[-.31,-.042],[-.29,-.063],[-.192,-.052],[-.166,-.038],[-.181,-.031],[-.282,-.044]],[],.0015);
  web(witness,side*.053,.001,[[-.287,-.014],[-.246,-.013],[-.239,-.009],[-.284,-.01]],[],.001);
  for(const z of [-.302,-.215])pin(side*.053,-.028,z,.004);
 }
 solid(rubber,[.179,.06,-.058,-.028],[.276,.064,-.065,-.027],[.402,.075,-.067,-.024],[.548,.062,-.051,-.021],[.595,.053,-.041,-.018]);
 tube(steel,0,.025,[[.137,.027],[.205,.026],[.262,.018],[.584,.015],[.652,.019]],18);
 k.bore(.025,.722,.032,.013,frame,.093,12);
 tube(steel,0,.025,[[.66,.032],[.664,.033],[.673,.033],[.678,.032]],12);
 rail(-.16,.573,.086,.043);
 grip(.075);guard(.075,-.055,.129);
 const mag=solid(frame,[-.225,.051,-.164,-.07],[-.202,.057,-.205,-.075],[-.164,.06,-.21,-.066],[-.122,.056,-.19,-.057],[-.103,.047,-.075,-.056]);
 const cap=solid(seal,[-.208,.051,-.205,-.186],[-.197,.064,-.217,-.191],[-.142,.064,-.213,-.185],[-.12,.053,-.199,-.181]);
 const wells=[];
 for(const side of [-1,1]){
  wells.push(web(recess,side*.029,.002,[[-.185,-.188],[-.16,-.189],[-.145,-.1],[-.176,-.105]],[],.002));
  for(let i=0;i<3;i++)wells.push(k.box(.003,.013,.024,side*.032,-.16+i*.018,-.168+i*.002,witness,-.15));
 }
 g.userData.mags=moving([mag,cap,...wells],[0,-.147,-.163],'Rear-feed magazine');
 mark('SWITCHBACK',-.053,.013,-.223,.118,.031);
 mkSights(g,'SW',{yt:.14,yb:.098,yf:.088,zr:-.116,zf:.559});
 g.userData.a={r:[0,-.114,.072],l:[0,-.064,.365],m:[0,-.147,-.163]};
 g.userData.muzzle={x:0,y:.025,z:.722};return g;
};

MODELS.LT=function(g,finish){
 const k=weaponKit(g,finish,0x406e63,0x8e9f9a),{body,frame,steel,rubber,recess,trim,solid,tube,web,pin,rod,rail,grip,guard,mark,moving}=k;
 const polymer=k.M(0x355052,.64,.2),amber=k.M(0xcca776,.53,.44);
 // Two compact channels carry the barrel and the detachable cassette above it.
 solid(frame,[-.192,.061,-.04,.035],[-.13,.074,-.06,.063],[.02,.078,-.073,.065],[.173,.068,-.058,.058],
  [.274,.061,-.043,.053],[.313,.053,-.036,.045],[.357,.054,-.031,.037]);
 for(const side of [-1,1]){
  web(body,side*.029,.011,[[.132,.034],[.344,.052],[.393,.021],[.369,-.031],[.253,-.067],[.156,-.06]],
   [[[.176,.014],[.237,.028],[.274,.026],[.231,-.024],[.192,-.03]],
    [[.268,-.021],[.311,.027],[.346,.031],[.353,.013],[.306,-.023],[.276,-.041]]],.003);
  pin(side*.04,-.05,.168,.006,steel);pin(side*.04,-.018,.37,.005,trim);
  rod(steel,.006,[side*.027,.028,-.11],[side*.03,.028,-.282]);
  rod(frame,.011,[side*.028,-.049,-.121],[side*.032,-.036,-.271]);
 }
 solid(body,[-.142,.075,-.045,.04],[-.117,.087,-.055,.062],[-.02,.086,-.068,.066],[.143,.075,-.058,.057],[.17,.07,-.047,.048]);
 solid(rubber,[-.32,.051,-.063,.048],[-.309,.071,-.073,.063],[-.28,.075,-.06,.058],[-.258,.055,-.049,.049]);
 solid(polymer,[.161,.054,-.064,-.025],[.211,.065,-.07,-.027],[.293,.065,-.068,-.028],[.35,.041,-.048,-.021]);
 for(const side of [-1,1]){
  web(polymer,side*.042,.004,[[-.107,.018],[-.069,.053],[.122,.047],[.134,.028],[.103,.004],[-.097,-.005]],[],.002);
  for(let i=0;i<4;i++){
   const z=.025+i*.022;web(recess,side*.045,.001,[[z,.021],[z+.005,.019],[z+.016,.032],[z+.011,.034]],[],.001);
  }
 }
 grip(.032);guard(.032,-.059,.1);
 tube(steel,0,.022,[[.138,.028],[.229,.023],[.332,.017],[.438,.015]],16);
 k.bore(.022,.49,.027,.012,frame,.081,10);
 tube(amber,0,.022,[[.421,.025],[.423,.03],[.432,.03],[.433,.028]],10);
 const shell=solid(polymer,[-.069,.04,.071,.104],[-.051,.058,.063,.119],[-.007,.059,.067,.121],[.199,.059,.064,.117],[.241,.05,.068,.107],[.261,.045,.077,.098]);
 const end=solid(steel,[-.064,.055,.064,.104],[-.052,.063,.06,.115],[-.024,.066,.063,.119],[-.012,.058,.067,.116]);
 const cassette=[shell,end];
 for(const side of [-1,1]){
  cassette.push(web(recess,side*.03,.003,[[.043,.082],[.217,.082],[.231,.101],[.055,.106]],[],.0015));
  for(let i=0;i<7;i++){
   const z=.059+i*.021;
   cassette.push(k.box(.003,.013,.013,side*.033,.094,z,i===0?steel:amber,.4));
  }
 }
 g.userData.mags=moving(cassette,[0,.09,.112],'Top-mounted cassette');
 rail(-.192,-.08,.085,.034);
 solid(frame,[.269,.04,.042,.067],[.29,.049,.052,.078],[.355,.043,.042,.074]);
 mark('LATTICE',-.046,.022,-.04,.091,.025);
 mkSights(g,'LT',{yt:.155,yb:.096,yf:.073,zr:-.142,zf:.345});
 g.userData.a={r:[0,-.116,.027],l:[0,-.068,.263],m:[0,.09,.112],pd:[0,.18,.02],ho:[0,.037,0]};
 g.userData.muzzle={x:0,y:.022,z:.49};return g;
};

MODELS.PD=function(g,finish){
 const k=weaponKit(g,finish,0x546981,0x788a96),{body,frame,steel,rubber,recess,trim,solid,tube,web,pin,rod,rail,grip,guard,mark,moving}=k;
 const copper=k.M(0xb47753,.43,.61);
 // Thicker around the chamber, then necked down to the floating barrel and thin fore-end.
 solid(frame,[-.207,.061,-.02,.051],[-.166,.078,-.033,.066],[.037,.086,-.051,.072],[.21,.087,-.06,.067],
  [.27,.078,-.052,.057],[.313,.058,-.027,.048]);
 solid(body,[-.187,.073,-.018,.056],[-.129,.091,-.031,.079],[-.002,.091,-.037,.085],[.095,.093,-.042,.082],
  [.096,.062,-.008,.077],[.214,.062,-.014,.075],[.217,.085,-.037,.073],[.264,.077,-.032,.063],[.305,.056,-.012,.051]);
 solid(steel,[.097,.077,.008,.061],[.124,.089,.001,.068],[.186,.089,.002,.068],[.213,.078,.01,.057]);
 rod(steel,.006,[.042,.042,.177],[.065,.046,.153]);
 k.sph(.012,.065,.046,.153,rubber,1.2,.91,1);
 solid(frame,[.262,.044,-.053,-.014],[.315,.054,-.058,-.023],[.478,.056,-.061,-.031],[.622,.047,-.048,-.023],[.68,.046,-.029,-.013]);
 const slots=Array.from({length:4},(_,i)=>{
  const z=.327+i*.073;return [[z,0],[z+.047,-.004],[z+.055,.022],[z+.012,.028]];
 });
 for(const side of [-1,1]){
  web(body,side*.026,.011,[[.276,.05],[.459,.062],[.598,.058],[.692,.029],[.673,-.022],[.318,-.057]],slots,.003);
  pin(side*.04,-.039,.319,.005,trim);pin(side*.034,-.017,.653,.005,steel);
  web(recess,side*.044,.002,[[-.115,-.017],[-.101,-.024],[.06,-.021],[.078,-.013],[.067,-.008],[-.105,-.008]],[],.0015);
  pin(side*.047,.024,-.133,.006,copper);
 }
 tube(steel,0,.028,[[.126,.032],[.281,.03],[.344,.022],[.424,.02],[.64,.017],[.754,.016]],20);
 k.bore(.028,.79,.032,.013,frame,.096,12);
 for(const [z,r] of [[.704,.03],[.725,.032],[.748,.032]])tube(copper,0,.028,[[z,r-.002],[z+.003,r],[z+.007,r],[z+.009,r-.001]],12);
 rail(-.165,.351,.084,.041);
 rail(.53,.665,.052,.038);
 // A skeleton with an adjustable cheek rest and exposed hinge at the shoulder.
 web(frame,0,.033,[[-.371,-.116],[-.357,.02],[-.208,.053],[-.133,.022],[-.158,-.026],[-.235,-.065],[-.329,-.113]],
  [[[-.335,-.075],[-.315,.011],[-.184,.02],[-.201,-.015],[-.253,-.042]]],.004);
 for(const side of [-1,1]){
  rod(steel,.005,[side*.018,-.082,-.328],[side*.02,.012,-.199]);
  pin(side*.024,-.023,-.334,.011,copper);
 }
 solid(rubber,[-.397,.056,-.116,-.014],[-.386,.075,-.124,.014],[-.357,.079,-.119,.023],[-.342,.067,-.098,.021]);
 solid(body,[-.348,.061,.011,.042],[-.325,.076,.014,.061],[-.215,.077,.027,.069],[-.193,.053,.033,.059]);
 grip(-.016);guard(-.016,-.053,.131);
 const mag=solid(frame,[.086,.042,-.138,-.072],[.11,.052,-.162,-.052],[.186,.055,-.158,-.043],[.226,.046,-.104,-.037]);
 const cap=solid(steel,[.094,.042,-.154,-.134],[.115,.061,-.173,-.146],[.198,.063,-.167,-.145],[.217,.046,-.149,-.134]);
 const foot=solid(rubber,[.111,.059,-.176,-.167],[.191,.063,-.17,-.159]);
 g.userData.mags=moving([mag,cap,foot],[0,-.113,.153],'Short magazine');
 mark('PENDULUM',-.047,.022,.026,.112,.029);
 mkSights(g,'PD',{yt:.142,yb:.095,yf:.064,zr:-.126,zf:.601});
 g.userData.a={r:[0,-.115,-.021],l:[0,-.061,.426],m:[0,-.113,.153]};
 g.userData.muzzle={x:0,y:.028,z:.79};return g;
};

/* Cosmetic mounts are separate from the shared weapon geometry and never change collision or handling. */
const passCharmTemplates=new Map();
function passCharmModel(id){
 if(passCharmTemplates.has(id))return gunCopy(passCharmTemplates.get(id));
 const g=new THREE.Group(),c=PASS_CHARMS[id]?.color;
 if(!c)return g;
 const {M,E,box,ring,cylY}=gunKit(g),gold=M(c),metal=M(0x4d585d),dark=M(0x202423);
 ring(.01,.0024,0,0,0,metal);
 box(.005,.024,.006,0,-.022,0,metal);
 switch(id){
  case 'key':
   ring(.013,.003,0,-.035,0,gold);
   box(.009,.037,.009,0,-.062,0,gold);
   box(.016,.007,.009,.006,-.072,0,gold);
   box(.02,.007,.009,.006,-.08,0,gold);
   break;
  case 'gyro':
   ring(.021,.004,0,-.052,0,gold);
   ring(.015,.003,0,-.052,0,metal).rotation.y=Math.PI*.47;
   const axis=cylY(.004,.039,0,-.052,0,gold);
   axis.rotation.z=.57;
   break;
  case 'lantern':
   box(.028,.037,.026,0,-.055,0,dark);
   box(.017,.023,.029,0,-.055,0,E(c));
   for(const side of [-1,1])box(.031,.005,.03,0,-.055+side*.017,0,gold);
   break;
  case 'crown':{
   ring(.023,.003,0,-.055,0,gold);
   ring(.023,.003,0,-.055,0,metal).rotation.y=1.5;
   const core=new THREE.Mesh(new THREE.OctahedronGeometry(.017,0),E(0x76e6db));
   core.scale.set(.7,1.28,.7);core.position.y=-.055;g.add(core);
   for(const side of [-1,1])box(.006,.033,.011,side*.015,-.055,0,gold,0,side*.39);
   break;
  }
  case 'snowglobe':{
   const glassMaterial=new THREE.MeshPhysicalMaterial({color:0x9edcf7,metalness:.07,roughness:.12,
    transparent:true,opacity:.22,depthWrite:false,clearcoat:.85});
   const glass=new THREE.Mesh(new THREE.SphereGeometry(.021,24,13),glassMaterial);
   glass.position.y=-.056;glass.renderOrder=2;g.add(glass);
   const nickel=M(0x5a859a),snow=M(0xe3edf0),pine=M(0x325c49);
   g.add(new THREE.Mesh(new THREE.LatheGeometry([[.015,-.083],[.019,-.081],[.019,-.078],
    [.016,-.076],[.017,-.072]].map(p=>new THREE.Vector2(...p)),20),nickel));
   cylY(.014,.003,0,-.070,0,snow);
   const house=M(0x914557),glow=E(0xffbf67);
   box(.012,.010,.010,.003,-.064,.003,house);
   const roof=box(.015,.006,.013,.003,-.057,.003,snow);
   roof.rotation.z=.21;
   box(.004,.004,.001,.002,-.064,.0084,glow);box(.004,.004,.001,.006,-.064,.0084,glow);
   for(const [x,y,z,r] of [[-.008,-.062,-.002,.005],[.007,-.065,-.006,.0044]]){
    const tree=new THREE.Mesh(new THREE.ConeGeometry(r,r*2.2,8),pine);tree.position.set(x,y,z);g.add(tree);
    const drift=new THREE.Mesh(new THREE.ConeGeometry(r*.63,r*1.28,8),snow);drift.position.set(x,y+r*.52,z);g.add(drift);
   }
   const flake=new THREE.SphereGeometry(.00072,6,4);
   for(let i=0;i<12;i++){
    const a=i*2.4,r=.006+(i%4)*.002;
    const fleck=new THREE.Mesh(flake,snow);
    fleck.position.set(Math.cos(a)*r,-.046-(i%5)*.003,Math.sin(a)*r);g.add(fleck);
   }
   break;
  }
  case 'hollyBell':{
   const bronze=new THREE.MeshStandardMaterial({color:0xbb803b,metalness:.48,roughness:.32,side:THREE.DoubleSide});
   const gilt=new THREE.MeshStandardMaterial({color:0xffd477,metalness:.34,roughness:.42});
   const ribbon=M(0xa22742),holly=M(0x297254);
   const profile=[ [.019,-.013],[.021,-.010],[.016,-.004],[.013,.005],[.011,.015],[.004,.019] ];
   const shell=new THREE.Mesh(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),32),bronze);
   shell.position.y=-.056;g.add(shell);
   for(const [y,r,w] of [[-.067,.020,.00135],[-.062,.0168,.0007],[-.052,.0127,.00075],[-.041,.0087,.00065]])
    ring(r,w,0,y,0,gilt).rotation.x=Math.PI/2;
   cylY(.004,.016,0,-.067,0,metal);
   const clapper=new THREE.Mesh(new THREE.SphereGeometry(.004,10,7),bronze);
   clapper.position.set(0,-.074,0);g.add(clapper);
   for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const mark=box(.0028,.006,.0015,.0148*Math.sin(a),-.057,.0148*Math.cos(a),gilt,0,a,a%2?.54:-.54);
    mark.rotateZ(.68);
   }
   for(const side of [-1,1]){
    box(.016,.007,.004,side*.009,-.033,.007,ribbon,0,0,side*.40);
    box(.006,.014,.004,side*.007,-.043,.011,ribbon,0,0,-side*.42);
    box(.013,.005,.007,side*.011,-.032,-.004,holly,0,0,side*.54);
    const berry=new THREE.Mesh(new THREE.SphereGeometry(.0028,9,6),M(0xe24b5c));
    berry.position.set(side*.004,-.031,.011);g.add(berry);
   }
   break;
  }
  case 'prism':{
   const point=new THREE.Mesh(new THREE.OctahedronGeometry(.022,0),gold);
   point.scale.set(.65,1,.61);point.position.y=-.055;point.rotation.z=.21;g.add(point);
   ring(.019,.0025,0,-.055,0,metal).rotation.y=.73;
   break;
  }
 }
 g.userData.charm=true;
 g.traverse(node=>{node.userData.charm=true;node.castShadow=false});
 passCharmTemplates.set(id,g);
 return gunCopy(g);
}
const danglingCharms=new WeakMap();
const charmDown=V(0,-1,0);
function addPassCharm(model,id){
 const carrier=model.userData.units?.[0]||model,hold=carrier.userData.a?.r;
 if(!hasOwn(PASS_CHARMS,id)||!hold)return;
 const charm=passCharmModel(id);
 charm.position.set(.072,.012,hold[2]+.13);
 carrier.add(charm);
 danglingCharms.set(model,{
  carrier,charm,initialized:false,position:V(),speed:V(),direction:charmDown.clone(),velocity:V(),
  anchor:V(),delta:V(),force:V(),local:V(),inverse:new THREE.Quaternion()
 });
}
function tickPassCharm(model,dt){
 const joint=model&&danglingCharms.get(model);
 if(!joint||!model.visible||dt<=0)return;
 const {carrier,charm,position,speed,direction,velocity,anchor,delta,force,local,inverse}=joint;
 carrier.updateWorldMatrix(true,false);
 anchor.copy(charm.position).applyMatrix4(carrier.matrixWorld);
 carrier.matrixWorld.decompose(local,inverse,force);
 inverse.invert();
 delta.copy(anchor).sub(position);
 if(!joint.initialized||delta.lengthSq()>1.44||dt>.12){
  joint.initialized=true;direction.copy(charmDown);speed.setScalar(0);velocity.setScalar(0);
 }else{
  const time=cl(dt,1/240,.05);
  force.copy(delta).multiplyScalar(1/time).sub(speed).multiplyScalar(-1/time).clampLength(0,46);
  speed.lerp(delta.multiplyScalar(1/time),1-Math.exp(-time*19));
  force.y-=14;
  // Project acceleration and velocity onto the tangent plane of the tether.
  const step=time/3;
  for(let i=0;i<3;i++){
   velocity.addScaledVector(force,step*12).multiplyScalar(Math.exp(-step*5.4));
   velocity.addScaledVector(direction,-velocity.dot(direction));
   velocity.clampLength(0,12);
   direction.addScaledVector(velocity,step).normalize();
   if(direction.y>-.26){
    direction.y=-.27;direction.normalize();
    velocity.multiplyScalar(.76);
   }
  }
 }
 position.copy(anchor);
 local.copy(direction).applyQuaternion(inverse);
 // The charm hangs outboard of the receiver and cannot swing through it.
 if(local.x<-.20){local.x=-.20;local.normalize()}
 charm.quaternion.setFromUnitVectors(charmDown,local);
}


WG.TEA=[.6,0xb8733a,0,0xffb040];
GS.TEA={n:[[.3,'bandpass',1200,.4,0,.9,1.8],[.2,'lowpass',520,.35,.04],[.06,'highpass',4800,.12]],o:[['sine',170,70,.2,.3]]};
RLK.TEA='mag';
/* the model: riveted copper boiler with a teapot lid on top, brass bands, a pressure gauge, a glowing sight-glass tube, a curved brass spout-nozzle with a glowing amber mouth, copper pipes,
   a mahogany stock with a brass butt plate, a leather pistol grip, and a teacup on a saucer as the magazine */
MODELS.TEA=function(g,rm){const k=gunKit(g,rm),M=k.M,E=k.E,cop=rm||M(0xb8733a),brass=M(0xc9a23a),mah=M(0x4a2616),leather=M(0x1d130c),por=M(0xf4efe4),blue=M(0x2b4f9e),dk=M(0x15171a),gun=M(0x2a2d31),steel=M(0x8a9098),amb=E(0xffa530),cream=E(0xfff0c8),mags=[];
 /* boiler: a long copper drum with domed ends, three brass bands and a ring of rivets on each */
 k.cyl(.088,.42,0,.15,.2,cop,.088,22);k.sph(.088,0,.15,.41,cop,1,1,.6);k.sph(.088,0,.15,-.01,cop,1,1,.6);
 for(const z of[.06,.2,.34]){k.cyl(.093,.022,0,.15,z,brass,.093,22);for(let i=0;i<10;i++){const a=i/10*6.283;k.sph(.007,Math.cos(a)*.094,.15+Math.sin(a)*.094,z,steel)}}
 /* the teapot lid on top of the boiler: filler neck, porcelain dome, gold knob, a tiny whistle */
 k.cylY(.05,.03,0,.245,.2,brass);k.cylY(.04,.02,0,.265,.2,por);k.sph(.045,0,.275,.2,por,1,.62,1);k.sph(.014,0,.31,.2,brass);k.cylY(.011,.05,.045,.28,.13,brass);k.sph(.014,.045,.31,.13,brass);
 for(let i=0;i<8;i++){const a=i/8*6.283;k.box(.008,.012,.008,Math.cos(a)*.052,.262,.2+Math.sin(a)*.052,blue)}
 /* pressure gauge on the left, with an emissive face and a needle */
 k.cylY(.045,.02,.1,.15,.13,brass,0,Math.PI/2);k.cylY(.037,.022,.104,.15,.13,cream,0,Math.PI/2);k.box(.003,.03,.003,.109,.152,.13,dk,.9);for(let i=0;i<7;i++){const a=-1.2+i*.4;k.box(.002,.008,.002,.11,.15+Math.cos(a)*.032,.13+Math.sin(a)*.032,dk,a)}k.sph(.007,.11,.15,.13,brass);
 /* sight-glass tube with glowing tea and brass fittings */
 k.cylY(.011,.13,-.098,.14,.3,amb);k.cylY(.016,.02,-.098,.2,.3,brass);k.cylY(.016,.02,-.098,.08,.3,brass);k.cylY(.007,.02,-.092,.2,.3,brass,0,Math.PI/2);k.cylY(.007,.02,-.092,.08,.3,brass,0,Math.PI/2);
 /* frame under the boiler, trigger group, leather pistol grip with a brass backstrap */
 k.box(.072,.07,.32,0,.035,.2,gun);k.box(.06,.012,.28,0,.075,.2,steel);k.box(.1,.03,.1,0,.0,.06,gun);
 k.box(.046,.125,.058,0,-.072,.075,leather,.32);k.box(.012,.12,.06,.0,-.07,.045,brass,.32);k.box(.05,.016,.07,0,-.14,.055,brass,.32);
 k.box(.006,.032,.1,0,-.005,.13,steel);k.box(.007,.034,.012,0,-.012,.095,steel);k.box(.005,.026,.008,0,-.003,.12,steel);
 /* mahogany stock, brass butt plate and a small crest */
 k.box(.056,.1,.2,0,.045,-.13,mah);k.box(.056,.085,.12,0,.02,-.26,mah,-.14);k.box(.058,.11,.014,0,.0,-.332,brass,-.14);k.box(.058,.014,.2,0,.098,-.13,brass);k.box(.003,.05,.05,.029,.04,-.13,blue);k.box(.004,.03,.03,.0305,.04,-.13,brass);
 /* the nozzle: a curved teapot spout in tapering copper and brass sections, a heat sleeve and a glowing amber mouth */
 k.cyl(.052,.1,0,.15,.47,cop,.042,18);k.cyl(.042,.14,0,.152,.59,cop,.034,16);k.cyl(.034,.14,0,.158,.72,brass,.03,14);k.cyl(.03,.1,0,.166,.84,brass,.034,14);
 k.cyl(.046,.016,0,.168,.9,brass,.052,14);k.cyl(.036,.02,0,.168,.912,E(0xffb040),.036,14);k.cyl(.022,.025,0,.168,.92,dk,.022,10);
 for(let i=0;i<8;i++){const a=i/8*6.283;k.box(.007,.007,.05,Math.cos(a)*.044,.152+Math.sin(a)*.044,.62,dk)}
 /* copper pipes from the boiler to the nozzle, with elbows, and a valve wheel */
 for(const s of[-1,1]){k.cyl(.008,.34,s*.062,.2,.55,cop);k.sph(.012,s*.062,.2,.38,brass);k.sph(.012,s*.062,.2,.72,brass);k.cylY(.008,.04,s*.062,.18,.38,cop)}
 k.ring(.026,.005,0,.215,.4,brass);for(let i=0;i<4;i++){const a=i*Math.PI/2;k.box(.004,.05,.004,0,.215,.4,brass,0,0,a)}k.cyl(.007,.04,0,.215,.38,brass);
 /* teacup magazine on its saucer, with a blue band, a gold rim, tea inside and a handle */
 mags.push(k.cylY(.034,.075,0,-.02,.3,por,0,0,.054),k.cylY(.078,.012,0,-.06,.3,por),k.cylY(.056,.012,0,.005,.3,blue),k.cylY(.055,.004,0,.026,.3,brass),k.cylY(.047,.004,0,.021,.3,E(0xb5651d)),k.ring(.022,.006,.063,-.012,.3,por));
 k.box(.052,.016,.052,0,.018,.3,gun);
 /* a lamp that shows the cannon is hot */
 k.sph(.01,0,.083,.44,amb);
 k.box(.047,.012,.03,.085,.207,.09,brass);k.box(.085,.014,.027,.069,.219,.52,brass);
 mkSights(g,'TEA',{xt:.104,yt:.258,yb:.213,yf:.225,zr:.09,zf:.52});
 g.userData.a={r:[0,-.07,.075],l:[0,-.02,.36],m:[0,-.05,.3]};g.userData.mags=mags;g.userData.muzzle={x:0,y:.168,z:.933};return g};
;

/* All silhouettes are baked into the existing animated joints. Models stay in
   the same coordinate system as the studio and network avatars. */
// Stations are [height, width, back, front, corner radius] in metres.
function operatorSoftVolume(stations){
 const sides=18,positions=[],texels=[],faces=[];
 for(const [row,[y,width,back,front]] of stations.entries()){
  for(let side=0;side<=sides;side++){
   const angle=side*Math.PI*2/sides,c=Math.cos(angle),s=Math.sin(angle);
   const round=value=>Math.sign(value)*Math.pow(Math.abs(value),.76);
   positions.push(width*.5*round(c),y,(front+back)*.5+(front-back)*.5*round(s));
   texels.push(side/sides,y*2);
   if(row<stations.length-1&&side<sides){
    const i=row*(sides+1)+side,j=i+sides+1;
    faces.push(i,j,i+1,i+1,j,j+1);
   }
  }
 }
 for(const end of [0,stations.length-1]){
  const [y,,back,front]=stations[end],center=positions.length/3;
  positions.push(0,y,(front+back)*.5);texels.push(.5,y*2);
  for(let side=0;side<sides;side++){
   const rim=end*(sides+1)+side;
   if(end===0)faces.push(center,rim,rim+1);
   else faces.push(center,rim+1,rim);
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(texels,2));
 geometry.setIndex(faces);geometry.computeVertexNormals();
 return geometry;
}
function operatorPanel(a,material,stations,offset=[0,0,0],roll=0,pitch=0,yaw=0){
 const soft=['fabric','skin','palm','wrap','wrapShade'].includes(material);
 const geometry=soft?operatorSoftVolume(stations):weaponLoft(stations.map(([y,width,back,front,round])=>[y,width,-front,-back,round]));
 if(!soft)geometry.rotateX(-Math.PI/2);
 a(material,geometry,1,1,1,...offset,pitch,yaw,roll);
}

const operatorEquipment={
 snowpatrol:{helmet:'hood',plate:.31,pockets:2,soft:true,low:true},
 northstarSanta:{helmet:'hood',plate:.36,pockets:2,heavy:true},
 recruit:{helmet:'patrol',plate:.33,pockets:3,radio:1},
 breaker:{helmet:'assault',plate:.40,pockets:3,radio:1,heavy:true},
 peregrine:{helmet:'recon',plate:.27,pockets:2,radio:1,soft:true,low:true},
 lantern:{helmet:'respirator',plate:.35,pockets:3,filter:true,pack:true},
 surveyor:{plate:.29,pockets:2,soft:true,low:true},
 crosswind:{helmet:'hood',plate:.275,pockets:2,soft:true},
 machinist:{helmet:'service',plate:.37,pockets:3,radio:1,pack:true},
 bellwatch:{helmet:'bell',plate:.34,pockets:3,badge:true,heavy:true},
 estatewarden:{helmet:'hood',plate:.30,pockets:2,soft:true,badge:true,pack:true}
};

function operatorBlock(a,mat,w,h,d,x,y,z,rx=0,ry=0,rz=0){
 a(mat,hvR(w,h,d,Math.min(w,h,d)*.24),w,h,d,x,y,z,rx,ry,rz);
}

// Smooth cross sections let the cloth gather at a joint without adding a second layer over it.
// Each section gives height, half width, rear and front depth, then an optional lateral offset.
function meridianProfile(sections,shape=1,fold=0){
 const y0=sections[0][0],y1=sections[sections.length-1][0];
 const sample=(height,i,j,t)=>{
  const before=sections[Math.max(0,i-1)],left=sections[i],right=sections[j],after=sections[Math.min(sections.length-1,j+1)];
  const value=k=>{
   const a=left[k]||0,b=right[k]||0;
   const slopeA=(b-(before[k]||0))/(right[0]-before[0])*(right[0]-left[0]);
   const slopeB=((after[k]||0)-a)/(after[0]-left[0])*(right[0]-left[0]);
   return a+(slopeA+(3*(b-a)-2*slopeA-slopeB+(2*(a-b)+slopeA+slopeB)*t)*t)*t;
  };
  return [height,value(1),value(2),value(3),value(4)];
 };
 return (u,v)=>{
  const y=y0+(y1-y0)*v;
  const j=Math.max(1,sections.findIndex(section=>section[0]>=y-1e-8)),i=j-1;
  const [height,w,back,front,x]=sample(y,i,j,(y-sections[i][0])/(sections[j][0]-sections[i][0]));
  const angle=u*Math.PI*2,s=Math.sin(angle),c=Math.cos(angle);
  const gather=fold*Math.sin(v*Math.PI)*(
   Math.sin(v*39+Math.sin(angle)*2.8)*.6+Math.sin(v*62-angle*4)*.27+Math.sin(v*23+angle*7)*.13);
  const round=n=>Math.sign(n)*Math.pow(Math.abs(n),shape);
  return [x+round(c)*(w+gather),height,(front+back)*.5+round(s)*((front-back)*.5+gather)];
 };
}
function meridianSurface(a,material,point,{rows=20,cols=22,loop=false,reverse=false,uvHeight=1,offset=[0,0,0],yaw=0,roll=0}={}){
 const positions=[],uvs=[],faces=[];
 for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
  const u=col/cols,v=row/rows;
  positions.push(...point(u,v));uvs.push(u,v*uvHeight);
  if(row<rows&&col<cols){
   const i=row*(cols+1)+col,j=i+cols+1;
   faces.push(...(reverse?[i,j,i+1,i+1,j,j+1]:[i,i+1,j,i+1,j+1,j]));
  }
 }
 if(loop)for(const row of [0,rows]){
  const start=row*(cols+1),center=positions.length/3,p=point(0,row/rows),q=point(.5,row/rows);
  positions.push((p[0]+q[0])*.5,p[1],(p[2]+q[2])*.5);uvs.push(.5,row/rows*uvHeight);
  for(let col=0;col<cols;col++){
   const i=start+col;
   faces.push(...(row===0?[center,i,i+1]:[center,i+1,i]));
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geometry.setIndex(faces);geometry.computeVertexNormals();
 if(loop){
  const normals=geometry.getAttribute('normal');
  for(let row=0;row<=rows;row++){
   const first=row*(cols+1),last=first+cols;
   const n=V().fromBufferAttribute(normals,first).add(V().fromBufferAttribute(normals,last)).normalize();
   normals.setXYZ(first,n.x,n.y,n.z);normals.setXYZ(last,n.x,n.y,n.z);
  }
 }
 a(material,geometry,1,1,1,...offset,0,yaw,roll);
}
function meridianVolume(a,material,sections,{shape=1,fold=0,offset,yaw,roll}={}){
 const surface=meridianProfile(sections,shape,fold);
 meridianSurface(a,material,surface,{rows:sections.length*3,cols:32,loop:true,reverse:true,
  uvHeight:(sections[sections.length-1][0]-sections[0][0])*2,offset,yaw,roll});
 return surface;
}
function meridianSeam(a,material,path,r=.0025){
 const curve=new THREE.CatmullRomCurve3(path.map(p=>V(...p)));
 a(material,new THREE.TubeGeometry(curve,Math.max(8,path.length*3),r,5,false),1,1,1,0,0,0);
}
function meridianPouch(a,x,y,z,w,h,d,roll=0,yaw=0){
 meridianVolume(a,'canvas',[
  [-h*.50,w*.34,-d*.29,d*.25],[-h*.42,w*.47,-d*.48,d*.47],
  [-h*.11,w*.50,-d*.50,d*.52],[h*.34,w*.48,-d*.49,d*.44],[h*.50,w*.37,-d*.39,d*.39]
 ],{shape:.5,fold:.0011,offset:[x,y,z],roll,yaw});
 meridianVolume(a,'armor',[
  [h*.22,w*.42,-d*.28,d*.52],[h*.31,w*.52,-d*.42,d*.63],
  [h*.47,w*.53,-d*.46,d*.56],[h*.55,w*.43,-d*.36,d*.36]
 ],{shape:.54,offset:[x,y,z],roll,yaw});
 const seam=new THREE.Group();
 seam.position.set(x,y,z);seam.rotation.set(0,yaw,roll);seam.updateMatrix();
 const path=points=>points.map(point=>V(...point).applyMatrix4(seam.matrix).toArray());
 meridianSeam(a,'thread',path([[-w*.37,-h*.37,d*.40],[-w*.39,h*.14,d*.45],[-w*.35,h*.28,d*.58]]),.0015);
 meridianSeam(a,'thread',path([[w*.37,-h*.37,d*.40],[w*.39,h*.14,d*.45],[w*.35,h*.28,d*.58]]),.0015);
 meridianSeam(a,'seamShade',path([[-w*.45,h*.262,d*.42],[0,h*.274,d*.62],[w*.45,h*.262,d*.42]]),.0019);
}
function meridianTorso(a,rod,G){
 meridianVolume(a,'skin',[
  [.285,.159,-.108,.125],[.353,.204,-.110,.135],[.413,.249,-.110,.119],
  [.465,.272,-.101,.110],[.495,.265,-.085,.094],[.525,.233,-.076,.079],
  [.547,.156,-.067,.076],[.582,.068,-.055,.059],[.679,.054,-.050,.052]
 ]);
 meridianVolume(a,'fabric',[
  [-.047,.156,-.092,.117],[.023,.162,-.107,.121],[.105,.153,-.109,.119],
  [.197,.166,-.117,.130],[.293,.185,-.127,.153],[.380,.205,-.129,.152],
  [.445,.230,-.119,.134],[.491,.217,-.101,.108],[.524,.174,-.083,.086]
 ],{shape:.83,fold:.0035});
 for(const side of [-1,1]){
  const armhole=[[side*.158,.521,.050],[side*.194,.483,.084],[side*.219,.434,.075],
   [side*.205,.371,.071],[side*.179,.320,-.021],[side*.194,.400,-.095],[side*.176,.481,-.086],[side*.151,.522,-.056]];
  meridianSeam(a,'canvas',armhole,.006);
  meridianSeam(a,'thread',armhole.map(([x,y,z])=>[x*.975,y,z+.001]),.0015);
  meridianSeam(a,'seamShade',[[side*.142,.015,.067],[side*.145,.098,.075],[side*.151,.190,.091],[side*.167,.273,.108]],.0026);
 }
 meridianSeam(a,'seamShade',[[0,.013,.121],[.001,.114,.128],[.007,.232,.148],[.001,.447,.127]],.005);
 meridianSeam(a,'thread',[[.008,.025,.124],[.010,.108,.129],[.016,.228,.149],[.010,.430,.138]],.0018);
 meridianPouch(a,.093,.232,.148,.088,.121,.041,.06,-.20);
 meridianPouch(a,-.108,.111,.132,.073,.147,.042,-.23,.27);
 meridianPouch(a,.104,.325,-.124,.114,.226,.061,.25,Math.PI);
 meridianPouch(a,-.078,.297,-.132,.091,.179,.049,-.20,Math.PI);

 // Flat woven harness curves around the body. Both stitched edges follow the same path.
 const harness=new THREE.CatmullRomCurve3([
  V(-.126,.093,.115),V(-.062,.196,.159),V(.030,.308,.170),V(.129,.414,.138),
  V(.171,.499,.064),V(.166,.520,-.012),V(.139,.475,-.089),V(.071,.365,-.141),V(-.026,.200,-.136)
 ]);
 const strap=(u,v)=>{
  const p=harness.getPoint(v),t=harness.getTangent(v);
  const across=V(t.y,-t.x,0).normalize(),width=.055+.012*Math.sin(v*Math.PI);
  return p.addScaledVector(across,(u-.5)*width).toArray();
 };
 meridianSurface(a,'canvas',strap,{cols:4,rows:34});
 meridianSurface(a,'canvas',(u,v)=>strap(1-u,v),{cols:4,rows:34});
 for(const u of [.08,.92]){
  meridianSeam(a,'thread',Array.from({length:18},(_,i)=>strap(u,i/17)),.002);
 }
 a('blackMetal',new THREE.TorusGeometry(.020,.0035,7,20),.89,1.17,.9,.010,.286,.174,0,0,-.66);
 rod('blackMetal',-.002,.273,.177,.023,.298,.178,.0028);
 rod('thread',-.061,.187,.162,-.032,.220,.169,.0022);

 meridianVolume(a,'wrapShade',[
  [.495,.099,-.072,.098],[.531,.115,-.082,.117],[.578,.085,-.073,.094],
  [.618,.083,-.067,.078],[.645,.062,-.055,.066]
 ],{fold:.005});
 const scarf=(u,v)=>{
  const t=u*2-1,width=.021+.113*Math.pow(v,.76),x=-.065+.081*v+t*width;
  const y=.301+.276*v+.31*Math.pow(Math.abs(t),3)*(1-v)*(.49+.5*u)+.029*t*v;
  const z=.158-.044*v-.084*t*t+.056*Math.sin(Math.PI*v)*(1-t*t);
  const wrinkle=(.009*Math.sin(v*36+t*4)+.007*Math.sin(v*18-t*7))*Math.sin(Math.PI*u);
  return [x,y+wrinkle*.40,z+wrinkle];
 };
 meridianSurface(a,'wrap',scarf,{rows:32,cols:30});
 meridianSurface(a,'wrapShade',(u,v)=>{
  const p=scarf(1-u,v);p[2]-=.003;return p;
 },{rows:32,cols:30});
 for(const side of [0,1])meridianSeam(a,'wrapShade',Array.from({length:11},(_,i)=>scarf(side,i/10)),.0031);
 for(const [center,start,end] of [[.35,.24,.92],[.56,.47,1],[.72,.59,.96]]){
  const fold=Array.from({length:10},(_,i)=>{
   const t=i/9,p=scarf(center+.15*Math.sin(t*2.4),start+(end-start)*t);
   p[2]+=.0018;return p;
  });
  meridianSeam(a,'wrapEdge',fold,.0016);
 }
 for(const side of [-1,1]){
  meridianSeam(a,'wrapEdge',[[side*.082,.557,.056],[side*.092,.564,.013],[side*.078,.579,-.065],[side*.017,.595,-.075]],.0027);
 }
 a('blackMetal',G.ss,.005,.005,.003,.118,.261,.173);
}

let meridianPaint;
function meridianSkullPaint(){
 if(meridianPaint)return meridianPaint;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
 const g=canvas.getContext('2d'),chalk=g.createLinearGradient(0,88,0,438);
 chalk.addColorStop(0,'#b9bdb0');chalk.addColorStop(.44,'#d5d2ba');chalk.addColorStop(1,'#a49b83');
 g.fillStyle=chalk;
 g.beginPath();g.moveTo(64,96);g.bezierCurveTo(134,77,205,59,235,82);g.lineTo(253,72);
 g.bezierCurveTo(335,52,388,72,445,99);g.lineTo(425,135);g.lineTo(445,241);
 g.lineTo(402,252);g.lineTo(360,289);g.lineTo(346,360);g.lineTo(307,393);
 g.lineTo(286,412);g.lineTo(210,408);g.lineTo(165,370);g.lineTo(143,293);g.lineTo(61,249);
 g.lineTo(88,213);g.closePath();g.fill();
 const charcoal='#302e2c';
 g.fillStyle=charcoal;
 for(const side of [-1,1]){
  g.save();g.translate(256,0);g.scale(side,1);
  g.beginPath();g.moveTo(34,161);g.quadraticCurveTo(78,139,111,145);g.lineTo(150,165);g.lineTo(158,195);
  g.quadraticCurveTo(129,225,92,229);g.lineTo(57,214);g.quadraticCurveTo(47,209,34,161);g.fill();
  g.beginPath();g.moveTo(78,276);g.lineTo(152,258);g.lineTo(106,309);g.lineTo(83,305);g.closePath();g.fill();
  for(const [x,y,h] of [[15,336,64],[40,331,51],[66,322,42]]){
   g.beginPath();g.moveTo(x-4,y);g.lineTo(x+8,y-3);g.lineTo(x+3,y+h);g.lineTo(x-4,y+h-10);g.fill();
  }
  g.restore();
 }
 g.beginPath();g.moveTo(249,220);g.lineTo(266,224);g.lineTo(281,286);g.lineTo(258,277);
 g.lineTo(230,286);g.lineTo(239,242);g.fill();
 g.lineWidth=10;g.strokeStyle=charcoal;g.beginPath();g.moveTo(151,317);g.quadraticCurveTo(244,352,368,310);g.stroke();
 g.globalCompositeOperation='source-atop';
 for(let i=0;i<2700;i++){
  const x=(i*31.41+i*i*1.71)%512,y=(i*10.7+i*i*.66)%512;
  g.fillStyle=i%4===0?'rgba(46,38,31,.18)':'rgba(217,198,158,.14)';
  g.fillRect(x,y,1+i%4,1+i%3);
 }
 g.lineWidth=2;g.strokeStyle='rgba(77,61,50,.46)';
 for(const [x,y] of [[142,110],[341,105],[145,279],[351,301],[262,380]]){
  g.beginPath();g.moveTo(x,y);g.lineTo(x+6,y+19);g.lineTo(x+3,y+23);g.lineTo(x+12,y+39);g.stroke();
 }
 const texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;texture.anisotropy=4;
 return meridianPaint=new THREE.MeshLambertMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
}
const meridianHeadProfile=[
 [0,.035,-.039,.051],[.017,.054,-.064,.069],[.042,.074,-.079,.084],[.076,.081,-.088,.097],
 [.111,.088,-.099,.105],[.145,.088,-.101,.101],[.167,.088,-.100,.103],[.202,.086,-.094,.100],
 [.237,.064,-.071,.076],[.258,.030,-.032,.046]
];
function meridianHead(a,rod,G){
 const profile=meridianProfile(meridianHeadProfile,.84);
 const skin=(u,v)=>{
  const p=profile(u,v),x=p[0],y=p[1];
  const front=Math.max(0,Math.sin(u*Math.PI*2));
  const cheek=.007*Math.exp(-((Math.abs(x)-.048)**2/.00051+(y-.101)**2/.0012));
  const socket=.008*Math.exp(-((Math.abs(x)-.042)**2/.00027+(y-.145)**2/.00012));
  const nose=.015*Math.exp(-(x*x/.00023+(y-.121)**2/.0008));
  p[2]+=(cheek-socket+nose)*front*front;return p;
 };
 meridianSurface(a,'skin',skin,{rows:48,cols:48,loop:true,reverse:true});
 meridianSurface(a,'skullPaint',(u,v)=>{
  const p=skin(.063+u*.374,(.013+v*.203)/.258);
  p[2]+=.0015;return p;
 },{rows:40,cols:36,reverse:true});
 for(const side of [-1,1]){
  a('skin',G.sp,.014,.030,.016,side*.086,.117,-.022,.12,0,-side*.12);
  a('leather',G.sp,.006,.015,.009,side*.096,.119,-.018,.25);
  a('eye',G.sp,.015,.0061,.0030,side*.041,.145,.088,0,side*.43,-side*.06);
  a('seamShade',G.sp,.0047,.0051,.0021,side*.040,.145,.091);
  a('thread',G.ss,.0011,.0011,.0007,side*.039,.147,.093);
  meridianSeam(a,'seamShade',[[side*.024,.146,.096],[side*.039,.151,.093],[side*.054,.148,.083]],.0018);
 }
 const cap=meridianVolume(a,'wrap',[
  [.174,.088,-.108,.103],[.183,.095,-.112,.106],[.204,.097,-.113,.108],[.229,.090,-.110,.103],
  [.255,.074,-.093,.086],[.275,.049,-.064,.058],[.284,.015,-.024,.025],[.285,.004,-.012,.009]
 ],{shape:1.03,fold:.0022});
 const hem=meridianVolume(a,'wrapShade',[
  [.176,.092,-.110,.105],[.180,.096,-.113,.108],[.192,.097,-.115,.110],[.196,.095,-.114,.109]
 ],{fold:.0013});
 for(const v of [.23,.79])meridianSeam(a,'wrapEdge',Array.from({length:30},(_,i)=>hem(i/29,v)),.0013);
 for(const u of [.10,.40,.62,.87]){
  const seam=Array.from({length:14},(_,i)=>{
   const p=cap(u,.19+i*.056);p[0]+=.0009*Math.cos(u*Math.PI*2);p[2]+=.0009*Math.sin(u*Math.PI*2);return p;
  });
  meridianSeam(a,'wrapEdge',seam,.0012);
 }
 meridianVolume(a,'wrapShade',[
  [-.054,.007,-.008,.010],[-.037,.014,-.013,.012],[-.005,.020,-.020,.015],[.011,.010,-.012,.010]
 ],{offset:[-.025,.183,-.107],roll:-.31,fold:.002});
 meridianSeam(a,'wrap',[[.002,.180,-.116],[.030,.170,-.126],[.045,.138,-.119]],.008);
}
function meridianBaredArm(side,part,length){
 return (a,rod,G)=>{
  const upper=part==='arm',proportions=upper?[
   [-1.12,.034,-.032,.032,-.006],[-.94,.056,-.053,.047,-.008],[-.78,.059,-.057,.056,-.007],
   [-.53,.068,-.070,.075,-.003],[-.31,.080,-.075,.082,.004],[-.13,.086,-.083,.083,.012],
   [.02,.078,-.075,.073,.008],[.102,.061,-.066,.058,-.013],[.169,.041,-.050,.043,-.029],[.197,.008,-.008,.014,-.049]
  ]:[
   [-1.06,.024,-.023,.023,.001],[-.98,.033,-.032,.032,.002],[-.86,.039,-.038,.041,.003],[-.66,.042,-.048,.050,0],
   [-.44,.053,-.058,.057,-.006],[-.21,.056,-.061,.055,-.007],[-.04,.053,-.055,.047,-.007],
   [.09,.040,-.043,.032,-.008],[.15,.014,-.015,.013,-.007]
  ];
  const skin=meridianVolume(a,'skin',proportions.map(([y,w,b,f,x])=>[y*length,w,b,f,side*x]));
  const paint=(from,to,edge)=>{
   const center=side>0?.09:.43,span=upper?.28:1;
   meridianSurface(a,'fieldPaint',(u,v)=>{
    const angle=center+(u-.5)*span,lift=.053*Math.sin(u*Math.PI*2)+.009*Math.sin(u*Math.PI*6+edge);
    const p=skin(angle,from+(to-from)*v+lift),rad=angle*Math.PI*2;
    p[0]+=.0012*Math.cos(rad);p[2]+=.0012*Math.sin(rad);
    return p;
   },{rows:5,cols:16,reverse:true});
  };
  if(upper){
   paint(.53,.59,2);paint(.65,.72,1);
   if(side<0)meridianVolume(a,'canvas',[
    [-.70*length,.063,-.061,.066,-.006*side],[-.64*length,.071,-.066,.072,-.003*side],
    [-.54*length,.073,-.073,.079,-.003*side],[-.51*length,.067,-.069,.077,-.003*side]
   ],{fold:.0012});
  }else{
   paint(.35,.421,1);paint(.493,.553,2);
   const cuff=meridianVolume(a,'canvas',[
    [-1.05*length,.042,-.041,.041],[-.96*length,.044,-.043,.045],
    [-.84*length,.048,-.047,.050],[-.72*length,.053,-.053,.054]
   ],{shape:.88,fold:.0019});
   for(const v of [.10,.24,.87]){
    const edge=Array.from({length:19},(_,i)=>cuff(i/18,v));
    meridianSeam(a,'gloveThread',edge,.0012);
   }
   meridianVolume(a,'armor',[
    [-1.00*length,.024,-.055,-.029],[-.94*length,.032,-.065,-.027],
    [-.78*length,.039,-.077,-.031],[-.68*length,.035,-.076,-.039],[-.63*length,.021,-.066,-.042]
   ],{shape:.67,offset:[side*.011,0,0],yaw:side*.33});
   for(const x of [-.025,.020])a('blackMetal',G.ss,.0036,.004,.0025,x,-.77*length,-.075);
   const cuffEdge=Array.from({length:12},(_,i)=>{
    const p=cuff(.49+i*.040,.29+i*.47/11);
    p[2]-=.0015;return p;
   });
   meridianSeam(a,'blackMetal',cuffEdge,.0022);
  }
 };
}
function meridianPelvis(a,rod,G){
 meridianVolume(a,'fabric',[
  [.795,.076,-.079,.061],[.846,.118,-.094,.077],[.919,.161,-.108,.102],
  [.979,.169,-.114,.110],[1.049,.155,-.095,.109]
 ],{shape:.84,fold:.0034});
 const belt=meridianVolume(a,'leather',[
  [.951,.168,-.117,.119],[.959,.173,-.121,.124],[.994,.168,-.117,.123],[1.002,.163,-.112,.121]
 ],{shape:.78});
 for(const y of [.18,.80])meridianSeam(a,'thread',Array.from({length:25},(_,i)=>belt(i/24,y)),.0017);
 for(const t of [.07,.17,.32,.43,.63,.78,.92]){
  const [x,,z]=belt(t,.47),angle=t*Math.PI*2;
  operatorBlock(a,'canvas',.019,.064,.008,x+.003*Math.cos(angle),.976,z+.003*Math.sin(angle),0,Math.PI*.5-angle);
 }
 const buckle=[[-.035,.962,.127],[-.035,.987,.129],[.021,.988,.131],[.021,.962,.128],[-.035,.962,.127]];
 meridianSeam(a,'blackMetal',buckle,.004);
 rod('blackMetal',-.033,.977,.131,.011,.976,.132,.003);
 for(let i=0;i<4;i++)a('seamShade',G.ss,.0028,.0028,.0015,.032+i*.013,.975,.125-i*.001);
 meridianPouch(a,.151,.936,-.075,.065,.098,.047,.18,1.85);
}
function meridianLeg(side,part){
 return (a,rod,G)=>{
  if(part==='leg'){
   const thigh=meridianVolume(a,'fabric',[
    [-.481,.052,-.060,.057],[-.425,.060,-.059,.070],[-.358,.067,-.065,.068],
    [-.281,.075,-.068,.076],[ -.188,.085,-.079,.084,side*.005],
    [-.090,.092,-.092,.081,side*.001],[.036,.080,-.085,.068,-side*.009]
   ],{shape:.90,fold:.0055});
   const outside=side>0?.025:.475;
   meridianSeam(a,'seamShade',Array.from({length:14},(_,i)=>{
    const p=thigh(outside,i/13);p[0]+=.0015*side;return p;
   }),.002);
   if(side>0){
    meridianPouch(a,side*.069,-.186,.039,.090,.180,.057,-side*.15,side*1.05);
   }else{
    const band=meridianVolume(a,'canvas',[
     [-.296,.078,-.072,.079],[-.285,.081,-.076,.082],[-.258,.084,-.077,.085],[-.25,.079,-.073,.080]
    ],{shape:.9});
    meridianSeam(a,'thread',Array.from({length:22},(_,i)=>band(i/21,.81)),.0016);
    meridianPouch(a,side*.046,-.118,.077,.061,.111,.028,-.14,-.42);
    a('blackMetal',G.ss,.011,.012,.003,side*.062,-.267,.079);
   }
  }else{
   meridianVolume(a,'fabric',[
    [-.351,.046,-.050,.047],[-.260,.052,-.055,.049],[-.163,.064,-.069,.058],
    [-.077,.069,-.071,.071],[-.005,.062,-.057,.072],[.058,.045,-.043,.052]
   ],{shape:.93,fold:.0058});
   const boot=meridianVolume(a,'bootLeather',[
    [-.465,.066,-.081,.179],[-.449,.074,-.084,.181],[-.425,.072,-.080,.171],
    [-.406,.066,-.075,.150],[-.375,.057,-.068,.101],[-.329,.055,-.057,.071],
    [-.272,.057,-.063,.057],[-.195,.064,-.068,.061],[-.160,.064,-.068,.060]
   ],{shape:.81,fold:.0023});
   meridianVolume(a,'sole',[
    [-.479,.069,-.084,.184],[-.476,.073,-.087,.188],[-.458,.076,-.088,.187],[-.449,.072,-.084,.181]
   ],{shape:.67});
   meridianVolume(a,'canvas',[
    [-.192,.063,-.067,.065],[-.177,.069,-.072,.067],[-.155,.070,-.072,.067],[-.144,.065,-.067,.060]
   ],{shape:.88,fold:.0013});
   for(const u of [.10,.39,.60,.90]){
    const points=Array.from({length:12},(_,i)=>{
     const p=boot(u,.06+i*.076);p[0]+=.002*Math.cos(u*Math.PI*2);p[2]+=.002*Math.sin(u*Math.PI*2);return p;
    });
    meridianSeam(a,'bootThread',points,.0014);
   }
   const kneepad=(u,v)=>{
    const t=u*2-1,y=-.157+.208*v+(.033-.047*v)*t*t;
    const w=.035+.026*Math.sin(v*Math.PI)+.004*v;
    return [w*t,y,.068+.036*Math.sin(v*Math.PI*.83)-.032*t*t+.007*Math.sin(v*9)*(1-t*t)];
   };
   meridianVolume(a,'canvas',[
    [-.105,.061,-.072,.075],[-.092,.071,-.077,.077],[-.070,.074,-.076,.083],[-.058,.070,-.074,.084]
   ],{shape:.84});
   meridianSurface(a,'armor',kneepad,{rows:18,cols:18});
   for(const u of [0,1])meridianSeam(a,'edge',Array.from({length:13},(_,i)=>kneepad(u,i/12)),.0021);
   meridianSeam(a,'seamShade',[kneepad(.18,.57),kneepad(.34,.52),kneepad(.66,.52),kneepad(.82,.57)],.0017);
   for(const u of [.16,.84]){
    const [x,y,z]=kneepad(u,.74);
    a('blackMetal',G.ss,.004,.004,.0024,x,y,z+.001);
   }
   for(let i=0;i<5;i++){
    const l=boot(.35,.21+i*.079),r=boot(.15,.27+i*.079);
    a('blackMetal',G.ss,.0038,.0032,.0028,l[0],l[1],l[2]+.002);
    a('blackMetal',G.ss,.0038,.0032,.0028,r[0],r[1],r[2]+.002);
    meridianSeam(a,'bootThread',[[l[0],l[1],l[2]+.003],[0,(l[1]+r[1])*.5,Math.max(l[2],r[2])+.014],[r[0],r[1],r[2]+.003]],.0019);
   }
   for(const s of [-1,1])for(let i=0;i<7;i++){
    const z=-.066+i*.035,x=s*(.066+.003*Math.sin(i*.5));
    a('sole',G.bx,.015,.012,.015,x,-.476,z,0,s*.20,s*.12);
   }
  }
 };
}

let meridianCamoTexture;
function meridianCamo(){
 if(meridianCamoTexture)return meridianCamoTexture;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=384;
 const ctx=canvas.getContext('2d'),palette=['#a09d90','#878479','#aead9f','#777b73','#b5b0a4'];
 ctx.fillStyle=palette[0];ctx.fillRect(0,0,384,384);
 for(let i=0;i<149;i++){
  const x=(i*71+i*i*3)%384,y=(i*31+i*i*2)%384,w=6*(2+i%6),h=4*(1+i%8);
  ctx.fillStyle=palette[i%palette.length];
  for(const dx of [0,-384])for(const dy of [0,-384]){
   ctx.fillRect(x+dx,y+dy,w,h);
   ctx.fillRect(x+6+dx,y-4+dy,Math.max(5,w-14),h+10);
  }
 }
 for(let i=0;i<15400;i++){
  ctx.fillStyle=i%2?'rgba(33,32,28,.10)':'rgba(217,211,185,.19)';
  ctx.fillRect((i*13.97+i*i*.203)%384,(i*27.9+i*i*.101)%384,1+i%3,1);
 }
 for(let row=0;row<384;row+=4){
  ctx.fillStyle='rgba(29,31,28,.075)';ctx.fillRect(0,row,384,1);
 }
 const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(3.5,2.2);map.anisotropy=4;
 return meridianCamoTexture=map;
}

function operatorTorso(id){
 if(id==='keywarden')return keywardenTorso;
 if(id==='meridian')return meridianTorso;
 return (a,rod,G)=>{
  const gear=operatorEquipment[id],plate=gear.plate,bodyWidth=gear.heavy?1.09:gear.low?.93:1;
  const plated=!['crosswind','surveyor','lantern','northstarSanta'].includes(id);
  operatorPanel(a,'fabric',[
   [-.072,.282,-.075,.087,.042],[-.026,.318,-.105,.095,.052],[.109,.305,-.109,.109,.062],
   [.23,.322,-.123,.131,.068],[.396,.404,-.126,.144,.079],[.492,.444,-.110,.126,.079],
   [.535,.366,-.091,.100,.071],[.572,.22,-.068,.077,.052]
  ].map(([y,w,b,f,r])=>[y,w*bodyWidth,b,f,r]));
  // Short overlapping shoulder fabric prevents gaps at the ragdoll and aim extremes.
  for(const side of [-1,1])operatorPanel(a,'fabric',[
   [-.067,.082,-.067,.068,.037],[.005,.148,-.071,.077,.054],[.058,.127,-.059,.068,.048]
  ],[side*.218,.465,-.004],-side*.42);
  operatorPanel(a,'stitch',[
   [.525,.175,-.075,.098,.033],[.557,.176,-.081,.091,.032],[.606,.133,-.069,.073,.031],[.642,.114,-.060,.061,.027]
  ]);
  operatorPanel(a,'fabric',[[.59,.113,-.047,.064,.026],[.677,.099,-.041,.055,.024],[.704,.103,-.046,.056,.022]]);
  if(id==='northstarSanta'){
   operatorPanel(a,'holidayWool',[
    [-.054,.307,-.089,.095,.036],[-.023,.333,-.108,.108,.043],[.017,.310,-.109,.113,.042]
   ]);
   operatorPanel(a,'holidayWool',[
    [.516,.19,-.083,.104,.030],[.556,.193,-.084,.105,.038],[.605,.154,-.067,.080,.039]
   ]);
   operatorBlock(a,'stitch',.30,.066,.055,0,.071,.110);
   operatorBlock(a,'trim',.083,.060,.032,0,.071,.143);
   operatorBlock(a,'stitch',.060,.033,.010,0,.071,.163);
   operatorPanel(a,'holidayWool',[
    [.153,.034,.101,.127,.013],[.241,.043,.113,.137,.017],[.367,.049,.141,.151,.014],[.516,.055,.103,.132,.013]
   ],[.032,0,.021],0,0,-.05);
   for(const side of [-1,1]){
    operatorBlock(a,'holidayPine',.086,.023,.019,side*.13,.465,.149,0,0,side*.46);
    a('trim',G.ss,.011,.011,.009,side*.112,.471,.163);
   }
  }else if(id==='snowpatrol'){
   operatorPanel(a,'holidayWool',[[.492,.183,-.081,.109,.037],[.545,.204,-.092,.098,.042],[.591,.157,-.077,.082,.038]]);
  }
  if(plated)operatorPanel(a,'stitch',[
   [.119,plate*.81,-.132,.15,.043],[.182,plate*1.04,-.143,.173,.049],
   [.432,plate*1.08,-.144,.174,.055],[.497,plate*.77,-.10,.115,.045]
  ]);
  if(plated)operatorPanel(a,'armor',[
   [.223,plate*.88,.119,.169,.024],[.269,plate,.129,.196,.034],[.424,plate*.89,.126,.188,.031],
   [.478,plate*.58,.112,.149,.025]
  ]);
  for(const side of [-1,1]){
   rod('stitch',side*plate*.43,.352,.145,side*.139,.509,.039,.022);
   rod('stitch',side*.144,.511,.038,side*.124,.424,-.135,.023);
   operatorBlock(a,'trim',.024,.049,.016,side*.143,.437,.151,-.29,0,side*.12);
   operatorBlock(a,'stitch',.113,.030,.022,side*.139,.174,.121,0,side*-.63,0);
  }
  for(let i=0;i<gear.pockets;i++){
   const x=(i-(gear.pockets-1)/2)*.092+(id==='crosswind'?.06:0),z=(plated?.192:.152)-Math.abs(x)*.1;
   const y=plated?.211:.176;
   const height=gear.heavy?.149:.123;
   operatorBlock(a,'stitch',.072,height+.018,.080,x,y,z,-.085,0,.018*x);
   operatorBlock(a,'fabric',.071,height,.063,x,y+.003,z+.02,-.085,0,0);
   operatorBlock(a,'armor',.072,.028,.067,x,y+.018+height*.43,z+.023,-.11,0,0);
   operatorBlock(a,'trim',.012,.021,.009,x,y+.012+height*.25,z+.057,0,0,0);
  }
  // Carrier webbing, medical pouch, harness fasteners and back equipment.
  if(plated)for(let i=0;i<4;i++)operatorBlock(a,'stitch',.20,.007,.008,0,.294+i*.026,.192,0,0,0);
  operatorPanel(a,'armor',[
   [.188,.20,-.211,-.098,.035],[.232,gear.pack?.282:.243,-.239,-.117,.038],
   [.405,gear.pack?.286:.249,-.235,-.111,.045],[.475,.17,-.205,-.099,.033]
  ]);
  for(const side of [-1,1])rod('stitch',side*.09,.244,-.239,side*.098,.413,-.236,.011);
  if(gear.radio){
   operatorBlock(a,'stitch',.069,.142,.047,-.136,.361,-.174,-.1,0,0);
   operatorBlock(a,'armor',.046,.108,.061,-.136,.373,-.190,-.1,0,0);
   rod('stitch',-.16,.418,-.185,-.19,.694,-.169,.006);
   rod('stitch',-.135,.382,-.197,-.15,.508,-.086,.005);
  }
  if(gear.badge){
   const ring=new THREE.TorusGeometry(.044,.004,7,20);
   a('trim',ring,1,1,1,-.085,.428,.184,0,0,-.14);
   rod('trim',-.085,.426,.189,-.078,.452,.189,.003);
   rod('trim',-.085,.426,.189,-.105,.417,.189,.003);
  }else{
   operatorBlock(a,'trim',.059,.021,.006,-.096,.43,.181,0,0,-.04);
   operatorBlock(a,'stitch',.038,.006,.007,-.102,.43,.184,0,0,-.04);
  }
  operatorFieldKit(id,a,rod,G);
 };
}

function operatorFieldKit(id,a,rod,G){
 const block=(mat,w,h,d,x,y,z,rx=0,ry=0,rz=0)=>operatorBlock(a,mat,w,h,d,x,y,z,rx,ry,rz);
 switch(id){
 case 'breaker':
  operatorPanel(a,'armor',[[.055,.235,.116,.182,.021],[.110,.315,.128,.205,.033],[.197,.350,.129,.204,.034],[.233,.323,.134,.201,.034]]);
  for(const side of [-1,1]){
   block('armor',.052,.211,.118,side*.169,.334,-.057,0,-side*.12,-side*.12);
   block('trim',.034,.137,.018,side*.176,.377,.150,-.16,side*.22,-side*.17);
  }
  break;
 case 'peregrine':
  rod('trim',-.168,.092,-.030,.095,.552,.099,.013);
  block('armor',.051,.080,.044,.129,.310,.194,0,-.20,.53);
  block('stitch',.146,.181,.062,.060,.326,-.243,.10,.13,-.09);
  break;
 case 'lantern':
  rod('stitch',0,.113,.139,0,.509,.097,.006);
  for(const side of [-1,1])operatorPanel(a,'armor',[[.247,.073,.106,.152,.016],[.340,.112,.104,.159,.021],
   [.404,.102,.077,.137,.019],[.464,.063,.062,.112,.015]], [side*.104,0,0],side*.13,0,side*.18);
  for(const side of [-1,1]){
   a('armor',G.cy,.046,.297,.047,side*.102,.322,-.240,.12,0,-side*.084);
   for(const y of [.23,.42])a('stitch',G.cy,.050,.023,.050,side*.105,y,-.252,.1,0,-side*.08);
   rod('trim',side*.102,.466,-.235,side*.164,.505,-.033,.017);
   rod('stitch',side*.164,.505,-.033,side*.118,.59,.074,.012);
  }
  break;
 case 'surveyor':
  captainTMantle(a,rod,G);
  break;
 case 'crosswind':
  operatorPanel(a,'fabric',[[.145,.073,.168,.217,.016],[.159,.099,.169,.222,.023],
   [.348,.095,.151,.210,.017],[.452,.080,.121,.166,.017]], [0,.027,.008],-.39);
  block('stitch',.097,.054,.048,.091,.347,.209,-.12,0,-.39);
  break;
 case 'machinist':
  block('stitch',.230,.259,.104,0,.356,-.239,.06,0,0);
  for(let i=0;i<7;i++)block('armor',.180,.012,.038,0,.254+i*.030,-.301,.06,0,0);
  block('trim',.110,.055,.028,.096,.396,.161,-.17,.24,-.16);
  rod('stitch',.108,.397,.168,.208,.531,-.028,.010);
  break;
 case 'bellwatch':
  a('armor',G.cy,.060,.021,.060,0,.397,.196,Math.PI/2);
  a('trim',G.cy,.047,.010,.047,0,.397,.209,Math.PI/2);
  a('stitch',G.cy,.039,.012,.039,0,.397,.216,Math.PI/2);
  rod('trim',0,.397,.226,-.016,.410,.226,.003);
  rod('trim',0,.397,.226,.021,.385,.226,.003);
  break;
 case 'estatewarden':
  for(const side of [-1,1])operatorPanel(a,'fabric',[
   [-.218,.115,-.236,-.160,.022],[-.136,.140,-.230,-.149,.027],[.027,.125,-.213,-.135,.027],[.117,.113,-.211,-.137,.030]
  ],[side*.073,0,0],side*.21);
  rod('trim',-.114,.543,.046,-.194,.277,-.131,.009);
  rod('trim',.140,.543,.066,.176,.31,-.118,.009);
  break;
 }
}

// Folded boughs have two faces and a raised central ridge.
let captainTBoughGeometry;
function captainTBough(a,mat,w,h,d,x,y,z,angle=0,tilt=0){
 if(!captainTBoughGeometry){
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute([
   0,.10,-.46, -.50,-.23,.18, -.31,-.54,.34, -.04,-.82,.62,
   .20,-.58,.39, .49,-.31,.16, -.06,-.34,.52, 0,-.25,-.20
  ],3));
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute([
   .5,1, 0,.52, .22,.30, .5,0, .74,.30, 1,.52, .5,.50, .5,.52
  ],2));
  mesh.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6,0,7,1,1,7,2,2,7,3,3,7,4,4,7,5,5,7,0]);
  captainTBoughGeometry=mesh.toNonIndexed();captainTBoughGeometry.computeVertexNormals();
 }
 a(mat,captainTBoughGeometry,w,h,d,x,y,z,0,angle,tilt);
}
function captainTTier(a,{x=0,y,z=0,rx,rz,width,length,count,phase=0,open=false}){
 for(let i=0;i<count;i++){
  const angle=(i+phase)/count*Math.PI*2;
  if(open&&Math.cos(angle)>.53)continue;
  const scale=1+(i%3-1)*.13;
  const mat=(i%4===2?'boughFrost':i%2?'boughLight':'boughDark');
  captainTBough(a,mat,width*scale,length*scale,width*.78,x+Math.sin(angle)*rx,y,z+Math.cos(angle)*rz,angle,Math.sin(i*2)*.16);
 }
}
function captainTHead(a,rod,G){
 operatorPanel(a,'skin',[
  [.016,.087,-.051,.071,.024],[.05,.141,-.074,.103,.034],
  [.13,.172,-.084,.109,.042],[.196,.161,-.082,.095,.042],[.23,.102,-.058,.058,.027]
 ]);
 operatorPanel(a,'fabric',[
  [.024,.180,-.111,.028,.04],[.12,.210,-.124,.052,.052],
  [.20,.209,-.120,.115,.055],[.27,.151,-.098,.081,.045],[.332,.079,-.074,.021,.027]
 ]);
 operatorPanel(a,'wool',[
  [-.012,.121,-.046,.112,.026],[.006,.162,-.065,.128,.031],[.036,.158,-.064,.117,.029]
 ]);
 for(const side of [-1,1]){
  a('faceShadow',G.ss,.012,.018,.014,side*.079,.126,.096);
  a('skin',G.ss,.021,.025,.016,side*.052,.093,.105);
  a('eyeWhite',G.ss,.018,.009,.0055,side*.036,.139,.109,0,0,side*.10);
  a('faceShadow',G.ss,.007,.008,.004,side*.035,.139,.114);
  rod('faceShadow',side*.017,.154,.109,side*.058,.161,.104,.0048);
  a('faceShadow',G.ss,.029,.010,.010,side*.021,.084,.116,0,0,side*.29);
 }
 a('skin',G.ss,.014,.024,.019,0,.119,.109,-.24);
 a('skin',G.ss,.015,.011,.016,0,.105,.124);
 a('faceShadow',G.ss,.022,.003,.005,0,.067,.110);
 captainTTier(a,{y:.210,rx:.098,rz:.106,width:.095,length:.165,count:10,open:true});
 captainTTier(a,{y:.292,z:-.028,rx:.079,rz:.080,width:.086,length:.137,count:8,phase:.48});
 captainTTier(a,{x:-.023,y:.359,z:-.045,rx:.044,rz:.057,width:.073,length:.138,count:7});
 captainTTier(a,{x:-.044,y:.403,z:-.061,rx:.024,rz:.033,width:.059,length:.108,count:6,phase:.5});
 rod('trim',-.044,.375,-.061,-.059,.424,-.080,.012);
 const beacon=new THREE.OctahedronGeometry(1);
 a('trim',beacon,.022,.031,.020,-.059,.426,-.080);
 a('iceLight',beacon,.020,.027,.020,-.059,.449,-.080,0,Math.PI/4);
}
function captainTMantle(a,rod,G){
 // Offset each row so the boughs cover the seams of the one below.
 captainTTier(a,{y:.570,rx:.125,rz:.123,width:.105,length:.177,count:12,phase:.3});
 captainTTier(a,{y:.467,rx:.200,rz:.161,width:.133,length:.227,count:15,phase:.7});
 captainTTier(a,{y:.345,rx:.230,rz:.179,width:.149,length:.232,count:16,phase:.2});
 captainTTier(a,{y:.217,rx:.235,rz:.163,width:.153,length:.242,count:16,phase:.7});
 captainTTier(a,{y:.102,rx:.204,rz:.144,width:.132,length:.199,count:15,phase:.28});
 for(const side of [-1,1]){
  captainTBough(a,'boughDark',.146,.259,.104,side*.201,.391,.108,side*.86,side*.15);
  captainTBough(a,'boughLight',.120,.203,.097,side*.218,.480,.099,side*.89,side*.25);
 }
 // Copper wire and small faceted lanterns sewn to the outer edges.
 const cord=[[-.226,.418,.182],[-.134,.287,.251],[-.034,.267,.257],[.068,.292,.260],[.185,.362,.236],[.229,.403,.187]];
 for(let i=1;i<cord.length;i++)rod('trim',...cord[i-1],...cord[i],.004);
 const lamp=new THREE.OctahedronGeometry(1);
 for(const [i,[x,y,z]] of cord.entries()){
  rod('stitch',x,y,z,x,y-.018,z+.002,.005);
  a(i%3===1?'iceLight':'amberLight',lamp,.013,.019,.012,x,y-.026,z+.002,0,.4,i%2?.31:-.17);
 }
 operatorBlock(a,'trim',.069,.058,.024,0,.382,.239,0,0,-.1);
 operatorBlock(a,'stitch',.045,.036,.026,0,.382,.249,0,0,-.1);
 rod('wool',-.013,.393,.265,.014,.393,.265,.0028);
 rod('wool',0,.393,.265,0,.371,.265,.0028);
}

function operatorHead(id){
 if(id==='surveyor')return captainTHead;
 if(id==='keywarden')return keywardenHead;
 if(id==='meridian')return meridianHead;
 return (a,rod,G)=>{
  const {helmet,filter,heavy,low}=operatorEquipment[id];
  operatorPanel(a,'skin',[
   [.011,.087,-.052,.066,.024],[.043,.138,-.072,.093,.030],[.075,.169,-.078,.109,.043],
   [.121,.173,-.09,.106,.045],[.165,.171,-.093,.101,.044],[.211,.155,-.079,.077,.042],[.228,.101,-.058,.057,.032]
  ]);
  operatorPanel(a,'stitch',[
   [.006,.093,-.051,.071,.022],[.037,.143,-.076,.100,.034],[.087,.182,-.091,.118,.044],
   [.122,.170,-.082,.109,.034]
  ]);
  if(helmet==='hood'){
   operatorPanel(a,'fabric',[
    [.043,.205,-.103,.048,.048],[.121,.213,-.114,.072,.055],[.18,.221,-.116,.100,.057],
    [.224,.201,-.108,.091,.058],[.268,.153,-.082,.069,.050],[.284,.084,-.047,.041,.027]
   ]);
   for(const side of [-1,1])rod('stitch',side*.09,.072,.060,side*.087,.212,.079,.009);
  }else{
   const width=heavy?.255:low?.213:.233,top=helmet==='bell'?.292:.269;
   operatorPanel(a,'armor',[
    [.108,width*.82,-.107,.055,.042],[.137,width,-.129,.106,.058],[.174,width*.98,-.133,.125,.060],
    [.211,width*.92,-.124,.102,.059],[top-.017,width*.76,-.101,.079,.056],[top,width*.51,-.069,.046,.038]
   ]);
   for(const side of [-1,1]){
    operatorBlock(a,'stitch',.025,.104,.086,side*width*.445,.113,-.047,.19,0,0);
    operatorBlock(a,'armor',.016,.074,.071,side*width*.505,.114,-.049,.19,0,0);
    rod('stitch',side*.102,.13,-.013,side*.078,.037,.052,.007);
    for(const dy of [-.012,.014])operatorBlock(a,'trim',.008,.007,.033,side*width*.544,.115+dy,-.046,.16,0,0);
   }
   if(helmet==='recon'||helmet==='service')rod('stitch',-.091,.159,-.068,-.132,.324,-.088,.005);
  }
  if(id==='northstarSanta'){
   operatorPanel(a,'holidayWool',[
    [.184,.210,-.117,.113,.055],[.203,.237,-.128,.120,.060],[.233,.227,-.118,.116,.057]
   ]);
   // The cap folds to one side and back so the pom shows from front and rear.
   for(const [x,y,z,s] of [[0,.249,-.015,.108],[.029,.295,-.032,.084],[.075,.327,-.056,.057],[.113,.316,-.075,.033]]){
    a('fabric',G.ss,s,s*.82,s,x,y,z);
   }
   a('holidayWool',G.ss,.032,.030,.031,.144,.301,-.082);
   for(const [x,y,z,w] of [[-.045,.064,.103,.039],[.045,.064,.103,.039],[0,.036,.107,.067],[.007,.011,.108,.051],[-.007,-.012,.10,.035]]){
    a('holidayWool',G.ss,w,.030,.038,x,y,z);
   }
  }else if(id==='snowpatrol'){
   operatorPanel(a,'holidayWool',[[.188,.209,-.113,.095,.044],[.203,.225,-.114,.101,.048],[.219,.205,-.102,.100,.045]]);
  }
  if(filter||helmet==='assault'){
   operatorPanel(a,'armor',[[.016,.092,.071,.107,.018],[.045,.161,.070,.131,.032],[.096,.164,.069,.126,.034],[.124,.127,.082,.111,.024]]);
   for(const side of [-1,1]){
    if(filter){
     a('stitch',G.cy,.032,.042,.032,side*.056,.060,.118,Math.PI/2,side*.34);
     a('trim',G.cy,.026,.010,.026,side*.061,.060,.140,Math.PI/2,side*.34);
    }else for(let i=0;i<3;i++)operatorBlock(a,'stitch',.025,.005,.009,side*.049,.047+i*.012,.129,0,side*.34,0);
   }
  }
  const visorY=.138;
  for(const side of [-1,1]){
   operatorPanel(a,'stitch',[
    [-.025,.061,-.006,.018,.010],[-.014,.077,-.010,.026,.015],[.011,.080,-.012,.028,.015],[.024,.064,-.007,.019,.010]
   ],[side*.041,visorY,.108],-side*.065,0,side*.18);
   operatorPanel(a,'optic',[
    [-.011,.057,.014,.023,.009],[-.006,.068,.015,.029,.010],[.011,.066,.012,.027,.010],[.015,.054,.012,.023,.009]
   ],[side*.041,visorY+.001,.114],-side*.065,0,side*.18);
  }
  operatorBlock(a,'stitch',.025,.013,.016,0,visorY+.006,.127);
  if(helmet==='service'){
   const glass=new THREE.SphereGeometry(.03,14,8);
   a('stitch',G.cy,.037,.031,.037,-.050,.142,.151,Math.PI/2);
   a('optic',glass,1,.69,.22,-.050,.142,.171);
  }
  if(helmet==='bell'){
   operatorPanel(a,'trim',[[.216,.124,.067,.103,.016],[.224,.167,.061,.110,.023],[.235,.141,.060,.099,.021]]);
   for(const side of [-1,1])rod('trim',side*.069,.225,.068,side*.086,.208,-.093,.004);
  }
  if(helmet==='patrol'||helmet==='service')rod('stitch',.108,.094,-.014,.036,.053,.122,.0045);
 };
}

function operatorPelvis(a,rod,G){
 operatorPanel(a,'fabric',[
  [.801,.169,-.067,.074,.039],[.859,.228,-.088,.082,.052],[.929,.307,-.113,.100,.059],
  [.996,.314,-.107,.105,.056],[1.049,.279,-.089,.090,.047]
 ]);
 operatorPanel(a,'stitch',[[.938,.285,-.111,.108,.046],[.951,.325,-.117,.112,.05],[1.003,.321,-.114,.115,.05],[1.014,.290,-.095,.101,.046]]);
 operatorBlock(a,'armor',.057,.043,.019,.004,.975,.116);
 operatorBlock(a,'trim',.027,.015,.006,.004,.975,.130);
 for(const side of [-1,1]){
  operatorBlock(a,'armor',.077,.098,.078,side*.153,.932,-.013,0,side*.16,side*.11);
  operatorBlock(a,'stitch',.069,.071,.084,side*.089,.924,-.094,0,0,side*.06);
 }
}

const operatorLimbProfiles={
 arm:[[.07,.060,-.049,.055],[.015,.145,-.073,.079],[-.18,.155,-.076,.087],[-.44,.137,-.071,.071],[-.72,.119,-.066,.062],[-.94,.108,-.050,.053],[-1.045,.097,-.048,.045]],
 forearm:[[.06,.089,-.044,.037],[-.05,.123,-.059,.062],[-.23,.131,-.059,.062],[-.46,.122,-.054,.054],[-.72,.102,-.048,.047],[-.94,.085,-.041,.045],[-1.035,.079,-.039,.039]],
 leg:[[.03,.137,-.062,.071],[-.12,.169,-.090,.086],[-.38,.154,-.078,.081],[-.64,.141,-.062,.070],[-.90,.116,-.058,.074],[-1.04,.106,-.050,.062]],
 shin:[[.06,.099,-.053,.071],[-.025,.115,-.063,.081],[-.29,.126,-.068,.070],[-.51,.112,-.057,.054],[-.82,.095,-.050,.063],[-.98,.094,-.053,.073]]
};
const operatorSectionLengths={arm:.36,forearm:.36,leg:.46,shin:.46};
function operatorGear(id,side,part,length=operatorSectionLengths[part]){
 if(id==='keywarden')return keywardenLimb(side,part,length);
 if(id==='meridian')return part==='arm'||part==='forearm'?meridianBaredArm(side,part,length):meridianLeg(side,part);
 const kit=operatorEquipment[id],scale=length/operatorSectionLengths[part],width=kit.heavy?1.07:kit.low?.95:1;
 return (a,rod,G)=>{
  const cloth=id==='northstarSanta'&&(part==='shin'||part==='leg')?'holidayLeather':'fabric';
  operatorPanel(a,cloth,operatorLimbProfiles[part].map(([y,w,b,f])=>[y*length,w*width,b*width,f*width,Math.min(w*.29,.039)]).reverse());
  const y=part==='arm'?-.072*scale:part==='forearm'?-.205*scale:part==='leg'?-.228:-.04;
  const pad=(w,h,d,x,y,z,roll=0)=>operatorBlock(a,'armor',w*width,h,d,x,y,z,0,0,roll);
  if(part==='arm'){
   if(!kit.soft){
    operatorPanel(a,'armor',[[-.096,.081,.034,.086,.022],[-.062,.115,.04,.105,.029],[.011,.123,.04,.113,.036],[.041,.088,.046,.090,.026]], [side*.028,y+.038,0],side*.125);
   }
   if(id==='surveyor'&&scale===1){
    captainTTier(a,{x:side*.013,y:.002,rx:.050,rz:.053,width:.081,length:.164,count:7,phase:.52});
    captainTTier(a,{x:side*.018,y:-.104,rx:.053,rz:.058,width:.090,length:.176,count:7});
   }
   if(id!=='surveyor'){
    operatorBlock(a,'stitch',.075,.046,.009,side*.023,y-.04,.092,0,0,side*.12);
    operatorBlock(a,'trim',.046,.013,.010,side*.022,y-.038,.099,0,0,side*.12);
   }
   if(kit.heavy)for(const dy of [-.030,.044])pad(.107,.053,.023,side*.045,y+dy,.091,side*.10);
  }else if(part==='forearm'){
   operatorPanel(a,'stitch',[[-1.035*length,.083,-.047,.047,.022],[-.918*length,.096,-.049,.049,.023],[-.86*length,.097,-.045,.048,.023]]);
   if(!kit.soft)pad(id==='machinist'?.11:.090,.141*scale,.028,side*.021,y,-.063,-side*.085);
   else operatorBlock(a,'stitch',.054,.101*scale,.008,side*.024,y,-.059,0,0,side*.10);
   if(kit.heavy||kit.radio)operatorBlock(a,'trim',.020,.074*scale,.010,side*.014,y,-.083,0,0,side*.11);
   if(id==='surveyor'){
    if(scale===1){
     captainTTier(a,{y:.005,rx:.044,rz:.049,width:.073,length:.136,count:7,phase:.54});
     captainTTier(a,{y:-.097,rx:.045,rz:.048,width:.072,length:.135,count:7,phase:.13});
    }
    const cuff=-.881*length;
    operatorPanel(a,'wool',[[cuff-.015,.098,-.049,.050,.024],[cuff+.012,.101,-.050,.051,.024]]);
    operatorBlock(a,'trim',.036,.031,.014,side*.016,cuff+.044,-.056,0,0,side*.12);
   }
   if(id==='machinist')for(let i=0;i<4;i++)pad(.068,.011,.027,side*.011,y+(.037-i*.022)*scale,-.085,side*.11);
   if(id==='northstarSanta'||id==='snowpatrol'){
    const cuff=-length*.885;
    operatorPanel(a,'holidayWool',[[cuff-.025,.098,-.050,.053,.024],[cuff+.020,.101,-.052,.052,.027]]);
   }
   for(const yy of [-.092,.096])rod('stitch',-.032,y+yy*scale,-.057,.046,y+yy*scale,-.05,.004);
  }else if(part==='leg'){
   operatorBlock(a,'stitch',.069,.133,.019,side*.046,y,.078,0,side*.28,-side*.16);
   if(!kit.low)pad(kit.heavy?.105:.079,.154,.030,side*.051,y+.026,.089,side*.16);
   if(id==='surveyor'){
    captainTTier(a,{x:side*.014,y:.005,rx:.080,rz:.073,width:.106,length:.212,count:8,phase:.58});
    captainTTier(a,{x:side*.012,y:-.110,rx:.076,rz:.074,width:.103,length:.201,count:8});
    captainTTier(a,{x:side*.010,y:-.235,rx:.061,rz:.069,width:.096,length:.200,count:8,phase:.45});
    captainTTier(a,{y:-.342,rx:.053,rz:.057,width:.076,length:.135,count:7,phase:.13});
    a('amberLight',G.ss,.016,.021,.015,side*.049,-.166,.126);
   }
   rod('stitch',side*.074,.005,.043,side*.059,-.395,.048,.003);
  }else{
   if(id==='surveyor'){
    captainTTier(a,{y:.025,rx:.057,rz:.065,width:.088,length:.154,count:7});
    captainTTier(a,{y:-.085,rx:.060,rz:.060,width:.082,length:.153,count:7,phase:.43});
    captainTTier(a,{y:-.187,rx:.051,rz:.054,width:.076,length:.140,count:7});
   }else{
    pad(.120,.116,.039,0,y,.085,0);
    operatorBlock(a,'stitch',.090,.028,.015,0,y-.064,.089);
   }
   operatorPanel(a,'stitch',[
    [-.475,.110,-.071,.173,.033],[-.454,.129,-.075,.195,.038],[-.411,.126,-.072,.185,.040],
    [-.370,.105,-.064,.119,.035],[-.305,.097,-.056,.066,.027]
   ]);
   operatorBlock(a,'stitch',.132,.025,.266,0,-.471,.060);
   for(const yy of [-.410,-.390,-.366])rod('trim',-.034,yy,.109,.032,yy+.004,.108,.0032);
  }
 };
}

let operatorKeyGeometry;
function operatorKey(a,material,x,y,z,sx,sy,sz,roll=0,yaw=0,pitch=0){
 operatorKeyGeometry??=jupiterKeyMesh(0xffca57,0x452c11).geometry;
 a(material,operatorKeyGeometry,sx,sy,sz,x,y,z,pitch,yaw,roll);
}
function keywardenTorso(a){
 for(const side of [-1,1]){
  operatorKey(a,'armor',side*.125,.263,.009,.246,.278,.63,-side*.38,side*.23);
  operatorKey(a,'fabric',side*.129,.276,-.078,.210,.254,.35,side*.58,Math.PI-side*.32);
  operatorKey(a,'trim',side*.206,.476,.038,.161,.135,.48,side*1.02,side*.34);
  operatorKey(a,'stitch',side*.041,.504,-.014,.109,.130,.56,-side*.4,side*.56);
 }
 operatorKey(a,'trim',0,.265,.087,.333,.299,.48,0);
 operatorKey(a,'fabric',0,.265,-.105,.277,.250,.34,.25,Math.PI);
 operatorKey(a,'armor',0,.493,.090,.212,.169,.35,Math.PI*.5);
 operatorKey(a,'trim',0,.576,.015,.102,.116,.59,0,0,.14);
}
function keywardenHead(a){
 operatorKey(a,'trim',0,.137,.044,.273,.173,.67,0,0,-.11);
 operatorKey(a,'armor',0,.161,-.054,.251,.163,.59,.14,Math.PI,-.14);
 for(const side of [-1,1]){
  operatorKey(a,'fabric',side*.087,.135,-.003,.087,.161,.45,-side*.21,side*.83);
  operatorKey(a,'armor',side*.061,.207,.112,.081,.074,.22,side*1.23,side*.18);
  operatorKey(a,'optic',side*.038,.219,.135,.066,.039,.23,side*1.34,side*.12);
 }
 operatorKey(a,'armor',0,.018,.093,.141,.063,.33,Math.PI*.5);
}
function keywardenHip(a){
 for(const side of [-1,1]){
  operatorKey(a,'armor',side*.081,.931,-.010,.184,.121,.62,side*.59,side*.55);
  operatorKey(a,'trim',side*.066,.972,.068,.136,.079,.41,side*1.24);
  operatorKey(a,'fabric',side*.085,.961,-.071,.105,.10,.45,side*.5,Math.PI-side*.42);
 }
 operatorKey(a,'trim',0,.931,.088,.109,.079,.32,.15);
}
function keywardenLimb(side,part,length){
 const joint=part==='arm'||part==='leg',shin=part==='shin',size=shin||part==='leg'?1.12:1;
 return a=>{
  operatorKey(a,'armor',0,-length*.425,0,.159*size,length*.321,.52,.09*side,.21*side);
  operatorKey(a,'trim',side*.034,-length*.47,.057,.166*size,length*.32,.24,-side*.18,side*.12);
  operatorKey(a,'fabric',-side*.019,-length*.60,-.046,.139*size,length*.27,.35,side*.21,Math.PI-side*.33);
  operatorKey(a,joint?'trim':'armor',side*.026,-length*.12,.028,.160*size,length*.19,.46,side*.66,side*.72);
  operatorKey(a,'stitch',0,-length*.83,.010,.112*size,length*.17,.45,-side*.38,side*.58);
  if(shin)for(const offset of [-.034,.034]){
   operatorKey(a,'trim',offset,-length+.019,.075,.119,.143,.36,side*.07,side*.09,-Math.PI/2);
  }
 };
}
function keywardenHand(side){
 return a=>{
  operatorKey(a,'armor',0,-.058,0,.118,.058,.33,Math.PI,.2);
  operatorKey(a,'trim',0,-.067,-.025,.126,.054,.25,Math.PI,Math.PI);
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.021;
   operatorKey(a,i%2===0?'armor':'trim',x,-.117,.023,.052,.044-.004*Math.abs(i-1),.28,.10*(i-1.5),0,.69);
   operatorKey(a,'fabric',x,-.130,.056,.039,.028,.21,.10*(i-1.5),0,1.30);
  }
  operatorKey(a,'trim',-side*.043,-.065,.039,.064,.051,.34,side*.62,side*.26,.56);
 };
}

function operatorFinger(path){
 const vertices=[],texels=[],faces=[],sides=10;
 for(let row=0;row<path.length;row++){
  const [x,y,z,r]=path[row],before=path[Math.max(0,row-1)],after=path[Math.min(path.length-1,row+1)];
  const tangent=V(after[0]-before[0],after[1]-before[1],after[2]-before[2]).normalize();
  const right=V(1,0,0).addScaledVector(tangent,-tangent.x).normalize(),up=right.clone().cross(tangent);
  for(let col=0;col<sides;col++){
   const angle=col*Math.PI*2/sides,point=V(x,y,z).addScaledVector(right,Math.cos(angle)*r).addScaledVector(up,Math.sin(angle)*r*.81);
   vertices.push(point.x,point.y,point.z);texels.push(col/sides,row/(path.length-1));
   if(row<path.length-1){
    const left=row*sides+col,next=row*sides+(col+1)%sides;
    faces.push(left,left+sides,next,next,left+sides,next+sides);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(texels,2));
 geometry.setIndex(faces);geometry.computeVertexNormals();
 return geometry;
}

function operatorGlove(side,trigger,fingerless){
 return (a,rod)=>{
  operatorPanel(a,'palm',[
   [-.110,.075,-.025,.029,.022],[-.097,.087,-.032,.032,.028],[-.069,.094,-.033,.032,.032],
   [-.045,.086,-.031,.031,.028],[-.019,.066,-.031,.025,.023],[.014,.071,-.026,.023,.021]
  ]);
  operatorPanel(a,'trim',[
   [-.096,.072,-.040,-.026,.007],[-.084,.078,-.044,-.029,.009],
   [-.058,.067,-.043,-.030,.009],[-.037,.054,-.033,-.026,.006]
  ]);
  operatorPanel(a,'stitch',[[-.026,.071,-.030,.028,.024],[-.017,.076,-.032,.031,.024],[.012,.075,-.029,.027,.023]]);
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.0217,tip=[.001,.0,.011,.022][i],r=[.011,.012,.011,.009][i];
   const index=trigger&&((side>0&&i===0)||(side<0&&i===3));
   const path=[
    [x,-.087,-.009,r*.84],[x,-.102,-.007,r*1.04],[x*1.057,-.124+tip*.24,-.004,r],
    [x*1.07,-.149+tip*.5,index?.004:.014,r*.93],[x*1.09,-.155+tip*.64,index?.020:.040,r*.85],
    [x*1.1,-.145+tip*.77,index?.041:.057,r*.77],[x*1.1,-.131+tip*.82,index?.055:.062,r*.57],
    [x*1.1,-.127+tip*.82,index?.057:.061,.001]
   ];
   a('palm',operatorFinger(fingerless?path.slice(0,5):path),1,1,1,0,0,0);
   if(fingerless)a('finger',operatorFinger(path.slice(4)),1,1,1,0,0,0);
   rod('stitch',x-r*.62,-.115+tip*.25,-.014,x+r*.62,-.115+tip*.25,-.014,.0014);
  }
  const x=-side*.040;
  const thumb=[[x*.63,-.052,.008,.008],[x*.91,-.065,.013,.016],[x*1.17,-.076,.027,.013],
   [x*1.12,-.087,.045,.011],[x*.94,-.098,.053,.010],[x*.71,-.103,.056,.007],[x*.58,-.104,.055,.001]];
  a('palm',operatorFinger(fingerless?thumb.slice(0,4):thumb),1,1,1,0,0,0);
  if(fingerless)a('finger',operatorFinger(thumb.slice(3)),1,1,1,0,0,0);
  for(const x of [-.026,.026])rod('stitch',x,-.041,-.031,x*.87,-.090,-.038,.0015);
 };
}

function meridianGlove(side,trigger,M){
 const model=new THREE.Group(),build=operatorGlove(side,trigger,true);
 HV.put(model,'warpaint-glove-'+side+'-'+trigger,(a,rod,G)=>{
  build(a,rod);
  meridianVolume(a,'palm',[
   [-.023,.033,-.026,.025],[-.011,.039,-.033,.031],[.007,.041,-.035,.034],
   [.022,.033,-.028,.027],[.031,.024,-.021,.020]
  ],{shape:.89});
  const back=meridianVolume(a,'trim',[
   [-.103,.036,-.040,-.024],[-.093,.045,-.046,-.030],[-.063,.047,-.048,-.030],
   [-.039,.035,-.043,-.029],[-.031,.024,-.033,-.027]
  ],{shape:.79,fold:.0011,roll:side*.035});
  for(const u of [.59,.91]){
   meridianSeam(a,'stitch',Array.from({length:9},(_,i)=>{
    const p=back(u,.12+i*.095);p[2]-=.001;return p;
   }),.0011);
  }
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.0213,y=-.102+Math.abs(i-1.25)*.004;
   meridianSeam(a,'trim',[[x-.006,y+.003,-.031],[x,y,-.033],[x+.007,y+.004,-.030]],.0023);
  }
  meridianSeam(a,'stitch',[[-.022,-.021,-.031],[0,-.022,-.034],[.021,-.020,-.031]],.0016);
  a('trim',G.ss,.012,.007,.002,side*.022,-.019,-.033);
 },{palm:M.gloveLeather,trim:M.glovePad,stitch:M.gloveThread,finger:M.skin});
 return model;
}

let warPaintSkinMap;
function meridianSkinTexture(){
 if(warPaintSkinMap)return warPaintSkinMap;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#e2d8cf';ctx.fillRect(0,0,128,128);
 for(let i=0;i<1700;i++){
  const x=(i*23.71+i*i*.14)%128,y=(i*13.12+i*i*.63)%128;
  ctx.fillStyle=i%3===0?'rgba(84,52,37,.16)':'rgba(255,243,229,.16)';
  ctx.fillRect(x,y,1+i%2,1);
 }
 const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(2,2);map.anisotropy=3;
 return warPaintSkinMap=map;
}

function operatorMaterials(id){
 const kit=OPERATORS[id],keyed=id==='keywarden',meridian=id==='meridian',shared=(part,color,options={},roughness=.73,metalness=.06)=>{
  const key=part+'-'+id;
  return HV.m[key]||(HV.m[key]=LX.pbr?
   new THREE.MeshStandardMaterial({color,...options,roughness,metalness,envMapIntensity:.64}):
   new THREE.MeshLambertMaterial({color,...options}));
 };
 return {
  fabric:shared('fabric',kit.tone,keyed?{}:{map:meridian?meridianCamo():operatorWeave()},keyed?.49:.92,keyed?.55:.03),
  armor:shared('armor',kit.plate,{},keyed?.39:.58,keyed?.68:.20),
  trim:shared('trim',kit.trim,{},keyed?.30:.65,keyed?.59:.15),
  stitch:shared('stitch',keyed?0x4e3828:0x252522,{},.78,keyed?.43:.02),
  optic:shared('optic',kit.optic,keyed?{emissive:0x203238,emissiveIntensity:.35}:{},.24,.19),
  ...(id==='northstarSanta'||id==='snowpatrol'?{
   holidayWool:shared('winter-wool',id==='northstarSanta'?0xf2e8cf:0xd4ebf0,{map:operatorWeave()},.97,0),
   holidayPine:shared('winter-pine',0x345c43,{},.82,0),holidayLeather:shared('winter-leather',0x181b21,{map:operatorWeave()},.91,0)
  }:null),
  ...(id==='surveyor'?{
   skin:shared('skin',0xa86c51,{},.89,0),wool:shared('wool',0xe0d8bd,{map:operatorWeave()},.97,0),
   eyeWhite:shared('eye-white',0xe4d7bf),faceShadow:shared('face-shadow',0x33231f),
   boughDark:shared('bough-dark',0x15543c),boughLight:shared('bough-light',0x287344),
   boughFrost:shared('bough-frost',0x649751),
   iceLight:shared('ice-light',0x97e0ed,{emissive:0x387f92,emissiveIntensity:.7},.31,.18),
   amberLight:shared('amber-light',0xffc572,{emissive:0xcd6b1d,emissiveIntensity:.63},.35,.15)
  }:null),
  ...(meridian?{
   skin:shared('skin',0x9f6149,{map:meridianSkinTexture()},.79,0),wrap:shared('wrap',0x1d3450,{map:operatorWeave()},.96,0),
   wrapEdge:shared('wrapEdge',0x263d54,{},.95,0),wrapShade:shared('wrapShade',0x132638,{map:operatorWeave()},.96,0),
   fieldPaint:shared('fieldPaint',0x182a41,{},.91,0),canvas:shared('canvas',0x2a2e2c,{map:operatorWeave()},.96,0),
   leather:shared('leather',0x4c3a28,{map:operatorWeave()},.86,0),blackMetal:shared('blackMetal',0x333734,{},.54,.35),
   seamShade:shared('seamShade',0x26271f,{},.95,0),thread:shared('thread',0x646653,{},.98,0),
   edge:shared('edge',0x42494a,{},.66,.17),bootLeather:shared('bootLeather',0x191e22,{map:operatorWeave()},.76,0),
   bootThread:shared('bootThread',0x535956,{},.91,0),
   gloveLeather:shared('gloveLeather',0x1b2023,{map:operatorWeave()},.89,0),
   glovePad:shared('glovePad',0x30363a,{map:operatorWeave()},.81,0),
   gloveThread:shared('gloveThread',0x55564b,{},.93,0),sole:shared('sole',0x181b1b,{},.98,0),
   eye:shared('eye',0x9a8e78),skullPaint:meridianSkullPaint()
  }:null)
 };
}
const operatorTeamMaterials=new Map();
function markOperatorTeam(rig,team){
 if(team!=='A'&&team!=='B')return;
 let material=operatorTeamMaterials.get(team);
 if(!material){
  material=new THREE.MeshLambertMaterial({color:team==='A'?0x57b8ff:0xff6251,
   emissive:team==='A'?0x11496e:0x671c13,emissiveIntensity:.6});
  operatorTeamMaterials.set(team,material);
 }
 for(const arm of [rig.armL,rig.armR]){
  const band=new THREE.Mesh(rig.keywarden?operatorKeyGeometry:HV.G().cy,material);
  band.scale.set(...(rig.keywarden?[.047,.043,.19]:[.09,.048,.094]));
  band.position.set(0,-.227,rig.keywarden?.077:0);arm.up.add(band);
 }
}
function operatorViewGear(id,side,part,length){
 if(part==='hand')return keywardenHand(side);
 return operatorGear(id,side,part,length);
}

/* ######## gfx.js ######## */
/* ===================== gfx.js ===================== */
/* ---------- graphics: PBR materials, procedural textures, merged level geometry with baked contact shading, shadows, animated sky, window facades, flickering lights.
   Textures, materials, the environment map and post-processing come from lumen.js (LX).
   Map boxes are [x,z,w,d,h,y0,colour,kind]: kind is a texture (brick stucco plank concrete asphalt grass shingle tile metal sand rust cobble), 'glass' / 'glow', or 'n' for collision only.
   Visual-only extras (map._v and map.deco) are [x,z,w,d,h,y0,colour,shape,texture] with shape b box, e glow box, g glass box, s sphere, c cylinder, k cone. ---------- */
var gfxQ=LX.q,skyM=null,gfxL=[],gt_=0;
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;
const occlusionCell=8,hiddenWorldMeshes=[];
const visibilityActorBox=new THREE.Box3(),visibilityMeshBox=new THREE.Box3();
const visibilityRayBounds={lo:[0,0,0],hi:[0,0,0]},visibilitySpritePoint=V(),visibilitySpriteOrigin=V();
function installTerrainShadowRender(){
 const shadowMap=R.shadowMap,render=shadowMap.render;
 shadowMap.render=function(lights,scene,camera){
  const terrain=scene===S&&mapG?.userData.terrainShadowCasters;
  if(scene!==S||!lights.length||!shadowMap.enabled||!shadowMap.autoUpdate&&!shadowMap.needsUpdate){
   return render.call(shadowMap,lights,scene,camera);
  }
  if(terrain)terrain.visible=true;
  for(const mesh of hiddenWorldMeshes)mesh.visible=true;
  try{return render.call(shadowMap,lights,scene,camera)}finally{
   if(terrain)terrain.visible=false;
   for(const mesh of hiddenWorldMeshes)mesh.visible=false;
  }
 };
}
installTerrainShadowRender();
R.domElement.addEventListener('webglcontextrestored',installTerrainShadowRender);
function indexRenderOccluders(list,meshes){
 const cells=new Map();
 for(const [x,z,w,d,h,y=0,,kind] of list){
  if(w<=0||d<=0||h-y<=0||kind&&!TS[kind])continue;
  if(Number(w>1.4)+Number(d>1.4)+Number(h-y>1.4)<2)continue;
  const box={lo:[x-w*.5,y,z-d*.5],hi:[x+w*.5,h,z+d*.5]};
  for(let i=Math.floor((box.lo[0]-6)/occlusionCell);i<=Math.floor((box.hi[0]+6)/occlusionCell);i++){
   for(let j=Math.floor((box.lo[2]-6)/occlusionCell);j<=Math.floor((box.hi[2]+6)/occlusionCell);j++){
    const key=i+','+j;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(box);
   }
  }
 }
 const candidates=meshes.filter(mesh=>!mesh.material.userData.lxFl?.sway).map(mesh=>{
  const bounds=mesh.geometry.boundingBox;
  return {mesh,lo:bounds.min.clone().add(mesh.position).toArray(),hi:bounds.max.clone().add(mesh.position).toArray()};
 });
 return {cells,candidates,eye:V(Infinity,Infinity,Infinity),origin:[],faces:[],covered:[],coveredActors:[],actorFrame:-1};
}
function coveredBySolidFace(bounds,face,eye){
 const {axis,sign,distance,across,up,box}=face;
 const nearest=(sign>0?bounds.lo[axis]-eye[axis]:eye[axis]-bounds.hi[axis]);
 if(nearest<=distance+.02)return false;
 const farthest=(sign>0?bounds.hi[axis]-eye[axis]:eye[axis]-bounds.lo[axis]);
 const near=distance/nearest,far=distance/farthest;
 // Bound the rays from the eye to every point in the candidate AABB.
 // The whole ray bundle must cross inside a single opaque face.
 for(const side of [across,up]){
  const from=bounds.lo[side]-eye[side],to=bounds.hi[side]-eye[side];
  const low=eye[side]+from*(from<0?near:far),high=eye[side]+to*(to>0?near:far);
  if(low<=box.lo[side]+.025||high>=box.hi[side]-.025)return false;
 }
 return true;
}
function updateRenderOcclusion(cache,point){
 if(cache.eye.equals(point))return;
 cache.eye.copy(point);cache.covered.length=0;
 cache.actorFrame=-1;
 const eye=point.toArray(cache.origin),key=Math.floor(point.x/occlusionCell)+','+Math.floor(point.z/occlusionCell);
 const faces=cache.faces;faces.length=0;
 for(const box of cache.cells.get(key)||[]){
  for(let axis=0;axis<3;axis++){
   const sign=eye[axis]<box.lo[axis]?1:eye[axis]>box.hi[axis]?-1:0;
   if(!sign)continue;
   const distance=sign>0?box.lo[axis]-eye[axis]:eye[axis]-box.hi[axis];
   if(distance<.25||distance>6)continue;
   const across=(axis+1)%3,up=(axis+2)%3;
   if(box.hi[across]-box.lo[across]<1.4||box.hi[up]-box.lo[up]<1.4)continue;
   if(eye[across]<box.lo[across]-distance||eye[across]>box.hi[across]+distance||
      eye[up]<box.lo[up]-distance||eye[up]>box.hi[up]+distance)continue;
   faces.push({axis,sign,distance,across,up,box});
  }
 }
 faces.sort((a,b)=>a.distance-b.distance);
 faces.length=Math.min(12,faces.length);
 if(!faces.length)return;
 for(const bounds of cache.candidates)if(faces.some(face=>coveredBySolidFace(bounds,face,eye)))cache.covered.push(bounds.mesh);
}
function actorBehindCover(actor,{faces,origin}){
 const root=actor.m,bounds=visibilityRayBounds,{lo,hi}=bounds;
 root.position.toArray(lo);root.position.toArray(hi);lo[1]+=.7;hi[1]+=1.5;
 if(!faces.some(face=>coveredBySolidFace(bounds,face,origin)))return false;
 // Check the current rendered pose, including held weapons and nameplates.
 // The torso test above only limits which actors need this exact bound.
 let unsafe=false;
 visibilityActorBox.makeEmpty();
 root.updateWorldMatrix(true,true);
 root.traverseVisible(node=>{
  if(!node.geometry||unsafe)return;
  if(node.isSkinnedMesh||node.isInstancedMesh||node.morphTargetInfluences||Array.isArray(node.material)||
     node.material?.depthTest===false||node.material?.isShaderMaterial||node.material?.userData.lxFl?.sway){
   unsafe=true;return;
  }
  if(node.isSprite){
   if(!node.material.sizeAttenuation){unsafe=true;return}
   const m=node.matrixWorld.elements;
   const width=Math.hypot(m[0],m[1],m[2]),height=Math.hypot(m[4],m[5],m[6]);
   const angle=node.material.rotation,cos=Math.cos(angle),sin=Math.sin(angle);
   visibilitySpriteOrigin.set(m[12],m[13],m[14]);visibilityMeshBox.makeEmpty();
   for(let i=0;i<4;i++){
    const x=((i&1)-node.center.x)*width,y=((i>>1)-node.center.y)*height;
    visibilitySpritePoint.set(x*cos-y*sin,x*sin+y*cos,0).applyQuaternion(C.quaternion).add(visibilitySpriteOrigin);
    visibilityMeshBox.expandByPoint(visibilitySpritePoint);
   }
  }else{
   if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
   visibilityMeshBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
  }
  visibilityActorBox.union(visibilityMeshBox);
 });
 if(unsafe||visibilityActorBox.isEmpty())return false;
 visibilityActorBox.min.toArray(lo);visibilityActorBox.max.toArray(hi);
 return faces.some(face=>coveredBySolidFace(bounds,face,origin));
}
function renderWorldColor(scene,camera,view=camera){
 const distantMoon=scene===S&&mapG?.userData.distantMoon;
 if(distantMoon){
  const distance=Math.min(168,camera.far*.82);
  camera.getWorldPosition(distantMoon.position).addScaledVector(decayMoonDirection,distance);
  distantMoon.scale.setScalar(distance*.022);
  distantMoon.updateMatrixWorld(true);
 }
 const cache=scene===S&&view===C&&run&&multiplayerMovement()&&mapG?.userData.renderOcclusion;
 if(!cache)return R.render(scene,camera);
 updateRenderOcclusion(cache,C.position);
 for(const mesh of cache.covered)if(mesh.visible){
  mesh.visible=false;hiddenWorldMeshes.push(mesh);
 }
 // The scope and the main camera have the same eye and actor pose this frame.
 if(cache.actorFrame!==LX.frames){
  cache.actorFrame=LX.frames;
  cache.coveredActors.length=0;
  if(cache.faces.length)for(const actor of bots)if(actor.m.visible&&actorBehindCover(actor,cache))cache.coveredActors.push(actor.m);
 }
 for(const mesh of cache.coveredActors)if(mesh.visible){
  mesh.visible=false;hiddenWorldMeshes.push(mesh);
 }
 try{R.render(scene,camera)}finally{
  for(const mesh of hiddenWorldMeshes)mesh.visible=true;
  hiddenWorldMeshes.length=0;
 }
}
const SHS=2048;
sun.shadow.mapSize.set(SHS,SHS);{const k=sun.shadow.camera;k.left=k.bottom=-46;k.right=k.top=46;k.near=1;k.far=150}sun.shadow.bias=-.0004;sun.shadow.normalBias=.04;S.add(sun.target);
function setGfx(q){gfxQ=q;LX.setQuality(q);sun.castShadow=q!='low';sun.shadow.radius=q==='high'?2.25:1;
 R.renderBufferDirect=q==='low'&&LX.pbr&&!window.SD_MOD_SESSION?drawLowWorldBuffer:drawWorldBuffer;
 sun.shadow.needsUpdate=true;
 const rig=typeof mapG!=='undefined'&&mapG?.userData.jovianLamps;
 if(mapG?.userData.arenaLighting)setArenaLightIntensity(mapG.userData.arenaLighting);
 if(rig)for(const [i,lamp] of rig.lamps.entries()){lamp.light.visible=q==='high';lamp.light.castShadow=i===0&&q==='high'}
}setGfx(gfxQ);
/* the shadow texel in world units (used to keep shadow edges from shimmering) */
var SH_TEXEL=92/SHS;
let shadowMapSource,lastShadowFrame=-Infinity;
function updateSunShadow(multiplayer){
 const shadow=sun.shadow;
 shadow.autoUpdate=!multiplayer;
 if(!multiplayer||!sun.castShadow)return;
 const now=performance.now();
 // Keep the full shadow map, reusing it between updates on high-refresh displays.
 // An arena change always needs a fresh map before the new scene is presented.
 if(shadowMapSource!==mapG||!shadow.map||now-lastShadowFrame>=16){
  shadow.needsUpdate=true;shadowMapSource=mapG;lastShadowFrame=now;
 }
}

/* ---------- surfaces ---------- */
var TS={brick:2.4,stucco:3,plank:1.6,concrete:3,asphalt:4,grass:4,shingle:1.8,tile:2,metal:2,sand:3.2,regolith:4.8,rust:2,cobble:2.2};
function gTex(kind){return LX.tex(kind).map}
/* normal strength per kind and metalness for the metallic ones */
var KP={brick:[1.5,0],stucco:[.8,0],plank:[1,0],concrete:[.95,0],asphalt:[1,0],grass:[.7,0],shingle:[1.2,0],tile:[.6,.05],metal:[.7,.8],sand:[.7,0],rust:[1,.5],cobble:[1.5,0]};
var GM={};
const terrainTangentMaterials=new WeakMap();
function terrainTangentMaterial(source){
 let material=terrainTangentMaterials.get(source);
 if(!material){
  material=LX.patch(source.clone(),source.userData.lxFl);
  material.vertexTangents=true;
  terrainTangentMaterials.set(source,material);
 }
 return material;
}
function terrainTextureArray(textures){
 const {width,height}=textures[0].image,row=width*4,layerSize=row*height;
 const data=new Uint8Array(layerSize*textures.length);
 for(const [layer,texture] of textures.entries()){
  const image=texture.image,pixels=image.data||image.getContext('2d').getImageData(0,0,width,height).data;
  for(let y=0;y<height;y++){
   const start=(texture.flipY?height-y-1:y)*row;
   data.set(pixels.subarray(start,start+row),layer*layerSize+y*row);
  }
 }
 const array=new THREE.DataTexture2DArray(data,width,height,textures.length);
 const first=textures[0];
 array.wrapS=first.wrapS;array.wrapT=first.wrapT;array.minFilter=first.minFilter;
 array.magFilter=first.magFilter;array.anisotropy=first.anisotropy;
 array.generateMipmaps=true;array.needsUpdate=true;
 return array;
}
function terrainColorShader(shader,maps){
 shader.uniforms.terrainMaps={value:maps};
 shader.vertexShader='attribute vec3 terrainLayer;\nvarying vec3 vTerrainLayer;\n'+
  shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTerrainLayer=terrainLayer;');
 shader.fragmentShader='uniform highp sampler2DArray terrainMaps;\nvarying vec3 vTerrainLayer;\n'+shader.fragmentShader
  .replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replace('texture2D( map, vUv )','texture( terrainMaps, vec3(vUv,vTerrainLayer.x) )'));
}
function batchTerrainSurfaces(batches,root){
 // Preserve sector culling while putting each source surface's unchanged
 // texture data in GPU-addressable layers.
 const pbr=LX.pbr;
 const sectors=new Map();
 for(const batch of batches)if(batch.sector&&batch.mat.map&&(!pbr||batch.mat.normalMap)){
  if(!sectors.has(batch.sector))sectors.set(batch.sector,[]);
  sectors.get(batch.sector).push(batch);
 }
 const groups=[...sectors.values()].filter(group=>group.length>1);
 if(!groups.length)return batches;
 const kinds=[...new Map(groups.flat().map(batch=>[batch.kind,batch.mat]))];
 const base=kinds[0][1];
 const size=base.map.image;
 if(!size?.width||!size.height)return batches;
 const matchingSize=t=>t.image?.width===size.width&&t.image.height===size.height;
 if(kinds.some(([,m])=>!matchingSize(m.map)||pbr&&!matchingSize(m.normalMap)))return batches;
 const maps=terrainTextureArray(kinds.map(([,m])=>m.map));
 const normals=pbr?terrainTextureArray(kinds.map(([,m])=>m.normalMap)):null;
 const layers=new Map(kinds.map(([kind],layer)=>[kind,layer]));
 const material=base.clone();
 if(pbr){
  LX.patch(material,base.userData.lxFl);
  lowTerrainMaps.set(material,maps);
  material.vertexTangents=true;
 }
 const compile=material.onBeforeCompile;
 material.customProgramCacheKey=()=>pbr?'terrain-layers'+(LX.patchOff?'-basic':''):'low-terrain-layers';
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  terrainColorShader(shader,maps);
  if(!normals)return;
  shader.uniforms.terrainNormals={value:normals};
  shader.fragmentShader='uniform highp sampler2DArray terrainNormals;\n'+shader.fragmentShader
   .replace('#include <metalnessmap_fragment>',THREE.ShaderChunk.metalnessmap_fragment.replace('= metalness;','= vTerrainLayer.y;'))
   .replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps)
   .replace(/texture2D\(\s*normalMap\s*,\s*vUv\s*\)/g,'texture( terrainNormals, vec3(vUv,vTerrainLayer.x) )')
   .replace('mapN.xy *= normalScale;','mapN.xy *= vTerrainLayer.z;');
 };
 const merged=[],used=new Set();
 for(const group of groups){
  const p=[],n=[],u=[],i=[],c=[],params=[],ranges=[],materials=[];
  group.sort((a,b)=>a.mat.id-b.mat.id);
  for(const a of group){
   used.add(a);
   const offset=p.length/3,layer=layers.get(a.kind);
   ranges.push([i.length,a.i.length,materials.length]);materials.push(pbr?terrainTangentMaterial(a.mat):a.mat);
   for(const value of a.p)p.push(value);
   for(const value of a.n)n.push(value);
   for(const value of a.u)u.push(value);
   for(const value of a.c)c.push(value);
   for(const index of a.i)i.push(index+offset);
   for(let v=0;v<a.p.length;v+=3)params.push(layer,a.mat.metalness??0,a.mat.normalScale?.x??1);
  }
  merged.push({mat:material,p,n,u,i,c,params,ranges,materials});
 }
 root.userData.terrainLayers={material,textures:normals?[maps,normals]:[maps],meshes:[]};
 LX.checkTargets=true;
 return [...batches.filter(batch=>!used.has(batch)),...merged];
}
function releaseTerrainLayers(root,fallback=false){
 const layers=root?.userData.terrainLayers;
 if(!layers)return;
 if(fallback)for(const [mesh,materials] of layers.meshes)mesh.material=materials;
 layers.material.dispose();
 for(const texture of layers.textures)texture.dispose();
 delete root.userData.terrainLayers;
}
function gMat(kind,col){const k=kind+col;if(GM[k])return GM[k];let m;
 if(!LX.pbr){m=kind=='glow'?new THREE.MeshBasicMaterial({color:col}):kind=='glass'||kind=='glassL'?new THREE.MeshLambertMaterial({color:col,emissive:0x0a1626}):kind=='flat'||kind=='foliage'?new THREE.MeshLambertMaterial({color:col}):new THREE.MeshLambertMaterial({color:col,map:gTex(kind),vertexColors:true})}
 else{const S_=THREE.MeshStandardMaterial;
  if(kind=='glow')m=LX.patch(new S_({color:0x111111,emissive:col,emissiveIntensity:2.6,roughness:.5,metalness:0}));
  else if(kind=='glass')m=LX.patch(new S_({color:col,emissive:0x0a1626,emissiveIntensity:.7,metalness:.9,roughness:.05,envMapIntensity:2,transparent:true,opacity:.7}));
  else if(kind=='glassL')m=LX.patch(new S_({color:0x2a2418,emissive:col,emissiveIntensity:1.9,metalness:.2,roughness:.12,envMapIntensity:1.2}));
  else if(kind=='flat')m=LX.patch(new S_({color:col,roughness:.78,metalness:.02,envMapIntensity:.6}));
  else if(kind=='foliage')m=LX.patch(new S_({color:col,roughness:.72,metalness:0,envMapIntensity:.5}),{sway:true});
  else{const t=LX.tex(kind),p=KP[kind]||[1,0];m=LX.patch(new S_({color:col,map:t.map,normalMap:t.normalMap,roughness:1,metalness:p[1],normalScale:new THREE.Vector2(p[0],p[0]),vertexColors:true,envMapIntensity:.75}),{macro:true,packed:true})}}
 return GM[k]=m}
function texKind(w,d,h,y0,col){const c=new THREE.Color(col),lum=c.r*.3+c.g*.59+c.b*.11,t=h-y0,th=Math.min(w,d);
 if(t<.3)return c.g>c.r*1.1&&c.g>c.b*1.1?'grass':lum<.32?'asphalt':'concrete';
 if(y0>=2.5&&t<1.6)return 'shingle';if(h>3.2&&th<2)return 'brick';
 if(c.r>c.g*1.05&&c.g>c.b*1.1&&lum<.55)return 'plank';if(t<=1.8&&th<.5)return 'plank';
 if(h>=2.2)return lum>.5?'stucco':'brick';return 'concrete'}
/* box with tiled UVs and baked contact shading, appended to a merged geometry accumulator.
   ao = world height of the box's base: side vertices darken toward it (a cheap stand-in for ambient occlusion where a wall meets the ground or a ledge) */
function addBox(a,x,yc,z,sx,sy,sz,ts,ao){const tintColor=a.color;a=a.bucket(x,z);ts=a.modTileSize??ts;const hx=sx/2,hy=sy/2,hz=sz/2,F=[[[0,1,0],[[-hx,hy,-hz],[-hx,hy,hz],[hx,hy,hz],[hx,hy,-hz]],sz,sx,1],[[0,-1,0],[[-hx,-hy,hz],[-hx,-hy,-hz],[hx,-hy,-hz],[hx,-hy,hz]],sz,sx,.5],[[0,0,1],[[-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]],sx,sy,.93],[[0,0,-1],[[hx,-hy,-hz],[-hx,-hy,-hz],[-hx,hy,-hz],[hx,hy,-hz]],sx,sy,.86],[[1,0,0],[[hx,-hy,hz],[hx,-hy,-hz],[hx,hy,-hz],[hx,hy,hz]],sz,sy,.96],[[-1,0,0],[[-hx,-hy,-hz],[-hx,-hy,hz],[-hx,hy,hz],[-hx,hy,-hz]],sz,sy,.88]],
 tint=.94+Math.random()*.1,c=a.c;
 for(const[n,vs,w,h,fs]of F){const b=a.p.length/3,side=n[1]==0;for(let i=0;i<4;i++){a.p.push(x+vs[i][0],yc+vs[i][1],z+vs[i][2]);a.n.push(n[0],n[1],n[2]);
   let v=fs*tint;if(ao!=null&&side){const q=Math.min(1,Math.max(0,(yc+vs[i][1]-ao)/1.4));v=fs*tint*(.55+.45*q*q*(3-2*q))}
   c.push(v*tintColor.r,v*tintColor.g,v*tintColor.b)}
  a.u.push(0,0,w/ts,0,w/ts,h/ts,0,h/ts);a.i.push(b,b+1,b+2,b,b+2,b+3)}}
var cyHi=new THREE.CylinderGeometry(1,1,1,20),coHi=new THREE.ConeGeometry(1,1,20),sgHi=new THREE.SphereGeometry(1,20,14);
/* lumpy tree crowns: a few variants of a noisy sphere with smooth radial normals */
var leafG=[0,1,2].map(i=>{const g=new THREE.SphereGeometry(1,18,13),p=g.attributes.position,n=g.attributes.normal;let sd=i*977+5;const r=()=>(sd=(sd*16807)%2147483647)/2147483647,ph=[r()*6,r()*6,r()*6,r()*6];
 for(let k=0;k<p.count;k++){const x=p.getX(k),y=p.getY(k),z=p.getZ(k),l=1+.17*(Math.sin(x*3.1+ph[0])*Math.cos(z*2.7+ph[1])+.6*Math.sin(y*4.3+x*2+ph[2])+.4*Math.sin(z*5.7+y*3+ph[3]))*.7,L=Math.hypot(x,y,z)||1;p.setXYZ(k,x*l,y*l,z*l);n.setXYZ(k,x/L,y/L,z/L)}
 p.needsUpdate=true;n.needsUpdate=true;return g});
var isLeaf=col=>{const c=new THREE.Color(col);return c.g>c.r*1.06&&c.g>c.b*1.12};
function gfxVis(e,acc,details,materialAt=gMat){
 if(!e)return;const[x,z,w,d,h,y0=0,col,sh,tex]=e,t=h-y0,yc=(h+y0)/2;
 if(!sh||sh=='b'){const k=tex||texKind(w,d,h,y0,col);addBox(acc(k,col),x,yc,z,w,t,d,TS[k]||2,y0)}
 else if(sh=='e')addBox(acc('glow',col),x,yc,z,w,t,d,1);
 else if(sh=='g')addBox(acc('glass',col),x,yc,z,w,t,d,1);
 else{const style=tex==='glow'||tex==='glass'?tex:null,leaf=!style&&sh!='c'&&isLeaf(col),geo=sh=='s'?(leaf&&LX.pbr?leafG[(Math.abs(x*7+z*3)|0)%3]:sgHi):sh=='c'?cyHi:coHi,m=new THREE.Mesh(geo,materialAt(tex||style||(leaf?'foliage':'flat'),col,x,z,style||(leaf?'foliage':'flat')));m.scale.set(w/2,sh=='s'?t/2:t,d/2);m.position.set(x,sh=='s'?yc:y0+t/2,z);if(sh=='s'&&leaf)m.rotation.y=(x*1.7+z)%6.28;m.castShadow=true;m.receiveShadow=true;
  const kind=tex||style||(leaf?'foliage':'flat');
  if((kind==='flat'||kind==='foliage')&&m.material===gMat(kind,col))m.userData.instanceKind=kind;
  details.push(m)}}
/* Group repeated geometry within view-sized regions. Each group carries its own conservative
   bounds so Three r128 can cull both the color draw and the shadow draw. */
function drawMapDetails(details,root){
 const groups=new Map(),bounds=new THREE.Box3(),transformed=new THREE.Box3();
 for(const mesh of details){
  const {x,z}=mesh.position;
  const key=mesh.geometry.id+'/'+(mesh.userData.instanceKind||mesh.material.id)+'/'+Math.floor(x/32)+'/'+Math.floor(z/32);
  let group=groups.get(key);
  if(!group)groups.set(key,group=[]);
  group.push(mesh);
 }
 for(const group of groups.values()){
  if(group.length<3){for(const mesh of group)root.add(mesh);continue}
  const source=group[0];
  const geometry=source.geometry.clone();
  const tint=source.userData.instanceKind;
  const batch=new THREE.InstancedMesh(geometry,tint?gMat(tint,0xffffff):source.material,group.length);
  geometry.computeBoundingBox();
  bounds.makeEmpty();
  for(let i=0;i<group.length;i++){
   const mesh=group[i];
   mesh.updateMatrix();
   batch.setMatrixAt(i,mesh.matrix);
   if(tint)batch.setColorAt(i,mesh.material.color);
   transformed.copy(geometry.boundingBox).applyMatrix4(mesh.matrix);
   if(mesh.material.userData.lxFl?.sway)transformed.expandByScalar(.09*Math.max(mesh.scale.x,mesh.scale.z));
   bounds.union(transformed);
  }
  geometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
  batch.instanceMatrix.needsUpdate=true;
  batch.castShadow=batch.receiveShadow=batch.frustumCulled=true;
  root.add(batch);
 }
}
/* windows, frames, sills and a cornice on every tall building of maps flagged facade; on night and dusk maps a share of the windows are lit */
function facade(list,acc,mapName){const lp={'Hollow Estate':.4,London:.08,Canyon:.18,Decay:.16,Boomtown:.1}[mapName]||0,gl=acc('glass',0x2a3a4a),gL=acc('glassL',0xffb14a),fr=acc('plank',0xe8e4d8),co=acc('concrete',0x55524c),sl=acc('concrete',0x8a867c);
 for(const[x,z,w,d,h,y0,,kind]of list){if(kind=='n'||(y0||0)>0||h<2.4||w<3.5||d<3.5||h>14)continue;const rows=h>5.2?2:1;
  for(const sd of[[1,0],[-1,0],[0,1],[0,-1]]){const L=sd[0]?d:w,n=Math.max(1,Math.floor(L/3.2));for(let i=0;i<n;i++){const t=((i+.5)/n-.5)*L;for(let r=0;r<rows;r++){const yy=1.9+r*2.5;if(yy+.7>h-.3)continue;
    const cx=sd[0]?x+sd[0]*(w/2+.03):x+t,cz=sd[1]?z+sd[1]*(d/2+.03):z+t,lit=Math.random()<lp;addBox(lit?gL:gl,cx,yy,cz,sd[0]?.06:1.2,1.4,sd[0]?1.2:.06,1);addBox(fr,cx,yy,cz,sd[0]?.04:1.45,1.65,sd[0]?1.45:.04,1.6);
    addBox(sl,sd[0]?x+sd[0]*(w/2+.12):cx,yy-.88,sd[1]?z+sd[1]*(d/2+.12):cz,sd[0]?.28:1.7,.1,sd[0]?1.7:.28,1.2)}}}
  addBox(co,x,h+.15,z,w+.5,.3,d+.5,3,h)}}

/* free GPU memory of a map that is being replaced (materials are cached and shared, geometry and sky textures are not) */
function gfxDispose(g){try{releaseTerrainLayers(g);g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&o.geometry!==sg&&o.geometry!==bg&&o.geometry!==sgHi&&o.geometry!==cyHi&&o.geometry!==coHi&&!leafG.includes(o.geometry))o.geometry.dispose();
 if(o.isSpotLight&&o.shadow.map)o.shadow.map.dispose();
 const m=o.material;if(m&&o.userData.mapResources){for(const resource of o.userData.mapResources)resource.dispose();m.dispose()}});}catch(e){}}
/* build everything visible for a map: ground, sky, merged textured boxes, extras, lights */
function setArenaLightIntensity(M){
 const pbr=LX.pbr&&(gfxQ!=='low'||window.SD_MOD_SESSION);
 hemi.intensity=(M.hemi??.85)*(pbr?.55:1);
 sun.intensity=(M.sunI==null?.7:M.sunI)*(pbr?1.2:1);
}
function gfxMap(M,list){
 LX.setMap(sel.map);
 mapG.userData.arenaLighting=M;
 setArenaLightIntensity(M);hemi.color.setHex(M.hemiC??0xffffff);hemi.groundColor.setHex(M.hemiG||0x445566);sun.color.setHex(M.sunC??0xffffff);
 gfxMapGeometry(M,list,mapG,M.modBaseMap||sel.map,!M.zm&&!window.SD_MOD_SESSION&&!M.modMapPatch);
 gfxSky(M);
 gfxL=[];for(const[x,y,z,col,I,dist]of M.lights||[]){const l=new THREE.PointLight(col,I,dist);l.position.set(x,y,z);mapG.add(l);gfxL.push({l,b:I,p:Math.random()*6})}
}
function gfxMapGeometry(M,list,root,mapName,batchShadows=false,cinematic=false){
 const gk=M.gt||(M.skyk=='night'?'concrete':'grass'),gs=TS[gk]||4,GS=M.groundSpan??(M.H*2+(M.open?360:0));let gm;
 if(M.modMapPatch?.ground){
  const surface=M.modMapPatch.ground,ts=surface.tileSize||gs;
  surface.texture.repeat.set(GS/ts,GS/ts);
  gm=modPaintMaterial(surface,M.gr,false);
 }else if(LX.pbr&&!cinematic){const t=LX.texRep(gk,GS/gs,GS/gs);gm=LX.patch(new THREE.MeshStandardMaterial({color:M.gr,map:t.map,normalMap:t.normalMap,roughness:1,metalness:0,normalScale:new THREE.Vector2(.9,.9),envMapIntensity:.5}),{macro:true,packed:true})}
 else{const gt=gTex(gk).clone();gt.needsUpdate=true;gt.repeat.set(GS/gs,GS/gs);gm=new THREE.MeshLambertMaterial({color:M.gr,map:gt})}
 if(M.groundVertexColors)gm.vertexColors=true;
 const ground=M.groundGeometry?M.groundGeometry():new THREE.PlaneGeometry(GS,GS);
 if(batchShadows&&!M.groundGeometry&&gm.normalMap){
  ground.computeTangents();gm.vertexTangents=true;
 }
 const f=new THREE.Mesh(ground,gm);
 if(!M.groundGeometry){f.rotation.x=-Math.PI/2;f.position.y=M.groundLevel??0}
 f.receiveShadow=true;if(!M.modMapPatch?.ground)f.userData.mapResources=[gm.map,gm.normalMap].filter(Boolean);root.add(f);
 const H=M.H;
 const details=[],accs=new Map(),surfaces=new Map(),white=new THREE.Color(0xffffff);
 const surfaceMaterial=(kind,color)=>{const material=gMat(kind,color);return cinematic?lowDrawMaterial(material):material};
 const materialAt=(kind,color,x,z,fallback=kind)=>{
  const edit=M.modMapPatch;
  const replacement=edit&&modPaintAt(edit,kind,x,z);
  return replacement?modPaintMaterial(replacement,color,false):gMat(fallback,color);
 };
 const acc=(kind,color)=>!M.modMapPatch?mapSurface(kind,color,null):({color:TS[kind]?new THREE.Color(color):white,bucket(x,z){
  const edit=M.modMapPatch,replacement=edit&&modPaintAt(edit,kind,x,z);
  return mapSurface(kind,color,replacement).bucket(x,z);
 }});
 const mapSurface=(kind,color,replacement)=>{
  const surface=kind+'/'+color+(replacement?'/'+replacement.id:'');
  let writer=surfaces.get(surface);
  if(!writer){
   // Opaque textured boxes of the same surface share a material. Vertex colors retain
   // their individual paints and contact shading, with sectors for conservative culling.
   const shared=Boolean(TS[kind]);
   const mat=replacement?modPaintMaterial(replacement,shared?0xffffff:color,true):surfaceMaterial(kind,shared?0xffffff:color);
   writer={color:shared?new THREE.Color(color):white,bucket(x,z){
    const sector=shared?Math.floor(x/32)+'/'+Math.floor(z/32):null;
    const key=shared?kind+'/'+sector+(replacement?'/'+replacement.id:''):surface;
    let batch=accs.get(key);
    if(!batch)accs.set(key,batch={mat,kind,sector,p:[],n:[],u:[],i:[],c:[],modTileSize:replacement?.tileSize});
    return batch;
   }};
   surfaces.set(surface,writer);
  }
  return writer;
 };
 for(const e of list){const[x,z,w,d,h,y0=0,col,kind]=e;if(kind=='n'||kind==='invisible')continue;const c=col==null?new THREE.Color(M.bc).offsetHSL(0,0,(h-2)*.025).getHex():col;
  if(kind=='glass'||kind=='glow'){addBox(acc(kind,c),x,(h+y0)/2,z,w,h-y0,d,1);continue}const k=kind||texKind(w,d,h,y0,c);addBox(acc(k,c),x,(h+y0)/2,z,w,h-y0,d,TS[k]||2,y0)}
 /* terrain (dunes, hills, rock mounds) is scenery only and has no collision, so it must never reach into the playable area: any big landform whose footprint overlaps the arena bounds is pushed out past the fence, or dropped if it cannot be moved */
 const tclip=e=>{const tb=M.tb;if(!tb||!e||e[7]!='s')return e;let[x,z,w,d,,y0=0]=e;if(Math.max(w,d)<9||y0>0)return e;const mg=3,L=tb[0]-mg,Rr=tb[2]+mg,T=tb[1]-mg,Bm=tb[3]+mg;
  const pl=(x+w/2)-L,pr=Rr-(x-w/2),pt=(z+d/2)-T,pb=Bm-(z-d/2);if(pl<=0||pr<=0||pt<=0||pb<=0)return e;
  const m=Math.min(pl,pr,pt,pb),o=e.slice();if(m==pl)o[0]=x-pl;else if(m==pr)o[0]=x+pr;else if(m==pt)o[1]=z-pt;else o[1]=z+pb;return o};
 for(const e of M._v||[])gfxVis(tclip(e),acc,details,materialAt);
 if(M.deco)for(const e of M.deco())gfxVis(tclip(e),acc,details,materialAt);
 if(M.facade)facade(list,acc,mapName);
 if(M.modMapPatch?.models.length)modBuildMapModels(M.modMapPatch,root);
 drawMapDetails(details,root);
 if(cinematic)root.traverse(o=>{if(o.isMesh)o.material=lowDrawMaterial(o.material)});
 if(!M.open)for(const[x,z,w,d]of[[0,-H-1,2*H+4,2],[0,H+1,2*H+4,2],[-H-1,0,2,2*H],[H+1,0,2,2*H]])addBox(acc('brick',M.bc),x,5,z,w,10,d,TS.brick,0);
 const terrainCasters=new Map();
 const batches=[...accs.values()];
 const layered=batchShadows&&R.capabilities.isWebGL2&&!LX.terrainArrayFailed;
 for(const a of layered?batchTerrainSurfaces(batches,root):batches){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(a.p,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(a.n,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(a.u,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(a.c,3));
  g.setIndex(a.i);
  if(a.params){
   g.setAttribute('terrainLayer',new THREE.Float32BufferAttribute(a.params,3));
   for(const range of a.ranges)g.addGroup(...range);
  }
  // Precompute box tangent frames so the normal-map shader can interpolate
  // them in place of reconstructing a basis from depth derivatives per pixel.
  if(batchShadows&&a.mat.normalMap)g.computeTangents();
  const material=g.attributes.tangent&&!a.params?terrainTangentMaterial(a.mat):a.mat;
  const mesh=new THREE.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=!cinematic;root.add(mesh);
  if(a.params)root.userData.terrainLayers.meshes.push([mesh,a.materials]);
  if(!batchShadows||a.mat.transparent||a.mat.alphaTest||a.mat.side!==THREE.FrontSide||a.mat.shadowSide!=null)continue;
  g.computeBoundingBox();
  const {min,max}=g.boundingBox,x=Math.floor((min.x+max.x)/64),z=Math.floor((min.z+max.z)/64);
  const key=x+','+z;
  if(!terrainCasters.has(key))terrainCasters.set(key,[]);
  terrainCasters.get(key).push(mesh);
 }
 if(terrainCasters.size){
  const casters=new THREE.Group();casters.visible=false;casters.matrixAutoUpdate=false;
  const material=gMat('flat',0xffffff);
  for(const meshes of terrainCasters.values()){
   if(meshes.length<2)continue;
   let vertexCount=0,indexCount=0;
   for(const mesh of meshes){vertexCount+=mesh.geometry.attributes.position.count;indexCount+=mesh.geometry.index.count}
   const positions=new Float32Array(vertexCount*3);
   const indices=vertexCount>65535?new Uint32Array(indexCount):new Uint16Array(indexCount);
   let vertexOffset=0,indexOffset=0;
   for(const mesh of meshes){
    const {attributes,index}=mesh.geometry;
    positions.set(attributes.position.array,vertexOffset*3);
    for(const vertex of index.array)indices[indexOffset++]=vertexOffset+vertex;
    vertexOffset+=attributes.position.count;mesh.castShadow=false;
   }
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
   geometry.setIndex(new THREE.BufferAttribute(indices,1));
   const caster=new THREE.Mesh(geometry,material);caster.castShadow=true;caster.matrixAutoUpdate=false;casters.add(caster);
  }
  if(casters.children.length){root.userData.terrainShadowCasters=casters;root.add(casters)}
 }
 // Three sorts opaque depth using each mesh origin. Use the real center of
 // each batch so nearby geometry can reject covered pixels before shading.
 const center=V();
 for(const meshes of terrainCasters.values())for(const mesh of meshes){
  mesh.geometry.boundingBox.getCenter(center);
  mesh.geometry.translate(-center.x,-center.y,-center.z);
  mesh.position.copy(center);
 }
 if(terrainCasters.size)root.userData.renderOcclusion=indexRenderOccluders(list,[...terrainCasters.values()].flat());
 // World geometry is immutable between map builds.
 for(const mesh of root.children)if(mesh.isMesh){
  mesh.updateMatrix();mesh.matrixAutoUpdate=false;
 }
}

/* every frame: sky follows the camera, lamps flicker, and the sun's shadow window glides in whole shadow texels so shadow edges stay rock steady while you move */
// Bake a small sky-visibility and wall-occlusion grid using collision rays.
// Split the CPU work between frames. The base Ultra lighting is available
// while the bake completes, and lighting resolution is independent of it.
const ultraProbeSize=32;
let ultraProbeBake=null;
const ultraProbeRays=[
 [.12,1,.18],[-.38,1,.05],[.20,1,-.41],[.70,1,.39],
 [1,.13,.2],[-.87,.13,.33],[.07,.13,1],[-.26,.13,-1]
].map(([x,y,z])=>V(x,y,z).normalize());
function tickUltraProbes(dt){
 if(!R.capabilities.isWebGL2||R.capabilities.maxTextures<16)return;
 if(ultraProbeBake?.map!==mapG){
  ultraLighting.probeStrength.value=0;
  ultraProbeBake?.texture?.dispose();
  ultraLighting.probeMap.value=null;
  ultraProbeBake={map:mapG,data:new Uint8Array(ultraProbeSize*ultraProbeSize*4),at:0,fpsTime:0,frames:0};
 }
 const bake=ultraProbeBake;
 if(bake.texture){
  ultraLighting.probeStrength.value=Math.min(1,ultraLighting.probeStrength.value+dt*2);
  return;
 }
 bake.frames++;bake.fpsTime+=dt;
 if(bake.frames<4)return;
 indexCollisions();
 const tree=collisionTree,span=2*H,limit=ultraProbeSize*ultraProbeSize,stop=performance.now()+(dt>.018?.16:.34);
 const point=V(),floor=MAPS[sel.map].groundHeight;
 while(bake.at<limit){
  const i=bake.at++,x=((i%ultraProbeSize+.5)/ultraProbeSize-.5)*span,
   z=((Math.floor(i/ultraProbeSize)+.5)/ultraProbeSize-.5)*span;
  point.set(x,(floor?.(x,z)??0)+1.15,z);
  let sky=0,walls=0;
  for(let n=0;n<ultraProbeRays.length;n++){
   const distance=n<4?13:6;
   const t=tree?castBranch(tree,point,ultraProbeRays[n],distance):distance;
   const openness=cl(t/distance,0,1);
   if(n<4)sky+=openness;else walls+=openness;
  }
  bake.data[i*4]=Math.round(sky*63.75);
  bake.data[i*4+1]=Math.round(walls*63.75);
  bake.data[i*4+3]=255;
  if((i&7)===7&&performance.now()>stop)break;
 }
 if(bake.at===limit){
  const texture=new THREE.DataTexture(bake.data,ultraProbeSize,ultraProbeSize);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  bake.texture=texture;ultraLighting.probeMap.value=texture;ultraLighting.probeSpan.value=span;
 }
}
function gfxTick(dt){gt_+=dt;tickDerby(mapG?.userData.derby,gt_);tickCrashArena(mapG?.userData.crash,dt);tickArenaAmbience();LX.tick(dt);
 const meridian=mapG?.userData.meridian;
 if(meridian){
  const orbit=gt_*.025;
  meridian.position.set(-46+Math.sin(orbit)*6,48+Math.cos(orbit)*2,-149);
  meridian.rotation.y=-.43+Math.sin(orbit)*.12;
 }
 const d=skyDir(),cx=C.position.x,cz=C.position.z,Lx=d[0]*60,Ly=Math.max(14,d[1]*60+8),Lz=d[2]*60,ll=Math.hypot(Lx,Ly,Lz),dx=Lx/ll,dy=Ly/ll,dz=Lz/ll,rl=Math.hypot(dz,dx)||1,rx=dz/rl,rz=-dx/rl,ux=rz*dy,uy=-rz*dx+rx*dz,uz=-rx*dy;
 const a=cx*rx+cz*rz,b=cx*ux+cz*uz,aS=Math.round(a/SH_TEXEL)*SH_TEXEL,bS=Math.round(b/SH_TEXEL)*SH_TEXEL,px=cx+(aS-a)*rx+(bS-b)*ux,py=(bS-b)*uy,pz=cz+(aS-a)*rz+(bS-b)*uz;
 sun.target.position.set(px,py,pz);sun.position.set(px+Lx,py+Ly,pz+Lz);sun.target.updateMatrixWorld();
 if(LX.q==='high'){
  ultraLighting.sun.value.set(dx,dy,dz);
  ultraLighting.sunInk.value.copy(sun.color);
  ultraLighting.sky.value.copy(hemi.color);
  ultraLighting.ground.value.copy(hemi.groundColor);
  ultraLighting.volume.value=sel.map===JUPITER_MAP?.32:.68;
  tickUltraProbes(dt);
 }
 const bore=mapG?.userData.borePulse;
 if(bore){
  bore.pulse.position.y=.72+(gt_*.59%1)*4.6;
  bore.beam.material.opacity=.13+.033*Math.sin(gt_*5.3);
 }
 for(const o of gfxL)o.l.intensity=o.b*(.84+.1*Math.sin(gt_*(7+o.p)+o.p*9)+.06*Math.sin(gt_*23+o.p)+(Math.random()<.008?-.45:0))}

;
/* ===================== Selenic Outpost ===================== */
const LUNAR_MAP='Selenic Outpost';
LX.FX[LUNAR_MAP]={...LX.FXD,ex:1.03,thr:.80,bl:.67,sat:.88,con:1.08,vig:.14,ray:0,haze:0,env:.66};
const lunarRimCraters=[[-75,-49,20,6.5],[27,-75,26,7], [79,10,27,7],
 [-69,52,20,5.4],[85,76,37,10],[-105,-99,40,12]];
function lunarRimRadius(angle){return 1+.10*Math.sin(angle*3+.65)+.071*Math.cos(angle*5-.62)+.045*Math.sin(angle*2)}
function lunarInside(x,z){
 const nx=x/49,nz=(z-2)/42,angle=Math.atan2(nz,nx);
 return Math.hypot(nx,nz)<lunarRimRadius(angle);
}
function lunarContain(player,margin){
 const nx=player.x/49,nz=(player.z-2)/42,angle=Math.atan2(nz,nx);
 const r=Math.hypot(nx,nz),edge=lunarRimRadius(angle)-margin/40;
 if(r>edge){player.x=nx*edge/r*49;player.z=2+nz*edge/r*42}
}
function lunarHeadroom(player,rise){
 const {x,y,z}=player;
 let roof=Infinity;
 if(x>-16.5&&x<8.5&&Math.abs(z-29)<2.56){
  const arc=Math.sqrt(1-(Math.abs(z-29)/2.96)**2);
  roof=Math.min(4.85,1.03+arc*4.14);
 }
 if(Math.abs(z+4)<2.16){
  if(x>-28&&x<-5&&y<2.10)roof=Math.min(roof,2.10);
  if(x>8&&x<25&&y<3.80)roof=Math.min(roof,3.80);
 }
 return Math.min(rise,Math.max(0,roof-1.81-y));
}
function lunarFloor(x,z){
 const cx=x+1,cz=z-3,a=Math.atan2(cz/22,cx/30),cut=.93+.12*Math.sin(a*3+.45)+.074*Math.cos(a*5);
 const q=Math.hypot(cx/30,cz/22)/cut;
 const bowl=-7.15*(1-cl(q,0,1)**2)**1.70;
 const rim=2.72*Math.exp(-((q-1.03)**2)/.037)*(.67+.32*Math.sin(a*2-.85));
 const terrain=.60*Math.sin(x*.13+z*.17)+.34*Math.sin(x*.33-z*.13)+.24*Math.cos(x*.43+z*.39);
 const north=2.18*Math.exp(-((z+21)**2)/190)*Math.exp(-((x-4)**2)/1280);
 const south=2.0*Math.exp(-((z-27)**2)/92)*Math.exp(-((x+11)**2)/360);
 const outside=cl((Math.hypot(x/52,z/47)-.90)/.75,0,1);
 let y=bowl+rim+terrain+north+south+outside*(1.25*Math.sin(x*.094+z*.148)-.014*Math.hypot(x,z));
 // The landing slab and the tunnel have flat foundations cut into the rim.
 const apron=1-cl(Math.max((Math.abs(x-34)-8)/3,(Math.abs(z-17)-7)/3),0,1);
 const tube=1-cl(Math.max((Math.abs(x+4)-12)/4,(Math.abs(z-29)-2.3)/2.6),0,1);
 y+=(Math.max(0,apron)**2)*(.52-y);
 y+=tube**2*(1.5-y);
 // Basalt shoulders bury the tube's sides while leaving both mouths exposed.
 const shoulder=Math.abs(Math.abs(z-29)-5.14);
 y+=2.65*Math.exp(-shoulder*shoulder/2.25)*cl((12.2-Math.abs(x+4))/3.8,0,1);
 for(const [px,pz,r,depth] of lunarRimCraters){
  const dx=x-px,dz=z-pz;
  if(Math.abs(dx)>r*1.5||Math.abs(dz)>r*1.5)continue;
  const crater=Math.hypot(dx,dz)/r;
  y-=Math.max(0,1-crater*crater)**1.55*depth;
  y+=Math.max(0,1-Math.abs(crater-1.04)*4)**2*depth*.23;
 }
 return y;
}
function lunarGroundRay(o,d,far){
 const slope=d.y;
 if(Math.min(o.y,o.y+slope*far)>13)return far;
 const start=slope<0?cl((o.y-13)/-slope,0,far):0;
 const end=slope>0?cl((13-o.y)/slope,0,far):far;
 for(let t=start;t<=end;){
  const height=o.y+d.y*t-lunarFloor(o.x+d.x*t,o.z+d.z*t);
  if(height<=.035)return t;
  t+=cl(height/(Math.abs(d.y)+1.61),.075,22);
 }
 return far;
}
function lunarGroundMesh(){
 const geometry=new THREE.PlaneGeometry(460,460,194,194);
 geometry.rotateX(-Math.PI/2);
 const pos=geometry.attributes.position,uv=geometry.attributes.uv,colors=[];
 const color=new THREE.Color();
 const warp=v=>v*.45+v*Math.abs(v)/420;
 for(let i=0;i<pos.count;i++){
  const x=warp(pos.getX(i)),z=warp(pos.getZ(i)),y=lunarFloor(x,z);
  pos.setXYZ(i,x,y,z);uv.setXY(i,.5+x/460,.5-z/460);
  const strata=.6+.19*Math.sin(y*4.1+x*.08+z*.12)+.11*Math.sin(x*.19+z*.43);
  const low=cl((-y+1)/10,0,1);
  color.setRGB(.64+.36*strata-low*.09,.63+.34*strata-low*.09,.60+.35*strata-low*.074);
  colors.push(color.r,color.g,color.b);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();return geometry;
}
const lunarSecretSites=[
 {code:'surface',x:-30,z:-14,label:'TRACE',letter:'I',message:'Trace locked · sample the bore beneath the broken gantry'},
 {code:'bore',x:6,z:8,label:'BORE',letter:'II',message:'Sample accepted · return through the south lava tube'},
 {code:'tube',x:-5,z:30.61,label:'RETURN',letter:'III',message:'Return confirmed · Dock 07 locker is unlocked'},
 {code:'locker',x:38,z:22,label:'DOCK 07',letter:'',message:'Keyshooter recovered · 9 volleys'}
];
const lunarJumpPads=[[-7.2,-4],[10.2,-4]];
const lunarStoneSites=[
 [-18,5,3.0,2.6,2.3],[-14,10,3.2,3.2,2.1],[-8,17,2.8,3.6,2.3],
 [16,10,2.7,3.0,2.4],[12,14,2.8,2.9,1.75],[23,8,3.6,3.1,2.7],
 [-33,4,2.8,3,2.6],[-21,-15,3.9,2.6,2.15],[-6,-14,3.2,2.6,2.2],
 [14,-16,2.9,3.6,2.2],[27,-12,3.6,3.7,2.1],[34,1,3.1,3.7,2.4],
 [-31,17,3.1,3.2,2.85],[-26,20,2.1,3.2,1.9],[-25,8,1.7,2.9,1.65],
 [35,-23,3.2,3.3,2.4],[-20,-28,3.4,3.7,2.2],[19,23,3.1,3.6,2.1],
 [8,22,3.0,3.3,2.6],[-13,22,4.2,2.8,2.5],[11,30,3.3,3.8,2.0]
];
function lunarArenaBoxes(map){
 const boxes=[],v=map._v,steel=0x2f3d48,ivory=0xb8bec0,rust=0x9b5936,gold=0xd99734;
 const B=(x,z,w,d,h,y,c=steel,k='metal')=>boxes.push([x,z,w,d,h,y,c,k]);
 const D=(x,z,w,d,h,y,c=steel,s='b',k='metal')=>v.push([x,z,w,d,h,y,c,s,k]);
 const cover=(x,z,w,d,h,c=steel)=>{
  const y=lunarFloor(x,z),top=y+h,seam=top-.12,base=y-.62;
  // Keep the collision solid and give the casing and cap separate top surfaces.
  B(x,z,w,d,top,base,c,'invisible');
  D(x,z,w,d,seam,base,c);
  D(x,z,w+.09,d+.09,top,seam,gold);
 };
 for(const [x,z,w,d,h] of lunarStoneSites){
  const y=lunarFloor(x,z);
  B(x,z,w*.80,d*.80,y+h*.76,y-1,steel,'n');
 }
 // An ore conveyor collapsed over the crater. Its two surviving decks have
 // different elevations, with a gap that only the lift pads can clear quickly.
 for(const [side,start,end,top] of [[-1,-28,-5,2.55],[1,8,25,4.25]]){
  const z=-4;
  B((start+end)/2,z,end-start,4.3,top,top-.45,steel);
  for(const x of side<0?[-22,-14,-7]:[10,17,23]){
   const y=lunarFloor(x,z);
   for(const dz of [-1.53,1.53])B(x,z+dz,.54,.62,top-.41,y-1,steel);
  }
  const lip=side<0?start:end;
  const landing=lunarFloor(lip+side*7.2,z);
  for(let i=0;i<16;i++){
   const x=lip+side*(i+.5)*.45,y=top+(landing-top)*(i+1)/16;
   B(x,z,.46,3.85,y,y-.25,steel);
   D(x,z-1.77,.37,.17,y+.025,y,gold);
  }
  const mid=(start+end)/2;
  for(const dz of [-2.03,2.03]){
   D(mid,z+dz,end-start,.10,top+.95,top+.85,gold);
   for(let x=start+.35;x<end;x+=1.9)D(x,z+dz,.11,.14,top+.94,top,steel);
  }
  D(mid,z+.03,end-start-.24,.11,top+.021,top,ivory);
 }
 const hubY=lunarFloor(-33,-16);
 B(-34,-16,8.8,5.7,hubY+.17,hubY-.84,steel);
 B(-34,-18.6,8.9,.45,hubY+3.91,hubY-.62,ivory);
 B(-38.1,-16,.48,5.6,hubY+3.91,hubY-.61,ivory);
 B(-34,-16,8.9,5.7,hubY+4.28,hubY+3.79,steel);
 for(let i=0;i<4;i++)D(-37+i*1.85,-16.4,1.03,.23,hubY+3.70,hubY+3.57,0xc2ebff,'e');
 // South lava tube. The chamber floor and the roof clearance are continuous.
 for(const z of [25.40,32.60]){
  B(-4,z,24,2.3,5.9,1.05,steel,'n');
  for(const x of [-15.5,-10,-4,2,7.5])D(x,z+(z<29?.96:-.96),.24,.18,3.80,2.35,0x9e6b3e);
 }
 B(-4,29,24,8.5,6.9,4.85,steel,'n');
 cover(-19,30,2.5,1.6,1.01,rust);cover(14.8,27.5,2.1,1.36,1.2);
 // Dock 07 and the orienting landing lights on the eastern spur.
 B(34,17,15.4,13.4,.75,.40,steel);
 for(const sign of [-1,1]){
  D(34+sign*7.30,17,.18,12.1,.774,.75,gold);
  for(const x of [29.6,34,38.4])D(x,17+sign*5.80,.68,.12,.81,.75,0x96cdeb,'e');
 }
 B(33,16,3.86,3.20,4.95,1.38,steel,'n');
 for(const sign of [-1,1])for(const side of [-1,1])B(33+sign*2.53,16+side*2.53,.75,.75,1.25,.70,steel);
 // Short baffles on the rim protect both spawn pockets.
 for(const [x,z,w,d,h,c] of [
  [-40,2,1.2,6,2.4,rust],[-38,9,6,1.2,2.1],[-34,23,4,1.13,1.75],
  [-42,-6,1.2,4.4,1.9],[-26,-23,4,1.1,1.6],[-4,-29,4.5,1.2,2],
  [10,-27,1.15,5.1,1.8],[30,-26,3.1,1.2,1.65],[39,-13,1.1,5,2.1,ivory],
  [40,0,1.2,4.5,1.65],[44,10,1.1,3.4,1.71,rust],[22,20,4.3,1.2,1.48],
  [23,28,4.3,1.2,2.14],[39,26,1.2,3.4,2.1,rust],[-8,-1,2.8,2.2,1.39],
  [7,1,2.5,1.75,1.34],[0,17,2.1,2.45,1.30]
 ])cover(x,z,w,d,h,c);
 // The bore rig has four choked footings but a passable central undercroft.
 for(const [x,z] of [[-5,5],[-4,11],[1,4],[2,10]]){
  const y=lunarFloor(x,z);
  B(x,z,1.19,1.22,y+2.25,y-.46,steel);
 }
 for(const site of lunarSecretSites){
  const y=lunarFloor(site.x,site.z);
  B(site.x,site.z,site.code==='locker'?1.74:.82,.58,y+1.16,y-.24,steel);
 }
 return boxes;
}
const lunarSpawnsA=[[-40,-3],[-41,6],[-41,15],[-37,-8],[-28,-25],[-27,23]];
const lunarSpawnsB=[[43,4],[39,9],[43,19],[34,25],[35,-11],[28,-15]];
MAPS[LUNAR_MAP]={
 d:'Low-gravity firefights across a collapsed mining crater. Cross the broken conveyor, drop into the bore, or cut through the south lava tube beneath Meridian Station.',
 H:55,open:1,tb:[-54,-42,54,45],inside:lunarInside,contain:lunarContain,headroom:lunarHeadroom,
 navGround:true,groundHeight:lunarFloor,groundRay:lunarGroundRay,groundGeometry:lunarGroundMesh,groundVertexColors:true,groundSpan:460,
 viewDistance:360,sky:0x03050a,gr:0xa19b92,gt:'regolith',bc:0x79828b,
 fogColor:0x181822,fogN:161,fogF:425,hemi:1.02,hemiC:0xc2d0ec,hemiG:0x806e5b,sunI:1.14,sunC:0xfff1dd,
 lights:[[-34,4.1,-16,0xc6e6ff,2.0,10],[-10,3.1,29,0xff9462,1.8,11],[3,3.25,29,0xffac6d,1.7,10],[-2,-1.6,10,0x65d8ee,4.2,13]],
 fb:[[-41,13],[42,16]],zn:[[-29,-20],[1,13],[25,20]],
 modSpawns:{A:lunarSpawnsA,B:lunarSpawnsB,all:[...lunarSpawnsA,...lunarSpawnsB,[-14,-27],[12,-26],[-23,26],[17,28]]},
 b(){return lunarArenaBoxes(this)},
 post:buildLunarLandmarks
};
function lunarMesh(root,geometry,material,x=0,y=0,z=0){
 const mesh=new THREE.Mesh(geometry,material);
 mesh.position.set(x,y,z);root.add(mesh);
 return mesh;
}
function lunarMaterials(){
 const make=(color,roughness=.59,metalness=.21)=>new THREE.MeshStandardMaterial({color,roughness,metalness,fog:false});
 return {
  ceramic:make(0xc4c5bf),dark:make(0x353c49,.47,.4),foil:make(0xca873b,.34,.64),
  glass:make(0x152f49,.23,.49),red:make(0xa24e3d),
  solar:make(0x243863,.46,.22),
  light:new THREE.MeshBasicMaterial({color:0xa6e6ff,fog:false}),
  beacon:new THREE.MeshBasicMaterial({color:0xff7c44,fog:false})
 };
}
function lunarBox(root,material,x,y,z,w,h,d){
 return lunarMesh(root,new THREE.BoxGeometry(w,h,d),material,x,y,z);
}
function lunarRod(root,material,a,b,r,ends=9){
 const start=V(...a),end=V(...b),delta=end.clone().sub(start);
 const p=start.addScaledVector(delta,.5);
 const rod=lunarMesh(root,new THREE.CylinderGeometry(r,r,delta.length(),ends),material,p.x,p.y,p.z);
 rod.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());
 return rod;
}
function buildMeridianStation(){
 const root=new THREE.Group(),m=lunarMaterials();
 m.solar.emissive.setHex(0x19294c);m.solar.emissiveIntensity=.37;
 m.ceramic.emissive.setHex(0x3d4b61);m.ceramic.emissiveIntensity=.22;
 root.name='Meridian Station';
 const cylinder=(x,y,z,top,bottom,length,material,segments=20)=>lunarMesh(root,new THREE.CylinderGeometry(top,bottom,length,segments),material,x,y,z);
 cylinder(0,0,0,2.55,2.55,6.9,m.dark);
 cylinder(0,.15,0,2.3,2.3,7.5,m.ceramic);
 const ring=lunarMesh(root,new THREE.TorusGeometry(8.7,.52,10,48),m.ceramic,0,-.9,0);
 ring.rotation.x=Math.PI/2;
 const rail=lunarMesh(root,new THREE.TorusGeometry(8.7,.16,8,48),m.dark,0,-.28,0);
 rail.rotation.x=Math.PI/2;
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6,x=Math.cos(a),z=Math.sin(a);
  lunarRod(root,m.dark,[x*1.9,.1,z*1.9],[x*8.7,-.85,z*8.7],.16);
  const module=lunarBox(root,i%3===0?m.foil:m.ceramic,x*8.65,-.78,z*8.65,2.3,1.22,1.22);
  module.rotation.y=-a-Math.PI/2;
  const window=lunarBox(root,m.light,x*9.23,-.78,z*9.23,1.22,.21,.1);
  window.rotation.y=-a-Math.PI/2;
 }
 for(const s of [-1,1]){
  lunarRod(root,m.dark,[s*2.1,2.2,0],[s*25,2.2,0],.31,4);
  lunarRod(root,m.ceramic,[s*2.3,1.67,0],[s*25,1.67,0],.115,6);
  for(let i=0;i<9;i++){
   const x=s*(3.15+i*2.4);
   lunarRod(root,m.dark,[x,1.67,0],[x+s*2.2,2.25,0],.095,5);
  }
  for(const wing of [-1,1])for(let n=0;n<2;n++){
   const holder=new THREE.Group();
   holder.position.set(s*(13.35+n*8.0),2.2,0);holder.rotation.x=-.13*s;root.add(holder);
   const z=wing*4.45;
   lunarBox(holder,m.dark,0,0,z,7.25,.17,8.3);
   for(const face of [-1,1]){
    lunarBox(holder,m.solar,0,face*.11,z,7.06,.08,8.07);
    for(let row=-4;row<=4;row++)lunarBox(holder,m.ceramic,0,face*.165,z+row*.89,7,.025,.035);
   }
   for(let col=-3;col<=3;col++)lunarBox(holder,m.dark,col*1.12,.167,z,.032,.026,8);
   lunarBox(holder,m.foil,0,0,wing*8.64,7.25,.145,.16);
  }
  lunarBox(root,m.beacon,s*25.2,2.26,0,.34,.32,.3);
 }
 cylinder(0,4.1,0,.91,1.82,1.1,m.foil);
 cylinder(0,5.7,0,.68,.68,2.55,m.ceramic);
 lunarRod(root,m.dark,[0,6.9,0],[0,10.86,0],.09);
 lunarBox(root,m.light,0,10.9,0,.22,.22,.22);
 const batches=new Map();
 const point=V(),normal=V(),normalMatrix=new THREE.Matrix3();
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!o.isMesh)return;
  if(!batches.has(o.material))batches.set(o.material,{positions:[],normals:[],indices:[]});
  const batch=batches.get(o.material),offset=batch.positions.length/3;
  const {position,normal:sourceNormal}=o.geometry.attributes;
  normalMatrix.getNormalMatrix(o.matrixWorld);
  for(let i=0;i<position.count;i++){
   point.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);
   normal.fromBufferAttribute(sourceNormal,i).applyNormalMatrix(normalMatrix);
   batch.positions.push(point.x,point.y,point.z);
   batch.normals.push(normal.x,normal.y,normal.z);
  }
  for(let i=0;i<o.geometry.index.count;i++)batch.indices.push(offset+o.geometry.index.getX(i));
  o.geometry.dispose();
 });
 root.clear();
 for(const [material,batch] of batches){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(batch.normals,3));
  geometry.setIndex(batch.indices);
  const mesh=lunarMesh(root,geometry,material);
  mesh.userData.radarHidden=true;mesh.userData.mapResources=[];
 }
 return root;
}
function lunarDishGeometry(radius){
 const steps=14,sectors=42,positions=[],indices=[];
 for(let j=0;j<=steps;j++)for(let i=0;i<=sectors;i++){
  const a=i/sectors*Math.PI*2,r=j/steps*radius;
  positions.push(r*Math.cos(a),r*r/radius*.35,r*Math.sin(a));
  if(i<sectors&&j<steps){
   const k=j*(sectors+1)+i;
   indices.push(k,k+1,k+sectors+1,k+sectors+1,k+1,k+sectors+2);
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();
 return geo;
}
function lunarMark(root,words,x,y,z,rotation,width,height){
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#e4e2d4';ctx.fillRect(0,0,768,192);
 ctx.fillStyle='#293241';ctx.fillRect(0,0,40,192);
 ctx.fillStyle='#9e5237';ctx.fillRect(40,0,18,192);
 ctx.fillStyle='#202a36';ctx.font='bold 88px Arial';ctx.textBaseline='middle';ctx.fillText(words,82,104,660);
 const texture=new THREE.CanvasTexture(canvas);
 texture.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());
 const sign=lunarMesh(root,new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture}),x,y,z);
 sign.rotation.y=rotation;sign.userData.mapResources=[texture];sign.userData.radarHidden=true;return sign;
}
function lunarLavaTube(root,m){
 const xEnds=[-16.8,-16,-15,-13.4,-11.8,-10.2,-8.6,-7,-5.4,-3.8,-2.2,-.6,1,2.6,4.2,5.8,7.4,8.8];
 const positions=[],colors=[],indices=[],uv=[],ink=new THREE.Color();
 const segments=28;
 for(let row=0;row<xEnds.length;row++){
  const x=xEnds[row];
  for(let i=0;i<=segments;i++){
   const angle=i/segments*Math.PI;
   for(const outer of [false,true]){
    const n=Math.sin(x*.56+i*2.3)*.14+Math.sin(x*1.1-i*1.1)*.105;
    const z=29+Math.cos(angle)*((outer?5.9:2.96)+(outer?2.2:1)*n);
    const y=1.09+Math.sin(angle)*(outer?5.65:4.14)+(outer?2.5:.52)*n;
    positions.push(x+(outer?n*.72:0),y,z);
    const strata=.12*Math.sin(y*5.9+x*.27)+.071*Math.cos(y*13.5-x*.39);
    const shade=(outer?.59:.31)+n*.37+strata;
    ink.setRGB(shade,shade*.95,shade*.91);colors.push(ink.r,ink.g,ink.b);
    uv.push(x/2.8,i/segments*4.8);
   }
   if(i===segments)continue;
   const k=(row*(segments+1)+i)*2,next=k+(segments+1)*2;
   if(row<xEnds.length-1)indices.push(k,next,k+2,k+2,next,next+2,k+1,k+3,next+1,k+3,next+3,next+1);
   if(row===0||row===xEnds.length-1)indices.push(k,k+2,k+1,k+1,k+2,k+3);
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const {map,normalMap}=LX.tex('regolith');
 const lava=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.99,map,normalMap,
  normalScale:new THREE.Vector2(.94,.94)});
 const tube=lunarMesh(root,geometry,lava);
 tube.userData.mapResources=[];tube.castShadow=true;tube.receiveShadow=true;
 for(const x of [-15,-9,-3,3,7.2]){
  for(const z of [26.6,31.4]){
   lunarRod(root,m.foil,[x,1.48,z],[x,3.62,z],.11,7);
   lunarBox(root,m.beacon,x,3.50,z,.39,.12,.12);
  }
  lunarRod(root,m.dark,[x,3.62,26.6],[x,4.55,28.25],.10,6);
  lunarRod(root,m.dark,[x,4.55,29.75],[x,3.62,31.4],.10,6);
  lunarRod(root,m.dark,[x,4.55,28.25],[x,4.55,29.75],.10,6);
 }
 lunarRod(root,m.foil,[-15.6,4.36,28.12],[8.2,4.36,28.12],.13,9);
 lunarRod(root,m.foil,[-15.6,4.28,28.55],[8.2,4.28,28.55],.088,8);
 lunarMark(root,'LAVA TUBE',-16.9,3.78,28.91,-Math.PI/2,3.6,.62);
 lunarMark(root,'LAVA TUBE',8.9,3.83,29,Math.PI/2,3.6,.62);
}
function lunarBore(root,m){
 const bore=new THREE.Group(),x=-1.2,z=8.35,y=lunarFloor(x,z);
 bore.position.set(x,y,z);root.add(bore);
 const ring=(size,height,material,thickness)=>lunarMesh(bore,new THREE.TorusGeometry(size,thickness,12,70),material,0,height,0);
 ring(4.72,5.04,m.foil,.31).rotation.x=Math.PI/2;
 ring(4.31,4.69,m.dark,.19).rotation.x=Math.PI/2;
 ring(2.34,8.76,m.dark,.20).rotation.x=Math.PI/2;
 ring(1.46,7.33,m.foil,.16).rotation.x=Math.PI/2;
 ring(1.12,7.24,m.light,.075).rotation.x=Math.PI/2;
 lunarMesh(bore,new THREE.CylinderGeometry(.36,1.24,1.45,12),m.ceramic,0,7.94,0);
 lunarMesh(bore,new THREE.CylinderGeometry(.7,.4,1.62,12),m.dark,0,9.12,0);
 lunarMesh(bore,new THREE.CylinderGeometry(.10,.41,.8,14),m.light,0,6.67,0);
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,x=Math.cos(a),z=Math.sin(a);
  lunarRod(bore,m.dark,[x*4.49,4.78,z*4.49],[x*2.10,8.75,z*2.10],.18,8);
  lunarRod(bore,m.ceramic,[x*4.71,5.03,z*4.71],[x*4.18,4.52,z*4.18],.16,8);
  const light=lunarBox(bore,i%2===0?m.light:m.beacon,x*4.68,4.62,z*4.68,.60,.17,.23);
  light.rotation.y=-a-Math.PI/2;
 }
 for(const [px,pz] of [[-5,5],[-4,11],[1,4],[2,10]]){
  const py=lunarFloor(px,pz);
  lunarRod(root,m.ceramic,[px,py+.26,pz],[x+(px-x)*.84,y+4.66,z+(pz-z)*.84],.38,8);
  lunarBox(root,m.foil,px,py+.34,pz,1.19,.64,1.19);
 }
 const beamMaterial=new THREE.MeshBasicMaterial({color:0x65dcff,transparent:true,opacity:.13,side:THREE.DoubleSide,
  depthWrite:false,blending:THREE.AdditiveBlending});
 const beam=lunarMesh(bore,new THREE.CylinderGeometry(.16,.83,6.04,32,1,true),beamMaterial,0,3.64,0);
 beam.userData.mapResources=[];beam.userData.radarHidden=true;
 const pulse=ring(1.13,.75,m.light,.043);
 pulse.rotation.x=Math.PI/2;
 root.userData.borePulse={beam,pulse};
}
function lunarConsole(root,m,site,index){
 const {x,z,label,code,letter}=site,y=lunarFloor(x,z);
 const locker=code==='locker',width=locker?1.78:.93,face=code==='tube'?-1:1;
 lunarBox(root,m.dark,x,y+.53,z,width,1.16,.63);
 const lampMaterial=new THREE.MeshBasicMaterial({color:0x70b7c6});
 const lamp=lunarBox(root,lampMaterial,x,y+.84,z+face*.324,width*.53,.13,.024);
 lamp.userData.mapResources=[];
 lunarBox(root,m.foil,x,y+.13,z,width+.06,.145,.66);
 lunarBox(root,m.ceramic,x,y+1.11,z,width+.05,.11,.68);
 lunarMark(root,letter?label+'  /  '+letter:label,x,y+.61,z+face*.327,face<0?Math.PI:0,width*.87,.218);
 if(locker){
  lunarMark(root,'TRACE  /  BORE  /  RETURN',x,y+1.28,z+.26,0,2.16,.30);
  const keyshooter=buildGun('KEY');
  keyshooter.position.set(x,y+1.31,z);keyshooter.rotation.set(.34,Math.PI/2,0);keyshooter.scale.setScalar(.8);
  keyshooter.visible=false;root.add(keyshooter);
  root.userData.lunarDisplay=keyshooter;
 }
 root.userData.lunarLamps[index]=lamp;
}
function buildLunarLandmarks(root){
 const m=lunarMaterials(),random=MK.rnd(2890);
 const station=buildMeridianStation();
 station.position.set(-46,48,-149);station.rotation.set(.53,-.43,-.30);station.scale.setScalar(.94);
 root.add(station);root.userData.meridian=station;
 const earth=jovianEarth();
 earth.position.set(73,58,-183);earth.rotation.y=-1.04;earth.scale.setScalar(.88);
 earth.userData.mapResources=[];earth.userData.radarHidden=true;root.add(earth);
 const altarY=lunarFloor(-34,-17);
 const dish=new THREE.Group();
 dish.position.set(-34,altarY+5.26,-16);dish.rotation.set(-.76,.25,.33);
 const reflector=lunarMesh(dish,lunarDishGeometry(3.7),m.ceramic);
 m.ceramic.side=THREE.DoubleSide;
 const rim=lunarMesh(dish,new THREE.TorusGeometry(3.7,.08,7,42),m.dark,0,1.30,0);
 rim.rotation.x=Math.PI/2;
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2+.35;
  lunarRod(dish,m.dark,[3.31*Math.cos(a),1.01,3.31*Math.sin(a)],[0,2.94,0],.071);
 }
 lunarMesh(dish,new THREE.CylinderGeometry(.21,.39,.60,12),m.foil,0,2.96,0);
 lunarBox(root,m.dark,-34,altarY+4.61,-16,2.6,.67,2.2);
 root.add(dish);
 lunarMark(root,'MERIDIAN RELAY',-34,altarY+3.41,-13.11,0,4.0,.75);
 const pad=lunarMesh(root,new THREE.RingGeometry(4.66,4.79,64,1,Math.PI*.12,Math.PI*1.76),
  new THREE.MeshBasicMaterial({color:0xc2a150}),33,.769,16);
 pad.rotation.x=-Math.PI/2;pad.userData.mapResources=[];
 const lander=new THREE.Group();
 lander.position.set(33,.75,16);root.add(lander);
 const descent=lunarMesh(lander,new THREE.CylinderGeometry(2.10,1.48,1.28,8),m.foil,0,1.89,0);
 descent.rotation.y=Math.PI/8;
 lunarMesh(lander,new THREE.CylinderGeometry(1.38,1.98,1.67,8),m.ceramic,0,3.23,0).rotation.y=Math.PI/8;
 lunarBox(lander,m.glass,0,3.31,-1.66,1.72,.48,.16);
 lunarBox(lander,m.dark,0,3.34,1.66,1.02,1.08,.19);
 lunarBox(lander,m.light,0,3.99,1.35,1.31,.13,.12);
 lunarMesh(lander,new THREE.CylinderGeometry(.48,.75,.57,12),m.dark,0,1.0,0);
 lunarRod(lander,m.dark,[.6,4.03,.15],[1.64,5.14,.15],.045);
 lunarMesh(lander,new THREE.SphereGeometry(.11,8,6),m.beacon,1.64,5.14,.15);
 for(const x of [-1,1])for(const z of [-1,1]){
  lunarRod(lander,m.ceramic,[x*1.31,2.28,z*1.31],[x*2.7,.31,z*2.7],.14);
  lunarRod(lander,m.dark,[x*1.32,1.65,z*1.28],[x*2.51,.66,z*2.51],.075);
  lunarMesh(lander,new THREE.CylinderGeometry(.48,.65,.16,12),m.dark,x*2.7,.095,z*2.7);
 }
 lunarBore(root,m);lunarLavaTube(root,m);
 root.userData.lunarLamps=[];
 root.userData.lunarQuest={stage:0,seats:new Map()};
 lunarSecretSites.forEach((site,i)=>lunarConsole(root,m,site,i));
 for(const [x,z] of lunarJumpPads){
  const y=x<0?2.55:4.25;
  lunarMesh(root,new THREE.CylinderGeometry(1.48,1.54,.11,24),m.dark,x,y+.059,z);
  const rim=lunarMesh(root,new THREE.TorusGeometry(1.15,.063,8,32),m.light,x,y+.117,z);
  rim.rotation.x=Math.PI/2;
  lunarMark(root,'LIFT',x,y+.12,z,0,1.0,.25).rotation.x=-Math.PI/2;
 }
 for(const lip of [-5,8]){
  for(const [offset,length,twist] of [[-1.18,3.3,.54],[.98,2.2,.76]]){
   const sign=lip<0?1:-1,y=lip<0?2.33:4.02;
   lunarRod(root,m.dark,[lip,-.13+y,-4+offset],[lip+sign*length,y-1.82,-4+offset+twist],.15,5);
   lunarRod(root,m.beacon,[lip+sign*.42,y-.37,-4+offset],[lip+sign*.82,y-.56,-4+offset+.15],.047,6);
  }
 }
 const markerPose=new THREE.Object3D();
 const makeMarkers=(w,h,d,material,count)=>{
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(w,h,d),material,count);
  mesh.userData.radarHidden=true;root.add(mesh);
  return mesh;
 };
 const posts=makeMarkers(.17,1.04,.27,m.dark,64),amber=makeMarkers(.21,.17,.20,m.beacon,16),blue=makeMarkers(.21,.17,.20,m.light,48);
 for(let i=0;i<64;i++){
  const a=i/64*Math.PI*2,r=lunarRimRadius(a)-.025,x=49*r*Math.cos(a),z=2+42*r*Math.sin(a);
  const y=lunarFloor(x,z),warm=i%4===0;
  markerPose.position.set(x,y+.44,z);markerPose.rotation.y=Math.PI/2-a;markerPose.updateMatrix();
  posts.setMatrixAt(i,markerPose.matrix);
  markerPose.position.y=y+.87;markerPose.updateMatrix();
  (warm?amber:blue).setMatrixAt(warm?i/4:i-Math.floor(i/4)-1,markerPose.matrix);
 }
 const boulderGeo=new THREE.IcosahedronGeometry(1,2),positions=boulderGeo.attributes.position;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
  const warp=.85+.18*Math.sin(x*29+y*12+z*27)+.16*Math.sin(y*24+z*32);
  positions.setXYZ(i,x*warp,y*warp,z*warp);
 }
 boulderGeo.computeVertexNormals();
 const stone=LX.patch(new THREE.MeshStandardMaterial({roughness:.98,map:gTex('regolith')}),{macro:true});
 const natural=430;
 const rocks=new THREE.InstancedMesh(boulderGeo,stone,natural+lunarStoneSites.length);
 const pose=new THREE.Object3D(),ink=new THREE.Color();
 rocks.userData.mapResources=[];rocks.userData.radarHidden=true;
 for(let i=0;i<rocks.count;i++){
  if(i<natural){
   const a=random()*Math.PI*2,small=i>=285;
   const rim=lunarRimRadius(a),r=small?random()**.52*rim:rim+.22+random()**1.68*2.44;
   const x=49*r*Math.cos(a),z=2+42*r*Math.sin(a);
   const excluded=Math.abs(x-34)<10&&Math.abs(z-17)<9||Math.abs(x+4)<13&&Math.abs(z-29)<6;
   const size=small?(excluded?.001:.062+random()**2.1*.20):.24+random()**4.0*4.8;
   pose.position.set(x,lunarFloor(x,z)-size*.19,z);
   pose.rotation.set(random()*1.2,random()*Math.PI*2,random()*.9);
   pose.scale.set(size*(.85+random()*.7),size*(.48+random()*.62),size*(.88+random()*.5));
  }else{
   const [x,z,w,d,h]=lunarStoneSites[i-natural];
   pose.position.set(x,lunarFloor(x,z)+h*.15,z);
   pose.rotation.set(.18,(i%4)*.4,.05);
   pose.scale.set(w*.62,h*.86,d*.64);
  }
  pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);
  const shade=.42+random()*.28;
  rocks.setColorAt(i,ink.setRGB(shade,shade*.96,shade*.92));
 }
 root.add(rocks);
 const owned=Object.values(m);
 root.traverse(o=>{
  if(o.material&&owned.includes(o.material)){
   o.userData.mapResources=[];
   o.castShadow=o.receiveShadow=o!==reflector&&!o.isInstancedMesh;
  }
 });
}

const lunarKitSize=9;
function lunarQuestActive(){
 return sel.map===LUNAR_MAP&&mode!=='Zombies'&&!practiceSession&&!window.SD_MOD_SESSION&&run&&!over;
}
function lunarSiteReach(player,index,tolerance=0){
 const site=lunarSecretSites[index];
 if(!site||!player||player.dead||Math.hypot(player.x-site.x,player.z-site.z)>2.06+tolerance)return false;
 return Math.abs(player.y-lunarFloor(site.x,site.z))<1.33+tolerance;
}
function lunarQuestPrompt(){
 if(!lunarQuestActive()||paused||P.dead||ST.mapOn||SK.tablet)return '';
 const index=lunarSecretSites.findIndex((_site,i)=>lunarSiteReach(P,i));
 if(index<0)return '';
 const stage=mapG.userData.lunarQuest.stage;
 if(index===3)return stage===3?'Recover Keyshooter':stage===4?'Locker empty':'Inspect Dock 07 locker';
 return index<stage?'Inspect '+lunarSecretSites[index].label.toLowerCase():'Use '+lunarSecretSites[index].label.toLowerCase()+' terminal';
}
function lunarQuestDisplay(stage,index){
 const data=mapG?.userData;
 if(!data?.lunarQuest)return;
 const quest=data.lunarQuest,advanced=stage>quest.stage;
 quest.stage=stage;
 for(let i=0;i<data.lunarLamps.length;i++)data.lunarLamps[i].material.color.setHex(i<stage?0x83fbd2:0x70b7c6);
 data.lunarDisplay.visible=stage===3;
 if(advanced&&stage===index+1){
  msg(lunarSecretSites[index].message,3.7);
  beep(490+index*92,.16,'sine',.072);
  if(index===3&&!P.dead&&!wp.some(weapon=>weapon.lunarKit)){
   const weapon=eff('KEY',[]);
   Object.assign(weapon,{d:57,r:.53,m:lunarKitSize,mag:lunarKitSize,rs:0,res:0,lunarKit:true});
   wp.push(weapon);swap(wp.length-1);
  }
 }else if(index===3&&stage<3){
  msg('Dock 07 interlock · trace, bore, return',3.7);
 }else if(stage===4){
  msg('Dock 07 locker empty',2.1);
 }else if(index>stage){
  msg(stage===0?'No trace on file · try Meridian Relay':'Sequence incomplete · check the previous terminal',3.2);
 }else{
  msg('Terminal already recorded',2.0);
 }
}
function lunarUseLocal(){
 if(!lunarQuestActive()||paused||P.dead)return false;
 const index=lunarSecretSites.findIndex((_site,i)=>lunarSiteReach(P,i));
 if(index<0)return false;
 const quest=mapG.userData.lunarQuest;
 if(netOn&&!isHost)netSend({t:'lunar-use',node:index});
 else lunarQuestDisplay(quest.stage==index?quest.stage+1:quest.stage,index);
 return true;
}
function lunarUseFromGuest(data,link){
 if(!lunarQuestActive()||!isHost)return;
 const player=bots.find(b=>b.net&&b.id===link.peer&&b.al);
 const pose=player&&{x:player.tx??player.x,y:player.ty??player.y,z:player.tz??player.z};
 if(!lunarSiteReach(pose,data.node,.6))return;
 const seats=mapG.userData.lunarQuest.seats,stage=seats.get(link.peer)||0;
 const next=data.node===stage?stage+1:stage;
 seats.set(link.peer,next);
 if(next===4&&stage===3&&link.vt)link.vt.lunarRounds=lunarKitSize;
 sendMatchPacket(link,{t:'lunar-state',to:link.peer,node:data.node,stage:next});
}

/* The finale and Decay share the same fracture geometry and resting pose. */
const MOON_REMAINS_AGE=4.85;
const lunarFractureVertex=`
 attribute float innerFace;
 varying vec3 crust,localNormal,worldPosition;
 varying float core;
 void main(){
  crust=position;localNormal=normal;core=innerFace;
  worldPosition=(modelMatrix*vec4(position,1.0)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPosition,1.0);
 }
`;
const lunarFractureFragment=LX.NOISE+`
 uniform float heat, veil;
 varying vec3 crust,localNormal,worldPosition;
 varying float core;
 float crater(vec3 point,vec3 center,float radius){
  float r=length(point-normalize(center))/radius;
  return -.20*(1.0-smoothstep(.18,.86,r))+.13*exp(-pow((r-.93)*8.0,2.0));
 }
 void main(){
  vec3 n=normalize(crust),sun=normalize(vec3(-.57,.56,.69));
  float sunlight=.10+.9*max(0.0,dot(normalize(localNormal),sun));
  vec2 field=vec2(n.x+n.z*.42,n.y-n.z*.62);
  float maria=lxFbm(field*9.1+3.8);
  float bedrock=lxN(field*22.0+n.z*11.0),grains=lxN(field*96.0-n.z*29.0);
  float value=.59+smoothstep(.25,.56,maria)*.24+bedrock*.17+grains*.09;
  value+=crater(n,vec3(-.60,-.46,1.),.20)+crater(n,vec3(.37,.21,1.),.25)
       + crater(n,vec3(-.27,.62,.9),.14)+crater(n,vec3(.52,-.35,.49),.30)
       + crater(n,vec3(-.81,.03,.54),.096)+crater(n,vec3(.13,-.52,1.),.11)
       + crater(n,vec3(.55,.67,.91),.083);
  float rim=pow(1.0-max(0.0,dot(n,normalize(cameraPosition-worldPosition))),2.0);
  vec3 surface=vec3(.88,.85,.80)*(max(.23,value)*sunlight+rim*.052);
  float veins=lxFbm(crust.xy*10.0+crust.z*13.0);
  float scar=lxN(crust.yz*22.0+crust.x*25.0);
  float ore=.49*veins+.51*scar;
  float innerLight=.47+.53*max(0.0,dot(normalize(n*.62+normalize(localNormal)*.38),sun));
  vec3 interior=mix(vec3(.071,.064,.058),vec3(.235,.197,.169),smoothstep(.22,.68,ore))*innerLight;
  float lava=smoothstep(.31,.72,ore)*(.64+.36*lxN(crust.xz*42.0));
  interior+=heat*mix(vec3(.72,.059,.009),vec3(3.54,1.22,.27),lava);
  vec3 ink=mix(surface,interior,core);
  gl_FragColor=vec4(mix(ink,vec3(.48,.52,.56),veil),1.0);
 }
`;
let moonFractureData;
function lunarFracture(){
 if(moonFractureData)return moonFractureData;
 const directions=[
  [-.72,.64,.64],[-.65,-.16,.8],[-.36,-.68,.47],[.13,-.3,1.0],
  [.51,.24,.82],[.65,.83,.19],[.13,.98,-.06],[-.79,.29,-.87],
  [-.46,-.73,-.63],[.36,-.65,-.64],[.93,-.38,-.16],[.47,.34,-.83],
  [.32,.31,1.1],[.86,.12,.61],[-.12,-.97,.11],[-.13,.28,-1]
 ].map(v=>V(...v).normalize());
 const shape=new THREE.IcosahedronGeometry(1,34);
 const attr=shape.attributes.position,sections=directions.map(()=>({vertices:[],inner:[],border:new Map()}));
 const label=p=>[p.x,p.y,p.z].map(n=>Math.round(n*100000)).join('/');
 const at=i=>V().fromBufferAttribute(attr,i);
 for(let i=0;i<attr.count;i+=3){
  const a=at(i),b=at(i+1),c=at(i+2),center=a.clone().add(b).add(c).normalize();
  let best=-1,id=0;
  for(let j=0;j<directions.length;j++){
   const score=center.dot(directions[j])+.026*Math.sin(center.x*18+center.y*15+j)*Math.sin(center.z*14-j);
   if(score>best){id=j;best=score}
  }
  const {vertices,inner,border}=sections[id];
  vertices.push(...a.toArray(),...b.toArray(),...c.toArray());inner.push(0,0,0);
  for(const [start,end] of [[a,b],[b,c],[c,a]]){
   const p=label(start),q=label(end),key=p<q?p+'|'+q:q+'|'+p;
   if(border.has(key))border.delete(key);else border.set(key,[start,end]);
  }
 }
 shape.dispose();
 moonFractureData=sections.map(({vertices,inner,border},i)=>{
  const dir=directions[i],point=dir.clone().multiplyScalar(.21+(i%3)*.045);
  const addFace=(a,b,c)=>{vertices.push(...a.toArray(),...b.toArray(),...c.toArray());inner.push(1,1,1)};
  const shelf=p=>{
   const noise=Math.sin(p.x*35+p.z*21)*Math.cos(p.y*24-p.x*16);
   return p.clone().lerp(point,.388+noise*.10).addScaledVector(dir,.06*noise);
  };
  for(const [a,b] of border.values()){
   const aa=shelf(a),bb=shelf(b);
   addFace(b,a,aa);addFace(b,aa,bb);addFace(bb,aa,point);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('innerFace',new THREE.Float32BufferAttribute(inner,1));
  geometry.computeVertexNormals();
  const n=geometry.attributes.normal,p=geometry.attributes.position;
  for(let j=0;j<inner.length;j++)if(!inner[j])n.setXYZ(j,p.getX(j),p.getY(j),p.getZ(j));
  return {geometry,direction:dir};
 });
 return moonFractureData;
}
function createFracturedMoon(veil=0){
 const root=new THREE.Group(),heat={value:0};
 root.name='Selenic Moon fracture';
 const material=new THREE.ShaderMaterial({
  vertexShader:lunarFractureVertex,fragmentShader:lunarFractureFragment,side:THREE.DoubleSide,
  uniforms:{heat,veil:{value:veil},uLxNoise:{value:LX.noiseTexture()}}
 });
 const pieces=lunarFracture().map(({geometry,direction},i)=>{
  const node=new THREE.Group(),pivot=direction.clone().multiplyScalar(.67);
  node.position.copy(pivot);root.add(node);
  const piece=lunarMesh(node,geometry.clone(),material,...pivot.clone().negate().toArray());
  piece.userData.radarHidden=true;piece.userData.mapResources=[];
  const departure=direction.clone().multiplyScalar([.18,.26,.39,.20,.24,.45,.29][i%7]);
  if(i===12)departure.set(1.08,.78,.22);
  if(i===13)departure.set(1.31,.32,-.10);
  if(i===5)departure.set(.59,.77,-.19);
  return {node,pivot,departure,spin:V((i%4-1.5)*.17,Math.sin(i*9)*.34,Math.cos(i*13)*.34)};
 });
 const random=MK.rnd(9673),rocks=[];
 for(let i=0;i<143;i++){
  const dir=i<103?V(.51+random()*.83,.22+random()*.68,(random()-.55)*.78).normalize():
   V(random()-.5,random()-.5,random()-.5).normalize();
  const start=.54+random()*.54,speed=(i<103?.45: .17)+random()**1.6*(i<103?1.83:1.08);
  rocks.push({dir,start,speed,size:(.014+random()**2.7*.079)*(i<103?1:.78),turn:random()*6.28});
 }
 const rockMaterial=new THREE.MeshBasicMaterial({color:0xffffff});
 const debris=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),rockMaterial,rocks.length);
 debris.frustumCulled=false;debris.userData.radarHidden=true;debris.userData.mapResources=[];
 root.add(debris);
 return {root,pieces,heat,debris,rocks,pose:new THREE.Object3D(),veil};
}
function poseFracturedMoon(moon,age){
 const {pieces,debris,rocks,pose,heat,veil}=moon;
 const spread=age<=0?0:1-Math.exp(-age*.48);
 const color=new THREE.Color(),atmosphere=new THREE.Color(.48,.52,.56);
 heat.value=age<=0?0:Math.exp(-age*1.12)*1.37;
 for(const {node,pivot,departure,spin} of pieces){
  node.position.copy(pivot).addScaledVector(departure,spread);
  node.rotation.set(spin.x*spread,spin.y*spread,spin.z*spread);
 }
 debris.visible=age>.02;
 if(!debris.visible)return;
 const eject=1-Math.exp(-age*.53);
 for(let i=0;i<rocks.length;i++){
  const {dir,start,speed,size,turn}=rocks[i],warmth=Math.exp(-age*(.82+(i%19)*.086));
  pose.position.copy(dir).multiplyScalar(start+speed*eject);
  pose.scale.set(size*1.31,size*(.66+(i%6)*.11),size*.87);
  pose.rotation.set(turn+age*.31,turn*.42+age*.34,turn*.85);
  pose.updateMatrix();debris.setMatrixAt(i,pose.matrix);
  const gray=.27+(i%13)*.029;
  debris.setColorAt(i,color.setRGB(gray+warmth*.76,gray*.94+warmth*.29,gray*.91+warmth*.07)
   .lerp(atmosphere,veil));
 }
 debris.instanceMatrix.needsUpdate=true;debris.instanceColor.needsUpdate=true;
}
const decayMoonDirection=V(5,97,-138).normalize();
function addDecayMoon(root){
 const moon=createFracturedMoon(.24);
 // The broad piece and the fan above its right limb match the orbital shot.
 root.userData.distantMoon=moon.root;
 moon.root.quaternion.setFromUnitVectors(V(0,0,1),decayMoonDirection.clone().negate());
 poseFracturedMoon(moon,MOON_REMAINS_AGE);
 root.add(moon.root);
}

/* ===================== Arena skies ===================== */
/* Sky rays are reconstructed from the active camera, including scoped and XR views.
   The fullscreen triangle sits at far depth and has no world-space dome to clip. */
var SKY_SUN={Switchyard:[-.78,.37,.29],Derby:[.18,.69,-.34],Blockfort:[.45,.75,-.35],Pillars:[-.2,.92,.3],Canyon:[-.86,.2,.3],Suburbia:[.3,.7,.5],Boomtown:[.6,.5,-.4],Rust:[.1,.85,-.5],Decay:[-.3,.55,.2],London:[.38,.6,.5],'Dry Dock':[.55,.3,-.45],'Hollow Estate':[-.5,.55,.4],Shardworks:[-.61,.39,-.44],'Practice Range':[.19,.85,-.49],'Selenic Outpost':[-.58,.45,-.68]};
const skyDirections=new Map();
function skyDir(key=sel.map){
 if(!skyDirections.has(key)){
  const d=SKY_SUN[key]||[.45,.7,.3],length=Math.hypot(...d);
  skyDirections.set(key,d.map(v=>v/length));
 }
 return skyDirections.get(key);
}
const skyLook={
 Blockfort:[0x397bc6,0xb6cadf,0xffedce],
 Pillars:[0x267aca,0xa9d6e6,0xfff4dc],
 Canyon:[0x252c56,0xd27e64,0xffb166,0,.27],
 Suburbia:[0x358acb,0xb4d6e8,0xfff6db],
 Boomtown:[0x8b754e,0xc89662,0xffdba2,0,.52],
 Rust:[0x528fc3,0xd8c3a1,0xfff1ce],
 Decay:[0x475761,0xa2aba6,0xe0e2d1,0,.74],
 London:[0x397fc2,0xb3d0e2,0xfff1d1],
 'Dry Dock':[0x343f68,0xda9a79,0xffb86d,0,.24],
 'Classic Crossroads':[0x447eae,0xb9cacc,0xffe5aa],
 Switchyard:[0x384d70,0xd6aa8e,0xffbd7e,0,.20],
 Derby:[0x0d1428,0x52576e,0xb7bee1,.52,.54],
 Shardworks:[0x336c96,0xa5bbb5,0xffd68a],
 Crash:[0x387bb7,0xc1d8e7,0xfff5dc],
 'Practice Range':[0x387bb7,0xc1d8e7,0xfff5dc],
 'Hollow Estate':[0x050918,0x333443,0xcddcfb,1,.37],
 'Jovian Terminus':[0x040610,0x664d5b,0xffc683,.78,.15],
 'Selenic Outpost':[0x010206,0x03050a,0xfff1df,1,0]
};
function gfxSky(M){
 skyM=makeMapSky(M,sel.map,true);
 mapG.add(skyM);
 if(sel.map==='Decay')addDecayMoon(mapG);
}
const skyVertex=`
 varying vec2 rayUV;
 void main(){rayUV=position.xy;gl_Position=vec4(position.xy,1.0,1.0);}
`;
const skyFragment=LX.NOISE+`
 varying vec2 rayUV;
 uniform mat4 inverseProjection, worldCamera;
 uniform vec3 zenith, horizon, nadir, sunDirection, sunColor, cloudLight, cloudDark;
 uniform vec3 skyTint, moonDirection;
 uniform float time, opacity, cover, cloudScale, wind, stars, weather, body, vacuum, bakeSky;
 uniform sampler2D tStars;
 float starField(vec3 ray){
  vec2 uv=vec2(atan(ray.z,ray.x)*.159154943+.5,asin(clamp(ray.y,-1.,1.))*.318309886+.5);
  return texture2D(tStars,uv).r;
 }
 float cloudMass(vec2 p){
  float large=lxN(p*.57+vec2(7.,13.));
  vec2 bend=vec2(lxN(p*.92+5.4),lxN(p*.81+13.7))-.5;
  float form=lxFbm(p*1.65+bend*2.25);
  float edge=lxN(p*8.5+bend*1.9+21.4);
  return large*.48+form*.44+edge*.08;
 }
 void main(){
  vec3 ray;
  if(bakeSky>.5){
   float a=rayUV.x*3.14159265;
   float b=rayUV.y*1.57079633;
   ray=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
  }else{
   vec3 viewRay=(inverseProjection*vec4(rayUV,0.,1.)).xyz;
   ray=normalize(mat3(worldCamera)*viewRay);
  }
  float up=ray.y;
  float sun=max(dot(ray,sunDirection),0.0);
  vec3 ink=mix(horizon,zenith,pow(clamp(up,0.0,1.0),.46));
  ink=mix(ink,nadir,smoothstep(0.0,.57,-up));
  float haze=pow(max(0.0,1.0-abs(up)),4.0);
  ink+=sunColor*(.108*pow(sun,6.0)*haze*(1.0-vacuum)+.022*pow(sun,40.0));
  if(stars>0.0){
   float galactic=pow(max(0.0,1.0-abs(dot(ray,normalize(vec3(.37,.64,.42))))),13.0);
   float mottling=lxFbm(ray.xz*7.0+ray.y*5.0);
   ink+=vec3(.024,.030,.047)*stars*galactic*mottling;
   if(bakeSky<.5)ink+=vec3(.80,.87,1.)*starField(ray)*stars*mix(.33+.67*smoothstep(-.03,.30,up),1.,vacuum);
  }
  if(body>1.5){
   // The view from Jovian Terminus grazes Jupiter's banded limb.
   vec3 axis=normalize(vec3(-.62,-.24,-.68));
   float align=dot(ray,axis);
   const float radius=.465;
   float hit=align*align-(1.-radius*radius);
   if(hit>0.0&&align>0.0){
    vec3 normal=normalize(ray*(align-sqrt(hit))-axis);
    float bands=normal.y*24.0+normal.x*3.0+lxFbm(normal.xz*16.0)*2.7;
    float band=.5+.5*sin(bands+sin(bands*2.4)*.6);
    vec3 gas=mix(vec3(.30,.125,.075),vec3(.78,.57,.40),band);
    float stripe=lxN(vec2(normal.x*4.0,bands*1.4));
    gas*=.74+stripe*.52;
    ink=gas*(.22+.76*max(0.0,dot(normal,normalize(vec3(-.4,.75,.6)))))+vec3(.08,.044,.029)*pow(1.-sqrt(hit)/radius,3.0);
   }
  }else if(body>.5){
   float facing=dot(ray,moonDirection);
   const float radius=.045;
   float hit=facing*facing-(1.-radius*radius);
   if(hit>0.0&&facing>0.0){
    vec3 normal=normalize(ray*(facing-sqrt(hit))-moonDirection);
    float maria=lxFbm(normal.xy*10.0+normal.z*3.0);
    float grain=lxN(normal.xy*24.0+normal.z*6.0);
    ink=vec3(.78,.82,.86)*(.44+.46*max(.0,dot(normal,normalize(vec3(-.3,.48,.68)))))*(.58+.48*maria+.11*grain);
   }
  }else{
   float disk=smoothstep(.99972,.99984,sun);
   ink+=sunColor*(disk*mix(2.05,3.8,vacuum)*(1.0-weather*.7)+.19*pow(sun,320.));
  }
  if(opacity>0.0&&up>-.035){
   float reciprocal=1.0/(max(up,0.)+.21);
   vec2 drift=vec2(1.,.27)*wind*time*.021;
   vec2 p=ray.xz*reciprocal*cloudScale*1.24+drift+vec2(2.2,5.6);
   float mass=cloudMass(p);
   vec2 cirrus=ray.xz*reciprocal*vec2(cloudScale*1.7,cloudScale*6.8)+drift*.52+vec2(15.,9.);
   float highMass=lxFbm(cirrus+lxN(cirrus*.75)*1.3);
   float wisps=smoothstep(.49,.67,highMass)*(1.-weather*.70);
   ink=mix(ink,mix(horizon,cloudLight,.50),wisps*.26*smoothstep(-.015,.22,up));
   float base=mix(cover*.91,cover*.75,weather);
   float density=smoothstep(base-.065,base+.075,mass);
   float shadow=cloudMass(p+sunDirection.xz*.47+vec2(.05,.03));
   float lit=clamp(.66+(mass-shadow)*4.5-density*mix(.18,.36,weather),0.,1.);
   vec3 cloud=mix(cloudDark,cloudLight,lit);
   float silver=pow(sun,34.)*smoothstep(.0,.31,density)*(1.-smoothstep(.18,.72,density));
   cloud+=sunColor*(pow(sun,22.)*(1.-density)*.13+silver*.31)*(1.-weather*.68);
   float coverage=density*opacity*smoothstep(-.035,.18,up);
   ink=mix(ink,mix(cloud,horizon,haze*.36),coverage);
  }
  gl_FragColor=vec4(ink*skyTint,1.0);
 }
`;
let starAtlas;
function skyStarAtlas(){
 if(starAtlas)return starAtlas;
 const width=2048,height=1024,data=new Uint8Array(width*height*4);
 const random=MK.rnd(813529);
 for(let i=0;i<2150;i++){
  const polar=Math.asin(random()*2-1),y=(polar/Math.PI+.5)*height;
  const x=random()*width,bright=random()**3;
  const radius=.62+bright*.71;
  const spreadX=radius/Math.max(.22,Math.cos(polar));
  for(let dy=Math.floor(y-radius*2);dy<=y+radius*2;dy++)for(let dx=Math.floor(x-spreadX*2);dx<=x+spreadX*2;dx++){
   if(dy<0||dy>=height)continue;
   const d=((dx+.5-x)/spreadX)**2+((dy+.5-y)/radius)**2;
   const level=Math.round((13+bright*188)*Math.exp(-d*1.9));
   const k=(dy*width+(dx+width)%width)*4;
   data[k]=Math.min(255,data[k]+level);
  }
 }
 const texture=new THREE.DataTexture(data,width,height);
 texture.wrapS=THREE.RepeatWrapping;
 texture.magFilter=THREE.LinearFilter;
 texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 return starAtlas=texture;
}
function makeMapSky(M,name,refreshEnvironment=false){
 const fx=LX.FX[name]||LX.FXD,c=fx.cl;
 const look=skyLook[name]||[0x477fb4,M.sky,0xffeccb,M.skyk==='night'?.8:0];
 const [blue,air,sun,star=0,weather=0]=look;
 const vacuum=name===LUNAR_MAP,body=name===JUPITER_MAP?2:name==='Hollow Estate'?1:0;
 const color=new THREE.Color(0xffffff);
 const uniform=value=>({value});
 const uniforms={
  inverseProjection:uniform(new THREE.Matrix4()),worldCamera:uniform(new THREE.Matrix4()),bakeSky:uniform(0),
  uLxNoise:uniform(LX.noiseTexture()),tStars:uniform(star?skyStarAtlas():LX.noiseTexture()),time:LX.U.time,skyTint:uniform(color),
  zenith:uniform(new THREE.Color(blue)),horizon:uniform(new THREE.Color(air)),nadir:uniform(new THREE.Color(M.sky)),
  sunDirection:uniform(V(...skyDir(name))),sunColor:uniform(new THREE.Color(sun)),moonDirection:uniform(V(...skyDir(name))),
  cloudLight:uniform(new THREE.Color(...c[4]).multiplyScalar(.98-weather*.28)),
  cloudDark:uniform(new THREE.Color(...c[5]).multiplyScalar(.65)),
  opacity:uniform(vacuum?0:Math.min(.98,c[1]*1.5)),cover:uniform(c[0]),cloudScale:uniform(c[3]),wind:uniform(c[2]),
  stars:uniform(star),weather:uniform(weather),body:uniform(body),vacuum:uniform(vacuum?1:0)
 };
 const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const material=new THREE.ShaderMaterial({vertexShader:skyVertex,fragmentShader:skyFragment,uniforms,depthWrite:false});
 material.color=color; // World weather and the zombie event tint this uniform.
 const sky=new THREE.Mesh(geometry,material);
 sky.renderOrder=100;sky.frustumCulled=false;
 sky.userData.mapResources=[];sky.userData.radarHidden=true;
 sky.onBeforeRender=(_renderer,_scene,camera)=>{
  uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
  uniforms.worldCamera.value.copy(camera.matrixWorld);
 };
 if(refreshEnvironment&&LX.pbr)bakeSkyEnvironment(sky);
 return sky;
}
function bakeSkyEnvironment(sky){
 const previous=R.getRenderTarget(),scene=new THREE.Scene(),camera=new THREE.Camera();
 const probe=new THREE.WebGLRenderTarget(256,128,{depthBuffer:false});
 probe.texture.mapping=THREE.EquirectangularReflectionMapping;
 const uniforms=sky.material.uniforms;
 try{
  if(!LX.pm)LX.pm=new THREE.PMREMGenerator(R);
  uniforms.bakeSky.value=1;scene.add(sky);
  R.setRenderTarget(probe);R.render(scene,camera);R.setRenderTarget(previous);
  const env=LX.pm.fromEquirectangular(probe.texture);
  LX.envRT?.dispose();LX.envRT=env;S.environment=env.texture;
 }finally{
  uniforms.bakeSky.value=0;scene.remove(sky);R.setRenderTarget(previous);probe.dispose();
 }
}

/* @sd-end */
;
