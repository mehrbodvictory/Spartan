/* @sd-source js/interface.js */
/* ######## interface.js ######## */
/* ===================== mastery.js ===================== */
/* ---------- Progression: levels 1-55, prestige 1-10, Prestige Master (to 1250), unlocks, weapon mastery, camos ---------- */
var UNL={TEA:38,AR:1,MG:1,SMG:8,BR:16,MP:24,SG:32,'Extended Mag':2,'Compensator':6,'Laser Sight':12,'Fast Hands':18,'Long Barrel':28,'Hollow Point':40,Frag:1,Impact:22,Marathon:4,Scavenger:14,Overshield:26,'Spring Legs':36,'Second Wind':44,'Hardline':50,'Run & Gun':10,'Semtex':18,'Quick Fix':16,VMP:20,RG:30,CY:34,CT:12,MVR:1,TRB:22,TUR:26,SW:21,LT:28,PD:38};
var CATS={Rifles:['AR','MVR','TRB','TUR','BR','VA','OH','SW','PD','SN'],'Close Quarters':['SMG','SG','VMP','BP','KTS','RD','LT','DS'],Sidearms:['CT','MG','MP','RG','HC','HCA','AN'],'Launchers':['RL','LO'],'Power Weapons':['TEA'],Support:['CY']};
var srcK='',prof=(()=>{try{const p=JSON.parse(localStorage.getItem('sd-prof'));if(p&&p.v==1)return p}catch(e){}return{v:1,lvl:1,xp:0,pres:0,master:0,ml:1,wk:{},camo:{}}})();
var save=()=>{try{localStorage.setItem('sd-prof',JSON.stringify(prof))}catch(e){}},need=()=>prof.master?1500:1500+prof.lvl*10,nm=k=>W[k]?W[k].n:(k.startsWith('sk:')&&typeof STK!='undefined'&&STK[k.slice(3)]?STK[k.slice(3)].n+' (streak)':k),tx={};
/* Prestige rules: going back to level 1 resets the unlocks (camos are never touched). What stays: items that were unlocked permanently with an unlock token (one earned per prestige),
   everything up to level 5 x your prestige number (automatic permanent unlocks), and at Prestige Master everything is permanently unlocked. */
var PAUTO=5;
function permHas(v){return !!(prof.master||(prof.pres>0&&UNL[v]<=PAUTO*prof.pres)||(prof.perm&&prof.perm.includes(v)))}
function unlocked(v){
 if(window.SD_ENGINE_MOD&&window.SpartanMod.profile){
  const profile=SpartanMod.profile.unlocked;
  return !UNL[v]||profile.weapons().includes(v)||profile.attachments().includes(v)||profile.perks().includes(v);
 }
 return !UNL[v]||prof.master||prof.all||prof.lvl>=UNL[v]||permHas(v)}
function tokenSpend(v){if(window.SD_MOD_SESSION)return false;if(!UNL[v]||unlocked(v)||!(prof.tok>0)||prof.master)return false;const label=v.startsWith('sk:')?(STK[v.slice(3)]?STK[v.slice(3)].n:v):(W[v]?W[v].n:v);if(!confirm(`Spend 1 unlock token to permanently unlock ${label}? It stays unlocked through every future prestige.`))return false;
 prof.perm=prof.perm||[];prof.perm.push(v);prof.tok--;save();showRank();try{ldRender()}catch(e){}return true}
function sanitize(){const u=unlocked;if(!PRI.includes(L.p)||!u(L.p))L.p='AR';if(L.s&&(!SEC.includes(L.s)||!u(L.s)))L.s='MG';if(L.g&&!u(L.g))L.g=null;L.pa=fittedAttachments(L.p,L.pa.filter(u)).slice(0,LIM.pa);L.sa=fittedAttachments(L.s,L.sa.filter(u)).slice(0,LIM.sa);L.pk=L.pk.filter(u);if(!L.s)L.sa=[]}
function rankTxt(){return prof.master?`Prestige Master ${prof.ml} / 1250 · ${prof.xp}/1500 XP`:`${prof.pres?'Prestige '+prof.pres+' · ':''}${prof.tok>0?prof.tok+(prof.tok>1?' unlock tokens · ':' unlock token · '):''}Level ${prof.lvl}${prof.lvl<55?` · ${prof.xp}/${need()} XP`:' (max) · ready to prestige'}`}
var mUps=[],won=0,mCost=1500;
function giveXP(g){if(window.SD_MOD_SESSION)return;if(prof.master){prof.xp+=g;while(prof.xp>=1500&&prof.ml<1250){prof.xp-=1500;prof.ml++}if(prof.ml>=1250)prof.xp=0}
 else if(prof.lvl<55){prof.xp+=g;while(prof.xp>=need()&&prof.lvl<55){prof.xp-=need();prof.lvl++;const u=[];for(const k in UNL)if(UNL[k]==prof.lvl&&!permHas(k))u.push(nm(k));mUps.push(...u)}if(prof.lvl>=55)prof.xp=0}save()}
function killXP(head){if(window.SD_MOD_SESSION)return 0;const x=Math.min(Math.round(mCost*(.06+(head?.03:0)+Math.min(streak,5)*.005)),Math.max(0,2.5*mCost-mxp));mxp+=x;giveXP(x);return x}
function bonusXP(f){if(window.SD_MOD_SESSION)return;const x=Math.min(Math.round(mCost*f),Math.max(0,3*mCost-mxp));mxp+=x;giveXP(x)}
function awardXP(){if(window.SD_MOD_SESSION)return '';let b=Math.min(Math.round(mCost*(.5+(won?.5:0))),Math.max(0,3*mCost-mxp));if(mxp+b<mCost)b=mCost-mxp;if(b>0){giveXP(b);mxp+=b}return `+${mxp} XP (${(mxp/mCost).toFixed(1)} levels) · ${rankTxt()}${mUps.length?'<br>Unlocked: '+mUps.join(', '):''}${prof.lvl>=55&&!prof.master?'<br>Open the menu to prestige!':''}`}
function doPrestige(){if(window.SD_MOD_SESSION)return;if(prof.master||prof.lvl<55)return;if(!confirm(prof.pres<10?`Prestige ${prof.pres+1}? You go back to level 1 and your unlocks reset. Camos are kept. You earn 1 permanent unlock token, and everything up to level ${PAUTO*(prof.pres+1)} is unlocked permanently.`:'Become Prestige Master? Everything is unlocked permanently and levels now go up to 1250.'))return;if(prof.pres<10){prof.pres++;prof.tok=(prof.tok|0)+1}else{prof.master=1;prof.ml=1}prof.lvl=1;prof.xp=0;save();showRank()}
function showRank(){$('#rank').textContent=rankTxt();homeStats();const b=$('#prest');b.style.display=!prof.master&&prof.lvl>=55?'inline-block':'none';b.textContent=prof.pres<10?'Prestige '+(prof.pres+1)+' · +1 unlock token':'Become Prestige Master · unlock everything';sanitize();ui()}
/* weapon mastery: level every 15 kills (max 20), then prestige the weapon (3 times) */
var wd=k=>prof.wk[k]||(prof.wk[k]={k:0,c:0,p:0,z:0}),wlv=k=>Math.min(20,1+Math.floor(wd(k).c/15)),catOf=k=>Object.keys(CATS).find(c=>CATS[c].includes(k));
const SEASON_WEAPONS=new Set(['SW','LT','PD']);
function masteryPool(pool,key){
 return pool.filter(weapon=>!SEASON_WEAPONS.has(weapon)||weapon===key);
}
const masteryWeapons=()=>[...new Set([...PRI,...SEC,'DS'])].filter(key=>W[key]&&!key.startsWith('mod:'));
const multiplayerMastered=k=>wd(k).k>=500;
const zombiesMastered=k=>(wd(k).z||0)>=500;
function darkMatter(k){
 const weapons=masteryWeapons();
 if(!weapons.includes(k))weapons.push(k);
 const done=weapons.filter(key=>multiplayerMastered(key)&&zombiesMastered(key)&&(wd(key).p||0)>=3).length;
 const progress=[done+(prof.zbest>=20?1:0),weapons.length+1];
 return {n:'Dark Matter',c:'#1a0a2a',ok:(progress[0]===progress[1])||!!prof.all,
  rq:'earn every Multiplayer and Zombies challenge camo across the arsenal',progress,anim:1};
}
function camos(k){
 const w=wd(k),category=catOf(k),pool=(category?CATS[category]:[k]).filter(key=>W[key]);
 const kc=[['Sand','#c8b27a',25],['Moss','#4f7a45',75],['Cobalt','#3d6ad6',150],['Crimson','#c0392b',225],['Violet','#8e44ad',300],['Neon','#29f0a0',375]].map(([n,c,r])=>({n,c,ok:w.k>=r,rq:r+' kills'}));
 const pc=[['Ember','#ff7a2a'],['Frost','#8ad8ff'],['Aurora','#7affc8']].map(([n,c],i)=>({n,c,ok:w.p>=i+1,rq:'weapon prestige '+(i+1),pr:1}));
 const goldPool=masteryWeapons();
 if(!goldPool.includes(k))goldPool.push(k);
 const diamondProgress=[pool.filter(multiplayerMastered).length,pool.length];
 const goldProgress=[goldPool.filter(multiplayerMastered).length,goldPool.length];
 return [...kc,...pc,
  {n:'Grandmaster',c:'#ffd34a',ok:multiplayerMastered(k),rq:'500 kills',anim:1},
  {n:'Diamond',c:'#bff4ff',ok:diamondProgress[0]===diamondProgress[1],rq:category?'Grandmaster on every '+category+' weapon':'Grandmaster on this weapon',progress:diamondProgress,anim:1},
  {n:'Gold',c:'#ffc83a',ok:goldProgress[0]===goldProgress[1],rq:'Diamond across the Multiplayer arsenal',progress:goldProgress,anim:1}
 ].map(c=>({...c,ok:c.ok||!!prof.all}));
}
/* zombies camo track: its own set of camos, earned with zombie kills (and best round). Both tracks can be equipped in either mode. */
function zcamos(k){const w=wd(k),z=w.z||0,zb=prof.zbest||0,
 kc=[['Rotted','#6b7a3a',25],['Bile','#9acd32',75],['Bone','#e3d8b8',150],['Blood','#8a1c1c',225],['Rust','#a5542a',300],['Toxic','#3cff7a',375]].map(([n,c,r])=>({n,c,ok:z>=r,rq:r+' zombie kills',s:'z'})),
 rc=[['Graveyard','#4a5a6a',10],['Wasteland','#b08a4a',15],['Hellscape','#c0301a',20]].map(([n,c,r])=>({n,c,ok:zb>=r,rq:'reach round '+r,s:'z'})),
 inf=kc.every(c=>c.ok)&&z>=500,nec=masteryPool(CATS[catOf(k)]||[k],k).every(x=>(wd(x).z||0)>=500),aby=masteryPool(masteryWeapons(),k).every(zombiesMastered);
 return[...kc,...rc,{n:'Inferno',c:'#ff6a1a',ok:inf,rq:'500 zombie kills',anim:1},{n:'Necrotic',c:'#3cff9a',ok:nec,rq:'500 zombie kills on every '+catOf(k)+' weapon',anim:1},{n:'Abyss',c:'#14061e',ok:aby,rq:'500 zombie kills on every weapon',anim:1}].map(c=>({...c,ok:c.ok||!!prof.all}))}
var allCamos=k=>[...camos(k),...zcamos(k),darkMatter(k)];
var okSet=()=>{const s=new Set();for(const k in W)for(const c of allCamos(k))if(c.ok)s.add(k+':'+c.n);return s};
function announceCamoUnlocks(previous){
 const unlocks=new Map();
 for(const entry of okSet()){
  if(previous.has(entry))continue;
  const [weapon,camo]=entry.split(':');
  if(!unlocks.has(camo))unlocks.set(camo,[]);
  unlocks.get(camo).push(weapon);
 }
 if(!unlocks.size)return;
 const detail=Array.from(unlocks,([camo,weapons])=>
  weapons.length===1?camo+' · '+nm(weapons[0]):
  weapons.length===Object.keys(W).length?camo+' · All weapons':
  camo+' · '+weapons.length+' weapons').join(' / ');
 popup(unlocks.size===1?'CAMO UNLOCKED':'CAMOS UNLOCKED',detail);
}
function wkill(k){if(window.SD_MOD_SESSION)return;if(!k||!W[k])return;const before=okSet(),w=wd(k);w.k++;w.c++;save();announceCamoUnlocks(before)}
function wzkill(k){if(window.SD_MOD_SESSION)return;if(!k||!W[k])return;const before=okSet(),w=wd(k);w.z=(w.z||0)+1;save();announceCamoUnlocks(before)}
function zRoundDone(r){if(window.SD_MOD_SESSION)return;if(r<=(prof.zbest||0))return;const before=okSet();prof.zbest=r;save();announceCamoUnlocks(before)}
function wpres(k){if(window.SD_MOD_SESSION)return;const w=wd(k);if(wlv(k)<20||w.p>=3)return;const before=okSet();w.p++;w.c=0;prof.camo[k]=['Ember','Frost','Aurora'][w.p-1];save();announceCamoUnlocks(before)}
function camoTex(col,st){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle=col;g.fillRect(0,0,64,64);
 if(st=='z'){for(let k=0;k<10;k++){g.fillStyle=`rgba(0,0,0,${.18+Math.random()*.2})`;g.beginPath();g.arc(Math.random()*64,Math.random()*64,3+Math.random()*9,0,7);g.fill()}for(let k=0;k<7;k++){const x=Math.random()*64;g.fillStyle='rgba(255,255,255,.2)';g.fillRect(x,Math.random()*30,1+Math.random()*2,10+Math.random()*30)}}
 else for(let k=0;k<16;k++){g.fillStyle=`rgba(${k%2?'0,0,0':'255,255,255'},.22)`;g.beginPath();g.ellipse(Math.random()*64,Math.random()*64,5+Math.random()*10,3+Math.random()*7,Math.random()*3,0,7);g.fill()}return new THREE.CanvasTexture(c)}
/* the final three camos of each track are live shaders: Gold (molten gold), Diamond (prismatic ice), Dark Matter (swirling nebula),
   Inferno (flames and lava cracks), Necrotic (toxic plasma arcs), Abyss (a void with glowing rifts). All are driven by one time uniform. */
var ANIM={Gold:0,Diamond:1,'Dark Matter':2,Inferno:3,Necrotic:4,Abyss:5,Grandmaster:6},rfm={};
var CAMO_VS=`varying vec3 vN;varying vec3 vV;varying vec3 vP;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vN=normalize(normalMatrix*normal);vV=-mv.xyz;vP=(modelMatrix*vec4(position,1.0)).xyz-(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;gl_Position=projectionMatrix*mv;}`;
var CAMO_FS=`uniform float t;uniform float k;varying vec3 vN;varying vec3 vV;varying vec3 vP;
float hash(vec3 p){p=fract(p*0.3183099+vec3(0.1,0.2,0.3));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1.0,0.0,0.0)),f.x),mix(hash(i+vec3(0.0,1.0,0.0)),hash(i+vec3(1.0,1.0,0.0)),f.x),f.y),
 mix(mix(hash(i+vec3(0.0,0.0,1.0)),hash(i+vec3(1.0,0.0,1.0)),f.x),mix(hash(i+vec3(0.0,1.0,1.0)),hash(i+vec3(1.0,1.0,1.0)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5;float s=0.0;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
vec3 hsv(float h,float s,float v){vec3 c=clamp(abs(mod(h*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0,0.0,1.0);return v*mix(vec3(1.0),c,s);}
void main(){
 vec3 N=normalize(vN);vec3 V=normalize(vV);
 float nl=0.45+0.55*max(dot(N,normalize(vec3(0.3,0.8,0.6))),0.0);
 float fr=pow(1.0-max(dot(N,V),0.0),3.0);
 vec3 p=vP*7.0;vec3 col=vec3(0.0);
 if(k<0.5){
  float n=fbm(p*1.3+vec3(0.0,t*0.35,0.0));
  float vein=pow(abs(sin(n*9.0+t*1.2)),10.0);
  float band=smoothstep(0.82,1.0,sin((p.x+p.y*0.7+p.z)*2.2-t*2.4));
  float sp=0.0;
  col=mix(vec3(0.55,0.32,0.05),vec3(1.0,0.78,0.22),n)*nl;
  col+=vec3(1.0,0.9,0.5)*(vein*0.55+band*0.7)+vec3(1.0)*sp*1.5+vec3(1.0,0.75,0.2)*fr*0.6;
 }else if(k<1.5){
  float n=fbm(p*0.9+vec3(t*0.1,t*0.07,0.0));
  float ch=noise(p*1.3);
  float facet=0.5+0.5*sin(ch*6.28+t*1.6);
  vec3 rb=hsv(fract(n*1.3+p.x*0.25+p.y*0.2+t*0.12),0.55,1.0);
  col=mix(vec3(0.62,0.86,1.0),rb,0.55)*(0.55+0.45*facet)*nl;
  float sp=0.0;
  float glint=smoothstep(0.9,1.0,sin((p.x-p.y)*3.0+t*2.0+ch*4.0));
  col+=vec3(1.0)*(sp*1.6+glint*0.6)+vec3(0.6,0.9,1.0)*fr*0.8;
 }else if(k<2.5){
  vec3 q=p*0.9;
  float sw=fbm(q+vec3(cos(t*0.2),sin(t*0.17),t*0.12));
  float sw2=fbm(q*1.8+sw*2.0-vec3(0.0,t*0.25,0.0));
  col=mix(vec3(0.02,0.0,0.06),vec3(0.38,0.08,0.75),pow(sw2,1.6));
  col=mix(col,vec3(0.0,0.9,1.0),pow(sw,5.0)*0.55);
  float arc=pow(max(0.0,sin(sw2*18.0-t*3.0)),14.0);col+=vec3(0.8,0.3,1.0)*arc*0.5;
  float hs=0.0;float st=0.0;
  col*=0.7+0.3*nl;col+=vec3(0.5,0.1,0.9)*fr*0.9;
 }else if(k<3.5){
  float f=fbm(vec3(p.x*1.4,p.y*1.4-t*1.1,p.z*1.4+t*0.25));
  float f2=fbm(vec3(p.x*2.8,p.y*2.8-t*1.9,p.z*2.8));
  float h=clamp(f*1.2+f2*0.5-0.2,0.0,1.0);
  col=mix(vec3(0.03,0.01,0.01),vec3(0.8,0.1,0.02),smoothstep(0.1,0.5,h));
  col=mix(col,vec3(1.0,0.6,0.1),smoothstep(0.45,0.8,h));
  col=mix(col,vec3(1.0,0.95,0.6),smoothstep(0.8,1.0,h));
  float crack=pow(1.0-abs(noise(p*1.7+vec3(0.0,t*0.2,0.0))*2.0-1.0),8.0);col+=vec3(1.0,0.4,0.05)*crack*0.8;
  float em=0.0;
  col*=0.65+0.35*nl;col+=vec3(1.0,0.35,0.05)*fr*0.7;
 }else if(k<4.5){
  float pl=sin(p.x*3.0+t*1.4)+sin(p.y*3.2-t*1.1)+sin((p.x+p.z)*2.4+t*0.8)+sin(length(p.xy+vec2(sin(t*0.4),cos(t*0.3)))*4.0-t*2.0);
  float n=fbm(p*1.2+vec3(0.0,0.0,t*0.3));
  col=mix(vec3(0.0,0.06,0.03),vec3(0.1,0.7,0.35),n);
  float arc=pow(1.0-abs(sin(pl*1.6+n*4.0)),10.0);col+=vec3(0.6,1.0,0.8)*arc*0.9;
  float bub=0.0;
  col*=0.6+0.4*nl;col+=vec3(0.2,1.0,0.5)*fr*0.9;
 }else if(k<5.5){
  float a=fbm(p*0.8+vec3(t*0.05,0.0,t*0.04));
  float rift=abs(fbm(p*1.1+a*2.0+vec3(0.0,t*0.2,0.0))-0.5);
  col=vec3(0.01,0.01,0.03)+vec3(0.02,0.04,0.12)*a;
  float glow=0.012/(rift+0.02);col+=vec3(1.0,0.12,0.08)*glow*0.35+vec3(1.0,0.8,0.6)*pow(glow,2.0)*0.02;
  float pulse=0.5+0.5*sin(t*1.5+a*6.0);col+=vec3(0.5,0.0,0.1)*pulse*pow(a,3.0)*0.6;
  float st=0.0;
  col*=0.7+0.3*nl;col+=vec3(0.9,0.1,0.15)*fr*0.8;
 }else{
  /* GRANDMASTER: obsidian glass under a living opal, molten-gold veins that pulse along the weapon, a cyan crack layer, twinkling stars, a foil sweep and a breathing crown of light on the rim */
  vec3 q=p*0.8;
  float w1=fbm(q+vec3(t*0.07,-t*0.05,t*0.04));
  float w2=fbm(q*1.7+vec3(w1*2.4,w1*2.4,w1*2.4)+vec3(0.0,t*0.16,0.0));
  float opl=dot(N,V)*1.2+w1*1.6+p.y*0.08+t*0.1;
  vec3 opal=hsv(fract(opl),0.65,1.0);
  col=vec3(0.015,0.012,0.03)+opal*0.16*pow(w2,1.3)+vec3(0.35,0.08,0.55)*pow(w1,3.0)*0.55;
  float ridge=1.0-abs(noise(q*2.1+vec3(0.0,t*0.12,0.0))*2.0-1.0);
  float vein=pow(ridge,14.0);
  float flow=0.5+0.5*sin(p.x*1.6+p.z*1.2-t*3.0+w1*5.0);
  col+=mix(vec3(1.0,0.55,0.08),vec3(1.0,0.92,0.55),flow)*vein*(0.9+1.4*flow);
  float ridge2=1.0-abs(noise(q*4.3-vec3(t*0.09,0.0,t*0.07))*2.0-1.0);
  col+=vec3(0.15,0.9,1.0)*pow(ridge2,22.0)*0.55;
  vec3 cell=floor(p*9.0);
  float hh=fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
  vec3 f3=fract(p*9.0)-vec3(0.5);
  float star=(1.0-smoothstep(0.0,0.17,length(f3)))*step(0.86,hh);
  float tw=0.5+0.5*sin(t*(2.0+hh*5.0)+hh*40.0);
  col+=vec3(1.0,0.95,0.85)*star*tw*2.2;
  float sw=0.5+0.5*sin((p.x+p.y*0.6-p.z*0.5)*1.4-t*1.5);
  col+=hsv(fract(p.x*0.3+t*0.2),0.5,1.0)*pow(sw,26.0)*0.85;
  float br=0.5+0.5*sin(t*1.7);
  col*=0.72+0.28*nl;
  col+=mix(vec3(1.0,0.72,0.2),hsv(fract(t*0.15+fr*0.5),0.6,1.0),0.5)*fr*(1.0+0.6*br);
 }
 gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;
function rfMat(n){return rfm[n]||(rfm[n]=new THREE.ShaderMaterial({uniforms:{t:{value:0},k:{value:ANIM[n]}},vertexShader:CAMO_VS,fragmentShader:CAMO_FS}))}
function applyCamo(k){
 const pap=zPapCamo(k);
 if(pap)return pap;
 const name=myCamo(k);
 return camoRm(k,name);
}
/* material for a weapon held by another player: their camo by name, shown even if this player has not unlocked it */
var crm={};function camoRm(k,n){if(!n)return;if(typeof n==='string'&&n.startsWith('pass/'))return passCamoMaterial(k,n);const c=allCamos(k).find(x=>x.n==n);if(!c)return;if(c.anim)return rfMat(c.n);return crm[c.n]||(crm[c.n]=new THREE.MeshLambertMaterial({map:tx[c.n]||(tx[c.n]=camoTex(c.c,c.s)),color:0xffffff}))}
function myCamo(k){if(window.SD_ENGINE_MOD)return SpartanMod.profile.cosmetics.camoFor(k)?.id||'';const season=passFinish(k);if(season)return season;const n=prof.camo[k];return n&&allCamos(k).some(x=>x.n==n&&x.ok)?n:''}
function camoFx(){for(const n in rfm)rfm[n].uniforms.t.value=performance.now()/1000}
$('#prest').onclick=doPrestige;showRank();

/* ===================== deathcam.js ===================== */
/* ---------- third-person death camera with ragdoll body ---------- */
let deathActor=null,camA=0;
var lastDir=V(0,0,0);
function startDeath(){
 const impact=lastDir.clone();endDeath();camA=yaw;
 const m=new THREE.Group(),rig=mkHuman(m,{operator:passOperator()});
 m.position.set(P.x,P.y,P.z);m.rotation.y=yaw+Math.PI;S.add(m);
 deathActor={m,rig};
 const direction=impact.lengthSq()>.00001?impact:V(Math.sin(yaw),0,Math.cos(yaw));
 ragStart(deathActor,direction.x,direction.z,2.75);
}
function endDeath(){
 if(deathActor)S.remove(deathActor.m);
 deathActor=null;gun.visible=true;lastDir.set(0,0,0);
}
function deathCam(dt){
 gun.visible=false;
 if(!deathActor)return;
 ragTick(deathActor,dt);
 const t=deathActor.m.position;
 camA+=dt*.5;C.position.set(t.x+Math.sin(camA)*4.5,t.y+2.4,t.z+Math.cos(camA)*4.5);C.lookAt(t.x,t.y+.4,t.z);
}

/* ===================== net.js ===================== */
/* Private rooms use encrypted WebRTC data channels with direct ICE. */
var hostPid='',hostBye=0,rcTry=0,rcTimer=0;var grace=Object.create(null);
var net=null,myId='',myName='',conns=[],isHost=0,netOn=0,scores={},names=Object.create(null),lastAtk='',nacc=0,bacc=0,oacc=0,soloMode=null,maxP=0;
const peerLooks=new Map();
let partyActive=false,partyCode='',partyReady=false,roomOpening=0,roomAuth=null;
const pendingRoomLinks=new Set();
let lastAttackHead=false;
let roomLocked=false,roomTicket='',roomRound=0,latestRoomRound=0,roomSequence=0;
const roomTickets=new Map(),roomReceived=new Map(),recentDamage=new Map();
const roomControlPackets=new Set(['hi','bye','identity','roster','admitted','removed','full','room-policy','room-denied',
 'start','party-queue','party-ballot','party-sw','party-sw-launch','party-mod-launch','party-mod-link','party-mod-end']);
function syncRoomLockControls(){
 for(const button of document.querySelectorAll('[data-room-lock]')){
  button.hidden=!(isHost&&net?.open&&!window.SD_SPLIT);
  button.textContent=roomLocked?'Unlock room':'Lock room';
  button.setAttribute('aria-pressed',String(roomLocked));
 }
}
function toggleRoomLock(){
 if(!isHost||!net?.open||window.SD_SPLIT)return;
 roomLocked=!roomLocked;
 netSend({t:'room-policy',locked:roomLocked});
 lobby(roomLocked?'Room locked to new players.':'Room open to players with the code.');
 syncRoomLockControls();
}
for(const button of document.querySelectorAll('[data-room-lock]'))button.onclick=toggleRoomLock;
function setRoomRound(round){
 roomRound=round;roomSequence=0;roomReceived.clear();recentDamage.clear();hitRate=Object.create(null);
 for(const link of conns){
  link.markAfter=0;
  if(link.vt)Object.assign(link.vt,{last:null,dmg:[],zd:[],deadAt:null,breachRound:0,lunarRounds:0,lunarUseAt:null});
 }
}
function gamePacket(data){
 if(roomControlPackets.has(data.t))return data;
 if(!roomRound)return null;
 return {...data,round:roomRound,sequence:++roomSequence};
}
function acceptRoomPacket(data,link){
 if(roomControlPackets.has(data.t))return true;
 if(!netOn||!roomRound||data.round!==roomRound||!Number.isSafeInteger(data.sequence)||
    data.sequence<=(roomReceived.get(link.peer)||0))return false;
 roomReceived.set(link.peer,data.sequence);return true;
}
var lobby=t=>{
 $('#lb').textContent=t;
 if(partyActive)partyStatus(t);
};
function lobbyList(){$('#plist').innerHTML=Object.entries(names).map(([id,nm])=>{
 const row={nm,look:app==='mp'?(id===myId?idrLocal():peerLooks.get(id)):null};
 return `<li>${idrBoardName(row,id===myId?' (you)':'')}</li>`;
 }).join('');
 for(const [index,id] of Object.keys(names).entries())appendPeerRemoval($('#plist').children[index],id);
 updateMatchModeration();syncRoomLockControls();
 lobbyStageRender();if(partyReady)partyStatus()}
var removedPeers=new Set();
function appendPeerRemoval(row,id){
 if(!row||!isHost||id===myId||window.SD_SPLIT||!conns.some(c=>c.peer===id&&c.open&&!c.blocked))return;
 const button=document.createElement('button');
 button.type='button';button.className='btn alt sm';button.textContent='Remove';
 button.setAttribute('aria-label','Remove '+names[id]);
 button.onclick=()=>removeRoomPeer(id);
 row.classList.add('peer-controls');row.append(button);
}
function removeRoomPeer(id){
 if(!isHost||id===myId||window.SD_SPLIT)return;
 const link=conns.find(c=>c.peer===id&&c.open&&!c.blocked);
 if(link)bhKick(link,'removed by the host');
}
function updateMatchModeration(){
 const list=$('#match-moderation');
 if(!list)return;
 list.replaceChildren();
 if(netOn)for(const id of Object.keys(names)){
  const row=document.createElement('li');row.textContent=names[id];
  appendPeerRemoval(row,id);
  if(row.children.length)list.append(row);
 }
 list.hidden=!list.children.length;
}
function broadcastRoster(){
 const looks=Object.fromEntries([[myId,idrLocal()],...peerLooks]);
 netSend({t:'roster',r:{...names},looks});
}
const targetedPackets=new Set(['hit','skh','zk','zqv','zmainhit','zmainnote','lunar-state']);
const packetTarget=data=>targetedPackets.has(data.t)&&typeof data.to==='string'?data.to:null;
function sendRoomPacket(packet,except){
 const target=isHost?packetTarget(packet):null,frame=encodePeerPacket(packet);
 if(frame===null)return;
 for(const link of conns)if(link!==except&&link.vf&&link.open&&!link.blocked&&(!target||link.peer===target))link.send(frame);
}
function rememberDamage(packet){
 if(packet.t!=='hit'||!hasOwn(names,packet.to)||!Number.isFinite(packet.d)||packet.d<=0)return;
 const attacker=Number.isSafeInteger(packet.bot)?'b'+packet.bot:packet.id;
 noteTeamDamage(packet.to,attacker,packet.d);
 const sources=recentDamage.get(packet.to)||new Map();
 sources.set(attacker,{head:packet.head===true,at:performance.now()});
 recentDamage.set(packet.to,sources);
}
function netSend(m){
 const packet=gamePacket({...m,id:myId});
 if(!packet)return;
 if(isHost)rememberDamage(packet);
 sendRoomPacket(packet);
}
function sendMatchPacket(link,data){const packet=gamePacket({...data,id:myId});if(packet)sendPeerPacket(link,packet)}
function fwd(d,from){const packet=gamePacket(d);if(packet)sendRoomPacket(packet,from)}
function netClose(){
 skNukeClear();
 window.SDPartyModRouter?.reset();
 roomOpening++;roomAuth=null;
 for(const link of pendingRoomLinks)try{link.close()}catch{}
 pendingRoomLinks.clear();
 if(partyActive)partyClosed();
 removedPeers.clear();
 roomLocked=false;roomTicket='';roomTickets.clear();latestRoomRound=0;setRoomRound(0);
 partyActive=false;partyCode='';
 clearTimeout(rcTimer);rcTry=0;for(const k in grace){clearTimeout(grace[k]);delete grace[k]}for(const c of conns)try{if(c.open)sendPeerPacket(c,{t:'bye',id:myId})}catch(e){}for(const c of conns)try{c.close()}catch(e){}conns=[];if(net)try{net.destroy()}catch(e){}net=null;netOn=0;syncBackgroundMatch();isHost=0;names=Object.create(null);peerLooks.clear();scores={};document.body.classList.remove('net');lobbyList();if(soloMode!=null){sel.mode=soloMode;soloMode=null;ui()}}
/* a match ended: everybody stays connected and returns to the same lobby; only leaving the lobby disconnects */
function netEnd(){netOn=0;net?.setMatchActive?.(false);syncBackgroundMatch();setRoomRound(0);scores={};document.body.classList.remove('net');if(soloMode!=null){sel.mode=soloMode;soloMode=null;ui()}lobbyList();lobby(partyActive?(isHost?'Party ready for another match.':'Waiting for the leader to deploy.'):isHost?'Match over. Everyone is still here. Pick a mode and map, then press Start match.':'Match over. Waiting for the host to start the next one…')}
async function roomAddress(code,party,opening){
 if(window.SD_SPLIT)return 'sdrill-'+code;
 await gameSignalReady;
 const auth=await inviteIdentity(party?'party':'match',code);
 if(opening!==roomOpening)return '';
 roomAuth=auth;return auth.id;
}
async function hostMatch(localCode,wantsParty=false){
 if(window.SD_ENGINE_MOD){lobby('Stock online rooms are unavailable in an engine mod.');return}
 if(window.SD_MOD_SESSION)return;
 netClose();partyActive=wantsParty===true;maxP=partyActive||app==='zm'?4:12;
 myName=onlineName($('#nm').value,'Host');
 const opening=roomOpening,code=window.SD_SPLIT?localCode:makeInviteCode(wantsParty?partyInviteLength:inviteLength);
 lobby('Connecting…');
 let peer;
 try{
  const address=await roomAddress(code,partyActive,opening);
  if(opening!==roomOpening)return;
  peer=net=window.SD_SPLIT?new SplitPeer(address):createDataPeer(address,{cloudSignaling:true});
 }catch(error){if(opening===roomOpening){netClose();if(wantsParty)partyStatus(error.message);else lobby(error.message)}return}
 if(partyActive)partyCode=code;
 const signalingTimer=window.SD_SPLIT?0:setTimeout(()=>{
  if(net===peer&&!peer.open)failInitialJoin(peer,'Could not register with matchmaking. Try creating the room again.');
 },15000);
 peer.on('disconnected',()=>{if(net===peer)try{peer.reconnect()}catch{}});
 peer.on('open',id=>{
  clearTimeout(signalingTimer);
  if(net!==peer)return;
  myId=id;isHost=1;names[id]=myName;
  lobby(partyActive?'Share this code. The leader controls deployment.':'Share this code. Press Start when everyone has joined.');lobbyList();
 });
 peer.on('connection',link=>{
  if(net===peer&&isHost&&pendingRoomLinks.size<8)reg(link);else link.close();
 });
 peer.on('error',error=>{
  if(net!==peer)return;
  const line=error.type==='unavailable-id'?'That room ID is in use. Create a new room.':'Network error: '+error.type;
  if(!isHost&&!window.SD_SPLIT){clearTimeout(signalingTimer);failInitialJoin(peer,line)}else lobby(line);
 });
}
async function joinMatch(value,wantsParty=false){
 if(window.SD_ENGINE_MOD){lobby('Stock online rooms are unavailable in an engine mod.');return}
 if(window.SD_MOD_SESSION)return;
 const raw=String(value||'');
 const code=window.SD_SPLIT?raw.trim().toUpperCase():readInviteCode(raw,wantsParty?partyInviteLength:inviteLength);
 if(!code){
  const line=wantsParty?'Enter the six-character party code.':'Enter the 12-character match code.';
  if(wantsParty)partyStatus(line);else lobby(line);
  return;
 }
 netClose();partyActive=wantsParty===true;if(partyActive)partyCode=code;
 myName=onlineName($('#nm').value,'Guest');hostBye=0;rcTry=0;
 const opening=roomOpening;lobby('Connecting…');
 let peer;
 try{
  const address=await roomAddress(code,partyActive,opening);
  if(opening!==roomOpening)return;
  hostPid=address;peer=net=window.SD_SPLIT?new SplitPeer():createDataPeer(undefined,{cloudSignaling:true});
 }catch(error){if(opening===roomOpening){netClose();if(wantsParty)partyStatus(error.message);else lobby(error.message)}return}
 const signalingTimer=setTimeout(()=>{
  if(net===peer&&!peer.open)failInitialJoin(peer,'Could not connect to the matchmaking service. Try joining again.');
 },15000);
 peer.on('disconnected',()=>{if(net===peer)try{peer.reconnect()}catch{}});
 peer.on('open',id=>{
  clearTimeout(signalingTimer);
  if(net!==peer||myId===id&&hasOwn(names,id))return;
  myId=id;names[id]=myName;
  if(window.SD_SPLIT){reg(connectDataPeer(peer,hostPid));return}
  connectRoomPeer(peer,hostPid,reg,link=>{
   if(link){clearTimeout(link.verifyTimer);pendingRoomLinks.delete(link)}
   if(net===peer&&opening===roomOpening)lobby('Trying another connection to the host…');
  },
   failure=>failInitialJoin(peer,roomTransportFailure(failure)),{extendDirect:true});
 });
 peer.on('error',error=>{
  if(net!==peer)return;
  const line=error.type==='peer-unavailable'?'No '+(partyActive?'party':'match')+' found with that code.':'Network error: '+error.type;
  if(!netOn&&!conns.some(link=>link.open)&&!window.SD_SPLIT){clearTimeout(signalingTimer);failInitialJoin(peer,line)}else lobby(line);
 });
}
function failInitialJoin(owner,reason){
 if(net!==owner)return;
 const wasParty=partyActive;
 netClose();lobby(reason);if(wasParty)partyStatus(reason);
}
/* Verify the invitation, transport and compatible game build before admitting a link. */
var BHK={ver:typeof __BUILD!='undefined'?__BUILD:'raw',mode:typeof __MODE!='undefined'?__MODE:'raw'};
var bhFns=()=>[hurt,takeDmg,shoot,eff,hitBot,boom,die,respawn,startGame,featKill,giveXP,wkill,addBot,onMsg,zDamage,zHit,mkHuman,useStreak,skAward];
async function bhSha(s){try{if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}}catch(e){}
 let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677)}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return(h2>>>0).toString(16)+(h1>>>0).toString(16)}
// The HTTPS loader hashes the exact scripts it executes. Use that digest
// for compatibility across browsers and keep the raw development check.
function bhProof(n){
 const fields=[n,BHK.ver,BHK.mode];
 if(BHK.mode==='raw')fields.push(...bhFns().map(f=>Function.prototype.toString.call(f)));
 return bhSha(fields.join('\u0001'));
}
var bhNonce=()=>{try{const a=new Uint32Array(4);crypto.getRandomValues(a);return[...a].join('-')}catch(e){return Math.random()+'-'+Date.now()}};
const resumeProof=(ticket,nonce)=>ticket?bhSha('rejoin\u0001'+nonce+'\u0001'+ticket):Promise.resolve('');
const roomVerificationErrors=Object.freeze({
 build:'Game versions differ. Reload the game on both devices.',
 proof:'The connection opened, but the game build proof did not match.',
 invite:'The connection opened, but the secure invite proof did not match.',
 binding:'The connection opened, but the browser could not verify its secure channel.',
 protocol:'The connection opened, but the room verification message was invalid.',
 detail:'The connection opened, but room verification could not finish.'
});
function bhReject(cn,reason){
 const message=roomVerificationErrors[reason];
 cn.blocked=true;cn.joinFailure=message;
 console.info('[net] Room verification failed: '+reason);
 try{sendPeerPacket(cn,{t:'bhx',reason,w:message})}catch{}
 if(!isHost)lobby(message);
 setTimeout(()=>{try{cn.close()}catch{}},350);
}
function bhStart(cn){
 cn.channelOpened=true;
 console.info('[net] Data channel opened; verifying room');
 cn.vf=0;cn.sent=0;cn.theirs=0;cn.mn=bhNonce();
 const auth=cn.auth;
 cn.authBinding=auth?privateChannelBinding(cn):'';
 if(auth&&!cn.authBinding)return bhReject(cn,'binding');
 sendPeerPacket(cn,{t:'bh1',v:BHK.ver,m:BHK.mode,n:cn.mn});
}
function bhMsg(d,cn){
 if(d.t==='bhx'){
  if(!isHost){
   cn.joinFailure=hasOwn(roomVerificationErrors,d.reason)?roomVerificationErrors[d.reason]:roomVerificationErrors.detail;
   lobby(cn.joinFailure);
  }
  return;
 }
 const role=isHost?'host':'guest',otherRole=isHost?'guest':'host',auth=cn.auth;
 if(d.t==='bh1'){
  if(cn.challenge)return;cn.challenge=true;
  if(d.v!==BHK.ver||d.m!==BHK.mode){bhReject(cn,'build');return}
  if(typeof d.n!=='string'||!d.n||d.n.length>64){bhReject(cn,'protocol');return}
  const challenge=d.n+'\n'+cn.authBinding;
  Promise.all([bhProof(d.n),resumeProof(isHost?'':roomTicket,d.n),auth?auth.proof(role,challenge):'']).then(([p,resume,invitation])=>{
   if(cn.blocked||!cn.open)return;
   sendPeerPacket(cn,{t:'bh2',p,resume,invitation});cn.sent=1;bhDone(cn);
  }).catch(()=>bhReject(cn,'detail'));
  return;
 }
 if(d.t==='bh2'&&!cn.answer){
  cn.answer=true;
  const ticket=isHost?roomTickets.get(cn.peer):null;
  const challenge=cn.mn+'\n'+cn.authBinding;
  Promise.all([bhProof(cn.mn),resumeProof(ticket,cn.mn),auth?auth.verify(otherRole,challenge,d.invitation):true]).then(([p,resume,verified])=>{
   if(cn.blocked||!cn.open)return;
   if(d.p===p&&verified){
    cn.reclaimed=ticket&&d.resume===resume?ticket:null;
    cn.theirs=1;bhDone(cn);
   }else bhReject(cn,d.p!==p?'proof':'invite');
  }).catch(()=>bhReject(cn,'detail'));
 }
}
function bhDone(cn){
 if(cn.blocked||!cn.open||cn.vf||!(cn.sent&&cn.theirs))return;
 const pending=cn.pq||[];cn.pq=null;cn.vf=1;
 console.info('[net] Room verification passed');
 clearTimeout(cn.verifyTimer);pendingRoomLinks.delete(cn);
 if(!regOpen(cn))return;
 for(const message of pending)acceptGamePacket(message,cn);
}
/* ---------- the host vets everything a guest sends before it acts on it or relays it ---------- */
const guestPacketTypes=new Set(['s','hit','bh','dead','sh','chat','mark','sko','skh','skx','oi','bye','hi','identity',
 'zqb','zqd','zqe','zqh','zlon','zqp','zqw','zqr','zqv','zdn','zhelp','zmainuse','zjp','zkfieldreq','zkpr','party-sw','party-ballot','party-bench','party-mod-link','vox-shots','vox-blast','crash-glass-hit','tdh','lunar-use']);
const guestRelayTypes=new Set(['s','hit','dead','sh','sko','skh','skx','oi','zqv','zdn']);
const hostPacketTypes=new Set([...guestPacketTypes,'roster','start','admitted','removed','full','room-policy','room-denied',
 'b','bsh','o','ob','f','z','breach','nuke','assist','kd','kg','feed','pop','end','party-queue','party-return','party-sw-launch','party-mod-launch','party-mod-end','vox-update','crash-glass-state','tdx',
 'zs','zb','zrh','zrc','zhelped','zbt','zbs','zbl','zd','zg','zpg','zpu','zpc','zk','zrev','zmainhit','zmainnote','zmaincue','zmainwin','zjkit','zjwin','zkfield','zkp','lunar-state']);
const netInteger=(value,max=100000)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const netPlayerId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(value)&&
 value!=='prototype'&&!hasOwn(Object.prototype,value);
const netScore=value=>netInteger(value)?value:0;
const netTeam=value=>value==='A'||value==='B'?value:'';
const netTeamScores=value=>({A:netScore(value?.A),B:netScore(value?.B)});
function teamCanHit(from,to){
 return netPlayerId(to)&&to!==from&&hasOwn(names,to)&&(!teamMode()||mpTeams[from]!==mpTeams[to]);
}
const netMinPoseY=()=>mode==='Zombies'&&sel.map==='London'?-21:sel.map===LUNAR_MAP?-12:-8;
function validNetPose(data){
 return [data.x,data.y,data.z,data.yaw,data.pi].every(Number.isFinite)&&Math.abs(data.x)<1500&&Math.abs(data.z)<1500&&
  data.y>=netMinPoseY()&&data.y<=80&&Math.abs(data.yaw)<15000&&Math.abs(data.pi)<=1.6&&
  (data.al===0||data.al===1)&&netInteger(data.st,4)&&netInteger(data.aj,1)&&
  typeof data.w==='string'&&hasOwn(W,data.w)&&typeof data.cm==='string'&&data.cm.length<=100&&
  Array.isArray(data.at)&&data.at.length<=10&&data.at.every(name=>typeof name==='string'&&name.length<=50);
}
function vettedMatchBoard(rows){
 if(!Array.isArray(rows))return [];
 return rows.slice(0,32).flatMap(row=>{
  if(!Array.isArray(row)||!netPlayerId(row[0]))return [];
  const [id,name,kills,deaths,team,operator,assists,bot]=row;
  return [[id,onlineName(name),netScore(kills),deaths==null?null:netScore(deaths),netTeam(team),operatorId(operator),netScore(assists),bot===true]];
 });
}
function bhKick(cn,why){
 if(cn.blocked)return;
 cn.blocked=true;cn.bye=true;removedPeers.add(cn.peer);
 const name=names[cn.peer]||'A player';
 conns=conns.filter(c=>c!==cn);
 if(grace[cn.peer]){clearTimeout(grace[cn.peer]);delete grace[cn.peer]}
 if(cn.vf)dropPeer(cn.peer);
 if(cn.vf)lobby(name+' was removed.');
 try{sendPeerPacket(cn,{t:'removed',w:'Removed from the room ('+why+').'})}catch{}
 setTimeout(()=>cn.close(),300);
}
function hostVet(d,cn){if(!guestPacketTypes.has(d.t))return false;const t=d.t,n=performance.now(),v=cn.vt||(cn.vt={w:n,c:0,dmg:[],last:null,sko:[],bad:0,zd:[],chat:[],bt:n}),bad=()=>{if(n-v.bt>15000){v.bad=Math.max(0,v.bad-Math.floor((n-v.bt)/15000));v.bt=n}if(++v.bad>=10)bhKick(cn,'sending impossible game data');return false};
 if(n-v.w>1000){v.w=n;v.c=0}if(++v.c>150){if(v.c>700)bhKick(cn,'flooding the match');return false}
 if(d.id!==cn.peer||t==='dead'&&d.v!==cn.peer||t==='oi'&&d.out!==cn.peer)return bad();
 if(!['hi','bye','identity'].includes(t)&&!hasOwn(names,cn.peer))return false;
 if(t[0]==='z'&&mode!=='Zombies')return false;
 if(t.startsWith('party-')&&(!partyActive||d.id!==cn.peer))return false;
 if(breachActive()&&['hit','bh','dead','sh','skh'].includes(t)&&(breachCombatLocked()||v.breachRound!==breach.round))return false;
 if(t==='hit'||t==='bh'){
  const target=t==='bh'?bots.find(b=>!b.net&&b.i===d.i&&b.al):null;
  if(!run||over||mode==='Zombies'||v.deadAt!=null||!Number.isFinite(d.d)||d.d<=0||d.d>300||
     t==='hit'&&(d.bot!=null||!teamCanHit(cn.peer,d.to))||
     t==='bh'&&(!target||teamMode()&&mpTeams[cn.peer]===target.team))return false;
  v.dmg=v.dmg.filter(entry=>n-entry[0]<1000);v.dmg.push([n,d.d]);
  if(v.dmg.reduce((sum,entry)=>sum+entry[1],0)>760)return false;
  if(t==='hit')rememberDamage(d);
 }else if(t==='zdn'){
  const player=bots.find(b=>b.net&&b.id===cn.peer);
  if(!run||over||!player||v.deadAt!=null)return false;
  v.deadAt=n;v.downRound=zq.r;v.last=null;
 }else if(t==='dead'){
  if(!run||over||mode==='Zombies'||v.deadAt!=null)return false;
  v.deadAt=n;v.last=null;v.lunarRounds=0;
  const recent=recentDamage.get(cn.peer)?.get(d.by);
  recentDamage.delete(cn.peer);
  const attributed=mode!=='Zombies'&&recent&&n-recent.at<12000;
  if(!attributed)d.by='';
  d.head=Boolean(attributed&&recent.head);
 }
 else if(t=='zqh'){
  const dm=d.d,Wk=typeof d.k==='string'&&hasOwn(W,d.k)?W[d.k]:null,meleeCap=sel.map==='Hollow Estate'?24000:16000;
  const cap=d.m?meleeCap:Wk?Math.max(Wk.d||0,Wk.ex?Wk.ex.d||0:0)*3*9*2*1.6:0;
  if(!Number.isFinite(dm)||dm<0||(!d.m&&!Wk))return bad();
  if(dm>cap)return false;
  if(d.k==='KEY'&&(sel.map!==JUPITER_MAP||!zq?.jupiter?.owners.has(d.id)||dm>4200))return false;
  if(d.k==='ULT'&&(!zq?.jupiter?.quest?.armed.has(d.id)||dm>1800))return false;
  // A shotgun, Keyshooter volley or upgraded automatic can create many
  // packets in one frame. Throttle excess hits without removing the seat.
  v.zd=v.zd.filter(x=>n-x[0]<1000);
  const hitLimit=sel.map===JUPITER_MAP?100:sel.map==='London'||d.k==='ULT'?90:55;
  const damageLimit=sel.map===JUPITER_MAP?130000:85000;
  if(v.zd.length>=hitLimit||v.zd.reduce((a,x)=>a+x[1],dm)>damageLimit)return false;
  v.zd.push([n,dm]);
 }
 else if(t=='s'){
  if(!validNetPose(d))return bad();
  if(!breachPoseAllowed(d,cn))return false;
  d.ji=sel.map===JUPITER_MAP&&d.ji===1&&t0<15?1:0;
  const x=+d.x,z=+d.z,q=mode==='Zombies'?zq?.main:null;
  const inArena=!!q&&zQuestInArena(x,z),previousArena=!!q&&v.last&&zQuestInArena(v.last.x,v.last.z);
  const credited=!!q?.credit.includes(cn.peer);
  if(!Number.isFinite(x+z+(+d.y))||+d.y<netMinPoseY()||+d.y>80)return bad();
  if(inArena?(!credited||!q.fight):(Math.abs(x)>H+8||Math.abs(z)>H+8))return bad();
  const portal=credited&&v.last&&(inArena&&q.fight&&!previousArena||
   previousArena&&!q.fight&&!inArena&&Math.hypot(x-q.entry.x,z-q.entry.z)<8);
  if(v.deadAt!=null&&d.al===1){
   if(n-v.deadAt<450&&!(mode==='Zombies'&&zq.r>v.downRound))return false;
   v.deadAt=null;v.last=null;recentDamage.delete(cn.peer);
  }
  if(mode==='Zombies'){
   d.dn=Number(!d.al&&d.dn===1);
   d.rv=d.al&&netPlayerId(d.rv)&&d.rv!==cn.peer&&hasOwn(names,d.rv)?d.rv:null;
   d.rf=d.rf===1?1:0;
  }
  if(!portal&&v.last){
   const dt=(n-v.last.n)/1000;
   // Use the last accepted pose. Rejected updates may arrive in bursts after
   // a frame stall, or while a knock / round respawn is still in transit.
   if(dt<1.5&&Math.hypot(x-v.last.x,z-v.last.z)>1+Math.max(.066,dt)*38)return false;
  }
  v.last={x,z,n};
 }
 else if(t==='sh'||t==='skx'){
  if(![d.x,d.y,d.z].every(value=>Number.isFinite(value)&&Math.abs(value)<1500)||
     t==='sh'&&(typeof d.w!=='string'||!hasOwn(W,d.w)))return bad();
  if(d.w==='KEY'){
   const jovian=mode==='Zombies'&&sel.map===JUPITER_MAP&&zq?.jupiter?.owners.has(d.id);
   if(!jovian){
    if(!lunarQuestActive()||!(v.lunarRounds>0)||v.deadAt!=null)return false;
    v.lunarRounds--;
   }
  }
  if(t==='skx'&&d.fx!==undefined&&d.fx!=='precision'&&d.fx!=='guided'&&(d.fx!=='uav'||!netInteger(d.u)||!Number.isFinite(d.ry))&&
     (d.fx!=='chopper'||!streakChopperTypes.has(d.m)||!netInteger(d.u)||!Number.isFinite(d.ry)||!Number.isFinite(d.sc)||d.sc<=0||d.sc>2.2))return false;
 }else if(t==='lunar-use'){
  if(!lunarQuestActive()||!netInteger(d.node,lunarSecretSites.length-1)||v.deadAt!=null||
     (v.lunarUseAt!=null&&n-v.lunarUseAt<250))return false;
  v.lunarUseAt=n;
 }else if(t==='tdh'){
  if(!run||over||sel.map!==DERBY||v.deadAt!=null||!netInteger(d.i,2)||!netInteger(d.s)||!netInteger(d.d,400)||d.d<1)return false;
  v.truckHits=(v.truckHits||[]).filter(at=>n-at<1000);
  if(v.truckHits.length>=24)return false;
  v.truckHits.push(n);
 }else if(t==='skh'){
  if(!teamCanHit(cn.peer,d.to)||!netInteger(d.u)||!Number.isFinite(d.d)||d.d<=0||d.d>400)return false;
 }else if(t==='zqv'){
  if(!netPlayerId(d.to)||d.to===cn.peer||!hasOwn(names,d.to))return false;
  const giver=bots.find(player=>player.net&&player.id===cn.peer&&player.al);
  const target=d.to===myId?(P.dead&&zq?.down?P:null):bots.find(player=>player.net&&player.id===d.to&&player.dn);
  if(!giver||!target||Math.hypot(giver.x-target.x,giver.y-target.y,giver.z-target.z)>5)return false;
 }
 else if(t==='sko'){
  if(!Array.isArray(d.l)||d.l.length>36)return false;
  v.sko=v.sko.filter(x=>n-x<1000);if(v.sko.length>=12)return false;v.sko.push(n);
 }
 else if(t=='chat'){v.chat=v.chat.filter(x=>n-x<3000);if(v.chat.length>=4)return false;v.chat.push(n)}
 return true}
var hitRate=Object.create(null);function hitRateOK(id,dm){const n=performance.now(),a=(hitRate[id]=(hitRate[id]||[]).filter(x=>n-x[0]<1000));a.push([n,dm]);return a.reduce((s,x)=>s+x[1],0)<=760}
function regOpen(cn){
 if(!netPlayerId(cn.peer)){bhReject(cn,'Invalid connection identity.');return false}
 if(isHost&&(removedPeers.has(cn.peer)||conns.some(c=>c.peer===cn.peer&&c.open))){
  if(removedPeers.has(cn.peer))sendPeerPacket(cn,{t:'removed',w:'You were removed from this room.'});
  cn.blocked=true;setTimeout(()=>cn.close(),350);return false;
 }
 const ticket=isHost?roomTickets.get(cn.peer):null;
 if(isHost&&!ticket&&netOn&&run){
  sendPeerPacket(cn,{t:'room-denied',w:'A match is in progress. Join after the host returns to the lobby.'});
  cn.blocked=true;setTimeout(()=>cn.close(),350);return false;
 }
 if(isHost&&(ticket&&cn.reclaimed!==ticket||!ticket&&roomLocked)){
  sendPeerPacket(cn,{t:'room-denied',w:ticket?'This connection could not reclaim its seat.':'The host has locked this room.'});
  cn.blocked=true;setTimeout(()=>cn.close(),350);return false;
 }
 if(isHost&&maxP&&(conns.length>=maxP-1||partyActive&&run&&!hasOwn(names,cn.peer))){
  sendPeerPacket(cn,{t:'full'});cn.blocked=true;setTimeout(()=>cn.close(),400);return false;
 }
 cn.last=performance.now();rcTry=0;
 if(grace[cn.peer]){clearTimeout(grace[cn.peer]);delete grace[cn.peer];feed((names[cn.peer]||'Player')+' reconnected')}
 conns.push(cn);
 if(isHost){
  const key=ticket||Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  roomTickets.set(cn.peer,key);
  sendPeerPacket(cn,{t:'admitted',ticket:key,locked:roomLocked});
 }
 sendPeerPacket(cn,{t:'hi',id:myId,n:myName,look:idrLocal()});
 lobby(isHost?'Player joined':'Connected. Waiting for the host to start…');return true;
}
function acceptGamePacket(data,link){
 if(link.blocked)return;
 try{
  if(!isHost){
   if(link.peer!==hostPid||!hostPacketTypes.has(data.t))return;
   const target=packetTarget(data);
   if(target&&target!==myId||data.t==='s'&&!validNetPose(data))return;
  }
  if(acceptRoomPacket(data,link)&&(!isHost||hostVet(data,link)))onMsg(data,link);
 }catch{}
}
function roomJoinFailure(cn){
 if(cn.joinFailure)return cn.joinFailure;
 if(cn.channelOpened)return 'The connection opened, but room verification did not finish.';
 return 'The connection could not open before invite verification. Network: '+(cn.iceState||'channel never opened')+'.';
}
function roomTransportFailure({reason,ice}){
 const message=ice==='failed'?'WebRTC could not establish a route to the host.':
  reason==='timeout'?'The connection to the host timed out.':
  reason==='setup'?'The browser could not start a connection to the host.':
  reason==='closed'?'The connection closed before the room could open.':
  'The connection failed before the room could open.';
 const state=ice?' Last WebRTC state: '+ice+'.':'';
 return message+state+' This party needs a direct WebRTC connection.';
}
function reg(cn){
 const owner=net;
 cn.last=performance.now();cn.vf=0;cn.auth=roomAuth;
 pendingRoomLinks.add(cn);
 const timedOut=()=>{
  pendingRoomLinks.delete(cn);
  if(net===owner&&!cn.vf){
   if(!isHost){
    cn.joinFailure=roomJoinFailure(cn);
    if(!netOn&&!window.SD_SPLIT&&!conns.length){failInitialJoin(owner,cn.joinFailure);cn.close();return}
    lobby(cn.joinFailure);
   }
   cn.close();
  }
 };
 const verifyLimit=window.SD_SPLIT?12000:25000;
 const openLimit=isHost&&!window.SD_SPLIT&&cn.peerConnection?directRoomJoinExtendedTimeout+5000:verifyLimit;
 if(!cn.transportPending)cn.verifyTimer=setTimeout(timedOut,openLimit);
 cn.on('open',()=>{
  clearTimeout(cn.verifyTimer);
  if(net!==owner){cn.close();return}
  cn.verifyTimer=setTimeout(timedOut,verifyLimit);
  if(!isHost)lobby('Connected to the host. Verifying the invite…');
  bhStart(cn);
 });
 /* Report why a link died instead of the generic "check the code" message. */
 const watchIce=()=>{
  const pc=cn.peerConnection;if(!pc||cn.iceWatched===pc)return;cn.iceWatched=pc;
  cn.iceState=pc.iceConnectionState;
  pc.addEventListener('iceconnectionstatechange',()=>{
   if(pc.iceConnectionState!=='closed')cn.iceState=pc.iceConnectionState;
   console.info('[net] ICE '+pc.iceConnectionState);
  });
 };
 watchIce();cn.on('open',watchIce);cn.on('transport',watchIce);
 peerPackets(cn,'t',d=>{
  if(net!==owner||cn.blocked)return;
  cn.last=performance.now();
  if(d.t==='bh1'||d.t==='bh2'||d.t==='bhx'){if(!cn.vf)bhMsg(d,cn);return}
  if(!cn.vf){
   // The remote proof may complete while the local digest is still pending.
   if(cn.answer&&(!isHost||d.t==='hi')){
    const pending=cn.pq||=[];
    if(pending.length<20)pending.push(d);
   }
   return;
  }
  if(d.t==='ping'){if(cn.open)sendPeerPacket(cn,{t:'pong'});return}
  if(d.t!=='pong')acceptGamePacket(d,cn);
 },()=>{
  if(net!==owner)return;
  if(isHost&&cn.vf)bhKick(cn,'too many invalid network messages');
  else cn.close();
 });
 cn.on('error',()=>{
  if(net===owner&&!isHost&&!cn.vf&&!cn.replacing){
   lobby(roomJoinFailure(cn));
  }
 });
 cn.on('close',()=>{clearTimeout(cn.verifyTimer);pendingRoomLinks.delete(cn);if(net===owner&&!cn.replacing)netLost(cn)});
}
/* a connection ended. Players who say goodbye leave at once; anyone else gets 15 s to come back (flaky wifi, tab switches, ICE hiccups) before their body is removed */
function netLost(cn){conns=conns.filter(x=>x!==cn);
 window.SDPartyModRouter?.lost(cn);
 if(isHost){if(cn.blocked)return;if(cn.bye){dropPeer(cn.peer);return}if(cn.vf&&names[cn.peer]&&!grace[cn.peer]){if(run)feed(names[cn.peer]+' lost connection…');grace[cn.peer]=setTimeout(()=>{delete grace[cn.peer];dropPeer(cn.peer)},15000)}else if(cn.vf&&!names[cn.peer])roomTickets.delete(cn.peer);return}
 if(hostBye||!net){
  if(!conns.length){
   if(partyActive){netClose();partyStatus('The leader closed the party.')}
   else lobby('The host closed the lobby');
  }
  return;
 }
 if(!cn.vf&&!netOn&&!conns.length&&Object.keys(names).length<=1&&!window.SD_SPLIT){
  failInitialJoin(net,roomJoinFailure(cn));
  return;
 }
 if(netOn||Object.keys(names).length>1)guestRetry()}
function guestRetry(){
 clearTimeout(rcTimer);
 if(!net||isHost||hostBye)return;
 if(conns.some(c=>c.open)){rcTry=0;return}
 if(pendingRoomLinks.size){rcTimer=setTimeout(guestRetry,2500);return}
 if(rcTry++>=12){lobby('Lost connection to the host');if(netOn)setTimeout(()=>endGame('Disconnected'),300);return}
 lobby('Connection lost. Reconnecting… ('+rcTry+'/12)');if(run)msg('Reconnecting…',1.2);try{if(net.disconnected)net.reconnect()}catch(e){}
 try{const c=connectDataPeer(net,hostPid);if(c)reg(c)}catch(e){}
 rcTimer=setTimeout(guestRetry,2500)
}
/* heartbeat: keeps NAT mappings open, and any link silent for 25 s is closed so it can be retried */
setInterval(()=>{const n=performance.now();for(const c of conns)if(c.open){try{sendPeerPacket(c,{t:'ping'})}catch(e){}if(c.last&&n-c.last>25000){try{c.close()}catch(e){}}}},1000);
function dropPeer(id){roomTickets.delete(id);roomReceived.delete(id);recentDamage.delete(id);const i=bots.findIndex(b=>b.net&&b.id==id);if(i>=0){S.remove(bots[i].m);bots.splice(i,1)}if(!hasOwn(names,id))return;if(run)feed(names[id]+' left');delete names[id];peerLooks.delete(id);if(partyActive)broadcastRoster();lobbyList()}
var nmOf=k=>names[k]||(bots.find(b=>(b.hb||!b.net)&&('b'+b.i)==k)||{}).nm||'?';
/* host-side scoring for kills made by someone other than the host's own hits */
function credit(by){if(!isHost)return;if(mode=='Private'){skNukeCredit(by);return}const kb=by==myId?P:bots.find(b=>(b.net?b.id:'b'+b.i)==by);if(!kb)return;const tm=kb===P?pTeam():kb.team;ts[tm]=(ts[tm]||0)+1;if(kb!==P)kb.k=(kb.k||0)+1;skNukeCredit(by)}
function announce(t,by,head){if(netOn&&isHost&&mode!='Private')netSend({t:'dead',v:'b'+t.i,by:by===P?myId:by.net?by.id:'b'+by.i,head:!!head})}
function syncPuppets(l){
 const ids=new Set(l.map(row=>row[0]));
 for(let k=bots.length-1;k>=0;k--)if(bots[k].hb&&!ids.has(bots[k].i)){
  S.remove(bots[k].m);bots.splice(k,1);
 }
 const replicas=new Map(bots.filter(b=>b.hb).map(b=>[b.i,b]));
 for(const [i,team,al,x,z,nm,wk,rlo,y=0] of l){
  let b=replicas.get(i);
  if(!b){
   b=addBot(1e9,1,botOperator(i),true);b.net=1;b.hb=1;b.i=i;b.id='b'+i;
   b.x=b.tx=x;b.z=b.tz=z;b.y=b.ty=y;b.yaw=0;markOperatorTeam(b.rig,team);
  }
  if(Math.hypot(x-b.tx,z-b.tz)>.05)b.yaw=Math.atan2(x-b.tx,z-b.tz)-Math.PI;
  b.team=team;b.nm=nm;b.al=al;setHeld(b,wk);b.rlOn=!!rlo;b.tx=x;b.tz=z;b.ty=y;
 }
}
function hostChat(text,channel,sender){
 if(!netOn||!isHost||!hasOwn(names,sender)||typeof text!=='string')return;
 const team=teamMode()?mpTeams[sender]:null;
 const message=text.replace(/[\u0000-\u001f\u007f<>]/g,'').trim().slice(0,120);
 if(!message||!['all','team'].includes(channel)||(channel==='team'&&!['A','B'].includes(team)))return;
 const packet=gamePacket({t:'chat',id:sender,m:message,ch:channel,tm:team||''});
 if(!packet)return;
 const frame=encodePeerPacket(packet);
 if(frame===null)return;
 for(const link of conns)if(link.open&&link.vf&&!link.blocked&&link.peer!==sender&&
    (channel==='all'||mpTeams[link.peer]===team))link.send(frame);
 if(sender!==myId&&(channel==='all'||mpTeams[myId]===team))chatRecv(packet);
}
function onMsg(d,cn){
 if(skNukeDetonated()&&['s','b','hit','bh','dead','sh','bsh'].includes(d.t))return;
 if(isHost&&guestRelayTypes.has(d.t))fwd(d,cn);
 switch(d.t){
 case'oi':{const b=bots.find(q=>q.net&&q.id==d.out);if(b){b.out=1;b.al=0;b.m.visible=false;feed((names[d.out]||'A player')+' is out')}break}
 case'bye':if(isHost){cn.bye=1;dropPeer(d.id)}else hostBye=1;break;
 case'hi':{
  const id=cn.peer;
  names[id]=onlineName(d.n);
  if(d.look)peerLooks.set(id,idrRead(d.look));
  if(isHost){broadcastRoster();voxelSync(cn);crashGlassSync(cn)}
  lobbyList();break;
 }
 case'roster':{
  if(!d.r||Array.isArray(d.r)||typeof d.r!=='object')break;
  names=Object.assign(Object.create(null),Object.fromEntries(Object.entries(d.r).slice(0,12)
   .filter(([id])=>netPlayerId(id)).map(([id,name])=>[id,onlineName(name)])));
  peerLooks.clear();
  for(const id of Object.keys(names))if(id!==myId&&hasOwn(d.looks||{},id))peerLooks.set(id,idrRead(d.looks[id]));
  lobbyList();break;
 }
 case'identity':{
  const id=isHost?cn.peer:d.id;
  if(!hasOwn(names,id)||id===myId)break;
  const look=idrRead(d.look);
  peerLooks.set(id,look);
  if(isHost)fwd({t:'identity',id,look},cn);
  lobbyList();break;
 }
 case'full':{
  const party=partyActive;netClose();
  if(party)partyStatus('That party is full or in a match.');else lobby('That lobby is full (4 players)');
  break;
 }
 case'admitted':
  if(!isHost&&cn.peer===hostPid&&typeof d.ticket==='string'&&/^[0-9a-f]{32}$/.test(d.ticket)){
   roomTicket=d.ticket;roomLocked=d.locked===true;syncRoomLockControls();
  }
  break;
 case'room-policy':
  if(!isHost&&cn.peer===hostPid&&typeof d.locked==='boolean'){
   roomLocked=d.locked;lobby(roomLocked?'The host locked the room to new players.':'The host reopened the room.');
  }
  break;
 case'room-denied':{
  if(isHost||cn.peer!==hostPid)break;
  const message=typeof d.w==='string'?d.w.slice(0,100):'This room is locked.';
  hostBye=1;
  if(run||fin)exitNetworkMatch();else netClose();
  lobby(message);partyStatus(message);
  break;
 }
 case'removed':{
  if(isHost||cn.peer!==hostPid)break;
  const party=partyActive,line=typeof d.w==='string'?d.w.slice(0,120):'Removed from the room.';
  hostBye=1;
  if(run||fin)exitNetworkMatch();else netClose();
  if(party)partyStatus(line);else lobby(line);
  break;
 }
 case'vox-update':case'vox-shots':case'vox-blast':voxelNet(d,cn);break;
 case'crash-glass-hit':case'crash-glass-state':crashGlassNet(d,cn);break;
 case'party-queue':if(partyActive&&!isHost&&cn.peer===hostPid)receiveBallot(d);break;
 case'party-ballot':if(isHost&&matchSearch?.ballot&&d.ballot===matchSearch.ballot.id&&netInteger(d.choice,3))castBallot(d.choice,cn.peer);break;
 case'party-return':if(partyActive&&!isHost&&cn.peer===hostPid&&netOn)exitNetworkMatch(true);break;
 case'party-bench':if(partyActive&&isHost){const b=bots.find(b=>b.net&&b.id===cn.peer);if(b){b.al=0;b.m.visible=false}}break;
 case'party-mod-launch':case'party-mod-link':case'party-mod-end':window.SDPartyModRouter?.receive(d,cn);break;
 case'start':
  if(!window.SDPartyModRouter?.mounted()&&!isHost&&cn.peer===hostPid&&Number.isSafeInteger(d.round)&&d.round>latestRoomRound&&
     hasOwn(MAPS,d.map)&&(d.mode==='Private'||hasOwn(MODES,d.mode))&&d.teams&&hasOwn(d.teams,myId)){
   if(partyActive){clearMatchSearch();partyBeforeMatch(d.map,d.mode)}
   latestRoomRound=d.round;setRoomRound(d.round);
   beginNet(d.map,d.mode,d.teams,d.zguide);
  }
  break;
 case's':{const b=bots.find(b=>b.net&&b.id==d.id);if(b){b.tx=d.x;b.ty=d.y;b.tz=d.z;if(mode==='Zombies'&&Math.abs(b.x-b.tx)>150){b.x=b.tx;b.y=b.ty;b.z=b.tz}b.yaw=d.yaw;if(d.w)setHeld(b,d.w,d.cm,d.at,mode==='Zombies'&&netInteger(d.ppap,3)?d.ppap:0);b.st=d.st||0;b.aj=d.aj||0;b.em=(d.em|0)>0&&(d.em|0)<=EMLEN.length?(d.em|0)-1:-1;b.pi=d.pi||0;b.poseRun=d.sp===1;b.poseAim=Number.isFinite(d.ads)?cl(d.ads,0,1):0;b.rlOn=!!d.r;b.knuckles=Number.isFinite(d.kn)&&d.kn>=0&&d.kn<3?d.kn:-1;b.zpts=d.p;b.dn=d.dn;if(mode==='Zombies'){b.reviveWant=d.rv;b.reviveFast=d.rf===1;b.reviveSeen=t0;}b.ji=d.ji===1;if(b.al&&!d.al)burst(V(b.x,1,b.z),16,0x3d6ad6,6,.8,.15);b.al=d.al}break}
 case'hit':{
  if(d.to!==myId||!run||P.dead||!Number.isFinite(d.d)||d.d<=0||
     (d.d>300||!hitRateOK(d.bot!=null?'b'+d.bot:d.id,d.d)))break;
  const attacker=d.bot!=null?bots.find(b=>b.hb&&b.i===d.bot):bots.find(b=>b.net&&!b.hb&&b.id===d.id);
  lastAtk=d.bot!=null?'b'+d.bot:d.id;lastAttackHead=d.head===true;
  try{hurt(Math.min(d.d,10000),attacker,d.bullet===true)}finally{lastAtk='';lastAttackHead=false}
  break;
 }
 case'bh':if(isHost&&mode!='Private'){const t=bots.find(b=>!b.net&&b.i==d.i&&b.al),by=bots.find(b=>b.net&&b.id==d.id);if(t&&by)botHit(t,d.d,by,d.head===true)}break;
 case'dead':{const by=d.by;if(isHost)nukeRuns.delete(d.v);if(isHost)awardTeamAssists(d.v,by,names[d.v]);if(isHost&&mode=='Kill Confirmed')try{kcNetDeath(d)}catch(e){}if(by!=myId)feed(by?`${nmOf(by)} ▸ ${nmOf(d.v)}`:nmOf(d.v)+' died');
  if(mode=='Private'&&by)scores[by]=(scores[by]||0)+1;
  if(isHost&&by)credit(by);
  if(by==myId&&d.v!=myId){kills++;const b=bots.find(b=>b.net&&b.id==d.v);if(b){const head=d.head===true;featKill(b,head);juiceKill(b,head)}}break}
 case'sh':{const b=bots.find(b=>b.net&&b.id==d.id);if(b&&b.al){const end=V(d.x,d.y,d.z);remoteShot(b,d.w,end,undefined,d.hand===1?1:0,mode==='Zombies'&&netInteger(d.ppap,3)?d.ppap:0);if(isHost&&mode==='Zombies'&&zq?.train)lonTrainImpact(d.id,end)}break}
 case'bsh':if(!isHost){const b=bots.find(b=>b.hb&&b.i==d.i);if(b&&b.al)remoteShot(b,d.w,V(d.x,d.y,d.z),b.team=='A'?0x62a8ff:0xff5a3a)}break;
 case'ob':if(typeof d.s==='string')obText=d.s.slice(0,180);break;case'chat':if(isHost)hostChat(d.m,d.ch,cn.peer);else if(cn.peer===hostPid)chatRecv(d);break;
 case'mark':if(isHost)shareSquadMark(d.point,cn.peer,cn);else if(cn.peer===hostPid)receiveSquadMark(d);break;
 case'lunar-use':lunarUseFromGuest(d,cn);break;
 case'lunar-state':if(!isHost&&lunarQuestActive()&&cn.peer===hostPid&&d.to===myId&&
  netInteger(d.node,lunarSecretSites.length-1)&&netInteger(d.stage,lunarSecretSites.length))lunarQuestDisplay(d.stage,d.node);break;
 case'tdh':derbyNetDamage(d);break;case'tdx':if(!isHost&&cn.peer===hostPid)derbyNetExplosion(d);break;
 case'sko':skNetObjs(d);break;case'skh':skNetHit(d);break;case'skx':skNetFx(d);break;case'nuke':
  if(!isHost&&netPlayerId(d.by)&&(!teamMode()||netTeam(d.team)))skNukeSeq({by:d.by,name:onlineName(d.name),team:netTeam(d.team)});
  break;
 case'breach':if(!isHost&&cn.peer===hostPid)receiveBreachState(d);break;
 case'assist':if(!isHost&&run&&supportMode()&&cn.peer===hostPid&&netPlayerId(d.seat)&&netInteger(d.total))confirmTeamAssist(d.seat,d.total,onlineName(d.victim));break;
 case'kd':case'kg':try{kcNetRecv(d)}catch(e){}break;
 case'z':if(!isHost){ds=d.ds;if(d.hp&&mode=='Hardpoint')hpApply(d.hp);else d.z.forEach((a,k)=>{const z=zones[k];if(!z)return;z.o=a[0];z.cp=a[1]})}break;
 case'b':if(!isHost)syncPuppets(d.l);break;
 case'f':if(!isHost){d.f.forEach((a,i)=>{const f=flags[i];if(!f)return;if(a[3]==myId&&f.byk!=myId)msg('You have the flag! Bring it home',2.5);f.st=a[0];f.x=a[1];f.z=a[2];f.byk=a[3]});if(d.cs)cs=d.cs}break;
 case'feed':if(!isHost&&cn.peer===hostPid&&typeof d.s==='string'){feed(d.s.slice(0,180));if(d.objective===true)arenaObjectiveSound()}break;
 case'pop':if(!isHost)popup(d.a,d.b);break;
 case'end':if(!isHost&&typeof d.w==='string'&&d.w.length<=100){
  let w=d.w;
  if(teamMode()&&w!=='Draw')w=(w==='Victory')===(myTeam===netTeam(d.ht))?'Victory':'Defeat';
  else if(netPlayerId(d.nk))w=d.nk===myId?'Victory':(names[d.nk]||'A player')+' wins';
  else if(w==='Victory'&&mode!=='Zombies')w=(names[d.id]||'Host')+' wins';
  netBd=vettedMatchBoard(d.bd);netSc=d.sc?netTeamScores(d.sc):null;
  if(nukeFinale){if(d.nk===nukeFinale.by)nukeFinale.receivedEnd=true;break}
  if(w==='Victory'&&zq?.jupiter?.quest?.stage===JP.LAUNCH)break;
  endGame(w);
 }break;default:if(d.t&&d.t.length>1&&d.t[0]=='z')zNet(d,cn)}}
function addNetBot(id,team){const b=addBot(1e9,1,peerLooks.get(id)?.operator||'recruit',true);b.net=1;b.id=id;b.al=0;b.m.visible=false;b.tx=b.ty=b.tz=b.x=b.z=b.yaw=0;b.team=team||id;b.nm=names[id]||'Player';b.k=0;
 if(teamMode())markOperatorTeam(b.rig,b.team)}
function hostStart(){let m=$('#pmode').value,map=$('#pm').value;PBOTS=Math.max(0,Math.min(12,+($('#pbots')&&$('#pbots').value)));if(isNaN(PBOTS))PBOTS=null;const pick=a=>a[Math.random()*a.length|0];
 if(m=='Zombies'){if(Object.keys(names).length>4)return lobby('Zombies supports up to 4 players');map=(()=>{const v=$('#pm')&&$('#pm').value;return MAPS[v]&&MAPS[v].zm?v:(MAPS[sel.zmap]&&MAPS[sel.zmap].zm?sel.zmap:Object.keys(MAPS).find(k=>MAPS[k].zm))})()}
 else{if(m=='?'||m!=='Private'&&!hasOwn(MODES,m))m=randomMultiplayerMode(true);if(!hasOwn(MAPS,map)||!mapSupportsMode(MAPS[map],m))map=pick(Object.keys(MAPS).filter(k=>mapSupportsMode(MAPS[k],m)))}
 startNetworkMatch(map,m,partyActive,true);
}
let privateRound=false;
function startNetworkMatch(map,m,asParty=false,custom=false){
 if(m===RELAY_BREACH)map=SWITCHYARD;
 if(!isHost||!net?.open||(asParty&&run))return;
 const team=['Team Deathmatch','Capture the Flag','Domination','Hardpoint','Kill Confirmed',RELAY_BREACH].includes(m),teams={};
 privateRound=custom;
 Object.keys(names).forEach((id,k)=>{teams[id]=m==='Zombies'||team&&asParty&&!custom?'A':team?(k%2?'B':'A'):id});
 if(asParty)partyBeforeMatch(map,m);
 setRoomRound(++latestRoomRound);
 const guide=sel.zguide==='directed'?'directed':'normal';
 netSend({t:'start',map,mode:m,teams,round:roomRound,zguide:guide});beginNet(map,m,teams,guide);
}
let netZGuide='normal';
function beginNet(map,m,teams,guide=sel.zguide){netZGuide=guide==='directed'?'directed':'normal';if(window.SD_ENGINE_MOD)return;if(soloMode==null)soloMode=sel.mode;sel.map=map;sel.mode=m;mpTeams=teams;myTeam=teams[myId]||'A';netOn=1;net?.setMatchActive?.(true);scores={};document.body.classList.add('net');startGame();syncBackgroundMatch();for(const id in names)if(id!=myId)addNetBot(id,teams[id]);}
function netShot(k,o,d,len,hand=0){netSend({t:'sh',w:k,hand,ppap:mode==='Zombies'?cw()?.pap||0:0,x:+(o.x+d.x*len).toFixed(1),y:+(o.y+d.y*len).toFixed(1),z:+(o.z+d.z*len).toFixed(1)})}
function mpEnd(t){netSend({t:'end',w:t,ht:myTeam,nk:NUKE_BY||0,bd:board().map(r=>[r.id,r.nm,r.k,r.d,r.tm,r.operator,r.a,Boolean(r.bot)]),sc:teamMode()?(breachActive()?breach.score:mode=='Capture the Flag'?cs:mode=='Domination'||mode=='Hardpoint'?ds:mode=='Kill Confirmed'?kc:{A:ts.A||0,B:ts.B||0}):null})}
function netTick(dt){if(!run||skNukeDetonated())return;nacc+=dt;if(nacc>.066){nacc=0;netSend({t:'s',...(breachActive()?{br:breach.round}:{}),x:+P.x.toFixed(2),y:+P.y.toFixed(2),z:+P.z.toFixed(2),yaw:+Math.atan2(Math.sin(yaw),Math.cos(yaw)).toFixed(2),al:P.dead?0:1,w:cw().k,cm:fpG.userData.camo||'',at:fpG.userData.attachments||[],r:rel>0?1:0,kn:mode==='Zombies'&&zq?.pap&&!zq.pap.mel?+zq.pap.t.toFixed(2):-1,ppap:mode==='Zombies'?cw()?.pap||0:0,p:zq?zq.pts:0,ji:jupiterIntroActive()?1:0,dn:zq&&zq.down?1:0,...(mode==='Zombies'?{rv:zReviveIntent(),rf:zq?.perks.rev?1:0}:{}),st:ST.slide>0?3:ST.dive>0?4:ST.prone?2:ST.crouch?1:0,aj:P.on||P.swimming?0:1,em:EMO.cur?EMO.cur.id+1:0,pi:+pitch.toFixed(2),ads:+ST.ads.toFixed(2),sp:ST.tac>0||(P.spr||0)>.55?1:0})}
 if(isHost&&mode!='Private'){bacc+=dt;if(bacc>.1){bacc=0;if(mode!='Zombies')netSend({t:'b',l:bots.filter(b=>!b.net).map(b=>[b.i,b.team,b.al?1:0,+b.x.toFixed(1),+b.z.toFixed(1),b.nm,b.wk,b.rl>0?1:0,+b.y.toFixed(2)])})}oacc+=dt;if(oacc>.25){oacc=0;netSend({t:'ob',s:$('#ob').textContent})}}
 const k=Math.min(1,dt*12);for(const b of bots)if(b.net){b.x+=(b.tx-b.x)*k;b.y+=(b.ty-b.y)*k;b.z+=(b.tz-b.z)*k;b.m.position.set(b.x,b.y,b.z);b.tyaw=b.yaw+Math.PI;if(!b.al&&b.ry==null)b.m.rotation.y=b.tyaw;const lie=mode=='Zombies'&&!b.al&&b.dn;if(!b.al){b.m.rotation.y=b.tyaw}const pp=b.pp||0,ry_=b.ry==null?b.tyaw:b.ry,sf=lie?0:pp*.85;b.m.rotation.x=lie?-1.5:pp*(b.st==4?1.05:1.45);b.m.position.set(b.x-Math.sin(ry_)*sf,b.y+(lie?.16:pp*(b.st==4?.55:.17)),b.z-Math.cos(ry_)*sf);b.m.visible=!!b.al||!!lie;b.hp=1e9}
 if(!isHost&&mode=='Domination')for(const z of zones)zoneVis(z);
 if(!isHost&&mode=='Capture the Flag')for(const f of flags){f.m.position.set(f.x,lunarObjectiveY(f.x,f.z),f.z);f.m.visible=f.byk!=myId}}
function privTick(){const top=Math.max(0,...Object.values(scores));setObjectiveText(`Players only · You ${scores[myId]||0} · Top ${top} / 15`);for(const id in scores)if(scores[id]>=15){endGame(id==myId?'Victory':(names[id]||'A player')+' wins');return}}

/* ===================== menu.js ===================== */
/* ---------- main menu, pause menu, dev menu ---------- */
var vol=1,shk=1,ma=0,fovBase=80;var $$=q=>document.querySelectorAll(q);
$('#pmode').innerHTML='<option value="Private">Free-for-all (players only)</option>'+Object.keys(MODES).filter(k=>k!='Zombies').map(k=>`<option>${k}</option>`).join('')+'<option value="?">Random mode</option>';
for(const k in MAPS)if(mapSupportsMode(MAPS[k],'arena'))$('#pm').insertAdjacentHTML('beforeend',`<option>${k}</option>`);$('#pm').insertAdjacentHTML('beforeend','<option value="?">Random map</option>');
try{$('#nm').value=localStorage.getItem('sdrill-name')||('Player'+(100+Math.random()*900|0))}catch(e){$('#nm').value='Player'+(100+Math.random()*900|0)}
let profileIdentityReady=false,profileIdentityKey='';
function profileHeading(){
 const name=$('#nm').value.trim()||'Player',identity=$('#profile-identity');
 $('#profile-open').setAttribute('aria-label','Player profile for '+name);
 if(!profileIdentityReady){identity.textContent=name;return}
 const look=idrLocal(),key=JSON.stringify([name,look.card,look.emblem,look.layers,look.title]);
 if(key===profileIdentityKey)return;
 profileIdentityKey=key;
 identity.innerHTML=idrPlate(look,name);
}
addEventListener('sd-ready',()=>{profileIdentityReady=true;profileHeading()},{once:true});
function toggleProfile(open,focus=false){
 $('#prof').hidden=!open;$('#profile-open').setAttribute('aria-expanded',String(open));
 if(focus&&$('#menu').style.display==='block')$(open?'#nm':'#profile-open').focus();
}
$('#nm').oninput=()=>{
 profileHeading();
 try{localStorage.setItem('sdrill-name',$('#nm').value.trim().slice(0,12))}catch(e){}
};
profileHeading();
$('#profile-open').onclick=()=>toggleProfile($('#prof').hidden,true);
document.addEventListener('click',e=>{if(!$('#prof').hidden&&!e.target.closest('#prof,#profile-open,#osk'))toggleProfile(false)});
var app='mp';
const playPanel=()=>app==='zm'?'zplay':'lobby';
function showMenuPanel(page){
 if(window.SD_MOD_SESSION&&page==='priv')return;
 const panel=$('#p-'+page);
 if(!panel)return;
 if(page!=='queue')clearMatchSearch();
 if(page==='play')renderMatchSetup();
 if(page==='record')renderCombatRecord(app);
 if(page==='passes')renderPasses();
 if(page==='pass')passRender();
 const primary={play:playPanel(),record:playPanel(),pass:'passes',queue:'lobby',priv:playPanel(),zguide:'zplay',ks:'load',cust:app==='zm'?'cust':'load'}[page]||page;
 $$('#menu .pn').forEach(p=>p.classList.toggle('on',p===panel));
 for(const item of $$('#nav button')){
  const active=item.dataset.p===primary&&item.classList.contains(app);
  item.classList.toggle('on',active);
  if(active)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
 }
 $('#settings-open').classList.toggle('on',page==='set');
 panel.scrollTop=0;toggleProfile(false);
}
function openMenuPanel(page,focus=true){
 if(page==='deployment')page=playPanel();
 const button=$('#nav [data-p="'+page+'"].'+app);
 if(button)button.click();else showMenuPanel(page);
 if(focus&&typeof clickables==='function'){
  const panel=$('#p-'+page),first=panel&&clickables(panel)[0];
  (panel?.querySelector('[data-initial-focus]:not(:disabled)')||first||button)?.focus({preventScroll:true});
 }
}
for(const b of $$('#nav button[data-p]'))b.onclick=()=>{showMenuPanel(b.dataset.p);if(b.dataset.p==='priv'&&partyReady)partyStatus()};
$('#settings-open').onclick=()=>openMenuPanel('set');
$('#menu').addEventListener('click',e=>{
 const b=e.target.closest('button[data-panel]');
 if(b)openMenuPanel(b.dataset.panel);
});
function menuBack(){
 if(!$('#prof').hidden){toggleProfile(false,true);return}
 const current=$('#menu .pn.on')?.id;
 if(current==='p-queue'){cancelMatchSearch();return}
 if(current==='p-pass'){openMenuPanel('passes');return}
 if(current==='p-identity'&&$('#p-identity [data-idr-tab="creator"][aria-pressed="true"]')){
  $('#locker-category').value='emblems';$('#locker-category').dispatchEvent(new Event('change',{bubbles:true}));$('#locker-category').focus();return;
 }
 if(current==='p-ks'||current==='p-cust'&&app==='mp'){openMenuPanel('load');return}
 if(current==='p-zplay'||current==='p-lobby'){goHome();return}
 openMenuPanel(playPanel());
}
const zOperations={
 'Hollow Estate':{type:'Mansion',brief:'Descend into the crypt for Crypt Tonic, then fight up close to heal with every melee kill.'},
 London:{type:'City · Underground',brief:'Start on Platform 2 and buy your way up to Westminster. The supply train arrives every 15 rounds.'},
 [JUPITER_MAP]:{type:'Jupiter research base',brief:'A research station above Jupiter’s storms.'},
 [ROOM_CHALLENGE]:{type:'Close quarters',brief:'Hold a single room. Use Bolt Brew to reinforce the barricade and make every point count.'}
};
const playlistKinds={
 [RELAY_BREACH]:'Round-based assault',
 Slayer:'Free-for-all',
 'One in the Chamber':'Elimination',
 Survival:'Wave survival',
 'Time Attack':'Timed free-for-all',
 'Team Deathmatch':'Team combat',
 'Capture the Flag':'Team objective',
 'Kill Confirmed':'Team objective',
 Hardpoint:'Team objective',
 Domination:'Team objective',
 'Gun Game':'Weapon progression'
};
function renderMatchSetup(){
 const modeKey=sel.rm?'?':sel.mode,mapKey=sel.rp?'?':sel.map;
 const modes=$('#md'),maps=$('#mp');
 if(!modes.childElementCount){
  modes.innerHTML=[...Object.keys(MODES).filter(k=>k!=='Zombies'),'?'].map(k=>{
   const kind=k==='?'?'Any playlist':playlistKinds[k]|| (modeLabels[k]&&modPlaylists.get(k)?.base)||'Multiplayer';
   const mark=k==='?'?'shuffle':kind.startsWith('Team')?'team':kind==='Wave survival'?'wave':'target';
   return `<button class="c playlist-choice" data-a="mode" data-v="${esc(k)}"><span class="playlist-mark" data-kind="${mark}" aria-hidden="true"></span>
    <span><b>${k==='?'?'Random mode':esc(modeLabels[k]||k)}</b><small>${kind}</small></span><span class="setup-check" aria-hidden="true"></span></button>`;
  }).join('');
  maps.innerHTML=[...Object.keys(MAPS).filter(k=>mapSupportsMode(MAPS[k],'arena')),'?'].map(k=>`<button class="c map-choice" data-a="map" data-v="${esc(k)}" data-map-art="${esc(k)}">
   <span class="map-choice-art" aria-hidden="true"></span><b>${k==='?'?'Random map':esc(MAPS[k]?.modName||k)}</b><span class="setup-check" aria-hidden="true"></span></button>`).join('');
 }
 for(const b of modes.children)b.setAttribute('aria-pressed',String(b.dataset.v===modeKey));
 const course=modeLabels[modeKey]&&modPlaylists.get(modeKey);
 for(const b of maps.children){
  b.setAttribute('aria-pressed',String(b.dataset.v===mapKey));
  b.disabled=modeKey===RELAY_BREACH?b.dataset.v!==SWITCHYARD:!!course?.objectives&&b.dataset.v!==course.map;
 }
 $('#setup-rule').textContent=modeKey==='?'?'A playlist is picked when the search starts.':MODES[modeKey];
 $('#setup-map').dataset.mapArt=mapKey;
 $('#setup-map-name').textContent=mapKey==='?'?'Random map':MAPS[mapKey].modName||mapKey;
 if(window.SD_MOD_SESSION)modPaintMapCards('#p-play');
 $('#setup-map-note').textContent=mapKey==='?'?'An arena is picked when the search starts.':MAPS[mapKey].d;
}
let matchSearch=null,queuedBotNames=[];
function clearMatchSearch(){
 const previous=matchSearch;
 if(previous){clearTimeout(previous.timer);clearInterval(previous.ballot?.clock);matchSearch=null;if(partyActive&&isHost)netSend({t:'party-queue',active:false})}
 return previous;
}
function cancelMatchSearch(){
 const search=clearMatchSearch();
 if(search)openMenuPanel(search.origin);
}
function randomMultiplayerMode(includePrivate=false){
 const modes=Object.keys(MODES).filter(mode=>mode!=='Zombies'&&mode!==RELAY_BREACH);
 if(includePrivate)modes.unshift('Private');
 const weight=mode=>mode==='Gun Game'||mode==='One in the Chamber'?1:4;
 let roll=Math.random()*modes.reduce((sum,mode)=>sum+weight(mode),0);
 for(const mode of modes){roll-=weight(mode);if(roll<0)return mode}
 return modes.at(-1);
}
function showMatchSearchPhase(phase,duration=0){
 if(!matchSearch)return;
 const {mode,map}=matchSearch.choice,assigned=phase>0||mode===RELAY_BREACH;
 $('#p-queue').dataset.phase=phase;
 $('#p-queue').style.setProperty('--queue-time',duration+'ms');
 $('#queue-map').dataset.mapArt=assigned?map:sel.rp?'?':map;
 $('#queue-title').textContent=[partyActive?'Finding party match':'Finding match','Assembling match','Entering match'][phase];
 $('#queue-detail').textContent=[partyActive?'Preparing a match for your squad.':'Preparing an arena and roster.','Setting up the match rules and spawn points.',''][phase];
 $('#queue-location').textContent=assigned||!sel.rp?MAPS[map]?.modName||map:'Arena pending';
 $('#queue-mode').textContent=assigned||!sel.rm?modeLabels[mode]||mode:'Random playlist';
 for(const [index,step] of [...$('#queue-steps').children].entries()){
  step.classList.toggle('done',index<phase);
  if(index===phase)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');
 }
}
function enterQueuedMatch(search){
 if(matchSearch!==search)return;
 clearMatchSearch();
 if(run||net&&!partyActive||partyActive&&(!isHost||!net?.open))return openMenuPanel(search.origin);
 const {choice}=search;
 queuedBotNames=Object.values(search.ballot?.fakes||{});
 if(search.ballot){sel.rm=sel.rp=0}
 beep(660,.1,'triangle',.026);
 if(partyActive){PBOTS=null;startNetworkMatch(choice.map,choice.mode,true);return}
 Object.assign(sel,choice);saveSet();
 openMenuPanel('lobby',false);
 startGame();
}
function makeBallot(preferred){
 const maps=Object.keys(MAPS).filter(key=>mapSupportsMode(MAPS[key],'arena')&&key!==SWITCHYARD);
 const choices=[];
 const pick=()=>{const mode=randomMultiplayerMode();return {mode,map:maps[Math.floor(Math.random()*maps.length)]}};
 choices.push(preferred);
 choices.push(Math.random()<.36&&preferred.mode!==RELAY_BREACH?{mode:RELAY_BREACH,map:SWITCHYARD}:pick());
 let third=pick();
 while(choices.some(choice=>choice.map===third.map&&choice.mode===third.mode))third=pick();
 choices.push(third);
 let hidden=pick();
 while(choices.some(choice=>choice.map===hidden.map&&choice.mode===hidden.mode))hidden=pick();
 choices.push(hidden);
 for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]]}
 return {id:Date.now(),choices,votes:new Map(),ends:performance.now()+5000,winner:-1};
}
function ballotLook(seed){
 const colors=Object.keys(IDR_CARDS).filter(id=>id!==DARK_OPS_CARD),marks=Object.keys(IDR_PRESETS);
 let hash=0;
 for(const ch of String(seed))hash=(hash*31+ch.charCodeAt(0))>>>0;
 return idrRead({card:colors[hash%colors.length],emblem:marks[Math.floor(hash/37)%marks.length]});
}
function paintBallot(search){
 const b=search.ballot,root=$('#queue-ballot');
 const time=Math.max(0,Math.ceil((b.ends-performance.now())/1000)),seat=myId||'me';
 const changed=root.dataset.ballot!==String(b.id);
 if(changed){
  root.dataset.ballot=b.id;
  root.innerHTML='<div class="ballot-clock"><b>Vote for the next match</b><span></span></div><div class="ballot-choices"></div>';
  root.lastElementChild.innerHTML=b.choices.map((c,i)=>`<button data-choice="${i}" data-map-art="${i===3?'?':esc(c.map)}" aria-pressed="false"><i class="map-feature-image"></i><span class="ballot-label"><small>${i===3?'Hidden playlist':esc(modeLabels[c.mode]||c.mode)}</small><strong>${i===3?'Mystery':esc(c.map)}</strong></span><span class="ballot-stamps"></span></button>`).join('');
 }
 root.hidden=false;
 root.firstElementChild.lastElementChild.textContent=b.winner<0?time+'s':'Locked';
 const choices=root.lastElementChild.children;
 for(let i=0;i<choices.length;i++){
  const btn=choices[i],stamps=btn.lastElementChild,entries=[...b.votes].filter(([,choice])=>choice===i).map(([id])=>id);
  if(b.winner===i)btn.dataset.winner='';
  btn.disabled=b.winner>=0;btn.setAttribute('aria-pressed',b.votes.get(seat)===i);
  for(const stamp of [...stamps.children])if(!entries.includes(stamp.dataset.seat))stamp.remove();
  for(const id of entries){
   if([...stamps.children].some(stamp=>stamp.dataset.seat===id))continue;
   const look=id===seat?idrLocal():peerLooks.get(id)||ballotLook(b.fakes?.[id]||id),mark=document.createElement('span');
   const layers=look.emblem==='custom'?look.layers:IDR_PRESETS[look.emblem].layers;
   mark.className='ballot-stamp';mark.dataset.seat=id;
   mark.title=id===seat?hname():names[id]||b.fakes?.[id]||'Opponent';
   mark.innerHTML=idrEmblemArt(layers);stamps.appendChild(mark);
  }
 }
}
function sendBallot(){
 const b=matchSearch?.ballot;
 if(!partyActive||!isHost||!b)return;
 netSend({t:'party-queue',active:true,ballot:{id:b.id,choices:b.choices.map((choice,i)=>i===3?null:choice),
  remaining:Math.max(0,b.ends-performance.now()),votes:[...b.votes],winner:b.winner,fakes:b.fakes}});
}
function castBallot(choice,id=myId||'me'){
 const b=matchSearch?.ballot;
 if(!b||b.winner>=0||performance.now()>=b.ends)return;
 b.votes.set(id,choice);paintBallot(matchSearch);
 if(partyActive&&!isHost)netSend({t:'party-ballot',ballot:b.id,choice});else sendBallot();
}
function receiveBallot(packet){
 const b=packet.ballot;
 if(!packet.active){if(matchSearch?.remote)cancelMatchSearch();return}
 if(!b||!Array.isArray(b.choices)||b.choices.length!==4||!b.choices.slice(0,3).every(c=>c&&MAPS[c.map]&&mapSupportsMode(MAPS[c.map],c.mode)&&hasOwn(MODES,c.mode))||!Array.isArray(b.votes))return;
 if(!matchSearch?.remote||matchSearch.ballot.id!==b.id){
  clearMatchSearch();const search={origin:'lobby',remote:true,choice:b.choices[0]};
  search.ballot={id:b.id,choices:b.choices,clock:setInterval(()=>{if(matchSearch===search)paintBallot(search)},125)};
  matchSearch=search;showMenuPanel('queue');showMatchSearchPhase(1,cl(b.remaining||0,0,5000));
  $('#queue-title').textContent='Map and mode vote';$('#queue-detail').textContent='';
 }
 Object.assign(matchSearch.ballot,{votes:new Map(b.votes.slice(0,16).filter(entry=>Array.isArray(entry)&&netPlayerId(entry[0])&&netInteger(entry[1],3))),
  ends:performance.now()+cl(b.remaining||0,0,5000),winner:netInteger(b.winner,3)?b.winner:-1,fakes:b.fakes});
 paintBallot(matchSearch);
}
function resolveBallot(search){
 const b=search.ballot,counts=[0,0,0,0],playerVotes=[0,0,0,0];
 for(const [id,i] of b.votes){
  counts[i]++;
  if(!b.fakes||!hasOwn(b.fakes,id))playerVotes[i]++;
 }
 const most=Math.max(...counts),tied=counts.flatMap((n,i)=>n===most?[i]:[]);
 const mostPlayerVotes=Math.max(...tied.map(i=>playerVotes[i]));
 const finalists=tied.filter(i=>playerVotes[i]===mostPlayerVotes);
 b.winner=finalists[Math.random()*finalists.length|0];
 search.choice=b.choices[b.winner];paintBallot(search);sendBallot();
 beep(760,.14,'triangle',.055);
 search.timer=setTimeout(()=>{showMatchSearchPhase(2,240);search.timer=setTimeout(()=>enterQueuedMatch(search),240)},650);
}
function beginMatchSearch(){
 if(matchSearch||app!=='mp'||run)return;
 if(net&&!partyActive){openMenuPanel('priv');return}
 if(partyActive&&!isHost){openGameParty();return}
 const maps=Object.keys(MAPS).filter(key=>mapSupportsMode(MAPS[key],'arena'));
 const fixed=window.SD_MOD_SESSION&&activeMod?.launch?.hideSelection?modModeKey(activeMod.launch.playlist):null;
 const mode=fixed||(sel.rm?randomMultiplayerMode():sel.mode);
 const map=mode===RELAY_BREACH?SWITCHYARD:sel.rp?maps[Math.floor(Math.random()*maps.length)]:sel.map;
 if(window.SD_MOD_SESSION){
  const playlist=modPlaylists.get(mode);
  Object.assign(sel,{mode,map:playlist&&(fixed||playlist.objectives||['Vehicle Arena','Scripted'].includes(playlist.base)||sel.rm&&!sel.rp)?playlist.map:map});
  saveSet();openMenuPanel('lobby',false);startGame();return;
 }
 const search={origin:$('#p-play').classList.contains('on')?'play':'lobby',choice:{mode,map},timer:0};
 matchSearch=search;showMenuPanel('queue');showMatchSearchPhase(0,1400);
 $('#queue-ballot').hidden=true;$('#queue-cancel').focus({preventScroll:true});
 search.timer=setTimeout(()=>{
  showMatchSearchPhase(1,5000);$('#queue-title').textContent='Map and mode vote';$('#queue-detail').textContent='';
  const b=search.ballot=makeBallot(search.choice);
  b.fakes=Object.fromEntries(Array.from({length:5},(_,i)=>['seatbot-'+i,botName('Operator '+(i+1),{})]));
  paintBallot(search);sendBallot();
  b.clock=setInterval(()=>{
   const age=5000-(b.ends-performance.now()),i=Math.floor((age-400)/765),id='seatbot-'+i;
   if(i>=0&&i<5&&!b.votes.has(id))castBallot(Math.random()*4|0,id);
   if(b.winner<0)paintBallot(search);
  },125);
  search.timer=setTimeout(()=>resolveBallot(search),5000);
 },1400);
}
$('#queue-ballot').onclick=e=>{
 const button=e.target.closest('[data-choice]');
 if(button){castBallot(Number(button.dataset.choice));beep(270,.095,'triangle',.05)}
};
$('#queue-cancel').onclick=cancelMatchSearch;

const mpRoundOpening=$('#mp-round-opening'),mpMarkerLayer=$('#mp-objective-markers');
const mpMarkers=[...mpMarkerLayer.children];
const mpMarkerPoint=V();
const mpObjectives={
 [RELAY_BREACH]:'Capture both relays before time expires. Teams switch roles each round.',
 'Slayer':`Be the first to reach ${SLAYER_KILLS} kills.`,
 'Team Deathmatch':'Work with your team to reach 50 kills.',
 'Kill Confirmed':'Collect enemy tags to score. Recover friendly tags to deny points.',
 'Capture the Flag':'Bring the enemy flag home while your own flag is secure.',
 'Domination':'Capture and hold the three control points.',
 'Hardpoint':'Hold the active zone. Move when the position rotates.',
 'Gun Game':'Get a kill with each weapon to advance.',
 'One in the Chamber':'Earn a bullet with every kill. Each life starts with one shot.',
 'Survival':'Stay alive as the waves get larger.',
 'Time Attack':'Get as many kills as you can before time runs out.',
 'Private':'Be the first to reach 15 kills.'
};
function prepareMultiplayerHud(playlist=mode){
 const enabled=!practiceSession&&!window.SD_MOD_SESSION&&Object.hasOwn(mpObjectives,playlist);
 mpRoundOpening.hidden=!enabled;mpMarkerLayer.hidden=true;
 if(!enabled)return false;
 mpRoundOpening.children[0].textContent=MAPS[sel.map].modName||sel.map;
 mpRoundOpening.children[1].textContent=playlist==='Private'?'Free-for-all':playlist;
 mpRoundOpening.children[2].textContent=mpObjectives[playlist];
 return true;
}
function placeMultiplayerMarker(marker,x,z,icon,status,state){
 const distance=Math.hypot(x-C.position.x,z-C.position.z);
 mpMarkerPoint.set(x,(MAPS[sel.map].groundHeight?.(x,z)??0)+2.35,z).project(C);
 marker.hidden=distance<5||mpMarkerPoint.z< -1||mpMarkerPoint.z>=1||Math.abs(mpMarkerPoint.x)>.93||Math.abs(mpMarkerPoint.y)>.83;
 if(marker.hidden)return;
 const label=status+' · '+Math.round(distance)+' m';
 if(marker.children[0].dataset.icon!==icon)marker.children[0].dataset.icon=icon;
 if(marker.children[1].textContent!==label)marker.children[1].textContent=label;
 if(marker.dataset.state!==state)marker.dataset.state=state;
 const transform='translate3d('+Math.round((.5+.5*mpMarkerPoint.x)*innerWidth)+'px,'+Math.round((.5-.5*mpMarkerPoint.y)*innerHeight)+'px,0)';
 if(marker.style.transform!==transform)marker.style.transform=transform;
}
const mpReloadProgress=$('#mp-reload-progress'),mpReloadFill=mpReloadProgress.firstElementChild;
const lunarUseHint=document.createElement('div');
lunarUseHint.id='lunar-use-hint';lunarUseHint.hidden=true;$('#hud').append(lunarUseHint);
function tickMultiplayerHud(camera){
 const hint=camera===C?lunarQuestPrompt():'';
 if(lunarUseHint.hidden===Boolean(hint))lunarUseHint.hidden=!hint;
 if(hint){
  const caption=R.xr.isPresenting||isTouch?hint:(usingPad?'X · ':'F · ')+hint;
  if(lunarUseHint.textContent!==caption)lunarUseHint.textContent=caption;
 }
 zRescueHud(camera);
 updateBreachHud();
 tickCombatCues();
 const reloading=run&&!paused&&!P.dead&&rel>0&&relT>0;
 if(mpReloadProgress.hidden===reloading)mpReloadProgress.hidden=!reloading;
 if(reloading){
  const width=Math.round(cl(1-rel/relT,0,1)*100)+'%';
  if(mpReloadFill.style.width!==width)mpReloadFill.style.width=width;
 }
 if(!mpRoundOpening.hidden&&(!run||t0>=3.4||P.dead))mpRoundOpening.hidden=true;
 const spatial=breachActive()||mode==='Domination'||mode==='Capture the Flag'||mode==='Hardpoint';
 const show=spatial&&run&&!over&&!paused&&!P.dead&&!window.SD_MOD_SESSION&&camera===C&&!R.xr.isPresenting&&!playerScopeActive()&&!ST.mapOn;
 if(mpMarkerLayer.hidden===show)mpMarkerLayer.hidden=!show;
 if(!show)return;
 const team=pTeam();
 let count=0;
 if(breachActive()){
  const [x,z]=breachSite(),attacking=!breach.attack||breach.attack===team;
  const contested=breach.A>0&&breach.B>0;
  placeMultiplayerMarker(mpMarkers[count++],x,z,breach.sector?'2':'1',
   contested?'Contested':attacking?'Breach relay':'Defend relay',contested?'contested':attacking?'enemy':'friendly');
 }else if(mode==='Capture the Flag'){
  const carried=flags.some(flag=>flag.team!==team&&flag.st==='carried'&&(flag.by===P||netOn&&flag.byk===myId));
  for(const flag of flags){
   if(flag.st==='carried')continue;
   const ours=flag.team===team;
   const status=ours?(flag.st==='dropped'?'Return flag':carried?'Deliver flag':'Defend flag'):'Take flag';
   placeMultiplayerMarker(mpMarkers[count++],flag.x,flag.z,ours?'◆':'⚑',status,ours?'friendly':'enemy');
  }
 }else for(const zone of zones){
  const contest=mode==='Hardpoint'?zone.st==='c':zone.a>0&&zone.b>0;
  const friendly=zone.o===team;
  const state=contest?'contested':friendly?'friendly':zone.o?'enemy':'neutral';
  const status=contest?'Contested':friendly?'Defend':'Capture';
  placeMultiplayerMarker(mpMarkers[count++],zone.x,zone.z,zone.n,status,state);
 }
 for(;count<mpMarkers.length;count++)mpMarkers[count].hidden=true;
}
const breachHud=$('#breach-hud'),breachHudParts=breachHud.children;
function updateBreachHud(){
 const show=run&&!over&&breachActive()&&!!breach;
 if(breachHud.hidden===show)breachHud.hidden=!show;
 if(!show)return;
 const b=breach,team=pTeam(),timer=Math.max(0,Math.ceil(b.clock));
 const time=Math.floor(timer/60)+':'+String(timer%60).padStart(2,'0');
 const role=b.phase==='result'?b.winner===''?'Round drawn':b.winner===team?'Round won':'Round lost'
  :!b.attack?'Overtime':b.attack===team?'Attack':'Defend';
 const stage=b.phase==='ready'?'Get ready':b.phase==='result'?'Switching sides':b.A&&b.B?'Contested':!b.attack?'Neutral relay':b.sector?'Relay 2 / 2':'Relay 1 / 2';
 const status=P.dead?'Reinforcements in '+Math.ceil(b.waveIn)+'s':b.clock<=0&&b.phase==='live'?'Overtime':'';
 const labels=[b.score.A,time,b.score.B,role+'  ·  Round '+b.round+'  ·  '+stage,status];
 for(let i=0;i<labels.length;i++){
  const value=String(labels[i]);
  if(breachHudParts[i].textContent!==value)breachHudParts[i].textContent=value;
 }
 const width=Math.round(Math.min(1,Math.abs(b.progress))*100)+'%';
 const meter=breachHudParts[5].firstElementChild;
 if(meter.style.width!==width)meter.style.width=width;
 const tint=b.attack|| (b.progress<0?'B':'A');
 if(breachHud.dataset.charge!==tint)breachHud.dataset.charge=tint;
}
function canQueueNextMatch(){
 return mode!=='Zombies'&&!practiceSession&&!window.SD_SPLIT&&!window.SD_MOD_SESSION&&(!net||partyActive&&isHost);
}
function queueNextMatch(){
 if(!fin||fs!=='board'||!canQueueNextMatch())return;
 toMenu();
 openMenuPanel('lobby',false);
 beginMatchSearch();
}

function homeStats(){
 const best=prof.zbest||0;
 $('#zbest').textContent=best?'Best round · '+best:'';
 $('#hzs').textContent=best?'Best round '+best:Object.values(MAPS).filter(map=>map.zm).length+' survival maps';$('#hms').textContent=rankTxt();
}
addEventListener('sd-ready',homeStats,{once:true});
function fillPriv(a){
 const zm=a==='zm',map=$('#pm');
 $('#pmode').innerHTML=zm?'<option value="Zombies">Zombies co-op</option>':('<option value="Private">Free-for-all (players only)</option>'+Object.keys(MODES).filter(k=>k!=='Zombies').map(k=>`<option>${k}</option>`).join('')+'<option value="?">Random mode</option>');
 map.innerHTML=Object.keys(MAPS).filter(k=>mapSupportsMode(MAPS[k],zm?'Zombies':'arena')).map(k=>`<option>${k}</option>`).join('')+(zm?'':'<option value="?">Random map</option>');
 if(zm&&MAPS[sel.zmap]?.zm)map.value=sel.zmap;
 $('#pmodeL').hidden=zm;$('#pbL').hidden=zm;$('#z-lobby-guide').hidden=!zm;$('#p-priv h2').textContent=zm?'Zombies co-op':'Private match';
}
function setApp(a){
 if(!window.SD_MOD_SESSION&&(a!==app||!net))fillPriv(a);
 app=a;
 const menu=$('#menu');menu.className=a;$('#home').style.display='none';menu.style.display='block';
 if(a==='zm'){
  if(!selKeep)selKeep={mode:sel.mode,map:sel.map,rm:sel.rm,rp:sel.rp};
  sel.mode='Zombies';sel.rm=sel.rp=0;sel.map=sel.zmap||sel.map;fixZM();zMapScreen();
 }else{
  restoreSel();
  if(sel.mode==='Zombies'){sel.mode='Slayer';fixZM()}
 }
 ui();showRank();openMenuPanel(playPanel(),false);
}
function goHome(){
 clearMatchSearch();restoreSel();ui();toggleProfile(false);$('#menu').style.display='none';$('#home').style.display='block';showRank();
}
$('#gq').value=gfxQ;$('#gq').onchange=e=>setGfx(e.target.value);
$('#hz').onclick=()=>setApp('zm');$('#hmp').onclick=()=>setApp('mp');$('#back').onclick=goHome;
$('#zdeploy').onclick=()=>{
 if(!MAPS[sel.zmap]?.zm)return;
 if(partyActive){if(isHost){PBOTS=null;startNetworkMatch(sel.zmap,'Zombies',true)}return}
 sel.mode='Zombies';sel.map=sel.zmap;fixZM();startGame();
};
$('#zmaps').onclick=e=>{const button=e.target.closest('[data-zm]');if(button)selectZMap(button.dataset.zm)};
$('#pm').addEventListener('change',e=>{if(app==='zm')selectZMap(e.target.value)});
zMapScreen();goHome();
var _sr=showRank;showRank=function(){_sr();$('#xpf').style.width=(prof.master||prof.lvl>=55?100:prof.xp/need()*100)+'%'};showRank();
function menuCam(dt){gfxTick(dt);if(fin){finTick(dt);return}hideFP();ma+=dt*.12;gun.visible=false;C.fov=70;C.updateProjectionMatrix();const r=H*.75;C.position.set(Math.cos(ma)*r,11,Math.sin(ma)*r);C.lookAt(0,1.5,0)}
/* lobby */
$('#startnet').onclick=()=>{
 if(!privatePartyReady())return;
 if(window.SDPartyModRouter?.label()){window.SDPartyModRouter.start();return}
 hostStart();
};
/* pause */
function matchIntel(){
 if(mode==='Zombies')return '';
 const rows=board(),mine=rows.find(row=>row.me);
 const place=1+rows.filter(row=>row.k>mine.k).length;
 return (sdGameRuntime?.arenaBoard()?'Ring-out rank ':'Kill rank ')+place+' / '+rows.length+' · '+(shots?Math.round(100*hits/shots)+'% accuracy':'No shots fired');
}
function showPause(){skTabletClose();releaseArenaInput();stopArenaLoops();$('#match-intel').textContent=matchIntel();$('#pt').textContent=(sdGameRuntime?.keepsRunning()||typeof netOn!='undefined'&&netOn)?'Menu (the match keeps running)':'Paused';$('#aa2').value=String(AA);$('#sn2').value=sens;$('#fv2').value=fovBase;updateMatchModeration();syncRoomLockControls();$('#pause').style.display='block';$('#resume').focus({preventScroll:true})}
function hidePause(){$('#pause').style.display='none';$('#pt').textContent='Paused'}
$('#resume').onclick=()=>lockPtr();
$('#aa2').onchange=e=>{AA=+e.target.value;$('#aa').value=e.target.value;saveSet()};$('#sn2').oninput=e=>{sens=+e.target.value;$('#sn').value=e.target.value;saveSet()};$('#sk').oninput=e=>shk=+e.target.value;
function exitNetworkMatch(keepParty=false){
 if(sdGameRuntime?.leaveParty())return;
 skNukeClear();
 run=0;over=1;paused=0;stopArenaLoops();document.exitPointerLock?.();hidePause();clearSquadMarks();zQuestResetCinema();
 if(practiceSession){
  delete MAPS[practiceName];sel.map=practiceSession.map;practiceSession=null;mode=sel.mode;
  document.body.classList.remove('practice-range');
  $('#practice-reset').hidden=true;
 }
 $('#hud').style.display=$('#end').style.display='none';finStop();hideFP();endDeath();
 if(window.SD_MOD_SESSION)modRestoreLoadout();
 if(keepParty)netEnd();else netClose();
 for(const b of bots)S.remove(b.m);bots=[];
 for(const g of grs)S.remove(g.m);grs=[];
 clearFlags();buildMap();$('#menu').style.display='block';showRank();
 if(keepParty)openMenuPanel(playPanel(),false);
}
$('#exit').onclick=()=>{
 if(window.SD_SPLIT){parent.postMessage('spartan-exit-split',location.origin);return}
 if(partyActive&&netOn)netSend({t:isHost?'party-return':'party-bench'});
 exitNetworkMatch(partyActive);
};
$('#dev').onclick=e=>{const d=e.target.dataset.d;if(!d)return;
 if(d=='all')prof.all=1;else if(d=='lvl'){prof.lvl=55;prof.xp=0}else if(d=='master'){prof.pres=10;prof.master=1;prof.ml=1250;prof.xp=0}
 else if(d=='reset'){if(confirm('Delete ALL progress, camos and unlocks?')){try{localStorage.removeItem('sd-prof')}catch(x){}location.reload()}return}
 else{$('#dev').style.display='none';return}save();showRank()};
$('#aa').onchange=saveSet;$('#sn').oninput=saveSet;
fovBase=+$('#fv').value||80;$('#fv').oninput=()=>{fovBase=+$('#fv').value;saveSet()};$('#fv2').oninput=e=>{fovBase=+e.target.value;$('#fv').value=e.target.value;saveSet()};


/* ===================== finale.js ===================== */
/* ---------- match end: everything freezes and blurs, VICTORY / DEFEAT slams in, then the leaderboard, then a podium where players emote, then back to the menu ---------- */
var fin=0,fs='',ft=0,fe=0,podG=null,figs=[],conf=[],fLab=[],netBd=null,netSc=null,finInfo=null;
var esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),EMD=[2.4,2.6,3,2.6],TEAMC={A:'#62a8ff',B:'#ff5a3a'};
/* one row per player: the host's numbers are used by everyone in a networked match */
function board(){const racers=sdGameRuntime?.arenaBoard();if(racers)return racers;const looks=mode!=='Zombies',rows=[{id:myId||'me',nm:hname(),k:mode=='Private'?(scores[myId]||0):kills,d:deaths,tm:teamMode()?myTeam:'',me:1,operator:passOperator(),look:looks?idrLocal():null}];
 for(const b of bots){if(b.zom||(b.nm=='Grunt'&&(!b.net||b.hb)))continue;rows.push({id:b.net?b.id:'b'+b.i,nm:b.nm||'Player',k:mode=='Private'?(scores[b.id]||0):(b.k||0),d:b.net?null:(b.dc||0),tm:teamMode()?b.team:'',me:0,operator:b.m.userData.operator,bot:!b.net||Boolean(b.hb),look:looks?(b.net&&!b.hb?peerLooks.get(b.id):ballotLook('bot:'+b.nm)):null})}return rows.map(row=>({...row,a:teamAssists.get(row.id)||0}))}
function finRows(){const r=netOn&&!isHost&&netBd?netBd.map(([id,nm,k,d,tm,operator,a,bot])=>({id,nm,k,d,tm,operator,a,me:id===myId,look:mode==='Zombies'?null:id===myId?idrLocal():bot?ballotLook('bot:'+nm):peerLooks.get(id)})):board();return r.sort((a,b)=>b.k-a.k||(b.a-a.a)||(a.d==null?9e3:a.d)-(b.d==null?9e3:b.d)).slice(0,12)}
function teamTxt(){if(!teamMode())return'';const t=netOn&&!isHost&&netSc?netSc:breachActive()?breach.score:mode=='Capture the Flag'?cs:mode=='Domination'||mode=='Hardpoint'?ds:mode=='Kill Confirmed'?kc:ts;return `Blue ${netScore(t?.A)} – ${netScore(t?.B)} Red`}
const crashFinaleLength=4.65,crashImpactTime=1.68;
let crashFinale=null;
function beginCrashFinale(){
 clearCrashFinale();
 const suburbia=MAPS.Suburbia,scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(51,C.aspect,.1,630);
 scene.background=new THREE.Color(suburbia.sky);scene.fog=new THREE.Fog(suburbia.sky,103,335);
 const sky=makeMapSky(suburbia,'Suburbia');
 scene.add(sky);
 scene.add(new THREE.HemisphereLight(0xe7f5ff,0x768460,.96));
 const sunbeam=new THREE.DirectionalLight(0xffedcc,1.02);
 sunbeam.position.set(55,94,37);scene.add(sunbeam);
 const wreck=crashPair(true),neighborhood=new THREE.Group(),skidPath=suburbiaCrashScars();
 const damage=suburbiaWreckDamage(wreck),ruins=buildSuburbiaRuins();
 scene.add(ruins);
 for(const piece of damage)piece.visible=false;
 buildCrashSuburbiaScene(neighborhood);
 skidPath.visible=false;scene.add(wreck.pair,neighborhood,skidPath);
 const random=crashRandom(221),pose=new THREE.Object3D();
 const {x:impactX,z:impactZ}=suburbiaImpact;
 const textureCanvas=document.createElement('canvas');textureCanvas.width=textureCanvas.height=128;
 const context=textureCanvas.getContext('2d');
 for(let i=0;i<23;i++){
  const a=i*2.399,len=i===0?0:random()*35,x=64+Math.cos(a)*len,y=64+Math.sin(a)*len,r=20+random()*14;
  const soft=context.createRadialGradient(x,y,2,x,y,r);
  soft.addColorStop(0,'rgba(255,255,255,.9)');soft.addColorStop(.48,'rgba(245,245,245,.43)');soft.addColorStop(1,'rgba(240,240,240,0)');
  context.fillStyle=soft;context.fillRect(x-r,y-r,r*2,r*2);
 }
 const texture=new THREE.CanvasTexture(textureCanvas);
 const cloud=(i,hot)=>{
  const material=new THREE.SpriteMaterial({
   color:hot?0xff9b38:i%4===0?0x6e645a:i%3===0?0x37363a:0x514c49,map:texture,
   transparent:true,opacity:0,depthWrite:false,blending:hot?THREE.AdditiveBlending:THREE.NormalBlending
  });
  material.rotation=random()*6.28;
  const sprite=new THREE.Sprite(material);sprite.visible=false;scene.add(sprite);
  sprite.userData.mapResources=hot&&i===0?[texture]:[];
  const angle=random()*6.28,speed=hot?6+random()*24:4+random()*16;
  return {sprite,x:Math.cos(angle)*speed,z:Math.sin(angle)*speed,up:4+random()*22,
   size:3+random()*8,delay:i===0&&hot?0:random()*(hot?.24:.63)};
 };
 const flames=Array.from({length:25},(_,i)=>cloud(i,true));
 const smoke=Array.from({length:42},(_,i)=>cloud(i,false));
 const sparks=new THREE.InstancedMesh(bg,new THREE.MeshBasicMaterial({color:0xffffff}),104);
 sparks.frustumCulled=false;sparks.visible=false;sparks.userData.mapResources=[];scene.add(sparks);
 const fragments=[];
 for(let i=0;i<sparks.count;i++){
  const glowing=i<74,a=random()*6.28,v=8+random()*(glowing?44:31);
  fragments.push({glowing,x:Math.cos(a)*v,z:Math.sin(a)*v,up:8+random()*27,spin:random()*7,size:.11+random()*.57});
  sparks.setColorAt(i,new THREE.Color(glowing?i%3===0?0xffed94:0xff812d:i%3===0?0x9a8e81:0x403e38));
 }
 const flash=new THREE.PointLight(0xffa64e,0,142);flash.position.set(impactX,8,impactZ);scene.add(flash);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 crashFinale={scene,camera,sky,wreck,damage,pose,flames,smoke,sparks,fragments,flash,skidPath,impactX,impactZ,reduced,impact:false,time:0};
 tickCrashFinale(0);
 snd({n:[[1.24,'bandpass',300,.13,0,.65,.5],[1.65,'lowpass',1260,.12,0,.54,.4]],
  o:[['triangle',96,38,1.55,.11]]});
}
function tickCrashFinale(dt){
 const cut=crashFinale;
 if(!cut)return;
 const {wreck,camera,sky,flash,flames,smoke,sparks,fragments,pose,skidPath,impactX,impactZ,reduced}=cut;
 const time=cut.time+=dt,a=cl(time/crashImpactTime,0,1),drop=a*(.44+.56*a);
 const blast=Math.max(0,time-crashImpactTime),progress=cl(blast/1.03,0,1),skid=1-Math.pow(1-progress,3.35);
 placeSuburbiaWreck(wreck,1-drop,skid);
 const {pair}=wreck;
 camera.aspect=C.aspect;
 if(time<.91){
  camera.fov=54+6*a;
  camera.position.set(61-11*a,pair.position.y+28+15*a,pair.position.z+39+19*a);
  camera.lookAt(-4,pair.position.y-20-18*a,pair.position.z-11);
  if(!reduced)camera.rotateZ(-.13+.10*a);
 }else{
  const shake=reduced||!blast?0:Math.sin(blast*68)*Math.exp(-blast*5.7)*2.3;
  camera.fov=53+2*skid;
  camera.position.set(62-8*skid,35+14*skid+shake,-72-9*skid);
  camera.lookAt(impactX-4*skid,8+Math.max(0,pair.position.y-6)*.62+Math.min(blast,1.4)*2.7,impactZ+Math.min(105,pair.position.z*.57));
 }
 camera.updateProjectionMatrix();
 sky.position.copy(camera.position);
 if(time<crashImpactTime)return;
 if(!cut.impact){
  cut.impact=true;skidPath.visible=true;
  for(const piece of cut.damage)piece.visible=true;
  $('#fin').classList.add('crash-impact');
  snd({n:[[.16,'highpass',2500,.22,0,.7,2],[1.1,'lowpass',630,.64,0,.72,1.3],
   [1.6,'lowpass',145,.88,0,.85,1.1],[1.45,'bandpass',390,.21,.08,.61,1.3]],
   o:[['sine',88,26,1.06,.45],['triangle',156,39,.36,.24,.035]]});
 }
 flash.intensity=5.4*Math.exp(-blast*3.1);
 for(const {sprite,x,z,up,size,delay} of flames){
  const t=blast-delay;
  sprite.visible=t>=0&&t<1.65;
  if(!sprite.visible)continue;
  const spread=1-Math.exp(-t*5.4),r=size*(.55+spread*2.5);
  sprite.position.set(impactX+x*spread,3+up*spread*.69,impactZ+z*spread);
  sprite.scale.set(r*1.25,r,1);
  sprite.material.color.setHSL(.13-.08*spread,.98,.70-.21*spread);
  sprite.material.opacity=Math.min(.97,.23+t*13)*Math.pow(1-t/1.65,1.43);
 }
 for(const {sprite,x,z,up,size,delay} of smoke){
  const t=blast-delay;
  sprite.visible=t>=0;
  if(!sprite.visible)continue;
  const spread=1-Math.exp(-t*2),r=size*(.44+spread*2.1+t*.32);
  sprite.position.set(impactX+x*spread+t*2.6,3+up*spread+t*(3+up*.46),impactZ+z*spread);
  sprite.scale.set(r*1.2,r,1);sprite.material.opacity=Math.min(.68,t*1.8)*Math.max(.38,1-t*.17);
 }
 sparks.visible=true;
 for(let i=0;i<fragments.length;i++){
  const {x,z,up,spin,size,glowing}=fragments[i],t=blast;
  const px=impactX+x*t/(1+t*.43),pz=impactZ+z*t/(1+t*.45);
  const y=2.8+t*up-11*t*t,visible=(y>.06&&(!glowing||t<1.48));
  pose.position.set(px,y,pz);pose.rotation.set(spin*t,spin*.17+t*3,spin-t*6);
  const grow=visible?size*(glowing?1-t*.57:1):0;
  pose.scale.set(grow*(glowing?.45:2.8),grow*(glowing?4.6:.18),grow);
  pose.updateMatrix();sparks.setMatrixAt(i,pose.matrix);
 }
 sparks.instanceMatrix.needsUpdate=true;
}
function clearCrashFinale(){
 if(!crashFinale)return;
 gfxDispose(crashFinale.scene);
 crashFinale=null;
}

const lunarFinaleLength=7.8,lunarBreakTime=2.46;
let lunarFinale=null;
function lunarBlastPlane(scene){
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  uniforms:{age:{value:-1},uLxNoise:{value:LX.noiseTexture()}},
  vertexShader:'varying vec2 blastUV;void main(){blastUV=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:LX.NOISE+`
   uniform float age;varying vec2 blastUV;
   void main(){
    vec2 xy=blastUV*vec2(.88,1.);
    float r=length(xy),time=max(age,0.);
    float radius=.075+time*.57;
    float haze=lxFbm(xy*14.0+vec2(time*5.0,time*2.0));
    float rim=exp(-pow((r-radius)/(.021+.024*time),2.0))*exp(-time*2.2);
    float bulb=exp(-r*r/(.021+.063*time))*exp(-time*6.8);
    float dust=exp(-pow((r-radius*.71)/(.067+time*.14),2.0))*exp(-time*1.35)*haze;
    float flash=exp(-r*r/(.16+.12*time))*exp(-pow((time-.18)/.12,2.0))*.63;
    float intensity=bulb*1.3+rim*.46+dust*.42+flash;
    vec3 fire=mix(vec3(1.,.20,.032),vec3(1.,.91,.72),clamp(bulb+rim*.75,0.,1.));
    gl_FragColor=vec4(fire,intensity*smoothstep(0.,.055,time)*(1.-smoothstep(.80,1.,r)));
   }`
 });
 const plane=lunarMesh(scene,new THREE.PlaneGeometry(125,125),material,0,1,22);
 plane.renderOrder=121;plane.userData.mapResources=[];
 return plane;
}
function beginLunarFinale(){
 clearLunarFinale();
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,C.aspect,.1,900);
 scene.add(makeMapSky(MAPS[LUNAR_MAP],LUNAR_MAP));
 scene.add(new THREE.HemisphereLight(0xc3d9fa,0x43475d,.72));
 const sunbeam=new THREE.DirectionalLight(0xffeed7,1.45);sunbeam.position.set(-32,24,43);scene.add(sunbeam);
 const moon=createFracturedMoon();
 moon.root.scale.setScalar(20);scene.add(moon.root);
 poseFracturedMoon(moon,-1);
 const station=buildMeridianStation();
 station.position.set(-21,-14,32);station.scale.setScalar(.71);station.rotation.set(.48,-.40,.25);
 scene.add(station);
 const burst=lunarBlastPlane(scene);
 const glare=new THREE.PointLight(0xff965b,0,95,1.45);
 glare.position.set(4,4,19);scene.add(glare);
 lunarFinale={scene,camera,moon,station,burst,glare,spoken:false,detonated:false};
 tickLunarFinale();
}
function tickLunarFinale(){
 const {camera,moon,station,burst,glare}=lunarFinale;
 const age=ft-lunarBreakTime,settle=cl((ft-3.08)/4.2,0,1),quiver=age<0?0:Math.exp(-age*4.8)*.83;
 camera.aspect=C.aspect;
 if(ft<3.08){
  camera.position.set(16-ft*3.25+Math.sin(ft*77)*quiver,6+ft*.8+Math.sin(ft*64)*quiver,75+ft*3.9);
  camera.lookAt(-4+ft*.9,1,0);
  camera.fov=47;
 }else{
  camera.position.set(4+settle*3,-1+settle*4,112+settle*18);
  camera.lookAt(4,3.8,0);
  camera.fov=37+settle*2;
 }
 camera.updateProjectionMatrix();
 station.position.x=-22-ft*.9;
 station.rotation.y=-.40-ft*.085;
 station.rotation.z=.25+ft*.071;
 poseFracturedMoon(moon,Math.min(age,MOON_REMAINS_AGE));
 burst.visible=age>0&&age<2.6;
 burst.material.uniforms.age.value=age;
 burst.position.copy(camera.position).normalize().multiplyScalar(22);
 burst.quaternion.copy(camera.quaternion);
 glare.intensity=age>0?15*Math.exp(-age*3):0;
 if(!lunarFinale.spoken){
  lunarFinale.spoken=true;
  flTone(72,39,2.35,.068,0,'sine');flTone(155,121,2.45,.021,.1,'triangle');
  flTone(660,660,.11,.049,.39,'sine');flTone(540,540,.14,.033,1.13,'sine');
 }
 if(age>=0&&!lunarFinale.detonated){
  lunarFinale.detonated=true;
  flNoise(1.8,630,82,.17,'lowpass',.85,0);
  flTone(112,29,1.6,.22,0,'sine');
  flNoise(1.25,3650,900,.071,'bandpass',.63,.03);
  flTone(44,28,2.1,.088,.13,'triangle');
 }
 if(ft>=5.65)$('#fin').classList.add('lunar-remains');
}
function clearLunarFinale(){
 if(!lunarFinale)return;
 gfxDispose(lunarFinale.scene);
 lunarFinale=null;
}

function finStart(t,sc,nb,xp){if(t==='Victory'&&jovianFinishVictory(sc))return;podClear();fin=1;fs='vic';ft=0;fe=0;const w=t=='Victory',rows=finRows(),modeName=window.SD_MOD_SESSION?(modRules.name||mode):GG.on?'Gun Game':mode,mapName=MAPS[sel.map].modName||sel.map;finInfo={w,rows};
 $('#hud').style.display=$('#pause').style.display=$('#end').style.display='none';
 $('#fvt b').textContent=w?'Victory':'Defeat';$('#fvt span').textContent=NUKE_BY?'Match ended by nuke':t=='Victory'||t=='Defeat'?`${modeName} on ${mapName}`:t;
 const acc=shots?Math.round(hits/shots*100):0,tt=teamTxt();
 $('#fbd').innerHTML=`<h2>${w?'Victory':'Defeat'}</h2><p class="sub">${esc(modeName)} on ${esc(mapName)}${tt?' · '+tt:''}</p><table><thead><tr><th></th><th>Player</th><th>Kills</th><th>Deaths</th>${tt?'<th>Assists</th>':''}</tr></thead><tbody>${rows.map((r,i)=>`<tr class="${r.me?'me':''}"><td style="border-left-color:${TEAMC[r.tm]||'transparent'}">${i+1}</td><td>${idrBoardName(r,r.me?' (you)':'')}</td><td>${r.k}</td><td>${r.d==null?'–':r.d}</td>${tt?`<td>${r.a}</td>`:''}</tr>`).join('')}</tbody></table><p class="fs">${kills} kills · ${deaths} deaths · ${acc}% accuracy · Score ${sc}${esc(nb)}</p>${xp?`<p class="fs">${xp}</p>`:''}${canQueueNextMatch()?'<button id="fnext-match" class="big action-arrow" type="button">Find next match</button>':''}<button id="fcont" class="big alt">Continue</button><button id="fskip-board" class="big alt" type="button" aria-keyshortcuts="Escape">Skip podium</button>`;
 $('#fcont').onclick=()=>{if(fs=='board')finTo('toPod')};
 const nextButton=$('#fnext-match');if(nextButton)nextButton.onclick=queueNextMatch;
 $('#fskip-board').onclick=skipPodium;
 if(t==='Draw'){$('#fvt b').textContent='Draw';$('#fbd h2').textContent='Draw'}
 const F=$('#fin');F.style.display='block';F.className='s-vic '+(w?'win':'lose');
 if(!NUKE_BY&&w&&sel.map==='Crash'){beginCrashFinale();F.classList.add('crash-finale')}
 if(!NUKE_BY&&sel.map===LUNAR_MAP){F.classList.add('lunar-finale');beginLunarFinale()}
 if(crashFinale||lunarFinale)return;
 if(w){beep(523,.18,'triangle',.08);setTimeout(()=>beep(659,.18,'triangle',.08),140);setTimeout(()=>beep(784,.4,'triangle',.08),280)}else{beep(330,.3,'sawtooth',.06);setTimeout(()=>beep(220,.5,'sawtooth',.06),260)}}
function finTo(s){fs=s;fe=ft;const F=$('#fin'),k=finInfo&&finInfo.w?'win':'lose';F.className=({board:'s-board ',toPod:'s-board blk ',pod:'s-pod ',out:'s-pod blk '})[s]+k}
function finTick(dt){ft+=dt;
 if(fs=='vic'){
  if(lunarFinale){
   tickLunarFinale();
   if(ft>=lunarFinaleLength){clearLunarFinale();finTo('board')}
  }else if(crashFinale){
   tickCrashFinale(dt);
   if(ft>=crashFinaleLength){clearCrashFinale();finTo('board')}
  }else if(ft>3.3)finTo('board');
 }
 else if(fs=='board'){if(ft-fe>12)finTo('toPod')}
 else if(fs=='toPod'){if(ft-fe>.55){buildPodium();finTo('pod')}}
 else if(fs=='pod'){podTick(dt);$('#fcd').textContent='Back to the menu in '+Math.max(0,Math.ceil(5-(ft-fe)));if(ft-fe>=5)finTo('out')}
 else if(fs=='out'){podTick(dt);if(ft-fe>.5)toMenu()}}
/* podium stage, built far above the arena so the map never shows */
var numTex=n=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.font='700 100px Teko,Impact,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#10202a';g.fillText(n,64,70);return new THREE.CanvasTexture(c)};
function buildPodium(){podClear();if(skyM)skyM.visible=false;hemi.intensity=.9;sun.intensity=.7;gun.visible=false;hideFP();flashL=0;muz.intensity=0;C.fov=48;C.rotation.z=0;C.updateProjectionMatrix();
 const BGC=0x0b161c;S.background=new THREE.Color(BGC);S.fog=new THREE.Fog(BGC,18,52);podG=new THREE.Group();podG.position.set(0,300,0);S.add(podG);
 const M=c=>new THREE.MeshLambertMaterial({color:c}),B=(w,h,d,x,y,z,m)=>{const o=new THREE.Mesh(bg,m);o.scale.set(w,h,d);o.position.set(x,y,z);podG.add(o);return o};
 const fl=new THREE.Mesh(new THREE.CylinderGeometry(11,11,.4,40),M(0x16262e));fl.position.y=-.2;podG.add(fl);
 B(36,12,.5,0,6,-7,M(0x0f1d24));for(let i=-7;i<=7;i++)B(.1,8,.06,i*2.2,5,-6.7,new THREE.MeshBasicMaterial({color:i%2?0x62e0f0:0xffb454,transparent:true,opacity:.3}));
 const SX=[0,-2.5,2.5],SH=[1.5,1.05,.7],SC=[0xd9b13b,0xb8c2c8,0xb8763a];
 const nrow=mode=='Zombies'?Math.min(3,Math.max(1,finInfo.rows.length)):3;
 for(let i=0;i<nrow;i++){B(2.1,SH[i],2.1,SX[i],SH[i]/2,0,M(SC[i]));
  const pl=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),new THREE.MeshBasicMaterial({map:numTex(i+1),transparent:true}));pl.position.set(SX[i],SH[i]/2,1.06);podG.add(pl);
  const cone=new THREE.Mesh(new THREE.CylinderGeometry(.3,1.3,10,20,1,true),new THREE.MeshBasicMaterial({color:0xfff0c0,transparent:true,opacity:.08,depthWrite:false,side:THREE.DoubleSide}));cone.position.set(SX[i],SH[i]+5.2,0);podG.add(cone)}
 const lt=new THREE.PointLight(0xffe2b0,1.1,40);lt.position.set(0,7,5);podG.add(lt);
 const rows=finInfo.rows.slice(0,3);if(mode!='Zombies')while(rows.length<3)rows.push({id:'f'+rows.length,nm:'Grunt',k:0,d:0,tm:'',me:0,operator:botOperator(rows.length)});
 const extra=rows.some(r=>r.me)?null:finInfo.rows.find(r=>r.me);
 rows.forEach((r,i)=>mkFig(r,SX[i],SH[i],0,i==1?.3:i==2?-.3:0,i===0));
 if(extra)mkFig(extra,5.4,0,1.4,-.5,false);
 doEmote(figs[0],1);
 if(mode=='Zombies')zCrowd();
 const cm=[0xffd24a,0x62e0f0,0xff5a3a,0xffffff,0x7bd86b].map(c=>new THREE.MeshBasicMaterial({color:c}));
 for(let i=0;i<80;i++){const m=new THREE.Mesh(bg,cm[i%5]);m.scale.set(.07,.025,.11);m.position.set((Math.random()-.5)*12,Math.random()*10,(Math.random()-.5)*8);podG.add(m);conf.push({m,v:1+Math.random()*1.6,rx:(Math.random()-.5)*8,rz:(Math.random()-.5)*8,sw:Math.random()*6})}
 podTick(0)}
/* zombie podium: the survivors on the pedestals, a shambling crowd of the undead closing in from behind and the sides */
var zcr=[];
function zCrowd(){zcr=[];const rd=Math.max(1,typeof zq!='undefined'&&zq?zq.r:6);for(let i=0;i<30;i++){const R=4.8+Math.random()*5.2,ph=(Math.random()*2-1)*1.75,x=R*Math.sin(ph),z=-R*Math.cos(ph)+.5,big=i%9==4,{m,rig}=zModel(rd,big,i);m.position.set(x,0,z);podG.add(m);zcr.push({m,rig,zom:1,i,x,z,tyaw:Math.atan2(-x,2.5-z),ry:Math.atan2(-x,2.5-z)+(Math.random()-.5)*.5,ph:Math.random()*6,big})}}
function zCrowdTick(){const s0=t0;for(const b of zcr){t0=ft+b.i*.37;b.tyaw=b.ry;animBot(b,.016);b.m.position.y=Math.abs(Math.sin(ft*1.6+b.ph))*.035;b.m.rotation.z=Math.sin(ft*1.1+b.ph)*.05}t0=s0}
function mkFig(r,x,y,z,ry,crown){const g=new THREE.Group(),rig=mkHuman(g,{operator:r.operator??r.look?.operator});markOperatorTeam(rig,r.tm);g.position.set(x,y,z);g.rotation.y=ry;
 if(crown){const gd=new THREE.MeshLambertMaterial({color:0xffd24a}),cb=(w,h,d,px,py,pz)=>{const o=new THREE.Mesh(bg,gd);o.scale.set(w,h,d);o.position.set(px,py,pz);g.add(o)};cb(.34,.05,.34,0,1.98,0);for(const[px,pz]of[[-.14,-.14],[.14,-.14],[-.14,.14],[.14,.14]])cb(.05,.1,.05,px,2.04,pz)}
 podG.add(g);const f={g,rig,e:null,et:0,ed:2.4,nt:1+Math.random()*2,ph:Math.random()*6,by:y,ry0:ry,me:!!r.me,top:y+2.5,x,z};figs.push(f);
 const d=document.createElement('div');d.className='pl'+(r.me?' me':'');d.innerHTML=idrPlate(r.look||ballotLook(r.nm),r.nm+(r.me?' (you)':''),r.k+' kills');$('#fnm').appendChild(d);fLab.push(d);return f}
/* emotes: 0 wave, 1 cheer, 2 dance, 3 flex. Bots on the podium emote on their own; yours is on the buttons and keys 1 to 4 */
function doEmote(f,i){f.e=i;f.et=0;f.ed=EMD[i];if(f.me)beep([660,520,440,380][i],.1,'triangle',.06)}
function figTick(f,dt){const r=f.rig,g=f.g;
 if(!f.me&&f.e==null){f.nt-=dt;if(f.nt<=0){f.nt=1.5+Math.random()*2.5;doEmote(f,Math.random()*4|0)}}
 let a=0,t=0,e=f.e;if(e!=null){f.et+=dt;t=f.et;if(t>=f.ed){f.e=e=null}else a=Math.min(1,t/.2,(f.ed-t)/.25)}
 let rh=V(.36,.9,.05),lh=V(-.36,.9,.05),hr=V(.6,-1,-.3),hl=V(-.6,-1,-.3),y=Math.sin(ft*2+f.ph)*.012,ry=0,lx=0,sx=0;
 if(e==0){rh.lerp(V(.5+Math.sin(t*9)*.15,2,.1),a);hr=V(.8,-.6,-.2);ry=.2*a}
 else if(e==1){const u=Math.sin(t*11);rh.lerp(V(.46,2.05+u*.1,.04),a);lh.lerp(V(-.46,2.05-u*.1,.04),a);hr=V(.9,-.5,-.2);hl=V(-.9,-.5,-.2);y+=Math.abs(Math.sin(t*6.5))*.3*a;sx=.5*a}
 else if(e==2){const u=Math.sin(t*8);rh.lerp(V(.5,1.45+u*.45,.22),a);lh.lerp(V(-.5,1.45-u*.45,.22),a);ry=Math.sin(t*4)*.55*a;y+=Math.abs(u)*.1*a;lx=u*.6*a}
 else if(e==3){rh.lerp(V(.6,1.95,.02),a);lh.lerp(V(-.6,1.95,.02),a);hr=V(1,-.3,-.1);hl=V(-1,-.3,-.1);y+=Math.sin(t*5)*.015*a;ry=Math.sin(t*3)*.15*a}
 g.position.y=f.by+y;g.rotation.y=f.ry0+ry;r.legL.rotation.x=lx;r.legR.rotation.x=-lx;r.shinL.rotation.x=sx+Math.max(0,-lx)*.8;r.shinR.rotation.x=sx+Math.max(0,lx)*.8;
 ik(V(.3,1.5,0),rh,hr,r.armR);ik(V(-.3,1.5,0),lh,hl,r.armL)}
function podTick(dt){if(zcr.length)zCrowdTick();C.position.set(Math.sin(ft*.35)*1.6,302.5,9.6);C.lookAt(0,301.5,0);C.updateMatrixWorld();
 for(const c of conf){const p=c.m.position;p.y-=c.v*dt;p.x+=Math.sin(ft*2+c.sw)*.4*dt;c.m.rotation.x+=c.rx*dt;c.m.rotation.z+=c.rz*dt;if(p.y<0){p.y=9+Math.random()*3;p.x=(Math.random()-.5)*12}}
 figs.forEach((f,i)=>{figTick(f,dt);const q=V(f.x,300+f.top,f.z).project(C),l=fLab[i];l.style.left=(q.x*.5+.5)*innerWidth+'px';l.style.top=(-q.y*.5+.5)*innerHeight+'px';l.style.display=q.z<1?'block':'none'})}
var myEmote=i=>{const f=figs.find(x=>x.me);if(f&&fs=='pod')doEmote(f,i)};
$('#fem').onclick=e=>{const b=e.target.closest('button');if(b)myEmote(+b.dataset.e)};
function skipPodium(){
 if(fin&&fs==='vic'&&lunarFinale){clearLunarFinale();finTo('board');return true}
 if(!fin||!['board','toPod','pod'].includes(fs))return false;
 toMenu();
 return true;
}
$('#fskip-pod').onclick=skipPodium;
addEventListener('keydown',event=>{
 if(event.code==='Escape'&&!event.repeat&&skipPodium()){event.preventDefault();return}
 if(fs!=='pod')return;
 const emote=['Digit1','Digit2','Digit3','Digit4'].indexOf(event.code);
 if(emote>=0)myEmote(emote);
});
function podClear(){clearCrashFinale();clearLunarFinale();if(podG){S.remove(podG);podG=null}zcr=[];figs=[];conf=[];fLab=[];$('#fnm').innerHTML=''}
/* a new match or leaving early: drop everything the finale created */
function finStop(){jovianResetPresentation();podClear();fin=0;fs='';netBd=netSc=null;const F=$('#fin');F.style.display='none';F.className=''}
/* podium done: back to the main menu (fades from black) */
function toMenu(){if(sdGameRuntime?.leaveParty())return;if(window.SD_MOD_SESSION)modRestoreLoadout();if(window.SD_SPLIT){parent.postMessage('spartan-restart-split',location.origin);fs='';return}podClear();fin=0;fs='';netBd=netSc=null;if(net&&(isHost||conns.length))netEnd();else netClose();for(const b of bots)S.remove(b.m);bots=[];for(const g of grs)S.remove(g.m);grs=[];clearFlags();endDeath();buildMap();hideFP();showRank();
 $('#hud').style.display=$('#end').style.display='none';$('#menu').style.display='block';if(partyActive)openMenuPanel(playPanel(),false);else if(net)openMenuPanel('priv',false);const F=$('#fin');F.className='blk';void F.offsetWidth;F.className='';setTimeout(()=>{if(!fin)F.style.display='none'},600)}

/* ===================== touch.js ===================== */
/* Touch contacts own one action until release, even when a finger leaves its button. */
var isTouch=false,noLock=matchMedia('(hover:none)').matches||!R.domElement.requestPointerLock;
const tc=document.createElement('div');
tc.id='tc';tc.setAttribute('aria-label','Touch controls');
$('#hud').append(tc);
const touchButton=(action,label,name=label)=>`<button type="button" class="tb" data-b="${action}" aria-label="${name}">${label}</button>`;
tc.innerHTML=`<div class="touch-utility">${touchButton('map','Map')}${touchButton('pause','Ⅱ','Pause')}</div>
 <div id="touch-movezone"><div id="stick" aria-hidden="true"><i></i></div></div>
 <div class="touch-actions">${touchButton('streak','Streak','Use scorestreak')}${touchButton('field','Field','Field upgrade')}
 ${touchButton('tact','Tactical')}${touchButton('nade','Lethal')}${touchButton('aim','ADS','Aim down sights')}${touchButton('melee','Melee')}
 ${touchButton('fire','Fire')}${touchButton('use','Use','Interact or hold to revive')}${touchButton('reload','Reload')}
 ${touchButton('swap','Swap','Switch weapon')}${touchButton('stance','Crouch','Crouch or hold to go prone')}${touchButton('jump','Jump')}</div>`;
const touchStrike=document.createElement('div');
touchStrike.id='touch-strike';touchStrike.hidden=true;
touchStrike.innerHTML='<button type="button">Cancel</button><button type="button">Rotate</button><button type="button">Confirm</button>';
$('#hud').append(touchStrike);
const [strikeCancel,strikeRotate,strikeConfirm]=touchStrike.children;
strikeCancel.onclick=()=>skTabletClose();
strikeRotate.onclick=()=>{const tablet=SK.tablet;if(tablet)skTabletMove(tablet.x,tablet.z,Math.PI/6)};
strikeConfirm.onclick=()=>skTabletConfirm();
const touchZone=$('#touch-movezone'),touchStick=$('#stick'),touchKnob=touchStick.firstElementChild;
const touchButtons=Object.fromEntries([...tc.querySelectorAll('[data-b]')].map(button=>[button.dataset.b,button]));
const touchContacts=new Map(),touchMove={x:0,y:0};
let touchMoveId=null,touchLookId=null,touchHudAt=0;
function enableTouch(){
 if(isTouch)return;
 isTouch=true;document.body.classList.add('touch');
 R.setPixelRatio(Math.min(devicePixelRatio,1));
}
if(matchMedia('(pointer:coarse)').matches)enableTouch();
const gameFullscreenButtons=$$('[data-game-fullscreen]');
async function enterGameFullscreen(){
 if(document.fullscreenElement||!document.documentElement.requestFullscreen)return;
 await document.documentElement.requestFullscreen({keyboardLock:'browser',navigationUI:'hide'});
}
function gameFullscreenChanged(){
 const enabled=Boolean(document.fullscreenElement);
 for(const button of gameFullscreenButtons)button.textContent=enabled?'Exit fullscreen':'Fullscreen';
 if(enabled)navigator.keyboard?.lock?.(['Escape'])?.catch(()=>{});
 else navigator.keyboard?.unlock?.();
}
for(const button of gameFullscreenButtons){
 button.hidden=!document.fullscreenEnabled||Boolean(window.SD_SPLIT);
 button.onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await enterGameFullscreen();
  }catch{button.textContent='Fullscreen unavailable'}
 };
}
document.addEventListener('fullscreenchange',gameFullscreenChanged);
let mouseCapturePending=false,keyboardAimActive=false;
const mouseCaptureHint=$('#mouse-capture-hint');
mouseCaptureHint.addEventListener('click',()=>lockPtr());
function desktopMouse(){return !isTouch&&!noLock&&!window.SD_SPLIT&&!R.xr.isPresenting}
function syncMouseCaptureHint(){
 const show=mouseCapturePending&&!keyboardAimActive&&run&&!paused&&!over&&!SK.tablet&&desktopMouse()&&!usingPad&&!isTouch
  &&!jupiterIntroActive()&&!jovianInputBlocked()&&!sdGameRuntime?.uiOpen();
 if(mouseCaptureHint.hidden===show)mouseCaptureHint.hidden=!show;
}
function lockPtr(){
 keyboardAimActive=false;
 if(window.SD_SPLIT||noLock||isTouch){
  mouseCapturePending=false;paused=0;hidePause();syncMouseCaptureHint();
  
  return;
 }
 if(document.pointerLockElement===R.domElement){
  mouseCapturePending=false;paused=0;hidePause();syncMouseCaptureHint();return;
 }
 mouseCapturePending=true;syncMouseCaptureHint();
 try{R.domElement.requestPointerLock?.()?.catch?.(syncMouseCaptureHint)}catch{syncMouseCaptureHint()}
}
function updateTouchStick(contact,x,y){
 const dx=x-contact.x,dy=y-contact.y,distance=Math.hypot(dx,dy);
 const radius=contact.radius,amount=cl((distance/radius-.13)/.87,0,1);
 touchMove.x=distance?dx/distance*amount:0;
 touchMove.y=distance?-dy/distance*amount:0;
 const scale=distance>radius?radius/distance:1;
 touchKnob.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;
}
function resetTouchStick(){
 touchMoveId=null;touchMove.x=touchMove.y=0;
 touchStick.style.left=touchStick.style.top=touchKnob.style.transform='';
}
function releaseTouch(id,cancelled){
 const contact=touchContacts.get(id);
 if(!contact)return;
 touchContacts.delete(id);contact.button?.classList.remove('on');
 clearTimeout(contact.hold);
 switch(contact.action){
  case'move':resetTouchStick();break;
  case'look':touchLookId=null;break;
  case'fire':key.TouchFire=0;if(cancelled)key.FireTap=0;break;
  case'aim':key.TouchAim=0;syncArenaAim();break;
  case'use':key.TouchUse=0;break;
  case'jump':key.TouchJump=0;break;
  case'melee':if(cancelled)MV.down=0;else mvUp();break;
  case'stance':if(!cancelled&&!contact.prone&&!P.dead)actCrouch();break;
 }
}
function clearTouchContacts(){
 for(const id of touchContacts.keys())releaseTouch(id,true);
}
function touchAction(contact){
 switch(contact.action){
  case'fire':key.TouchFire=key.FireTap=fresh=1;break;
  case'aim':key.TouchAim=1;syncArenaAim();break;
  case'jump':key.TouchJump=1;actJumpPress();break;
  case'use':key.TouchUse=1;actInteract();break;
  case'melee':mvDown();break;
  case'stance':
   contact.hold=setTimeout(()=>{if(!run||paused||over||P.dead)return;contact.prone=true;actProne()},430);
   break;
  case'reload':startRel();break;
  case'swap':actSwapNext();break;
  case'nade':throwG();break;
  case'tact':actTactical();break;
  case'field':actField();break;
  case'streak':useStreak(0);break;
  case'map':actMap();break;
  case'pause':pausePad();break;
 }
}
function touchBlocked(){
 return !run||paused||over||SK.tablet||jupiterIntroActive()||jovianInputBlocked()||zQuestCutActive()||sdGameRuntime?.uiOpen();
}
function refreshArenaTouch(){
 if(!isTouch)return;
 const tablet=Boolean(SK.tablet&&!usingPad&&!paused&&!over);
 if(touchStrike.hidden===tablet)touchStrike.hidden=!tablet;
 const blocked=touchBlocked();
 if(blocked&&touchContacts.size)clearTouchContacts();
 const hidden=blocked||usingPad;
 if(tc.hidden!==hidden)tc.hidden=hidden;
 if(hidden||t0<touchHudAt&&touchHudAt-t0<.15)return;
 touchHudAt=t0+.09;
 const zombies=mode==='Zombies',mapOpen=Boolean(ST.mapOn);
 const field=zombies?cw()?.k==='KEY'&&!P.dead:!!eqSlot(1)?.n;
 const use=zombies&&P.dead&&zq?.down?'Help':zombies&&zq?.cur?.rv?'Revive':'Use';
 const available={map:!zombies||sel.map===JUPITER_MAP,streak:!zombies&&q.length>0,field};
 for(const [action,visible] of Object.entries(available))if(touchButtons[action].hidden===visible)touchButtons[action].hidden=!visible;
 if(touchButtons.use.textContent!==use){
  touchButtons.use.textContent=use;
  touchButtons.use.setAttribute('aria-label',use==='Help'?'Call for help':use==='Revive'?'Hold to revive':'Interact');
 }
 if(tc.classList.contains('map-open')!==mapOpen)tc.classList.toggle('map-open',mapOpen);
}
addEventListener('resize',clearTouchContacts);
addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch')return;
 enableTouch();
 if(!run||event.target!==R.domElement&&!tc.contains(event.target))return;
 if(usingPad)PG.setOn(false);
 if(touchBlocked())return;
 const button=event.target.closest('[data-b]');
 if(ST.mapOn&&!button?.matches('[data-b="map"],[data-b="pause"]'))return;
 const action=button?.dataset.b||(touchZone.contains(event.target)?'move':'look');
 event.preventDefault();
 if(P.dead&&!['map','pause','use','jump'].includes(action)&&!(mode==='Zombies'&&zq?.down&&(action==='move'||action==='look')))return;
 if((action==='move'&&touchMoveId!==null)||(action==='look'&&touchLookId!==null)||button?.classList.contains('on'))return;
 const id=event.pointerId,contact={action,button,x:event.clientX,y:event.clientY};
 touchContacts.set(id,contact);
 event.target.setPointerCapture?.(id);
 button?.classList.add('on');
 if(action==='move'){
  const rect=touchZone.getBoundingClientRect(),padding=touchStick.offsetWidth/2;
  contact.radius=padding*.7;
  const x=cl(contact.x,rect.left+padding,rect.right-padding),y=cl(contact.y,rect.top+padding,rect.bottom-padding);
  touchStick.style.left=(x-rect.left)+'px';touchStick.style.top=(y-rect.top)+'px';
  touchMoveId=id;
  updateTouchStick(contact,event.clientX,event.clientY);
 }else if(action==='look')touchLookId=id;
 else touchAction(contact);
},{passive:false});
addEventListener('pointermove',event=>{
 const contact=touchContacts.get(event.pointerId);
 if(!contact||touchBlocked()||ST.mapOn)return;
 if(contact.action==='move'){updateTouchStick(contact,event.clientX,event.clientY);return}
 if(contact.action!=='look'&&contact.action!=='fire'&&contact.action!=='aim')return;
 const dx=event.clientX-contact.x,dy=event.clientY-contact.y;
 contact.x=event.clientX;contact.y=event.clientY;
 if(contact.action!=='look'&&(touchLookId!==null||contact.action==='aim'&&key.TouchFire))return;
 const sensitivity=.0042*sens*fr*(OPT.touchLook??1);
 yaw-=dx*sensitivity;pitch=cl(pitch-dy*sensitivity,-1.45,1.45);
});
addEventListener('pointerup',event=>releaseTouch(event.pointerId,false));
for(const event of ['pointercancel','lostpointercapture'])addEventListener(event,e=>releaseTouch(e.pointerId,true));
/* Restrict browser zoom gestures during play and leave the menus scrollable. */
for(const ev of ['gesturestart','gesturechange','gestureend'])document.addEventListener(ev,e=>{if(run&&!paused)e.preventDefault()});
/* no copying / selecting text (inputs stay usable) */
document.addEventListener('selectstart',e=>{if(!(e.target.closest&&e.target.closest('input')))e.preventDefault()});
document.addEventListener('dragstart',e=>e.preventDefault());
document.addEventListener('copy',e=>{if(!document.activeElement||document.activeElement.tagName!='INPUT')e.preventDefault()});
;
/* ######## nav.js ######## */
/* ===================== nav.js ===================== */
/* ---------- real navigation for zombies and Multiplayer bots ----------
   A 1 unit grid of the whole map where every cell closer than 0.62 to a wall is blocked (agents have radius 0.45), so anything that follows a path of free cells cannot clip a corner.
   Zombies share one Dijkstra flow field per player and follow it with look-ahead; bots run A* with string pulling (the shortest straight-line path through the free cells).
   Both use grid line-of-sight to cut corners safely, and an unstick routine (side step, re-plan, finally snap to the nearest free cell) so nobody stays wedged. */
var NAV={n:0,g:null,r:.62,st:null,gs:null,par:null,stamp:0};
function navBuild(){const n=Math.ceil(H*2),g=new Uint8Array(n*n),r=NAV.r;
 const M=MAPS[sel.map]||{},floor=M.navGround?M.groundHeight:null;
 for(const k of bx){const y=floor?floor((k.x0+k.x1)/2,(k.z0+k.z1)/2):0;if(k.h-y<=.5||(k.y0||0)-y>=2)continue;const i0=Math.max(0,Math.floor(k.x0-r+H)),i1=Math.min(n-1,Math.floor(k.x1+r+H)),j0=Math.max(0,Math.floor(k.z0-r+H)),j1=Math.min(n-1,Math.floor(k.z1+r+H));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const cx=i+.5-H,cz=j+.5-H;if(cx>k.x0-r&&cx<k.x1+r&&cz>k.z0-r&&cz<k.z1+r)g[j*n+i]=1}}
 if(M.navGround&&M.inside)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  if(!M.inside(i+.5-H,j+.5-H))g[j*n+i]=1;
 }
 const mesh=mapG?.userData.meshCollision;
 if(mesh)for(const {bounds:b} of mesh.parts){
  const i0=Math.max(0,Math.floor(b.min.x+H-.7)),i1=Math.min(n-1,Math.floor(b.max.x+H+.7));
  const j0=Math.max(0,Math.floor(b.min.z+H-.7)),j1=Math.min(n-1,Math.floor(b.max.z+H+.7));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)if(mesh.blocked(i+.5-H,j+.5-H))g[j*n+i]=1;
 }
 for(let i=0;i<n;i++){g[i]=g[(n-1)*n+i]=g[i*n]=g[i*n+n-1]=1}
 NAV.n=n;NAV.g=g;NAV.st=new Int32Array(n*n);NAV.gs=new Float64Array(n*n);NAV.par=new Int32Array(n*n);NAV.stamp=0;
 /* connected regions of free cells: anything outside the biggest play-area region (a sealed room, a cliff top bots cannot climb to, a gap between objects) is unreachable on foot */
 const comp=new Int32Array(n*n).fill(-1),links=new Uint8Array(n*n),cnt=[];
 const offsets=N8.map(([dx,dz])=>dz*n+dx);
 for(let row=0;row<n;row++)for(let col=0;col<n;col++){
  const cell=row*n+col;
  for(let dir=0;dir<N8.length;dir++){
   const [dx,dz]=N8[dir],x=col+dx,z=row+dz;
   if(x<0||z<0||x>=n||z>=n||g[cell+offsets[dir]]||dx&&dz&&(g[row*n+x]||g[z*n+col]))continue;
   links[cell]|=1<<dir;
  }
 }
 let cc=0;
 for(let start=0;start<n*n;start++){
  if(g[start]||comp[start]>=0)continue;
  let count=0;
  const stack=[start];comp[start]=cc;
  while(stack.length){
   const cell=stack.pop(),mask=links[cell];
   if(!M.inside||M.inside(cell%n+.5-H,((cell/n)|0)+.5-H))count++;
   for(let dir=0;dir<offsets.length;dir++){
    if(!(mask&(1<<dir)))continue;
    const next=cell+offsets[dir];
    if(comp[next]>=0)continue;
    comp[next]=cc;stack.push(next);
   }
  }
  cnt.push(count);cc++;
 }
 let main=0;cnt.forEach((c,i)=>{if(c>cnt[main])main=i});
 NAV.comp=comp;NAV.main=main;NAV.links=links;
 NAV.offsets=offsets;
}
/* true when (x,z) is a free spot inside the main walkable region (zombie mode has doors that open later, so everything counts there) */
var navOK=(x,z)=>{const g=NAV.g;if(!g||!NAV.comp||mode=='Zombies')return true;const[i,j]=navCell(x,z),k=j*NAV.n+i;return !g[k]&&NAV.comp[k]==NAV.main};
var navCell=(x,z)=>{const n=NAV.n;return[cl(Math.floor(x+H),0,n-1),cl(Math.floor(z+H),0,n-1)]},navCtr=(i,j)=>[i+.5-H,j+.5-H];
function navSnap(i,j){const n=NAV.n,g=NAV.g;for(let r=1;r<8;r++){let best=null,bd=1e9;for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){if(Math.max(Math.abs(a),Math.abs(b))!=r)continue;const x=i+a,y=j+b;if(x<0||y<0||x>=n||y>=n||g[y*n+x])continue;const d=a*a+b*b;if(d<bd){bd=d;best=[x,y]}}if(best)return best}return[i,j]}
function navLos(x0,z0,x1,z1){
 const {g,n}=NAV;
 if(!g)return true;
 const dx=x1-x0,dz=z1-z0,distance=Math.sqrt(dx*dx+dz*dz);
 const steps=Math.max(1,Math.ceil(distance/.35));
 for(let sample=0;sample<=steps;sample++){
  const t=sample/steps;
  if(t*distance<.75)continue;
  const i=Math.floor(x0+dx*t+H),j=Math.floor(z0+dz*t+H);
  if(i<0||j<0||i>=n||j>=n||g[j*n+i])return false;
 }
 return true;
}
/* tiny binary heap of (cost, cell) */
function mkHeap(){const k=[],v=[];return{n:()=>k.length,push(c,x){let i=k.length;k.push(c);v.push(x);while(i>0){const p=(i-1)>>1;if(k[p]<=k[i])break;[k[p],k[i]]=[k[i],k[p]];[v[p],v[i]]=[v[i],v[p]];i=p}},
 pop(){const c=k[0],x=v[0],lk=k.pop(),lv=v.pop();if(k.length){k[0]=lk;v[0]=lv;let i=0;for(;;){let l=2*i+1,r=l+1,m=i;if(l<k.length&&k[l]<k[m])m=l;if(r<k.length&&k[r]<k[m])m=r;if(m==i)break;[k[m],k[i]]=[k[i],k[m]];[v[m],v[i]]=[v[i],v[m]];i=m}}return[c,x]}}}
var N8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]];
/* flow field: distance (in cells) to the target from every reachable cell, -1 if unreachable */
function navFlow(tx,tz){
 const {n,g,links,offsets}=NAV;
 if(!g)return null;
 const distance=new Float64Array(g.length).fill(-1);
 let [x,z]=navCell(tx,tz);
 if(g[z*n+x])[x,z]=navSnap(x,z);
 const start=z*n+x,heap=mkHeap();
 distance[start]=0;heap.push(0,start);
 while(heap.n()){
  const [cost,cell]=heap.pop();
  if(cost>distance[cell]+1e-4)continue;
  const mask=links[cell];
  for(let dir=0;dir<N8.length;dir++){
   if(!(mask&(1<<dir)))continue;
   const next=cell+offsets[dir],step=cost+N8[dir][2];
   if(distance[next]>=0&&step>=distance[next])continue;
   distance[next]=step;heap.push(step,next);
  }
 }
 return distance;
}
/* next point to walk to on a flow field: follow the gradient a few cells, then aim at the farthest of them that is in clear sight */
const navFlowSteps=new WeakMap();
function navFlowTarget(fl,x,z){
 const {n,links,offsets}=NAV,[i,j]=navCell(x,z),points=[];
 let steps=navFlowSteps.get(fl),cell=j*n+i;
 if(!steps){steps=new Int32Array(fl.length);navFlowSteps.set(fl,steps)}
 for(let step=0;step<12;step++){
  let next=steps[cell];
  if(next===0){
   const mask=links[cell];
   let best=fl[cell]<0?Infinity:fl[cell];
   next=-1;
   for(let dir=0;dir<N8.length;dir++){
    if(!(mask&(1<<dir)))continue;
    const k=cell+offsets[dir],value=fl[k];
    if(value>=0&&value<best-1e-4){best=value;next=k+1}
   }
   steps[cell]=next;
  }
  if(next<0)break;
  cell=next-1;points.push(navCtr(cell%n,(cell/n)|0));
  if(fl[cell]<=.01)break;
 }
 for(let k=points.length-1;k>=0;k--)if(navLos(x,z,points[k][0],points[k][1]))return points[k];
 return points[0]||null;
}
/* A* with octile heuristic, then string pulling. Returns waypoints in world coordinates. */
function navPath(sx,sz,tx,tz){const n=NAV.n,g=NAV.g;if(!g)return null;let[si,sj]=navCell(sx,sz),[ti,tj]=navCell(tx,tz);if(g[sj*n+si])[si,sj]=navSnap(si,sj);if(g[tj*n+ti])[ti,tj]=navSnap(ti,tj);
 const s=sj*n+si,t=tj*n+ti,{st,gs,par}=NAV,S=++NAV.stamp,hf=k=>{const dx=Math.abs((k%n)-ti),dz=Math.abs(((k/n)|0)-tj);return Math.max(dx,dz)+.4142*Math.min(dx,dz)},h=mkHeap();
 st[s]=S;gs[s]=0;par[s]=-1;h.push(hf(s),s);let ex=0,bestK=s,bestH=hf(s),done=false;
 while(h.n()&&ex<7000){const[,u]=h.pop();if(u==t){done=true;bestK=t;break}ex++;const hu=hf(u);if(hu<bestH){bestH=hu;bestK=u}const x0=u%n,y0=(u/n)|0;
  for(const[dx,dz,w]of N8){const x=x0+dx,y=y0+dz;if(x<0||y<0||x>=n||y>=n)continue;const k=y*n+x;if(g[k])continue;if(dx&&dz&&(g[y0*n+x]||g[y*n+x0]))continue;const ng=gs[u]+w;if(st[k]!=S||ng<gs[k]){st[k]=S;gs[k]=ng;par[k]=u;h.push(ng+hf(k),k)}}}
 const cells=[];for(let k=bestK;k>=0;k=par[k])cells.push(k);cells.reverse();const pts=cells.map(k=>navCtr(k%n,(k/n)|0));if(done)pts.push([tx,tz]);
 const out=[];let cx=sx,cz=sz,i=0;while(i<pts.length){let j=pts.length-1;while(j>i&&!navLos(cx,cz,pts[j][0],pts[j][1]))j--;out.push(pts[j]);cx=pts[j][0];cz=pts[j][1];i=j+1}return out}
function navRescue(b){const n=NAV.n,[i,j]=navCell(b.x,b.z);for(let r=1;r<60;r++){let best=null,bd=1e9;for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++){if(Math.max(Math.abs(a),Math.abs(c))!=r)continue;const x=i+a,y=j+c;if(x<1||y<1||x>=n-1||y>=n-1)continue;const k=y*n+x;if(NAV.g[k]||NAV.comp[k]!=NAV.main)continue;const d=a*a+c*c;if(d<bd){bd=d;best=[x,y]}}if(best){const p=navCtr(best[0],best[1]);b.x=p[0];b.z=p[1];b.np=null;b.nt=0;return}}}
function navUnstick(b){const n=NAV.n,[i,j]=navCell(b.x,b.z),[a,c]=NAV.g[j*n+i]?navSnap(i,j):[i,j],p=navCtr(a,c);b.x+=(p[0]-b.x)*.8;b.z+=(p[1]-b.z)*.8}
/* move an agent one step towards (tx,tz) around obstacles; fl is a flow field for the target (zombies) or omitted (A*). Returns the straight distance left. */
function navMove(b,dt,tx,tz,sp,fl){b.nc=(b.nc||0)-dt;if(b.nc<=0){b.nc=1.2+Math.random();if(!navOK(b.x,b.z)&&NAV.comp)navRescue(b)}const dx=tx-b.x,dz=tz-b.z,D=Math.hypot(dx,dz);let gx=tx,gz=tz;
 if(D>1.4&&!navLos(b.x,b.z,tx,tz)){
  if(fl){
   const [i,j]=navCell(b.x,b.z),cell=j*NAV.n+i;
   if(b.flowMap!==fl||b.flowCell!==cell){
    b.flowMap=fl;b.flowCell=cell;b.flowNext=navFlowTarget(fl,b.x,b.z);
   }
   const r=b.flowNext;if(r){gx=r[0];gz=r[1]}
  }
  else{b.nt=(b.nt||0)-dt;if(!b.np||b.nt<=0||Math.hypot(tx-(b.ntx||0),tz-(b.ntz||0))>3){b.np=navPath(b.x,b.z,tx,tz);b.nt=.6+Math.random()*.4;b.ni=0;b.ntx=tx;b.ntz=tz}
   const p=b.np;if(p&&p.length){while(b.ni<p.length-1&&(Math.hypot(p[b.ni][0]-b.x,p[b.ni][1]-b.z)<.9||navLos(b.x,b.z,p[b.ni+1][0],p[b.ni+1][1])))b.ni++;gx=p[b.ni][0];gz=p[b.ni][1]}}}
 b.sk=(b.sk||0)+dt;if(b.sk>=.5){const mvd=Math.hypot(b.x-(b.skx==null?b.x:b.skx),b.z-(b.skz==null?b.z:b.skz));b.skx=b.x;b.skz=b.z;b.sk=0;
  if(D>1.8&&mvd<sp*.5*.25){b.stk=(b.stk||0)+1;b.np=null;b.nt=0;b.esc=.45;b.ea=(Math.random()<.5?1:-1)*(1.1+Math.random()*.6);if(b.stk>=3){navUnstick(b);b.stk=0}}else if(mvd>sp*.5*.5)b.stk=0}
 let ang=Math.atan2(gx-b.x,gz-b.z);if(b.esc>0){b.esc-=dt;ang+=b.ea}
 mv(b,Math.sin(ang)*sp*dt,Math.cos(ang)*sp*dt,.45);b.mva=ang;return D}
var _bm=buildMap;buildMap=function(){const r=_bm.apply(this,arguments);navBuild();return r};
;
/* ######## zombies.js ######## (the Zombies mode now lives in js/zombies.js and js/estate.js) */
fixZM();ui();buildMap();
loadSet();
addEventListener('pagehide',saveSet);addEventListener('beforeunload',saveSet);document.addEventListener('visibilitychange',()=>{if(document.hidden)saveSet()});
/* audio: resume the shared context whenever the tab comes back or the browser suspended it */
var audioKick=event=>{try{
 if(!ac&&event?.isTrusted&&['pointerdown','keydown','touchstart'].includes(event.type))ac=new AudioContext();
 if(ac&&ac.state!='running')ac.resume().catch(()=>{});
}catch(e){}};
document.addEventListener('visibilitychange',audioKick);addEventListener('focus',audioKick);addEventListener('pageshow',audioKick);for(const ev of['pointerdown','keydown','touchstart'])addEventListener(ev,audioKick,true);setInterval(()=>{if(!document.hidden)audioKick()},700);
;
/* Map selection and deployment are separate, so selecting a map also works from co-op setup. */
function selectZMap(key,persist=true){
 if(!MAPS[key]?.zm)return;
 const info=zOperations[key],feature=$('#z-feature');
 if(persist)sel.zmap=key;
 if(app==='zm'&&!run)sel.map=key;
 if(app==='zm'&&[...$('#pm').options].some(option=>option.value===key))$('#pm').value=key;
 feature.dataset.mapArt=key;
 $('#z-location').textContent=MAPS[key].modName||key;
 if(window.SD_MOD_SESSION&&typeof modPaintMapCards==='function')modPaintMapCards('#p-zplay');
 $('#z-description').textContent=info?.brief||MAPS[key].d.replace(/^Zombies map: /,'');
 for(const card of $$('#zmaps [data-zm]'))card.setAttribute('aria-pressed',String(card.dataset.zm===key));
 if(persist)saveSet();
}
function syncZGuide(value=sel.zguide||'normal'){
 for(const option of $$('#z-playstyle input'))option.checked=option.value===value;
 $('#z-lobby-guide select').value=value;
}
function pickZGuide(e){
 sel.zguide=e.target.value;syncZGuide();saveSet();
}
$('#z-playstyle').onchange=$('#z-lobby-guide select').onchange=pickZGuide;
function zMapScreen(){
 syncZGuide();
 const maps=Object.keys(MAPS).filter(k=>MAPS[k].zm);
 $('#zdeploy').disabled=!maps.length;
 $('#zmaps').innerHTML=maps.map(k=>{
  const info=zOperations[k],name=MAPS[k].modName||k;
  return `<button class="zmap" data-zm="${k}" data-map-art="${k}"><span class="map-thumb" aria-hidden="true"></span><span class="map-label"><b>${esc(name)}</b><small>${info?.type||''}</small></span><span class="map-mark" aria-hidden="true"></span></button>`;
 }).join('');
 if(maps.length)selectZMap(maps.includes(sel.zmap)?sel.zmap:maps[0],!sel.zmap);
}
;

/* ######## controls.js ######## */
/* ===================== controls.js ===================== */
/* ---------- full control scheme shared by keyboard + mouse, controller and VR: aim down sights, stances (crouch, slide, prone, dive), walk, auto-run, tactical sprint,
   lethal and tactical equipment, field upgrade, armor plates, fire mode, weapon mount, steady aim, ping, night vision, scoreboard and map ---------- */
var ST={ads:0,adsIn:0,ax:0,ay:-.12,az:-.4,zoom:.2,eye:1.65,crouch:0,prone:0,slide:0,dive:0,fireReadyAt:0,walk:0,auto:0,tac:0,tacCd:0,lastShift:-9,mount:0,steady:0,nv:0,tN:2,field:0,fieldCd:0,fm:{},sj:0,flash:0,sc:0,mapOn:0,sbOn:0,pings:[],qi:0};
function ctlReset(keepPings=false){mvReset();resetViewMotion();Object.assign(ST,{ads:0,adsIn:0,eye:1.65,crouch:0,prone:0,slide:0,dive:0,fireReadyAt:0,walk:0,auto:0,tac:0,tacCd:0,mount:0,steady:0,tN:2,field:0,fieldCd:0,sj:0,flash:0});hudCrosshair.hidden=false;if(!keepPings)clearSquadMarks();const e=$('#flash');if(e)e.style.opacity=0}
/* ---------- ADS: put the sight line of the current weapon on the camera axis ---------- */
const stockSniperOptic={zoom:3.5,reticle:'mil',xt:0,yt:.11,zr:.145,radius:.026,form:'round'};
function activeWeaponOptic(w){
 if(!w||w.k==='DS'||w.k==='SN'&&ST.sniperIrons)return null;
 return fpG.userData.opticSight||(w.k==='SN'?stockSniperOptic:null);
}
function opticEyeRelief(optic){
 return optic.zoom>=2?optic.radius*2.72:Math.max(.142,optic.radius*6.35);
}
function weaponSight(model,k,useOptic=true){
 const d=model.userData,optic=useOptic&&(d.opticSight||(k==='SN'?stockSniperOptic:null));
 const base=optic||d.sight;
 return base&&{x:base.xt??base.x??0,y:base.yt??base.y??0,z:base.zr??base.z??0,optic};
}
function alignWeaponSight(w){
 const k=w.k,sight=weaponSight(fpG,k,!(k==='SN'&&ST.sniperIrons)),optic=activeWeaponOptic(w),pistol=usesPistolGrip(w,k);
 const distance=optic?opticEyeRelief(optic):pistol?.46:.34;
 ST.optic=optic;ST.zoom=optic?0:k==='SN'||w.singleLoad?.36:k==='RL'?.25:['SMG','VMP','MP','RD'].includes(k)?.16:w.pel>1?.14:pistol?.12:.22;
 ST.ax=sight?sight.x:0;
 ST.ay=sight?-sight.y:-.1;
 ST.az=sight?-distance-(fpG.position.z-sight.z):-.4;
 if(!pistol&&!optic&&gun.parent===viewRig){
  const rear=fpG.position.z-attMuzzle(fpG,1).bb.min.z,clearance=C.near/viewRig.scale.z+.115;
  ST.az=Math.min(ST.az,-clearance-rear);
 }
 ST.mount=0;
}
var _sgC=setGun;setGun=function(){_sgC.apply(this,arguments);const w=cw();if(w)alignWeaponSight(w)};
/* ---------- movement: stances, slide, dive, walk, auto-run, tactical sprint ---------- */
function multiplayerMovement(){return mode!=='Zombies'&&!practiceSession&&!window.SD_MOD_SESSION}
function moveCalc(dt){
 let f=(key.KeyW?1:0)-(key.KeyS?1:0),s=(key.KeyD?1:0)-(key.KeyA?1:0);
 const touchMagnitude=!f&&!s&&!ST.auto?Math.hypot(touchMove.x,touchMove.y):0;
 if(touchMagnitude){f=touchMove.y;s=touchMove.x}
 if(key.KeyS)ST.auto=0;
 if(ST.auto&&!key.KeyS)f=1;
 const mp=multiplayerMovement(),shift=key.ShiftLeft||key.ShiftRight||touchMagnitude>.94&&f>.65;
 let sprint=!P.swimming&&shift&&f>0&&!ST.adsIn&&!ST.prone&&ST.slide<=0&&ST.dive<=0;
 if(sprint&&ST.crouch)ST.crouch=0;
 if(ST.slide>0||ST.dive>0){
  if(mp&&ST.slide>0)ST.slideYaw-=s*dt*.85;
  f=1;s=0;sprint=false;
 }
 let spd=7;
 if(sprint)spd=ST.tac>0?10.2:9;
 else if(ST.slide>0){
  const slide=cl(ST.slide/.85,0,1);
  spd=mp?3.8+7.2*slide*slide*(3-2*slide):4+7*slide;
 }else if(ST.dive>0)spd=2+9*(ST.dive/.5);
 else if(ST.prone)spd=1.8;
 else if(ST.crouch)spd=3.8;
 else if(ST.walk)spd=3.6;
 if(ST.ads>.3&&!ST.slide&&!ST.dive)spd*=1-.35*ST.ads;
 if(ST.field>0)spd*=1.25;
 if(touchMagnitude&&ST.slide<=0&&ST.dive<=0&&!sprint)spd*=touchMagnitude;
 return {f,s,spt:sprint,spd};
}
function playerScopeActive(){return !R.xr.isPresenting&&ST.ads>.85&&ST.optic?.zoom>=2}
function ctlTick(dt){
 if(!xrS)syncArenaAim();
 if(!P.dead&&!paused&&!SK.tablet&&!jovianInputBlocked()&&!zQuestCutActive()&&!ST.mapOn&&!xrS){
  const turn=(key.ArrowLeft?1:0)-(key.ArrowRight?1:0),look=(key.ArrowUp?1:0)-(key.ArrowDown?1:0);
  if(turn||look){
   const speed=dt*Math.max(.6,1.9*sens*fr);
   yaw+=turn*speed;
   pitch=cl(pitch+look*speed*.75,-1.45,1.45);
  }
 }
 meleeTick(dt);if(P.dead){ST.adsIn=0;ST.ads=0;ST.slide=ST.dive=0}
 const tg=ST.adsIn&&!P.dead&&!P.mt?1:0;ST.ads+=(tg-ST.ads)*Math.min(1,dt*(tg?9*((cw()&&cw().ad)||1):12));if(ST.ads<.002)ST.ads=0;
 const hideCrosshair=!!tg||ST.ads>.05;
 if(hudCrosshair.hidden!==hideCrosshair)hudCrosshair.hidden=hideCrosshair;
 if(ST.slide>0){ST.slide-=dt;if(ST.slide<=0)ST.crouch=1}if(ST.dive>0){ST.dive-=dt;if(ST.dive<=0)ST.prone=1}
 if(ST.tac>0&&(P.spr||0)>.5){ST.tac-=dt;if(ST.tac<=0)ST.tacCd=6}if(ST.tacCd>0)ST.tacCd-=dt;
 if(ST.field>0)ST.field-=dt;if(ST.fieldCd>0)ST.fieldCd-=dt;if(ST.steady>0)ST.steady-=dt;
 if(ST.mount&&(ST.ads<.5||Math.hypot(P.mx||0,P.mz||0)>1))ST.mount=0;
 const et=ST.slide>0?.8:ST.prone?.55:ST.crouch?1.15:1.65;ST.eye+=(et-ST.eye)*(multiplayerMovement()?1-Math.exp(-14*dt):Math.min(1,dt*10));if(!jumpHeld())ST.sj=0;
 katTick(dt);gun.scale.setScalar(meleeOut()?.01:1);
 if(ST.flash>0){ST.flash-=dt;const e=$('#flash');if(e)e.style.opacity=Math.min(1,ST.flash)}
 for(let i=ST.pings.length-1;i>=0;i--){const p=ST.pings[i];p.t-=dt;p.m.position.y=p.y+Math.sin(t0*4)*.15;p.m.rotation.y+=dt*2;if(p.t<=0)removeSquadMark(i)}
 if(ST.mapOn)drawMap();if(ST.sbOn&&(ST.sbT=(ST.sbT||0)-dt)<=0){ST.sbT=.5;drawSb()}}
/* ---------- actions ---------- */
var sprinting=()=>(P.spr||0)>.55;
function actCrouch(){
 if(P.dead)return;
 if(sprinting()&&ST.slide<=0){
  if(multiplayerMovement()&&!P.on){ST.crouch=1;return}
  ST.slide=.85;ST.crouch=0;ST.prone=0;
  ST.slideYaw=Math.hypot(P.mx||0,P.mz||0)>1?Math.atan2(-P.mx,-P.mz):yaw;
  return;
 }
 ST.prone=0;ST.crouch=ST.crouch?0:1;
}
function actProne(){if(P.dead)return;if(sprinting()&&ST.dive<=0){ST.dive=.5;ST.crouch=0;ST.prone=0;P.vy=3.5;P.on=0}else{ST.crouch=0;ST.prone=ST.prone?0:1}}
function actJumpPress(){
 if(multiplayerMovement()&&ST.slide>0&&P.on){ST.slide=0;ST.crouch=0;P.jb=.13;return}
 if(ST.crouch||ST.prone){ST.crouch=ST.prone=0;ST.sj=1}
}
function actAds(on){if(on&&typeof cw=='function'&&cw()&&cw().dual&&!(typeof MV!='undefined'&&MV.eq))on=0;ST.adsIn=on?1:0;if(typeof zDashIn=='function')zDashIn(on)}
function syncArenaAim(){
 const allowed=run&&!over&&!paused&&!P.dead&&!SK.tablet&&!jupiterIntroActive()&&!zQuestCutActive()
  &&!jovianInputBlocked()&&!zq?.localRevive&&!(ST.mapOn&&mode==='Zombies'&&sel.map===JUPITER_MAP)&&!breachCombatLocked();
 actAds(allowed&&(key.Aim||key.MouseAim||key.PadAim||key.TouchAim));
}
function actTactical(){return typeof eqUse=='function'?eqUse(2):actTactical0()}
function actTactical0(){if(P.dead||ST.tN<=0)return;ST.tN--;const d=aimDir(),m=new THREE.Mesh(sg,new THREE.MeshLambertMaterial({color:0xeeeeee,emissive:0x555555}));m.scale.setScalar(.1);S.add(m);grs.push({m,p:C.position.clone(),v:d.multiplyScalar(14).add(V(0,3,0)),t:1.3,g:{fuse:1.3,R:0,d:0,imp:0,tac:1}});msg('Flashbang · '+ST.tN+' left',1)}
function flashBoom(p){burst(p,40,0xffffff,9,.5,.25);beep(2400,.5,'sine',.08);for(const b of bots){if(!b.al||(typeof ally=='function'&&ally(b)&&b.team!='z')||b.net)continue;const d=Math.hypot(b.x-p.x,b.z-p.z);if(d<18&&navLos(p.x,p.z,b.x,b.z))b.stun=Math.max(b.stun||0,3.5*(1-d/26))}
 const d=Math.hypot(P.x-p.x,P.z-p.z);if(d<22&&!P.dead){const v=V(p.x-C.position.x,p.y-C.position.y,p.z-C.position.z).normalize(),dot=aimDir().dot(v);ST.flash=Math.max(ST.flash,2.4*(1-d/22)*(dot>0?1:.35))}}
/* X: the second equipment slot (Danger Zone: a second lethal, Strategist: a second tactical). The old Adrenaline field upgrade is gone. */
function actField(){if(P.dead)return;if(mode==='Zombies'&&cw()?.k==='KEY')return jupiterUseField();if(typeof eqUse=='function')eqUse(1)}
function actFireMode(){const w=cw();if(!w)return;
 if(w.k==='SN'){ST.sniperIrons=!ST.sniperIrons;alignWeaponSight(w);msg(ST.sniperIrons?'Backup iron sights':'Scope',1);return}
 if(!w.au){msg(w.n+(w.burst?': 3-round burst':': semi-auto only'),1);return}ST.fm[w.k]=ST.fm[w.k]?0:1;msg(w.n+': '+(ST.fm[w.k]?'Single':'Auto'),1)}
function actMount(){if(ST.ads<.5){return}ST.mount=ST.mount?0:1;msg(ST.mount?'Weapon mounted':'Mount released',1)}
function actSteady(){if(ST.ads>.5){ST.steady=3;msg('Steady aim',.8)}}
function actPing(){if(mode==='Zombies'&&P.dead)zCallRescue();else placeSquadMark()}
function actNV(){ST.nv=!ST.nv;R.domElement.style.filter=ST.nv?'brightness(1.9) contrast(1.15) saturate(.4) sepia(1) hue-rotate(65deg)':'';const e=$('#nvo');if(e)e.style.display=ST.nv?'block':'none';msg('Night vision '+(ST.nv?'on':'off'),.8)}
function actInv(){const w=wp.map(x=>x.n).join(' · ');msg(`${w}  |  Frags ${gc}  Flash ${ST.tN}`,2.5)}
function actInteract(){if(mode==='Zombies'&&P.dead){zCallRescue();return}if(sdGameRuntime?.interact())return;if(window.SD_MOD_SESSION&&modObjectiveInteract())return;if(lunarUseLocal())return;if(mode=='Zombies')zUse()}
function actSwapNext(){if(wp.length>1)swap((cur+1)%wp.length)}function actSwapPrev(){if(wp.length>1)swap((cur+wp.length-1)%wp.length)}
function actSb(on){ST.sbOn=on;const e=$('#sbd');e.style.display=on?'block':'none';if(on){ST.sbT=0;drawSb()}}
let tacticalHeldKey=null;
function setArenaMap(open){
 const jovian=mode==='Zombies'&&sel.map===JUPITER_MAP&&jovianQuest();
 if(open&&(SK.tablet||mode==='Zombies'&&(!jovian||jupiterIntroActive()||jovianInputBlocked()||P.dead)))return false;
 if(open===Boolean(ST.mapOn))return true;
 ST.mapOn=open;
 if(open)releaseArenaInput();else tacticalHeldKey=null;
 const map=$('#mapv');
 map.classList.toggle('jovian-map',!!jovian);
 $('#jovian-dossier').hidden=!jovian;
 map.style.display=open?(jovian?'grid':'block'):'none';
 if(open)drawMap();
 return true;
}
function actMap(){setArenaMap(!ST.mapOn)}
function releaseTacticalKey(code){
 if(tacticalHeldKey!==null&&(code===undefined||code===tacticalHeldKey))setArenaMap(false);
}
$('#jovian-dossier-open').onclick=actMap;
$('#jovian-dossier-close').onclick=actMap;
let sbMarkup='';
function drawSb(){const rows=finRows(),e=$('#sbd'),team=teamTxt();
 const markup='<h3>Scoreboard</h3><table><thead><tr><th></th><th>Player</th><th>Kills</th><th>Deaths</th>'+(team?'<th>Assists</th>':'')+'</tr></thead><tbody>'+rows.map((r,i)=>`<tr class="${r.me?'me':''}"><td>${i+1}</td><td>${idrBoardName(r)}</td><td>${r.k}</td><td>${r.d==null?'–':r.d}</td>${team?`<td>${r.a}</td>`:''}</tr>`).join('')+'</tbody></table>'+(team?`<p>${team}</p>`:'');
 if(markup!==sbMarkup){e.innerHTML=markup;sbMarkup=markup}}
/* ---------- Full tactical map ---------- */
let tacticalFrame=null;
const tacticalCanvas=$('#mapc'),tacticalMap=$('#mapv');
function resetTacticalMap(){
 ST.mapOn=0;tacticalHeldKey=null;tacticalMap.style.display='none';tacticalMap.classList.remove('jovian-map');
 $('#jovian-dossier').hidden=true;tacticalFrame=null;
 tacticalCanvas.getContext('2d').clearRect(0,0,tacticalCanvas.width,tacticalCanvas.height);
}
function tacticalAtlasFrame(atlas){
 if(tacticalFrame?.atlas===atlas)return tacticalFrame;
 const {canvas,extent}=atlas,side=tacticalCanvas.width,pad=side*.047,span=side-pad*2,scale=span/(extent*2);
 const image=tacticalFrame?.image||document.createElement('canvas');image.width=image.height=side;
 const ctx=image.getContext('2d');
 ctx.fillStyle='#171b19';ctx.fillRect(0,0,side,side);ctx.drawImage(canvas,pad,pad,span,span);
 if(sel.map!=='Crash'){
  const [a,b,d,e]=MAPS[sel.map].tb||[-H,-H,H,H],toPixel=v=>side/2+v*scale;
  const left=toPixel(a),top=toPixel(b),width=(d-a)*scale,height=(e-b)*scale;
  ctx.save();ctx.beginPath();ctx.rect(pad,pad,span,span);ctx.rect(left,top,width,height);ctx.clip('evenodd');
  ctx.fillStyle='#191b1655';ctx.fillRect(pad,pad,span,span);ctx.restore();
  ctx.strokeStyle='#c9ba956b';ctx.lineWidth=1;
  ctx.strokeRect(left,top,width,height);
 }
 tacticalFrame={atlas,image,pad,span,scale};return tacticalFrame;
}

function drawMap(){
 if(mode==='Zombies'){if(sel.map===JUPITER_MAP)drawJovianDossier();return}
 const {image,pad,span,scale}=tacticalAtlasFrame(radarAtlas((P.y||0)>3.4,true));
 const c=tacticalCanvas.getContext('2d'),center=tacticalCanvas.width*.5;
 const at=(x,z)=>[center+x*scale,center+z*scale];
 c.drawImage(image,0,0);
 c.save();c.beginPath();c.rect(pad,pad,span,span);c.clip();
 const dot=(x,z,color,r=4)=>{
  const [px,pz]=at(x,z);c.beginPath();c.arc(px,pz,r,0,Math.PI*2);
  c.fillStyle=color;c.fill();c.strokeStyle='#111a21';c.lineWidth=1.45;c.stroke();
 };
 const objective=(x,z,color,label,r=0)=>{
  const [px,pz]=at(x,z);
  if(r){
   c.fillStyle=color+'22';c.strokeStyle=color+'a0';c.lineWidth=1;
   c.beginPath();c.arc(px,pz,r*scale,0,Math.PI*2);c.fill();c.stroke();
  }
  c.beginPath();c.moveTo(px,pz-11);c.lineTo(px+11,pz);c.lineTo(px,pz+11);c.lineTo(px-11,pz);c.closePath();
  c.fillStyle='#222820';c.fill();c.strokeStyle=color;c.lineWidth=1.6;c.stroke();
  c.fillStyle=color;c.font='700 11px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(label,px,pz+.5);
 };
 const team=t=>t==='A'?'#9ed5ef':t==='B'?'#ff987d':'#e4dfc5';
 for(const [i,z] of zones.entries())objective(z.x,z.z,team(z.o),String.fromCharCode(65+i),z.r||0);
 for(const f of flags)objective(f.x,f.z,team(f.team),'⚑');
 for(const b of bots)if(b.al&&(ally(b)||uav>0))dot(b.x,b.z,ally(b)?'#91dadd':'#ff997a',4.6);
 if(mode==='Kill Confirmed')for(const tag of kcTags)dot(tag.x,tag.z,tag.red?'#ff997a':'#f7cc84',3.8);
 for(const mark of ST.pings)dot(mark.m.position.x,mark.m.position.z,mark.color,6);
 const [px,pz]=at(P.x,P.z);
 c.save();c.translate(px,pz);c.rotate(-yaw);c.fillStyle='#fff4d7';c.strokeStyle='#142027';c.lineWidth=2.5;
 c.beginPath();c.moveTo(0,-12);c.lineTo(8,9);c.lineTo(0,5);c.lineTo(-8,9);c.closePath();c.stroke();c.fill();
 c.restore();c.restore();
}
/* ---------- keyboard + mouse ---------- */
function kbDown(e){if(over||jupiterIntroActive())return;const c=RB(e.code);
 if(ST.mapOn&&c!=='KeyM'&&c!=='CapsLock')return;
 if(e.code.startsWith('Arrow')||['Fire','Aim','Space','Tab','AltLeft','F1','F3','F6','ControlLeft'].includes(c)||c.startsWith('Arrow'))e.preventDefault();const wasHeld=key[c];key[c]=1;
 if(jovianInputBlocked()||zQuestCutActive()&&!['F1','F3','F6','KeyO'].includes(c)){key[c]=0;return}
 if(c==='Fire'||c==='Aim'||c.startsWith('Arrow'))keyboardAimActive=true;
 switch(c){
  case'Space':actJumpPress();break;
  case'ShiftLeft':if(!e.repeat){if(t0-ST.lastShift<.32&&ST.tacCd<=0)ST.tac=4;ST.lastShift=t0}break;
  case'KeyC':if(!e.repeat)actCrouch();break;case'ControlLeft':if(!e.repeat)actProne();break;case'AltLeft':ST.walk=1;break;
  case'KeyH':if(!e.repeat)ST.auto=ST.auto?0:1;break;
  case'Aim':
   if(e.repeat&&!wasHeld)key.Aim=0;
   syncArenaAim();break;
  case'Fire':
   if(P.dead||SK.tablet||ST.mapOn&&mode==='Zombies'&&sel.map===JUPITER_MAP||e.repeat&&!wasHeld){
    key.Fire=0;break;
   }
   // Keep a tap until the next simulation update, even if keyup arrives first.
   if(!e.repeat)key.FireTap=fresh=1;
   break;
  case'KeyR':startRel();break;case'KeyV':if(!e.repeat)mvDown();break;case'KeyY':if(!e.repeat&&typeof actInspect=='function')actInspect();break;case'KeyE':if(!e.repeat)throwG();break;case'KeyQ':if(!e.repeat)actTactical();break;
  case'KeyF':if(!e.repeat)actInteract();break;case'KeyT':if(!e.repeat)actMount();break;case'KeyB':if(!e.repeat)actFireMode();break;
  case'KeyX':if(!e.repeat)actField();break;
  case'Digit1':actSwapNext();break;case'Digit2':actSwapPrev();break;
  case'Digit3':useStreak(0);break;case'Digit4':useStreak(1);break;case'Digit5':useStreak(2);break;case'Digit6':useStreak(3);break;
  case'Tab':if(!e.repeat)actSb(1);break;
  case'KeyM':case'CapsLock':
   if(!e.repeat){
    if(mode==='Zombies')actMap();
    else if(tacticalHeldKey===null&&setArenaMap(true))tacticalHeldKey=e.code;
   }
   break;
  case'KeyN':if(!e.repeat)actNV();break;
  case'F1':case'F3':case'F6':case'KeyO':paused=1;trig=0;showPause();if(document.exitPointerLock)document.exitPointerLock();break}}
addEventListener('keyup',e=>{releaseTacticalKey(e.code);const c=RB(e.code);if(c==='Aim')syncArenaAim();if(c=='KeyV')mvUp();if(c=='Tab'){actSb(0)}if(c=='AltLeft')ST.walk=0});
addEventListener('mousedown',e=>{if(!run||paused||over)return;if(e.button==2){key.MouseAim=1;syncArenaAim()}else if(e.button==1){e.preventDefault();actPing()}else if(e.button==3){e.preventDefault();mvDown()}else if(e.button==4){e.preventDefault();actMount()}});
addEventListener('mouseup',e=>{if(e.button==2){key.MouseAim=0;syncArenaAim()}if(e.button==3)mvUp()});
addEventListener('wheel',e=>{
 if(!run||paused||over||jupiterIntroActive())return;
 if(ST.mapOn&&mode==='Zombies'&&sel.map===JUPITER_MAP){
  if(document.pointerLockElement)$('#mapv').scrollTop+=e.deltaY;
  return;
 }
 if(e.deltaY>0)actSwapNext();else if(e.deltaY<0)actSwapPrev();
},{passive:true});
addEventListener('keydown',event=>{
 if(!run||over||jovianPointerFree()||event.defaultPrevented)return;
 if(paused&&(event.code==='Enter'||event.code==='NumpadEnter')){
  if(event.repeat||event.target.closest?.('dialog[open],input,select,textarea,[contenteditable],button:not(#resume),summary,a[href]'))return;
  event.preventDefault();
  keyboardAimActive=true;
  mouseCapturePending=desktopMouse()&&document.pointerLockElement!==R.domElement;
  paused=0;hidePause();syncMouseCaptureHint();
  return;
 }
 if(event.code!=='Escape')return;
 event.preventDefault();
 if(event.repeat||paused)return;
 if(ST.mapOn){actMap();return}
 pausePad();
 if(document.pointerLockElement===R.domElement)document.exitPointerLock?.();
});
/* menu hot keys while no match is running */
addEventListener('keydown',e=>{
 if(run||$('#mods-panel').open||$('#menu').style.display!=='block')return;
 switch(e.code){
  case 'Escape':if(!e.defaultPrevented){e.preventDefault();menuBack()}break;
  case 'F1':e.preventDefault();goHome();break;
  case 'F3':e.preventDefault();openMenuPanel('set');break;
  case 'F6':e.preventDefault();openMenuPanel(app==='zm'?'cust':'load');break;
  case 'KeyO':if(!e.target.closest('input,textarea,select,[contenteditable]'))openMenuPanel('priv');break;
 }
});

/* ---------- Katana: the melee weapon. Hand-built model: single-edged curved blade with a raised ridge line, fuller grooves, a wavy temper line and a pointed tip, gold collar and washers,
   an iron guard with gold studs, a cord-wrapped grip over ray skin with a diamond wrap and ornaments, a gold collar and pommel cap and a red tassel ---------- */
var kat={t:0};
function buildKatana(){const g=new THREE.Group(),L=.7,w=.034,t=.0075,sori=.03,ph=(c,s)=>new THREE.MeshPhongMaterial({color:c,shininess:s,specular:0xffffff}),
 steel=ph(0xcfd6de,140),ridge=ph(0xe4eaf0,200),temper=ph(0xf8fbff,220),groove=new THREE.MeshLambertMaterial({color:0x4a525c}),gold=ph(0xc9a94d,70),iron=ph(0x2a2a30,40),white=new THREE.MeshLambertMaterial({color:0xe6e0d0}),wrap=new THREE.MeshLambertMaterial({color:0x14161a}),red=new THREE.MeshLambertMaterial({color:0x8a1414}),
 cv=y=>sori*Math.pow(y/L,2),N=16,
 ext=(pts,m,th)=>{const s=new THREE.Shape();pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));const e=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:th,bevelEnabled:false}),m);e.position.z=-th/2;return e},
 edge=y=>cv(y)+w*(1-.07*(y/L));
 const body=[[0,0]];for(let i=1;i<=N;i++){const y=L*i/N;body.push([cv(y),y])}body.push([cv(L)+w*.5,L+.048],[edge(L)-.004,L-.014]);for(let i=N;i>=0;i--){const y=L*i/N;body.push([edge(y),y])}
 const blade=new THREE.Group();blade.add(ext(body,steel,t));
 const rg=[];for(let i=0;i<=N;i++){const y=.01+(L-.1)*i/N;rg.push([cv(y)+w*.36,y])}for(let i=N;i>=0;i--){const y=.01+(L-.1)*i/N;rg.push([cv(y)+w*.4,y])}blade.add(ext(rg,ridge,t*1.3));
 {const gr=[];for(let i=0;i<=8;i++){const y=.07+(L-.2)*i/8;gr.push([cv(y)+.007,y])}for(let i=8;i>=0;i--){const y=.07+(L-.2)*i/8;gr.push([cv(y)+.013,y])}blade.add(ext(gr,groove,t*1.06))}
 const hm=[];for(let i=0;i<=40;i++){const y=.03+(L-.02)*i/40;hm.push([edge(y)-w*.42-.004*Math.sin(y*85)-.003*Math.sin(y*37),y])}for(let i=40;i>=0;i--){const y=.03+(L-.02)*i/40;hm.push([edge(y)-.0008,y])}blade.add(ext(hm,temper,t*1.04));
 blade.position.x=-w/2;g.add(blade);
 const cyl=(r1,r2,h,m,y,sz)=>{const e=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,18),m);e.position.y=y;e.scale.z=sz||1;g.add(e);return e},bx_=(a,b,c,m,x,y,z,rx,ry,rz)=>{const e=new THREE.Mesh(bg,m);e.scale.set(a,b,c);e.position.set(x,y,z);e.rotation.set(rx||0,ry||0,rz||0);g.add(e);return e};
 bx_(w+.006,.022,t+.009,gold,0,.009,0);bx_(w+.012,.004,t+.012,gold,0,.021,0);cyl(.0305,.0305,.004,gold,-.003,1.1).scale.x=1.4;cyl(.0305,.0305,.004,gold,-.0095,1.1).scale.x=1.4;
 cyl(.054,.054,.006,iron,-.015,1);const rim=new THREE.Mesh(new THREE.TorusGeometry(.054,.0035,8,32),iron);rim.rotation.x=Math.PI/2;rim.position.y=-.015;g.add(rim);const inner=new THREE.Mesh(new THREE.TorusGeometry(.038,.0016,6,32),gold);inner.rotation.x=Math.PI/2;inner.position.y=-.0115;g.add(inner);
 for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;const s=new THREE.Mesh(new THREE.SphereGeometry(.0055,8,6),gold);s.position.set(Math.cos(a)*.044,-.0115,Math.sin(a)*.044);g.add(s)}
 cyl(.0195,.0195,.016,gold,-.027,.8);
 cyl(.0165,.0155,.27,white,-.165,.8);
 for(let i=0;i<11;i++)cyl(.0172,.0172,.011,wrap,-.044-i*.0215,.8);
 for(let i=0;i<10;i++){for(const sd of[1,-1]){bx_(.0032,.03,.0035,wrap,-.0035,-.052-i*.0215,sd*.0142,0,0,.62);bx_(.0032,.03,.0035,wrap,.0035,-.052-i*.0215,sd*.0142,0,0,-.62)}}
 for(const sd of[1,-1]){bx_(.012,.017,.004,gold,0,-.1,sd*.0148);bx_(.012,.017,.004,gold,0,-.176,sd*.0148);bx_(.006,.008,.0045,gold,0,-.1,sd*.0148)}
 cyl(.0188,.0178,.016,gold,-.3,.8);cyl(.0085,.0085,.018,iron,-.3,.8);const kn=new THREE.Mesh(new THREE.SphereGeometry(.007,8,6),red);kn.position.set(0,-.31,.012);g.add(kn);bx_(.006,.05,.004,red,0,-.338,.012,0,0,.1);bx_(.005,.04,.004,red,.004,-.34,.012,0,0,-.12);
 g.visible=false;return g}
var katG=buildKatana();viewRig.add(katG);
const katReady={p:0,x:.172,y:-.108,z:-.62,rx:-1.00,ry:.12,rz:-.62};
const katMotion=[
 katReady,
 {p:.24,x:.31,y:.044,z:-.45,rx:-.83,ry:.39,rz:-1.38},
 {p:.43,x:.08,y:-.078,z:-.77,rx:-1.35,ry:-.12,rz:.26},
 {p:.55,x:-.24,y:-.205,z:-.68,rx:-1.28,ry:-.38,rz:1.26},
 {p:.67,x:-.20,y:-.247,z:-.59,rx:-1.08,ry:-.24,rz:1.03},
 {...katReady,p:1}
];
function katSwing(){kat.t=.5;kat.hit=0}
function katTick(dt){
 if(xrS||ST.nvv){katG.visible=false;return}
 katG.visible=kat.t>0||(MV.draw>.03&&melName()==='Katana');
 if(!katG.visible)return;
 if(kat.t>0){
  kat.t=Math.max(0,kat.t-dt);
  const phase=1-kat.t/.5;
  const end=katMotion.findIndex(p=>p.p>=phase&&p.p>0);
  const start=katMotion[end-1],target=katMotion[end];
  const u=cl((phase-start.p)/(target.p-start.p),0,1);
  const weight=phase>.24&&phase<.55?u:eas(u);
  const move=key=>start[key]+(target[key]-start[key])*weight;
  katG.position.set(move('x'),move('y'),move('z'));
  katG.rotation.set(move('rx'),move('ry'),move('rz'));
 }else{
  const draw=eas(MV.draw),late=1-draw,wave=Math.sin(t0*1.7),stride=Math.sin(bobP)*viewMotion.pace;
  katG.position.set(katReady.x+late*.15+stride*.008,katReady.y-late*.45+wave*.009,katReady.z+late*.12);
  katG.rotation.set(katReady.rx-late*.55+wave*.015,katReady.ry+late*.40,katReady.rz+late*.71+stride*.017);
 }
}
;
/* ######## input.js ######## */
/* ===================== input.js ===================== */
/* ---------- gamepad + WebXR VR: the same actions as keyboard and mouse (see controls.js), full menu navigation with the controller (spatial focus + on-screen keyboard)
   and menus inside the headset (the DOM menus are mirrored onto a panel you point at with the right controller) ---------- */
var usingPad=false,gpEdge={},gpT=0,gpSprint=0,gpTrig=0,vrMode=0,xrS=null,xrRig=null,rigYaw=0,xrCtl=[],xrGunIn=0,xrSnap=0,xrWrist=null,xrWristT=0,xrEye=null,gpHS={},gpPend={};
var QUEST=/OculusBrowser|Quest/i.test(navigator.userAgent||'');
try{vrMode=localStorage.getItem('sd-vr');vrMode=vrMode==null?(QUEST?1:0):+vrMode}catch(e){}
var gpBtn=(g,i)=>!!(g.buttons[i]&&g.buttons[i].pressed),gpVal=(g,i)=>g&&g.buttons[i]?g.buttons[i].value:0,gpDz=(v,d)=>Math.abs(v)<d?0:(v-Math.sign(v)*d)/(1-d);
let gamepadPolicyBlocked=false;
function gpGet(){
 if(gamepadPolicyBlocked)return null;
 let pads;
 try{pads=navigator.getGamepads?.()||[]}
 catch(error){if(error.name==='SecurityError'){gamepadPolicyBlocked=true;return null}throw error}
 if(window.SD_SPLIT){const pad=pads[window.SD_SPLIT.pad];return pad?.connected?pad:null}
 for(const pad of pads)if(pad?.connected&&pad.axes.length>=4)return pad;
 return null;
}
var gpEdgeOf=(k,on)=>{const r=on&&!gpEdge[k];gpEdge[k]=on;return r};
/* tap / hold buttons */
function holdBtn(id,on,dt,tap,hold,thr){thr=thr||.35;const h=gpHS[id]||(gpHS[id]={t:0,d:0,on:0});if(on){if(!h.on){h.on=1;h.t=0;h.d=0}h.t+=dt;if(!h.d&&h.t>=thr){h.d=1;hold&&hold()}}else if(h.on){h.on=0;if(!h.d&&tap)tap()}return h.on&&h.d}
var inMatch=()=>run&&!paused&&!over&&!(typeof fin!='undefined'&&fin);
function pausePad(){if(!run||over)return;paused=1;trig=0;gpTrig=0;gpSprint=0;actAds(0);showPause()}
function resumePad(){paused=0;hidePause();syncMouseCaptureHint();if(xrS||window.SD_SPLIT||usingPad)return;lockPtr()}
var resumeAny=()=>{if(vrMode&&navigator.xr&&!xrS)$('#resume').click();else resumePad()};
/* ---------- shared "both bumpers = field upgrade" logic: single bumper actions fire after a short delay unless the other bumper joins ---------- */
function bumpers(dt,lb,rb,tactical,lethal,field){const e1=gpEdgeOf('bl',lb),e2=gpEdgeOf('br',rb);if((e1||e2)&&lb&&rb){field();gpPend.l=gpPend.r=0;gpPend.combo=1}else{if(e1)gpPend.l=.09;if(e2)gpPend.r=.09}
 if(!lb&&!rb)gpPend.combo=0;for(const k of['l','r'])if(gpPend[k]>0){gpPend[k]-=dt;if(gpPend[k]<=0&&!gpPend.combo)(k=='l'?tactical:lethal)()}}
/* ---------- controller in a match ---------- */
function padPlay(g,dt){const lx=gpDz(g.axes[0],.2),ly=gpDz(g.axes[1],.2),rx=gpDz(g.axes[2],.14),ry=gpDz(g.axes[3],.14);
 key.KeyA=lx<-.2;key.KeyD=lx>.2;key.KeyW=ly<-.2;key.KeyS=ly>.2;if(key.KeyS)ST.auto=0;
 {const l3=gpBtn(g,10);if(gpEdgeOf('l3',l3)){if(ST.ads>.4)actSteady();else{if(t0-ST.lastShift<.32&&ST.tacCd<=0)ST.tac=4;ST.lastShift=t0}}gpSprint=(l3&&ST.ads<=.4)?1:0}key.ShiftLeft=!!gpSprint;
 const cv=v=>Math.sign(v)*Math.pow(Math.abs(v),1.7);yaw-=cv(rx)*dt*3.4*sens*fr;pitch=cl(pitch-cv(ry)*dt*2.5*sens*fr,-1.45,1.45);
 const dw=cw()&&cw().dual&&!MV.eq,lt0=gpVal(g,6)>.4,lt=dw?false:lt0;DS.L=dw&&lt0;DS.R=dw&&gpVal(g,7)>.35;key.PadAim=lt;syncArenaAim();const rt=skFireTrigger(dw?(DS.L||DS.R):gpVal(g,7)>.35);if(rt&&!gpTrig){gpTrig=1;trig=1;fresh=1}else if(!rt&&gpTrig){gpTrig=0;trig=0}
 key.Space=gpBtn(g,0);if(gpEdgeOf('a',key.Space))actJumpPress();
 holdBtn('b',gpBtn(g,1),dt,actCrouch,actProne,.4);
 const xh=holdBtn('x',gpBtn(g,2),dt,startRel,actInteract,.35);key.KeyF=!!xh;
 holdBtn('y',gpBtn(g,3),dt,actSwapNext,null,.5);
 bumpers(dt,gpBtn(g,4),gpBtn(g,5),actTactical,throwG,actField);
 {const r3=gpBtn(g,11);if(r3&&!PG.r3){if(lt)actMount();else mvDown()}else if(!r3&&PG.r3&&MV.down)mvUp();PG.r3=r3}
 if(gpEdgeOf('du',gpBtn(g,12)))actPing();holdBtn('dd',gpBtn(g,13),dt,actInv,actNV,.5);if(gpEdgeOf('dl',gpBtn(g,14)))actFireMode();if(gpEdgeOf('dr',gpBtn(g,15)))useStreak(0);
 holdBtn('v',gpBtn(g,8),dt,actMap,()=>actSb(1),.3);if(!gpBtn(g,8)&&ST.sbOn&&gpHS.v&&!gpHS.v.on)actSb(0);
 if(gpEdgeOf('st',gpBtn(g,9)))pausePad()}
/* ---------- menus with the controller: spatial focus, A press, B back, left/right changes drop-downs and sliders ---------- */
var vis=e=>e.getClientRects().length>0&&e.getBoundingClientRect().width>1;
function menuBox(){return['#osk','#mods-panel[open]','#game-party[open]','#dev','#pause','#end','#fin:not(.blk)[data-sd-ui-replaced] .sd-ui-surface','#fin.s-board:not(.blk) #fbd','#home','#menu'].map(s=>document.querySelector(s)).find(c=>c&&vis(c)&&getComputedStyle(c).display!='none')}
function clickables(box){
 const scope=box.id==='menu'?['.menu-header','#menu .pn.on','#menu > .sd-ui-surface'].map($).filter(Boolean):[box];
 return scope.flatMap(node=>[...node.querySelectorAll('button,select,input,textarea,a[href],summary,[role="button"]')]
  .filter(e=>!e.matches(':disabled')&&!e.closest('[hidden]')&&vis(e)));
}
function spatial(els,cur,dx,dy){const r=cur.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let best=null,bs=1e9;for(const e of els){if(e===cur)continue;const q=e.getBoundingClientRect(),vx=q.left+q.width/2-cx,vy=q.top+q.height/2-cy,along=vx*dx+vy*dy;if(along<=2)continue;const s=along+Math.abs(vx*dy-vy*dx)*2.2;if(s<bs){bs=s;best=e}}return best}
function menuAct(el,back){const t=el.tagName;if(t=='SELECT'){el.selectedIndex=(el.selectedIndex+(back?el.options.length-1:1))%el.options.length;el.dispatchEvent(new Event('change',{bubbles:true}))}else if(t=='INPUT'&&el.type=='range'){}else if((t=='INPUT'&&el.type!='checkbox'&&el.type!='range')||t=='TEXTAREA'&&!el.readOnly)openOSK(el);else if(el.id=='resume')resumeAny();else el.click()}
let splitMenuFocus=null;
if(window.SD_SPLIT)addEventListener('focusin',event=>{
 splitMenuFocus?.removeAttribute('data-split-focus');splitMenuFocus=event.target;
 splitMenuFocus.setAttribute('data-split-focus','');
});
function menuNav(g,dt){
 const skipPressed=gpEdgeOf('fin-skip',gpBtn(g,9));
 if(fin){
  if(skipPressed&&skipPodium())return;
  if(fs==='pod'){
   for(let i=0;i<4;i++)if(gpEdgeOf('fe'+i,gpBtn(g,i)))myEmote(i);
   return;
  }
  if(fs!=='board')return;
 }
 const box=menuBox();if(!box)return;
 const OK=PG.type=='ns'?1:0,BK=PG.type=='ns'?0:1;/* Nintendo layout: the right-hand button (A) confirms, the bottom one (B) goes back */
 const up=gpBtn(g,12)||g.axes[1]<-.6,dn=gpBtn(g,13)||g.axes[1]>.6,lf=gpBtn(g,14)||g.axes[0]<-.6,rt=gpBtn(g,15)||g.axes[0]>.6;
 const enabled=el=>el&&box.contains(el)&&el!==box&&!el.disabled&&!el.closest('[hidden]')&&vis(el);
 const focused=enabled(document.activeElement)?document.activeElement:splitMenuFocus;
 let cur=enabled(focused)?focused:null;
 const els=!cur||up||dn||lf||rt?clickables(box):[cur];
 if(!els.length)return;
 if(!cur){cur=els.find(e=>e.matches('#resume,[data-initial-focus],#zdeploy'))||els[0];cur.focus()}gpT-=dt;
 if(!(up||dn||lf||rt)){gpT=0;PG.rep=0}
 if((up||dn||lf||rt)&&gpT<=0){PG.rep=(PG.rep||0)+1;gpT=PG.rep>5?.06:.2;const isSel=cur.tagName=='SELECT',isRng=cur.type=='range';
  if((lf||rt)&&(isSel||isRng)){if(isSel){cur.selectedIndex=cl(cur.selectedIndex+(rt?1:-1),0,cur.options.length-1);cur.dispatchEvent(new Event('change',{bubbles:true}))}else{const s=(+cur.step||1)*(PG.rep>5?3:1);cur.value=+cur.value+(rt?s:-s);cur.dispatchEvent(new Event('input',{bubbles:true}));cur.dispatchEvent(new Event('change',{bubbles:true}))}}
  else{let n=spatial(els,cur,lf?-1:rt?1:0,up?-1:dn?1:0);
   /* nothing lies in that direction: fall back to the next or previous control in page order, so nothing is ever out of reach */
   if(!n){const i=els.indexOf(cur);n=els[(i+((dn||rt)?1:-1)+els.length)%els.length]}
   if(n){n.focus();n.scrollIntoView({block:'nearest',inline:'nearest'})}}}
 /* LB / RB: previous / next loadout slot, or previous / next main menu tab */
 {const lb=gpEdgeOf('mlb',gpBtn(g,4)),rb=gpEdgeOf('mrb',gpBtn(g,5));if((lb||rb)&&box.id!='osk'){const tabs=[...box.querySelectorAll('.lo-tabs .lt')].filter(vis),nav=box.id=='menu'?[...document.querySelectorAll('#nav button')].filter(b=>vis(b)&&b.id!='back'):[],list=tabs.length?tabs:nav;
   if(list.length){let i=list.findIndex(b=>b.classList.contains('on')||b.classList.contains('act')||b.classList.contains('sel'));if(i<0)i=list.indexOf(document.activeElement);if(i<0)i=PG.tabI||0;i=(i+(rb?1:-1)+list.length)%list.length;PG.tabI=i;list[i].click();if(!tabs.length&&vis(list[i]))list[i].focus()}}}
 if(box.id=='osk'){const k=c=>{const b=box.querySelector('[data-k="'+c+'"]');b&&b.click()};if(gpEdgeOf('ox',gpBtn(g,2)))k('⌫');if(gpEdgeOf('oy',gpBtn(g,3)))k(' ');if(gpEdgeOf('os',gpBtn(g,9)))k('OK')}
 if(gpEdgeOf('a',gpBtn(g,OK)))menuAct(document.activeElement&&els.includes(document.activeElement)?document.activeElement:cur);
 if(gpEdgeOf('b',gpBtn(g,BK))){if(box.id=='osk')closeOSK();else if(box.id==='game-party'||box.id==='mods-panel')box.close();else if(box.id=='pause')resumeAny();else if(box.id==='menu')menuBack();else{const t=$('#tomenu');if(t&&vis(t))t.click()}}
 if(gpEdgeOf('st',gpBtn(g,9))&&box.id=='pause')resumeAny()}
/* ---------- on-screen keyboard (used by controller and VR for the name and match code boxes) ---------- */
var oskT=null;
function openOSK(inp){const o=$('#osk');if(!o.dataset.b){o.dataset.b=1;const rows=['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM'];o.innerHTML=rows.map(r=>'<div class="r">'+[...r].map(c=>`<button data-k="${c}">${c}</button>`).join('')+'</div>').join('')+'<div class="r"><button data-k="-">-</button><button data-k=" " style="min-width:200px">space</button><button data-k="⌫">⌫</button><button data-k="OK" style="min-width:90px">Done</button></div>';
  o.onclick=e=>{const b=e.target.closest('button');if(!b||!oskT)return;const k=b.dataset.k;if(k=='OK')return closeOSK();let v=oskT.value;if(k=='⌫')v=v.slice(0,-1);else if(!oskT.maxLength||oskT.maxLength<0||v.length<oskT.maxLength)v+=(oskT.matches('#party-join-code')?k:(v.length?k.toLowerCase():k));oskT.value=v;oskT.dispatchEvent(new Event('input',{bubbles:true}));oskT.dispatchEvent(new Event('change',{bubbles:true}))}}
 const dialog=inp.closest('dialog[open]');if(dialog)dialog.append(o);
 oskT=inp;o.style.display='block';const f=o.querySelector('button');f&&f.focus()}
function closeOSK(){const o=$('#osk');o.style.display='none';if(o.parentElement!==document.body)document.body.append(o);if(oskT&&vis(oskT))oskT.focus({preventScroll:true});oskT=null}
function inputTick(dt){if(document.hidden||run&&jupiterIntroActive())return;if(SK.tablet){skTabletPad(dt);return}if(xrS){vrPre(dt);return}
 const g=gpGet();if(!g){
  key.PadAim=false;
  if(window.SD_SPLIT){
   for(const k of ['KeyW','KeyA','KeyS','KeyD','ShiftLeft','Space','KeyF'])key[k]=false;
   gpTrig=trig=0;if(ST.adsIn)actAds(0);
  }else if(usingPad&&gpTrig){gpTrig=0;trig=0}
  return;
 }
 const any=g.buttons.some(b=>b.pressed)||g.axes.some(a=>Math.abs(a)>.5);
 PG.sync(g,any);if(window.SD_SPLIT&&!usingPad)PG.setOn(true);
 if(!usingPad){key.PadAim=false;return}if(inMatch())padPlay(g,dt);else{key.PadAim=false;if(gpTrig){gpTrig=0;trig=0}if(ST.adsIn)actAds(0);menuNav(g,dt)}}
addEventListener('gamepadconnected',e=>{if(!window.SD_SPLIT||e.gamepad.index===window.SD_SPLIT.pad)PG.sync(e.gamepad,true)});
addEventListener('gamepaddisconnected',()=>{
 if(gpGet())return;
 if(usingPad)releaseArenaInput();
 PG.setOn(false);
});

function releaseArenaInput(){
 for(const code in key)key[code]=false;
 trig=fresh=gpTrig=gpSprint=0;
 gpHS={};gpPend={};
 if(typeof DS!=='undefined')DS.L=DS.R=false;
 if(typeof MV!=='undefined')MV.down=0;
 ST.auto=ST.walk=0;
 actAds(0);
 if(ST.sbOn)actSb(0);
 clearTouchContacts();
}
addEventListener('blur',()=>{releaseTacticalKey();releaseArenaInput()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseTacticalKey();releaseArenaInput()}});
/* ---------------- VR ---------------- */
if(R.xr)xrCtl=[0,1].map(i=>{const c=R.xr.getController(i);c.addEventListener('connected',e=>{c.userData.hand=e.data.handedness;c.userData.gp=e.data.gamepad});c.addEventListener('disconnected',()=>{c.userData.hand=null;c.userData.gp=null});return c});
var vrHand=h=>xrCtl.find(c=>c.userData.hand==h)||null;
function vrPanel(){const c=document.createElement('canvas');c.width=256;c.height=160;const t=new THREE.CanvasTexture(c),m=new THREE.Mesh(new THREE.PlaneGeometry(.16,.1),new THREE.MeshBasicMaterial({map:t,transparent:true,depthTest:false}));m.renderOrder=999;m.position.set(0,.03,.08);m.rotation.x=-1.1;return{m,c,g:c.getContext('2d'),t}}
/* menu panel: a big canvas that mirrors whatever DOM menu is showing; the right controller is a laser pointer */
var vm=null,vmT=0,vmHover=null,vmLatch=null;
function vrMenuInit(){const cv=document.createElement('canvas');cv.width=1280;cv.height=Math.round(1280*innerHeight/innerWidth);const tex=new THREE.CanvasTexture(cv),w=2.0,h=w*innerHeight/innerWidth,mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide,depthTest:false}));mesh.renderOrder=900;
 const dot=new THREE.Mesh(new THREE.SphereGeometry(.012,8,8),new THREE.MeshBasicMaterial({color:0x62e0f0,depthTest:false}));dot.renderOrder=999;const ray=new THREE.Mesh(new THREE.CylinderGeometry(.002,.002,1,6),new THREE.MeshBasicMaterial({color:0x62e0f0,depthTest:false}));ray.renderOrder=999;
 vm={cv,c:cv.getContext('2d'),tex,mesh,dot,ray,w,h,ray_:new THREE.Raycaster(),placed:false}}
function vrMenuPlace(){const cam=R.xr.getCamera(C);cam.updateMatrixWorld(true);const p=new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld),d=new THREE.Vector3(0,0,-1).transformDirection(cam.matrixWorld);d.y=0;if(d.length()<.1)d.set(0,0,-1);d.normalize();
 /* 1.5 m in front of the eyes, centred on eye height; the plane's front (+z) is turned towards the player */
 vm.mesh.position.set(p.x+d.x*1.5,p.y-.05,p.z+d.z*1.5);vm.mesh.rotation.set(0,Math.atan2(p.x-vm.mesh.position.x,p.z-vm.mesh.position.z),0);vm.mesh.updateMatrixWorld(true);vm.placed=true}
function wrapText(c,t,x,y,mw,lh){const ws=t.split(/\s+/);let l='';for(const w of ws){const n=l?l+' '+w:w;if(c.measureText(n).width>mw&&l){c.fillText(l,x,y);y+=lh;l=w}else l=n}if(l)c.fillText(l,x,y);return y}
function vrMirror(box){const c=vm.c,sc=vm.cv.width/innerWidth;c.clearRect(0,0,vm.cv.width,vm.cv.height);c.fillStyle='rgba(6,14,20,.94)';c.fillRect(0,0,vm.cv.width,vm.cv.height);
 for(const e of[box,...box.querySelectorAll('*')]){if(!vis(e))continue;const r=e.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;const cs=getComputedStyle(e);if(cs.visibility=='hidden'||cs.opacity==0)continue;const x=r.left*sc,y=r.top*sc,w=r.width*sc,h=r.height*sc;
  const bg=cs.backgroundColor;if(bg&&!/rgba?\(0, 0, 0, 0\)|transparent/.test(bg)){c.fillStyle=bg;c.fillRect(x,y,w,h)}
  if(parseFloat(cs.borderTopWidth)>0&&cs.borderTopStyle!='none'){c.strokeStyle=cs.borderTopColor;c.lineWidth=Math.max(1,parseFloat(cs.borderTopWidth)*sc);c.strokeRect(x,y,w,h)}
  if(e===vmHover&&(e.tagName=='BUTTON'||e.onclick||cs.cursor=='pointer'||e.tagName=='SELECT'||e.tagName=='INPUT')){c.strokeStyle='#62e0f0';c.lineWidth=3;c.strokeRect(x-1,y-1,w+2,h+2)}
  let txt='';if(e.tagName=='SELECT')txt=e.options[e.selectedIndex]?e.options[e.selectedIndex].text:'';else if(e.tagName=='INPUT'&&e.type=='range'){const f=(e.value-e.min)/(e.max-e.min);c.fillStyle='#345';c.fillRect(x,y+h/2-3,w,6);c.fillStyle='#62e0f0';c.fillRect(x,y+h/2-3,w*f,6);c.fillRect(x+w*f-5,y+h/2-9,10,18)}else if(e.tagName=='INPUT'||e.tagName=='TEXTAREA')txt=e.value||e.placeholder;else txt=[...e.childNodes].filter(n=>n.nodeType==3).map(n=>n.textContent.trim()).filter(Boolean).join(' ');
  if(txt){const fs=Math.max(10,parseFloat(cs.fontSize)*sc);c.font=`${cs.fontWeight>=600?'700':'500'} ${fs}px Rajdhani,Teko,sans-serif`;c.fillStyle=cs.color;c.textBaseline='top';if(cs.textTransform=='uppercase')txt=txt.toUpperCase();
   const ctr=cs.textAlign=='center'||e.tagName=='BUTTON'||e.tagName=='SELECT'||(cs.display.includes('flex')&&cs.justifyContent=='center');c.textAlign=ctr?'center':'left';const tx=ctr?x+w/2:x+parseFloat(cs.paddingLeft)*sc;
   if(e.tagName=='BUTTON'||e.tagName=='SELECT'||e.tagName=='INPUT'){c.textBaseline='middle';c.fillText(txt,tx,y+h/2,w)}else wrapText(c,txt,tx,y+parseFloat(cs.paddingTop)*sc,Math.max(20,w-parseFloat(cs.paddingLeft)*sc*2),fs*1.15)}}
 vm.tex.needsUpdate=true}
function vrMenu(dt,gr,gl){const box=menuBox();if(!vm)vrMenuInit();const rh=vrHand('right')||vrHand('left');
 if(!box){if(vm.mesh.parent)vm.mesh.parent.remove(vm.mesh);for(const o of[vm.dot,vm.ray])if(o.parent)o.parent.remove(o);vm.placed=false;return}
 if(!vm.mesh.parent){S.add(vm.mesh);S.add(vm.dot);S.add(vm.ray);vm.placeN=6}
 if(!vm.placed||vm.placeN-->0)vrMenuPlace();vmT-=dt;
 let hit=null;if(rh){xrRig.updateMatrixWorld(true);const m=new THREE.Matrix4().multiplyMatrices(xrRig.matrixWorld,rh.matrix),o=new THREE.Vector3().setFromMatrixPosition(m),d=new THREE.Vector3(0,0,-1).transformDirection(m);vm.ray_.set(o,d);vm.mesh.updateMatrixWorld(true);const h=vm.ray_.intersectObject(vm.mesh)[0];
  vm.ray.position.copy(o).addScaledVector(d,(h?h.distance:3)/2);vm.ray.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d);vm.ray.scale.set(1,h?h.distance:3,1);
  if(h){hit=h;vm.dot.visible=true;vm.dot.position.copy(h.point)}else vm.dot.visible=false}
 let px=-1,py=-1,el=null;if(hit){px=hit.uv.x*innerWidth;py=(1-hit.uv.y)*innerHeight;el=document.elementFromPoint(px,py);el=el&&(el.closest('button,select,input,textarea,label,[onclick]')||(getComputedStyle(el).cursor=='pointer'?el:el.closest('*')))}
 if(el!==vmHover){vmHover=el;vmT=0}
 const trg=gpVal(gr,0)>.5||gpVal(gl,0)>.5,grip=gpVal(gr,1)>.5;
 if(gpEdgeOf('vmt',trg)&&el&&box.contains(el)){if(el.tagName=='INPUT'&&el.type=='range'){const r=el.getBoundingClientRect(),f=cl((px-r.left)/r.width,0,1),s=+el.step||1;el.value=Math.round((+el.min+(el.max-el.min)*f)/s)*s;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}else menuAct(el,false)}
 if(gpEdgeOf('vmg',grip)&&el&&el.tagName=='SELECT')menuAct(el,true);
 const sy=gr?gpDz(gr.axes[3]||0,.25):0;if(sy){let s=el;while(s&&s!==document.body){if(s.scrollHeight>s.clientHeight+4&&/auto|scroll/.test(getComputedStyle(s).overflowY)){s.scrollTop+=sy*500*dt;break}s=s.parentElement}}
 if(gpEdgeOf('vmb',b4(gl,5)||b4(gr,5))){if(box.id=='osk')closeOSK();else if(box.id=='pause')resumeAny();else{const b=$('#back');if(b&&vis(b))b.click()}}
 if(vmT<=0){vmT=.25;vrMirror(box)}}
var b4=(g,i)=>!!(g&&g.buttons[i]&&g.buttons[i].pressed);
function vrMenuClear(){if(vm){for(const o of[vm.mesh,vm.dot,vm.ray])if(o&&o.parent)o.parent.remove(o);vm.placed=false;vmHover=null}}
function vrStart(){vrMenuClear();xrRig=xrRig||(()=>{const r=new THREE.Group();S.add(r);return r})();S.remove(C);xrRig.add(C);rigYaw=yaw;for(const c of xrCtl)xrRig.add(c);xrGunIn=0;xrSnap=0;sun.castShadow=false;xrWrist=vrPanel();vmLatch=null;R.setAnimationLoop(gameFrame)}
function vrEnd(){R.setAnimationLoop(null);xrS=null;if(xrRig){xrRig.remove(C);S.add(C);for(const c of xrCtl)xrRig.remove(c);if(vm){for(const o of[vm.mesh,vm.dot,vm.ray])if(o.parent)o.parent.remove(o);vm.placed=false}}viewRig.add(gun);gun.position.copy(FP_REST);gun.rotation.set(0,0,0);if(xrWrist&&xrWrist.m.parent)xrWrist.m.parent.remove(xrWrist.m);xrWrist=null;sun.castShadow=gfxQ=='high';C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix();trig=0;gpTrig=0;for(const k in key)key[k]=false;if(run&&!over&&!paused)pausePad()}
function vrPre(dt){const rh=vrHand('right'),lh=vrHand('left'),gr=rh&&rh.userData.gp,gl=lh&&lh.userData.gp;
 if(!inMatch()){ /* menus, pause, podium: the rig floats at the camera the menu uses, controllers become a laser pointer */
  for(const k in key)key[k]=false;trig=0;gpTrig=0;actAds(0);const _fin=typeof fin!='undefined'&&fin,_kind=_fin?2:run?1:0;
  /* main menu: stand still at a fixed aerial spot facing the arena (the desktop menu camera orbits, which in VR made the player drift away from the menu panel); podium: follow the podium camera; pause: stay where the match was */
  if(!vmLatch||_fin||vmLatch.k!==_kind){if(_kind==0){const r=H*.75;vmLatch=new THREE.Vector3(Math.cos(ma)*r,Math.max(0,11-1.6),Math.sin(ma)*r);vmLatch.face=Math.atan2(vmLatch.x,vmLatch.z)}else{vmLatch=C.position.clone();vmLatch.y=Math.max(0,vmLatch.y-1.6);vmLatch.face=null}vmLatch.k=_kind;if(vm)vm.placed=false}
  xrRig.position.copy(vmLatch);xrRig.rotation.y=_fin?0:(vmLatch.face!=null?vmLatch.face:rigYaw);vrMenu(dt,gr,gl);return}
 if(vm&&vm.mesh.parent){vm.mesh.parent.remove(vm.mesh);vm.dot.parent&&vm.dot.parent.remove(vm.dot);vm.ray.parent&&vm.ray.parent.remove(vm.ray);vm.placed=false}vmLatch=null;
 xrRig.position.set(P.x,P.y||0,P.z);xrRig.rotation.y=rigYaw;xrRig.updateMatrixWorld(true);
 if(rh){const m=new THREE.Matrix4().multiplyMatrices(xrRig.matrixWorld,rh.matrix),d=new THREE.Vector3(0,0,-1).transformDirection(m);yaw=Math.atan2(-d.x,-d.z);pitch=cl(Math.asin(Math.max(-1,Math.min(1,d.y))),-1.45,1.45)}
 const lx=gl?gpDz(gl.axes[2]||0,.25):0,ly=gl?gpDz(gl.axes[3]||0,.25):0;key.KeyA=lx<-.2;key.KeyD=lx>.2;key.KeyW=ly<-.2;key.KeyS=ly>.2;if(key.KeyS)ST.auto=0;
 {const lsc=!!gl&&!!b4(gl,3);if(gpEdgeOf('lsc',lsc)){if(t0-ST.lastShift<.32&&ST.tacCd<=0)ST.tac=4;ST.lastShift=t0}gpSprint=lsc?1:0}key.ShiftLeft=!!gpSprint;
 const tx=gr?gr.axes[2]||0:0,ty=gr?gr.axes[3]||0:0;if(Math.abs(tx)>.7){if(!xrSnap){rigYaw-=Math.sign(tx)*Math.PI/6;xrSnap=1}}else xrSnap=0;
 if(gpEdgeOf('vru',ty<-.8))actPing();if(gpEdgeOf('vrd',ty>.8))actFireMode();
 const rt=skFireTrigger(gpVal(gr,0)>.4);if(rt&&!gpTrig){gpTrig=1;trig=1;fresh=1}else if(!rt&&gpTrig){gpTrig=0;trig=0}
 key.Space=b4(gr,4);if(gpEdgeOf('va',key.Space))actJumpPress();
 holdBtn('vb',b4(gr,5),dt,actSwapNext,null,.5);holdBtn('vx',b4(gl,4),dt,actCrouch,actProne,.4);
 const rg=gpVal(gr,1)>.6,lg=gpVal(gl,1)>.6,xh=holdBtn('vrg',rg&&!lg,dt,startRel,actInteract,.35);key.KeyF=!!xh;if(gpEdgeOf('vfld',rg&&lg))actField();else if(lg&&!rg)if(gpEdgeOf('vlg',lg))actTactical();
 if(gpEdgeOf('vlt',gpVal(gl,0)>.5))throwG();if(gpEdgeOf('vrs',b4(gr,3)))melee();
 if(gpEdgeOf('vy',b4(gl,5)))pausePad()}
/* after the game has updated: put the gun in the right hand, hide the camera-attached arms, draw the wrist HUD */
function vrAfter(){if(xrS&&xrEye)C.position.copy(xrEye)}
function vrOrg(){if(!xrS||!inMatch())return null;const rh=vrHand('right');if(!rh||!xrRig)return null;xrRig.updateMatrixWorld(true);const m=new THREE.Matrix4().multiplyMatrices(xrRig.matrixWorld,rh.matrix),p=new THREE.Vector3().setFromMatrixPosition(m);return p.add(aimDir().multiplyScalar(.12))}
function vrPost(dt){if(!xrS)return;xrEye=C.position.clone();if(SK.tablet){gun.visible=false;hideFP();return}const rh=vrHand('right'),lh=vrHand('left');
 if(rh&&!xrGunIn){rh.add(gun);xrGunIn=1}else if(rh&&gun.parent!==rh)rh.add(gun);
 if(rh){const _w=cw(),_A=_w&&typeof curAnch=='function'?curAnch(_w.k):null;/* the weapon's right-hand grip point sits exactly on the controller */if(_A&&_A.r)gun.position.set(-_A.r[0],-_A.r[1],-_A.r[2]);else gun.position.set(0,-.025,-.06);gun.rotation.set(0,0,0);gun.visible=inMatch()}
 if(typeof fpArm!='undefined')for(const a of[fpArm.r,fpArm.l])a.up.visible=a.fo.visible=false;
 if(lh&&xrWrist&&inMatch()){if(xrWrist.m.parent!==lh)lh.add(xrWrist.m);xrWristT-=dt;if(xrWristT<=0){xrWristT=.2;const g=xrWrist.g;g.clearRect(0,0,256,160);g.fillStyle='rgba(8,18,24,.78)';g.fillRect(0,0,256,160);g.fillStyle='#fff';g.font='bold 34px sans-serif';g.fillText($('#am').textContent||'',12,44);
   const bar=(y,col,el)=>{g.fillStyle='rgba(255,255,255,.15)';g.fillRect(12,y,232,14);g.fillStyle=col;g.fillRect(12,y,232*Math.max(0,Math.min(1,parseFloat(el.style.width)/100||0)),14)};bar(62,'#62e0f0',$('#sh'));bar(84,'#6bd66b',$('#hp'));
   g.font='24px sans-serif';g.fillStyle='#ffd27a';
   g.fillText(mode=='Zombies'?('Round '+($('#zr').textContent||'')+'   '+($('#zpt').textContent||'')):('Kills '+kills),12,128);
   xrWrist.t.needsUpdate=true}}
 else if(xrWrist&&xrWrist.m.parent)xrWrist.m.parent.remove(xrWrist.m)}
function enterVR(){if(!navigator.xr)return false;navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']}).then(s=>{xrS=s;s.addEventListener('end',vrEnd);R.xr.enabled=true;R.xr.setReferenceSpaceType('local-floor');return R.xr.setSession(s)}).then(()=>{if(xrS)vrStart()}).catch(()=>{xrS=null;if(run)_lockPtr()});return true}
var _lockPtr=lockPtr;
lockPtr=function(){if(window.SD_SPLIT)return _lockPtr();if(xrS){paused=0;hidePause();return}if(vrMode&&navigator.xr&&run&&!over){enterVR();return}_lockPtr()};
/* auto VR: where WebXR exists (Quest browser), the whole site opens in VR. Browsers only allow starting VR from a user gesture, so the very first click / trigger pull anywhere on the page does it
   (and the browser's own "enter VR" offer is registered where supported) */
if(navigator.xr&&navigator.xr.isSessionSupported)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{if(!ok)return;$('#vrL').style.display='';$('#vrm').value=vrMode;$('#vrm').onchange=e=>{vrMode=+e.target.value;try{localStorage.setItem('sd-vr',vrMode)}catch(_){}};
 try{if(navigator.xr.offerSession)navigator.xr.offerSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']}).then(s=>{xrS=s;s.addEventListener('end',vrEnd);R.xr.enabled=true;R.xr.setReferenceSpaceType('local-floor');return R.xr.setSession(s)}).then(()=>{if(xrS)vrStart()}).catch(()=>{})}catch(e){}
 if(vrMode){const sp=document.createElement('div');sp.id='vrsplash';sp.innerHTML='<b>ENTER VR</b><span>Pull the trigger or click anywhere</span>';document.body.appendChild(sp);const go=()=>{sp.remove();if(!xrS)enterVR()};sp.addEventListener('click',go,{once:true});sp.addEventListener('pointerdown',go,{once:true})}}).catch(()=>{});
;
/* ######## melee.js ######## */
/* ===================== melee.js ===================== */
/* ---------- melee: tap V = quick weaker strike with the weapon in your hands (rifle butt), hold V = draw the melee weapon picked in your loadout and hit much harder.
   Melee weapons: Katana (two hands on the base of the grip, long reach, cuts up to 3 enemies) and Fists (fast, two punches alternating).
   Also builds the first-person arms: sleeves in the colour of the player character, cuff, gloved hand with palm, knuckle plate, four curled fingers and a thumb. ---------- */
var MEL={Katana:{n:'Katana',d:100,reach:3.1,cnt:3,cd:.55,zf:1,desc:'Two-handed blade. Long reach, can hit several enemies, very high damage when drawn.'},
 Fists:{n:'Fists',d:72,reach:2.4,cnt:1,cd:.4,zf:.55,desc:'Fast alternating punches. Short reach, but the quickest melee.'},
 'Nitrogen Fists':{n:'Nitrogen Fists',d:96,reach:2.8,cnt:2,cd:.36,zf:.85,desc:'Rocket-assisted gauntlets. Every strike is a thruster-driven forward slash that hits two enemies and gets louder and faster the longer you keep swinging.'}};
var MV={down:0,h:0,f:0,draw:0,hold:0,eq:0,flair:0},MB={t:0,d:.34},FI={t:0,side:0,d:.3};
var melName=()=>zomOn()?zMelKey():(MEL[L.me]?L.me:'Katana');
function mvReset(){MV.down=MV.h=MV.f=MV.hold=MV.eq=MV.flair=0;MV.draw=0;MB.t=0;FI.t=0}
/* V: tap = quick strike with the weapon in your hands (or put the melee weapon away if it is out), hold = whip the melee weapon out; it then stays in your hands like any weapon and the fire button swings it */
function mvDown(){if(sdGameRuntime?.drivingOnly()||!run||paused||over||P.dead)return;MV.down=1;MV.h=0;MV.f=0}
function mvUp(){if(MV.down&&!MV.f){if(MV.eq)MV.eq=0;else if(zomOn())zQuickMelee();else rifleBash()}MV.down=0}
function meleeDraw(){MV.eq=1;MV.flair=.6;noise(.14,2600,.22);beep(1500,.06,'triangle',.05);if(typeof haptic=='function')haptic(.4,90,.5,'right')}
/* damage a cone in front of the player. Returns true when something was hit */
function meleeHit(dmg,reach,cnt,zf,cone){const f=V(-Math.sin(yaw),0,-Math.cos(yaw));let hit=0;
 const list=bots.filter(b=>b.al&&!ally(b)).map(b=>{const dx=b.x-P.x,dz=b.z-P.z,D=Math.hypot(dx,dz);return{b,D,dt:D>0?(dx*f.x+dz*f.z)/D:1}}).filter(o=>o.D<reach&&o.dt>cone&&Math.abs((o.b.y||0)-(P.y||0))<2.2).sort((a,b)=>a.D-b.D);
 for(const o of list){if(hit>=cnt)break;const b=o.b,wk=mode=='Zombies'?zMeleeDmg(b,zf):dmg;hitBot(b,wk,0);beep(1400,.06,'square',.05);if(typeof burst=='function')burst(V(b.x,1.2,b.z),8,0xaa2222,4,.4,.1);hit++}
 return hit}
function meleeLunge(f,s){mv(P,f.x*s,f.z*s,.45)}
/* hold V (and RS click / touch button / VR): the selected melee weapon, strong */
melee=function(){if(sdGameRuntime?.drivingOnly()||t0<mn||P.dead)return;const m=zomOn()?zMeleeStats(MEL[melName()]):MEL[melName()];mn=t0+m.cd;src='Melee';srcK='';noise(.12,2200,.25);const f=V(-Math.sin(yaw),0,-Math.cos(yaw));
 const nitro=melName()=='Nitrogen Fists';if(melName()=='Fists'||nitro){FI.d=nitro?.27:.3;FI.t=FI.d;FI.side^=1}else if(typeof katSwing=='function')katSwing();
 if(nitro)nfStrike();
 const n=meleeHit(m.d,m.reach,m.cnt,m.zf,.2);if(n){kick=Math.max(kick,nitro?.046:.028);shake=Math.max(shake,nitro?.42:.27)};meleeLunge(f,nitro?.6:.35);if(nitro&&n)nfImpact(f,n)};
/* tap V: butt-stroke with the weapon in your hands, about a third of the damage */
function rifleBash(){if(t0<mn||P.dead||rel>0)return;mn=t0+.42;src='Melee';srcK='';MB.t=MB.d;noise(.08,1800,.2);const f=V(-Math.sin(yaw),0,-Math.cos(yaw));
 const n=meleeHit(40,2.3,1,.3,.35);if(n){kick=Math.max(kick,.034);shake=Math.max(shake,.31)};meleeLunge(f,.2)}
function meleeTick(dt){if(MB.t>0)MB.t-=dt;if(FI.t>0)FI.t-=dt;if(MV.flair>0)MV.flair-=dt;
 if(MV.down){MV.h+=dt;if(!MV.f&&MV.h>=.2){MV.f=1;if(!MV.eq)meleeDraw()}}
 if(P.dead||paused||over){MV.down=0;MV.eq=0}
 if(MV.eq){ST.adsIn=0;if(combatTrigger()&&!P.dead&&t0>=mn)melee()}
 MV.hold=MV.eq;MV.draw+=((MV.eq?1:0)-MV.draw)*Math.min(1,dt*(MV.eq?11:9));if(MV.draw<.01)MV.draw=0}
var meleeOut=()=>MV.draw>.03||kat.t>0||FI.t>0;
/* weapon strike offsets used by the camera-held gun (see upd) */
function strikeCurve(phase){
 const drive=eas(cl((phase-.12)/.23,0,1)),recovery=eas(cl((phase-.37)/.63,0,1));
 const coil=Math.sin(Math.PI*cl(phase/.29,0,1))*(1-drive);
 return drive*(1-recovery)-coil*.24;
}
var bashP=()=>MB.t>0?strikeCurve(1-MB.t/MB.d):0;
var bashZ=()=>-.38*bashP(),bashY=()=>.05*bashP(),bashRot=()=>-.55*bashP();

/* ---------- first-person arms ---------- */
function mkFpHand(side,glove,pad,trigger=false,thread=pad,skin=null){
 const model=new THREE.Group();
 const materials={palm:glove,trim:pad,stitch:thread,finger:skin||glove};
 HV.put(model,'anatomical-glove-'+side+'-'+trigger+'-'+!!skin,operatorGlove(side,trigger,!!skin),materials);
 return model;
}
function mkFpArm(side){
 const up=new THREE.Group(),fo=new THREE.Group(),hand=new THREE.Group(),L1=.6,L2=.56;
 hand.position.y=-L2;fo.add(hand);viewRig.add(up,fo);
 return {up,fo,L1,L2,baseUpper:L1,baseForearm:L2,hand,side,firstPerson:true,kits:new Map(),active:null};
}
function fpEquipOperator(){
 const id=passOperator();
 for(const arm of Object.values(fpArm)){
  if(arm.active?.id===id)continue;
  let kit=arm.kits.get(id);
  if(!kit){
   const M=operatorMaterials(id),upper=new THREE.Group(),fore=new THREE.Group();
   const keyed=id==='keywarden';
   const glove=keyed?new THREE.Group():id==='meridian'?meridianGlove(arm.side,arm.side===1,M):
    mkFpHand(arm.side,M.stitch,M.armor,arm.side===1,M.fabric);
   const segments=[['arm',upper,arm.baseUpper],['forearm',fore,arm.baseForearm]];
   if(keyed)segments.push(['hand',glove,0]);
   for(const [part,target,length] of segments){
    const meshes=HV.put(target,'view-'+id+part+arm.side,operatorViewGear(id,arm.side,part,length),M);
    for(const mesh of meshes)mesh.castShadow=false;
   }
   kit={id,upper,fore,glove};arm.kits.set(id,kit);
  }
  if(arm.active){
   arm.up.remove(arm.active.upper);arm.fo.remove(arm.active.fore);arm.hand.remove(arm.active.glove);
  }
  arm.up.add(kit.upper);arm.fo.add(kit.fore);arm.hand.add(kit.glove);arm.active=kit;
 }
}
fpArm={r:mkFpArm(1),l:mkFpArm(-1)};

/* ---------- arm placement while a melee weapon is out ---------- */
// Keep shoulders behind the view and let the sleeve length match the weapon's IK reach.
function fpSetArmPose(arm,pose){
 if(arm.viewPose===pose&&arm.active.pose===pose)return;
 arm.viewPose=pose;arm.active.pose=pose;
 arm.L1=pose==='sidearm'?.42:pose==='weapon'?.55:arm.baseUpper;
 arm.L2=pose==='sidearm'?.38:pose==='weapon'?.42:arm.baseForearm;
 arm.active.upper.scale.y=arm.L1/arm.baseUpper;
 arm.active.fore.scale.y=arm.L2/arm.baseForearm;
 arm.hand.position.y=-arm.L2;
}
var _fpu=fpUpdate;
fpUpdate=function(dt){
 if(run&&!P.dead&&!over){
  fpEquipOperator();
  const w=cw(),pap=mode==='Zombies'&&zq?.pap&&!zq.pap.mel;
  const pose=pap?'sidearm':meleeOut()||!w?'melee':usesPistolGrip(w,w.k)?'sidearm':'weapon';
  for(const arm of Object.values(fpArm))fpSetArmPose(arm,pose);
  if(pap){
   gun.visible=false;
   for(const arm of Object.values(fpArm)){
    arm.up.visible=arm.fo.visible=true;arm.hand.scale.setScalar(.87);
   }
   poseKnuckleCracks(fpArm.r,fpArm.l,fpShoulder(1),fpShoulder(-1),zq.pap.t,true);
   return;
  }
 }
 if(!meleeOut()||!run||P.dead||over){_fpu(dt);return}
 for(const a of[fpArm.r,fpArm.l])a.up.visible=a.fo.visible=true;const pr=gun.userData.prop;if(pr)pr.visible=false;
 const SR=fpShoulder(1),SL=fpShoulder(-1);
 if(melName()=='Fists'||melName()=='Nitrogen Fists'){const nitro=melName()=='Nitrogen Fists',sw=Math.sin(t0*1.8)*.012,pk=FI.t>0?strikeCurve(cl(1-FI.t/FI.d,0,1)):0,pr_=FI.side?1:0;
  const R=V(.2,-.3+sw,-.5-(pr_?pk*.6:0)),Lh=V(-.2,-.3-sw,-.5-(pr_?0:pk*.6));if(pr_)R.add(V(-.105*pk,.105*pk,0));else Lh.add(V(.105*pk,.105*pk,0));
  if(nitro){/* a rocket-driven diagonal slash: starts low and wide, whips across and forward, hand rising through the strike */const u=FI.t>0?cl(1-FI.t/FI.d,0,1):0,e=1-Math.pow(1-u,2.6),sl=Math.sin(Math.PI*e);if(FI.t>0){const a=pr_?R:Lh,sd=pr_?1:-1;a.set(sd*(.42-.62*e),-.52+.46*e+sl*.06,-.42-.78*sl)}else{R.x+=Math.sin(t0*2.3)*.006;Lh.x-=Math.sin(t0*2.1)*.006}}
  const dr=1-Math.max(MV.draw,FI.t>0?1:0);R.y-=dr*.4;Lh.y-=dr*.4;ik(SR,R,V(.5,-1,.3),fpArm.r);ik(SL,Lh,V(-.5,-1,.3),fpArm.l);return}
 /* katana: right hand at the pommel end of the grip, left hand just under the guard, both following the blade through every swing */
 katG.updateMatrix();const mt=katG.matrix,Rh=V(0,-.235,0).applyMatrix4(mt),Lh=V(0,-.12,0).applyMatrix4(mt);
 const ka=V(0,1,0).transformDirection(mt);gripArm(SR,Rh,V(.5,-1,.35),fpArm.r,ka,1);gripArm(SL,Lh,V(-.5,-1,.35),fpArm.l,ka,-1)};

/* nothing fires, reloads or swaps while the melee weapon is out: reload (R) or a weapon switch puts it away */
{const _sh=shoot;shoot=function(){if(MV.eq)return;_sh.apply(this,arguments)}}
{const _sr=startRel;startRel=function(){if(MV.eq){MV.eq=0;return}_sr.apply(this,arguments)}}
{const _sw=swap;swap=function(){MV.eq=0;_sw.apply(this,arguments)}}
;
/* ######## attach.js ######## */
/* ===================== attach.js ===================== */
/* ---------- attachments that really appear on the weapon: Extended Mag (a longer magazine with a base plate), Compensator (vented muzzle brake), Laser Sight (module on the side with a visible red beam),
   Long Barrel (extended barrel with a sleeve), Fast Hands (rubber wraps on the grip and handguard, a thumb rest), Hollow Point (orange tipped rounds showing in the magazine) and
   Quickdraw Grip (angled foregrip). They are added to whichever model is in use (first person, the loadout and customize previews, other players) and follow the weapon. ---------- */
var ATT_MAT={};
function attM(c,e){const k=c+(e?'e':'');return ATT_MAT[k]||(ATT_MAT[k]=e?new THREE.MeshBasicMaterial({color:c}):new THREE.MeshLambertMaterial({color:c}))}
function attsFor(k){
 if(zomOn())return [];
 if(k==='DS'&&L.p==='SMG'&&L.pa.includes('Dual Wield'))return fittedAttachments(k,passAttachments('SMG',L.pa));
 return passAttachments(k,k===L.p?L.pa:k===L.s?L.sa:[]);
}
/* y of the barrel at the muzzle, measured from the model itself: the mean height of the parts that reach the front */
function attMuzzle(g,dir){
 if(dir===1&&g.userData.mountBounds)return g.userData.mountBounds;
 g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),bb=new THREE.Box3(),tmp=new THREE.Box3(),mm=new THREE.Matrix4(),parts=[];
 /* everything is measured in the weapon's own space (not world space), so it is right in first person, in previews and on other players */
 g.traverse(m=>{if(!m.isMesh||m.userData.att||m.userData.charm||m.userData.nativeScope||m.userData.weld||!m.visible)return;if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();tmp.copy(m.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv,m.matrixWorld));if(!isFinite(tmp.min.x)||!isFinite(tmp.max.x))return;bb.union(tmp);parts.push(tmp.clone())});
 if(bb.isEmpty())bb.set(new THREE.Vector3(-.03,-.1,-.3),new THREE.Vector3(.03,.1,.3));
 const muzzle=dir===1&&(g.userData.barrelExit||g.userData.muzzle);
 if(muzzle)return {tip:muzzle.z,y:muzzle.y,bb,parts};
 const tip=dir>0?bb.max.z:bb.min.z;let sy=0,n=0;for(const p of parts){const ft=dir>0?p.max.z:p.min.z;if(Math.abs(ft-tip)<.045&&(p.max.x-p.min.x)<.12){sy+=(p.min.y+p.max.y)/2;n++}}return{tip,y:n?sy/n:(bb.min.y+bb.max.y)/2,bb,parts}}
const attachmentShapes=new Map();
function attachmentGeometry(key,make){
 if(!attachmentShapes.has(key))attachmentShapes.set(key,make());
 return attachmentShapes.get(key);
}
function attRemove(model){
 delete model.userData.attachmentExit;
 delete model.userData.opticSight;
 delete model.userData.opticSurface;
 const remove=[];
 model.traverse(node=>{if(node.userData.attachmentRoot)remove.push(node);if(node.userData.nativeScope)node.visible=true});
 for(const node of remove)node.parent.remove(node);
}
function attApply(model,k,list,dir=1){
 if(!model)return;
 attRemove(model);
 const parts=fittedAttachments(k,list);
 if(k==='DS'&&model.userData.units){
  for(const unit of model.userData.units)attApply(unit,k,parts,dir);
  return;
 }
 if(!parts.length){if(k==='SN')mountOpticalSurface(model,model,stockSniperOptic);return}
 const bounds=attMuzzle(model,dir),anchors=model.userData.a||{},group=new THREE.Group();
 group.userData.att=group.userData.attachmentRoot=true;
 const dark=attM(0x161d20),body=attM(0x38434b),steel=attM(0x707c82),rubber=attM(0x232526),
  brass=attM(0xb99759),white=attM(0x9da8a2),red=attM(0xff4b43,true),cyan=attM(0x66e9e1,true);
 const glass=ATT_MAT.opticGlass??=new THREE.MeshBasicMaterial({color:0x64a5a7,transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide});
 const mount=(label,parent=group)=>{
  const root=new THREE.Group();root.name=label;root.userData.attachmentLabel=label;parent.add(root);return root;
 };
 let part=group;
 const piece=(geo,material,x,y,z)=>{
  const mesh=new THREE.Mesh(geo,material);mesh.position.set(x,y,z);mesh.userData.att=true;part.add(mesh);return mesh;
 };
 const box=(w,h,l,x,y,z,m=body)=>{
  const mesh=piece(LX.rb(w,h,l,.007),m,x,y,z);mesh.scale.set(w,h,l);return mesh;
 };
 const cyl=(r,l,x,y,z,m=body,sides=16,open=false)=>{
  const mesh=piece(attachmentGeometry('c'+sides+open,()=>new THREE.CylinderGeometry(1,1,1,sides,1,open)),m,x,y,z);
  mesh.scale.set(r,l,r);mesh.rotation.x=Math.PI/2;return mesh;
 };
 const ring=(r,t,x,y,z,m=steel)=>{
  const ratio=Math.round(t/r*100)/100;
  const mesh=piece(attachmentGeometry('r'+ratio,()=>new THREE.TorusGeometry(1,ratio,6,20)),m,x,y,z);
  mesh.scale.setScalar(r);return mesh;
 };
 const lens=(radius,z,y)=>{
  const mesh=piece(attachmentGeometry('lens',()=>new THREE.CircleGeometry(1,24)),glass,0,y,z);
  mesh.scale.setScalar(radius);
 };
 const core=(z)=>{
  const findings=bounds.parts.filter(p=>p.min.z<=z+.008&&p.max.z>=z-.008&&(p.min.x+p.max.x<.14&&p.min.x+p.max.x>-.14));
  return {
   top:findings.length?Math.max(...findings.map(p=>p.max.y)):bounds.y+.037,
   bottom:findings.length?Math.min(...findings.map(p=>p.min.y)):bounds.y-.04,
   width:findings.length?Math.max(...findings.map(p=>Math.max(Math.abs(p.min.x),Math.abs(p.max.x)))):.038
  };
 };
 const fore=anchors.l||[0,bounds.y-.04,bounds.tip-dir*.23],grip=anchors.r||[0,-.07,0],
  mag=anchors.m||[0,-.075,grip[2]],short=opticSidearms.has(k),
  native=model.userData.sight,opticZ=short?(native?.zr??grip[2])+.085:THREE.MathUtils.lerp(grip[2],fore[2],.44);
 const tubeMagazine=['SG','BP'].includes(k);
 let tip=bounds.tip;
 // A barrel extension sits behind anything mounted at the muzzle.
 const order=parts.slice().sort((a,b)=>(a==='Long Barrel'?-1:b==='Long Barrel'?1:0));
 for(const label of order){
  const form=attachmentForm[label];
  if(!form||form.shape==='dual')continue;
  part=mount(label);
  const type=form.shape;
  if(form.slot==='Muzzle'||form.slot==='Barrel'){
   const profile={comp:[.078,.026],suppressor:[.188,.031],brake:[.083,.026],flash:[.074,.023],crown:[.041,.021],long:[.19,.017]}[type];
   const len=profile[0]*(short?.76:1),r=profile[1]*(short?.85:1),y=bounds.y;
   cyl(Math.max(.017,r*.77),.032,0,y,tip+dir*.004,steel);
   if(type==='flash'){
    cyl(r,.025,0,y,tip+dir*.016,body);
    for(let i=0;i<4;i++){
     const a=i*Math.PI/2;
     const fork=box(.014,.012,len*.65,Math.cos(a)*r*.68,y+Math.sin(a)*r*.68,tip+dir*len*.64,body);fork.rotation.z=a;
    }
   }else if(type==='brake'||type==='comp'){
    box(r*2,r*1.64,len,0,y,tip+dir*len/2,body);
    for(let i=0;i<(type==='brake'?3:2);i++)for(const side of [-1,1])
     box(.004,.012,.010,side*r,y+.001,tip+dir*len*(i+1)/4,dark);
    ring(r*.69,.0035,0,y,tip+dir*len,steel);
   }else{
    cyl(r,len,0,y,tip+dir*len/2,type==='long'?steel:body,type==='suppressor'?12:20);
    const bands=type==='suppressor'?[.14,.26,.8,.94]:type==='long'?[.22,.83]:[.25,.78];
    for(const f of bands)cyl(r*1.045,.008,0,y,tip+dir*len*f,dark);
    cyl(r*.77,.003,0,y,tip+dir*(len+.001),dark);
    ring(r*.70,.0025,0,y,tip+dir*(len+.002),steel);
   }
   tip+=dir*len;model.userData.attachmentExit={x:0,y,z:tip};
  }else if(form.slot==='Optics'){
   for(const n of model.children)if(n.userData.nativeScope)n.visible=false;
   const z=opticZ,y=core(z).top-.004,open=type==='reflex'||type==='holo';
   const length={reflex:.084,holo:.117,prism:.125,scout:.172,combat:.207,marksman:.286}[type];
   const r={reflex:.022,holo:.027,prism:.027,scout:.028,combat:.033,marksman:.039}[type];
   const cy=y+r+(open?.018:.028),rear=open?z+length*.20:z-length*.43;
   box((r*1.55)+(open?.024:.013),.015,length*.82,0,y+.007,z,dark);
   box(r*1.80,.009,length*.71,0,y+.016,z,steel);
   for(const side of [-1,1])box(.007,.010,.016,side*r*.82,y+.01,z+length*.20,brass);
   if(open){
    const front=z+length*.20;
    for(const side of [-1,1]){
     box(.007,r*1.67,.038,side*r,cy,front,dark).rotation.z=-side*.13;
     box(.010,.014,length*.91,side*r*.76,y+.019,z,body);
    }
    box(r*2.1,.007,type==='holo'?.047:.011,0,cy+r*.83,front,body);

   }else{
    const center=z+length*.05;
    cyl(r*.77,length*.78,0,cy,center,body,type==='prism'?8:20,true);
    const front=z+length*.49;
    cyl(r,.024,0,cy,rear,dark,20,true);cyl(r,.028,0,cy,front,dark,20,true);
    ring(r*.86,.0035,0,cy,rear-.013,steel);ring(r*.87,.0033,0,cy,front+.015,steel);
    lens(r*.76,front+.017,cy);
    for(const f of [-.21,.24])box(.031,.023,.026,0,y+.023,z+length*f,body);
    box(.022,.018,.022,.012,cy+r,z,steel);
    box(.018,.018,.019,r*.86,cy,z,body);
    if(type==='combat'||type==='marksman')for(let i=0;i<6;i++)cyl(r*.84,.003,0,cy,front-.030-i*.006,steel,20,true);
   }
   model.userData.opticSight={xt:0,yt:cy,zr:open?rear+.014:rear,radius:r*(open?.86:.80),form:open?'window':'round',...form.optic,label};
   mountOpticalSurface(model,part,model.userData.opticSight);
  }else if(form.slot==='Underbarrel'){
   const z=fore[2]+(type==='bipod'?.06:.02),y=Math.max(core(z).bottom,fore[1]-.045);
   box(.046,.011,.092,0,y-.002,z,steel);
   if(type==='bipod'){
    for(const side of [-1,1]){
     const leg=box(.018,.023,.142,side*.026,y-.021,z-.045,body);leg.rotation.y=side*.12;
     box(.024,.025,.035,side*.037,y-.023,z-.111,rubber);
     box(.020,.029,.018,side*.028,y-.019,z+.019,steel);
    }
   }else{
    const h={quick:.078,vertical:.110,angled:.057,stop:.034}[type];
    const angle={quick:-.29,vertical:-.06,angled:.53,stop:.16}[type];
    box(type==='stop'?.041:.034,h,type==='angled'?.073:.043,0,y-h*.49-.004,z,rubber).rotation.x=angle;
    for(let i=0;i<(type==='stop'?1:3);i++)box(.036,.006,.044,0,y-.019-i*h*.22,z-i*angle*.010,body).rotation.x=angle;
    box(.042,.009,.048,0,y-h+.004,z-angle*.016,steel).rotation.x=angle;
   }
  }else if(form.slot==='Magazine'||form.slot==='Ammunition'){
   if(tubeMagazine){
    const z=fore[2]+.025,y=bounds.y-.031;
    cyl(.022,type==='extended'?.107:.031,0,y,z,body);
    cyl(.024,.009,0,y,z+.037,type==='match'?white:type==='armour'?cyan:brass);
    continue;
   }
   const carrier=model.userData.mags?.find(n=>n.isMesh);
   if(carrier){
    // Put the skin on a live magazine mesh so the reload carries it with the original part.
    group.remove(part);carrier.add(part);part.userData.attachmentRoot=true;
    model.updateWorldMatrix(true,false);carrier.updateWorldMatrix(true,false);
    part.matrixAutoUpdate=false;part.matrix.copy(carrier.matrixWorld).invert().multiply(model.matrixWorld);
   }
   const x=mag[0],z=mag[2],width=short?.039:.055,y=mag[1]-(short?.036:.061);
   if(type==='drum'){
    box(width,.054,.054,x,mag[1]-.017,z,steel);
    cyl(.078,.064,x,y-.033,z,dark,24);cyl(.057,.069,x,y-.033,z,body,24);
    ring(.063,.004,x,y-.033,z-.036,steel);
    for(let i=0;i<6;i++)box(.015,.01,.071,x+Math.sin(i*Math.PI/3)*.061,y-.033+Math.cos(i*Math.PI/3)*.061,z,body);
   }else if(type==='extended'||type==='fast'||type==='low'){
    const h=type==='extended'?(short?.076:.110):type==='fast'?.043:.022;
    const front=z+.006,mid=y-h*.33;
    box(width+.008,h,short?.061:.087,x,mid,front,body).rotation.x=.10;
    for(let i=0;i<3&&type==='extended';i++)box(width+.009,.005,.084,x,mid+(i-1)*.022,front,dark);
    box(width+.015,.012,short?.073:.098,x,mid-h*.47,front,type==='fast'?brass:steel);
    if(type==='fast')for(const side of [-1,1])box(.009,.03,.030,x+side*width*.51,mid-.006,front,rubber);
   }else{
    const layer=type==='armour'?cyan:type==='match'?white:brass;
    box(width+.004,.018,.052,x,y-.015,z,steel);
    for(const side of [-1,1])box(.004,.006,.038,x+side*(width*.5+.003),y-.015,z,layer);
   }
  }else if(form.slot==='Grip'){
   const x=grip[0],y=grip[1]-.012,z=grip[2],w=short?.047:.056;
   for(const side of [-1,1]){
    const panel=box(.010,.079,.049,x+side*w*.43,y,z,rubber);panel.rotation.x=.19;
    for(let i=0;i<(type==='stipple'?7:4);i++)box(.011,.004,type==='stipple'?.030:.050,x+side*w*.45,y+(i-2)*.010,z,body);
   }
  }else if(form.slot==='Stock'){
   const z=bounds.bb.min.z-.004,find=core(z+.022),mid=(find.top+find.bottom)/2;
   const h=cl(find.top-find.bottom,.055,.142);
   box(cl(find.width*2+.009,.042,.087),h,.032,0,mid,z,rubber);
   for(let i=0;i<5;i++)box(.055,.003,.034,0,mid+(i-2)*h*.145,z-.002,body);
  }else if(type==='laser'){
   const z=fore[2]-.019,find=core(z),y=cl(fore[1]+.052,find.bottom+.012,find.top-.008),x=-(find.width+.016);
   box(.027,.028,.073,x,y,z,body);
   box(.035,.013,.046,x+.013,y,z,steel);
   cyl(.008,.013,x,y,z+.039,dark);
   cyl(.004,.004,x,y,z+.047,red);
   box(.013,.007,.020,x,y+.016,z+.004,rubber);
  }
 }
 model.add(group);
 if(k==='SN'&&!model.userData.opticSight)mountOpticalSurface(model,model,stockSniperOptic);
}
const opticReticles=new Map();
const opticCoating=new THREE.MeshPhysicalMaterial({
 color:0x79aaaa,roughness:.15,metalness:.38,clearcoat:1,clearcoatRoughness:.12,
 envMapIntensity:.92,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide
});
const opticLensBackground=new THREE.MeshBasicMaterial({color:0x111b1e,side:THREE.DoubleSide});
function opticReticle(style){
 if(opticReticles.has(style))return opticReticles.get(style);
 const canvas=document.createElement('canvas'); canvas.width=canvas.height=384;
 const c=canvas.getContext('2d');c.translate(192,192);
 if(style==='dot'||style==='ring'||style==='chevron'){
  c.fillStyle=c.strokeStyle='#ff5536';c.shadowBlur=9;c.shadowColor='#ff563b';c.lineWidth=2.8;
  if(style==='chevron'){
   c.strokeStyle='#fbb35c';c.beginPath();c.moveTo(-12,7);c.lineTo(0,-6);c.lineTo(12,7);c.stroke();
  }else{
   c.beginPath();c.arc(0,0,style==='dot'?4.6:3.4,0,Math.PI*2);c.fill();
   if(style==='ring'){c.beginPath();c.arc(0,0,33,0,Math.PI*2);c.stroke()}
  }
 }else{
  c.strokeStyle='#171e1b';c.lineWidth=2.1;
  c.beginPath();c.moveTo(-158,0);c.lineTo(158,0);c.moveTo(0,-158);c.lineTo(0,158);c.stroke();
  if(style==='scout'){
   c.lineWidth=5;c.beginPath();
   for(const axis of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    c.moveTo(Math.cos(axis)*92,Math.sin(axis)*92);c.lineTo(Math.cos(axis)*167,Math.sin(axis)*167);
   }c.stroke();
  }else{
   c.fillStyle='#161d1b';
   for(let n=-4;n<=4;n++){
    if(!n)continue;
    const offset=n*13;
    if(style==='mil'){
     for(const coord of [[offset,0],[0,offset]]){c.beginPath();c.arc(coord[0],coord[1],2.45,0,Math.PI*2);c.fill()}
    }else{
     c.fillRect(offset-1,-4,2,8);c.fillRect(-5,offset-1,10,2);
    }
   }
  }
 }
 const map=new THREE.CanvasTexture(canvas);map.encoding=THREE.sRGBEncoding;
 const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 opticReticles.set(style,material);return material;
}
function mountOpticalSurface(model,parent,optic){
 const group=new THREE.Group();group.name='Optical glass';group.userData.att=group.userData.attachmentRoot=true;
 group.position.set(optic.xt,optic.yt,optic.zr-.015);
 const round=optic.form==='round',r=optic.radius,halfHeight=round?r:r*.86;
 const geometry=round?attachmentGeometry('live-optic-round',()=>new THREE.CircleGeometry(1,48)):
  attachmentGeometry('live-optic-pane',()=>new THREE.PlaneGeometry(2,2));
 const layer=material=>{
  const face=new THREE.Mesh(geometry,material);face.rotation.y=Math.PI;face.scale.set(r,halfHeight,1);group.add(face);return face;
 };
 const live=layer(opticLensBackground);live.visible=false;
 const reflection=layer(opticCoating);reflection.position.z=-.0006;reflection.renderOrder=15;
 const reticle=layer(opticReticle(optic.reticle));reticle.position.z=-.0011;reticle.renderOrder=16;
 parent.add(group);
 model.userData.opticSurface={group,live,reticle,halfHeight,optic};
}
const opticFeed={camera:null,target:null,material:null,point:new THREE.Vector3(),distance:0};
function renderOpticFeed(scene,camera){
 const optic=ST.optic,surface=fpG.userData.opticSurface;
 if(!surface)return;
 const isLocal=scene===S&&camera===C&&run&&!R.xr.isPresenting&&!P.dead&&gun.visible;
 surface.live.visible=false;
 surface.group.visible=!(cw()?.k==='SN'&&ST.sniperIrons);
 surface.reticle.visible=isLocal&&surface.group.visible&&ST.ads>.57;
 if(!isLocal||!surface.group.visible||!optic||optic.zoom<=1||ST.ads<.64)return;
 if(!opticFeed.target){
  opticFeed.camera=new THREE.PerspectiveCamera(25,1,C.near,C.far);
  opticFeed.target=new THREE.WebGLRenderTarget(448,448,{depthBuffer:true,stencilBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  opticFeed.material=new THREE.MeshBasicMaterial({map:opticFeed.target.texture,side:THREE.DoubleSide});
 }
 const {target,camera:zoom}=opticFeed;
 surface.group.getWorldPosition(opticFeed.point);
 const center=opticFeed.point.applyMatrix4(C.matrixWorldInverse),depth=-center.z;
 if(depth<=C.near)return;
 const radius=surface.halfHeight*viewRig.scale.y;
 zoom.position.copy(C.position);zoom.quaternion.copy(C.quaternion);zoom.near=Math.max(.02,C.near);zoom.far=C.far;
 zoom.fov=2*Math.atan(radius/(depth*optic.zoom))*180/Math.PI;
 zoom.aspect=surface.optic.radius/surface.halfHeight;zoom.updateProjectionMatrix();
 const previous=R.getRenderTarget(),shadows=R.shadowMap.autoUpdate,rigVisible=viewRig.visible;
 viewRig.visible=false;R.shadowMap.autoUpdate=false;
 // The scope camera shares the player's origin and orientation, so the same
 // solid cover also blocks geometry in the magnified view.
 try{R.setRenderTarget(target);renderWorldColor(S,zoom,C)}
 finally{R.setRenderTarget(previous);R.shadowMap.autoUpdate=shadows;viewRig.visible=rigVisible}
 surface.live.material=opticFeed.material;surface.live.visible=true;
 opticFeed.distance=depth;
 return true;
}
function attFpModel(){return fpG}
function attRefresh(){const w=cw();if(w){const parts=attsFor(w.k);fpG.userData.attachments=parts;attApply(fpG,w.k,parts,1);alignWeaponSight(w)}}
{const _sg=setGun;setGun=function(){_sg.apply(this,arguments);try{attRefresh()}catch(e){}}}
;

/* ---------- Nitrogen Fists: rocket gauntlets with spiked knuckle plates, side thrusters with blue flames, a glowing coolant canister and a swept blade fin. Modelled in hand space (wrist at the origin, fingers towards -y, palm towards +z). ---------- */
function mkNitroFist(side){const g=new THREE.Group(),M=c=>new THREE.MeshLambertMaterial({color:c}),
 B=(w,h,d,x,y,z,m,rx,ry,rz)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.set(rx||0,ry||0,rz||0);g.add(o);return o},
 C=(rt,rb,h,x,y,z,m,rx,rz,seg)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg||14),m);o.position.set(x,y,z);o.rotation.set(rx||0,0,rz||0);g.add(o);return o};
 const tan=M(0x8d805c),tan2=M(0x6c6246),stl=M(0x9aa1a8),stl2=M(0x585e64),dk=M(0x24272b),glow=new THREE.MeshBasicMaterial({color:0x37b8ff}),pale=new THREE.MeshBasicMaterial({color:0xd6f5ff}),glass=new THREE.MeshBasicMaterial({color:0x2a86ff,transparent:true,opacity:.5});
 /* cuff and body */
 C(.064,.072,.075,0,.025,0,tan2,0,0,14);C(.068,.068,.014,0,.065,0,stl2,0,0,14);B(.118,.15,.128,0,-.088,-.004,tan);B(.124,.05,.138,0,-.02,-.004,tan2);B(.1,.1,.03,0,-.07,.066,tan2);B(.09,.14,.014,0,-.08,-.07,stl2);
 for(const sx of[-1,1])for(let i=0;i<3;i++)C(.007,.007,.012,sx*.05,-.04-i*.04,-.074,stl,Math.PI/2,0,8);
 for(let i=0;i<4;i++)B(.12,.006,.131,0,-.045-i*.032,-.004,dk);
 /* knuckle plate with ridges and four glowing spikes */
 B(.136,.062,.146,0,-.18,-.004,stl);B(.142,.014,.152,0,-.15,-.004,stl2);B(.13,.012,.14,0,-.212,-.004,stl2);
 for(let i=0;i<4;i++){const x=(i-1.5)*.032;B(.027,.048,.034,x,-.2,-.034,stl);C(.018,.018,.012,x,-.232,-.034,dk,0,0,8);const sp=new THREE.Mesh(new THREE.ConeGeometry(.0175,.13,6),glow);sp.position.set(x,-.305,-.034);sp.rotation.x=Math.PI;g.add(sp);const tip=new THREE.Mesh(new THREE.ConeGeometry(.007,.04,6),pale);tip.position.set(x,-.38,-.034);tip.rotation.x=Math.PI;g.add(tip)}
 B(.14,.008,.016,0,-.152,-.08,glow);
 /* thrusters */
 const fl=[];for(const sx of[-1,1]){const x=sx*.092;C(.032,.032,.14,x,-.07,-.018,stl);C(.036,.036,.018,x,-.12,-.018,stl2);C(.036,.036,.018,x,-.025,-.018,stl2);C(.034,.034,.03,x,-.072,-.018,dk);C(.04,.026,.055,x,.04,-.018,dk);C(.032,.032,.008,x,.068,-.018,glow);for(let i=0;i<5;i++)B(.012,.004,.02,x+sx*.026,-.12+i*.012,-.018,dk);
  const pv=new THREE.Group();pv.position.set(x,.072,-.018);const outer=new THREE.Mesh(new THREE.ConeGeometry(.031,.22,10),new THREE.MeshBasicMaterial({color:0x2d9bff,transparent:true,opacity:.7,depthWrite:false})),inner=new THREE.Mesh(new THREE.ConeGeometry(.017,.14,8),new THREE.MeshBasicMaterial({color:0xe8fbff,transparent:true,opacity:.95,depthWrite:false}));outer.position.y=.11;inner.position.y=.07;pv.scale.y=.5;pv.add(outer,inner);g.add(pv);fl.push({p:pv,ph:Math.random()*6.28})}
 /* coolant canister on the palm side */
 C(.034,.034,.09,0,-.012,.076,glass,0,0,14);C(.038,.038,.014,0,.036,.076,stl2,0,0,14);C(.038,.038,.014,0,-.06,.076,stl2,0,0,14);const core=new THREE.Mesh(sg,glow);core.scale.setScalar(.022);core.position.set(0,-.012,.076);g.add(core);for(const a of[0,2.1,4.2])B(.006,.092,.006,Math.cos(a)*.036,-.012,.076+Math.sin(a)*.036,stl2);
 /* swept blade fin on the outer side */
 B(.008,.17,.07,side*.098,-.15,.01,stl,0,0,side*.28);B(.008,.07,.05,side*.118,-.245,.01,stl,0,0,side*.5);B(.012,.05,.05,side*.092,-.075,.01,stl2);
 g.userData={fl,core};return g}
var NF={rev:0,last:-9,boost:0,out:0,al:0,idle:null,rt:0};
function nfBus(){ac=ac||new AudioContext();if(!NF.bus){const c=ac.createDynamicsCompressor();c.threshold.value=-24;c.knee.value=12;c.ratio.value=10;c.attack.value=.003;c.release.value=.15;c.connect(PlayerAudio.output(ac));NF.bus=c;const n=ac.sampleRate*1,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;NF.nb=b}return NF.bus}
/* engine: a saw and a square through a rising low-pass with a cylinder-like tremolo, plus an exhaust whoosh; every strike in a chain starts higher and chugs faster */
function nfEngine(rev){try{const bus=nfBus(),t=ac.currentTime,v=vol*.55;if(v<=0)return;const f0=58+rev*14,dur=.3,o=ac.createOscillator(),o2=ac.createOscillator(),lp=ac.createBiquadFilter(),am=ac.createGain(),g=ac.createGain(),lfo=ac.createOscillator(),lg=ac.createGain();
 o.type='sawtooth';o2.type='square';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f0*(2.3+rev*.14),t+dur*.8);o2.frequency.setValueAtTime(f0*.5,t);o2.frequency.exponentialRampToValueAtTime(f0*1.15,t+dur*.8);
 lp.type='lowpass';lp.Q.value=2.2;lp.frequency.setValueAtTime(340,t);lp.frequency.exponentialRampToValueAtTime(1200+rev*170,t+dur*.7);
 am.gain.value=.62;lfo.frequency.value=24+rev*5.5;lg.gain.value=.38;lfo.connect(lg).connect(am.gain);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.07*v,t+.035);g.gain.exponentialRampToValueAtTime(.0001,t+dur+.08);
 o.connect(lp);o2.connect(lp);lp.connect(am).connect(g).connect(bus);for(const x of[o,o2,lfo]){x.start(t);x.stop(t+dur+.1)}
 const s=ac.createBufferSource(),bp=ac.createBiquadFilter(),ng=ac.createGain();s.buffer=NF.nb;bp.type='bandpass';bp.Q.value=.9;bp.frequency.setValueAtTime(450+rev*60,t);bp.frequency.exponentialRampToValueAtTime(2300+rev*220,t+.2);ng.gain.setValueAtTime(.0001,t);ng.gain.exponentialRampToValueAtTime(.05*v,t+.03);ng.gain.exponentialRampToValueAtTime(.0001,t+.26);s.connect(bp).connect(ng).connect(bus);s.start(t,Math.random()*.5);s.stop(t+.3)}catch(e){}}
/* demolishing hit: a sub drop, a gated crunch, two inharmonic metal clanks and a few falling bits of rubble */
function nfHit(n){try{const bus=nfBus(),t=ac.currentTime,v=vol*.55;if(v<=0)return;const sub=ac.createOscillator(),sg_=ac.createGain();sub.type='sine';sub.frequency.setValueAtTime(130,t);sub.frequency.exponentialRampToValueAtTime(36,t+.24);sg_.gain.setValueAtTime(.0001,t);sg_.gain.exponentialRampToValueAtTime(.12*v,t+.012);sg_.gain.exponentialRampToValueAtTime(.0001,t+.28);sub.connect(sg_).connect(bus);sub.start(t);sub.stop(t+.3);
 const s=ac.createBufferSource(),bp=ac.createBiquadFilter(),cg=ac.createGain();s.buffer=NF.nb;bp.type='bandpass';bp.frequency.value=1100;bp.Q.value=.7;cg.gain.setValueAtTime(.0001,t);for(let i=0;i<7;i++){const a=t+i*.022;cg.gain.setValueAtTime(.075*v*(1-i*.11),a);cg.gain.exponentialRampToValueAtTime(.006,a+.016)}cg.gain.exponentialRampToValueAtTime(.0001,t+.2);s.connect(bp).connect(cg).connect(bus);s.start(t,Math.random()*.5);s.stop(t+.22);
 for(const[f,d]of[[412,.12],[689,.09]]){const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=f*(.96+Math.random()*.08);g.gain.setValueAtTime(.03*v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(bus);o.start(t);o.stop(t+d+.02)}
 for(let i=0;i<(n>1?5:3);i++){const a=t+.12+Math.random()*.25,r=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();r.buffer=NF.nb;f.type='highpass';f.frequency.value=2500+Math.random()*2500;g.gain.setValueAtTime(.022*v,a);g.gain.exponentialRampToValueAtTime(.0001,a+.04);r.connect(f).connect(g).connect(bus);r.start(a,Math.random()*.5);r.stop(a+.05)}}catch(e){}}
function nfIdle(on){try{if(on&&!NF.idle&&vol>0){const bus=nfBus(),t=ac.currentTime,o=ac.createOscillator(),lp=ac.createBiquadFilter(),g=ac.createGain(),l=ac.createOscillator(),lg=ac.createGain();o.type='sawtooth';o.frequency.value=47;lp.type='lowpass';lp.frequency.value=170;l.frequency.value=9;lg.gain.value=3;l.connect(lg).connect(o.frequency);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.012*vol,t+.3);o.connect(lp).connect(g).connect(bus);o.start();l.start();NF.idle={o,l,g}}
 else if(!on&&NF.idle){const t=ac.currentTime,i=NF.idle;NF.idle=null;i.g.gain.cancelScheduledValues(t);i.g.gain.setValueAtTime(i.g.gain.value,t);i.g.gain.linearRampToValueAtTime(.0001,t+.2);i.o.stop(t+.25);i.l.stop(t+.25)}}catch(e){}}
function nfStrike(){NF.rev=t0-NF.last>1.4?0:Math.min(6,NF.rev+1);NF.last=t0;NF.boost=1;nfEngine(NF.rev);kick=Math.max(kick,.4)}
function nfImpact(f,n){setTimeout(()=>{nfHit(n);const q=V(P.x+f.x*1.7,1.25,P.z+f.z*1.7);burst(q,22,0x55ccff,9,.5,.1);burst(q,12,0xffffff,12,.35,.07);burst(q,10,0x555a60,6,.8,.2);shake=Math.max(shake,.5);const fl=$('#flash');if(fl){fl.style.transition='none';fl.style.background='rgba(120,200,255,.25)';fl.style.opacity=1;requestAnimationFrame(()=>{fl.style.transition='opacity .25s';fl.style.opacity=0})}if(typeof haptic=='function')haptic(.7,90,.6,'both')},55)}
/* attach the gauntlets to the first-person hands and animate them */
{const gnt={};const _fx=fpUpdate;fpUpdate=function(dt){_fx.apply(this,arguments);try{const on=melName()=='Nitrogen Fists'&&run&&!P.dead&&!over&&MV.draw>.03&&!(typeof SK!='undefined'&&SK.rc);
  for(const[k,a,s]of[['r',fpArm.r,1],['l',fpArm.l,-1]]){if(!a.hand)continue;if(!gnt[k]){gnt[k]=mkNitroFist(s);a.hand.add(gnt[k]);gnt[k].visible=false}const g=gnt[k];g.visible=on;
   for(const ch of a.hand.children)if(ch!==g)ch.visible=!on;
   if(on){const u=g.userData,chain=Math.min(1,NF.rev/5),sp=Math.hypot(P.mx||0,P.mz||0)/7;NF.boost=Math.max(0,NF.boost-dt*3.2);const inten=.5+NF.boost*1.5+chain*.35+sp*.2;
    for(const f of u.fl){const fl=inten*(.78+.28*Math.sin(t0*46+f.ph)+.12*Math.sin(t0*83+f.ph*2));f.p.scale.set(.8+NF.boost*.5,Math.max(.25,fl),.8+NF.boost*.5)}u.core.scale.setScalar(.022+Math.sin(t0*5+(s>0?0:1.5))*.004+NF.boost*.012)}}
  if(on!==!!NF.out){NF.out=on?1:0;if(on&&!paused){NF.rev=0;beep(90,.2,'sawtooth',.03)}}
  if((on&&!paused)!==!!NF.idle)nfIdle(on&&!paused);
  if(on&&FI.t>0&&NF.al<=0){NF.al=.035;const a=FI.side?fpArm.r.hand:fpArm.l.hand;if(a){const p=new THREE.Vector3();a.getWorldPosition(p);burst(p,2,0x59cdff,3,.22,.05)}}NF.al-=dt}catch(e){}}}

/* ===================== pads.js ===================== */
/* ---------- controller prompts: every on-screen button hint shows the buttons printed on YOUR controller (Xbox, PlayStation, Nintendo or Ouya).
   The type is read from the gamepad ID. The same physical buttons do the same jobs on every pad; only the names and symbols change.
   Nintendo pads also swap confirm and back in the menus (the right-hand button confirms), like every Nintendo game. Hints in the HUD, the menus and the help lists all follow. ---------- */
var PG={on:false,type:'xbox',tabI:0,rep:0,r3:false,dirty:1,h0:null,
 L:{xbox:{a:'A',b:'B',x:'X',y:'Y',lb:'LB',rb:'RB',lt:'LT',rt:'RT',view:'View',menu:'Menu',ls:'LS',rs:'RS',name:'Xbox'},
  ps:{a:'✕',b:'○',x:'□',y:'△',lb:'L1',rb:'R1',lt:'L2',rt:'R2',view:'Create',menu:'Options',ls:'L3',rs:'R3',name:'PlayStation'},
  ns:{a:'B',b:'A',x:'Y',y:'X',lb:'L',rb:'R',lt:'ZL',rt:'ZR',view:'−',menu:'+',ls:'L-Stick',rs:'R-Stick',name:'Nintendo'},
  ouya:{a:'O',b:'A',x:'U',y:'Y',lb:'L1',rb:'R1',lt:'L2',rt:'R2',view:'System',menu:'Menu',ls:'L3',rs:'R3',name:'Ouya'}},
 /* what each job is bound to (same on every pad): b = button, h = it needs a hold */
 A:{use:{b:'x',h:1},melee:{b:'rs'},reload:{b:'x'},tactical:{b:'lb'},lethal:{b:'rb'},det:{b:'rb'},field:{b:'lb+rb'},crouch:{b:'b'},prone:{b:'b',h:1},jump:{b:'a'},sprint:{b:'ls'},fire:{b:'rt'},aim:{b:'lt'},swap:{b:'y'},ks:{b:'dright'},ping:{b:'dup'},mode:{b:'dleft'},nv:{b:'ddown',h:1},map:{b:'view'},sb:{b:'view',h:1},pause:{b:'menu'},mount:{b:'lt+rs'}},
 KBM:{F:'use',V:'melee',R:'reload',Q:'tactical',E:'lethal',G:'det',X:'field',C:'crouch',Space:'jump',T:'mount',B:'mode',N:'nv',M:'map',Tab:'sb',MMB:'ping',Esc:'pause'},
 detect(g){const id=((g&&g.id)||'').toLowerCase();if(/ouya|2836/.test(id))return'ouya';if(/054c|dualshock|dualsense|playstation|ps[345]|sony|wireless controller/.test(id))return'ps';if(/057e|nintendo|switch|pro controller|joy-?con|wii/.test(id))return'ns';return'xbox'},
 b(s){const l=PG.L[PG.type],d={dup:'D-pad ↑',ddown:'D-pad ↓',dleft:'D-pad ←',dright:'D-pad →'};return s.split('+').map(x=>d[x]||l[x]||x).join(' + ')},
 /* the label of one job, e.g. PG.l('use') = "hold □" on PlayStation */
 l(a){const d=PG.A[a];return d?(d.h?'hold ':'')+PG.b(d.b):a},
 ok(){return PG.L[PG.type][PG.type=='ns'?'b':'a']},back(){return PG.L[PG.type][PG.type=='ns'?'a':'b']},
 /* "Press F to open" -> "Hold □ to open" (only the known key words are touched) */
 t(s){if(typeof s!='string')return s;return s.replace(/\b(Press|Hold|Tap|press|hold|tap) (F|V|R|E|Q|X|C|T|B|N|G)\b/g,(m,v,k)=>{const a=PG.KBM[k],d=a&&PG.A[a];if(PG.on){if(!d)return m;const hold=d.h||/^[Hh]old/.test(v);return(hold?(v[0]=='h'?'hold ':'Hold '):v+' ')+PG.b(d.b)}return v+' '+(typeof ctlKey=='function'&&a?ctlKey(a):k)})},
 hint(){const l=PG.L[PG.type];return `${l.name} controller: ${l.ls} move · ${l.rs} look · ${l.rt} fire · ${l.lt} aim · ${PG.b('a')} jump · ${PG.b('b')} crouch (hold prone) · ${PG.b('x')} reload (hold use / buy / revive) · ${PG.b('y')} swap · ${l.lb} tactical · ${l.rb} lethal · ${l.lb}+${l.rb} second equipment (X) · ${l.ls} sprint · ${l.rs} melee (hold: draw it) · D-pad ↑ ping · D-pad ← fire mode · D-pad → killstreak · ${PG.b('view')} arena map · ${PG.b('menu')} pause`},
 help(){const l=PG.L[PG.type],k=(a,t)=>`<span><kbd class="pg">${a}</kbd> ${t}</span>`;return [k(l.ls,'move'),k(l.rs,'look'),k(l.ls+' held','sprint (click twice: tactical sprint, or steady aim while aiming)'),k(l.rs+' click','tap: melee strike · hold: draw your melee weapon (Nitrogen Fists: then aim = DASH) · '+l.lt+' + '+l.rs+' weapon mount'),k(l.lt,'aim'),k(l.rt,'fire'),k(l.lb,'tactical'),k(l.rb,'lethal'),k(l.lb+' + '+l.rb,'second equipment (Danger Zone lethal or Strategist tactical) · '+l.rb+' with none left detonates remote charges'),
  k(PG.b('a'),'jump / stand / mantle'),k(PG.b('b'),'crouch / slide, hold: prone / dive'),k(PG.b('x'),'reload, hold: interact / buy / revive'),k(PG.b('y'),'swap weapon'),k('D-pad ↑','ping'),k('D-pad ↓','inventory, hold: night vision'),k('D-pad ←','fire mode'),k('D-pad →','killstreak'),k(PG.b('view'),'arena map, hold: scoreboard'),k(PG.b('menu'),'pause'),
  k('D-pad / stick','menus: move'),k(PG.ok(),'menus: press'),k(PG.back(),'menus: back'),k(l.lb+' / '+l.rb,'menus: previous / next tab or loadout slot'),k(PG.b('x')+' / '+PG.b('y'),'on-screen keyboard: backspace / space')].join('')},
 setOn(on){if(on===PG.on)return;PG.on=on;usingPad=on;PG.dirty=1;PG.refresh()},
 sync(g,any){if(g){const t=PG.detect(g);if(t!==PG.type){PG.type=t;PG.dirty=1}}if(any&&!PG.on){PG.on=true;usingPad=true;PG.dirty=1}if(PG.dirty)PG.refresh()},
 refresh(){PG.dirty=0;if(PG.busy)return;PG.busy=1;try{const h=$('#hint');if(h){if(PG.h0==null)PG.h0=h.textContent;const w=PG.on?PG.hint():typeof bindOf!=='function'?PG.h0:PG.h0.replace(/V \/ LMB|Right Alt \/ RMB|U katana|F use/g,label=>({
   'V / LMB':keyName(bindOf('fire'))+' / LMB','Right Alt / RMB':keyName(bindOf('aim'))+' / RMB','U katana':keyName(bindOf('melee'))+' katana','F use':keyName(bindOf('use'))+' use'
  })[label]);if(h.textContent!==w)h.textContent=w}
  for(const k of document.querySelectorAll('kbd')){if(k.closest('[data-pgskip]'))continue;const o=k.dataset.k0!=null?k.dataset.k0:(k.dataset.k0=k.textContent);let t=o;if(PG.on){const a=PG.KBM[o];if(a&&PG.A[a])t=PG.b(PG.A[a].b);else if(o=='LB'||o=='RB')t=PG.L[PG.type][o.toLowerCase()]}else{const a=PG.KBM[o];if(a&&typeof ctlKey=='function')t=ctlKey(a)}if(k.textContent!==t)k.textContent=t;k.classList.toggle('pg',PG.on&&t!==o)}
  if(PG.ctlB){const w=PG.on?PG.L[PG.type].name:'';PG.ctlH.textContent='Controller'+(w?' · '+w:'');const hh=PG.help();if(PG.ctlB.dataset.t!==hh){PG.ctlB.dataset.t=hh;PG.ctlB.innerHTML=hh}}
 }finally{PG.busy=0;if(PG.mo)PG.mo.takeRecords()}},
 init(){const h=$('#hint');if(h)PG.h0=h.textContent;for(const e of document.querySelectorAll('#p-set h2')){const n=e.nextElementSibling;if(!n)continue;if(/Keyboard|VR/.test(e.textContent))n.dataset.pgskip=1;if(/^Controller/.test(e.textContent)){PG.ctlH=e;PG.ctlB=n;n.dataset.pgskip=1}}
  /* menus and panels re-render themselves: translate their hints again whenever they change */
  let tm=0;PG.mo=new MutationObserver(()=>{if(PG.busy||tm)return;tm=setTimeout(()=>{tm=0;PG.refresh()},80)});PG.mo.observe(document.body,{childList:true,subtree:true});
  /* back to keyboard and mouse: the hints switch back too */
  const off=()=>{if(!window.SD_SPLIT&&PG.on)PG.setOn(false)};addEventListener('keydown',e=>{if(e.isTrusted)off()},true);addEventListener('mousedown',off,true);let mx=0;addEventListener('mousemove',e=>{mx+=Math.abs(e.movementX||0)+Math.abs(e.movementY||0);if(mx>40){mx=0;off()}else setTimeout(()=>{mx=0},400)},true);
  const g=gpGet();if(g)PG.type=PG.detect(g);PG.refresh();
  /* some browsers only announce a pad after its first button press: look for one every second (not while the keyboard or mouse is in use) */
  let lastIn=0;for(const ev of['keydown','mousedown','mousemove'])addEventListener(ev,()=>{lastIn=performance.now()},true);setInterval(()=>{if(PG.on)return;const gg=gpGet();if(gg&&performance.now()-lastIn>2500){PG.type=PG.detect(gg);PG.on=true;usingPad=true;PG.dirty=1;PG.refresh()}},1000)}};
PG.init();

/* @sd-end */
;
/* @sd-source js/menus.js */
/* ######## loadout.js ######## */
/* ===================== loadout.js ===================== */
/* Loadout editor with live weapon inspection and cached renders for the weapon catalog. */
var LSL={cur:0,sel:'p',view:'weapons',category:'Optics',slots:[]};
try{LSL.slots=JSON.parse(localStorage.getItem('sd-slots'))||[];LSL.cur=+localStorage.getItem('sd-slot')||0}catch(e){}
var CLS={AR:'ASSAULT RIFLE',MVR:'ASSAULT RIFLE',TRB:'ASSAULT RIFLE',TUR:'ASSAULT RIFLE',SMG:'SUBMACHINE GUN',VMP:'SUBMACHINE GUN',BR:'BATTLE RIFLE',SG:'SHOTGUN',MG:'PISTOL',MP:'MACHINE PISTOL',CT:'PISTOL',CY:'SHOTGUN',SN:'SNIPER RIFLE',RL:'LAUNCHER',LO:'GUIDED LAUNCHER',RG:'SPECIAL'};
var WDS={AR:'Full-auto rifle. Reliable all-rounder with a steady rate of fire.',TRB:'Three-round burst assault rifle. Tight, accurate bursts; two bursts kill. Unlocks at level 22.',TUR:'Fast firing automatic rifle with a turbine core. Light and mobile, best at medium range. Unlocks at level 26.',MVR:'Slow firing, hard hitting assault rifle. Three body shots kill. Excellent accuracy and range, heavy kick.',SMG:'Light submachine gun. Very fast firing, best up close.',BR:'Semi-auto battle rifle. Heavy hits at range.',SG:'Pump shotgun. Devastating at close range.',MG:'Six-shot magnum revolver. Slow, powerful, accurate.',MP:'Fully automatic machine pistol. Extreme close-range volume.'};
CLS.CY='LIGHT MACHINE GUN';CLS.RG='SPECIAL';CLS.MG='REVOLVER';
Object.assign(CLS,{VA:'ASSAULT RIFLE',BP:'PUMP SHOTGUN',KTS:'TACTICAL SHOTGUN',RD:'SUBMACHINE GUN',HC:'HEAVY PISTOL',HCA:'HEAVY PISTOL',AN:'SHOTGUN PISTOL',OH:'MARKSMAN RIFLE',TEA:'POWER WEAPON',SW:'ASSAULT RIFLE',LT:'SUBMACHINE GUN',PD:'MARKSMAN RIFLE'});
Object.assign(WDS,{
 SN:'A scoped primary rifle with a four-round magazine and a backup sight.',
 RL:'Free-fire secondary launcher. Rockets deal extra damage to enemy killstreaks.',
 LO:'Keep an enemy streak on screen to lock on, then fire. Works from the hip and only damages streaks.',
 TEA:'Hold fire to pour a scalding stream. Vent after overheating. Effective within 38 metres in Multiplayer.',
 SW:'A compact bullpup with rear-fed magazines and low horizontal recoil. Unlocks at level 21.',
 LT:'A fast submachine gun with a top-mounted cassette. Excels in close quarters. Unlocks at level 28.',
 PD:'A deliberate semi-auto rifle with narrow spread and a short nine-round magazine. Unlocks at level 38.',
 VA:'Hard-hitting automatic rifle with a 30-round magazine. Best in short bursts at mid-range.',
 BP:'Deliberate pump action with a tight pattern and five shells. The slow follow-up rewards a clean first shot.',
 KTS:'Fast semi-auto shotgun with eight shells and a wide pattern for close quarters.',
 RD:'A compact automatic with a 48-round drum. Strong in tight spaces and slow to reload.',
 HC:'Seven-shot, high-recoil sidearm that rewards precise shots.',
 HCA:'Hard-hitting semi-auto with a seven-round magazine. Let the sights settle between shots.',
 AN:'A compact shotgun pistol with twin barrels and a break-open reload.',
 OH:'Single-shot bolt action with open sights. Hand-load one round after each shot.'
});
Object.assign(WDS,{VMP:'Ultra-fast submachine gun with a huge magazine. Low damage per bullet, shreds at close range.',CY:'60 round light machine gun with a drum magazine. Heavy suppressive fire, slow reload. Unlocks at level 34.',CT:'Classic .45 pistol. Reliable, accurate, quick to draw. Unlocks at level 12.',RG:'Experimental energy pistol. Explosive bolts with a splash, two shots kill. Unlocks at level 30.'});
/* ---------- weapon preview renderer: one extra small WebGL context, images cached as data URLs ---------- */
var WIMG={};var wRen=null;
function previewRenderer(width=640,height=300){
 if(!wRen){wRen=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});wRen.setSize(640,300,false);wRen.setPixelRatio(1);wRen.setClearColor(0,0);wRen.outputEncoding=THREE.sRGBEncoding;wRen.toneMapping=THREE.ACESFilmicToneMapping;wRen.toneMappingExposure=.84;wRen.shadowMap.type=THREE.PCFSoftShadowMap}
 if(wRen.domElement.width!==width||wRen.domElement.height!==height)wRen.setSize(width,height,false);
 return wRen;
}
function previewGun(key,attachments,camo){
 const model=buildGun(key,camo);attApply(model,key,attachments,1);
 model.traverse(o=>{if(o.userData.laserBeam)o.visible=false});
 return model;
}
function previewBounds(model){
 model.updateWorldMatrix(true,true);
 const bounds=new THREE.Box3(),part=new THREE.Box3();
 model.traverseVisible(o=>{if(o.isMesh){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();bounds.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld))}});
 return bounds;
}
function wImg(k){const ak=k+'|'+attsFor(k).join(',');if(WIMG[ak]!=null)return WIMG[ak];try{previewRenderer();
 const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight(0xffffff,0x4a5566,1.0));const dl=new THREE.DirectionalLight(0xffffff,.9);dl.position.set(4,5,2);sc.add(dl);const dl2=new THREE.DirectionalLight(0x99aacc,.4);dl2.position.set(-4,2,-3);sc.add(dl2);
 const g=previewGun(k,attsFor(k));sc.add(g);const bb=previewBounds(g),ct=bb.getCenter(new THREE.Vector3()),sz=bb.getSize(new THREE.Vector3()),hw=Math.max(sz.z*.56,sz.y*1.15),hh=hw*300/640,cam=new THREE.OrthographicCamera(-hw,hw,hh,-hh,.01,30);
 cam.position.set(ct.x+6,ct.y+(k==='AN'?1.75:0),ct.z+(k==='AN'?3.2:0));cam.lookAt(ct.x,ct.y,ct.z);wRen.render(sc,cam);return WIMG[ak]=wRen.domElement.toDataURL('image/png')}catch(e){return WIMG[ak]=''}}
/* ---------- 3D previews of the non-gun items: the same models the game uses, rendered once and cached ---------- */
var OIMG={};
function objImg(id,fn){if(OIMG[id]!=null)return OIMG[id];try{previewRenderer();
 const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight(0xffffff,0x4a5566,1.0));const d1=new THREE.DirectionalLight(0xffffff,.95);d1.position.set(3,5,4);sc.add(d1);const d2=new THREE.DirectionalLight(0x99aacc,.45);d2.position.set(-4,1,-3);sc.add(d2);
 const g=fn();sc.add(g);const bb=new THREE.Box3().setFromObject(g),ct=bb.getCenter(new THREE.Vector3()),sp=bb.getBoundingSphere(new THREE.Sphere()),fov=24,cam=new THREE.PerspectiveCamera(fov,640/300,.01,40),dist=sp.radius/Math.sin(THREE.MathUtils.degToRad(fov/2))*.8;
 cam.position.copy(ct).addScaledVector(new THREE.Vector3(.55,.35,1).normalize(),dist);cam.lookAt(ct);wRen.render(sc,cam);return OIMG[id]=wRen.domElement.toDataURL('image/png')}catch(e){return OIMG[id]=''}}
function objBuild(id){const M=c=>new THREE.MeshLambertMaterial({color:c}),g=new THREE.Group(),
 cy=(r,h,x,y,z,m,rt)=>{const e=new THREE.Mesh(new THREE.CylinderGeometry(rt==null?r:rt,r,h,16),m);e.position.set(x,y,z);g.add(e);return e},
 sp=(r,x,y,z,m,sx,sy,sz)=>{const e=new THREE.Mesh(sg,m);e.scale.set(r*(sx||1),r*(sy||1),r*(sz||1));e.position.set(x,y,z);g.add(e);return e},
 tr=(R,t,x,y,z,m,rx)=>{const e=new THREE.Mesh(new THREE.TorusGeometry(R,t,8,24),m);e.position.set(x,y,z);e.rotation.x=rx==null?Math.PI/2:rx;g.add(e);return e},
 bx=(w,h,d,x,y,z,m,rz)=>{const e=new THREE.Mesh(bg,m);e.scale.set(w,h,d);e.position.set(x,y,z);if(rz)e.rotation.z=rz;g.add(e);return e};
 if(id=='katana'){const k=buildKatana();k.visible=true;const w=new THREE.Group();w.add(k);w.rotation.z=-Math.PI/2.5;return w}
 if(id=='fists'){const gl=M(0x151515),gl2=M(0x2a2c32),sl=M(0x3d6ad6);for(const s of[-1,1]){const h=mkFpHand(s,gl,gl2);h.scale.setScalar(2.6);h.rotation.set(Math.PI*.5,0,s*.15);h.position.set(s*.16,0,0);g.add(h);cy(.045,.3,s*.16,-.02,-.2,sl).rotation.x=Math.PI/2.4}return g}
 if(id=='nfists'){for(const s of[-1,1]){const h=mkNitroFist(s);h.scale.setScalar(2.2);h.rotation.set(Math.PI*.5,0,s*.15);h.position.set(s*.2,0,0);g.add(h)}return g}
 if(id=='frag'){const o=M(0x4a5a30),d=M(0x2a3320),st=M(0x8a9098);sp(.04,0,0,0,o,1,1.25,1);for(let i=-3;i<=3;i++){tr(.04*Math.sqrt(Math.max(.05,1-Math.pow(i/3.4,2))),.003,0,i*.0125,0,d)}for(let i=0;i<8;i++){const a=i*.785;bx(.004,.09,.004,Math.cos(a)*.0405,0,Math.sin(a)*.0405,d)}cy(.011,.03,0,.054,0,st);bx(.012,.006,.05,.012,.066,0,st);tr(.012,.0022,.03,.06,0,st,0);return g}
 if(id=='impact'){const o=M(0x555a60),r=M(0xc0392b);sp(.04,0,0,0,o,1,1.1,1);tr(.04,.006,0,.003,0,r);tr(.036,.004,0,.022,0,r);const c=new THREE.Mesh(new THREE.ConeGeometry(.012,.03,12),M(0x2a2a2e));c.position.y=.054;g.add(c);cy(.006,.02,0,.07,0,M(0xe8e8e0));return g}
 if(id=='flash'){const o=M(0xb8bcc2),d=M(0x2a2c30),st=M(0x8a9098);cy(.028,.12,0,0,0,o);cy(.03,.016,0,.062,0,d);cy(.03,.016,0,-.062,0,d);tr(.029,.003,0,.02,0,d);tr(.029,.003,0,-.02,0,d);bx(.012,.006,.05,.012,.076,0,st);tr(.012,.0022,.03,.07,0,st,0);cy(.01,.016,0,.07,0,st);return g}
 if(id=='adren'){const gl=new THREE.MeshBasicMaterial({color:0x3fd0c9}),b=M(0x2a3a44),st=M(0xcfd6de);cy(.018,.12,0,0,0,b);cy(.014,.1,0,.0,.0,gl);cy(.02,.02,0,.07,0,st);cy(.007,.04,0,.095,0,st);cy(.003,.05,0,-.1,0,st,.001);const n=new THREE.Mesh(new THREE.ConeGeometry(.003,.04,8),st);n.position.y=-.115;n.rotation.x=Math.PI;g.add(n);cy(.022,.012,0,-.066,0,M(0x1b2830));tr(.019,.003,0,.03,0,st);g.rotation.z=Math.PI/3;return g}
 return g}
var oTag=id=>{const u=objImg(id,()=>objBuild(id));return u?`<img src="${u}" alt="">`:''};
var IMG_M={get Katana(){return oTag('katana')},get Fists(){return oTag('fists')},get 'Nitrogen Fists'(){return oTag('nfists')}},IMG_G={get Frag(){return oTag('frag')},get Impact(){return oTag('impact')}},IMG_T={toString:()=>oTag('flash')};
function loadoutSlot(id,label,summary=''){
 const selected=LSL.sel===id;
 return `<button type="button" class="ls ${selected?'sel':''}" data-slot="${id}" aria-pressed="${selected}"><span>${label}</span>${summary?`<b>${summary}</b>`:''}</button>`;
}
function statBar(n,v){return `<div class="sb"><span>${n}</span><i><em style="width:${Math.max(4,Math.min(100,v*100))}%"></em></i></div>`}
function weaponCard(k,slot){
 const active=L[slot]===k,locked=!unlocked(k),className=CLS[k]||'Weapon';
 return `<button type="button" class="c arsenal-card ${active?'on':''} ${locked?'lk':''}" data-a="${slot}" data-v="${k}" aria-pressed="${active}">
  <span class="arsenal-model"><img data-model="${k}" alt=""></span>
  <span class="arsenal-card-text"><b>${W[k].n}</b><small>${locked?'Unlocks at level '+UNL[k]+(prof.tok>0?' · use token':''):className}</small></span>
  ${active?'<span class="arsenal-equipped">Equipped</span>':''}
 </button>`;
}
function attachmentWorkshop(slot,shown,weapon){
 const key=L[slot],a=slot==='p'?'pa':'sa',equipped=L[a];
 const compatible=Object.keys(A).filter(label=>attachmentFits(key,label));
 const categories=attachmentCategories.filter(category=>compatible.some(label=>attachmentForm[label]?.slot===category));
 if(!categories.includes(LSL.category))LSL.category=categories[0];
 const choices=compatible.filter(label=>attachmentForm[label]?.slot===LSL.category);
 const installed=passAttachments(key,equipped);
 const displayName=label=>esc(label.replace(/^(\d)x /,'$1× '));
 return `<section class="attachment-workshop" aria-label="${esc(weapon.n)} attachments">
  <header class="attachment-heading">
   <div><h3>Attachments</h3><p>${esc(weapon.n)}</p></div>
   <button type="button" data-arsenal-tab="weapons">Browse weapons</button>
  </header>
  <div class="attachment-layout">
   <div class="attachment-review">
    <div class="arsenal-stage attachment-stage">
     <canvas data-loadout-preview="${shown}" width="640" height="300" role="img" aria-label="3D preview of ${esc(weapon.n)}"></canvas>
     <div class="arsenal-view" aria-label="Weapon preview controls">
      <button type="button" data-rotate="-1" aria-label="Rotate left">‹</button>
      <button type="button" data-preview-view="model" aria-pressed="true">Model</button>
      ${shown==='DS'?'':'<button type="button" data-preview-view="sight" aria-pressed="false">Sight view</button>'}
      <button type="button" data-rotate="1" aria-label="Rotate right">›</button>
     </div>
    </div>
    <div class="attachment-fitted">
     <div><b>Equipped</b><span>${equipped.length} / ${LIM[a]}</span></div>
     ${Array.from({length:LIM[a]},(_,i)=>{
      const label=equipped[i];
      return label?`<button type="button" class="c" data-a="${a}" data-v="${esc(label)}"><span>${displayName(label)}</span><small>Remove</small></button>`:
       '<p>Open slot</p>';
     }).join('')}
    </div>
   </div>
   <div class="attachment-browser">
    <div class="attachment-categories" aria-label="Attachment categories">
     ${categories.map(category=>`<button type="button" data-attach-category="${esc(category)}" aria-pressed="${LSL.category===category}">${esc(category)}${installed.some(label=>attachmentForm[label]?.slot===category)?'<i aria-hidden="true"></i>':''}</button>`).join('')}
    </div>
    <div class="attachment-list-heading"><h4>${esc(LSL.category||'Attachments')}</h4><span>${choices.length} compatible</span></div>
    <div class="attachment-items">
     ${choices.map(label=>{
      const selected=equipped.includes(label),blueprint=installed.includes(label)&&!selected,locked=!unlocked(label);
      return `<button type="button" data-a="${a}" data-v="${esc(label)}" class="c attachment-option${selected?' on':''}${locked?' lk':''}" aria-pressed="${selected}">
       <span><b>${displayName(label)}</b><small>${esc(A[label].t)}</small></span>
       <em>${selected?'Equipped':blueprint?'Blueprint':locked?'Level '+UNL[label]:'Fit'}</em>
      </button>`;
     }).join('')}
    </div>
    <p id="attachment-feedback" role="status"></p>
   </div>
  </div>
 </section>`;
}
function weaponPicker(slot){
 const k=L[slot],shown=k==='SMG'&&slot==='p'&&L.pa.includes('Dual Wield')?'DS':k;
 const a=slot==='p'?'pa':'sa',weapon=shown&&W[shown],attachments=weapon&&!weapon.noAttachments,effective=k&&eff(shown,L[a]);
 if(attachments&&LSL.view==='attachments')return attachmentWorkshop(slot,shown,weapon);
 return `${weapon?`<section class="arsenal-feature" aria-label="Equipped weapon">
  <div class="arsenal-stage">
   <canvas data-loadout-preview="${shown}" width="640" height="300" role="img" aria-label="3D preview of ${weapon.n}"></canvas>
   <div class="arsenal-view" aria-label="Preview controls">
    <button type="button" data-rotate="-1" aria-label="Rotate left">‹</button>
    <button type="button" data-preview-view="model" aria-pressed="true">Model</button>
    ${shown==='DS'?'':'<button type="button" data-preview-view="sight" aria-pressed="false">Sights</button>'}
    <button type="button" data-rotate="1" aria-label="Rotate right">›</button>
   </div>
  </div>
  <div class="arsenal-details">
   <div class="arsenal-class">${CLS[shown]||'SMG'}</div>
   <h3>${weapon.n}</h3>
   <p>${WDS[shown]||WDS[k]||desc(weapon)}</p>
   <div class="arsenal-stats"><div><span>${k==='LO'?'Streak damage':k==='RL'?'Blast damage':'Damage'}</span><b>${Math.round(k==='RL'?effective.ex.d:effective.d)}${effective.pel>1?' × '+effective.pel:''}</b></div><div><span>Fire rate</span><b>${Math.round(60/effective.r)} <small>RPM</small></b></div><div><span>Magazine</span><b>${effective.m}</b></div></div>
   <div class="arsenal-actions"><button type="button" data-cust="${slot}">Customize</button>${slot==='s'?`<button type="button" class="c arsenal-remove" data-a="s" data-v="${k}">Remove</button>`:''}</div>
  </div>
 </section>`:''}
 <section class="arsenal-catalog"><div class="segmented" aria-label="Weapon options">
  <button data-arsenal-tab="weapons" aria-pressed="${LSL.view==='weapons'}">Browse ${slot==='p'?'primary':'secondary'} weapons</button>
  ${attachments?`<button data-arsenal-tab="attachments" aria-pressed="${LSL.view==='attachments'}">Attachments <small>${L[a].length} / ${LIM[a]}</small></button>`:''}
 </div><div class="arsenal-grid">${(slot==='p'?PRI:SEC).map(x=>weaponCard(x,slot)).join('')}</div></section>`;
}
function detailHtml(){
 const s=LSL.sel;
 if(s==='p'||s==='s')return weaponPicker(s);
 if(s=='me'){const m=MEL[melName()];return `<div class="dh"><h3>${m.n}</h3></div><p class="dd">${m.desc}</p><div class="dimg meleei">${IMG_M[melName()]}</div><div class="stats">${statBar('Damage',m.d/100)+statBar('Reach',m.reach/3.2)+statBar('Speed',1-m.cd+.45)}</div>
  <p class="dd">Tap <kbd>V</kbd> for a quick strike with your weapon. Hold <kbd>V</kbd> to draw this melee weapon and hit far harder.</p><h4>Melee weapons</h4><div class="row">${Object.keys(MEL).map(k=>chip('me',MEL[k].n,MEL[k].n,MEL[k].desc,melName()==k)).join('')}</div>`}
 if(s=='f'){
  const item=typeof eqSlot==='function'?eqSlot(1):null;
  return `<div class="dh"><h3>Extra equipment</h3></div><p class="dd">${item?.n?item.n+' · press <kbd>X</kbd> to use it.':'This slot is available with Danger Zone or Strategist.'}</p>`;
 }
 if(s=='t'){const name=typeof tacName==='function'?tacName(1):'Flashbang';return `<div class="dh"><h3>${name||'None'}</h3></div><p class="dd">${name?'Press <kbd>Q</kbd> to use your tactical equipment.':'No tactical equipment equipped.'}</p><div class="dimg meleei">${name==='Flashbang'?IMG_T:name?oTag(name):''}</div>`}
 if(s=='l')return `<div class="dh"><h3>${L.g||'None'}</h3></div><p class="dd">${L.g?GR[L.g]?.t||'':'No grenade equipped.'}</p><div class="dimg meleei">${L.g?IMG_G[L.g]||oTag(L.g):''}</div><h4>Lethal equipment</h4><div class="row">${Object.keys(GR).map(k=>chip('g',k,k,GR[k].t,L.g==k)).join('')}</div>`;
 if(s==='k')return `<div class="dh"><h3>Perks</h3></div><p class="dd">${L.pk.length} of 3 equipped</p><div class="row">${Object.keys(K).map(k=>chip('pk',k,k,K[k].t||K[k],L.pk.includes(k))).join('')}</div>`;
 return '';
}

const loadoutPreview={key:'',scene:null,model:null,cam:null,center:null,radius:1,angle:.28,pitch:.20,view:'model'};
let loadoutThumbObserver,loadoutFrame=0;
function loadoutCanvas(pane){
 const placeholder=pane.querySelector('[data-loadout-preview]');
 if(!placeholder)return null;
 const p=loadoutPreview;
 if(!p.renderer){
  p.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  p.renderer.outputEncoding=THREE.sRGBEncoding;p.renderer.toneMapping=THREE.ACESFilmicToneMapping;p.renderer.toneMappingExposure=.87;
  p.renderer.setClearColor(0,0);
 }
 const canvas=p.renderer.domElement;
 if(placeholder!==canvas){
  canvas.dataset.loadoutPreview=placeholder.dataset.loadoutPreview;
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',placeholder.getAttribute('aria-label'));
  placeholder.replaceWith(canvas);
 }
 return canvas;
}
function loadoutPaint(){
 loadoutFrame=0;
 const pane=$('#p-load.on'),canvas=pane&&loadoutCanvas(pane);if(!canvas)return;
 const key=canvas.dataset.loadoutPreview,camo=passFinish(key)||prof.camo[key]||'',attachments=attsFor(key);
 const modelKey=[key,camo,attachments.join(',')].join('|'),p=loadoutPreview;
 if(!p.scene){
  p.scene=new THREE.Scene();
  p.scene.add(new THREE.HemisphereLight(0xffeed6,0x4a535c,.70));
  const light=new THREE.DirectionalLight(0xffeedc,1.13),edge=new THREE.DirectionalLight(0xbddef5,.9);
  light.position.set(3,5,2);edge.position.set(-3,1,-4);p.scene.add(light,edge);
  p.cam=new THREE.PerspectiveCamera(34,640/300,.014,20);
 }
 try{
  if(p.key!==modelKey){
   if(p.model)p.scene.remove(p.model);
   p.model=previewGun(key,attachments,camo?camoRm(key,camo):undefined);p.scene.add(p.model);
   const sphere=previewBounds(p.model).getBoundingSphere(new THREE.Sphere());
   p.center=sphere.center;p.radius=sphere.radius;p.key=modelKey;
   if(p.weapon!==key){p.angle=.24;p.pitch=.25;p.view='model';p.weapon=key}
  }
  const cam=p.cam,sight=weaponSight(p.model,key);
  const width=Math.max(200,Math.min(960,Math.round(canvas.clientWidth||640)));
  const height=Math.max(104,Math.min(540,Math.round(canvas.clientHeight||300)));
  if(canvas.width!==width||canvas.height!==height)p.renderer.setSize(width,height,false);
  cam.aspect=width/height;
  if(p.view==='sight'&&sight){
   const {x,y,z,optic}=sight,offset=optic?opticEyeRelief(optic):.22;
   cam.fov=55;cam.near=.009;cam.position.set(x,y,z-offset);cam.lookAt(x,y,z+1);
  }else{
   cam.fov=34;cam.near=.014;
   const distance=p.radius*(1.77+.75*Math.abs(Math.sin(p.pitch)))+.065;
   cam.position.copy(p.center).add(V(Math.cos(p.angle)*Math.cos(p.pitch),Math.sin(p.pitch),Math.sin(p.angle)*Math.cos(p.pitch)).multiplyScalar(distance));
   cam.lookAt(p.center);
  }
  cam.updateProjectionMatrix();p.renderer.render(p.scene,cam);
  for(const b of canvas.parentElement.querySelectorAll('[data-preview-view]'))b.setAttribute('aria-pressed',String(b.dataset.previewView===p.view));
 }catch(e){console.warn('Weapon preview unavailable',e)}
}
function queueLoadoutPaint(){if(!loadoutFrame)loadoutFrame=requestAnimationFrame(loadoutPaint)}
function prepareLoadoutModels(){
 const pane=$('#p-load.on');if(!pane||!pane.closest('#menu')?.getClientRects().length)return;
 loadoutThumbObserver?.disconnect();
 const pictures=[...pane.querySelectorAll('img[data-model]:not([src])')];
 const queue=[],drawNext=()=>{
  if(!pane.classList.contains('on')||!pane.getClientRects().length)return;
  const img=queue.shift();if(!img)return;
  if(img.isConnected){const url=wImg(img.dataset.model);if(url)img.src=url}
  if(queue.length)requestAnimationFrame(drawNext);
 };
 if(typeof IntersectionObserver==='function'){
  loadoutThumbObserver=new IntersectionObserver(entries=>{
   const started=queue.length>0;
   for(const e of entries)if(e.isIntersecting){loadoutThumbObserver.unobserve(e.target);queue.push(e.target)}
   if(!started&&queue.length)requestAnimationFrame(drawNext);
  },{root:pane,rootMargin:'85px'});
  for(const img of pictures)loadoutThumbObserver.observe(img);
 }else{queue.push(...pictures);if(queue.length)requestAnimationFrame(drawNext)}
 const canvas=loadoutCanvas(pane);
 if(canvas&&!canvas.dataset.interactive){
  canvas.dataset.interactive='1';
  let drag;
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const p=loadoutPreview;p.view='model';p.angle+=(e.clientX-drag.x)*.012;p.pitch=cl(p.pitch+(e.clientY-drag.y)*.010,-1.25,1.25);
   drag.x=e.clientX;drag.y=e.clientY;queueLoadoutPaint();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null});
 }
 if(canvas)queueLoadoutPaint();
}

function ldRender(){
 const e=$('#ld');if(!e)return;sanitizeMe();
 const prev=document.activeElement,focus=e.contains(prev)&&prev.tagName==='BUTTON'?['slot','lt','a','previewView','rotate','cust','arsenalTab','attachCategory'].find(k=>prev.dataset[k]!=null):null;
 const pv=focus&&prev.dataset[focus],v=focus==='a'?prev.dataset.v:null,wasOption=prev?.classList.contains('attachment-option');
 const tabs=Array.from({length:6},(_,i)=>`<button type="button" class="lt ${LSL.cur===i?'on':''}" data-lt="${i}" aria-pressed="${LSL.cur===i}" aria-label="Loadout ${i+1}">${String(i+1).padStart(2,'0')}</button>`).join('');
 const primary=L.p==='SMG'&&L.pa.includes('Dual Wield')?'DS':L.p;
 const tabsData=[['p','Primary',W[primary]?.n||'None'],['s','Secondary',W[L.s]?.n||'None'],['me','Melee',MEL[melName()].n],
  ['l','Lethal',L.g||'None'],['t','Tactical'],['f','Extra gear'],['k','Perks',L.pk.length+' / 3']];
 if(typeof skSel==='function')tabsData.push(['ks','Killstreaks']);
 e.innerHTML=`<div class="arsenal">
  <header class="arsenal-header panel-head">
   <div><h2>Loadout</h2><div class="lo-tabs" aria-label="Saved loadouts">${tabs}</div></div>
   <div class="arsenal-budget"><span>Loadout points</span><strong id="loadoutPoints" role="status">${cost()} <small>/ 10</small></strong><meter min="0" max="10" value="${cost()}" aria-label="Loadout points used"></meter></div>
  </header>
  <div class="arsenal-slots" aria-label="Loadout slots">${tabsData.map(row=>loadoutSlot(...row)).join('')}</div>
  <div class="arsenal-content ${LSL.sel==='p'||LSL.sel==='s'?'':'arsenal-equipment'}">${detailHtml()}</div>
 </div>`;
 if(focus){
  const next=[...e.querySelectorAll(wasOption?'.attachment-option':'button')].find(b=>b.dataset[focus]===pv&&(focus!=='a'||b.dataset.v===v));
  next?.focus({preventScroll:true});
 }
 prepareLoadoutModels();
}
function sanitizeMe(){if(!MEL[L.me])L.me='Katana'}
function slotStore(){try{LSL.slots[LSL.cur]=Object.assign(LSL.slots[LSL.cur]||{},{L:JSON.parse(JSON.stringify(L))});localStorage.setItem('sd-slots',JSON.stringify(LSL.slots));localStorage.setItem('sd-slot',LSL.cur)}catch(e){}}
/* every redraw of the loadout also refreshes the screen and saves into the active slot */
{const _ui=ui;ui=function(){sanitizeMe();_ui();ldRender();slotStore()}}
document.addEventListener('click',e=>{
 const m=e.target.closest('.c[data-a="me"]');if(m){e.stopImmediatePropagation();L.me=m.dataset.v;ui();return}
 const t=e.target.closest('.lt');if(t){const i=+t.dataset.lt;if(i==LSL.cur)return;slotStore();LSL.cur=i;const s=LSL.slots[i];if(s&&s.L)L=Object.assign({p:'AR',s:null,pa:[],sa:[],g:'Frag',pk:[],me:'Katana'},JSON.parse(JSON.stringify(s.L)));try{sanitize()}catch(er){}ui();return}
 if(e.target.closest('#nav [data-p="load"]')){requestAnimationFrame(()=>{if($('#p-load.on'))ldRender()});return}
 const stage=e.target.closest('.arsenal-view button');
 if(stage){
  if(stage.dataset.rotate){loadoutPreview.angle+=Number(stage.dataset.rotate)*Math.PI/6;loadoutPreview.view='model'}
  else loadoutPreview.view=stage.dataset.previewView;
  queueLoadoutPaint();return;
 }
 const view=e.target.closest('[data-arsenal-tab]');
 if(view){LSL.view=view.dataset.arsenalTab;ldRender();$('#ld [data-arsenal-tab="'+LSL.view+'"]')?.focus({preventScroll:true});return}
 const category=e.target.closest('[data-attach-category]');
 if(category){LSL.category=category.dataset.attachCategory;ldRender();return}
 const b=e.target.closest('.ls');if(b&&b.dataset.slot!=='ks'){LSL.sel=b.dataset.slot;LSL.view='weapons';ldRender()}},true);
/* a saved loadout that predates the melee slot gets the katana */
try{sanitizeMe()}catch(e){}

ldRender();
;
/* ######## customize.js ######## */
/* ===================== customize.js ===================== */
/* ---------- Customize weapon: replaces the old Weapon mastery menu. Opened with the "Customize weapon" button in the loadout screen (or the Camos button in the Zombies menu).
   Layout like the reference: crumb and CAMOS title top left, CHALLENGES / WEAPON PRESTIGE tabs on top, a big preview of the weapon with the selected camo in the middle (cycle the
   view with Preview weapon: side, three quarter, top, front), the camo name, lock state and requirement with progress on the right, and rows of camo tiles at the bottom grouped into
   Military / Special / Mastery (Multiplayer) or Undead / Special / Mastery (Zombies) with a Multiplayer / Zombies switch. Every camo, from either track, works in both modes. ---------- */
var CU={k:'AR',tab:'ch',track:'mp',sel:null,view:0,img:{},tiles:{}};
var CU_VIEWS=[['SIDE',[1,.06,0]],['THREE QUARTER',[.75,.5,.85]],['TOP',[.02,1,.06]],['FRONT',[.05,.12,1]],['REAR',[-.05,.18,-1]],['UNDERSIDE',[.5,-.9,.3]]];
var cuRen=null;
function cuPreview(k,cn,view){const key=k+'|'+(cn||'')+'|'+view+'|'+attsFor(k).join(',')+'|'+(typeof gfxQ!='undefined'?1:0);if(CU.img[key]!=null)return CU.img[key];
 try{if(!cuRen){cuRen=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});cuRen.setSize(1100,460,false);cuRen.setPixelRatio(1);cuRen.setClearColor(0,0)}
  const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight(0xffffff,0x3a4a5e,.95));const d1=new THREE.DirectionalLight(0xffffff,1);d1.position.set(4,6,3);sc.add(d1);const d2=new THREE.DirectionalLight(0x88aaff,.55);d2.position.set(-4,1,-4);sc.add(d2);
  const rm=cn?camoRm(k,cn):undefined,g=buildGun(k,rm);try{attApply(g,k,attsFor(k),1)}catch(e){}sc.add(g);const bb=new THREE.Box3().setFromObject(g),ct=bb.getCenter(new THREE.Vector3()),sp=bb.getBoundingSphere(new THREE.Sphere()),fov=24,
   cam=new THREE.PerspectiveCamera(fov,1100/460,.05,60),dist=sp.radius/Math.sin(THREE.MathUtils.degToRad(fov/2))*.78,dv=new THREE.Vector3(...CU_VIEWS[view][1]).normalize();
  /* the camera looks along -x for the side view so the muzzle points left, like the reference */
  cam.position.copy(ct).addScaledVector(dv,dist);cam.up.set(0,view==2?0:1,view==2?-1:0);cam.lookAt(ct);cuRen.render(sc,cam);return CU.img[key]=cuRen.domElement.toDataURL('image/png')}catch(e){return CU.img[key]=''}}
function cuTile(k,c){if(c.anim)return null;if(!CU.tiles[c.n]){try{const t=tx[c.n]||(tx[c.n]=camoTex(c.c,c.s));CU.tiles[c.n]=t.image.toDataURL('image/png')}catch(e){CU.tiles[c.n]=''}}return CU.tiles[c.n]}
var cuNeed=(k,c)=>{if(c.progress)return c.progress;const w=wd(k),m=/^(\d+)/.exec(c.rq||'');if(c.pr)return[w.p,+(c.rq.match(/\d+/)||[1])[0]];if(c.rq&&/zombie kills$/.test(c.rq)&&m)return[w.z||0,+m[1]];if(c.rq&&/ kills$/.test(c.rq)&&m)return[w.k,+m[1]];if(/^reach round/.test(c.rq||''))return[prof.zbest||0,+c.rq.match(/\d+/)[0]];return[c.ok?1:0,1]};
function cuList(){
 const k=CU.k,z=CU.track==='zm',track=z?zcamos(k):camos(k),final=darkMatter(k);
 return {all:[...track,final],groups:[[z?'UNDEAD':'MILITARY',track.slice(0,6)],['SPECIAL',track.slice(6,9)],['MASTERY',track.slice(9)],['COMPLETIONIST',[final]]]};
}
function custOpen(k,track){CU.k=W[k]?k:'AR';if(track)CU.track=track;CU.tab='ch';CU.sel=prof.camo[CU.k]||null;CU.view=0;showMenuPanel('cust');custRender();$('#p-cust h2')?.focus({preventScroll:true})}
function custBack(){openMenuPanel(CU.back||'load')}
function custRender(){const e=$('#p-cust');if(!e)return;const k=CU.k,w=wd(k),{all,groups}=cuList(),eq=prof.camo[k]||'',cur=CU.sel&&all.find(c=>c.n==CU.sel)||null,tr=prof.trk;
 let info='';
 if(CU.tab=='ch'){if(cur){const[a,b]=cuNeed(k,cur),ok=cur.ok;info=`<h3>${cur.n.toUpperCase()}</h3><p class="st ${ok?'ok':'lk'}">${ok?'UNLOCKED':'LOCKED'}</p><p class="rq">${ok?(eq==cur.n?'Equipped on this weapon.':'Select it to equip it on this weapon.'):'Requirement: '+cur.rq}</p>${ok?'':`<div class="pg"><i style="width:${Math.min(100,a/b*100)}%"></i><span>${Math.min(a,b)} / ${b}</span></div>`}`}
  else info=`<h3>DEFAULT</h3><p class="st ok">${eq?'':'EQUIPPED'}</p><p class="rq">The weapon's standard finish.</p>`}
 else info=`<h3>WEAPON PRESTIGE</h3><p class="st ${w.p?'ok':'lk'}">PRESTIGE ${w.p} / 3</p><p class="rq">Reach weapon level 20 (${wlv(k)} / 20), then prestige it to earn Ember, Frost and Aurora.</p>${wlv(k)==20&&w.p<3?'<button class="big" data-cupr="1">Prestige weapon</button>':''}`;
 const tile=(c)=>{const img=cuTile(k,c),sel=cur&&cur.n==c.n,isEq=eq==c.n,t=tr==k+':'+c.n;return `<button class="ct ${sel?'sel':''} ${c.ok?'':'lk'} ${c.anim?'an':''}" data-cut="${c.n}" title="${c.n}${c.ok?'':' (locked)'}"><span class="sw" style="${img?`background-image:url(${img})`:`--c:${c.c}`}"></span>${c.ok?'':'<u>🔒</u>'}${isEq?'<em>EQUIPPED</em>':''}${t?'<em class="tk">TRACKED</em>':''}</button>`};
 const tc=all.filter(c=>c.ok).length;
 e.innerHTML=`<div class="cu"><div class="cu-top"><div class="cu-crumb"><button class="text-button back-link" data-cuact="back">Back to ${app==='zm'?'Play':'Loadout'}</button><h2 tabindex="-1">Weapon camos</h2></div>
  <div class="cu-tabs"><button data-cutab="ch" class="${CU.tab=='ch'?'on':''}">CHALLENGES</button><button data-cutab="pr" class="${CU.tab=='pr'?'on':''}">WEAPON PRESTIGE</button></div>
  <div class="cu-wsel"><button data-cuw="-1">‹</button><span>${nm(k)} <i>Lv ${wlv(k)}${w.p?' ★'+w.p:''}</i></span><button data-cuw="1">›</button></div></div>
  <div class="cu-main"><div class="cu-stage"><img src="${cuPreview(k,CU.tab=='ch'?(cur?cur.n:eq||''):(eq||''),CU.view)}" alt=""><b>${CU_VIEWS[CU.view][0]}</b></div><aside class="cu-info">${info}</aside></div>
  <div class="cu-bot"><div class="cu-modes"><button data-cutr="mp" class="${CU.track=='mp'?'on':''}">MULTIPLAYER</button><button data-cutr="zm" class="${CU.track=='zm'?'on':''}">ZOMBIES</button></div>
  <div class="cu-groups">${groups.map(([n,l],gi)=>`<div class="cg"><h4>${n}</h4><div class="cr">${gi==0?`<button class="ct ${!cur?'sel':''}" data-cut="" title="Default"><span class="sw" style="--c:#2a3036"></span>${eq?'':'<em>EQUIPPED</em>'}</button>`:''}${l.map(tile).join('')}</div></div>`).join('')}</div>
  <div class="cu-btns"><button data-cuact="track">TRACK NEXT CAMO (${tc}/${all.length})</button><button data-cuact="view">PREVIEW WEAPON</button><button data-cuact="weap">WEAPONS</button></div>${tr?`<p class="cu-trk">Tracking: ${tr.split(':')[1]} on ${nm(tr.split(':')[0])}</p>`:''}</div></div>`}
function custWeapons(){const e=$('#p-cust');const keys=Object.keys(W);e.querySelector('.cu-main').innerHTML=`<div class="cu-wlist">${keys.map(x=>`<button class="${x==CU.k?'on':''}" data-cuw2="${x}"><b>${nm(x)}</b><i>Lv ${wlv(x)}</i></button>`).join('')}</div>`}
document.addEventListener('click',e=>{const t=e.target;
 const op=t.closest('[data-cust]');if(op){e.stopImmediatePropagation();CU.back='load';custOpen(op.dataset.cust=='s'?L.s||L.p:L.p,'mp');return}
 const zc=t.closest('#nav button[data-p="cust"]');if(zc){CU.back='zplay';custOpen(CU.k,'zm');return}
 const pn=t.closest('#p-cust');if(!pn)return;
 const a=t.closest('[data-cuact]');if(a){const v=a.dataset.cuact;if(v=='back')custBack();else if(v=='view'){CU.view=(CU.view+1)%CU_VIEWS.length;custRender()}else if(v=='weap')custWeapons();else if(v=='track'){const{all}=cuList(),nx=all.find(c=>!c.ok);prof.trk=nx?CU.k+':'+nx.n:'';if(nx)CU.sel=nx.n;save();custRender()}return}
 const tab=t.closest('[data-cutab]');if(tab){CU.tab=tab.dataset.cutab;custRender();return}
 const w=t.closest('[data-cuw]');if(w){const ks=Object.keys(W),i=(ks.indexOf(CU.k)+ +w.dataset.cuw+ks.length)%ks.length;CU.k=ks[i];CU.sel=prof.camo[CU.k]||null;custRender();return}
 const w2=t.closest('[data-cuw2]');if(w2){CU.k=w2.dataset.cuw2;CU.sel=prof.camo[CU.k]||null;custRender();return}
 const tr=t.closest('[data-cutr]');if(tr){CU.track=tr.dataset.cutr;CU.sel=prof.camo[CU.k]||null;custRender();return}
 const pr=t.closest('[data-cupr]');if(pr){wpres(CU.k);custRender();return}
 const c=t.closest('[data-cut]');if(c){const n=c.dataset.cut,{all}=cuList(),cm=all.find(x=>x.n==n);if(!n){prof.camo[CU.k]='';CU.sel=null;save();custRender();return}
  CU.sel=n;if(cm&&cm.ok){prof.camo[CU.k]=n;save()}custRender()}},true);
/* the weapon preview opens in a different view each time Preview weapon is pressed; double click is kept as a harmless alias for click */
;
/* ######## haptics.js ######## */
/* ===================== haptics.js ===================== */
/* ---------- controller vibration, on a gamepad (dual rumble) and in VR (the controller that holds the weapon pulses when you fire, both pulse when you are hurt).
   Triggers: every shot (strength follows the weapon's kick), taking damage, explosions near you (by distance), melee swings, reloads, grenades, kills, death, armor plates,
   field upgrade, landing hard. Settings: Controller vibration On / Off. ---------- */
var HAP={on:1,last:0};try{HAP.on=localStorage.getItem('sdrill-vib')=='0'?0:1}catch(e){}
function hapPad(){return gpGet()}
function haptic(strong,ms,weak,hand){if(!HAP.on)return;strong=Math.max(0,Math.min(1,strong));weak=weak==null?strong*.65:Math.max(0,Math.min(1,weak));
 try{if(typeof xrS!='undefined'&&xrS){const hs=hand=='left'?['left']:hand=='both'?['left','right']:['right'];for(const h of hs){const c=typeof vrHand=='function'?vrHand(h):null,gp=c&&c.userData.gp;if(!gp)continue;const ha=gp.hapticActuators&&gp.hapticActuators[0];
    if(ha&&ha.pulse)ha.pulse(strong,ms);else if(gp.vibrationActuator&&gp.vibrationActuator.playEffect)gp.vibrationActuator.playEffect('dual-rumble',{startDelay:0,duration:ms,strongMagnitude:strong,weakMagnitude:weak})}return}
  const p=hapPad();if(!p)return;const va=p.vibrationActuator;if(va&&va.playEffect)va.playEffect('dual-rumble',{startDelay:0,duration:ms,strongMagnitude:strong,weakMagnitude:weak});else if(p.hapticActuators&&p.hapticActuators[0]&&p.hapticActuators[0].pulse)p.hapticActuators[0].pulse(strong,ms)}catch(e){}}
/* hooks */
{const _gs=gunSnd;gunSnd=function(w){_gs.apply(this,arguments);const n=performance.now();if(n-HAP.last<25)return;HAP.last=n;if(w?.k==='HCA'){haptic(1,145,.82,'right');return}const rc=w&&w.rc||1,heavy=w&&(w.k=='RL'||w.k=='SN'||w.k=='SG'||w.k=='CY');haptic(Math.min(1,.18+rc*.3+(heavy?.35:0)),heavy?110:48,Math.min(1,.12+rc*.2),'right')}}
{const _h=hurt;hurt=function(d,b,bullet){const was=P.dead;_h.apply(this,arguments);if(!was&&(!bullet||mode==='Zombies'))haptic(Math.min(1,.35+(d||0)/70),130,.8,'both')}}
{const _b=boom;boom=function(p,g){_b.apply(this,arguments);if(g&&g.tac)return;const D=p.distanceTo(C.position),v=1/(1+D*.14);if(v>.12)haptic(Math.min(1,v*1.3),Math.round(160+v*260),v,'both')}}
{const _m=melee;melee=function(){const t=mn;_m.apply(this,arguments);if(mn!=t)haptic(.55,90,.7,'right')}}
{const _rb=rifleBash;rifleBash=function(){const t=mn;_rb.apply(this,arguments);if(mn!=t)haptic(.35,70,.4,'right')}}
{const _sr=startRel;startRel=function(){_sr.apply(this,arguments);haptic(.14,60,.2,'right');setTimeout(()=>haptic(.22,45,.3,'right'),700)}}
{const _tg=throwG;throwG=function(){const g=gc;_tg.apply(this,arguments);if(gc!=g)haptic(.3,80,.4,'right')}}
{const _d=die;die=function(){const was=P.dead;_d.apply(this,arguments);if(!was)haptic(1,420,1,'both')}}
{const _fk=featKill;featKill=function(){_fk.apply(this,arguments);haptic(.3,55,.55,'right')}}
{const _fu=actField;actField=function(){const n=ST.fieldCd;_fu.apply(this,arguments);if(ST.fieldCd>n)haptic(.5,220,.5,'both')}}
/* settings control */
{const l=document.createElement('label');l.innerHTML='Controller vibration<select id="vib"><option value="1">On</option><option value="0">Off</option></select>';const s=document.querySelector('#p-set');if(s){const g=document.querySelector('#gq');g&&g.parentElement?g.parentElement.after(l):s.appendChild(l);const v=l.querySelector('select');v.value=HAP.on?'1':'0';v.onchange=()=>{HAP.on=+v.value;try{localStorage.setItem('sdrill-vib',v.value)}catch(e){}if(HAP.on)haptic(.6,120,.6,'both')}}}
/* ---------- every setting is in BOTH the main Settings panel and the pause menu, always in sync and saved on this device ----------
   Aim assist, Look sensitivity, Field of view, Brightness, Volume, Screen shake, Graphics, Motion blur, FPS limit and counter, Controller vibration and VR mode. ---------- */
{const q=s=>document.querySelector(s),sv=(k,v)=>{try{localStorage.setItem(k,String(v))}catch(e){}},ld=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}};
 const SP=q('#p-set'),PC=q('#pause .card'),EX=q('#exit');
 const mkSel=(label,id,opts)=>{const l=document.createElement('label');l.innerHTML=label+'<select id="'+id+'">'+opts.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select>';return l};
 const mkRng=(label,id,min,max,step)=>{const l=document.createElement('label');l.innerHTML=label+'<input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'">';return l};
 const OO=[['1','On'],['0','Off']];
 /* ties several controls together: change any of them and all show the same value and set() runs */
 const link=(ids,set,init)=>{const els=ids.map(i=>q('#'+i)).filter(Boolean),apply=v=>{set(v);for(const e of els)e.value=String(v)};for(const e of els)e.addEventListener(e.type=='range'?'input':'change',()=>apply(e.value));if(init!=null)for(const e of els)e.value=String(init);return apply};
 /* Count rendered game frames, including the intervals skipped by the limiter. */
 const fe=document.createElement('div');fe.id='fpsc';document.body.appendChild(fe);let fOn=0,fLast=0,fAcc=0,fN=0;
 const resetFps=()=>{fLast=fAcc=fN=0;if(fOn)fe.textContent=''};
 const countFrame=t=>{
  if(fLast){
   fAcc+=t-fLast;fN++;
   if(fAcc>=500){fe.textContent=String(Math.round(fN*1000/fAcc));fAcc=fN=0}
  }
  fLast=t;
 };
 document.addEventListener('visibilitychange',resetFps);
 const fcRead=()=>{const a=String(ld('sdrill-fpscol','125,255,176')).split(',').map(n=>Math.max(0,Math.min(255,+n|0)));return a.length==3?a:[125,255,176]},fc=fcRead();
 const fcApply=()=>{const c='rgb('+fc[0]+','+fc[1]+','+fc[2]+')';fe.style.color=c;for(const w of document.querySelectorAll('.fcsw'))w.style.background=c;for(const w of document.querySelectorAll('.fcv'))w.textContent=fc.join(' · ')};
 let fcPv=0;const fcPreview=()=>{if(fOn)return;fe.style.display='block';fe.textContent='60';clearTimeout(fcPv);fcPv=setTimeout(()=>{if(!fOn)fe.style.display='none'},1800)};
 const fpsSet=v=>{fOn=+v?1:0;fe.style.display=fOn?'block':'none';onGameRender=fOn?countFrame:null;resetFps()};
 /* --- build the missing controls --- */
 const gq=q('#gq'),brL=q('#br')&&q('#br').parentElement;
 const gqOpts=gq?[...gq.options].map(o=>[o.value,o.textContent]):[['high','Ultra'],['med','Medium'],['low','Low']];
 const mbl=mkSel('Motion blur','mbl',OO),mbl2=mkSel('Motion blur','mbl2',OO),fps=mkSel('FPS counter','fps',OO),fps2=mkSel('FPS counter','fps2',OO),vib2=mkSel('Controller vibration','vib2',OO),gq2=mkSel('Graphics','gq2',gqOpts),
  vl3=mkRng('Master volume','vl3',0,1,.05),sk3=mkRng('Screen shake','sk3',0,1,.1);
 const fpsLimitRows=['fpsLimit','fpsLimit2'].map(id=>{
  const row=mkRng('FPS limit ',id,fpsLimitMin,fpsLimitUnlimited,1),value=document.createElement('span');
  const input=row.querySelector('input');
  input.setAttribute('aria-label','FPS limit');
  row.insertBefore(value,input);
  return {row,value,input};
 });
 const [limitMain,limitPause]=fpsLimitRows;
 const mkRgb=sfx=>{const d=document.createElement('div');d.className='rgbrow';d.innerHTML='FPS counter colour <span class="fcsw"></span><div class="rgb3"><input id="fpcr'+sfx+'" class="cr" type="range" min="0" max="255" step="1" aria-label="Red"><input id="fpcg'+sfx+'" class="cg" type="range" min="0" max="255" step="1" aria-label="Green"><input id="fpcb'+sfx+'" class="cb" type="range" min="0" max="255" step="1" aria-label="Blue"></div><em class="fcv"></em>';return d},rgbM=mkRgb(''),rgbP=mkRgb('2');
 const vrL2=mkSel('VR headset mode','vrm2',[['0','Off'],['1','On (enter VR when a match starts)']]);vrL2.id='vrL2';vrL2.style.display='none';
 if(SP){if(brL){brL.after(vl3);vl3.after(sk3)}else{SP.appendChild(vl3);SP.appendChild(sk3)}const anchor=gq&&gq.parentElement;if(anchor)anchor.after(mbl,limitMain.row,fps,rgbM);else SP.append(mbl,limitMain.row,fps,rgbM)}
 if(PC&&EX)EX.before(gq2,mbl2,limitPause.row,fps2,rgbP,vib2,vrL2);
 /* --- values: restore what was saved, then link every pair --- */
 vol=PlayerAudio.master;shk=+ld('sdrill-shk',shk);
 link(['vl','vl3'],v=>PlayerAudio.set('master',v),vol);link(['sk','sk3'],v=>{shk=+v;sv('sdrill-shk',v)},shk);
 PlayerAudio.subscribe((name,value)=>{
  if(name!=='master')return;
  vol=value;
  for(const id of ['vl','vl3'])q('#'+id).value=value;
 });
 SP.insertAdjacentHTML('beforeend',PlayerAudio.controls());
 EX.insertAdjacentHTML('beforebegin',PlayerAudio.controls());
 PlayerAudio.bind(SP);PlayerAudio.bind(PC);
 if(gq){gq.onchange=null;link(['gq','gq2'],v=>setGfx(v),gq.value||gfxQ)}else link(['gq2'],v=>setGfx(v),gfxQ);
 link(['mbl','mbl2'],v=>{LX.mblur=+v;sv('sdrill-mblur',v)},LX.mblur?1:0);
 const savedLimit=Number(ld('sdrill-fps-limit',fpsLimitUnlimited));
 const limit=Number.isInteger(savedLimit)&&savedLimit>=fpsLimitMin&&savedLimit<=fpsLimitUnlimited?savedLimit:fpsLimitUnlimited;
 const applyLimit=link(['fpsLimit','fpsLimit2'],v=>{
  setFrameLimit(v);resetFps();sv('sdrill-fps-limit',v);
  const label=+v===fpsLimitUnlimited?'Unlimited':v+' FPS';
  for(const {input,value} of fpsLimitRows){value.textContent='· '+label;input.setAttribute('aria-valuetext',label)}
 },limit);
 applyLimit(limit);
 const fv0=ld('sdrill-fps','0');link(['fps','fps2'],v=>{fpsSet(v);sv('sdrill-fps',v)},fv0);fpsSet(+fv0);
 for(const[i,id]of[[0,'fpcr'],[1,'fpcg'],[2,'fpcb']])link([id,id+'2'],v=>{fc[i]=Math.max(0,Math.min(255,+v|0));sv('sdrill-fpscol',fc.join(','));fcApply();fcPreview()},fc[i]);fcApply();
 const vb=q('#vib');if(vb)vb.onchange=null;link(['vib','vib2'],v=>{HAP.on=+v;sv('sdrill-vib',v);if(HAP.on&&typeof haptic=='function')haptic(.6,120,.6,'both')},HAP.on?1:0);
 link(['vrm','vrm2'],v=>{vrMode=+v;sv('sd-vr',v)},null);
 /* every time the pause menu opens: bring the controls up to date (the VR option only exists on devices with a headset) */
 const _sp=showPause;showPause=function(){_sp.apply(this,arguments);const vl=q('#vrL'),m=q('#vrm'),m2=q('#vrm2');if(vl&&m2){vrL2.style.display=vl.style.display;if(m)m2.value=m.value}const g=q('#gq'),g2=q('#gq2');if(g&&g2)g2.value=g.value;const b=q('#br'),b2=q('#br2');if(b&&b2)b2.value=b.value;const v=q('#vl');if(v)v.value=String(vol);const k=q('#sk');if(k)k.value=String(shk)}}
;
/* ######## oitc.js ######## */
/* ===================== oitc.js ===================== */
/* ---------- One in the Chamber: everyone spawns with a pistol holding a single bullet and three lives. Any hit kills (you and the bots), each kill earns one bullet back, melee kills as well,
   and with no bullets left you still have your melee. Run out of lives and you are out. Last one standing wins. In private matches the host's bots take part, the other players are
   tracked through an 'oi' message when someone runs out of lives. The bot count comes from the private match slider. ---------- */
var OI={on:0,lives:3};
var oiMode=()=>mode=='One in the Chamber';
{const _s=startGame;startGame=function(){if(!netOn)PBOTS=window.SD_MOD_SESSION?(modRules.bots??null):null;_s.apply(this,arguments);OI.on=oiMode()?1:0;if(!OI.on)return;OI.lives=3;OI.sent=0;
  /* one pistol, one bullet, a pocket of nothing else */
  wp=[{k:'CT',...eff('CT',[]),d:999}];wp[0].m=8;wp[0].mag=1;wp[0].res=0;wp[0].rs=0;cur=0;rel=0;gc=0;ST.tN=0;setGun();
  for(const b of bots){if(b.net)continue;b.mhp=b.hp=1;b.msh=b.sh=0;b.dc=0;setHeld(b,'CT')}msg('One in the Chamber · 3 lives',2.5)}}
function oiBullet(){const w=cw();if(!w)return;const n_=performance.now();if(n_-(OI.bt||0)<80)return;OI.bt=n_;w.mag=Math.min(w.m,w.mag+1);beep(1200,.08,'triangle',.06);msg('+1 bullet · '+w.mag+' in the chamber',1.4)}
{const _fk=featKill;featKill=function(){_fk.apply(this,arguments);if(OI.on)oiBullet()}}
{const _h=hurt;hurt=function(d,b,bullet){if(OI.on&&d>0&&!P.dead){P.sh=0;P.hp=0;d=1e4}_h.call(this,d,b,bullet)}}
{const _sr=startRel;startRel=function(){if(OI.on)return;_sr.apply(this,arguments)}}
{const _d=die;die=function(){const was=P.dead;_d.apply(this,arguments);if(!OI.on||was)return;OI.lives--;if(OI.lives<=0){if(netOn&&!OI.sent){OI.sent=1;netSend({t:'oi',out:myId})}setTimeout(()=>endGame(netOn?'Eliminated':'Out of lives'),1400)}}}
{const _r=respawn;respawn=function(){_r.apply(this,arguments);if(OI.on&&wp[0]){wp[0].mag=1;wp[0].res=0;msg('Lives left: '+OI.lives,1.4)}}}
/* bots that used their three lives stay dead */
{const _sp=spawn;spawn=function(b){if(OI.on&&!b.net&&(b.dc||0)>=3){b.al=0;b.out=1;b.m.visible=false;b.rt=1e9;return}_sp.apply(this,arguments)}}
function oiTick(dt){const aiLeft=bots.filter(b=>!b.net&&!b.out).length,humans=bots.filter(b=>b.net&&!b.hb&&!b.out).length,left=aiLeft+humans;
 setObjectiveText(`Lives ${Math.max(0,OI.lives)} · Kills ${kills} · Opponents left ${left}`);
 if(P.dead&&OI.lives<=0)return;
 if(!netOn||isHost){if(left==0&&OI.lives>0)endGame('Victory');else if(netOn&&OI.lives<=0&&left<=1&&!over)endGame(left==1?(bots.find(b=>b.net&&!b.hb&&!b.out)||{nm:'A player'}).nm+' wins':'Defeat')}}

/* private match: the bot slider is shown for every mode except players-only free-for-all and zombies */
{const sl=$('#pbots'),pm=$('#pmode');if(sl){sl.oninput=()=>{$('#pbv').textContent=sl.value};const upd=()=>{const L_=$('#pbL');if(L_&&pm&&pm.value=='Private')L_.style.opacity=.45;else if(L_)L_.style.opacity=1};if(pm)pm.addEventListener('change',upd);upd()}}
;

/* Mirror the main settings in the pause menu and forward changes to the original controls. */
{const q=s=>document.querySelector(s),mirrors=[];
 const keyOf=l=>{let t='';for(const n of l.childNodes)if(n.nodeType==3)t+=n.textContent;t=t.trim();return t||l.textContent.trim().slice(0,40)};
 const pull=()=>{for(const m of mirrors){const[c,cc,l,cp]=m;if(c.type=='checkbox')cc.checked=c.checked;else cc.value=c.value;cp.style.display=l.style.display}};
 const mirrorRest=()=>{const SP=q('#p-set'),PC=q('#pause .card'),EX=q('#exit');if(!SP||!PC||!EX)return;const have=new Set([...PC.querySelectorAll('label,.rgbrow')].map(keyOf));
  for(const l of SP.querySelectorAll('label')){const k=keyOf(l);if(!k||have.has(k)||l.dataset.mir)continue;const c=l.querySelector('select,input');if(!c)continue;l.dataset.mir='1';have.add(k);
   const cp=l.cloneNode(true);cp.removeAttribute('id');const cc=cp.querySelector('select,input');cc.removeAttribute('id');if(c.type=='checkbox')cc.checked=c.checked;else cc.value=c.value;cp.style.display=l.style.display;
   const ev=c.type=='range'?'input':'change';
   cc.addEventListener(ev,()=>{if(c.type=='checkbox')c.checked=cc.checked;else c.value=cc.value;c.dispatchEvent(new Event(ev,{bubbles:true}))});
   c.addEventListener(ev,()=>{if(c.type=='checkbox')cc.checked=c.checked;else cc.value=c.value});
   EX.before(cp);mirrors.push([c,cc,l,cp])}};
 addEventListener('load',mirrorRest);const _sp3=showPause;showPause=function(){mirrorRest();_sp3.apply(this,arguments);pull()}}

/* Player identity. Peers exchange card IDs and bounded shape layers. */
const DARK_OPS_CARD='cinderHorizon';
const IDR_CARDS = {
 [DARK_OPS_CARD]:{name:'Cinder Horizon',ink:'#ffbd70',shade:'#342015'},
 field: {theme:'field',name:'Field Issue', ink:'#84d2cc', shade:'#244842', art:'M190 58 248 8H316L252 58ZM244 58 291 16H344L298 58Z'},
 breach: {theme:'breach',name:'Breach Point', ink:'#ffb175', shade:'#753a29', art:'M179 58 213 9H235L213 38H252L233 58ZM240 58 276 0H310L283 39H320L301 58Z'},
 iron: {theme:'iron',name:'Iron Standard', ink:'#ffda86', shade:'#76572d', art:'M222 3H310V31L265 56 222 31ZM236 10H296V27L265 45 236 27Z M244 14H286L265 36Z'},
 sight: {theme:'sight',name:'Clear Sight', ink:'#9ad7ff', shade:'#254c78', art:'M260 4A26 26 0 1 0 260 56 26 26 0 1 0 260 4ZM260 11A19 19 0 1 1 260 49 19 19 0 1 1 260 11Z M258 0H262V21H258ZM258 39H262V60H258ZM230 28H251V32H230ZM269 28H290V32H269Z'},
 zero: {theme:'zero',name:'Absolute Zero', ink:'#c3e9ff', shade:'#274a70', art:'M200 58 231 13 246 29 269 1 315 58H290L269 27 251 52 234 32 218 58Z M178 58 195 34 208 50 201 58Z'},
 summit: {theme:'summit',name:'High Ground', ink:'#d7eb85', shade:'#535d30', art:'M182 58 218 34 233 42 272 4 325 58H309L272 18 251 48 239 47 226 58Z M255 58 273 34 293 58Z'},
 dominion: {theme:'dominion',name:'Dominion', ink:'#f9cf78', shade:'#714221', art:'M219 15 244 29 265 7 286 29 311 15 301 42H229ZM233 48H297V54H233Z M259 30 265 23 271 30 265 37Z'},
 ribbons: {theme:'ribbons',name:'Ribbon Rack', ink:'#f4a9c8', shade:'#6a3857', art:'M216 2H238V37L227 49 216 37ZM247 2H271V44L259 58 247 44ZM280 2H302V37L291 49 280 37Z'},
 laurels: {theme:'laurels',name:'Laureate', ink:'#c4b3ff', shade:'#513a77', art:'M254 55C228 51 218 31 223 11 233 16 236 26 233 34 239 32 244 37 243 43 251 44 253 49 254 55ZM270 55C296 51 306 31 301 11 291 16 288 26 291 34 285 32 280 37 281 43 273 44 271 49 270 55ZM262 9 269 22 282 24 273 34 275 47 262 41 249 47 251 34 242 24 255 22Z'}
};
const IDR_SHAPES = [
 ['Shield','M9 8H91V56Q91 76 50 96 9 76 9 56Z'],
 ['Chevron','M4 78 50 14 96 78H71L50 48 29 78Z'],
 ['Diamond','M50 3 97 50 50 97 3 50Z'],
 ['Circle','M50 4a46 46 0 1 0 0 92 46 46 0 1 0 0-92Z'],
 ['Ring','M50 4a46 46 0 1 0 0 92 46 46 0 1 0 0-92Zm0 15a31 31 0 1 1 0 62 31 31 0 1 1 0-62Z'],
 ['Star','M50 4 64 32 95 37 73 59 78 92 50 77 22 92 27 59 5 37 36 32Z'],
 ['Lightning','M56 3 16 58H46L40 98 85 40H57L66 3Z'],
 ['Wing','M1 19 96 47 77 69 24 53 21 45 63 50 9 35Z'],
 ['Crescent','M75 11a44 44 0 1 0 0 78C43 95 25 68 29 49 32 29 48 15 75 11Z'],
 ['Flame','M52 4c12 23 39 36 39 57a41 41 0 0 1-82 0c0-15 11-28 18-37 1 16 8 21 12 21-1-17 5-29 13-41Zm2 55c-5 10-15 19-15 25a14 14 0 0 0 28 0c0-9-7-15-13-25Z'],
 ['Crosshair','M42 5H58V31H42ZM42 69H58V95H42ZM5 42H31V58H5ZM69 42H95V58H69ZM50 40 60 50 50 60 40 50Z'],
 ['Bar','M4 35H96V65H4Z'],
 ['Square','M8 8H92V92H8Z'],
 ['Triangle','M50 4 98 93H2Z'],
 ['Hexagon','M25 7H75L100 50 75 93H25L0 50Z'],
 ['Heart','M50 92 12 54C-17 25 23-9 50 25 77-9 117 25 88 54Z'],
 ['Arrow','M48 6 97 50 48 94V69H5V31H48Z'],
 ['Burst','M51 1 63 30 88 11 84 40 100 50 82 62 90 90 64 77 50 99 37 77 9 91 19 62 0 49 17 38 11 11 38 29Z']
];
const IDR_CLASSIC_SHAPES=12;
const IDR_COLORS = [
 ['Ivory','#f2f3e8'], ['Graphite','#222c3a'], ['Amber','#ffbc57'], ['Ember','#ff7657'],
 ['Crimson','#e74462'], ['Cobalt','#7098fa'], ['Ice','#8fe8ff'], ['Mint','#65deb7'],
 ['Olive','#adc86b'], ['Violet','#ad91f4'], ['Pink','#f288bc'], ['Steel','#afbecc']
];
const IDR_PRESETS = {
 aegis: {name:'Aegis', layers:[[0,7,50,50,94,0,100],[0,1,50,50,77,0,100],[1,0,50,48,52,0,100]]},
 comet: {name:'Comet', layers:[[2,5,50,50,94,0,100],[6,0,50,50,63,14,100]]},
 eclipse: {name:'Eclipse', layers:[[3,9,50,50,86,0,100],[8,1,50,50,75,-22,100],[5,0,63,37,26,0,100]]},
 sunburst: {name:'Sunburst', layers:[[5,3,50,50,99,0,100],[4,2,50,50,58,0,100],[3,0,50,50,23,0,100]]},
 sentinel: {name:'Sentinel', layers:[[0,5,50,50,90,0,100],[0,1,50,50,75,0,100],[10,6,50,49,51,0,100]]},
 wings: {name:'Night Wings', layers:[[7,11,30,47,62,-19,100],[7,11,70,47,62,161,100],[2,1,50,52,54,0,100],[2,6,50,50,29,0,100]]}
};
const IDR_DEFAULT = {card:'field', emblem:'aegis'};
const IDR_MAX_LAYERS=48, IDR_MAX_POINTS=1700, IDR_STROKE_POINTS=160;
const IDR_RANGES=[
 {slot:2,name:'Position X',min:0,max:100,unit:'%'},
 {slot:3,name:'Position Y',min:0,max:100,unit:'%'},
 {slot:4,name:'Size',min:10,max:200,unit:'%'},
 {slot:5,name:'Rotation',min:-180,max:180,unit:'°'},
 {slot:6,name:'Opacity',min:1,max:100,unit:'%'}
];
const idrRGB=color=>typeof color==='string'&&/^#[a-f\d]{6}$/i.test(color);
const idrColor=color=>idrRGB(color)?color:IDR_COLORS[color][1];
const idrInt=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const idrPoints=layer=>layer[8]?.length/4||0;
function idrLayers(value){
 if(!Array.isArray(value)||value.length>IDR_MAX_LAYERS)return null;
 let points=0;
 for(const layer of value){
  if(!Array.isArray(layer)||(layer.length!==7&&layer.length!==9))return null;
  const [shape,color]=layer;
  if(!idrRGB(color)&&!idrInt(color,0,IDR_COLORS.length-1))return null;
  if(!IDR_RANGES.every(({slot,min,max})=>idrInt(layer[slot],min,max)))return null;
  if(layer.length===7){
   if(!idrInt(shape,0,IDR_SHAPES.length-1))return null;
  }else{
   const [, , , , , , ,width,path]=layer;
   if((shape!==-1&&shape!==-2)||!idrInt(width,1,35)||typeof path!=='string'||
      path.length<4||path.length>IDR_STROKE_POINTS*4||path.length%4||!/^[a-z0-9]+$/.test(path)||
      path.match(/../g).some(coord=>parseInt(coord,36)>1000))return null;
   points+=idrPoints(layer);
   if(points>IDR_MAX_POINTS)return null;
  }
 }
 return value.map(layer=>layer.slice());
}
function idrRead(value){
 const card=typeof value?.card==='string'&&hasOwn(IDR_CARDS,value.card)?value.card:IDR_DEFAULT.card;
 const layers=value?.emblem==='custom'?idrLayers(value.layers):null;
 const operator=operatorId(value?.operator);
 const extras={operator,charm:idrExtra('charm',value?.charm),title:idrExtra('title',value?.title),tracer:idrExtra('tracer',value?.tracer)};
 if(layers?.length)return {card,emblem:'custom',layers,...extras};
 const emblem=typeof value?.emblem==='string'&&hasOwn(IDR_PRESETS,value.emblem)?value.emblem:IDR_DEFAULT.emblem;
 return {card,emblem,...extras};
}
let idrSaved={...IDR_DEFAULT}, idrDraft=null, idrLayer=0, idrTab='gear';
function idrLocal(){
 const look=idrRead({...idrSaved,operator:passOperator(),charm:passExtra('charm'),title:passExtra('title'),tracer:passExtra('tracer')});
 if(!idrEmblemUnlocked(look.emblem)){look.emblem=IDR_DEFAULT.emblem;delete look.layers}
 if(!idrCardProgress(look.card).unlocked)look.card=IDR_DEFAULT.card;
 return look;
}
function idrCardProgress(id){
 if(!window.SD_ENGINE_MOD&&christmasReward('card',id))return {unlocked:christmasOwns('card',id)};
 if(window.SD_ENGINE_MOD)return {unlocked:SpartanMod.profile.cosmetics.owned().cards?.includes(id)===true};
 if(id===DARK_OPS_CARD)return {unlocked:darkOpsCardEarned()};
 const challenge=CHC.find(c=>c[5].includes(id));
 if(!challenge){
  const tier=passRewardTier('card',id);
  return tier?{unlocked:passOwns('card',id),title:'Battle Pass · Tier '+tier,progress:Math.min(tier,passTier()),goal:tier}:{unlocked:true};
 }
 const index=challenge[5].indexOf(id);
 const progress=Math.min(CHST.c[challenge[2]]||0,challenge[3][index]);
 return {
  unlocked:(CHST.tier[challenge[0]]||0)>index,
  title:challenge[1]+' '+CH_TIERS[index], progress, goal:challenge[3][index]
 };
}
function idrCommit(look){
 idrSaved=look;profileHeading();
 let wrote=true;
 try{localStorage.setItem('sd-identity',JSON.stringify(look))}catch(e){wrote=false}
 if(net&&app==='mp'){
  netSend({t:'identity',look:idrLocal()});
  lobbyList();
 }
 return wrote;
}
let idrMaskSerial=0;
function idrEmblemArt(layers,editing=false){
 let art='',defs='';
 const prefix=layers.some(layer=>layer[0]===-2)?'idr-cut-'+(++idrMaskSerial)+'-':'';
 layers.forEach(([shape,color,x,y,size,angle,opacity,width,points],i)=>{
  const transform='translate('+x+' '+y+') rotate('+angle+') scale('+(size/100)+') translate(-50 -50)';
  const tag=' transform="'+transform+'" opacity="'+opacity/100+'"'+(editing?' data-ink-layer="'+i+'"':'');
  if(shape>=0){
   art+='<path fill="'+idrColor(color)+'" fill-rule="evenodd" d="'+IDR_SHAPES[shape][1]+'"'+tag+'/>';
   return;
  }
  const xy=points.match(/../g).map(coord=>parseInt(coord,36)/10);
  let path='M'+xy[0]+' '+xy[1];
  for(let j=2;j<xy.length-2;j+=2)path+=' Q'+xy[j]+' '+xy[j+1]+' '+(xy[j]+xy[j+2])/2+' '+(xy[j+1]+xy[j+3])/2;
  path+=' L'+(xy.at(-2)+(xy.length===2?.001:0))+' '+xy.at(-1);
  const stroke='<path fill="none" stroke="'+(shape===-2?'black':idrColor(color))+'" stroke-width="'+width+
   '" stroke-linejoin="round" stroke-linecap="round" d="'+path+'"'+tag+'/>';
  if(shape===-1)art+=stroke;
  else if(art){
   const id=prefix+i;
   defs+='<mask id="'+id+'" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="white"/>'+stroke+'</mask>';
   art='<g mask="url(#'+id+')">'+art+'</g>';
  }
 });
 return '<svg class="idr-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false">'+(defs?'<defs>'+defs+'</defs>':'')+art+'</svg>';
}
const IDR_SIGNATURE_ART={
 field:{scene:'M0 42 35 33 66 37 93 24 124 30 160 12 185 24 219 14 259 21 285 9 320 17V60H0Z',
  detail:'M0 48 43 41 70 45 97 31 126 38 164 21 188 34 214 24 259 31 289 17 320 25M0 54 46 49 76 53 102 39 126 46 164 29 189 42 216 32 263 39 290 25 320 32M168 60 182 53 214 54 247 46 280 56 320 47'},
 breach:{scene:'M75 60 143 0H238L171 60ZM213 60 283 0H320V60Z',
  detail:'M110 60 175 0M123 60 188 0M133 60 198 0M175 60 243 0M227 60 294 0M251 60 319 0M48 15H105M34 22H100M19 30H89',motion:'breach'},
 iron:{scene:'M0 8H320V13H0ZM0 47H320V52H0ZM188 0H204V60H188ZM318 0H320V60H318Z',
  detail:'M6 12H192V49H6ZM12 18H185V43H12ZM207 15H315V45H207ZM22 30H171M25 25V35M161 25V35',motion:'foil'},
 sight:{scene:'M0 27H320V33H0ZM249 0H271V60H249Z',
  detail:'M10 30H320M260 0V60M214 30a46 46 0 0 1 92 0M223 30a37 37 0 0 0 74 0M48 18V42M78 23V37M108 23V37M138 18V42M168 23V37M198 23V37',motion:'scan'},
 zero:{scene:'M0 0H92L176 60H81ZM98 0H198L211 60H176ZM258 0H320V60H299Z',
  detail:'M3 6 48 30 24 47 72 60M73 0 68 22 105 37 121 60M105 37 151 24 168 0M151 24 182 60M288 0 266 17 284 39 276 60M284 39 320 26'},
 summit:{scene:'M0 48 45 32 78 40 129 13 161 36 208 22 235 28 271 9 320 41V60H0Z',
  detail:'M0 54 47 43 82 50 127 23 164 45 210 33 234 41 272 20 316 50M13 60 49 51 85 57 130 36 161 54 209 43 246 53 273 35 308 56'},
 dominion:{scene:'M97 60 149 0H165L114 60ZM129 60 181 0H188L136 60ZM182 60 232 0H320V60Z',
  detail:'M10 16H88L103 30 88 44H10M16 20H72L81 30 72 40H16M198 55H319M198 6H319',motion:'foil'},
 ribbons:{scene:'M32 0H76V38L54 53 32 38ZM82 0H111V43L96 55 82 43ZM118 0H151V38L135 50 118 38ZM159 0H187V45L173 56 159 45Z',
  detail:'M39 0V36L54 46 69 36V0M90 0V40L96 46 104 40V0M125 0V35L135 42 144 35V0M165 0V42L173 48 181 42V0'},
 laurels:{scene:'M128 60C199 4 206 5 260 4 307 5 316 28 320 60ZM0 60V0H51L27 60Z',
  detail:'M153 58C164 26 199 1 225 5M173 41l-4-14m9 9 13-3m-7-4 1-12m11 7 12-2m-5-3 4-10M269 0v5m27 6-5 6m22 7-7 3m14 14-7 1'},
 signal:{scene:'M0 60V27L56 41 110 22 148 38 204 25 232 44 276 31 320 52V60Z',
  detail:'M200 42Q266-14 320 42M219 40Q267-3 314 42M238 35Q268 11 297 36M6 8H32M18 3V14',motion:'signal'},
 afterglow:{scene:'M0 24H320V41H0ZM0 46H320V50H0ZM0 54H320V57H0Z',
  detail:'M10 60 204 33H320M58 60 218 33M114 60 231 33M165 60 246 33M219 60 259 33M269 60 274 33M319 60 289 33',motion:'drift'}
};
let darkOpsCloudTexture='';
function darkOpsCloudArt(){
 if(!darkOpsCloudTexture){
  const canvas=document.createElement('canvas');canvas.width=480;canvas.height=120;
  const ctx=canvas.getContext('2d'),photo=ctx.createImageData(canvas.width,canvas.height);
  const random=MK.rnd(40671),noiseGrid=Float32Array.from({length:4096},()=>random());
  const noiseAt=(x,y)=>{
   const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
   const dot=(dx,dy)=>noiseGrid[((j+dy)&63)*64+((i+dx)&63)];
   return (dot(0,0)*(1-u)+dot(1,0)*u)*(1-v)+(dot(0,1)*(1-u)+dot(1,1)*u)*v;
  };
  const fog=(x,y)=>.54*noiseAt(x,y)+.28*noiseAt(x*2.37+8,y*2.37)+.13*noiseAt(x*5.21,y*5.21+2)+.05*noiseAt(x*13.6,y*13.6);
  const soft=(v,w)=>Math.exp(-(v*v)/(w*w));
  for(let j=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++){
   const x=i/479,y=j/119,u=x-.625,n=fog(x*19,y*8),d=fog(x*35+17,y*13+9)-.5,fine=noiseAt(x*217,y*61);
   const grit=.35+1.18*fog(x*70+4,y*40);
   const capY=.544+u*.035;
   const cap=soft(u,.26)*soft(y-capY+(n-.5)*.26,.14);
   const rim=Math.hypot((u+d*.014)/.319,(y-capY-(n-.5)*.16)/.145);
   const rimFire=soft(rim-1,.065)*(.27+.75*cl((y-.38)*5,0,1));
   const floor=soft(y-1.12+d*.12,.20)*soft(u,.32);
   const stemX=u+(n-.54)*.028;
   const stemSize=.012+Math.max(0,y-.71)*.07+Math.max(0,.69-y)*.042;
   const stem=soft(stemX,stemSize)*cl((y-.49)*20,0,1);
   const halo=soft(u,.375)*soft(y-.67,.42);
   const overhang=soft(u,.49)*soft(y-.29+d*.35,.19);
   const shadows=cl(1-cap*.73-overhang*.58,0,1);
   const heat=cl((rimFire*.99+stem*1.18+floor*.95+cap*.32)*grit*(.77+fine*.34),0,1);
   const ambient=(.19+n*.81)*(.44+halo*.56)*shadows;
   const index=(j*canvas.width+i)*4;
   photo.data[index]=11+88*ambient+219*Math.pow(heat,.69);
   photo.data[index+1]=7+38*ambient+201*Math.pow(heat,1.47);
   photo.data[index+2]=4+24*ambient+94*Math.pow(heat,3.1);
   photo.data[index+3]=255;
  }
  ctx.putImageData(photo,0,0);
  darkOpsCloudTexture=canvas.toDataURL('image/png');
  document.documentElement.style.setProperty('--dark-ops-cloud','url("'+darkOpsCloudTexture+'")');
 }
 return '<span class="idr-card-art dark-ops-cloud" aria-hidden="true"><i></i><b></b></span>';
}
function idrCardArt(card){
 if(card===IDR_CARDS[DARK_OPS_CARD])return darkOpsCloudArt();
 const art=card.sceneArt||IDR_SIGNATURE_ART[card.theme];
 return '<svg class="idr-card-art"'+(art.motion?' data-motion="'+art.motion+'"':'')+
  ' viewBox="0 0 320 60" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">'+
  '<path fill="currentColor" opacity=".17" d="'+art.scene+'"/>'+
  '<path fill="none" stroke="currentColor" stroke-width=".8" opacity=".52" d="'+art.detail+'"/>'+
  '<g class="idr-card-subject" fill="currentColor" fill-rule="evenodd">'+
  (art.subject?'<path d="'+art.subject+'"/>':'<path d="'+card.art+'"/>')+'</g>'+
  (art.motion?'<g class="idr-card-motion" aria-hidden="true">'+(
   art.motion==='signal'?'<circle cx="267" cy="29" r="15" fill="none" stroke="currentColor"/><circle cx="267" cy="29" r="21" fill="none" stroke="currentColor"/>':
   art.motion==='drift'?'<path d="M172 13h18m-67 11h30m126-12h42m-146 25h38m55 5h34m-196 9h46" fill="none" stroke="currentColor"/>':
   art.motion==='scan'?'<path d="M0 0V60M-7 0V60M-17 0V60" fill="none" stroke="currentColor"/>':
   '<path d="M-60 60 2 0H19L-43 60ZM-39 60 23 0H27L-34 60Z" fill="currentColor"/>')+'</g>':'')+'</svg>';
}
function idrEliminationArt(look){
 const card=IDR_CARDS[look.card];
 const layers=look.emblem==='custom'?look.layers:IDR_PRESETS[look.emblem].layers;
 return '<span class="idr-badge">'+idrEmblemArt(layers)+'</span>'+
  '<span class="elimination-banner" style="--idr-ink:'+card.ink+';--idr-shade:'+card.shade+'">'+idrCardArt(card)+'</span>';
}
function idrPlate(look, name, detail=''){
 const card=IDR_CARDS[look.card], custom=look.emblem==='custom';
 const emblem=custom?'Custom emblem':IDR_PRESETS[look.emblem].name;
 const layers=custom?look.layers:IDR_PRESETS[look.emblem].layers,title=PASS_TITLES[look.title]?.name;
 return '<span class="idr-plate" title="'+esc(card.name+' · '+emblem+(title?' · '+title:''))+'" style="--idr-ink:'+card.ink+';--idr-shade:'+card.shade+'">'+
  idrCardArt(card)+'<span class="idr-badge">'+idrEmblemArt(layers)+'</span>'+
  '<span class="idr-plate-text"><strong>'+esc(name)+'</strong><small>'+esc(detail||(title?card.name+' · '+title:card.name))+'</small></span></span>';
}
function idrBoardName(row, suffix=''){
 return row.look?idrPlate(row.look,row.nm+suffix):esc(row.nm+suffix);
}
function idrPreview(){
 $('#idr-equipped').innerHTML=idrPlate(idrLocal(),$('#nm').value.trim()||'Player');
}
function idrRenderCards(){
 const equipped=idrLocal().card;
 const cards=Object.entries(IDR_CARDS).filter(([id])=>idrCardProgress(id).unlocked).map(([id,card])=>{
  const selected=id===equipped,label=selected?'Equipped':'Equip calling card';
  return '<button class="idr-card-choice" data-idr-card="'+id+'" aria-pressed="'+selected+'">'+
   '<span class="idr-art-frame" style="--idr-ink:'+card.ink+';--idr-shade:'+card.shade+'">'+idrCardArt(card)+'</span>'+
   '<span class="idr-choice-caption"><strong>'+card.name+'</strong><small>'+label+'</small></span></button>';
 }).join('');
 return '<div class="idr-list-head"><h3>Calling cards</h3><button class="idr-button" data-idr-action="challenges">View challenges</button></div><div class="idr-card-grid">'+cards+'</div>';
}
function idrEmblemUnlocked(id){return !(passRewardTier('emblem',id)||christmasReward('emblem',id))||passOwns('emblem',id)}
function idrRenderEmblems(){
 const equipped=idrLocal().emblem;
 const presets=Object.entries(IDR_PRESETS).filter(([id])=>idrEmblemUnlocked(id));
 if(idrSaved.layers?.length)presets.push(['custom',{name:'Custom emblem',layers:idrSaved.layers}]);
 return '<div class="idr-list-head"><h3>Emblems</h3><button class="idr-button" data-idr-action="creator">'+(idrSaved.layers?'Edit custom emblem':'Create custom emblem')+'</button></div>'+
  '<div class="idr-emblem-grid">'+presets.map(([id,emblem])=>{
   const selected=id===equipped;
   return '<button class="idr-emblem-choice" data-idr-emblem="'+id+'" aria-pressed="'+selected+'"><span class="idr-badge">'+
    idrEmblemArt(emblem.layers)+'</span><strong>'+emblem.name+'</strong><small>'+(selected?'Equipped':'Equip emblem')+'</small></button>';
  }).join('')+'</div>';
}
function idrOptions(entries, selected){
 return entries.map(([name],i)=>'<option value="'+i+'"'+(selected===i?' selected':'')+'>'+name+'</option>').join('');
}
const idrEditor={tool:'brush',color:'#f2f3e8',width:5,opacity:100,shape:2,past:[],future:[],gesture:null};
const idrLayerName=layer=>layer[0]===-1?'Brush stroke':layer[0]===-2?'Eraser stroke':IDR_SHAPES[layer[0]][0];
const idrSnapshot=()=>({layers:idrDraft.map(layer=>layer.slice()),selected:idrLayer});
const idrPointCount=()=>idrDraft.reduce((total,layer)=>total+idrPoints(layer),0);
function idrRemember(snapshot=idrSnapshot()){
 idrEditor.past.push(snapshot);
 if(idrEditor.past.length>60)idrEditor.past.shift();
 idrEditor.future.length=0;
}
function idrHistory(action){
 const undo=action==='undo',from=undo?idrEditor.past:idrEditor.future,to=undo?idrEditor.future:idrEditor.past;
 if(!from.length)return;
 to.push(idrSnapshot());
 const {layers,selected}=from.pop();
 idrDraft=layers;idrLayer=selected;
 idrRender();
}
const idrTools=[
 ['select','Move','M8 2v12m-6-6h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6 2 8l2 2m8-4 2 2-2 2'],
 ['brush','Brush','m5 11 6-8a1.4 1.4 0 0 1 2 2l-7 7m-1-1c-3 0-1 3-3 3 3 1 5-1 4-2z'],
 ['eraser','Eraser','m3 9 6-6 5 5-6 6H6L3 11a1.4 1.4 0 0 1 0-2zm3-3 5 5m-3 3h6'],
 ['shape','Stamp','m8 2 6 6-6 6-6-6z']
];
function idrIcon(path){
 return '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function idrRenderCreator(){
 if(!idrDraft){
  idrDraft=idrLayers(idrSaved.layers)||[];
  idrLayer=idrDraft.length-1;
 }
 const {tool,width,opacity,shape,past,future}=idrEditor;
 const layer=idrDraft[idrLayer],count=idrDraft.length,full=count>=IDR_MAX_LAYERS;
 const disabled=condition=>condition?' disabled':'';
 const action=(id,name,off)=>'<button type="button" class="idr-button" data-idr-action="'+id+'"'+disabled(off)+'>'+name+'</button>';
 const select=(id,options,value)=>'<select id="'+id+'">'+idrOptions(options,value)+'</select>';
 const layerList=idrDraft.map((entry,i)=>{
  const selected=i===idrLayer,mark=entry[0]>=0?'<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+IDR_SHAPES[entry[0]][1]+'"/></svg>':
   idrIcon(idrTools[entry[0]===-1?1:2][2]);
  return '<button type="button" class="idr-button" data-idr-layer="'+i+'" aria-pressed="'+selected+'"><i style="--layer-color:'+
   (entry[0]===-2?'#9ba8bb':idrColor(entry[1]))+'">'+mark+'</i><span>'+idrLayerName(entry)+'</span></button>';
 }).reverse().join('');
 const controls=layer?IDR_RANGES.map(({slot,name,min,max,unit})=>'<label>'+name+' <output for="idr-'+slot+'">'+layer[slot]+unit+'</output>'+
  '<input id="idr-'+slot+'" type="range" data-idr-value="'+slot+'" min="'+min+'" max="'+max+'" value="'+layer[slot]+'"></label>').join(''):'';
 const color=tool==='select'&&layer?idrColor(layer[1]):idrEditor.color;
 const toolTitle={brush:'Brush',eraser:'Eraser',shape:'Stamp',select:layer?idrLayerName(layer):'Move'}[tool];
 const instruction={brush:'Drag to draw',eraser:'Erases the layers below',shape:'Click the canvas to stamp',select:'Drag to move artwork'}[tool];
 return '<div class="idr-editor">'+
  '<header class="idr-studio-bar"><div class="idr-history" aria-label="Edit history">'+action('undo','Undo',!past.length)+action('redo','Redo',!future.length)+'</div>'+
  '<div class="idr-editor-actions idr-presets"><select aria-label="Preset to load" id="idr-template"><option value="">Blank canvas</option>'+
  Object.entries(IDR_PRESETS).filter(([id])=>idrEmblemUnlocked(id)).map(([id,preset])=>'<option value="'+id+'">'+preset.name+'</option>').join('')+'</select>'+
  action('use-preset','Load preset')+'</div>'+action('save','Save and equip',!count)+'</header>'+
  '<section class="idr-editor-preview"><div class="idr-drawing-tools" role="group" aria-label="Drawing tools">'+idrTools.map(([id,name,path])=>
   '<button type="button" class="idr-button" data-idr-tool="'+id+'" aria-pressed="'+(tool===id)+'">'+idrIcon(path)+'<span>'+name+'</span></button>').join('')+'</div>'+
  '<div class="idr-artboard"><div id="idr-draft-art" class="idr-draft-art" data-tool="'+tool+'" role="img" aria-label="Emblem canvas">'+idrEmblemArt(idrDraft,true)+'</div>'+
  '<p class="idr-tool-help">'+instruction+'</p></div></section>'+
  '<aside class="idr-editor-tools"><section class="idr-tool-settings"><h3>'+toolTitle+'</h3>'+
  (tool==='eraser'||tool==='select'&&(!layer||layer[0]===-2)?'':idrColorControls(color))+
  (tool==='shape'?'<div class="idr-stamp-options"><label>Shape'+select('idr-stamp',IDR_SHAPES,shape)+'</label>'+action('add','Place at center',full)+'</div>':'')+
  (tool==='brush'||tool==='eraser'?idrToolRange('width','Width',width,1,35,'px'):'')+
  (tool!=='select'?idrToolRange('opacity','Opacity',opacity,1,100,'%'):'')+
  (tool==='select'&&layer?'<div class="idr-layer-fields">'+controls+
   (layer[0]<0?'<label>Stroke width <output for="idr-stroke-width">'+layer[7]+'px</output><input id="idr-stroke-width" type="range" data-idr-value="7" min="1" max="35" value="'+layer[7]+'"></label>':'')+'</div>':'')+
  '</section><section class="idr-layer-stack"><header class="idr-layers-header"><h3>Layers</h3><output>'+count+' / '+IDR_MAX_LAYERS+'</output></header>'+
  '<div class="idr-layer-list" role="group" aria-label="Layers, front to back">'+(layerList||'<p>No layers yet</p>')+'</div>'+
  '<div class="idr-editor-actions">'+action('forward','Raise',!layer||idrLayer===count-1)+action('backward','Lower',idrLayer<1)+
  action('duplicate','Duplicate',!layer||full||idrPointCount()+idrPoints(layer)>IDR_MAX_POINTS)+action('delete','Delete',!layer)+'</div>'+
  '</section></aside></div>';
}
function idrToolRange(id,name,value,min,max,unit){
 return '<label class="idr-tool-range">'+name+' <output>'+value+unit+'</output><input type="range" data-idr-setting="'+id+'" min="'+min+'" max="'+max+'" value="'+value+'"></label>';
}
function idrColorControls(color){
 const channels=['R','G','B'].map((name,i)=>'<label>'+name+'<input type="number" min="0" max="255" aria-label="'+
  ['Red','Green','Blue'][i]+'" data-idr-rgb="'+i+'" value="'+parseInt(color.slice(1+i*2,3+i*2),16)+'"></label>').join('');
 return '<div class="idr-color-fields"><input type="color" aria-label="Color picker" id="idr-picker" value="'+color+'">'+
  '<label>Hex<input id="idr-hex" type="text" spellcheck="false" maxlength="7" value="'+color+'" aria-label="Hex color"></label>'+channels+'</div>'+
  '<div class="idr-palette" role="group" aria-label="Color swatches">'+IDR_COLORS.map(([name,hex])=>
   '<button type="button" data-idr-color="'+hex+'" aria-label="'+name+'" title="'+name+'" style="--swatch:'+hex+'"></button>').join('')+'</div>';
}
function idrRender(focus){
 const panel=$('#p-identity'), pos=panel.scrollTop;
 panel.classList.toggle('idr-creating',idrTab==='creator');
 idrPreview();
 $('#locker-category').value=idrTab==='gear'?lockerGroup:idrTab==='creator'?'emblems':idrTab;
 const editor=panel.querySelector('[data-idr-tab="creator"]');
 editor.setAttribute('aria-pressed',String(idrTab==='creator'));
 editor.textContent=idrTab==='creator'?'Back to emblems':'Emblem editor';
 $('#idr-content').innerHTML=idrTab==='creator'?idrRenderCreator():idrTab==='emblems'?idrRenderEmblems():idrTab==='gear'?passLocker():idrRenderCards();
 if(focus)panel.querySelector(focus+':not(:disabled)')?.focus({preventScroll:true});
 panel.scrollTop=pos;
}
function idrPlace(x,y){
 if(idrDraft.length>=IDR_MAX_LAYERS)return false;
 idrRemember();
 idrLayer=idrDraft.push([idrEditor.shape,idrEditor.color,x,y,46,0,idrEditor.opacity])-1;
 return true;
}
function idrEdit(action){
 if(action==='undo'||action==='redo'){idrHistory(action);return}
 if(action==='add'){
  if(idrPlace(50,50))idrRender();
  return;
 }
 idrRemember();
 switch(action){
  case 'duplicate':
   idrDraft.splice(idrLayer+1,0,idrDraft[idrLayer].slice());
   idrLayer++;
   break;
  case 'delete':
   idrDraft.splice(idrLayer,1);
   idrLayer=Math.min(idrLayer,idrDraft.length-1);
   break;
  case 'forward':
  case 'backward':{
   const next=idrLayer+(action==='forward'?1:-1);
   [idrDraft[next],idrDraft[idrLayer]]=[idrDraft[idrLayer],idrDraft[next]];
   idrLayer=next;
   break;
  }
  case 'use-preset':
   idrDraft=idrLayers(IDR_PRESETS[$('#idr-template').value]?.layers)||[];
   idrLayer=idrDraft.length-1;
   break;
 }
 idrRender('[data-idr-layer="'+idrLayer+'"]');
}
function idrCanvasPoint(event,rect,decimals=1){
 return [event.clientX-rect.left,event.clientY-rect.top].map((offset,i)=>
  Math.round(cl(offset/(i?rect.height:rect.width)*100,0,100)*decimals)/decimals);
}
const idrEncodePoint=point=>point.map(value=>Math.round(value*10).toString(36).padStart(2,'0')).join('');
function idrDrawPreview(){const canvas=$('#idr-draft-art');if(canvas)canvas.innerHTML=idrEmblemArt(idrDraft,true)}
function idrDrawStart(event){
 const canvas=event.target.closest('#idr-draft-art');
 if(!canvas||event.button!==0||idrEditor.gesture)return;
 const rect=canvas.getBoundingClientRect(),point=idrCanvasPoint(event,rect,10),tool=idrEditor.tool;
 if(tool==='shape'){
  if(idrPlace(...point.map(Math.round)))idrRender();
  else $('#idr-status').textContent='Layer limit reached. Delete a layer to place another stamp.';
  return;
 }
 const before=idrSnapshot();
 let pointLimit=0;
 if(tool==='select'){
  const hit=event.target.closest('[data-ink-layer]');
  if(!hit)return;
  idrLayer=Number(hit.dataset.inkLayer);
 }else{
  pointLimit=Math.min(IDR_STROKE_POINTS,IDR_MAX_POINTS-idrPointCount());
  if(idrDraft.length>=IDR_MAX_LAYERS||!pointLimit){
   $('#idr-status').textContent='Drawing limit reached. Delete a layer to make room.';
   return;
  }
  idrLayer=idrDraft.push([tool==='eraser'?-2:-1,idrEditor.color,50,50,100,0,idrEditor.opacity,idrEditor.width,idrEncodePoint(point)])-1;
 }
 event.preventDefault();
 canvas.setPointerCapture(event.pointerId);
 idrEditor.gesture={id:event.pointerId,rect,before,point,pointLimit,origin:idrDraft[idrLayer].slice(2,4),changed:tool!=='select'};
 idrDrawPreview();
}
function idrDrawMove(event){
 const drag=idrEditor.gesture;
 if(!drag||drag.id!==event.pointerId)return;
 const layer=idrDraft[idrLayer];
 if(idrEditor.tool==='select'){
  const point=idrCanvasPoint(event,drag.rect);
  layer[2]=cl(Math.round(drag.origin[0]+point[0]-drag.point[0]),0,100);
  layer[3]=cl(Math.round(drag.origin[1]+point[1]-drag.point[1]),0,100);
  drag.changed=layer[2]!==drag.origin[0]||layer[3]!==drag.origin[1];
 }else{
  const events=event.getCoalescedEvents?.();
  for(const sample of events?.length?events:[event]){
   const point=idrCanvasPoint(sample,drag.rect,10);
   if(Math.hypot(point[0]-drag.point[0],point[1]-drag.point[1])<.45)continue;
   if(idrPoints(layer)>=drag.pointLimit){
    if(drag.pointLimit<4){if(drag.pointLimit>1)layer[8]=layer[8].slice(0,-4)+idrEncodePoint(point);continue}
    layer[8]=layer[8].match(/.{4}/g).filter((_,i,all)=>i%2===0||i===all.length-1).join('');
   }
   layer[8]+=idrEncodePoint(point);
   drag.point=point;
  }
 }
 idrDrawPreview();
}
function idrDrawEnd(event){
 const drag=idrEditor.gesture;
 if(!drag||drag.id!==event.pointerId)return;
 if(event.type==='pointerup')idrDrawMove(event);
 idrEditor.gesture=null;
 if(event.type==='pointercancel'){idrDraft=drag.before.layers;idrLayer=drag.before.selected}
 else if(drag.changed)idrRemember(drag.before);
 idrRender();
}
{
 const panel=$('#p-identity'),status=$('#idr-status');
 const equip=(look,message)=>{status.textContent=idrCommit(look)?message:message+' Browser storage is unavailable.'};
 $$('#nav [data-p=identity]').forEach(b=>b.addEventListener('click',()=>idrRender()));
 $('#nm').addEventListener('input',()=>{if(panel.classList.contains('on'))idrPreview()});
 panel.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  const {idrTab:tab,idrCard:card,idrEmblem:emblem,idrLayer:layer,idrAction:action}=button.dataset;
  status.textContent='';
  if(button.dataset.lockerView){
   const type=button.dataset.lockerView,id=type==='emote'?Number(button.dataset.gearId):button.dataset.gearId;
   lockerSelection=[type,id];
   idrRender('[data-locker-view="'+type+'"][data-gear-id="'+id+'"]');return;
  }
  if(button.dataset.gear){passEquip(button.dataset.gear,button.dataset.gearId);return}
  if(button.dataset.idrTool){idrEditor.tool=button.dataset.idrTool;idrRender('[data-idr-tool="'+idrEditor.tool+'"]');return}
  if(button.dataset.idrColor){applyColor(button.dataset.idrColor);return}
  if(tab){idrTab=idrTab===tab?'emblems':tab;idrRender();return}
  if(card&&idrCardProgress(card).unlocked){
   equip({...idrSaved,card},IDR_CARDS[card].name+' equipped.');
   idrRender('[data-idr-card="'+card+'"]');
  }else if(emblem&&idrEmblemUnlocked(emblem)){
   equip({...idrSaved,emblem},(emblem==='custom'?'Custom emblem':IDR_PRESETS[emblem].name)+' equipped.');
   idrRender('[data-idr-emblem="'+emblem+'"]');
  }else if(layer!==undefined){
   idrLayer=Number(layer);idrEditor.tool='select';
   idrRender('[data-idr-layer="'+layer+'"]');
  }else if(action==='pass'){
   const nav=$('#nav [data-p=passes]');nav.click();nav.focus();
  }else if(action==='challenges'){
   const nav=$('#nav [data-p=chal]');
   nav.click();nav.focus();
  }else if(action==='creator'){
   idrTab='creator';idrRender('[data-idr-tab="creator"]');
  }else if(action==='save'){
   equip({...idrSaved,emblem:'custom',layers:idrLayers(idrDraft)},'Custom emblem saved and equipped.');
   idrPreview();
  }else if(action)idrEdit(action);
 });
 $('#locker-category').addEventListener('change',event=>{
  const key=event.target.value;
  idrTab=key==='cards'||key==='emblems'?key:'gear';
  if(idrTab==='gear')lockerGroup=key;
  status.textContent='';idrRender();
 });
 function applyColor(color,live=false){
  if(!idrRGB(color))return;
  color=color.toLowerCase();
  if(idrEditor.tool==='select'&&idrDraft[idrLayer]){
   if(!live)idrRemember();
   idrDraft[idrLayer][1]=color;
   idrDrawPreview();
   const swatch=panel.querySelector('[data-idr-layer="'+idrLayer+'"] i');
   swatch?.style.setProperty('--layer-color',color);
   panel.querySelector('[data-idr-action="undo"]').disabled=false;
   panel.querySelector('[data-idr-action="redo"]').disabled=true;
  }else idrEditor.color=color;
  $('#idr-picker').value=$('#idr-hex').value=color;
  panel.querySelectorAll('[data-idr-rgb]').forEach((input,i)=>input.value=parseInt(color.slice(1+i*2,3+i*2),16));
 }
 let editStart=null;
 const idrField=e=>e.target.dataset.idrValue!==undefined||e.target.id==='idr-picker';
 panel.addEventListener('input',e=>{
  const input=e.target,slot=input.dataset.idrValue,setting=input.dataset.idrSetting;
  if(input.id==='idr-picker'){
   if(idrEditor.tool==='select'&&!editStart){editStart=idrSnapshot();idrRemember(editStart)}
   applyColor(input.value,true);
  }else if(slot!==undefined){
   if(!editStart){editStart=idrSnapshot();idrRemember(editStart)}
   idrDraft[idrLayer][slot]=Number(input.value);
   input.previousElementSibling.value=input.value+(IDR_RANGES[slot-2]?.unit||'px');
   idrDrawPreview();
   panel.querySelector('[data-idr-action="undo"]').disabled=false;
   panel.querySelector('[data-idr-action="redo"]').disabled=true;
  }else if(setting){
   idrEditor[setting]=Number(input.value);
   input.previousElementSibling.value=input.value+(setting==='width'?'px':'%');
  }
 });
 panel.addEventListener('change',e=>{
  const input=e.target;
  if(idrField(e))editStart=null;
  if(input.id==='idr-stamp')idrEditor.shape=Number(input.value);
  if(input.id==='idr-hex'){
   const color='#'+input.value.trim().replace(/^#/,'');
   if(idrRGB(color))applyColor(color);
   else {input.value=$('#idr-picker').value;status.textContent='Enter a six-digit RGB hex color.'}
  }
  if(input.dataset.idrRgb!==undefined){
   applyColor('#'+[...panel.querySelectorAll('[data-idr-rgb]')].map(field=>cl(Math.round(Number(field.value)||0),0,255).toString(16).padStart(2,'0')).join(''));
  }
 });
 panel.addEventListener('pointerdown',idrDrawStart);
 panel.addEventListener('pointermove',idrDrawMove);
 for(const event of ['pointerup','pointercancel','lostpointercapture'])panel.addEventListener(event,idrDrawEnd);
 panel.addEventListener('keydown',e=>{
  if(idrTab!=='creator'||!(e.ctrlKey||e.metaKey)||e.target.matches('input,select')||e.key.toLowerCase()!=='z')return;
  e.preventDefault();idrHistory(e.shiftKey?'redo':'undo');
 });
}

/* Season 1. Currency, the purchase and the one-time tier grants are saved together. */
const PASS_PRICE=1000,PASS_XP=300,PASS_PAGE_SIZE=10;
const PASS_CHAPTERS=[
 ['Outpost','84d2cb','254e4b','Field Notes','Dispatch','Perimeter','Last Patrol','Relay','Gatehouse','Survey Flag','Watchtower','Sandbar','Checkpoint'],
 ['Foundry','ffb358','684628','Hot Metal','Anvil','Slag Run','Night Shift','Forge Mark','Crane Hook','Friction','Smelter','Ingot','Kiln Door'],
 ['Downpour','a6d8ff','254970','Rain Line','Harbor Watch','Runoff','Floodgate','Pressure Gauge','Breakwater Bell','Sounding','Monsoon','Tidal Bend','Raincheck'],
 ['Overgrowth','c7e287','405733','Underbrush','Canopy','Seed Vault','Fernbank','Thorn Hook','Root System','Night Bloom','Greenhouse','Bark Trace','Deep Moss'],
 ['Transit','f7c287','714238','Junction','Switchyard','Platform Nine','Last Train','Rail Spike','Overpass','Route Marker','Dead End','Track Dust','Final Stop'],
 ['Highland','f3a8ab','754153','Snowline','North Face','Ridge Walk','Cold Front','Summit Cairn','Slope Guide','Wind Flag','Base Camp','Glacier Cut','Whiteout'],
 ['Nightshift','b8a6ff','4e3977','Curfew','Back Door','Midnight Run','Moonless','Black Star','Shadow Signal','Watch Lamp','After Hours','Moon Track','Last Light'],
 ['Seabed','80e1d5','295765','Deep Channel','Sound Check','Sunken Beacon','Undertow','Diving Bell','Depth Mark','Beacon Lens','Pressure Lock','Salt Flats','Dusk Current'],
 ['Dead Air','e3accd','764963','Lost Signal','Ghost Frequency','Off Grid','Silent Tower','Signal Coil','Carrier Wave','Dish Array','Waveform','Interference','Last Broadcast'],
 ['Horizon','ffe0a3','765335','Long View','First Dawn','Outer Rim','North of Now','Rising Sun','Waymark','Polar Track','Starboard','Solar Flare','End of the Line']
];
const PASS_SPECIAL={
 1:{premium:['operator','breaker'],free:['card','signal']},
 3:{premium:['blueprint','ember'],free:['emblem','compass']},
 4:{premium:['emote',8]},
 5:{free:['camo','tideline']},
 6:{premium:['card','afterglow']},
 8:{premium:['charm','key']},
 10:{premium:['bux',200]},
 12:{premium:['operator','lantern']},
 13:{free:['title','courier']},
 15:{free:['emote',9]},
 19:{premium:['blueprint','cloud']},
 20:{premium:['camo','fracture']},
 23:{premium:['tracer','crimson']},
 26:{premium:['operator','surveyor']},
 27:{free:['charm','gyro']},
 29:{premium:['bux',200]},
 32:{premium:['emblem','vector']},
 39:{premium:['title','keeper']},
 42:{premium:['operator','peregrine']},
 45:{premium:['blueprint','circuit']},
 49:{premium:['bux',200]},
 52:{premium:['charm','lantern']},
 57:{premium:['operator','crosswind']},
 60:{premium:['tracer','glacier']},
 63:{premium:['blueprint','undertow']},
 68:{free:['title','pathfinder']},
 73:{premium:['bux',200]},
 77:{premium:['emote',10]},
 82:{premium:['operator','machinist']},
 86:{premium:['charm','prism']},
 89:{premium:['blueprint','dusk']},
 91:{premium:['tracer','sunflare']},
 94:{premium:['title','standard']},
 97:{premium:['bux',200]},
 100:{premium:['operator','meridian'],bonus:[['title','ascendant'],['charm','crown']]}
};
const PASS_CHARMS={
 key:{name:'Bunker Key',color:0xecb672},
 gyro:{name:'Mini Gyro',color:0x96ccc4},
 lantern:{name:'Signal Lamp',color:0xfca851},
 prism:{name:'Star Prism',color:0xc3a0ff},
 crown:{name:'Apex Transponder',color:0xf1d38d}
};
const PASS_TITLES={
 courier:{name:'Night Courier'},keeper:{name:'Signal Keeper'},
 pathfinder:{name:'Trail Surveyor'},standard:{name:'Keeper of the Standard'},ascendant:{name:'Beyond the Horizon'}
};
const PASS_TRACERS={
 crimson:{name:'Scarlet Wake',color:0xff4a83},
 glacier:{name:'Glacier Line',color:0x67d6ff},
 sunflare:{name:'Solar Filament',color:0xffb54c}
};
const PASS_EXTRAS={charm:PASS_CHARMS,title:PASS_TITLES,tracer:PASS_TRACERS};
function idrExtra(type,value){return typeof value==='string'&&hasOwn(PASS_EXTRAS[type],value)?value:''}
const PASS_TRACK=[];
const PASS_FINISHES={
 tideline:{name:'Tideline',type:'camo',colors:['#3b615b','#273943','#7bad9d']},
 fracture:{name:'Pyrite Fracture',type:'camo',colors:['#363038','#151922','#ad8452']},
 ember:{name:'Kilnwork',type:'blueprint',weapon:'AR',colors:['#43312b','#1a2024','#d96544'],parts:['Compensator','Quickdraw Grip']},
 cloud:{name:'Whitecap',type:'blueprint',weapon:'VA',colors:['#aab5b8','#384c59','#7be0d1'],parts:['Compensator','Fast Hands']},
 circuit:{name:'Burnt Circuit',type:'blueprint',weapon:'SW',colors:['#5b4233','#202733','#f1a05c'],parts:['Compensator','Laser Sight'],pattern:3},
 undertow:{name:'Blue Trench',type:'blueprint',weapon:'LT',colors:['#2c535a','#1b394e','#a3e7dd'],parts:['Laser Sight','Fast Hands'],pattern:5},
 dusk:{name:'Dusk Engine',type:'blueprint',weapon:'PD',colors:['#615467','#302c4c','#f2b3ca'],parts:['Long Barrel','Compensator'],pattern:8}
};
Object.assign(IDR_CARDS,{
 signal:{theme:'signal',name:'Signal Fire',ink:'#f79465',shade:'#64434c',art:'M197 59 213 53 229 39 245 41 265 16 276 33 290 31 313 59Z M256 8 267 1 279 6 268 13Z'},
 afterglow:{theme:'afterglow',name:'Afterglow',ink:'#e9a4ea',shade:'#633859',art:'M203 58 215 52H315L325 58ZM216 47H321L310 43H227ZM231 39H304L295 35H240ZM246 30H290L284 26H253ZM257 20H279L268 9Z'}
});
Object.assign(IDR_PRESETS,{
 compass:{name:'Wayfinder',layers:[[4,7,50,50,96,0,100],[10,6,50,50,82,0,100],[2,2,50,50,36,15,100]]},
 vector:{name:'Split Vector',layers:[[2,9,39,50,70,0,100],[2,3,61,50,70,0,100],[6,0,50,50,64,14,100]]}
});
// Each chapter has its own landscape. Its six banners carry individually drawn subjects.
const PASS_CARD_SCENES=[
 ['field',[
  'M210 12H299V48H210ZM218 18V42H291V18ZM225 22H263V24H225ZM225 29H282V31H225ZM225 36H252V38H225Z',
  'M224 12 309 30 224 49 238 32 264 30 238 27ZM202 23H228V26H202ZM198 33H218V36H198Z',
  'M205 16 247 8 298 17V45L252 53 205 44ZM211 21V40L252 47 292 41V21L247 14ZM242 21V37H259V21Z',
  'M193 53 227 21 242 33 260 10 314 53H292L261 24 244 43 228 32 208 53ZM278 15H281V26H278Z',
  'M240 55H293V51H272L268 25H263L260 51H240ZM243 22H287V34H243ZM247 8H283V19H247Z',
  'M209 49H307V35H296V18H218V35H209ZM224 24H290V34H224ZM220 40H294V44H220Z']],
 ['breach',[
  'M215 44Q234 54 250 43T287 39L307 43V52Q289 44 276 51T238 55L215 51ZM240 30 262 11 279 28 257 38Z',
  'M217 21H302L287 32H269V42H285V48H230V42H248V32H233Z',
  'M207 17H319V24H207ZM219 29H306V33H219ZM235 37H289V42H235ZM252 47H277V51H252Z',
  'M223 10H288V49H223ZM232 16V43H279V16ZM241 22H271V36H241ZM301 12H307V48H301Z',
  'M219 42V20L260 8 300 20V42L260 54ZM225 25V37L260 48 294 37V25L260 14Z',
  'M208 52V9H306V52ZM216 15V46H298V15ZM224 24H290V42H224ZM232 29V37H282V29Z']],
 ['sight',[
  'M213 10 202 30H206L218 10ZM235 10 219 39H224L240 10ZM253 10 230 54H235L259 10ZM274 10 251 54H256L280 10ZM295 10 272 54H277L301 10ZM316 10 293 54H298L322 10Z',
  'M253 11H273V17H279L286 49H240L247 17H253ZM254 24H272V29H254ZM253 35H273V39H253Z',
  'M212 13H288V19H228L244 27H291V34H247L265 43H311V49H263L230 34H208V27H228Z',
  'M210 52V14H307V52H298V21H219V52ZM227 28H290V34H227ZM227 39H290V46H227Z',
  'M219 23H251L263 10 277 24H310V34H279L262 49 249 34H219ZM255 30 263 38 271 29 263 21Z',
  'M212 35Q212 16 240 17 255 3 271 17 294 16 301 34 296 42 279 42H234Q212 42 212 35ZM230 47H237L233 54H226ZM253 47H260L256 54H249ZM275 47H282L278 54H271Z']],
 ['laurels',[
  'M206 50Q242 5 294 11 282 45 237 48L218 54ZM226 43Q250 30 284 16 260 19 226 43Z',
  'M203 18Q256-5 315 19 272 31 267 49H252Q248 29 203 18ZM215 23 243 27 231 41ZM306 23 279 27 291 41Z',
  'M223 12H303V49H223ZM230 19V42H296V19ZM262 21Q241 28 258 38L264 42Q284 28 262 21Z',
  'M218 45Q218 13 251 12 250 35 218 45ZM247 53Q249 13 298 9 289 43 247 53ZM261 45 288 18 263 36Z',
  'M218 52H308V25L263 7 218 25ZM226 46V29L263 15 300 29V46ZM256 18H270V46H256Z',
  'M252 8H274V17H285V27H295V49H229V27H239V17H252ZM248 23H277V35H248ZM239 40H285V44H239Z']],
 ['breach',[
  'M207 16H313V22H271L253 33 276 45H313V51H273L242 36H207V30H243L256 22H207Z',
  'M209 11H304V16H209ZM209 26H304V31H209ZM209 42H304V47H209ZM223 9H228V50H223ZM257 9H262V50H257ZM291 9H296V50H291Z',
  'M230 10H294V49H230ZM236 15V43H288V15ZM245 24H255V36H245ZM265 20H279V39H265ZM269 24V29H275V24Z',
  'M200 22H290L309 35V46H200ZM209 27V34H230V27ZM236 27V34H257V27ZM263 27V34H286V27ZM217 50H289V54H217Z',
  'M211 51 247 14H305V25H251L225 51ZM253 31H262V51H253ZM293 31H302V51H293Z',
  'M220 12H299V49H220ZM230 19V41H289V19ZM236 25H283V35H236ZM211 52H308V56H211Z']],
 ['summit',[
  'M208 53 252 10 271 36 285 21 314 53ZM233 36 254 22 262 38 254 34 245 40Z',
  'M219 53 262 6 307 53H290L264 22 246 45 259 40 251 53Z',
  'M206 52 229 31 241 37 261 17 285 29 310 13V23L283 39 261 26 243 47 230 42 220 52Z',
  'M207 13H275L268 17H207ZM239 26H313L306 30H239ZM207 40H280L273 44H207ZM262 48H318L311 52H262Z',
  'M220 49H303V53H220ZM229 46 259 12 292 46ZM249 44 262 23 274 44Z',
  'M205 20H264V25H205ZM229 30H321V35H229ZM202 41H288V46H202ZM265 11H318V16H265Z']],
 ['afterglow',[
  'M226 16H305V45H226ZM235 22V39H296V22ZM243 26H245V35H243ZM252 26H254V35H252ZM261 26H263V35H261ZM270 26H272V35H270ZM279 26H281V35H279Z',
  'M228 53V8H287V53H278V16H237V53ZM244 19H273V53H244ZM262 32V38H266V32Z',
  'M208 30H243L254 19 266 41 278 25H312V30H281L265 50 253 28 245 35H208Z',
  'M274 12A20 20 0 1 0 289 43 23 23 0 0 1 274 12ZM223 15H229V17H223ZM299 22H305V24H299Z',
  'M211 49H309V53H211ZM233 45V26H246V45ZM254 45V12H271V45ZM281 45V32H297V45Z',
  'M222 51V37A38 38 0 0 1 298 37V51ZM230 40H290V36A30 30 0 0 0 230 36Z']],
 ['sight',[
  'M202 12Q250 2 301 17L316 15V20Q277 28 248 19T202 18ZM204 43Q250 33 298 47L317 45V51Q278 59 247 50T204 49Z',
  'M214 27H221V35H214ZM229 19H236V43H229ZM244 11H251V51H244ZM259 16H266V46H259ZM274 24H281V38H274ZM289 20H296V42H289Z',
  'M228 50H287V54H228ZM245 46 253 22H265L274 46ZM251 14H267V18H251ZM256 6H262V11H256Z',
  'M206 29Q222 9 240 15T277 26Q291 30 312 14 293 44 268 38T239 25Q221 18 206 29ZM213 45Q228 32 241 37T278 54H264Q235 41 213 45Z',
  'M219 16H303V52H219ZM228 22V45H294V22ZM243 26H280V41H243ZM249 31V36H274V31Z',
  'M208 28Q241 8 270 18T312 30Q286 27 266 32T208 28ZM219 45Q272 39 308 50H219Z']],
 ['signal',[
  'M205 32H236L248 15 261 46 272 25H285V30H275L261 54 247 25 239 37H205ZM294 25H314V30H294Z',
  'M214 27H221V35H214ZM226 22H233V39H226ZM243 12H250V51H243ZM265 12H272V51H265ZM282 20H289V43H282ZM306 29H313V34H306Z',
  'M213 13H306V49H213ZM220 20V42H299V20ZM225 25H238V28H225ZM246 25H258V28H246ZM278 34H295V37H278Z',
  'M239 52 257 13H266L283 52H275L272 45H250L247 52ZM254 38H269L261 22Z',
  'M211 35Q236 8 260 35T306 35V44Q283 57 259 43T211 43ZM211 26Q236 4 259 21T306 22V28Q283 43 259 29T211 32Z',
  'M212 19H307V26H212ZM225 31H295V36H225ZM244 42H276V48H244Z']],
 ['dominion',[
  'M209 44H310V49H209ZM216 40Q264 5 303 40H293Q258 17 227 40Z',
  'M227 42A33 33 0 0 1 293 42ZM258 4H263V10H258ZM227 13 232 18 228 21 223 16ZM293 15 297 18 292 23 288 20Z',
  'M247 9 275 17 286 34 270 48 245 51 232 35ZM255 19 244 34 250 43 268 40 276 32 269 24Z',
  'M258 4 277 54 262 45 247 54ZM229 20H249L246 25H229ZM274 20H298V25H276Z',
  'M216 42 241 17 255 26 275 8 304 42ZM228 39H293L275 23 260 39 246 31Z',
  'M209 52H306V48H278V11H271V48H241V27H233V48H209ZM280 16H303V26H280Z']]
];
function passChapterArt(chapter,slot){
 const [theme,subjects]=PASS_CARD_SCENES[chapter],art=IDR_SIGNATURE_ART[theme];
 const index=[0,1,2,3,7,9].indexOf(slot);
 const motion=slot===0||slot===9?['scan','breach','drift','signal','breach','drift','drift','scan','signal','foil'][chapter]:'';
 return {scene:art.scene,detail:art.detail,subject:subjects[index],motion};
}
function passAddReward(chapter,slot,free=false){
 const [,ink,shade,...names]=PASS_CHAPTERS[chapter];
 const name=free?names[(slot+3)%names.length]+' Patch':names[slot],id='s1-'+(free?'free-':'')+(chapter*10+slot+1);
 if(free){
  const symbol=(chapter*4+slot)%IDR_CLASSIC_SHAPES,tone=(chapter+slot*2)%IDR_COLORS.length;
  IDR_PRESETS[id]={name,layers:[[3,tone,50,50,94,0,100],[4,1,50,50,72,chapter*13,100],[symbol,(tone+5)%IDR_COLORS.length,50,49,57,slot*7-45,100]]};
  return ['emblem',id];
 }
 if(slot<4||slot===7||slot===9){
  IDR_CARDS[id]={name,ink:'#'+ink,shade:'#'+shade,sceneArt:passChapterArt(chapter,slot)};
  return ['card',id];
 }
 if(slot!==8){
  const tone=(chapter*3+slot)%IDR_COLORS.length,accent=(tone+4)%IDR_COLORS.length;
  IDR_PRESETS[id]={name,layers:[
   [(chapter+slot)%IDR_CLASSIC_SHAPES,tone,50,50,96,(chapter%5-2)*14,100],
   [(chapter*2+slot+5)%IDR_CLASSIC_SHAPES,1,50,50,74,(slot%3-1)*22,100],
   [(chapter*3+slot+2)%IDR_CLASSIC_SHAPES,accent,50+(slot%3-1)*12,50-(chapter%3-1)*8,49,chapter*11-44,100]
  ]};
  return ['emblem',id];
 }
 PASS_FINISHES[id]={name,type:'camo',colors:['#'+shade,'#1b2731','#'+ink],pattern:chapter};
 return ['camo',id];
}
for(let i=0;i<100;i++){
 const chapter=Math.floor(i/10),slot=i%10,special=PASS_SPECIAL[i+1];
 PASS_TRACK.push({premium:special?.premium||passAddReward(chapter,slot),free:special?.free||((slot===1||slot===6)?passAddReward(chapter,slot,true):null),bonus:special?.bonus||[]});
}
function passRewardTier(type,id){
 return PASS_TRACK.findIndex(t=>[t.free,t.premium,...t.bonus].some(reward=>reward?.[0]===type&&reward[1]===id))+1;
}
try{
 const saved=JSON.parse(localStorage.getItem('sd-identity'));
 idrSaved={...idrRead(saved),layers:idrLayers(saved?.layers)};
}catch(e){}
const PASS_EMOTES={
 8:{name:'Ground Check',length:3.4,path:'<path d="M5 24h23M10 20l5-8 8 1 4 6M18 12l-3 7-5 4"/><circle cx="21" cy="6" r="3"/>'},
 9:{name:'Route Signal',length:3.2,path:'<circle cx="11" cy="9" r="3"/><path d="M11 13v9m0-7 13-6m-5-2 5 2-3 4M11 22l-4 6m4-6 4 6"/>'},
 10:{name:'Sparks',length:3.6,path:'<path d="M16 2v9m0 10v9M2 16h9m10 0h9M5 5l6 6m10 10 6 6M5 27l6-6m10-10 6-6"/>'}
};

const CHRISTMAS_PRICE=500,CHRISTMAS_XP=300;
const CHRISTMAS_TRACK=[
 {free:['card','snowpost'],premium:['card','midnightExpress']},
 {free:['emblem','snowcrystal'],premium:['charm','hollyBell']},
 {free:['charm','snowglobe'],premium:['tracer','ribbonSpark']},
 {free:['camo','evergreen'],premium:['blueprint','candycane']},
 {free:['title','snowDay'],premium:['emblem','christmasStar']},
 {free:['card','silentWatch'],premium:['camo','giftwrap']},
 {free:['operator','snowpatrol'],premium:['operator','northstarSanta']}
];
Object.assign(PASS_CHARMS,{
 snowglobe:{name:'Snow Globe',color:0xa8e5ff},
 hollyBell:{name:'Holly Jingle Bell',color:0xffc64b}
});
PASS_TITLES.snowDay={name:'Whiteout Courier'};
PASS_TRACERS.ribbonSpark={name:'Gilded Ribbon',color:0xffbb56};
Object.assign(PASS_FINISHES,{
 evergreen:{name:'Evergreen',type:'camo',colors:['#234c3c','#182e2b','#a1c6b1'],pattern:6},
 candycane:{name:'Candy Cane',type:'blueprint',weapon:'AR',colors:['#f7efe0','#c72541','#ffffff'],parts:['Quickdraw Grip']},
 giftwrap:{name:'Gilded Gift Wrap',type:'camo',colors:['#702038','#381324','#f4cd76']}
});
Object.assign(IDR_CARDS,{
 snowpost:{name:'Snow Post',ink:'#c8eaff',shade:'#365471',sceneArt:{
  scene:'M0 50 64 34 105 50 147 26 186 46 225 36 275 45 320 24V60H0Z',
  detail:'M0 53q48-15 103 0m13-35h6m-3-3v6m40-15h8m-4-4v8m150 8h6m-3-3v6m-159 19 4-6 7 4 3-7m75 30 61-4M220 50h52m-43-12h30m-24 0v13m14-13v13',
  subject:'M224 36 249 14 279 37H271V54H228V37ZM234 41V50H242V41ZM254 41V54H264V41ZM270 20h5v12h-5Z M202 23 191 37H197L186 48H200V57H204V48H218L207 37H212Z'}},
 silentWatch:{name:'Silent Watch',ink:'#b0e4da',shade:'#1f4351',sceneArt:{
  scene:'M0 57 61 39 104 54 149 43 205 52 271 31 320 54V60H0Z',
  detail:'M155 26l3-2m41-12 3-3m102 8 5-2M93 42 140 23l44 11 62-15 74 17',
  subject:'M270 2a21 21 0 1 0 22 34A22 22 0 0 1 270 2Z M221 9l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z'}},
 midnightExpress:{name:'Midnight Express',ink:'#ffd18a',shade:'#772536',sceneArt:{
  scene:'M0 52 51 38 104 46 164 26 224 48 269 39 320 46V60H0Z',
  detail:'M139 54h181m-168 4h167m-113-42q17-18 36-9m-28 13q20-12 31-10m-86 42v8m17-8v8m17-8v8m17-8v8m17-8v8m17-8v8m17-8v8m17-8v8m17-8v8M300 17v26m-4-26h9m-5 3h8',
  subject:'M166 35H202V46H165ZM199 27h19v-5h23v9h9v-8h6v8h14v12h10l-7 7h-69V44h-5ZM223 26v8h11v-8ZM245 38h22v1h-22ZM211 45a5 5 0 1 0 0 10 5 5 0 1 0 0-10ZM230 45a5 5 0 1 0 0 10 5 5 0 1 0 0-10ZM250 45a5 5 0 1 0 0 10 5 5 0 1 0 0-10Z'}}
});
Object.assign(IDR_PRESETS,{
 snowcrystal:{name:'Snow Crystal',layers:[[2,5,50,50,94,0,100],[4,6,50,50,89,0,100],...Array.from({length:6},(_,i)=>[1,0,50+Math.sin(i*Math.PI/3)*18,50-Math.cos(i*Math.PI/3)*18,29,i*60,100]),[2,6,50,50,17,0,100]]},
 christmasStar:{name:'Star of Christmas',layers:[[0,4,50,50,96,0,100],[4,2,50,50,98,0,100],[5,3,50,47,85,36,100],[5,2,50,47,78,0,100],[5,0,50,47,30,0,100],[7,7,44,70,37,20,100],[7,7,56,70,37,155,100],[2,0,50,47,15,0,100]]}
});
function christmasWindow(date=new Date()){return date.getMonth()===11}
function christmasAvailable(){return !window.SD_ENGINE_MOD&&!window.SD_MOD_SESSION&&christmasWindow()}
function christmasTier(state=pass){return Math.floor((state.christmas?.xp||0)/CHRISTMAS_XP)}
function christmasReward(type,id){
 return CHRISTMAS_TRACK.some(({free,premium})=>[free,premium].some(([kind,key])=>kind===type&&key===id));
}
function christmasOwns(type,id){
 return CHRISTMAS_TRACK.slice(0,christmasTier()).some(({free,premium})=>
  free[0]===type&&free[1]===id||pass.christmas?.premium&&premium[0]===type&&premium[1]===id);
}
function addChristmasXp(draft,xp){
 if(!christmasAvailable()||xp<=0)return draft;
 const current=draft.christmas||{xp:0,premium:false};
 draft.christmas={...current,xp:Math.min(CHRISTMAS_TRACK.length*CHRISTMAS_XP,current.xp+xp)};
 return draft;
}

function passInteger(value,min,max){return Number.isInteger(value)?cl(value,min,max):min}
const passNew=()=>({xp:0,bux:PASS_PRICE,premium:false,grants:0,operator:'recruit',emote:7,finish:'',charm:'',title:'',tracer:'',blueprints:{},christmas:{xp:0,premium:false}});
function passLoad(){
 try{
  const saved=JSON.parse(localStorage.getItem('sd-season-1'));
  if(!saved)return passNew();
  return {
   xp:passInteger(saved.xp,0,PASS_TRACK.length*PASS_XP),bux:passInteger(saved.bux,0,1000000),
   christmas:{xp:passInteger(saved.christmas?.xp,0,CHRISTMAS_TRACK.length*CHRISTMAS_XP),premium:saved.christmas?.premium===true},
   premium:saved.premium===true,grants:passInteger(saved.grants,0,5),operator:operatorId(saved.operator),
   emote:passInteger(saved.emote,7,10),charm:idrExtra('charm',saved.charm),title:idrExtra('title',saved.title),tracer:idrExtra('tracer',saved.tracer),finish:typeof saved.finish==='string'?saved.finish:'',
   blueprints:saved.blueprints&&typeof saved.blueprints==='object'?saved.blueprints:{},
   stormfrontRewards:Array.isArray(saved.stormfrontRewards)?saved.stormfrontRewards.slice(-30):[]
  };
 }catch(e){return passNew()}
}
let pass=passLoad();
function passTier(state=pass){return Math.floor(state.xp/PASS_XP)}
function passOwns(type,id){
 if(window.SD_ENGINE_MOD){
  const owned=SpartanMod.profile.cosmetics.owned();
  return (owned[{card:'cards',emblem:'emblems',operator:'operators'}[type]]||owned.season?.[type])?.includes(id)===true;
 }
 return christmasOwns(type,id)||PASS_TRACK.some(({free,premium,bonus},tier)=>tier<passTier()&&
  (free?.[0]===type&&free[1]===id||pass.premium&&[premium,...bonus].some(([kind,key])=>kind===type&&key===id)));
}
function passExtra(type){if(window.SD_ENGINE_MOD)return SpartanMod.profile.cosmetics.equipped()[type]||'';return passOwns(type,pass[type])?pass[type]:''}
function passTracer(){return mode!=='Zombies'?PASS_TRACERS[passExtra('tracer')]?.color:undefined}
function lockerOwns(type,id){
 return type==='operator'&&(id==='recruit'||hasOwn(ZQUEST_OPERATORS,id)&&prof.zquest?.[id]===true)||passOwns(type,id);
}
function passOperator(){if(window.SD_ENGINE_MOD)return SpartanMod.profile.cosmetics.skinFor()||'recruit';return lockerOwns('operator',pass.operator)?pass.operator:'recruit'}
function passEmote(){return mode!=='Zombies'&&passOwns('emote',pass.emote)?pass.emote:7}
function passGrant(draft){
 if(draft.premium){
  const count=PASS_TRACK.slice(0,passTier(draft)).filter(t=>t.premium[0]==='bux').length;
  draft.bux+=Math.max(0,count-draft.grants)*200;
  draft.grants=Math.max(count,draft.grants);
 }
 return draft;
}
function passSave(draft){
 if(window.SD_MOD_SESSION)return false;
 try{localStorage.setItem('sd-season-1',JSON.stringify(draft))}catch(e){return false}
 pass=draft;return true;
}
function passFinishSeason(){
 if(!passSave(passGrant({...pass,xp:PASS_TRACK.length*PASS_XP,premium:true})))return false;
 passRender();
 idrRender();
 return true;
}
function passFinishMatch(result){
 if(window.SD_MOD_SESSION)return;
 if(mode==='Zombies'||result==='Disconnected'||t0<15)return;
 const oldTier=passTier(),reward=25+(won?25:0);
 const earned=Math.min(500,70+Math.floor(t0/2)+kills*14+(won?75:0));
 const draft=passGrant(addChristmasXp({...pass,xp:Math.min(PASS_TRACK.length*PASS_XP,pass.xp+earned),bux:pass.bux+reward},earned));
 if(!passSave(draft))return;
 MST.season={earned,reward,tiers:passTier()-oldTier};
}
$('#hsw').disabled=!!window.SD_SPLIT;
const passMaterials=new Map();
function christmasFinishArt(id,ctx,[base,shadow,accent]){
 if(!['evergreen','candycane','giftwrap'].includes(id))return false;
 const red=id==='candycane',gold=id==='giftwrap',side=128,random=MK.rnd(424177);
 ctx.fillStyle=base;ctx.fillRect(0,0,side,side);
 if(red){
  ctx.save();ctx.translate(0,24);ctx.rotate(-.52);
  for(let line=-4;line<8;line++){
   const x=line*32;
   ctx.fillStyle='#a51635';ctx.fillRect(x,-120,18,302);
   ctx.fillStyle='#dc3e5c';ctx.fillRect(x+1,-120,4,302);
   ctx.fillStyle='#78233c';ctx.fillRect(x+15,-120,3,302);
   ctx.fillStyle='#dd9e5e';ctx.fillRect(x+22,-120,1.25,302);
  }
  ctx.restore();
  ctx.fillStyle='#281c26';ctx.fillRect(0,1,side,5);ctx.fillRect(0,114,side,8);
  ctx.fillStyle='#efbc71';for(let x=0;x<side;x+=4)ctx.fillRect(x,120,2,1);
 }else if(gold){
  for(let i=-1;i<5;i++){
   const v=i*32;
   ctx.fillStyle=shadow;ctx.fillRect(v,0,11,side);ctx.fillRect(0,v,side,11);
   ctx.fillStyle='#9c4b60';ctx.fillRect(v+2,0,1,side);ctx.fillRect(0,v+2,side,1);
  }
  const points=(x,y,r)=>{
   ctx.beginPath();
   for(let i=0;i<16;i++){
    const a=i*Math.PI/8,d=i%2?r*.23:i%4?r*.52:r;
    if(i===0)ctx.moveTo(x+Math.cos(a)*d,y+Math.sin(a)*d);else ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
   }
   ctx.closePath();
  };
  for(let y=20;y<side;y+=32)for(let x=20;x<side;x+=32){
   ctx.fillStyle='#642639';points(x+.7,y+.8,8.7);ctx.fill();
   const fill=ctx.createLinearGradient(x-5,y-6,x+5,y+6);
   fill.addColorStop(0,accent);fill.addColorStop(.5,'#f5e1ad');fill.addColorStop(1,'#b58646');
   ctx.fillStyle=fill;points(x,y,8.5);ctx.fill();
  }
 }else{
  for(let y=-30;y<side+28;y+=26)for(let x=-28;x<side+28;x+=30){
   ctx.save();ctx.translate(x+(y%4)*4,y);ctx.rotate(-.62+(x%5)*.16);
   ctx.strokeStyle=shadow;ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(0,19);ctx.lineTo(0,-16);ctx.stroke();
   for(let i=0;i<10;i++)for(const dir of [-1,1]){
    const rise=i*3.1-13;
    ctx.lineWidth=.75;
    ctx.strokeStyle=i%3===0?accent:i%3===1?'#4e8770':'#2e6855';
    ctx.beginPath();ctx.moveTo(0,rise);ctx.lineTo(dir*(5.8+random()*4.3),rise-7+random()*1.4);ctx.stroke();
   }
   ctx.restore();
  }
  for(let i=0;i<71;i++){
   const a=random()*side,b=random()*side;
   ctx.fillStyle=i%5===0?'#d6e4de':'#589180';ctx.fillRect(a,b,i%4===0?1.7:.75,.66);
  }
 }
 for(let i=0;i<1600;i++){
  ctx.fillStyle=i%3===0?'#ffffff09':'#120f1410';
  ctx.fillRect(random()*side,random()*side,.57,.68);
 }
 return true;
}

function passCamoMaterial(k,name){
 if(typeof name!=='string'||!name.startsWith('pass/'))return;
 const id=name.slice(5),finish=hasOwn(PASS_FINISHES,id)&&PASS_FINISHES[id];
 if(!finish||(finish.weapon&&finish.weapon!==k))return;
 if(!passMaterials.has(id)){
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const g=cv.getContext('2d'),[base,shadow,accent]=finish.colors;
  g.fillStyle=base;g.fillRect(0,0,128,128);
  g.fillStyle=shadow;
  if(christmasFinishArt(id,g,finish.colors)){
   const texture=new THREE.CanvasTexture(cv);texture.anisotropy=4;
   const material=new THREE.MeshLambertMaterial({map:texture,color:0xffffff});
   passMaterials.set(id,material);
   return material;
  }
  if(id==='tideline'){
   for(let i=-1;i<9;i++){
    g.beginPath();g.moveTo(-4,i*18);g.bezierCurveTo(28,i*18-17,76,i*18+13,132,i*18-6);
    g.lineTo(132,i*18);g.bezierCurveTo(83,i*18+17,29,i*18-10,-4,i*18+10);g.fill();
   }
  }else if(id==='fracture'){
   for(let i=0;i<8;i++){
    const x=(i*43)%128,y=(i*29)%128;
    g.beginPath();g.moveTo(x-23,y-18);g.lineTo(x+24,y-7);g.lineTo(x+3,y+28);g.closePath();g.fill();
   }
  }else if(Number.isInteger(finish.pattern)){
   const variant=finish.pattern;
   g.lineWidth=1.7+(variant%3);
   for(let i=0;i<19;i++){
    const x=(i*(variant*4+19))%136,y=(i*(variant*6+23))%128,r=8+(i*(variant+2))%31;
    g.strokeStyle=i%3===0?accent:shadow;
    g.fillStyle=g.strokeStyle;g.beginPath();
    switch(variant%5){
     case 0:g.ellipse(x,y,r,r*.6,variant/4,0,Math.PI*2);g.stroke();break;
     case 1:g.moveTo(x-r,y+r);g.lineTo(x,y-r);g.lineTo(x+r,y+r);g.stroke();break;
     case 2:g.moveTo(x-r,y);g.lineTo(x,y-r);g.lineTo(x+r,y);g.lineTo(x,y+r);g.closePath();g.fill();break;
     case 3:g.moveTo(x-r,y+r);g.quadraticCurveTo(x+r,y+r,x+r,y-r);g.stroke();break;
     case 4:g.rect(x-r,y-r,r,r*.6);g.stroke();break;
    }
   }
  }else{
   for(let i=-3;i<8;i++){g.save();g.translate(i*27,0);g.transform(1,0,-.55,1,0,0);g.fillRect(0,0,id==='ember'?16:8,128);g.restore()}
  }
  g.fillStyle=accent;
  for(let i=0;i<10;i++){const x=(i*31)%126,y=(i*19)%126;g.fillRect(x,y,id==='fracture'?2:12,id==='fracture'?9:2)}
  const texture=new THREE.CanvasTexture(cv);
  passMaterials.set(id,new THREE.MeshLambertMaterial({map:texture,color:0xffffff}));
 }
 return passMaterials.get(id);
}
function passWeaponData(k){
 const id=pass.blueprints[k];
 if(typeof id==='string'&&PASS_FINISHES[id]?.weapon===k&&passOwns('blueprint',id))return PASS_FINISHES[id];
}
function passFinish(k){
 if(app!=='mp'||(run&&mode==='Zombies')||sel.mode==='Zombies')return '';
 const blueprint=pass.blueprints[k];
 if(passWeaponData(k))return 'pass/'+blueprint;
 return passOwns('camo',pass.finish)?'pass/'+pass.finish:'';
}
function passAttachments(k,list){
 const blueprint=mode==='Zombies'?null:passWeaponData(k);
 return fittedAttachments(k,blueprint?[...list,...blueprint.parts]:list);
}
function passName(type,id){
 switch(type){
  case 'operator':return OPERATORS[id].name;
  case 'card':return IDR_CARDS[id].name;
  case 'emblem':return IDR_PRESETS[id].name;
  case 'emote':return PASS_EMOTES[id].name;
  case 'camo':case 'blueprint':return PASS_FINISHES[id].name;
  case 'charm':case 'title':case 'tracer':return PASS_EXTRAS[type][id].name;
  case 'bux':return id+' Mehrbod Bux';
 }
}
const PASS_TYPE={operator:'Operator',card:'Calling card',emblem:'Emblem',emote:'Emote',camo:'Camo',blueprint:'Blueprint',charm:'Weapon charm',title:'Player title',tracer:'Tracer finish',bux:'Currency'};
let passPage=0,passPick=0,passLane='premium';
function passArt(type,id,detail=false){
 switch(type){
  case 'card':{
   const card=IDR_CARDS[id];
   return '<span class="idr-art-frame" style="--idr-ink:'+card.ink+';--idr-shade:'+card.shade+'">'+idrCardArt(card)+'</span>';
  }
  case 'emblem':return '<span class="idr-badge">'+idrEmblemArt(IDR_PRESETS[id].layers)+'</span>';
  case 'operator':return detail?studioMarkup(type,id):'<canvas data-operator-thumb="'+id+'" width="88" height="76" aria-hidden="true"></canvas>';
  case 'camo':if(detail)return studioMarkup(type,id);return '<span class="pass-swatch" style="--sw-a:'+PASS_FINISHES[id].colors[0]+';--sw-b:'+PASS_FINISHES[id].colors[1]+';--sw-c:'+PASS_FINISHES[id].colors[2]+'"></span>';
  case 'blueprint':return detail?studioMarkup(type,id):'<span class="pass-icon" aria-hidden="true">⌁</span>';
  case 'emote':return detail?studioMarkup(type,id):'<svg class="pass-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">'+PASS_EMOTES[id].path+'</svg>';
  case 'charm':return detail?studioMarkup(type,id):'<span class="pass-icon" aria-hidden="true">◇</span>';
  case 'title':return id==='snowDay'?'<span class="pass-title-art courier-title">'+PASS_TITLES[id].name+'</span>':'<span class="pass-title-art">✦ '+PASS_TITLES[id].name+'</span>';
  case 'tracer':return '<span class="pass-tracer-art'+(id==='ribbonSpark'?' christmas-tracer':'')+'" style="--pass-tracer:#'+PASS_TRACERS[id].color.toString(16)+'"></span>';
  case 'bux':return '<span class="pass-icon pass-coin" aria-hidden="true">M</span>';
 }
}
let christmasView=false,christmasPick=6,christmasLane='premium',christmasVisible=christmasAvailable();
function renderPasses(){
 const section=$('#p-passes'),focused=section.contains(document.activeElement)?document.activeElement.dataset.passDestination:null;
 const choices=[['battle','Battle Pass','Season 01']];
 if(christmasAvailable())choices.push(['christmas','Christmas Mini-Pass','December 1–31']);
 section.innerHTML=`<header class="panel-head"><h2 id="passes-title">Passes</h2></header>
  <div class="pass-choices">${choices.map(([route,name,subtitle])=>`<button type="button" class="pass-choice" data-pass-destination="${route}">
   <canvas class="pass-choice-art" data-pass-artwork="${route}" width="880" height="490" aria-hidden="true"></canvas>
   <span class="pass-choice-copy"><small>${subtitle}</small><strong>${name}</strong></span>
   <span class="pass-choice-arrow" aria-hidden="true">›</span>
  </button>`).join('')}</div>`;
 if(focused)section.querySelector('[data-pass-destination="'+focused+'"]')?.focus({preventScroll:true});
}
$('#p-passes').addEventListener('click',event=>{
 const button=event.target.closest('[data-pass-destination]');
 if(!button)return;
 const destination=button.dataset.passDestination;
 if(destination==='christmas'&&!christmasAvailable()){renderPasses();return}
 christmasView=destination==='christmas';
 openMenuPanel('pass');
});
function christmasRender(focus){
 if(!christmasAvailable()){christmasView=false;return passRender()}
 const section=$('#p-pass'),tier=christmasTier(),state=pass.christmas||{xp:0,premium:false};
 const [kind,id]=CHRISTMAS_TRACK[christmasPick][christmasLane];
 const name=passName(kind,id),unlocked=christmasOwns(kind,id),scroll=section.scrollTop;
 const oldTrack=section.querySelector('.pass-track')?.scrollLeft||0;
 const status=unlocked?'Unlocked in Locker':christmasLane==='premium'&&!state.premium?'Premium reward':'Locked';
 const progress=tier===CHRISTMAS_TRACK.length?CHRISTMAS_XP:state.xp%CHRISTMAS_XP;
 function reward([type,key],i,lane){
  const owned=christmasOwns(type,key),selected=christmasPick===i&&christmasLane===lane;
  const art=['blueprint','charm','camo'].includes(type)?
   `<canvas data-christmas-thumb="${type}" data-christmas-item="${key}" width="148" height="66" aria-hidden="true"></canvas>`:passArt(type,key);
  return `<button class="pass-reward ${lane}${owned?' owned':''}" data-christmas-tier="${i}" data-christmas-lane="${lane}" aria-pressed="${selected}"
    aria-label="${lane==='premium'?'Premium':'Free'} tier ${i+1}, ${passName(type,key)}${owned?', unlocked':''}">
    <span class="reward-art">${art}</span><b>${passName(type,key)}</b>${owned?'<small aria-hidden="true">✓</small>':''}</button>`;
 }
 section.innerHTML=`<div class="christmas-pass">
  <header class="panel-head christmas-heading">
   <div><button type="button" class="text-button back-link" data-panel="passes">Back to Passes</button><h2>Christmas Mini-Pass</h2><p>December 1–31</p></div>
   <div class="pass-wallet"><div><span>Mehrbod Bux</span><strong>${pass.bux.toLocaleString()}</strong></div>
    <button class="big" data-christmas-buy${state.premium||pass.bux<CHRISTMAS_PRICE?' disabled':''}>
     ${state.premium?'Premium active':'Unlock Premium · 500 Bux'}</button></div>
  </header>
  <div class="christmas-reward-preview">
   <canvas class="christmas-depot-art" data-pass-artwork="depot" width="880" height="490" aria-hidden="true"></canvas>
   <div class="christmas-preview-copy">
    <p>Tier ${christmasPick+1} · ${christmasLane==='premium'?'Premium':'Free'} · ${PASS_TYPE[kind]}</p>
    <h3>${name}</h3><span>${status}</span>
    <div class="pass-progress"><div><b>Tier ${tier} / 7</b><small>${tier===7?'Pass complete':progress+' / '+CHRISTMAS_XP+' XP'}</small></div>
     <progress aria-label="XP to next Christmas tier" value="${progress}" max="${CHRISTMAS_XP}"></progress></div>
   </div>
   <div class="christmas-preview-art">${passArt(kind,id,true)}</div>
  </div>
  <div class="pass-board christmas-board">
   <div class="pass-lanes" aria-hidden="true"><span>Tier</span><b>Free</b><b>Premium</b></div>
   <ol class="pass-track">${CHRISTMAS_TRACK.map(({free,premium},i)=>`<li class="${i<tier?'complete':''}"><b class="pass-tier">${i+1}</b>${reward(free,i,'free')}${reward(premium,i,'premium')}</li>`).join('')}</ol>
  </div>
  <p class="christmas-earn">Earn XP in Multiplayer matches and completed Stormfront missions.</p><p id="pass-note" role="status"></p>
 </div>`;
 section.scrollTop=scroll;
 section.querySelector('.pass-track').scrollLeft=oldTrack;
 if(focus)section.querySelector(focus)?.focus({preventScroll:true});
}
function refreshChristmasAvailability(){
 const available=christmasAvailable();
 if(available===christmasVisible)return;
 christmasVisible=available;
 if($('#p-pass').classList.contains('on')&&christmasView&&!available){christmasView=false;openMenuPanel('passes')}
 else if($('#p-passes').classList.contains('on'))renderPasses();
}
setInterval(refreshChristmasAvailability,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshChristmasAvailability()});

function passRender(focus){
 if(christmasView&&christmasAvailable())return christmasRender(focus);
 christmasView=false;
 const tier=passTier(),pos=pass.xp%PASS_XP,total=PASS_TRACK.length,pages=Math.ceil(total/PASS_PAGE_SIZE),start=passPage*PASS_PAGE_SIZE;
 const [type,id]=PASS_TRACK[passPick][passLane],earned=tier>passPick,ready=earned&&(passLane==='free'||pass.premium);
 const capstone=passPick===99&&passLane==='premium';
 const desc=capstone?'The Apex field kit includes the Apex Transponder charm and Beyond the Horizon title.':
  type==='blueprint'?W[PASS_FINISHES[id].weapon].n+' · '+PASS_FINISHES[id].parts.join(' + '):
  type==='bux'?'Added to your wallet when you earn this tier.':'Equip this reward in the Locker once unlocked.';
 function reward(item,index,lane){
  if(!item)return '<div class="pass-empty" aria-hidden="true"></div>';
  const [type,id]=item,ready=index<tier&&(lane==='free'||pass.premium),picked=index===passPick&&lane===passLane;
  return `<button class="pass-reward ${lane}${ready?' owned':''}" data-pass-tier="${index}" data-pass-lane="${lane}" aria-pressed="${picked}"
   aria-label="${(lane==='free'?'Free':'Premium')+' tier '+(index+1)+', '+PASS_TYPE[type]+' '+passName(type,id)+(ready?', unlocked':', locked')}">
   <span class="reward-art">${passArt(type,id)}</span><b>${passName(type,id)}</b>${ready?'<small aria-hidden="true">✓</small>':''}</button>`;
 }
 const section=$('#p-pass'),scroll=section.scrollTop,trackScroll=section.querySelector('.pass-track')?.scrollLeft||0;
 section.innerHTML=`<header class="panel-head pass-header"><div><button type="button" class="text-button back-link" data-panel="passes">Back to Passes</button><p class="eyebrow">Season 01</p><h2>Battle Pass</h2></div>
  <div class="pass-wallet"><div><span>Mehrbod Bux</span><strong>${pass.bux.toLocaleString()}</strong></div>
  <button class="big${pass.premium?' alt':''}" data-pass-buy${pass.premium||pass.bux<PASS_PRICE?' disabled':''}>${pass.premium?'Premium active':'Unlock Premium · 1,000'}</button></div></header>
  <div class="pass-preview${capstone?' pass-capstone':''}"${capstone?' data-map-art="Dry Dock"':''}><div class="pass-preview-art">${passArt(type,id,true)}</div>
  <div class="pass-preview-info"><div class="mode-label"><i></i>${'Tier '+(passPick+1)+' · '+(passLane==='free'?'Free':'Premium')+' · '+PASS_TYPE[type]}</div>
  <h3>${passName(type,id)}</h3><p>${desc}</p><span class="pass-unlock">${ready?'Unlocked':earned?'Premium required':'Locked'}</span></div>
  <div class="pass-season"><span>After the Signal</span><button class="text-button" data-pass-final>Tier 100 reward <span aria-hidden="true">↗</span></button></div></div>
  <div class="pass-controls"><div class="pass-progress">
   <div><b>Tier ${tier} / ${total}</b><span>${tier===total?'Pass complete':pos+' / '+PASS_XP+' XP'}</span></div>
   <progress aria-label="XP to next Battle Pass tier" value="${tier===total?PASS_XP:pos}" max="${PASS_XP}"></progress>
  </div><div class="pass-page-tools">
   <button class="idr-button" aria-label="Previous chapter" data-pass-step="-1" ${passPage===0?'disabled':''}>‹</button>
   <select id="pass-page" aria-label="Reward chapter">${PASS_CHAPTERS.map(([name],i)=>`<option value="${i}"${i===passPage?' selected':''}>${name} · ${(i*10+1)+'–'+(i*10+10)}</option>`).join('')}</select>
   <button class="idr-button" aria-label="Next chapter" data-pass-step="1" ${passPage===pages-1?'disabled':''}>›</button>
  </div></div>
  <div class="pass-board"><div class="pass-lanes" aria-hidden="true"><span>Tier</span><b>Free</b><b>Premium</b></div>
   <ol class="pass-track" start="${start+1}">${PASS_TRACK.slice(start,start+PASS_PAGE_SIZE).map((r,i)=>{
     const index=start+i;
     return `<li class="${index<tier?'complete':''}"><b class="pass-tier">${index+1}</b>${reward(r.free,index,'free')}${reward(r.premium,index,'premium')}</li>`;
    }).join('')}</ol></div>
  <div class="pass-foot"><span>Earn XP in Multiplayer matches and completed Stormfront missions.</span><span>Earn up to 1,000 Bux back on Premium.</span></div><p id="pass-note" role="status"></p>`;
 section.scrollTop=scroll;
 section.querySelector('.pass-track').scrollLeft=focus==='#pass-page'?0:trackScroll;
 if(focus){
  const target=section.querySelector(focus);
  target?.focus({preventScroll:true});
  if(target?.matches('[data-pass-tier]'))target.scrollIntoView({block:'nearest',inline:'nearest'});
 }
}
const LOCKER_GROUPS={
 operators:['Operators',['operator']],weapon:['Weapon finishes',['camo','blueprint']],
 emotes:['Emotes',['emote']],charms:['Weapon charms',['charm']],titles:['Player titles',['title']],tracers:['Tracer finishes',['tracer']]
};
let lockerGroup='operators',lockerSelection=['operator',null];
function lockerList(group){
 const types=LOCKER_GROUPS[group][1];
 if(types[0]==='operator')return Object.keys(OPERATORS).map(id=>['operator',id]);
 if(types[0]==='camo')return Object.entries(PASS_FINISHES).map(([id,f])=>[f.type,id]);
 if(types[0]==='emote')return Object.keys(PASS_EMOTES).map(id=>['emote',Number(id)]);
 return Object.keys(PASS_EXTRAS[types[0]]).map(id=>[types[0],id]);
}
function lockerEquipped(type,id){
 if(type==='operator')return passOperator()===id;
 if(type==='emote')return pass.emote===id&&passOwns(type,id);
 if(type==='camo')return pass.finish===id&&passOwns(type,id);
 if(type==='blueprint')return passWeaponData(PASS_FINISHES[id].weapon)===PASS_FINISHES[id];
 return passExtra(type)===id;
}
function passLocker(){
 const choices=lockerList(lockerGroup).filter(([type,id])=>lockerOwns(type,id));
 if(!choices.length)return '<p class="sub locker-empty">No unlocked items in this category.</p>';
 if(lockerGroup==='operators')choices.sort((a,b)=>(passRewardTier(...a)||(a[1]==='recruit'?0:101))-(passRewardTier(...b)||(b[1]==='recruit'?0:101)));
 if(!choices.some(([t,id])=>t===lockerSelection[0]&&id===lockerSelection[1]))lockerSelection=choices.find(([t,id])=>lockerEquipped(t,id))||choices[0];
 const [type,id]=lockerSelection,active=lockerEquipped(type,id);
 const name=passName(type,id),quest=type==='operator'?ZQUEST_OPERATORS[id]:null;
 const detail=type==='blueprint'?W[PASS_FINISHES[id].weapon].n+' · '+PASS_FINISHES[id].parts.join(' + '):
  type==='emote'?'Emote wheel slot 8':type==='charm'?'Mounted on your weapon':type==='title'?'Displayed on your player card':
  type==='tracer'?'Bullet trail color':type==='camo'?'Multiplayer weapon finish':quest?quest+' quest reward':'Operator';
 const tiles=choices.map(([kind,key])=>{
  const equipped=lockerEquipped(kind,key),selected=kind===type&&key===id;
  return '<button class="pass-gear locker-tile" data-locker-view="'+kind+'" data-gear-id="'+key+'" aria-pressed="'+selected+'">'+
   passArt(kind,key)+'<b>'+passName(kind,key)+'</b>'+(equipped?'<small>Equipped</small>':'')+'</button>';
 }).join('');
 return '<div class="locker-showcase"><aside class="locker-feature"><div class="locker-model">'+passArt(type,id,true)+'</div>'+
  '<div class="locker-details"><span class="eyebrow">'+PASS_TYPE[type]+'</span><strong>'+name+'</strong><p>'+detail+'</p>'+
  '<button class="idr-button studio-primary" data-gear="'+type+'" data-gear-id="'+id+'"'+(active&&type==='operator'?' disabled':'')+'>'+
  (active?(type==='operator'?'Equipped':'Unequip'):'Equip')+'</button></div></aside>'+
  '<div class="locker-catalog"><div class="pass-gear-grid">'+tiles+'</div></div></div>';
}
function passEquip(type,key){
 const id=type==='emote'?Number(key):key;
 if(!lockerOwns(type,id))return;
 const draft={...pass};
 if(type==='operator')draft.operator=id;
 if(type==='emote')draft.emote=pass.emote===id?7:id;
 if(hasOwn(PASS_EXTRAS,type))draft[type]=pass[type]===id?'':id;
 if(type==='camo')draft.finish=pass.finish===id?'':id;
 if(type==='blueprint'){
  const key=PASS_FINISHES[id].weapon;
  draft.blueprints={...pass.blueprints,[key]:pass.blueprints[key]===id?'':id};
 }
 if(!passSave(draft)){$('#idr-status').textContent='Browser storage is unavailable.';return}
 if((type==='operator'||hasOwn(PASS_EXTRAS,type))&&net){netSend({t:'identity',look:idrLocal()});lobbyList()}
 idrRender('[data-gear="'+type+'"][data-gear-id="'+id+'"]');
 $('#idr-status').textContent='Locker updated.';
}
$('#p-pass').addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||button.disabled)return;
 if(christmasView){
  if(!christmasAvailable()){christmasView=false;openMenuPanel('passes');return}
  if(button.dataset.christmasTier!==undefined){
   christmasPick=Number(button.dataset.christmasTier);christmasLane=button.dataset.christmasLane;
   christmasRender('[data-christmas-tier="'+christmasPick+'"][data-christmas-lane="'+christmasLane+'"]');
  }else if(button.hasAttribute('data-christmas-buy')){
   pass=passLoad();
   if(pass.christmas.premium||pass.bux<CHRISTMAS_PRICE){christmasRender();return}
   const draft={...pass,bux:pass.bux-CHRISTMAS_PRICE,christmas:{...pass.christmas,premium:true}};
   if(passSave(draft)){christmasRender();$('#pass-note').textContent='Premium unlocked.'}
   else $('#pass-note').textContent='Browser storage is unavailable.';
  }
  return;
 }
 if(button.dataset.passTier!==undefined){
  passPick=Number(button.dataset.passTier);passLane=button.dataset.passLane;
  passRender('[data-pass-tier="'+passPick+'"][data-pass-lane="'+passLane+'"]');
 }else if(button.hasAttribute('data-pass-final')){
  passPick=PASS_TRACK.length-1;passPage=Math.floor(passPick/PASS_PAGE_SIZE);passLane='premium';
  passRender('[data-pass-final]');
  const track=$('#p-pass .pass-track');track.scrollLeft=track.scrollWidth;
 }else if(button.dataset.passStep){
  passPage+=Number(button.dataset.passStep);passPick=passPage*PASS_PAGE_SIZE;passLane='premium';
  passRender('#pass-page');
 }else if(button.hasAttribute('data-pass-buy')&&!pass.premium&&pass.bux>=PASS_PRICE){
  if(passSave(passGrant({...pass,premium:true,bux:pass.bux-PASS_PRICE}))){
   passRender();$('#pass-note').textContent='Premium active. Earned Premium rewards are in your Locker.';
  }else $('#pass-note').textContent='Browser storage is unavailable.';
 }
});
$('#p-pass').addEventListener('change',event=>{
 if(event.target.id!=='pass-page')return;
 passPage=Number(event.target.value);passPick=passPage*PASS_PAGE_SIZE;passLane='premium';
 passRender('#pass-page');
});

/* Local split screen uses the same match rules and packet handlers as a private match. */
const sdSplit=window.SD_SPLIT;
function splitPads(){
 try{return [...(navigator.getGamepads?.()||[])].filter(g=>g?.connected&&g.axes.length>=4)}catch(e){return []}
}
function launchSplit(settings){
 if(window.SD_MOD_SESSION)return;
 const [first,second]=splitPads();if(!second)return;
 const url=new URL(location.href),room=Math.random().toString(36).slice(2,12).padEnd(6,'0');
 for(const [key,value] of Object.entries({...settings,split:room,g1:first.index,g2:second.index}))url.searchParams.set(key,value);
 location.assign(url);
}
class SplitEvents{
 constructor(){this.events=new Map()}
 on(name,fn){if(!this.events.has(name))this.events.set(name,[]);this.events.get(name).push(fn);return this}
 emit(name,value){for(const fn of this.events.get(name)||[])fn(value)}
}
class SplitLink extends SplitEvents{
 constructor(owner,peer){super();this.owner=owner;this.peer=peer;this.open=false;this.timer=0}
 accept(){if(this.open)return;clearInterval(this.timer);this.open=true;this.emit('open')}
 send(packet){if(this.open)this.owner.post('data',this.peer,packet)}
 close(notify=true){
  clearInterval(this.timer);
  const existed=this.owner.links.delete(this.peer);
  if(!existed)return;
  this.open=false;
  if(notify)this.owner.post('close',this.peer);
  queueMicrotask(()=>this.emit('close'));
 }
}
class SplitPeer extends SplitEvents{
 constructor(id){
  super();
  this.host=!!id;this.id=id||'local-seat-2';this.links=new Map();this.open=false;
  this.channel=new BroadcastChannel('spartan-split:'+sdSplit.room);
  this.channel.onmessage=event=>this.receive(event.data);
  queueMicrotask(()=>{this.open=true;this.emit('open',this.id)});
 }
 post(type,to,packet){this.channel.postMessage({type,from:this.id,to,packet})}
 receive({type,from,to,packet}){
  if(to!==this.id||from===this.id)return;
  let link=this.links.get(from);
  if(type==='join'&&this.host){
   if(!link){link=new SplitLink(this,from);this.links.set(from,link);this.emit('connection',link)}
   this.post('accepted',from);link.accept();
  }else if(type==='accepted'&&link){
   link.accept();
  }else if(type==='data'&&link?.open){
   link.emit('data',packet);
  }else if(type==='close'&&link){
   link.close(false);
  }
 }
 connect(id){
  if(this.links.has(id))return this.links.get(id);
  const link=new SplitLink(this,id);
  this.links.set(id,link);
  link.timer=setInterval(()=>this.post('join',id),350);
  this.post('join',id);return link;
 }
 reconnect(){}
 destroy(){this.open=false;for(const link of this.links.values())link.close();this.channel.close()}
}
function bootSplitSeat(){
 $('#split-start').closest('.split-entry').hidden=true;
 $('#private-party').hidden=true;
 $('#startnet').hidden=true;
 const appMode=sdSplit.app==='zm'?'zm':'mp';
 setApp(appMode);
 const name=$('#nm');
 if(!localStorage.getItem('sdrill-name')){name.value='Player '+sdSplit.seat;profileHeading()}
 $('#nav button.'+appMode+'[data-p=priv]').click();
 if(sdSplit.seat===1){
  if([...$('#pmode').options].some(o=>o.value===sdSplit.mode))$('#pmode').value=sdSplit.mode;
  if([...$('#pm').options].some(o=>o.value===sdSplit.map))$('#pm').value=sdSplit.map;
  $('#pbots').value=passInteger(Number(sdSplit.bots),0,12);
  $('#pbots').dispatchEvent(new Event('input'));
  hostMatch(sdSplit.room.slice(0,5).toUpperCase());
  const wait=setInterval(()=>{
   if(conns.some(c=>c.vf)&&Object.keys(names).length>=2){clearInterval(wait);hostStart()}
  },150);
  addEventListener('pagehide',()=>clearInterval(wait),{once:true});
 }else{
  joinMatch(sdSplit.room.slice(0,5).toUpperCase());
 }
}
addEventListener('sd-ready',()=>{
 if(window.SD_MOD_SESSION)return;
 if(sdSplit){bootSplitSeat();return}
 const button=$('#split-start'),help=$('#split-help');
 if(typeof BroadcastChannel!=='function'){help.textContent='Local split screen needs a browser with BroadcastChannel support.';return}
 const update=()=>{
  const count=splitPads().length;
  button.disabled=count<2;
  help.textContent=count<2?'Connect two controllers and press a button on each.':'Two controllers ready. The selected host mode and map apply to both players.';
 };
 addEventListener('gamepadconnected',update);addEventListener('gamepaddisconnected',update);
 setInterval(()=>{if($('#p-priv.on')&&$('#menu').style.display!=='none')update()},750);
 button.onclick=()=>launchSplit({map:$('#pm').value,mode:$('#pmode').value,bots:$('#pbots').value,app});
 update();
});

/* Live menu studio. Only the visible showroom is drawn and it shares the arsenal renderer. */
const studio={scene:null,camera:null,content:null,key:'',yaw:.28,pitch:.07,last:0,entered:0,dirty:false};
const studioMotion=matchMedia('(prefers-reduced-motion:reduce)');
function studioMarkup(type,id){
 const label=passName(type,id)+' live preview';
 return '<div class="studio-stage"><canvas data-studio="'+type+'" data-studio-id="'+id+'" aria-label="'+esc(label)+'"></canvas>'+
  '<div class="studio-orbit"><button class="idr-button" data-orbit="-1" aria-label="Rotate left">‹</button><button class="idr-button" data-orbit="1" aria-label="Rotate right">›</button></div></div>';
}
function studioPane(){
 if(fin||R.xr?.isPresenting)return null;
 return $('#menu').style.display==='block'&&$('#menu .pn.on')||$('#home').style.display==='block'&&$('#home');
}
/* The staging bay and operators share a camera, lights and depth buffer. */
let lobbyBay=null;
function buildLobbyBay(){
 const bay=new THREE.Group(),shell=mkBake(MK.rnd(481));
 const steel=0x232b31,edges=0x3e4d54,bulkhead=0x182026,concrete=0x283338;
 const dark=0x10171d,amber=0xbf8439,cool=0xa8dbe1;
 const floorHeight=-.083;
 const beam=(x,y,z,w,h,d,color,roll=0)=>shell.box(x,y,z,w,h,d,color,'m',0,0,roll);
 const strut=(ax,ay,az,bx,by,bz,width,color)=>shell.rod(ax,ay,az,bx,by,bz,width,width,color,'m',4);

 // Steel decking, cable trenches and two painted clearance lanes.
 shell.bot(0,floorHeight-.26,-7,18,.22,27,concrete,'s');
 const deck=new THREE.InstancedMesh(new THREE.BoxGeometry(4.02,.06,4.02),gMat('metal',0x273139),28);
 const tileTransform=new THREE.Matrix4();
 deck.receiveShadow=true;
 let tile=0;
 for(let row=0;row<7;row++){
  const z=4-row*4.06;
  for(const x of [-6.1,-2.04,2.04,6.1]){
   deck.setMatrixAt(tile++,tileTransform.makeTranslation(x,floorHeight-.03,z));
   beam(x,floorHeight+.002,z+1.91,3.72,.004,.032,0x556267);
  }
  for(const x of [-2.4,2.4]){
   shell.box(x,floorHeight+.003,z,.05,.005,3.5,amber,'s');
   shell.box(x,floorHeight+.006,z-1.6,.08,.01,.22,0xa8d2ce,'e');
  }
 }
 deck.instanceMatrix.needsUpdate=true;
 bay.add(deck);
 for(const x of [-3.16,3.16]){
  beam(x,-.075,-6,.31,.026,22,dark);
  for(let z=-16;z<5;z+=.21)beam(x,-.059,z,.25,.023,.036,edges);
 }

 // Receding portal frames, ribs and warm ceiling fixtures.
 for(const [depth,z] of [-2.75,-6.8,-10.85,-14.9].entries()){
  for(const side of [-1,1]){
   const x=side*4.65;
   beam(x,2.1,z,.48,4.35,.52,bulkhead);
   beam(x-side*.23,2.06,z+.32,.12,4.3,.3,edges);
   beam(x,4.16,z,1.12,.26,.63,edges,side*.51);
   beam(x-side*.58,4.39,z,1.25,.22,.56,steel,side*.46);
   beam(x,.47,z+.37,.57,.94,.18,steel);
   for(let i=0;i<3;i++)beam(x,.2+i*.16,z+.477,.40,.038,.019,amber,-.24);
   shell.box(x-side*.26,1.66,z+.385,.15,.13,.035,0xe9b665,'e');
   for(const y of [.51,2.31,3.7])shell.cyl(x+side*.125,y-.045,z+.285,.047,.047,.12,dark,'m',8,Math.PI/2);
  }
  beam(0,4.66,z,8.7,.4,.56,bulkhead);
  beam(0,4.42,z,7.7,.12,.28,edges);
  for(const x of [-2.88,2.88]){
   beam(x,4.32,z+.17,1.97,.12,.31,steel);
   shell.box(x,4.245,z+.18,1.82,.035,.14,depth%2?0x9fd0db:0xffcc83,'e');
  }
 }
 shell.bot(0,4.95,-8.5,19,.23,26,bulkhead,'m');

 // Catwalks, service walls and a deeper loading door behind the bay.
 for(const side of [-1,1]){
  const x=side*6.85,rail=side*4.96;
  shell.bot(x,0,-7.7,.38,5.3,24,bulkhead,'s');
  beam(side*5.77,2.68,-8.4,1.89,.16,17,steel);
  beam(rail,3.5,-8.4,.077,.082,17,amber);
  beam(rail,3.07,-8.4,.064,.063,17,edges);
  for(let z=-16.2;z<=-.4;z+=1.23){
   beam(rail,3.13,z,.071,.86,.076,edges);
   if(Math.round(z*10)%2===0)strut(side*5.8,2.63,z,side*6.63,1.78,z,.09,steel);
  }
  for(const z of [-2.3,-4.9,-7.5,-9.95,-12.55]){
   beam(side*6.53,1.5,z,.16,2.65,2.37,concrete);
   beam(side*6.45,1.13,z,.22,.27,2.32,dark);
  }
  for(const z of [-.95,-6.8,-12.15]){
   const cx=side*(z===-.95?5.45:4.97);
   shell.bot(cx,-.075,z,1.16,.72,1.24,0x4b5550,'s');
   beam(cx,.63,z,1.19,.10,1.28,steel);
   for(const offset of [-.41,.41])beam(cx+offset,.3,z+.63,.14,.58,.08,edges);
   shell.box(cx,.48,z+.67,.20,.13,.025,amber,'s');
  }
 }
 shell.bot(0,0,-18.95,16,5.4,.51,bulkhead,'s');
 beam(0,1.86,-18.62,7.26,3.72,.14,dark);
 for(let i=0;i<9;i++){
  const y=.3+i*.39;
  beam(0,y,-18.5,6.91,.33,.18,i%2===0?0x394955:0x34434b);
  beam(0,y+.182,-18.352,6.9,.032,.075,0x496775);
 }
 for(const side of [-1,1]){
  beam(side*3.58,2.03,-18.15,.52,4.23,.61,steel);
  shell.box(side*3.285,1.93,-17.83,.081,3.59,.045,cool,'e');
  shell.box(side*3.58,4.28,-17.79,.48,.104,.081,0xf1af67,'e');
 }
 beam(0,4.22,-18.03,7.78,.35,.78,steel);
 shell.box(0,4.16,-17.59,6.22,.048,.05,cool,'e');
 for(const x of [-2.42,2.42]){
  beam(x,5.06,-8.35,1.18,.22,13.5,dark);
  beam(x,4.9,-8.35,.95,.19,13.5,steel);
  for(let z=-14;z<=-2;z+=.21)beam(x,4.791,z,.82,.04,.059,edges);
 }

 for(const part of shell.build(bay)){
  part.castShadow=false;part.receiveShadow=true;
  part.updateMatrix();part.matrixAutoUpdate=false;
 }
 const blue=new THREE.PointLight(0x4fc9ef,2,21,1.43);
 blue.position.set(.73,2.74,-14.6);
 const work=new THREE.PointLight(0xffa64f,2.15,12,1.32);
 work.position.set(-2.83,3.69,-3.2);
 const edgeLight=new THREE.SpotLight(0xffcd86,1.85,10,Math.PI/6,.86,1.37);
 edgeLight.position.set(.62,3.47,-1.29);
 edgeLight.target.position.set(.7,.25,.22);
 bay.add(blue,work,edgeLight,edgeLight.target);
 return bay;
}

function studioInit(){
 studio.scene=new THREE.Scene();studio.camera=new THREE.PerspectiveCamera(34,1,.01,80);
 const ambient=new THREE.HemisphereLight(0xffead8,0x4f5359,.77),key=new THREE.DirectionalLight(0xffe5bf,1.12);
 const rim=new THREE.DirectionalLight(0xc3ddf6,.98),fill=new THREE.DirectionalLight(0xe4edf6,.24);
 key.position.set(3.4,4.3,3.8);rim.position.set(-4,1.8,-3);fill.position.set(-2,1.1,3.2);
 key.castShadow=true;key.shadow.mapSize.set(768,768);
 key.shadow.camera.left=key.shadow.camera.bottom=-2.1;
 key.shadow.camera.right=key.shadow.camera.top=2.1;
 key.shadow.camera.near=.1;key.shadow.camera.far=12;key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.015;
 studio.scene.add(ambient,key,rim,fill);
}
const studioBase={
 geo:new THREE.LatheGeometry([[0,-.063],[.426,-.063],[.449,-.055],[.453,-.037],[.422,-.019],[.403,-.008],[0,-.008]].map(p=>new THREE.Vector2(...p)),44),
 ring:new THREE.TorusGeometry(.382,.0035,8,44),
 mat:new THREE.MeshLambertMaterial({color:0x252629,...(LX.pbr?{roughness:.43,metalness:.62}:{})}),
 on:new THREE.MeshBasicMaterial({color:0xca9060}),
 shadeGeo:new THREE.PlaneGeometry(1.6,1.6),
 shadeMat:null
};
function studioPad(x,z){
 const g=new THREE.Group(),base=new THREE.Mesh(studioBase.geo,studioBase.mat),rim=new THREE.Mesh(studioBase.ring,studioBase.on);
 if(!studioBase.shadeMat){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,8,32,32,32);
  gradient.addColorStop(0,'rgba(0,0,0,.85)');gradient.addColorStop(.55,'rgba(0,0,0,.52)');gradient.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  studioBase.shadeMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false});
 }
 const shadow=new THREE.Mesh(studioBase.shadeGeo,studioBase.shadeMat);
 base.receiveShadow=true;
 shadow.rotation.x=-Math.PI/2;shadow.position.y=-.064;
 rim.position.y=-.006;rim.rotation.x=-Math.PI/2;g.position.set(x,0,z);g.add(shadow,base,rim);
 return g;
}
function studioHuman(id){
 const model=new THREE.Group(),rig=mkHuman(model,{operator:id,skin:0xc49a78,shirt:0x6a8d91});
 return {model,rig};
}
function lobbySeats(){
 const players=[{nm:$('#nm').value.trim()||'Player',look:idrLocal()}];
 if(net)for(const [id,nm] of Object.entries(names)){
  if(id!==myId)players.push({nm,look:peerLooks.get(id)||IDR_DEFAULT});
  if(players.length===4)break;
 }
 return players;
}
function studioBuild(type,id){
 const content=new THREE.Group(),hosts=[];
 const operator=(key,x,z,phase)=>{
  const actor=studioHuman(key);
  actor.model.position.set(x,0,z);content.add(actor.model,studioPad(x,z));
  actor.model.traverse(node=>{if(node.isMesh&&node.visible)node.castShadow=node.receiveShadow=true});
  hosts.push({...actor,phase});
 };
 let size=1.18,center=V(0,.93,0);
 if(type==='party'){
  if(!lobbyBay)lobbyBay=buildLobbyBay();
  content.add(lobbyBay);
  if(id==='title')center.y=1.24;
  const players=id==='title'?[{look:{operator:passOperator()}}]:lobbySeats(),count=players.length,layouts={1:[[0,0]],2:[[-.66,.14],[.72,-.22]],3:[[0,.28],[-1.23,-.2],[1.23,-.2]],4:[[-.49,.25],[.62,.02],[-1.48,-.47],[1.6,-.52]]};
  const positions=layouts[count];
  for(const [i,player] of players.entries()){
   const [x,z]=positions[i];
   operator(operatorId(player.look.operator),x,z,i*1.8);
  }
  if(id==='title'){
   const actor=hosts[0],rifle=buildGun('MVR');
   rifle.position.set(.105,1.29,.23);
   rifle.scale.setScalar(rifle.userData.fit.s);
   actor.model.add(rifle);actor.rifle=rifle;
  }
  size=count>2?1.87:count===2?1.43:1.18;
 }else if(type==='operator'||type==='emote'){
  operator(type==='operator'?operatorId(id):passOperator(),0,0,0);
 }else{
  const finish=PASS_FINISHES[id],weapon=finish?.weapon||L.p;
  const item=type==='charm'?passCharmModel(id):previewGun(weapon,finish?.parts||[],passCamoMaterial(weapon,'pass/'+id));
  content.add(item);
  const bounds=previewBounds(item),sphere=bounds.getBoundingSphere(new THREE.Sphere());
  center=sphere.center;size=Math.max(.025,sphere.radius);
 }
 return {content,hosts,center,size};
}
function studioIdle(time,actor,emote){
 const {rig,model,phase,rifle}=actor,t=time+phase,yaw=Math.sin(t*.85)*.10;
 if(emote!==null){
  const duration=EMLEN[emote],p=emoPose(rig,emote,t%(duration+.5),duration);
  model.position.y=p.y;model.rotation.y=p.ry;rig.sh.rotation.x=0;return;
 }
 const wave=Math.sin(t*1.7),weight=Math.sin(t*.57);
 rig.sh.position.y=1+.004*wave;
 rig.sh.rotation.set(.030+wave*.012,.086+yaw*.66,-.035+weight*.021);
 rig.head.rotation.set(-.031-wave*.005,yaw*.57-.085,.017-weight*.012);
 const shoulder=side=>shPos(rig,side);
 if(rifle){
  rifle.position.set(.105+weight*.013,1.29+wave*.009,.23);
  rifle.rotation.set(.26+wave*.015,-.83+weight*.021,-.08);
  const grip=rifle.userData.a,target=point=>V(...point).multiplyScalar(rifle.scale.x).applyQuaternion(rifle.quaternion).add(rifle.position);
  gripArm(shoulder(1),target(grip.r),V(.6,-1,-.3),rig.armR,V(0,1,.24).applyQuaternion(rifle.quaternion),1);
  gripArm(shoulder(-1),target(grip.l),V(-.6,-1,-.3),rig.armL,V(0,0,1).applyQuaternion(rifle.quaternion),-1);
 }else{
  ik(shoulder(1),V(.23,.799+wave*.011,.135),V(.68,-.15,-.54),rig.armR);
  ik(shoulder(-1),V(-.235,.79-wave*.009,.061),V(-.66,-.22,-.55),rig.armL);
 }
 rig.legL.position.y=.969-weight*.004;rig.legR.position.y=.969+weight*.004;
 operatorFoot(rig.legL,rig.shinL,-.033,.062,.077);
 operatorFoot(rig.legR,rig.shinR,.038,.062,-.064);
 model.rotation.y=-.25+phase*.043+yaw*.5;
}
const studioThumbnails=new Map();
let thumbStudio=null;
function studioThumbnail(thumb){
 const {operatorThumb:id}=thumb.dataset;
 let source=studioThumbnails.get(id);
 if(!source){
  if(!thumbStudio){
   const scene=new THREE.Scene();
   for(const light of studio.scene.children.filter(node=>node.isLight)){
    const fill=light.clone();fill.castShadow=false;scene.add(fill);
   }
   thumbStudio={scene,camera:new THREE.PerspectiveCamera(33,1,.01,8)};
  }
  const renderer=previewRenderer(thumb.width*2,thumb.height*2);
  const {scene,camera}=thumbStudio,actor=studioHuman(id);
  studioIdle(0,{...actor,phase:0},null);actor.model.rotation.y=.36;
  camera.aspect=renderer.domElement.width/renderer.domElement.height;camera.updateProjectionMatrix();
  const tall=id==='surveyor';
  camera.position.set(.36,tall?1.76:1.59,tall?1.72:1.48);camera.lookAt(0,tall?1.61:1.45,0);
  scene.add(actor.model);
  try{renderer.render(scene,camera)}finally{scene.remove(actor.model)}
  source=document.createElement('canvas');source.width=thumb.width;source.height=thumb.height;
  source.getContext('2d').drawImage(renderer.domElement,0,0,thumb.width,thumb.height);
  studioThumbnails.set(id,source);
 }
 thumb.getContext('2d').drawImage(source,0,0);
 thumb.dataset.rendered='1';
}
/* Authored display props. The pass buttons use stills rendered by the game. */
const passArtworkCache=new Map();
let passArtworkStage=null;
function passPropBox(root,material,x,y,z,w,h,d){
 const mesh=new THREE.Mesh(bg,material);
 mesh.position.set(x,y,z);mesh.scale.set(w,h,d);root.add(mesh);
 return mesh;
}
function passPropMesh(root,geometry,material,x,y,z){
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);root.add(mesh);return mesh;
}
function passPropRing(root,material,x,y,z,r,t){
 return passPropMesh(root,new THREE.TorusGeometry(r,t,9,64),material,x,y,z);
}
function passPropMaterials(){
 const metal=(color,roughness=.45,metalness=.43)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
 const light=(color)=>new THREE.MeshBasicMaterial({color});
 return {
  bronze:metal(0xa9673a,.33,.54),gold:metal(0xe1a653,.30,.56),steel:metal(0x485262,.42,.53),
  dark:metal(0x171c25,.53,.40),coal:metal(0x222a2e),pine:metal(0x1f4338,.78,.05),
  red:metal(0x8d3039,.58,.12),snow:metal(0xc2d4dc,.94,.02),black:metal(0x171916),
  lit:light(0xffc77b),ice:light(0x9ed9ea),ember:light(0xe89357)
 };
}
function passMedallion(root,m){
 const badge=new THREE.Group();badge.position.set(1.32,1.22,.20);badge.rotation.set(.06,-.28,-.19);root.add(badge);
 const outline=[[-.80,.48],[0,.88],[.80,.48],[.74,-.45],[0,-.91],[-.74,-.45]];
 const forge=(points,depth,material,z)=>{
  const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  return passPropMesh(badge,new THREE.ExtrudeGeometry(shape,{steps:1,depth,bevelEnabled:true,bevelThickness:.028,bevelSize:.028,bevelSegments:2}),material,0,0,z);
 };
 forge(outline,.12,m.dark,0);
 forge(outline.map(([x,y])=>[x*.96,y*.96]),.051,m.bronze,.109);
 forge(outline.map(([x,y])=>[x*.89,y*.89]),.034,m.steel,.16);
 forge(outline.map(([x,y])=>[x*.79,y*.79]),.025,m.dark,.193);
 for(const y of [-.35,-.015,.32]){
  const line=[[-.55,y-.12],[0,y+.18],[.55,y-.12],[.55,y-.27],[0,y+.015],[-.55,y-.27]];
  forge(line,.055,m.bronze,.23);forge(line.map(([x,a])=>[x*.91,(a-y)*.58+y+.026]),.012,m.gold,.288);
 }
 for(const [x,y] of outline){
  const bolt=passPropMesh(badge,new THREE.CylinderGeometry(.036,.043,.035,6),m.steel,x*.92,y*.92,.195);
  bolt.rotation.x=Math.PI/2;
 }
 for(const s of [-1,1]){
  passPropBox(badge,m.ember,s*.522,.504,.245,.087,.013,.022).rotation.z=-s*.50;
  passPropBox(badge,m.ember,s*.533,-.50,.246,.085,.013,.022).rotation.z=s*.51;
 }
 for(let i=0;i<13;i++){
  const a=i*.48;
  passPropBox(badge,m.dark,Math.sin(a)*.62,Math.cos(a)*.691,.245,.037,.008,.009).rotation.z=-a;
 }
}
function passArmoryStage(root,m){
 passPropBox(root,m.coal,0,-.12,0,24,.20,18);
 passPropBox(root,m.dark,0,2,-3.9,20,6,.35);
 for(let i=-5;i<6;i++){
  const x=i*1.33;
  passPropBox(root,m.steel,x,2,-3.70,.18,5.5,.13);
  passPropBox(root,m.bronze,x,1.8,-3.605,.055,1.53,.041);
 }
 for(const y of [.52,3.35])passPropBox(root,m.steel,0,y,-3.55,20,.13,.22);
 for(const x of [-2.9,3.8]){
  passPropBox(root,m.dark,x,.48,-1.55,1.58,.94,1.28);
  for(const dx of [-.60,.60])passPropBox(root,m.bronze,x+dx,.47,-.895,.083,.73,.041);
  passPropBox(root,m.coal,x,.96,-1.55,1.62,.10,1.31);
 }
 passPropBox(root,m.dark,1.18,.25,.15,2.8,.46,1.6);
 passPropBox(root,m.steel,1.18,.51,.15,2.81,.085,1.62);
 for(const x of [.21,2.15])passPropBox(root,m.bronze,x,.29,.973,.11,.33,.032);
 for(const x of [-2.3,3.32]){
  passPropBox(root,m.ember,x,2.65,-3.455,.36,.036,.050);
  const lamp=new THREE.PointLight(0xff8443,1.6,7,1.5);lamp.position.set(x,2.68,-3.12);root.add(lamp);
 }
 passMedallion(root,m);
}
function passPine(root,m,x,y,z,size){
 const fir=new THREE.Group();fir.position.set(x,y,z);fir.scale.setScalar(size);root.add(fir);
 passPropMesh(fir,new THREE.CylinderGeometry(.07,.13,.98,7),m.black,0,.43,0);
 for(let i=0;i<5;i++){
  const width=.66-i*.109,height=.64-i*.057,cy=.66+i*.32;
  const layer=passPropMesh(fir,new THREE.ConeGeometry(width,height,9),m.pine,0,cy,0);
  layer.rotation.y=i*.89;
  passPropMesh(fir,new THREE.ConeGeometry(width*.69,height*.55,9),m.snow,.021,cy+height*.23,.017).rotation.y=layer.rotation.y-.18;
 }
}
function passWinterDepot(root,m){
 passPropBox(root,m.snow,0,-.17,0,24,.30,18);
 passPropBox(root,m.pine,0,1.9,-3.9,12,3.80,.31);
 for(let i=-5;i<=5;i++)passPropBox(root,m.coal,i*1.23,1.9,-3.708,.077,3.89,.070);
 passPropBox(root,m.dark,0,.30,-3.72,12.3,.32,.14);
 for(const x of [-2.9,2.9]){
  passPropBox(root,m.dark,x,1.83,-3.711,1.43,1.49,.15);
  for(const dx of [-.26,.26])for(const dy of [-.27,.27])
   passPropBox(root,m.lit,x+dx,1.83+dy,-3.62,.46,.47,.036);
  const light=new THREE.PointLight(0xffa04a,2.1,8,1.42);
  light.position.set(x,1.81,-2.94);root.add(light);
 }
 passPropBox(root,m.dark,0,3.82,-3.35,12.3,.23,2.06);
 passPropBox(root,m.snow,0,3.991,-3.38,12.4,.13,2.13);
 for(let i=-11;i<=11;i++){
  const y=2.73+Math.abs(i)*.028;
  passPropMesh(root,new THREE.SphereGeometry(.050,8,6),i%3===0?m.ice:m.lit,i*.43,y,-3.50);
  if(i<11)passPropBox(root,m.black,i*.43+.215,y+.01,-3.52,.44,.019,.025).rotation.z=i<0?-.064:.064;
 }
 for(const z of [-1.73,-2.09]){
  passPropBox(root,m.steel,0,-.002,z,22,.075,.042);
 }
 for(let x=-6;x<7;x+=.55)passPropBox(root,m.black,x,-.025,-1.92,.22,.05,.79);
 for(const [x,z,s] of [[-3.37,-1.92,1.18],[3.76,-2.23,1.25],[4.55,-2.92,.85],[-4.62,-3.1,1.11]])passPine(root,m,x,.01,z,s);
}
function passWinterChest(root,m){
 const crate=new THREE.Group();root.add(crate);
 crate.position.set(1.32,.04,.56);crate.rotation.y=-.19;
 passPropBox(crate,m.dark,0,.29,0,1.93,.57,1.09);
 passPropBox(crate,m.pine,0,.55,0,1.96,.13,1.11);
 for(const x of [-.77,.77]){
  passPropBox(crate,m.bronze,x,.48,.565,.11,.17,.038);
  passPropBox(crate,m.gold,x,.39,.583,.098,.07,.020);
 }
 for(const x of [-.49,.49])passPropBox(crate,m.red,x,.63,0,.145,.025,1.09);
 const bell=passCharmModel('hollyBell');
 bell.scale.setScalar(22);bell.position.set(.13,1.95,.03);bell.rotation.set(.07,-.21,-.32);crate.add(bell);
 const pad=passPropMesh(crate,new THREE.CylinderGeometry(.385,.43,.12,10),m.bronze,.02,.68,0);
 pad.rotation.y=.17;
 for(const x of [-.98,.80])passPine(crate,m,x,.56,-.31,.24);
}
function makePassArtwork(id){
 const scene=new THREE.Scene(),root=new THREE.Group(),m=passPropMaterials();
 const winter=id!=='battle';
 scene.background=new THREE.Color(winter?0x223832:0x202831);
 scene.fog=new THREE.FogExp2(winter?0x223832:0x263036,winter?.057:.043);
 const hemi=new THREE.HemisphereLight(winter?0xc8e3ff:0xe0e5ef,0x4b403a,.85);
 const key=new THREE.DirectionalLight(winter?0xffddb2:0xffb27c,1.95);
 const edge=new THREE.DirectionalLight(winter?0xa1d9ff:0x9ecdf1,1.32);
 key.position.set(4,5.1,3.6);edge.position.set(-3,2.2,-2.2);
 scene.add(root,hemi,key,edge);
 if(winter){
  passWinterDepot(root,m);
  if(id==='christmas')passWinterChest(root,m);
  const random=MK.rnd(49207),data=[];
  for(let i=0;i<188;i++)data.push((random()-.5)*15,random()*4.2,random()*5-2);
  const field=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(data,3));
  root.add(new THREE.Points(field,new THREE.PointsMaterial({color:0xe6f2ff,size:.031,transparent:true,opacity:.53})));
 }else passArmoryStage(root,m);
 return scene;
}
function renderPassArtwork(canvas){
 const id=canvas.dataset.passArtwork;
 let source=passArtworkCache.get(id);
 if(!source){
  const renderer=previewRenderer(880,490),shadows=renderer.shadowMap.enabled;
  const camera=new THREE.PerspectiveCamera(39,880/490,.04,35);
  camera.position.set(.13,1.97,5.8);camera.lookAt(.13,1.11,0);
  const scene=makePassArtwork(id);
  renderer.shadowMap.enabled=false;
  try{
   renderer.render(scene,camera);
   source=document.createElement('canvas');source.width=880;source.height=490;
   source.getContext('2d').drawImage(renderer.domElement,0,0);
   passArtworkCache.set(id,source);
  }finally{
   renderer.shadowMap.enabled=shadows;
   const materials=new Set();
   scene.traverse(part=>{
    if(part.geometry&&part.geometry!==bg&&!part.userData.charm)part.geometry.dispose();
    if(part.material&&!part.userData.charm)materials.add(part.material);
   });
   for(const material of materials)material.dispose();
  }
 }
 canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
 canvas.dataset.rendered='1';
}
function renderChristmasRewardThumb(canvas){
 const {christmasThumb:type,christmasItem:id}=canvas.dataset;
 const token=type+'|'+id;
 let source=passArtworkCache.get(token);
 if(!source){
  const finish=PASS_FINISHES[id];
  if(type==='camo'){
   source=passCamoMaterial('AR','pass/'+id).map.image;
  }else{
   if(!passArtworkStage){
    const scene=new THREE.Scene(),key=new THREE.DirectionalLight(0xffe6c2,1.42),rim=new THREE.DirectionalLight(0xb4d8ff,1.18);
    key.position.set(4,3,4);rim.position.set(-2,1.5,-3);
    scene.add(new THREE.HemisphereLight(0xffedd8,0x3c343a,1.03),key,rim);
    passArtworkStage={scene,camera:new THREE.PerspectiveCamera(31,canvas.width/canvas.height,.001,14)};
   }
   const {scene,camera}=passArtworkStage,renderer=previewRenderer(canvas.width*2,canvas.height*2),shadows=renderer.shadowMap.enabled;
   const item=type==='charm'?passCharmModel(id):previewGun(finish.weapon,finish.parts,passCamoMaterial(finish.weapon,'pass/'+id));
   const bounds=new THREE.Box3().setFromObject(item),sphere=bounds.getBoundingSphere(new THREE.Sphere());
   const pivot=new THREE.Group();item.position.sub(sphere.center);pivot.add(item);
   const distance=sphere.radius*(type==='charm'?3.36:2.52);
   camera.position.set(distance, distance*.16, distance*(type==='charm'?.63:.26));camera.lookAt(0,0,0);
   scene.add(pivot);renderer.shadowMap.enabled=false;
   try{
    renderer.render(scene,camera);source=document.createElement('canvas');source.width=canvas.width;source.height=canvas.height;
    source.getContext('2d').drawImage(renderer.domElement,0,0,source.width,source.height);
   }finally{scene.remove(pivot);renderer.shadowMap.enabled=shadows}
  }
  passArtworkCache.set(token,source);
 }
 canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);canvas.dataset.rendered='1';
}

function studioFrame(now,pane){
 const passArtCanvas=pane.querySelector('canvas[data-pass-artwork]:not([data-rendered]),canvas[data-christmas-thumb]:not([data-rendered])');
 if(passArtCanvas)try{
  if(passArtCanvas.dataset.passArtwork)renderPassArtwork(passArtCanvas);else renderChristmasRewardThumb(passArtCanvas);
 }catch(error){passArtCanvas.dataset.rendered='unavailable';console.warn('Pass artwork preview',error)}
 const canvas=pane.id==='p-lobby'?$('#lobby-canvas'):pane.querySelector('[data-studio]');
 const thumb=pane.querySelector('[data-operator-thumb]:not([data-rendered])');
 if(thumb&&!studio.failed){
  if(!studio.scene)studioInit();
  try{studioThumbnail(thumb)}catch{thumb.dataset.rendered='unavailable'}
 }
 if(!canvas)return false;
 const {studio:type,studioId:id}=canvas.dataset;
 const party=type==='party',title=party&&id==='title';
 if(party&&typeof mkBake!=='function')return false;
 const key=type+'|'+id+(title?'|'+passOperator():party?'|'+lobbyStudioKey:type==='emote'?'|'+passOperator():'');
 const changed=key!==studio.key||studio.canvas!==canvas;
 if(!changed&&!studio.dirty&&now-studio.last<(gfxQ==='low'?67:40))return false;
 if(!studio.scene)studioInit();
 if(key!==studio.key){
  if(studio.content)studio.scene.remove(studio.content);
  Object.assign(studio,studioBuild(type,id));
  studio.scene.add(studio.content);studio.entered=now;studio.key=key;
  studio.scene.background=party?new THREE.Color(0x131c25):null;
  studio.scene.fog=party?new THREE.FogExp2(0x14222c,.048):null;
  studio.yaw=title?.32:party?.135:type==='operator'||type==='emote'?.32:1.17;
  studio.pitch=party?.083:.086;
 }
 studio.last=now;studio.canvas=canvas;
 const width=canvas.clientWidth,height=canvas.clientHeight;
 if(width<=3||height<=3)return false;
 const limit=gfxQ==='low'?520:party&&gfxQ==='high'?960:830,scale=Math.min(1,limit/Math.max(width,height));
 const w=Math.round(width*scale),h=Math.round(height*scale);
 const resize=canvas.width!==w||canvas.height!==h;
 if(studioMotion.matches&&!changed&&!resize&&!studio.dirty)return false;
 studio.dirty=false;
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 const time=studioMotion.matches?1.3:(now-studio.entered)/1000,emote=type==='emote'?Number(id):null;
 for(const actor of studio.hosts)studioIdle(time,actor,emote);
 const camera=studio.camera,aspect=w/h,narrow=width<=640;
 const partyFraming=title?(narrow?.71:.69):narrow?1.075:height<=520?1.23:1.12;
 const dist=studio.size*(3.4+Math.max(0,1.08-aspect)*1.95)*(party?partyFraming:1);
 const sway=title&&!studioMotion.matches?Math.sin(time*.39)*.082:0;
 const yaw=studio.yaw+sway,pitch=studio.pitch;
 camera.aspect=aspect;camera.near=Math.min(.03,dist*.12);
 if(title)camera.setViewOffset(w,h,-w*(narrow?.085:.12),0,w,h);
 else if(party)camera.setViewOffset(w,h,narrow?0:-w*(studio.hosts.length>2?.145:.191),narrow?h*.07:0,w,h);
 else camera.clearViewOffset();
 camera.updateProjectionMatrix();
 camera.position.copy(studio.center).add(V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(dist));
 camera.lookAt(studio.center);
 if(studio.failed)return false;
 try{
  const renderer=previewRenderer(w,h);
  renderer.shadowMap.enabled=gfxQ==='high'&&studio.hosts.length>0;
  renderer.render(studio.scene,camera);
 }catch(e){
  studio.failed=true;canvas.setAttribute('aria-label','3D preview unavailable on this device');return false;
 }
 const renderer=wRen;
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0,w,h);
 return true;
}
{
 let drag=null;
 const menu=$('#menu');
 menu.addEventListener('pointerdown',e=>{
  if(e.target.matches('canvas[data-studio]:not([data-studio-id=title])')&&e.button===0){
   drag={canvas:e.target,id:e.pointerId,x:e.clientX,y:e.clientY};e.target.setPointerCapture(e.pointerId);
  }
 });
 menu.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  studio.yaw+=(e.clientX-drag.x)*.012;studio.pitch=cl(studio.pitch+(e.clientY-drag.y)*.012,-.85,.9);studio.dirty=true;
  drag.x=e.clientX;drag.y=e.clientY;
 });
 menu.addEventListener('lostpointercapture',()=>{drag=null});
 menu.addEventListener('click',e=>{
  const turn=e.target.closest('[data-orbit]');
  if(turn){studio.yaw+=Number(turn.dataset.orbit)*.55;studio.dirty=true}
 });
}

let lobbyStudioKey='';
function lobbyStageRender(){
 const section=$('#p-lobby');
 if(!section.classList.contains('on')||app!=='mp')return;
 profileHeading();
 const focus=section.contains(document.activeElement)?document.activeElement.dataset.lobby:null;
 chRoll();
 const players=lobbySeats(),daily=chActive().d,done=daily.filter(([id])=>CHST.done['d:'+id]).length;
 const teammateCards=players.slice(1).map(player=>idrPlate(idrRead(player.look),player.nm,'In party')).join('');
 lobbyStudioKey=players.map(p=>operatorId(p.look.operator)).join('|');
 const privateLobby=!!net&&!partyActive,peerCount=Object.keys(names).length;
 const selectedMode=privateLobby&&isHost?$('#pmode').value:sel.rm?'Random mode':sel.mode;
 const selectedMap=privateLobby&&isHost?$('#pm').value:sel.rp?'Random map':sel.map;
 const title=selectedMode==='Private'?'Players-only FFA':selectedMode==='?'?'Random mode':modeLabels[selectedMode]||selectedMode;
 const waiting=!!net&&!isHost,action=waiting?(partyActive?'Waiting for leader':'Waiting for host'):privateLobby?'Start match':partyActive?'Find match with party':window.SD_MOD_SESSION?'Play local':'Find match';
 const label=partyActive?'Party · '+peerCount+'/4':privateLobby?'Private lobby':'Multiplayer';
 const arena=MAPS[selectedMap]?.modName||selectedMap;
 const stageMap=sel.rp&&!privateLobby?'?':selectedMap;
 const featured=!privateLobby&&!window.SD_MOD_SESSION;

 section.dataset.layout=featured?'multiplayer':'party';
 section.innerHTML=featured?`<div class="mp-front">
  <header class="mp-front-head"><h2>Multiplayer</h2>${partyActive?`<p>${esc(label)}</p>`:''}</header>
  <div class="mp-playbook">
   <button class="mp-find-command" data-initial-focus data-lobby="deploy" data-map-art="${esc(stageMap)}"${waiting?' disabled':''}>
    <span class="map-feature-image" aria-hidden="true"></span>
    <span class="mp-find-copy"><small>Multiplayer playlist</small><strong>${action}</strong><span>Vote for the arena and mode</span></span>
    <span class="mp-command-arrow" aria-hidden="true">↗</span>
   </button>
   <button class="mp-private-command" data-lobby="play"><strong>Match setup</strong><span>${esc(title)} · ${esc(arena)}</span><span aria-hidden="true">›</span></button>
   <button class="mp-private-command" data-lobby="priv"><strong>Private match</strong><span>${partyActive?'Choose mode, map and bots':'Play with friends or split screen'}</span><span aria-hidden="true">›</span></button>
  </div>
  ${teammateCards?`<div class="mp-front-roster">${teammateCards}</div>`:''}
 </div>
 <div class="mp-front-foot">
  <button data-lobby="record">Combat record</button>
  <button data-lobby="chal">Daily challenges <span>${done}/${daily.length}</span></button>
  <button data-lobby="passes">Passes</button>
 </div>`:`<div class="lobby-summary">
  <div class="deploy-copy"><div class="mode-label"><i></i> ${label}</div>
   <h2>${esc(waiting&&privateLobby?'Private match':title)}</h2>
   ${waiting?`<p>Waiting for the ${partyActive?'leader':'host'}.</p>`:''}
   <div class="deploy-actions"><button class="big action-arrow" data-initial-focus data-lobby="deploy"${waiting||privateLobby&&peerCount<2?' disabled':''}>${action}</button>
   <button class="big alt" data-lobby="${privateLobby?'priv':'play'}">${privateLobby?'Lobby settings':'Match setup'}</button></div>
  </div>
  ${teammateCards?`<div class="lobby-roster">${teammateCards}</div>`:''}
 </div>
 <div class="mp-brief">
  <button class="mp-brief-map" data-lobby="${privateLobby?'priv':'play'}" data-map-art="${esc(stageMap)}">
   <span class="map-feature-image" aria-hidden="true"></span>
   <span><small>Selected arena</small><b>${esc(arena)}</b></span><span aria-hidden="true">›</span>
  </button>
 </div>`;
 if(focus)section.querySelector('[data-lobby="'+focus+'"]:not(:disabled)')?.focus({preventScroll:true});
}
$('#nav [data-p=lobby]').addEventListener('click',lobbyStageRender);
$('#p-lobby').addEventListener('click',e=>{
 const action=e.target.closest('[data-lobby]')?.dataset.lobby;
 if(!action)return;
 if(action==='deploy')return $(net&&!partyActive?'#startnet':'#go').click();
 openMenuPanel(action);
});
$('#nm').addEventListener('input',lobbyStageRender);
;

/* The party stays on the existing verified peer connection while each mode
   owns its match state. Only the leader can issue a deployment. */
const partyDialog=$('#game-party');
let partyLine='';
function partyLeader(){return isHost?myId:hostPid}
function privatePartyReady(){
 return !!(partyActive&&isHost&&net?.open&&conns.some(c=>c.vf&&c.open&&!c.blocked&&hasOwn(names,c.peer)));
}
function privateSetupStatus(){
 const guest=partyActive&&net&&!isHost,ready=privatePartyReady();
 $('#private-fields').disabled=!!guest;
 $('#startnet').disabled=!ready;
 $('#private-connect').hidden=partyActive;
 $('#private-manage-party').hidden=!partyActive;
 $('#party-private-match').hidden=!ready;
 $('#party-choose-mod').hidden=!ready;
 window.SDPartyModRouter?.button();
 $('#private-status').textContent=guest?'The party leader chooses the settings and starts the match.':
  ready?'Choose your settings, then start the match.':partyActive?'Share your party code to invite a friend.':'Start or join a party to play online.';
}
function partyStatus(line){
 if(typeof line==='string')partyLine=line;
 const count=Object.keys(names).length;
 const linked=!!(partyActive&&net?.open&&(isHost||conns.some(c=>c.vf&&c.open)));
 const host=isHost===1;
 const status=linked?(partyLine||(host?'Pick a mode and deploy when your party is ready.':'Waiting for the leader to deploy.')):(partyLine||'Start a party or enter a friend’s party code.');
 $('#party-status').textContent=status;
 privateSetupStatus();
 $('#party-create').disabled=partyActive;
 $('#party-connected').hidden=!(partyActive&&net);
 $('#party-join-form').hidden=!!(partyActive&&net);
 $('#party-code').textContent=partyCode;
 $('#party-members').replaceChildren(...Object.entries(names).map(([id,name])=>{
  const li=document.createElement('li');
  li.textContent=name+(id===partyLeader()?' (Leader)':'')+(id===myId?' · You':'');
  appendPeerRemoval(li,id);return li;
 }));
 for(const button of $$('.party-open')){
  button.dataset.linked=String(linked);
  button.setAttribute('aria-label',linked?'Party · '+count+' / 4':'Party');
  if(button.closest('#home'))button.textContent=linked?'Party · '+count+'/4':'Party';
 }
 $('#zdeploy').textContent=!partyActive?'Deploy solo':isHost?'Deploy party':'Waiting for leader';
 $('#zdeploy').disabled=!!(partyActive&&!isHost);
}
function openGameParty(){
 if(window.SD_MOD_SESSION)return;
 if(window.SD_SPLIT||run)return;
 partyStatus();
 if(!partyDialog.open)partyDialog.showModal();
}
for(const button of $$('.party-open')){
 button.disabled=!!window.SD_SPLIT;button.onclick=openGameParty;
}
$('#party-close').onclick=()=>partyDialog.close();
partyDialog.addEventListener('close',()=>{if(oskT&&partyDialog.contains(oskT))closeOSK()});
function startGameParty(){
 if(!partyActive&&!window.SD_MOD_SESSION&&!window.SD_SPLIT)hostMatch(null,true);
}
$('#party-create').onclick=startGameParty;
$('#private-start-party').onclick=()=>{openGameParty();startGameParty()};
$('#private-join-party').onclick=()=>{openGameParty();$('#party-join-code').focus()};
$('#private-manage-party').onclick=openGameParty;
$('#party-choose-mod').onclick=()=>{
 if(!privatePartyReady())return;
 partyDialog.close();document.querySelector('.mods-open')?.click();
};
$('#party-private-match').onclick=()=>{
 if(!privatePartyReady())return;
 if(window.SDPartyModRouter?.label()){window.SDPartyModRouter.start();return}
 partyDialog.close();
 if($('#menu').style.display!=='block')setApp(app);
 openMenuPanel('priv');
};
$('#party-join-form').onsubmit=event=>{
 event.preventDefault();
 if(!partyActive)joinMatch($('#party-join-code').value,true);
};
$('#party-leave').onclick=()=>{netClose();partyStatus('You left the party.')};
$('#party-copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(partyCode);partyStatus('Party code copied.')}
 catch{partyStatus('Share code '+partyCode+'.')}
};
function partyClosed(){partyLine=''}
function partyBeforeMatch(map,kind){
 window.SDPartyModRouter?.beforeStockMatch();
 partyDialog.close();
 if(run||fin)exitNetworkMatch(true);
 setApp(kind==='Zombies'?'zm':'mp');
 if(kind==='Zombies')sel.zmap=map;
}
partyReady=true;partyStatus();

/* Stormfront uses the same inventory catalogue, model builders, and progression ledgers. */
const stormfrontWeaponKey=key=>'sd-'+key.toLowerCase();
let stormfrontFrame=null;
function openStormfront(){
 if(window.SD_ENGINE_MOD&&window.SD_MOD_CAMPAIGN_AVAILABLE){SpartanMod.setCampaign().catch(console.error);return}
 if(stormfrontFrame||window.SD_SPLIT||window.SD_MOD_SESSION)return;
 if(!window.SpartanStormfront){addEventListener('sd-ready',openStormfront,{once:true});return}
 document.exitPointerLock?.();
 LX.releasePostTargets();
 $('#home').inert=true;$('#menu').inert=true;
 document.body.classList.add('sf-embedded');
 const frame=document.createElement('iframe');
 frame.className='sf-embed';frame.title='Stormfront';frame.allow='gamepad; fullscreen; autoplay';
 stormfrontFrame=frame;
 if(location.protocol==='file:'){
  document.body.append(frame);mountLocalStormfront(frame);
 }else{
  frame.src='index.html?stormfront=frame';document.body.append(frame);
 }
}
function mountLocalStormfront(frame){
 const page=frame.contentDocument,scope=frame.contentWindow;
 if(!page||!scope){closeStormfront();return}
 page.title='Stormfront';page.documentElement.lang='en';page.body.className='sf-page';
 scope.THREE=window.THREE;scope.Peer=window.Peer;
 const url=name=>new URL(name,location.href).href;
 const stylesheet=page.createElement('link');stylesheet.rel='stylesheet';stylesheet.href=url('style.css');page.head.append(stylesheet);
 page.body.append($('#stormfront-shell').content.cloneNode(true));
 // Safari can reuse scripts from an earlier local iframe after the game has been edited.
 const revision='?local='+Date.now();
 for(const name of ['js/shared.js','js/stormfront.js']){
  const script=page.createElement('script');script.async=false;script.src=url(name)+revision;page.body.append(script);
 }
}
$('#hsw').onclick=openStormfront;
function closeStormfront(){
 if(!stormfrontFrame)return;
 stormfrontFrame.remove();stormfrontFrame=null;
 document.body.classList.remove('sf-embedded');
 $('#home').inert=false;$('#menu').inert=false;
 const url=new URL(location.href);
 if(url.searchParams.has('stormfront')){url.searchParams.delete('stormfront');history.replaceState(null,'',url)}
 showRank();$('#hsw').focus({preventScroll:true});
}
function stormfrontMarkModel(model){
 model.traverse(part=>{if(part.isMesh||part.isSprite)part.userData.sfBorrowed=true});
 return model;
}
function stormfrontSharedWeapon(key,look={}){
 if(key==='KATANA'){
  const sword=buildKatana();sword.visible=true;stormfrontMarkModel(sword);return sword;
 }
 if(!hasOwn(W,key))return null;
 const finish=typeof look.camo==='string'?look.camo.slice(0,48):'';
 const attachments=Array.isArray(look.attachments)?look.attachments.filter(a=>hasOwn(A,a)&&attachmentFits(key,a)).slice(0,7):[];
 const model=previewGun(key,attachments,camoRm(key,finish));
 addPassCharm(model,typeof look.charm==='string'&&hasOwn(PASS_CHARMS,look.charm)?look.charm:'');
 return stormfrontMarkModel(model);
}
function stormfrontSharedOperator(root,id){
 const rig=mkHuman(root,{operator:operatorId(id)});
 stormfrontMarkModel(root);return rig;
}
function stormfrontWeaponLook(key){
 const localAttachments=key===L.p?L.pa:key===L.s?L.sa:[];
 return {camo:myCamo(key)||'',attachments:passAttachments(key,localAttachments).filter(a=>a!=='Dual Wield'),charm:passExtra('charm')};
}
function stormfrontArsenal(){
 const elemental={RG:'Energy',TEA:'Fire',CY:'Nature'},range={SG:20,AN:19,RL:58,SN:85};
 const stock=Object.entries(W).filter(([key])=>!['KEY','ULT'].includes(key)&&!key.startsWith('mod:')).map(([key,w])=>{
  const effective=eff(key,[]);
  let type=CLS[key]||'Assault Rifle';
  if(key==='SN'||key==='PD')type='Sniper Rifle';
  if(key==='RL'||key==='TEA'||key==='RG')type='Explosive Launcher';
  if(key==='AN')type='Shotgun Pistol';
  else if(/Shotgun/.test(type))type='Shotgun';
  return {id:stormfrontWeaponKey(key),arenaKey:key,name:w.n,type,damage:Math.max(12,effective.d*(key==='TEA'?3.7:effective.pel>1?Math.min(effective.pel,4):1.10)),
   rpm:Math.min(1500,60/Math.max(.04,effective.r)),mag:effective.m,element:elemental[key]||'Physical',color:'#'+(w.col||0x677679).toString(16).padStart(6,'0'),
   reload:effective.rl,durability:100+Math.round((w.m||15)*.65),range:range[key],blast:w.ex?{radius:w.ex.R,damage:w.ex.d}:null,unlocked:unlocked(key)};
 });
 stock.push({id:'sd-katana',arenaKey:'KATANA',name:'Katana',type:'Sword',damage:82,rpm:95,mag:0,element:'Physical',color:'#c0b7a3',durability:145,unlocked:true});
 return stock;
}
function stormfrontRank(){
 return {level:prof.master?prof.ml:prof.lvl,rank:prof.master?'Prestige Master':prof.pres?'Prestige '+prof.pres:'Spartan Drill',xp:prof.xp,
  xpMax:need(),passTier:passTier(),seasonXp:pass.xp,bux:pass.bux,passGoal:PASS_XP};
}
function stormfrontEarn(reward){
 if(!stormfrontFrame||window.SD_MOD_SESSION||!reward||typeof reward.id!=='string'||reward.id.length>80)return false;
 const credits=amount=>Number.isFinite(amount)?Math.trunc(Math.min(5000,Math.max(0,amount))):0;
 let stored;
 try{stored=JSON.parse(localStorage.getItem('sd-prof'))}catch{}
 if(stored?.v===1)prof=stored;
 prof.stormfrontRewards=Array.isArray(prof.stormfrontRewards)?prof.stormfrontRewards.slice(-30):[];
 if(!prof.stormfrontRewards.includes(reward.id)){
  prof.stormfrontRewards.push(reward.id);
  giveXP(credits(reward.xp));
 }
 pass=passLoad();
 if(!pass.stormfrontRewards?.includes(reward.id)){
  const receipts=[...(pass.stormfrontRewards||[]),reward.id].slice(-30);
  const earned=credits(reward.seasonXp);
  passSave(passGrant(addChristmasXp({...pass,stormfrontRewards:receipts,
   xp:Math.min(PASS_TRACK.length*PASS_XP,pass.xp+earned),bux:pass.bux+credits(reward.bux)},earned)));
 }
 return stormfrontRank();
}
function stormfrontClassicGear(operator,records){
 const look=idrLocal();
 if(operator&&lockerOwns('operator',operator))look.operator=operator;
 const {model,rig}=studioHuman(look.operator);
 function weapon(k,list=[]){
  const attachments=passAttachments(k,list);
  const blueprint=passWeaponData(k);
  const finish=blueprint?pass.blueprints[k]:passOwns('camo',pass.finish)?pass.finish:'';
  const normal=prof.camo[k],camo=finish?'pass/'+finish:allCamos(k).some(c=>c.ok&&c.n===normal)?normal:'';
  const skin=camoRm(k,camo),gun=buildGun(k,skin);
  gun.traverse(part=>{
   if(!part.isMesh)return;
   if(!part.geometry.boundingBox)part.geometry.computeBoundingBox();
   const {min,max}=part.geometry.boundingBox;
   if(min.toArray().some(n=>!Number.isFinite(n))||max.toArray().some(n=>!Number.isFinite(n))||
    part.position.toArray().some(n=>!Number.isFinite(n))||part.scale.toArray().some(n=>!Number.isFinite(n)))part.visible=false;
  });
  attApply(gun,k,attachments,1);
  addPassCharm(gun,look.charm);
  const barrel=attMuzzle(gun,1),muzzle=new THREE.Group();
  const exit=weaponMuzzleLocal(gun),tip=exit.z;
  muzzle.position.set(exit.x,exit.y,exit.z+.012);
  const fit=gun.userData.fit;
  if(!Number.isFinite(fit.s+fit.gz+fit.mz)){
   const anchor=gun.userData.a||{},rz=anchor.r?.[2]||0,lz=anchor.l?.[2]||rz+.4;
   const min=Number.isFinite(barrel.bb.min.z)?barrel.bb.min.z:rz-.25;
   const scale=Math.min(1,.62/Math.max(.3,lz-min),1/Math.max(.2,tip-min));
   gun.userData.fit={s:scale,gz:min<-.18?.1-min*scale:.46-rz*scale,mz:tip};
  }
  gun.add(muzzle);model.add(gun);
  return {k,model:gun,muzzle,stats:eff(k,attachments),icon:wImg(k),name:blueprint?.name||W[k].n,type:CLS[k]||'Ranged weapon',camo};
 }
 const weapons=records.filter(item=>item.key!=='KATANA'&&hasOwn(W,item.key)).map(item=>{
  const built=weapon(item.key,item.key===L.p?L.pa:item.key===L.s?L.sa:[]);
  return {...built,record:item};
 });
 const loot=['VA','KTS','LT','HC','PD','RD','BR','BP','AN'].filter(k=>hasOwn(W,k)).map(k=>({k,name:W[k].n}));
 const avatar={m:model,rig,i:0,net:true,em:-1};
 const emote=passOwns('emote',pass.emote)?pass.emote:0;
 return {
  model,weapons,loot,weapon,operator:look.operator,operatorName:OPERATORS[look.operator]?.name,
  itemInfo:key=>hasOwn(W,key)?{k:key,name:W[key].n,type:CLS[key]||'Ranged weapon',stats:eff(key,[]),icon:wImg(key)}:null,
  shot(key,audio,output,level){
   if(key==='RG'){pew(level,audio,output);return true}
   if(!Object.hasOwn(GS,key))return false;
   snd(GS[key],level,audio,output);return true;
  },
  groundWeapon(key){
   const gun=stormfrontSharedWeapon(key);
   if(!gun)return null;
   const bounds=previewBounds(gun),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
   if(!Number.isFinite(size.lengthSq())||size.lengthSq()<.001)return null;
   const pivot=new THREE.Group();
   gun.position.sub(center);pivot.add(gun);pivot.scale.setScalar(.92/Math.max(size.x,size.y,size.z));
   pivot.rotation.y=.72;
   return pivot;
  },
  teammate(id){
   const {model,rig}=studioHuman(operatorId(id)),mate={m:model,rig,i:11,net:true,em:-1},weapons=new Map();
   return {model,pose(pos,angle,moving,dt,key){
    if(key&&hasOwn(W,key)&&!weapons.has(key)){
     const gun=stormfrontSharedWeapon(key);
     if(gun){weapons.set(key,gun);model.add(gun)}
    }
    for(const [id,gun] of weapons)gun.visible=id===key;
    mate.hg=weapons.get(key);mate.wk=key;mate.hold=mate.hg?.userData.fit;
    Object.assign(mate,{x:pos.x,y:pos.y,z:pos.z,tyaw:angle+Math.PI,ry:angle+Math.PI});
    animBot(mate,Math.max(.001,dt));model.rotation.y-=angle;
   }};
  },
  canForge:key=>hasOwn(W,key),tracer:PASS_TRACERS[look.tracer]?.color,emoteLength:EMLEN[emote],emotes:stormfrontEmotes(),
  profile:idrPlate(look,hname(),PASS_TITLES[look.title]?.name),
  pose(input,weapon,dt,grip){
   avatar.x=input.pos.x;avatar.y=input.pos.y;avatar.z=input.pos.z;
   avatar.tyaw=avatar.ry=input.yaw+Math.PI;
   avatar.pi=input.pitch;avatar.aj=!input.ground;avatar.poseRun=input.sprint;
   avatar.visualRecoil=input.anim>0?Math.min(1,input.anim/.53)**2*(weapon?.stats.rc||1)*.22:0;
   avatar.hg=weapon?.model;avatar.wk=weapon?.k;avatar.hold=avatar.hg?.userData.fit;
   avatar.rlOn=!!weapon&&input.reload>0;avatar.rlt=avatar.rlOn?Math.max(0,weapon.stats.rl-input.reload-dt):0;
   model.position.set(0,0,0);
   animBot(avatar,Math.max(.001,dt));
   model.rotation.y-=input.yaw;
   if(input.emote>0){
    const id=input.emoteId??emote,duration=EMLEN[id]||EMLEN[0];
    const pose=emoPose(rig,id,duration-input.emote,duration);
    model.position.y=pose.y;model.rotation.y+=pose.ry;
   }else{
    rig.legL.rotation.z=rig.legR.rotation.z=0;
    if(grip){
     const local=v=>V(-v.x,v.y,-v.z),axis=local(grip.axis);
     rig.sh.rotation.z=grip.phase*.10;
     gripArm(shPos(rig,1),local(grip.right),V(.62,-.68,-.19),rig.armR,axis,1);
     gripArm(shPos(rig,-1),local(grip.left),V(-.58,-.76,-.14),rig.armL,axis,-1);
    }else if(!weapon){
     ik(shPos(rig,1),V(.29,1.16,.27),V(.6,-.7,-.3),rig.armR);
     ik(shPos(rig,-1),V(-.27,1.16,.28),V(-.6,-.8,-.3),rig.armL);
    }
   }
   tickPassCharm(avatar.hg,dt);
   camoFx();
  }
 };
}

function stormfrontEmotes(){
 return EMN.flatMap((name,id)=>id<8||passOwns('emote',id)?[{id,name,length:EMLEN[id]}]:[]);
}
addEventListener('sd-ready',()=>{
 if(window.SD_SPLIT||window.SD_MOD_SESSION)return;
 window.SpartanStormfront=Object.freeze({
  arsenal:stormfrontArsenal,classicGear:stormfrontClassicGear,
  wheel(doc,select,done){
   const last=passOwns('emote',pass.emote)?pass.emote:7,wheel=renderSharedEmoteWheel(doc,last);
   const scope=doc.defaultView,controls=new scope.AbortController(),signal=controls.signal;
   const slots=[...wheel.querySelectorAll('.sl')];
   wheel.classList.add('sf-shared-wheel');wheel.setAttribute('role','dialog');wheel.setAttribute('aria-label','Emote wheel');
   let active=-1,x=0,y=0,closed=false,edges=[];
   function highlight(index){
    active=index;
    slots.forEach((slot,i)=>slot.classList.toggle('on',i===index));
    wheel.querySelector('#emn').textContent=index<0?'Move to choose':EMN[index===7?last:index];
   }
   function close(){
    if(closed)return;closed=true;controls.abort();wheel.remove();done();
   }
   function pick(index){
    if(index<0||index>7){close();return}
    const id=index===7?last:index;close();select({id,name:EMN[id],length:EMLEN[id]});
   }
   highlight(-1);
   slots.forEach((slot,i)=>{
    slot.setAttribute('role','button');slot.tabIndex=0;
    slot.addEventListener('pointerenter',()=>highlight(i),{signal});
    slot.addEventListener('click',()=>pick(i),{signal});
   });
   scope.addEventListener('keydown',event=>{
    event.stopImmediatePropagation();
    if(event.code==='Escape'||event.code==='KeyE'){event.preventDefault();close()}
    else if(/^Digit[1-8]$/.test(event.code)){event.preventDefault();pick(Number(event.code.slice(-1))-1)}
    else if(event.code==='Enter'||event.code==='Space'){event.preventDefault();pick(active)}
    else if(event.code.startsWith('Arrow')){
     event.preventDefault();
     const backward=event.code==='ArrowLeft'||event.code==='ArrowUp';
     highlight(active<0?backward?7:0:(active+(backward?7:1))%8);
    }
   },{capture:true,signal});
   const direction=(vx,vy)=>Math.floor(((Math.atan2(vx,-vy)+Math.PI*2)%(Math.PI*2))/(Math.PI/4)+.5)%8;
   scope.addEventListener('mousemove',event=>{
    if(!doc.pointerLockElement)return;
    x=Math.max(-110,Math.min(110,x+event.movementX));y=Math.max(-110,Math.min(110,y+event.movementY));
    highlight(Math.hypot(x,y)>25?direction(x,y):-1);
   },{signal});
   scope.addEventListener('click',event=>{if(doc.pointerLockElement){event.stopImmediatePropagation();pick(active)}},{capture:true,signal});
   function controller(){
    if(closed)return;
    let pad;try{pad=[...(scope.navigator.getGamepads?.()||[])].find(p=>p?.connected)}catch{}
    if(pad){
     const next=pad.buttons.map(b=>b.pressed);
     const sx=pad.axes[2]||0,sy=pad.axes[3]||0;
     if(Math.hypot(sx,sy)>.36)highlight(direction(sx,sy));
     if(edges.length&&next[0]&&!edges[0]){pick(active);return}
     if(edges.length&&next[1]&&!edges[1]){close();return}
     edges=next;
    }
    scope.requestAnimationFrame(controller);
   }
   scope.requestAnimationFrame(controller);
   return close;
  },
  emote:(rig,id,elapsed,duration)=>emoPose(rig,id,elapsed,duration),
  packs:()=>[],
  mods(){closeStormfront();document.querySelector('.mods-open')?.click()},
  gear:()=>({operator:passOperator(),operatorName:OPERATORS[passOperator()].name,
   operators:Object.entries(OPERATORS).filter(([id])=>lockerOwns('operator',id)).map(([id,def])=>[id,def.name]),
   primary:stormfrontWeaponKey(L.p),secondary:L.s?stormfrontWeaponKey(L.s):null,
   tracer:PASS_TRACERS[passExtra('tracer')]?.color||null,rank:stormfrontRank()}),
  operator:(parent,id)=>stormfrontSharedOperator(parent,id),
  walk:operatorWalk,
  look:stormfrontWeaponLook,
  weapon:stormfrontSharedWeapon,
  ammoSound(key){if(key==='RG')return pew(.48);if(GS[key])return snd(GS[key],.42);noise(.09,2800,.16)},
  pose(rig,gun,positions,aim,tool){
   gun.updateMatrix();
   const grip=point=>V(...point).applyMatrix4(gun.matrix);
   const left=positions?.l||[.01,0,.54],right=positions?.r||[0,-.07,.1];
   ik(shPos(rig,1),grip(tool?[.03,-.01,.22]:right),V(.55,-1,-.2),rig.armR);
   ik(shPos(rig,-1),grip(tool?[0,0,-.19]:left),V(-.57,-1,-.3),rig.armL);
  },
  animateCamos:camoFx,
  earn:stormfrontEarn,
  close:closeStormfront
 });
 if(new URLSearchParams(location.search).get('stormfront')==='1')openStormfront();
});

/* @sd-end */
;
