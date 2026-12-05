/* The conversion host is trusted. A pack's files run only inside an opaque-origin frame. */
const conversionFormat = (() => {
 const idPattern = '^[a-z][a-z0-9-]*$';
 const pathPattern = '^[a-zA-Z0-9_@.-]+(?:/[a-zA-Z0-9_@.-]+)*$';
 const id = new RegExp(idPattern);
 const sections=['weapons','maps','playlists','mapPatches'];
 const hasNative=pack=>sections.some(key=>pack?.[key]?.length>0);
 const hasScripts=pack=>pack?.version>=3&&Array.isArray(pack.scripts)&&pack.scripts.length>0;
 const hasEngine=pack=>plain(pack?.engine)||hasScripts(pack);
 const hasGame=pack=>typeof pack?.entry==='string'||hasEngine(pack);
 const hasStormfront=pack=>plain(pack?.stormfront);
 const path = new RegExp(pathPattern);
 const text = {type:'string',minLength:1};
 const schema = {
  $schema:'https://json-schema.org/draft/2020-12/schema',title:'Spartan Drill .sdmod v2',
  type:'object',additionalProperties:false,required:['format','version','id','name'],
  dependentRequired:{entry:['files']},
  allOf:[
   {if:{required:['files']},then:{anyOf:[{required:['entry']},{required:['mapPatches']},{required:['engine']}]}},
   {if:{required:['engine']},then:{not:{required:['entry']}}},
   {if:{required:['connections']},then:{anyOf:[{required:['entry','files']},{required:['engine']}]}}
  ],
  anyOf:[{required:['entry','files']},{required:['engine']},{required:['stormfront']},...sections.map(key=>({required:[key],properties:{[key]:{minItems:1}}}))],
  properties:{
   format:{const:'spartan-drill-mod'},version:{const:2},id:{type:'string',pattern:idPattern},name:text,
   ...Object.fromEntries(sections.map(key=>[key,{type:'array'}])),
   stormfront:StormfrontData.schema,author:text,description:text,entry:{type:'string',pattern:pathPattern},
   connections:{type:'array',items:{type:'string',format:'uri'}},
   engine:{
    type:'object',additionalProperties:false,minProperties:1,
    properties:{
     page:{type:'string',pattern:pathPattern},
     replace:{type:'object',propertyNames:{pattern:pathPattern},additionalProperties:{type:['string','null']}},
     patches:{type:'array',maxItems:500,items:{
      type:'object',additionalProperties:false,required:['file','find','replace'],
      properties:{file:{type:'string',pattern:pathPattern},find:{type:'string',minLength:1},replace:{type:'string'},count:{type:'integer',minimum:1,maximum:10000}}
     }},
     order:{type:'array',maxItems:128,uniqueItems:true,items:{type:'string',pattern:pathPattern}},
     scripts:{type:'array',maxItems:128,uniqueItems:true,items:{type:'string',pattern:pathPattern}},
     styles:{type:'array',maxItems:128,uniqueItems:true,items:{type:'string',pattern:pathPattern}}
    }
   },
   files:{
    type:'object',minProperties:1,propertyNames:{pattern:pathPattern},
    additionalProperties:{oneOf:[
     {type:'string'},
     {type:'object',additionalProperties:false,required:['base64','type'],
      properties:{base64:{type:'string',pattern:'^[A-Za-z0-9+/]*={0,2}$'},type:{type:'string',pattern:'^[a-zA-Z0-9!#$&^_.+-]+/[a-zA-Z0-9!#$&^_.+-]+$'}}}
    ]}
   }
  }
 };
 const v3Schema={
  ...schema,title:'Spartan Drill .sdmod v3',
  dependentRequired:{...schema.dependentRequired,scripts:['files'],keybinds:['scripts']},
  allOf:[
   {if:{required:['files']},then:{anyOf:[{required:['entry']},{required:['mapPatches']},{required:['engine']},{required:['scripts']}]}},
   {if:{anyOf:[{required:['engine']},{required:['scripts']}]},then:{not:{required:['entry']}}},
   {if:{required:['connections']},then:{anyOf:[{required:['entry','files']},{required:['engine']},{required:['scripts']}]}}
  ],
  anyOf:[...schema.anyOf,{required:['scripts']}],
  properties:{
   ...schema.properties,version:{const:3},
   scripts:{type:'array',minItems:1,maxItems:64,uniqueItems:true,items:{type:'string',pattern:'^[a-zA-Z0-9_@.-]+(?:/[a-zA-Z0-9_@.-]+)*\\.[mM]?[jJ][sS]$'}},
   keybinds:{type:'object',maxProperties:64,propertyNames:{pattern:idPattern},
    additionalProperties:{type:'object',additionalProperties:false,required:['key'],
     properties:{key:{type:'string',pattern:'^(?:[A-Za-z0-9]|[A-Za-z][A-Za-z0-9]{1,31})$'},label:{...text,maxLength:80}}}}
  }
 };
 const v4Schema={
  ...v3Schema,title:'Spartan Drill .sdmod v4',allOf:[],anyOf:undefined,dependentRequired:{entry:['files']},
  properties:{
   ...v3Schema.properties,version:{const:4},mode:{enum:['addon','total-conversion']},
   launch:{type:'object',additionalProperties:false,required:['playlist'],properties:{
    playlist:{type:'string',pattern:idPattern},hideSelection:{type:'boolean'},buttonLabel:{type:'string',minLength:1,maxLength:32}
   }},
   ...Object.fromEntries(['license','homepage','thumbnail','engineVersion','modVersion','packageHash'].map(key=>[key,{type:'string'}])),
   ...Object.fromEntries(['permissions','content','conflicts','loadAfter'].map(key=>[key,{type:'array',items:{type:'string'}}])),
   ...Object.fromEntries(['assetOverrides','budget','dependencies','localization','hashes','multiplayer','registry'].map(key=>[key,{type:'object'}])),
   overrides:{type:'array',items:{type:'object'}},
   scripts:{type:'array',items:{type:'string'},uniqueItems:true},
   keybinds:{...v3Schema.properties.keybinds,maxProperties:undefined},
   engine:{...schema.properties.engine,properties:{
    ...schema.properties.engine.properties,
    ...Object.fromEntries(['order','scripts','styles','patches'].map(key=>[key,{...schema.properties.engine.properties[key],maxItems:undefined}])),
    adapter:{type:'boolean'},bootstrap:{enum:['stock','manual']}
   }}
  }
 };
 const includesEngine=pack=>!!pack.engine||hasScripts(pack);
 const plain = value => value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
 function connections(list=[]){
  if(!Array.isArray(list))throw new Error('connections must be an array of server origins.');
  return [...new Set(list.map(value=>{
   let url;
   try{url=new URL(value)}catch{throw new Error('Invalid connection origin.')}
   const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
   if(typeof value!=='string'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||
      !(['https:','wss:'].includes(url.protocol)||loopback&&['http:','ws:'].includes(url.protocol))){
    throw new Error('Use an HTTPS or WSS origin in connections. Local development servers can use HTTP or WS.');
   }
   const signalHost=document.querySelector('meta[name="spartan-signaling"]')?.content.match(/^https:\/\/([^/:]+)/i)?.[1];
   if(url.hostname===location.hostname||url.hostname===signalHost||/(^|\.)peerjs\.com$/i.test(url.hostname.replace(/\.$/,'')))throw new Error('Use a separate server hostname for conversion connections.');
   return url.origin;
  }))];
 }
 function validPath(value){
  return typeof value==='string'&&path.test(value)&&!value.split('/').some(part=>part==='.'||part==='..');
 }
 function validateEngine(pack){
  const engine=pack.engine;
  if(!plain(engine)||!Object.keys(engine).length||pack.version<4&&Object.hasOwn(pack,'entry'))throw Error('An engine mod needs an engine object and uses engine.page instead of entry.');
  const rules=(pack.version===4?v4Schema:schema).properties.engine.properties;
  if(pack.version===4&&(engine.adapter!==undefined&&typeof engine.adapter!=='boolean'||engine.bootstrap!==undefined&&!['stock','manual'].includes(engine.bootstrap)))throw Error('Invalid engine adapter or bootstrap option.');
  for(const field of Object.keys(engine))if(!Object.hasOwn(rules,field))throw Error('Unknown engine field '+field+'.');
  if(Object.hasOwn(engine,'page')&&!validPath(engine.page))throw Error('Invalid engine.page path.');
  if(Object.hasOwn(engine,'replace')){
   if(!plain(engine.replace))throw Error('engine.replace must map shipped paths to packaged files or null.');
   for(const [target,source] of Object.entries(engine.replace)){
    if(!validPath(target)||source!==null&&(!validPath(source)||!Object.hasOwn(pack.files||{},source)))throw Error('Invalid engine replacement for '+target+'.');
   }
  }
  for(const field of ['order','scripts','styles']){
   if(!Object.hasOwn(engine,field))continue;
   const list=engine[field];
   if(!Array.isArray(list)||pack.version<4&&list.length>128||list.some(entry=>!validPath(entry))||new Set(list).size!==list.length)throw Error('engine.'+field+' must contain distinct file paths.');
  }
  if(Object.hasOwn(engine,'patches')){
   const list=engine.patches;
  if(!Array.isArray(list)||pack.version<4&&list.length>500)throw Error(pack.version===4?'engine.patches must contain text replacements.':'engine.patches must contain at most 500 text replacements.');
   for(const [i,patch] of list.entries()){
    if(!plain(patch)||Object.keys(patch).some(key=>!['file','find','replace','count'].includes(key))||
      !validPath(patch.file)||typeof patch.find!=='string'||!patch.find||typeof patch.replace!=='string'||
      Object.hasOwn(patch,'count')&&(!Number.isInteger(patch.count)||patch.count<1||pack.version<4&&patch.count>10000))throw Error('Invalid engine.patches['+i+'].');
   }
  }
 }
 function validate(pack){
  if(!plain(pack)||pack.format!=='spartan-drill-mod'||![2,3,4].includes(pack.version))throw new Error('Expected a Spartan Drill .sdmod version 2, 3 or 4 pack.');
  const v4=pack.version===4,selectedSchema=v4?v4Schema:pack.version===3?v3Schema:schema;
  for(const field of Object.keys(pack))if(!Object.hasOwn(selectedSchema.properties,field))throw new Error('Unknown mod field '+field+'.');
  if(typeof pack.id!=='string'||!id.test(pack.id))throw new Error('Mod id must start with a letter and use lowercase letters, numbers or hyphens.');
  for(const field of ['name','author','description']){
   if(field==='name'||Object.hasOwn(pack,field)){
    if(typeof pack[field]!=='string'||!pack[field].trim())throw new Error(field+' must contain text.');
   }
  }
  for(const key of sections){
   if(Object.hasOwn(pack,key)&&!Array.isArray(pack[key])&&!(v4&&plain(pack[key])&&Object.keys(pack[key]).length===1&&typeof pack[key].$ref==='string'))
    throw new Error(key+' must be an array or a v4 JSON reference.');
  }
  if(v4)modPackages.validate(pack);
  else if(Object.hasOwn(pack,'stormfront'))StormfrontData.applyPacks([pack]);
  if(Object.hasOwn(pack,'engine'))validateEngine(pack);
  if(Object.hasOwn(pack,'scripts')){
   if(!v4&&Object.hasOwn(pack,'entry'))throw new Error('Top-level scripts run in the game engine and cannot be combined with entry.');
   if(!Array.isArray(pack.scripts)||!v4&&(!hasScripts(pack)||pack.scripts.length>64)||new Set(pack.scripts).size!==pack.scripts.length||
      !pack.scripts.every(name=>validPath(name)&&/\.m?js$/i.test(name)&&typeof pack.files?.[name]==='string')){
    throw new Error(v4?'scripts must list distinct packaged JavaScript text files.':'scripts must list 1–64 distinct packaged JavaScript text files.');
   }
  }
  if(Object.hasOwn(pack,'keybinds')){
   if(!plain(pack.keybinds)||!v4&&(!hasScripts(pack)||Object.keys(pack.keybinds).length>64))throw new Error('keybinds requires top-level scripts and a map of binding IDs.');
   const pattern=new RegExp(v3Schema.properties.keybinds.additionalProperties.properties.key.pattern);
   for(const [name,binding] of Object.entries(pack.keybinds)){
    if(!id.test(name)||!plain(binding)||Object.keys(binding).some(field=>!['key','label'].includes(field))||typeof binding.key!=='string'||!pattern.test(binding.key)||
       Object.hasOwn(binding,'label')&&(typeof binding.label!=='string'||!binding.label.trim()||binding.label.length>80))throw new Error('Invalid keybind '+name+'.');
   }
  }
  const origins=()=>connections(v4?modPackages.declaredOrigins(pack):pack.connections);
  if((v4||hasEngine(pack))&&!Object.hasOwn(pack,'files')){origins();return pack}
  if(!['entry','files','connections'].some(key=>Object.hasOwn(pack,key))){
   if(!hasNative(pack)&&!hasStormfront(pack))throw new Error('Add native content, Stormfront content, or a custom game.');
   return pack;
  }
  if(!plain(pack.files))throw new Error('files must be an object keyed by packaged file path.');
  for(const [name,file] of Object.entries(pack.files)){
   if(!path.test(name)||name.split('/').some(part=>part==='.'||part==='..'))throw new Error('Invalid packaged path '+name+'.');
   if(typeof file==='string')continue;
   const mime=/^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/;
   const base64=/^[A-Za-z0-9+/]*={0,2}$/;
   if(!plain(file)||Object.keys(file).length!==2||!Object.hasOwn(file,'type')||!Object.hasOwn(file,'base64')||
      typeof file.type!=='string'||!mime.test(file.type)||typeof file.base64!=='string'||file.base64.length%4!==0||!base64.test(file.base64)){
    throw new Error('files.'+name+' must be text or an object with a MIME type and padded Base64 data.');
   }
  }
  if(v4||hasEngine(pack)){origins();return pack}
  if(!hasGame(pack)&&!Object.hasOwn(pack,'entry')&&!Object.hasOwn(pack,'connections')&&pack.mapPatches?.length)return pack;
  if(typeof pack.entry!=='string'||!Object.hasOwn(pack.files,pack.entry)||typeof pack.files[pack.entry]!=='string'){
   throw new Error('entry must name a packaged HTML text file.');
  }
  origins();
  return pack;
 }
 function authorSchema(stock,version=4){
  const base=version===4?v4Schema:version===2?schema:v3Schema;
  return {...base,properties:{...base.properties,...Object.fromEntries(sections.map(key=>[key,stock.properties[key]]))}};
 }
 return {id,sections,hasNative,hasGame,hasEngine,hasScripts,hasStormfront,connections,authorSchema,includesEngine,validate};
})();

const modDatabase = (() => {
 let opening;
 function describe(pack){
  const {id,name,version,author,description}=pack;
  const summary={id,name,version,author,description};
  summary.game=conversionFormat.hasGame(pack);summary.engine=conversionFormat.hasEngine(pack);
  const resolved=modPackages.resolveContent(pack,conversionFormat.sections);
  summary.stormfront=conversionFormat.hasStormfront(resolved);
  summary.native=conversionFormat.hasNative(resolved);
  summary.permissions=modPermissions(pack);
  summary.modVersion=pack.modVersion;
  summary.packageHash=pack.packageHash;
  summary.multiplayer=pack.multiplayer?.supported===true;
  summary.playlists=(resolved.playlists||[]).map(({name})=>({name}));
  return summary;
 }
 function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
   const request=indexedDB.open('spartan-drill-mods',2);
   request.onupgradeneeded=event=>{
    const db=request.result;
    if(event.oldVersion===0){
     db.createObjectStore('packs',{keyPath:'id'});
     db.createObjectStore('saves');
    }
    if(event.oldVersion<2){
     const catalog=db.createObjectStore('catalog',{keyPath:'id'});
     if(event.oldVersion===1){
      const source=request.transaction.objectStore('packs').openCursor();
      source.onsuccess=()=>{
       const cursor=source.result;
       if(!cursor)return;
       catalog.put(describe(cursor.value));cursor.continue();
      };
     }
    }
   };
   request.onsuccess=()=>{
    const db=request.result;
    db.onversionchange=()=>{db.close();opening=null};
    resolve(db);
   };
   request.onerror=()=>reject(request.error);
   request.onblocked=()=>reject(new Error('The mod library is busy in another tab.'));
  }).catch(error=>{opening=null;throw error});
  return opening;
 }
 async function access(stores,mode,action,signal){
  const db=await database();
  signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(stores,mode),request=action(tx);
   const abort=()=>{try{tx.abort()}catch{}};
   signal?.addEventListener('abort',abort,{once:true});
   tx.oncomplete=()=>{signal?.removeEventListener('abort',abort);resolve(request.result)};
   tx.onabort=()=>{signal?.removeEventListener('abort',abort);reject(tx.error||new Error('Mod storage operation was cancelled.'))};
  });
 }
 return {
  describe,
  list:()=>access('catalog','readonly',tx=>tx.objectStore('catalog').getAll()),
  read:id=>access('packs','readonly',tx=>tx.objectStore('packs').get(id)),
  put:pack=>access(['catalog','packs'],'readwrite',tx=>{
   tx.objectStore('catalog').put(describe(pack));
   return tx.objectStore('packs').put(pack);
  }),
  putSet:(packs,signal)=>packs.length?access(['catalog','packs'],'readwrite',tx=>{
   let request;
   for(const pack of packs){
    tx.objectStore('catalog').put(describe(pack));
    request=tx.objectStore('packs').put(pack);
   }
   return request;
  },signal):Promise.resolve(),
  remove:id=>access(['catalog','packs'],'readwrite',tx=>{
   tx.objectStore('catalog').delete(id);
   return tx.objectStore('packs').delete(id);
  }),
  load:key=>access('saves','readonly',tx=>tx.objectStore('saves').get(key)),
  save:(key,data)=>access('saves','readwrite',tx=>tx.objectStore('saves').put(data,key)),
  clear:key=>access('saves','readwrite',tx=>tx.objectStore('saves').delete(key))
 };
})();


const engineScripts=['stormfront-data','world','systems','net-safety','interface','menus','zombies','mod-package','mod-reference','mods','streaks']
 .map(name=>'js/'+name+'.js');
const engineFiles=[
 'index.html','style.css',...engineScripts,'js/stormfront.js',
 'assets/classic-crossroads.webp','assets/shardworks.webp','assets/stormfront.webp','assets/earth-orbit.js'
];
const engineSourceGroups={
 'js/shared.js':['js/stormfront-data.js','js/net-safety.js'],
 'js/world.js':['js/world.js','js/systems.js'],
 'js/interface.js':['js/interface.js','js/menus.js'],
 'js/zombies.js':['js/zombies.js','assets/earth-orbit.js']
};
const engineAdapter=['js/mod-game.js','js/mod-game.css'];
const engineStyleFiles=['style.css',...engineFiles.filter(path=>path.endsWith('.webp'))];

function splitEngineSources(source){
 return Object.fromEntries(Array.from(
  source.matchAll(/^\/\* @sd-source ([^\n]+) \*\/\n([\s\S]*?)\n\/\* @sd-end \*\/$/gm),
  ([,path,contents])=>[path,path==='assets/earth-orbit.js'
   ?contents.replace(/^return /m,'document.currentScript.earthOrbitImage = ')
   :contents]
 ));
}

function splitEngineStyle(source){
 const files={};
 files['style.css']=source.replace(/url\("data:image\/webp;base64,([A-Za-z0-9+/=]+)"\)\/\* @sd-asset (assets\/[\w.-]+\.webp) \*\//g,
  (_,base64,path)=>{
   files[path]={type:'image/webp',base64};
   return 'url("'+path+'")';
  });
 return files;
}

const engineDependencies=[
 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
 'https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js',
 'https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js'
];

function installedEngineAdapter(){
 return Object.fromEntries(Array.from(document.querySelectorAll('script[data-sd-source]'),
  node=>[node.dataset.sdSource,node.textContent.replace(/^\n/,'')]));
}

// Opening a game from disk can block fetches of sibling files, so the conversion page
// carries a compressed snapshot of the virtual engine files.
async function bundledEngineSource(){
 const snapshot=document.querySelector('#sd-engine-source')?.textContent.trim();
 if(!snapshot)throw Error('Spartan Drill’s engine source snapshot is missing.');
 const bytes=Uint8Array.from(atob(snapshot),character=>character.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return {...await new Response(stream).json(),...installedEngineAdapter()};
}

async function servedEngineSource(needed){
 const sources={...installedEngineAdapter()};
 const groups=Object.entries(engineSourceGroups).map(([host,paths])=>({host,paths,split:splitEngineSources}));
 groups.push({host:'style.css',paths:engineStyleFiles,split:splitEngineStyle});
 const read=async path=>{
  const response=await fetch(path,{mode:'same-origin',redirect:'error',cache:'no-cache'});
  if(!response.ok)throw Error('Could not read the shipped '+path+'.');
  return response.text();
 };
 const grouped=new Set(groups.flatMap(group=>group.paths));
 await Promise.all([
  ...groups.filter(group=>group.paths.some(path=>needed.includes(path))).map(async group=>{
   Object.assign(sources,group.split(await read(group.host)));
  }),
  ...needed.filter(path=>!grouped.has(path)&&!engineAdapter.includes(path)).map(async path=>{
   sources[path]=await read(path);
  })
 ]);
 return sources;
}

async function prepareEngine(pack,status,stormfront){
 const config=pack.engine||{},virtual=Object.assign(Object.create(null),pack.files||{});
 const [runtime,apiStyle]=engineAdapter,v4=pack.version===4,v3=pack.version===3;
 const api=!stormfront&&(v3||v4)&&config.adapter!==false&&config.replace?.[runtime]!==null&&
  (!config.order||(v3&&conversionFormat.hasScripts(pack))||config.order.includes(runtime));
 const shipped=[...engineFiles,runtime,apiStyle];
 const aliases=pack.assetOverrides||{};
 const needed=shipped.filter(path=>!Object.hasOwn(virtual,path)&&!Object.hasOwn(config.replace||{},path)&&!Object.hasOwn(aliases,path));
 if(needed.length)status.textContent='Loading the Spartan Drill engine…';
 const resolveSources=files=>needed.map(path=>{
  if(!Object.hasOwn(files,path))throw Error('The installed engine is missing '+path+'.');
  return [path,files[path]];
 });
 if(needed.length){
  const readBundled=()=>bundledEngineSource().then(resolveSources);
  const results=location.protocol==='file:'?await readBundled():
   await servedEngineSource(needed).then(resolveSources).catch(readBundled);
  for(const [path,asset] of results)virtual[path]=asset;
 }
 for(const [path,asset] of Object.entries({...aliases,...config.replace})){
  if(asset===null)delete virtual[path];else virtual[path]=pack.files[asset];
 }
 for(const [i,edit] of (config.patches||[]).entries()){
  if(typeof virtual[edit.file]!=='string')throw Error('Patch '+(i+1)+' needs a text file at '+edit.file+'.');
  const fragments=virtual[edit.file].split(edit.find),count=fragments.length-1,expected=edit.count??1;
  if(count!==expected)throw Error('Patch '+(i+1)+' in '+edit.file+' expected '+expected+' match(es), found '+count+'.');
  virtual[edit.file]=fragments.join(edit.replace);
 }
 const page=stormfront?'index.html':config.page||pack.entry||'index.html',styles=[...(config.styles||[])];
 const scripts=stormfront?[]:[...(config.order||engineScripts.filter(path=>Object.hasOwn(virtual,path))),...(config.scripts||[])];
 if(api&&!scripts.includes(runtime))scripts.push(runtime);
 if(api&&Object.hasOwn(virtual,apiStyle)&&!styles.includes(apiStyle))styles.push(apiStyle);
 if(typeof virtual[page]!=='string')throw Error('The engine page '+page+' is missing or is not HTML text.');
 if(new Set(scripts).size!==scripts.length)throw Error('A file appears twice in the engine script order.');
 for(const name of [...scripts,...styles]){
  if(typeof virtual[name]!=='string')throw Error('Engine file '+name+' is missing or is not text.');
 }
 return {files:virtual,page,scripts,styles,native:conversionFormat.hasNative(pack),v3,v4,api,stormfront,bootstrap:config.bootstrap||'stock'};
}

/* Serialized into the frame before any conversion content is read. */
function conversionGuest(){
 'use strict';
 const scriptEnd='</scr'+'ipt>';
 const types={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',
  svg:'image/svg+xml',gltf:'model/gltf+json',obj:'text/plain',mtl:'text/plain',glsl:'text/plain',txt:'text/plain',csv:'text/csv',wgsl:'text/plain',vert:'text/plain',frag:'text/plain'};
 function launch(event){
  if(event.source!==parent||event.data?.type!=='sd-conversion-start'||event.ports.length!==1)return;
  removeEventListener('message',launch);
  const {pack,policy,engine,snapshot,origins}=event.data,port=event.ports[0],pending=new Map();
  const netEvents=new EventTarget();
  let lobbyState=event.data.lobby?freeze(event.data.lobby):null;
  const files=engine?.files||pack.files;
  const urls=new Map(),resolving=new Set(),encoder=new TextEncoder(),decoder=new TextDecoder();
  let serial=0,storageTail=Promise.resolve();
  port.onmessage=({data})=>{
   if(data?.event==='open-party'){dispatchEvent(new Event('sd-open-party'));return}
   if(data?.event==='lobby'){
    const previous=lobbyState;
    lobbyState=freeze(data.value);
    netEvents.dispatchEvent(new CustomEvent('lobby',{detail:lobbyState}));
    if(lobbyState.started&&!previous?.started)netEvents.dispatchEvent(new CustomEvent('start',{detail:lobbyState}));
    if(lobbyState.closed&&!previous?.closed)netEvents.dispatchEvent(new CustomEvent('disconnect',{detail:lobbyState}));
    return;
   }
   if(data?.event==='message'){
    netEvents.dispatchEvent(new CustomEvent('message',{detail:freeze(data.value)}));return;
   }
   const request=pending.get(data?.id);
   if(!request)return;
   pending.delete(data.id);
   if(data.error)request.reject(new Error(data.error));else request.resolve(data.value);
  };
  function storage(type,value,key){
   const send=()=>new Promise((resolve,reject)=>{
    const id=++serial;
    pending.set(id,{resolve,reject});
    try{port.postMessage({type,value,key,id})}catch(error){pending.delete(id);reject(error)}
   });
   if(type.startsWith('lobby-')||type==='open-party')return send();
   const result=storageTail.then(send);
   storageTail=result.catch(()=>{});
   return result;
  }
  function netListen(type,callback){
   if(typeof callback!=='function')throw TypeError('A lobby listener must be a function.');
   const listener=event=>callback(event.detail);
   netEvents.addEventListener(type,listener);
   if((type==='start'&&lobbyState?.started&&!lobbyState.closed)||(type==='lobby'&&lobbyState)){
    const state=lobbyState;queueMicrotask(()=>callback(state));
   }
   return ()=>netEvents.removeEventListener(type,listener);
  }
  function file(path){
   if(!Object.hasOwn(files,path))throw new Error('Missing packaged file '+path);
   return files[path];
  }
  function localResource(value,owner){
   if(!engine||!value||value.startsWith('#'))return value;
   const base='https://engine-mod.invalid/';
   try{
    const resolved=new URL(value,new URL(owner,base));
    const path=decodeURIComponent(resolved.pathname.slice(1));
    return resolved.origin===new URL(base).origin&&Object.hasOwn(files,path)?url(path):value;
   }catch(error){
    if(error instanceof TypeError||error instanceof URIError)return value;
    throw error;
   }
  }
  const cssLinks=(source,owner)=>source.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/g,(original,double,single,bare)=>{
   const value=(double??single??bare).trim(),href=localResource(value,owner);
   return href===value?original:'url("'+href+'")';
  });
  const tokens=source=>source.replace(/\{\{file:([a-zA-Z0-9_@./-]+)\}\}/g,(_,path)=>url(path));
  const mime=(path,asset)=>typeof asset==='string'?(types[path.split('.').at(-1).toLowerCase()]||'text/plain'):asset.type;
  function bytes(asset){
   if(typeof asset==='string')return encoder.encode(asset);
   return Uint8Array.fromBase64?Uint8Array.fromBase64(asset.base64):Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0));
  }
  function url(path){
   if(urls.has(path))return urls.get(path);
   if(resolving.has(path))throw new Error('Circular file token reference at '+path);
   resolving.add(path);
   try{
    const asset=file(path),type=mime(path,asset);
    const content=type==='text/css'&&typeof asset==='string'?cssLinks(tokens(asset),path):bytes(asset);
    const result=URL.createObjectURL(new Blob([content],{type}));
    urls.set(path,result);
    return result;
   }finally{resolving.delete(path)}
  }
  function report(error){
   console.error('[SpartanMod]',error);
   const alert=document.createElement('p');
   alert.setAttribute('role','alert');alert.className='sd-script-error';
   alert.textContent='Mod error: '+error.message;document.body.append(alert);
  }
  function freeze(value){
   if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const child of Object.values(value))freeze(child);
    Object.freeze(value);
   }
   return value;
  }
  let started=false,modules,game,hooks;
  Object.defineProperty(window,'__sdInstallModHooks',{configurable:true,value:api=>{hooks=api;delete window.__sdInstallModHooks}});
  async function runModules(){
   if(!modules)modules=(async()=>{
    if(engine?.v3&&pack.scripts?.length&&!game)throw Error('The engine did not initialize SpartanMod.game.');
    for(const name of pack.scripts||[]){
     const module=await import(url(name));
     await module.onLoad?.(window.SpartanMod);
     if(typeof module.onUnload==='function')addEventListener('pagehide',()=>module.onUnload(window.SpartanMod),{once:true});
    }
   })().catch(report);
   return modules;
  }
  // The sandbox has an opaque origin. These stores only contain session-local copies.
  const memory=seed=>{
   const entries=new Map(Object.entries(seed||{}));
   return {
    get length(){return entries.size},
    key:i=>Array.from(entries.keys())[i]??null,
    getItem:key=>entries.get(String(key))??null,
    setItem:(key,value)=>entries.set(String(key),String(value)),
    removeItem:key=>entries.delete(String(key)),
    clear:()=>entries.clear()
   };
  };
  for(const name of ['localStorage','sessionStorage'])Object.defineProperty(window,name,{
   value:memory(name==='localStorage'?snapshot?.stockSettings:null),configurable:true
  });
  Object.defineProperty(window,'SD_ENGINE_MOD',{value:true});
  window.SD_MOD_SESSION=true;
  if(engine?.api){
   Object.defineProperty(window,'SD_SCRIPT_MOD',{value:true});
   Object.defineProperty(window,'__sdInstallModGame',{configurable:true,value:api=>{game=api;delete window.__sdInstallModGame}});
  }
  window.SD_SPLIT=null;
  window.SD_MOD_CAMPAIGN_AVAILABLE=!!Object.keys(pack.stormfront||{}).length;
  window.__SD_STORAGE=window.localStorage;
  window.__SD_MODE='engine';
  if(engine?.native||pack.overrides?.length)window.__SD_MOD_CONTENT={
   ...Object.fromEntries(['format','version','id','name','weapons','maps','playlists','scripts','launch','mapPatches','overrides']
    .filter(key=>Object.hasOwn(pack,key)).map(key=>[key,pack[key]])),
   files:pack.mapPatches?.length?files:undefined
  };
  function classic(code,after){
   const source=URL.createObjectURL(new Blob([code],{type:'text/javascript'})),script=document.createElement('script');
   script.src=source;
   script.onload=()=>{URL.revokeObjectURL(source);after()};
   script.onerror=()=>{URL.revokeObjectURL(source);report(Error('Could not load the engine source.'))};
   document.body.append(script);
  }
  function startEngine(){
   if(!engine||started)return;
   started=true;
   const code='(function(__BUILD,__MODE,localStorage){\n'+engine.scripts.map(name=>file(name)).join('\n;\n')+
    '\n})("engine-mod","engine",window.__SD_STORAGE);\n//# sourceURL=sdmod-engine.js';
   classic(code,async()=>{
    dispatchEvent(new Event('sd-ready'));
    await runModules();
   });
  }
  function startStormfront(){
   if(started)return;
   const shell=document.querySelector('#stormfront-shell');
   if(!shell)throw Error('Stormfront needs the shipped #stormfront-shell template.');
   started=true;
   document.body.className='sf-page';
   document.body.replaceChildren(shell.content.cloneNode(true));
   const sources=['js/stormfront-data.js','js/net-safety.js','js/stormfront.js'];
   classic(sources.map(name=>file(name)).join('\n;\n')+'\n//# sourceURL=sdmod-stormfront.js',runModules);
  }
  const view=snapshot?.profile||{},owned=view.owned||{},equipped=view.equipped||{},loadouts=view.loadouts||[];
  const available=view.unlocked||{};
  const profile=freeze({
   name:view.name||'Player',emblem:equipped.emblem||'aegis',levelBadge:view.levelBadge||{level:1,prestige:0,master:false},
   cosmetics:{
    owned:()=>owned,equipped:()=>equipped,
    camoFor:(weaponId,id=equipped.camos?.[weaponId])=>owned.camos?.[weaponId]?.find(camo=>camo.id===id)||null,
    skinFor:characterId=>owned.operators?.includes(characterId)?characterId:owned.operators?.includes(equipped.operator)?equipped.operator:null
   },
   loadouts:{list:()=>loadouts,get:name=>loadouts.find(loadout=>loadout.name===name)||null},
   unlocked:{weapons:()=>available.weapons||freeze([]),attachments:()=>available.attachments||freeze([]),perks:()=>available.perks||freeze([])},
   settings:view.settings||{}
  });
  freeze(view);freeze(owned);freeze(equipped);freeze(loadouts);
  const scope=(scope,id='default')=>Object.freeze({
   load:()=>storage('load',undefined,[scope,id]),
   save:value=>storage('save',value,[scope,id]),
   clear:()=>storage('clear',undefined,[scope,id])
  });
  async function loadGLTF(path,options={}){
   if(typeof THREE==='undefined')throw Error('Load Three.js before importing a glTF model.');
   const Loader=options.Loader||THREE.GLTFLoader;
   if(!Loader)throw Error('Package a GLTFLoader compatible with your Three.js version and pass it as options.Loader.');
   const manager=new THREE.LoadingManager();
   manager.setURLModifier(href=>localResource(href,path));
   const loader=new Loader(manager);
   options.configure?.(loader);
   // parse() leaves external buffer and image resolution to the per-model LoadingManager.
   return new Promise((resolve,reject)=>loader.parse(/\.glb$/i.test(path)?bytes(file(path)).buffer:window.SpartanMod.readText(path),'',resolve,reject));
  }
  function openSocket(address,protocols){
   const url=new URL(address);
   if(!['ws:','wss:'].includes(url.protocol)||!origins.includes(url.origin))throw Error('Undeclared mod WebSocket origin.');
   return new WebSocket(url,protocols);
  }
  function createAnimationClip({name,duration=-1,tracks}){
   const types={number:THREE.NumberKeyframeTrack,vector:THREE.VectorKeyframeTrack,
    quaternion:THREE.QuaternionKeyframeTrack,boolean:THREE.BooleanKeyframeTrack};
   const keyframes=tracks.map(({path,type,times,values})=>{
    if(!Object.hasOwn(types,type))throw Error('Unknown animation track type '+type+'.');
    const Track=types[type],track=new Track(path,times,values);
    if(!track.validate())throw Error('Invalid animation keyframes for '+path+'.');
    return track;
   });
   return new THREE.AnimationClip(name,duration,keyframes);
  }
  function humanoidBoneMap(source,target){
   const aliases={hips:'pelvis',pelvis:'pelvis',arm:'upperarm',forearm:'lowerarm',leg:'lowerleg',upleg:'upperleg',
    thigh:'upperleg',calf:'lowerleg',clavicle:'shoulder',ankle:'foot',toe:'toebase',spine01:'spine',spine1:'spine01',spine2:'spine02'};
   const canonical=name=>{
    const raw=name.replace(/^.*[:|]/,'').toLowerCase().replace(/^(mixamorig|bip01|armature|def)[_ .-]*/,'');
    const side=raw.match(/^(left|right)[_ .-]*/)||raw.match(/[_. -](l|r|left|right)$/);
    const joint=(side?raw.replace(side[0],''):raw).replace(/[^a-z0-9]/g,'');
    const direction=side?(side[1][0]==='l'?'left':'right'):'';
    return direction+(aliases[joint]||joint);
   };
   const names=rig=>{
    const result=new Map();
    rig.traverse(node=>{
     if(!node.isBone||!node.name)return;
     const key=canonical(node.name);
     if(key)result.set(key,result.has(key)?null:node.name);
    });
    return result;
   };
   const originals=names(source),destinations=names(target);
   return Object.fromEntries([...originals].flatMap(([joint,name])=>name&&destinations.get(joint)?[[name,destinations.get(joint)]]:[]));
  }
  function remapAnimationClip(clip,bones,{sourceRig,targetRig,translationScale=1}={}){
   const tracks=clip.tracks.map(track=>{
    const copy=track.clone(),binding=THREE.PropertyBinding.parseTrackName(track.name);
    const source=binding.objectName==='bones'?binding.objectIndex:binding.nodeName;
    if(!source||!Object.hasOwn(bones,source))return copy;
    const target=bones[source];
    if(binding.objectName==='bones'){
     copy.name=track.name.replace('.bones['+source+']','.bones['+target+']');
    }else{
     const end=track.name.lastIndexOf('.'+binding.propertyName);
     const start=track.name.lastIndexOf(source,end);
     if(start>=0)copy.name=track.name.slice(0,start)+target+track.name.slice(start+source.length);
    }
    const from=sourceRig?.getObjectByName(source),to=targetRig?.getObjectByName(target);
    if(from&&to&&binding.propertyName==='quaternion'&&copy.getValueSize()===4){
     const rest=to.quaternion.clone().multiply(from.quaternion.clone().invert()),rotation=new THREE.Quaternion();
     for(let i=0;i<copy.values.length;i+=4)rotation.fromArray(copy.values,i).premultiply(rest).normalize().toArray(copy.values,i);
    }
    if(from&&to&&binding.propertyName==='position'&&copy.getValueSize()===3){
     const position=new THREE.Vector3();
     for(let i=0;i<copy.values.length;i+=3)
      position.fromArray(copy.values,i).sub(from.position).multiplyScalar(translationScale).add(to.position).toArray(copy.values,i);
    }
    return copy;
   });
   return new THREE.AnimationClip(clip.name,clip.duration,tracks,clip.blendMode);
  }
  function animationPlayer(root,clips){
   const mixer=new THREE.AnimationMixer(root),library=new Map(clips.map(clip=>[clip.name,clip]));
   let active;
   return Object.freeze({
    play(name,{speed=1,loop=true,fade=0}={}){
     const clip=library.get(name);
     if(!clip)throw Error('Unknown animation clip '+name+'.');
     const next=mixer.clipAction(clip);
     if(active&&active!==next){if(fade>0)active.fadeOut(fade);else active.stop()}
     next.reset().setEffectiveWeight(1).setEffectiveTimeScale(speed).setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);
     next.clampWhenFinished=!loop;
     if(fade>0&&active!==next)next.fadeIn(fade);
     active=next.play();
     return active;
    },
    tick:seconds=>mixer.update(seconds),stop:()=>{mixer.stopAllAction();active=null},
    onFinished(callback){
     const listener=event=>callback(event.action.getClip().name);
     mixer.addEventListener('finished',listener);
     return ()=>mixer.removeEventListener('finished',listener);
    }
   });
  }
  function animationGraph(root,clips,spec){
   const mixer=new THREE.AnimationMixer(root),library=new Map(clips.map(clip=>[clip.name,clip]));
   const parameters=new Map(Object.entries(spec.parameters||{})),events=new Set(),subscribers=new Set(),retiring=[];
   const finite=(value,label,min=0)=>{
    if(typeof value!=='number'||!Number.isFinite(value)||value<min)throw Error('Invalid animation '+label+'.');
    return value;
   };
 function matches(condition,layer,queued){
    if(condition===undefined)return true;
    if(!condition||typeof condition!=='object')throw Error('An animation condition must be an object.');
    if(condition.all)return condition.all.every(test=>matches(test,layer,queued));
    if(condition.any)return condition.any.some(test=>matches(test,layer,queued));
    if(condition.not)return !matches(condition.not,layer,queued);
    if(Object.hasOwn(condition,'event'))return queued.has(condition.event);
    if(Object.hasOwn(condition,'exitTime'))return layer.time>=layer.active.duration*condition.exitTime;
    if(!parameters.has(condition.parameter))throw Error('Unknown animation parameter '+condition.parameter+'.');
    const current=parameters.get(condition.parameter),value=condition.value;
    switch(condition.op||'eq'){
     case 'eq':return current===value;
     case 'neq':return current!==value;
     case 'lt':return current<value;
     case 'lte':return current<=value;
     case 'gt':return current>value;
     case 'gte':return current>=value;
     default:throw Error('Unknown animation condition operator '+condition.op+'.');
    }
   }
   function clipFor(name,layer){
    const source=library.get(name);
    if(!source)throw Error('Unknown animation clip '+name+'.');
    const masked=layer.mask?source.tracks.filter(track=>{
     const target=THREE.PropertyBinding.parseTrackName(track.name);
     return layer.mask.has(target.objectName==='bones'?target.objectIndex:target.nodeName);
    }):source.tracks;
    const clip=new THREE.AnimationClip(source.name,source.duration,masked.map(track=>track.clone()),source.blendMode);
    if(layer.mode==='additive')THREE.AnimationUtils.makeClipAdditive(clip);
    return clip;
   }
   function definitions(state){
    if(state.blend){
     const {parameter,samples}=state.blend;
     if(!parameters.has(parameter)||!Array.isArray(samples)||samples.length<2)throw Error('Animation blends need a declared parameter and two or more samples.');
     const ordered=samples.slice().sort((a,b)=>a.at-b.at);
     for(const [index,sample] of ordered.entries()){
      finite(sample.at,'blend threshold',-Infinity);
      if(sample.at===ordered[index-1]?.at)throw Error('Animation blend samples need distinct thresholds.');
     }
     return ordered;
    }
    return [{clip:state.clip,at:0}];
   }
   const layers=spec.layers.map(input=>{
    if(!input.id)throw Error('Animation layers need an ID.');
    if(input.mode!==undefined&&!['override','additive'].includes(input.mode))throw Error('Unknown animation layer mode.');
    const layer={id:input.id,mode:input.mode,mask:input.mask?new Set(input.mask):null,weight:finite(input.weight??1,'layer weight'),
     states:new Map(),active:null,time:0,pendingStart:true};
    for(const state of input.states){
     if(!state.id||layer.states.has(state.id))throw Error('Animation state IDs must be unique in '+input.id+'.');
     const inputs=definitions(state).map(sample=>({...sample,clip:clipFor(sample.clip,layer)}));
     const duration=inputs[0].clip.duration,speed=finite(state.speed??1,'speed');
     if(!(duration>0)||inputs.some(sample=>!(sample.clip.duration>0)))throw Error('Animation graph clips need a positive duration.');
     for(const notify of state.notifies||[]){
      finite(notify.at,'notify time');
      if(notify.at>duration||typeof notify.event!=='string'||!notify.event)throw Error('An animation notify needs a name and time within its clip.');
     }
     layer.states.set(state.id,{...state,inputs,duration,speed});
    }
    for(const state of layer.states.values())for(const transition of state.transitions||[]){
     if(!layer.states.has(transition.to))throw Error('Unknown animation transition target '+transition.to+'.');
     finite(transition.fade??0,'fade duration');
    }
    return {layer,initial:input.initial};
   });
   if(new Set(layers.map(({layer})=>layer.id)).size!==layers.length)throw Error('Animation layer IDs must be unique.');
   function emit(event,layer,state,count=1){
    const data=Object.freeze({event,layer:layer.id,state:state.id,count});
    for(const notify of subscribers)notify(data);
   }
   function weights(state){
    if(!state.blend)return [1];
    const position=finite(parameters.get(state.blend.parameter),'blend parameter',-Infinity);
    const {inputs}=state,result=inputs.map(()=>0);
    const upper=inputs.findIndex(sample=>sample.at>=position);
    if(upper<0)result[result.length-1]=1;
    else if(upper===0)result[0]=1;
    else {
     const low=inputs[upper-1].at,high=inputs[upper].at;
     result[upper]=(position-low)/(high-low);result[upper-1]=1-result[upper];
    }
    return result;
   }
   function enter(layer,state,fade,notify=true){
    if(!state)throw Error('Animation layer '+layer.id+' has no initial state.');
    if(layer.active===state)return;
    for(const action of layer.actions||[]){
     if(fade>0){action.fadeOut(fade);retiring.push({action,until:mixer.time+fade})}
     else action.stop();
    }
    layer.active=state;layer.time=0;
    const factors=weights(state);
    layer.actions=state.inputs.map(({clip},index)=>{
     const action=mixer.clipAction(clip);
     for(let i=retiring.length-1;i>=0;i--)if(retiring[i].action===action)retiring.splice(i,1);
     action.reset().setEffectiveWeight(layer.weight*factors[index]).setEffectiveTimeScale(state.speed*clip.duration/state.duration)
      .setLoop(state.loop===false?THREE.LoopOnce:THREE.LoopRepeat,state.loop===false?1:Infinity);
     action.clampWhenFinished=state.loop===false;
     if(fade>0)action.fadeIn(fade);
     return action.play();
    });
    if(notify)for(const point of state.notifies||[])if(point.at===0)emit(point.event,layer,state);
   }
   for(const {layer,initial} of layers)enter(layer,layer.states.get(initial),0,false);
   return Object.freeze({
    set(name,value){
     if(!parameters.has(name)||typeof value!==typeof parameters.get(name)||typeof value==='number'&&!Number.isFinite(value))
      throw Error('Invalid animation parameter '+name+'.');
     parameters.set(name,value);
    },
    get:name=>parameters.get(name),
    trigger(name){events.add(name)},
    state:id=>layers.find(({layer})=>layer.id===id)?.layer.active.id,
    onNotify(callback){
     if(typeof callback!=='function')throw TypeError('An animation notify listener must be a function.');
     subscribers.add(callback);return ()=>subscribers.delete(callback);
    },
    tick(seconds){
     finite(seconds,'delta time');
     const queued=new Set(events);events.clear();
     for(const {layer} of layers){
      const transition=(layer.active.transitions||[]).find(item=>matches(item.when,layer,queued));
      if(transition&&transition.to!==layer.active.id)enter(layer,layer.states.get(transition.to),transition.fade??0);
      else if(layer.pendingStart)for(const point of layer.active.notifies||[])if(point.at===0)emit(point.event,layer,layer.active);
      layer.pendingStart=false;
      const state=layer.active,relative=weights(state);
      layer.actions.forEach((action,index)=>{action.weight=layer.weight*relative[index]});
      const previous=layer.time;
      const next=previous+seconds*state.speed;
      layer.time=state.loop===false?Math.min(next,state.duration):next;
      for(const point of state.notifies||[]){
       const count=state.loop===false?Number(previous<point.at&&layer.time>=point.at):
        Math.floor((layer.time-point.at)/state.duration)-Math.floor((previous-point.at)/state.duration);
       if(count>0)emit(point.event,layer,state,count);
      }
     }
     mixer.update(seconds);
     for(let i=retiring.length-1;i>=0;i--)if(retiring[i].until<=mixer.time){retiring[i].action.stop();retiring.splice(i,1)}
    }
   });
  }
  const cachedCamos=new Map();
  function applyCamo(root,weapon,{slots,id}={}){
   const camo=profile.cosmetics.camoFor(weapon,id);
   if(!camo||!root?.traverse||typeof THREE==='undefined')return 0;
   const stockMaterial=game?.assets?.camoMaterial(weapon,camo.id);
   if(stockMaterial){
    let applied=0;
    root.traverse(node=>{
     if(!node.isMesh||!node.geometry?.getAttribute('uv'))return;
     const paint=material=>{
      const uv=slots?.[material?.name];
      if(!material||slots&&(uv!==0&&uv!=='uv'))return material;
      applied++;return stockMaterial;
     };
     node.material=Array.isArray(node.material)?node.material.map(paint):paint(node.material);
    });
    return applied;
   }
   let texture=cachedCamos.get(camo.id);
   if(!texture){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d');ctx.fillStyle=camo.color;ctx.fillRect(0,0,64,64);
    for(let i=0;i<16;i++){
     ctx.fillStyle=i%2?'#ffffff30':'#00000030';
     ctx.beginPath();ctx.ellipse((i*37)%64,(i*43)%64,5+i%9,2+i%5,i/4,0,2*Math.PI);ctx.fill();
    }
    texture=new THREE.CanvasTexture(canvas);texture.encoding=THREE.sRGBEncoding;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    cachedCamos.set(camo.id,texture);
   }
   let applied=0;
   root.traverse(node=>{
    if(!node.isMesh||!node.geometry?.getAttribute('uv'))return;
    const mapMaterial=material=>{
     const uv=slots?.[material?.name];
     if(!material?.clone||slots&&(uv!==0&&uv!=='uv'))return material;
     const copy=material.clone();copy.map=texture;copy.color?.setHex(0xffffff);copy.needsUpdate=true;applied++;
     return copy;
    };
    node.material=Array.isArray(node.material)?node.material.map(mapMaterial):mapMaterial(node.material);
   });
   return applied;
  }
  function installPerformanceBudget(limits,declared,enabled){
   const contextState=new WeakMap(),textures=new WeakMap(),audio=new WeakSet();
   const count={drawCalls:0,triangles:0,textureBytes:0,audioBytes:0,scriptTimeMs:0};
   let previous=null,lastFrame=-1,lastNotice=-Infinity,painting=false;
   const MB=1024*1024;
   const snapshot=()=>Object.freeze({
    drawCalls:count.drawCalls,triangles:count.triangles,textureMemoryMB:count.textureBytes/MB,
    audioMemoryMB:count.audioBytes/MB,scriptTimeMs:count.scriptTimeMs
   });
   function report(key,value){
    if(performance.now()-lastNotice>=2000){
     lastNotice=performance.now();
     port.postMessage({type:'budget-warning',value:{key,usage:Math.round(value*100)/100}});
    }
   }
   function within(key,value){
    if(value<=limits[key])return true;
    report(key,value);
    return !Object.hasOwn(declared,key);
   }
   function change(bucket,delta){
    count[bucket]=Math.max(0,count[bucket]+delta);
   }
   const audioGC=typeof FinalizationRegistry==='function'?new FinalizationRegistry(bytes=>change('audioBytes',-bytes)):null;
   const textureGC=typeof FinalizationRegistry==='function'?new FinalizationRegistry(asset=>change('textureBytes',-asset.bytes)):null;
   if(!enabled)return Object.freeze({stats:snapshot,lastFrame:()=>previous});
   function wrap(object,name,callback){
    if(!object||!Object.hasOwn(object,name)||typeof object[name]!=='function')return;
    const original=object[name];
    object[name]=function(...args){return callback(this,original,args)};
   }
   const raf=window.requestAnimationFrame;
   function beginFrame(timestamp){
    if(timestamp!==lastFrame){
     if(lastFrame>=0)previous=snapshot();
     lastFrame=timestamp;count.drawCalls=0;count.triangles=0;count.scriptTimeMs=0;
    }
   }
   window.requestAnimationFrame=callback=>raf.call(window,timestamp=>{
    beginFrame(timestamp);
    const start=performance.now();
    painting=true;
    try{callback(timestamp)}
    finally{
     painting=false;
     count.scriptTimeMs+=performance.now()-start;
     within('scriptTimeMs',count.scriptTimeMs);
    }
   });
   function context(gl){
    if(!contextState.has(gl))contextState.set(gl,{unit:gl.TEXTURE0,units:new Map()});
    return contextState.get(gl);
   }
   function targetBinding(gl,target){
    return target>=gl.TEXTURE_CUBE_MAP_POSITIVE_X&&target<=gl.TEXTURE_CUBE_MAP_NEGATIVE_Z?gl.TEXTURE_CUBE_MAP:target;
   }
   function activeAsset(gl,target){
    const state=context(gl),texture=state.units.get(state.unit)?.get(targetBinding(gl,target));
    if(texture&&!textures.has(texture)){
     const asset={bytes:0,levels:new Map()};
     textures.set(texture,asset);textureGC?.register(texture,asset,texture);
    }
    return texture?textures.get(texture):null;
   }
   const typeBytes={
    0x1400:1,0x1401:1,0x1402:2,0x1403:2,0x1404:4,0x1405:4,0x1406:4,0x140b:2,0x8d61:2
   };
   const formatChannels={0x1903:1,0x1906:1,0x1907:3,0x1908:4,0x1909:1,0x190a:2,0x8227:2,0x8d94:1,0x8228:2,0x8d98:3,0x8d99:4};
   const sizedBytes={
    0x8229:1,0x822b:2,0x8051:3,0x8058:4,0x8c41:3,0x8c43:4,0x822d:2,0x822f:4,
    0x881b:6,0x881a:8,0x822e:4,0x8230:8,0x8815:12,0x8814:16,0x81a5:2,0x81a6:4,0x88f0:4,
    0x8056:2,0x8057:2,0x8d62:2,0x8059:4
   };
   const validBytes=bytes=>Number.isSafeInteger(bytes)&&bytes>=0;
   function upload(gl,original,args,key,bytes,replace=false){
    const asset=activeAsset(gl,args[0]);
    if(!asset||!validBytes(bytes))return original.apply(gl,args);
    const old=replace?asset.bytes:asset.levels.get(key)||0,delta=bytes-old;
    if(!within('textureMemoryMB',(count.textureBytes+delta)/MB))throw RangeError('Mod texture memory budget exceeded.');
    const result=original.apply(gl,args);
    if(replace)asset.levels.clear();
    asset.levels.set(key,bytes);asset.bytes+=delta;change('textureBytes',delta);
    return result;
   }
   function draw(gl,original,args,amount,instances=1){
    if(!painting&&performance.now()-lastFrame>16.7)beginFrame(performance.now());
    const mode=args[0],n=Math.max(0,amount||0);
    const faces=(mode===gl.TRIANGLES?Math.floor(n/3):mode===gl.TRIANGLE_STRIP||mode===gl.TRIANGLE_FAN?Math.max(0,n-2):0)*Math.max(0,instances);
    if(!within('drawCalls',count.drawCalls+1)||!within('triangles',count.triangles+faces))return;
    count.drawCalls++;count.triangles+=faces;
    return original.apply(gl,args);
   }
   for(const proto of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype]){
    wrap(proto,'drawArrays',(gl,original,args)=>draw(gl,original,args,args[2]));
    wrap(proto,'drawElements',(gl,original,args)=>draw(gl,original,args,args[1]));
    wrap(proto,'drawRangeElements',(gl,original,args)=>draw(gl,original,args,args[3]));
    wrap(proto,'drawArraysInstanced',(gl,original,args)=>draw(gl,original,args,args[2],args[3]));
    wrap(proto,'drawElementsInstanced',(gl,original,args)=>draw(gl,original,args,args[1],args[4]));
    wrap(proto,'activeTexture',(gl,original,args)=>{context(gl).unit=args[0];return original.apply(gl,args)});
    wrap(proto,'bindTexture',(gl,original,args)=>{
     const {units,unit}=context(gl);
     if(!units.has(unit))units.set(unit,new Map());
     units.get(unit).set(args[0],args[1]);return original.apply(gl,args);
    });
    wrap(proto,'deleteTexture',(gl,original,args)=>{
     const asset=textures.get(args[0]);
     if(asset){change('textureBytes',-asset.bytes);textures.delete(args[0]);textureGC?.unregister(args[0])}
     for(const bindings of context(gl).units.values())for(const [target,texture] of bindings)if(texture===args[0])bindings.delete(target);
     return original.apply(gl,args);
    });
    wrap(proto,'texImage2D',(gl,original,args)=>{
     const source=args.length===6?args[5]:null;
     const width=source?(source.videoWidth||source.naturalWidth||source.width):args[3];
     const height=source?(source.videoHeight||source.naturalHeight||source.height):args[4];
     const format=source?args[3]:args[6],type=source?args[4]:args[7];
     const bytes=sizedBytes[args[2]]||(typeBytes[type]||1)*(formatChannels[format]||4);
     return upload(gl,original,args,args[0]+':'+args[1],width*height*bytes);
    });
    wrap(proto,'texImage3D',(gl,original,args)=>{
     const bytes=sizedBytes[args[2]]||(typeBytes[args[8]]||1)*(formatChannels[args[7]]||4);
     return upload(gl,original,args,args[0]+':'+args[1],args[3]*args[4]*args[5]*bytes);
    });
    wrap(proto,'compressedTexImage2D',(gl,original,args)=>{
     const bytes=args[6]?.byteLength===undefined?args[6]:args[8]||args[6].byteLength-(args[7]||0);
     return upload(gl,original,args,args[0]+':'+args[1],bytes);
    });
    for(const name of ['texStorage2D','texStorage3D'])wrap(proto,name,(gl,original,args)=>{
     const [target,levels,format,width,height]=args,depth=args[5]??1;
     let pixels=0;
     for(let level=0;level<Math.min(32,levels);level++){
      pixels+=Math.max(1,width>>level)*Math.max(1,height>>level)*(target===gl.TEXTURE_3D?Math.max(1,depth>>level):depth);
     }
     const faces=target===gl.TEXTURE_CUBE_MAP?6:1;
     return upload(gl,original,args,'storage',pixels*faces*(sizedBytes[format]||4),true);
    });
    wrap(proto,'generateMipmap',(gl,original,args)=>{
     const asset=activeAsset(gl,args[0]);
     if(!asset||asset.levels.has('storage'))return original.apply(gl,args);
     const base=[...asset.levels].filter(([key])=>key.endsWith(':0')).reduce((total,[,bytes])=>total+bytes,0);
     return upload(gl,original,args,'generated-mips',Math.ceil(base/3));
    });
   }
   function recordAudio(buffer){
    if(!buffer||audio.has(buffer))return buffer;
    const bytes=buffer.length*buffer.numberOfChannels*4;
    if(!within('audioMemoryMB',(count.audioBytes+bytes)/MB))throw RangeError('Mod audio memory budget exceeded.');
    audio.add(buffer);audioGC?.register(buffer,bytes);change('audioBytes',bytes);
    return buffer;
   }
   wrap(window.BaseAudioContext?.prototype,'createBuffer',(context,original,args)=>{
    const estimated=args[0]*args[1]*4;
    if(estimated>=0&&!within('audioMemoryMB',(count.audioBytes+estimated)/MB))throw RangeError('Mod audio memory budget exceeded.');
    return recordAudio(original.apply(context,args));
   });
   wrap(window.BaseAudioContext?.prototype,'decodeAudioData',(context,original,args)=>{
    const [data,success,error]=args;
    const complete=typeof success==='function'?buffer=>{
     try{success(recordAudio(buffer))}catch(failure){if(error)error(failure);else throw failure}
    }:undefined;
    const result=original.call(context,data,complete,error);
    return result?.then(recordAudio);
   });
   return Object.freeze({stats:snapshot,lastFrame:()=>previous});
  }
  const registry=new Map(Object.entries(pack.registry||{}));
  const declaredBudget={...pack.budget};
  for(const [key,value] of Object.entries(event.data.budgetCaps||{}))declaredBudget[key]=Math.min(value,declaredBudget[key]??value);
  const budget=Object.freeze({entities:1000,triangles:2000000,drawCalls:2000,textureMemoryMB:512,audioMemoryMB:128,scriptTimeMs:16.7,...declaredBudget});
  const measurements=installPerformanceBudget(budget,declaredBudget,pack.version>=4);
  Object.defineProperty(window,'SpartanMod',{value:Object.freeze({
   id:pack.id,name:pack.name,version:pack.version,files:Object.freeze(Object.keys(files)),profile,
   budget,performance:measurements,
   get game(){return game},get hooks(){return hooks},
   content:{weapons:pack.weapons||[],maps:pack.maps||[],playlists:pack.playlists||[],mapPatches:pack.mapPatches||[],
    stormfront:pack.stormfront||{},localization:pack.localization||{},
    overrides:pack.overrides||[],get:id=>registry.get(id),set:(id,value)=>registry.set(id,value),remove:id=>registry.delete(id),ids:()=>[...registry.keys()]},
   ...engine&&{engine:Object.freeze({start:startEngine,startStormfront,runModules,runModulesIfIdle:()=>{if(!started)return runModules()},has:path=>Object.hasOwn(files,path),
    keybinds:freeze(pack.keybinds||{})})},
   url,readText:path=>{const asset=file(path);return typeof asset==='string'?asset:decoder.decode(bytes(asset))},
   readBytes:path=>bytes(file(path)),
   storage:Object.freeze({mod:scope('mod'),player:scope('player'),match:id=>scope('match',id)}),
   assets:Object.freeze({url,readText:path=>{const asset=file(path);return typeof asset==='string'?asset:decoder.decode(bytes(asset))},applyCamo,loadGLTF}),
   animation:Object.freeze({createClip:createAnimationClip,remapClip:remapAnimationClip,humanoidBoneMap,player:animationPlayer,graph:animationGraph}),
   net:Object.freeze({origins:Object.freeze(origins),openSocket,
    lobby:()=>lobbyState,openParty:()=>storage('open-party'),
    ...event.data.partyPlay&&{playParty:()=>storage('lobby-play')},
    send:(value,target)=>storage('lobby-send',value,target),
    onLobby:callback=>netListen('lobby',callback),onMessage:callback=>netListen('message',callback),
    onMatchStart:callback=>netListen('start',callback),onDisconnect:callback=>netListen('disconnect',callback)}),
   load:()=>storage('load'),save:value=>storage('save',value),clearSave:()=>storage('clear'),
   importProfile:fields=>storage('import-profile',fields),
   setCampaign:()=>storage('stormfront'),exit:()=>storage('exit')
  })});
  try{
   const imports=Object.fromEntries(Object.keys(files).filter(path=>/\.(m?js)$/i.test(path)).map(path=>['@mod/'+path,url(path)]));
   const importMap=JSON.stringify({imports}).replace(/</g,'\\u003c');
   let html=tokens(file(engine?.page||pack.entry)).replace(/^\s*<!doctype[^>]*>/i,'');
   if(engine){
    const page=new DOMParser().parseFromString(html,'text/html');
    for(const meta of page.querySelectorAll('meta[http-equiv]')){
     if(meta.httpEquiv.toLowerCase()==='content-security-policy')meta.remove();
    }
    const loader=page.querySelector('script#sd-game-loader');
    for(const script of page.querySelectorAll('script[src]')){
     if(script.getAttribute('src').includes('/peerjs/'))script.remove();
    }
    if(loader&&((engine.stormfront&&engine.page==='index.html')||!engine.v4)){
     loader.removeAttribute('src');
     loader.textContent=engine.stormfront?'SpartanMod.engine.startStormfront()':'SpartanMod.engine.start()';
    }
    if(engine.v4&&engine.bootstrap==='stock'){
     const boot=page.createElement('script');
     boot.textContent='addEventListener("DOMContentLoaded",()=>SpartanMod.engine.runModulesIfIdle(),{once:true})';
     page.head.append(boot);
    }
    for(const element of page.querySelectorAll('[src],[href],[poster],[style]')){
     for(const attr of ['src','href','poster']){
      if(element.hasAttribute(attr))element.setAttribute(attr,localResource(element.getAttribute(attr),engine.page));
     }
     if(element.hasAttribute('style'))element.setAttribute('style',cssLinks(element.getAttribute('style'),engine.page));
    }
    for(const style of page.querySelectorAll('style'))style.textContent=cssLinks(style.textContent,engine.page);
    for(const file of engine.styles){
     const link=page.createElement('link');link.rel='stylesheet';link.href=url(file);page.head.append(link);
    }
    html=page.documentElement.outerHTML;
   }
   document.open();
   document.write('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="'+policy+'">'+
    '<meta name="referrer" content="no-referrer"><script type="importmap">'+importMap+scriptEnd+html);
   document.close();
  }catch(error){
   report(error);
  }
 }
 addEventListener('message',launch);
 parent.postMessage({type:'sd-conversion-ready'},'*');
}

const modProfileKey='sd-mod-profile-v4';
function modPermissions(pack){
 const declared=pack.version===4?modPackages.declaredOrigins(pack):pack.connections||[];
 return [...new Set(['profile:read',...(pack.permissions||[]),...declared.map(origin=>'network:'+origin),
  ...(pack.engine?['raw-engine-patches']:[])])];
}
function mergeModSet(set){
 const packs=set.map(pack=>modPackages.resolveContent(pack,conversionFormat.sections));
 if(packs.length===1)return packs[0];
 const root=packs.at(-1),config=packs.map(pack=>pack.engine||{});
 const combined={
  ...root,
  files:Object.assign(Object.create(null),...packs.map(pack=>pack.files)),
  assetOverrides:Object.assign(Object.create(null),...packs.map(pack=>pack.assetOverrides)),
  registry:Object.assign(Object.create(null),...packs.map(pack=>pack.registry)),
  keybinds:Object.assign(Object.create(null),...packs.map(pack=>pack.keybinds)),
  scripts:[...new Set(packs.flatMap(pack=>pack.scripts||[]))],
  overrides:packs.flatMap(pack=>pack.overrides||[]),
  permissions:[...new Set(packs.flatMap(modPermissions))],
  connections:[...new Set(packs.flatMap(modPackages.declaredOrigins))],
  engine:{
   ...Object.assign({},...config),
   replace:Object.assign(Object.create(null),...config.map(engine=>engine.replace)),
   patches:config.flatMap(engine=>engine.patches||[]),
   scripts:[...new Set(config.flatMap(engine=>engine.scripts||[]))],
   styles:[...new Set(config.flatMap(engine=>engine.styles||[]))]
  }
 };
 for(const section of conversionFormat.sections)combined[section]=packs.flatMap(pack=>pack[section]||[]);
 const stormfront=Object.create(null);
 for(const pack of packs){
  for(const [section,items] of Object.entries(pack.stormfront||{}))stormfront[section]=[...(stormfront[section]||[]),...items];
 }
 if(Object.keys(stormfront).length)combined.stormfront={...stormfront};
 return combined;
}
const modLobbyHash=/^[0-9a-f]{64}$/;
const modLobbyChunk=12000;
const modLobbyMaxPacks=64;
let modLobby=null;

function modLobbyPlayer(snapshot,share){
 if(!share)return {name:'Player',cosmetics:{}};
 const profile=snapshot?.profile,owned=profile?.owned,equipped=profile?.equipped;
 const cosmetics={};
 if(owned?.operators?.includes(equipped?.operator))cosmetics.operator=equipped.operator;
 if(owned?.emblems?.includes(equipped?.emblem))cosmetics.emblem=equipped.emblem;
 if(owned?.cards?.includes(equipped?.card))cosmetics.card=equipped.card;
 const loadout=profile?.loadouts?.[0]?.setup;
 const activeCamos=[...new Set([loadout?.p,loadout?.s,...Object.keys(equipped?.camos||{})].filter(Boolean))];
 const camo=activeCamos.map(weapon=>[weapon,equipped?.camos?.[weapon]]).find(([weapon,id])=>owned?.camos?.[weapon]?.some(item=>item.id===id));
 if(camo)cosmetics.camo={weapon:camo[0],id:camo[1]};
 return {name:onlineName(profile?.name),cosmetics};
}
function modLobbyPresence(data){
 const cosmetics={};
 const safe=value=>typeof value==='string'&&/^[A-Za-z0-9 /_.-]{1,80}$/.test(value);
 for(const key of ['operator','emblem','card']){
  if(safe(data?.cosmetics?.[key]))cosmetics[key]=data.cosmetics[key];
 }
 const camo=data?.cosmetics?.camo;
 if(safe(camo?.weapon)&&safe(camo?.id))cosmetics.camo={weapon:camo.weapon,id:camo.id};
 return {name:onlineName(data?.name),cosmetics};
}
function modLobbyPacket(link,receive,fail){
 let allowance=4*1024*1024,last=performance.now(),queue=Promise.resolve(),pending=0,failed=false;
 link.on('data',raw=>{
  if(failed)return;
  const now=performance.now();
  allowance=Math.min(4*1024*1024,allowance+(now-last)*3000);last=now;
  try{
   if(typeof raw!=='string'||raw.length>peerWireLimit||raw.length*3>allowance||pending>=32)throw Error('Invalid or excessive lobby traffic.');
   allowance-=raw.length*3;
   const packet=JSON.parse(raw);
   if(!peerPacketSize(packet,'kind'))throw Error('Invalid lobby message.');
   pending++;
   queue=queue.then(()=>failed?undefined:receive(packet)).catch(error=>{
    failed=true;fail(error);
   }).finally(()=>pending--);
  }catch(error){failed=true;fail(error)}
 });
}
function modLobbySend(link,kind,fields={}){
 const message={...fields,kind};
 if(!link?.open||!peerPacketSize(message,'kind')||!encodePeerPacket(message))throw Error('Lobby connection is closed or the message is too large.');
 sendPeerPacket(link,message);
}
function modLobbyBytes(bytes){
 if(bytes.toBase64)return bytes.toBase64();
 return btoa(String.fromCharCode(...bytes));
}
function modLobbySize(bytes){
 return bytes<1024*1024?Math.ceil(bytes/1024)+' KiB':(bytes/(1024*1024)).toFixed(1)+' MiB';
}
function modLobbyPublish(lobby){
 const state=lobby.state();
 lobby.bridge?.('lobby',state);
 lobby.render?.(state);
}
function modLobbyGamePacket(lobby,value,id){
 if(!peerPacketSize({kind:'message',value},'kind')||!encodePeerPacket({kind:'message',value}))throw Error('Mod match message is too large or contains unsupported values.');
 lobby.bridge?.('message',{from:id,value});
}
async function createModHost(set,snapshot,party,render){
 const root=set.at(-1),limits=root.multiplayer;
 if(!limits?.supported)throw Error('This mod does not declare private multiplayer support.');
 if(set.length>modLobbyMaxPacks)throw Error('The lobby mod set is too large.');
 const files=new Map();
 const mods=await Promise.all(set.map(async pack=>{
  if(pack.version!==4||!pack.hashes||!pack.packageHash)throw Error(pack.name+' needs file hashes and a package hash for private play.');
  await modPackages.verify(pack);
  const blob=new Blob([JSON.stringify(pack)],{type:'application/json'});
  if(blob.size>modPackages.maxBytes)throw Error(pack.name+' exceeds the lobby transfer size limit.');
  files.set(pack.id,blob);
  return {id:pack.id,name:pack.name,author:pack.author||'',version:pack.modVersion||'1.0.0',hash:pack.packageHash,
   bytes:blob.size,permissions:modPermissions(pack)};
 }));
 if(mods.reduce((total,item)=>total+item.bytes,0)>modPackages.maxBytes)throw Error('The lobby mod set exceeds the download limit.');
 const {peer,expected}=party,members=new Map();
 const maximum=expected,minimum=expected;
 const host={id:'host',...modLobbyPlayer(snapshot,false),status:'Ready'};
 let started=false,closed=false,notice='';
 const countReady=()=>1+[...members.values()].filter(player=>player.status==='Ready').length;
 const canStart=()=>!started&&countReady()>=minimum&&[...members.values()].every(member=>member.status==='Ready');
 const lobby={
  render,role:'host',
  state:()=>({role:'host',started,closed,minimum,maximum,canStart:canStart(),notice,
   mods:mods.map(({id,name,version,hash})=>({id,name,version,hash})),
   players:[host,...Array.from(members.values(),({id,name,cosmetics,status})=>({id,name,cosmetics,status}))]}),
  setAppearance(share){
   Object.assign(host,modLobbyPlayer(snapshot,share));
   update();
  },
  start(){
   if(!canStart())throw Error('Wait until everyone is ready and the lobby has enough players.');
   started=true;notice='Private party match in progress.';party.markStarted();
   for(const member of members.values())modLobbySend(member.link,'start');
   update();
  },
  send(value,target){
   if(!started||closed)throw Error('The private match has not started.');
   const links=target==null?[...members.values()].filter(member=>member.status==='Ready'):[members.get(target)];
   if(links.some(member=>member?.status!=='Ready'))throw Error('This player is not in the match.');
   for(const member of links)modLobbySend(member.link,'message',{from:'host',value});
  },
  close(){
   if(closed)return;
   closed=true;notice='Private lobby closed.';
   for(const member of members.values()){
    if(member.link.open)try{modLobbySend(member.link,'end',{reason:'The host closed the lobby.'})}catch{}
    member.link.close();
   }
   members.clear();peer.destroy();modLobbyPublish(lobby);
  }
 };
 function update(){
  const {players}=lobby.state();
  for(const member of members.values()){
   if(member.authorized&&member.link.open)try{modLobbySend(member.link,'roster',{players})}catch{member.link.close()}
  }
  modLobbyPublish(lobby);
  if(canStart()&&members.size===expected-1)lobby.start();
 }
 peer.on('connection',link=>{
  if(closed||started||members.size>=maximum-1){link.close();return}
  const id=makeInviteCode(12),member={id,name:'Party member',cosmetics:{},link,status:'Not installed',authorized:true};
  members.set(id,member);
  let expectedOffset=0,transferId;
  function detach(){
   if(!members.delete(id))return;
   if(started)update();else party.leave('A party member left before the match started.');
  }
  link.on('close',detach);
  link.on('error',()=>{link.close();detach()});
  link.on('open',()=>{
   try{modLobbySend(link,'offer',{root:root.id,mods,host,minimum,maximum,id});update()}
   catch(error){party.leave(error.message)}
  });
  modLobbyPacket(link,async packet=>{
   if(packet.kind==='decline'){party.leave('A party member declined the mod set.');return}
   if(packet.kind==='accept'&&member.status==='Not installed'){
    Object.assign(member,modLobbyPresence(packet.player));member.status='Downloading';update();return;
   }
   if(packet.kind==='chunk'&&member.status==='Downloading'){
    const file=files.get(packet.id);
    if(!file||!Number.isSafeInteger(packet.offset)||packet.offset<0||packet.offset>=file.size)throw Error('Invalid package download request.');
    if(transferId!==packet.id){
     if(packet.offset!==0||transferId&&expectedOffset<files.get(transferId).size)throw Error('Invalid package transfer order.');
     transferId=packet.id;expectedOffset=0;
    }
    if(packet.offset!==expectedOffset)throw Error('Invalid package transfer offset.');
    const bytes=new Uint8Array(await file.slice(expectedOffset,expectedOffset+modLobbyChunk).arrayBuffer());
    expectedOffset+=bytes.length;
    modLobbySend(link,'data',{id:transferId,offset:packet.offset,data:modLobbyBytes(bytes)});
    return;
   }
   if(packet.kind==='ready'&&member.status==='Downloading'){
    if(!Array.isArray(packet.hashes)||packet.hashes.length!==mods.length||
     packet.hashes.some((hash,index)=>hash!==mods[index].hash))throw Error('The player has a mismatched mod set.');
    member.status='Ready';update();
    return;
   }
   if(packet.kind==='message'&&started&&member.status==='Ready'){modLobbyGamePacket(lobby,packet.value,id);return}
   throw Error('Unexpected message in the private lobby.');
  },error=>{notice=error.message;link.close();if(!started)party.leave(error.message);else detach()});
 });
 peer.on('error',()=>{if(!peer.open)lobby.close()});
 return lobby;
}
function modLobbyOffer(packet){
 const mods=packet.mods,ids=new Set();
 if(!Array.isArray(mods)||!mods.length||mods.length>modLobbyMaxPacks||
 !/^[A-Z0-9]{12}$/.test(packet.id)||!Number.isInteger(packet.minimum)||!Number.isInteger(packet.maximum)||
 packet.minimum<1||packet.maximum>16||packet.minimum>packet.maximum)throw Error('Invalid private lobby offer.');
 for(const item of mods){
  if(!item||typeof item.id!=='string'||item.id.length>96||!conversionFormat.id.test(item.id)||ids.has(item.id)||!modLobbyHash.test(item.hash)||
     !Number.isSafeInteger(item.bytes)||item.bytes<1||item.bytes>modPackages.maxBytes||typeof item.name!=='string'||item.name.length>160||
     typeof item.author!=='string'||item.author.length>160||typeof item.version!=='string'||item.version.length>48||
     !Array.isArray(item.permissions)||item.permissions.length>80||item.permissions.some(value=>typeof value!=='string'||value.length>300)){
   throw Error('Invalid mod details in this invite.');
  }
  ids.add(item.id);
 }
 if(mods.reduce((total,item)=>total+item.bytes,0)>modPackages.maxBytes)throw Error('The lobby mod set exceeds the download limit.');
 if(packet.root!==mods.at(-1).id)throw Error('This invite has an invalid root mod.');
 return mods;
}
function checkModLobbyPackage(pack,item){
 conversionFormat.validate(pack);
 const resolved=modPackages.resolveContent(pack,conversionFormat.sections);
 if(conversionFormat.hasStormfront(resolved))StormfrontData.applyPacks([resolved]);
 if(pack.version!==4||!pack.hashes||pack.id!==item.id||pack.packageHash!==item.hash||
  pack.name!==item.name||(pack.author||'')!==item.author||(pack.modVersion||'1.0.0')!==item.version||
  JSON.stringify(modPermissions(pack).sort())!==JSON.stringify(item.permissions.slice().sort()))
  throw Error('Package metadata or permissions did not match the offer for '+item.name+'.');
 return modPackages.verify(pack);
}
async function joinModHost(party,snapshot,ui){
 const peer=party.peer,link=peer.connect(),cancelInstall=new AbortController();
 let timer,offer,mods,download,selected,started=false,closed=false,id,players=[],notice='Preparing the party match…';
 const fail=reason=>{
  if(closed)return;
  closed=true;notice=reason;clearTimeout(timer);cancelInstall.abort();link.close();peer.destroy();
  modLobbyPublish(lobby);ui.failure(reason);
 };
 const lobby={
  role:'guest',render:ui.render,
  state:()=>({role:'guest',started,closed,id,players,notice,
   mods:mods?.map(({id:packId,name,version,hash})=>({id:packId,name,version,hash}))||[]}),
  send(value,target){
   if(!started||closed)throw Error('The private match has not started.');
   if(target!=null&&target!=='host')throw Error('Guests send match messages to the host.');
   modLobbySend(link,'message',{value});
  },
  close(){
   if(link.open&&!started)try{modLobbySend(link,'decline')}catch{}
   fail('Left the private lobby.');
  }
 };
 function request(chunk){
  modLobbySend(link,'chunk',{id:chunk.item.id,offset:chunk.offset});
  clearTimeout(timer);
  timer=setTimeout(()=>fail('The mod download timed out.'),20000);
 }
 async function next(){
  // Once all files are verified, check the dependency graph before storing anything.
  if(download.index===mods.length){
   const set=download.set,lookup=new Map(set.map(pack=>[pack.id,pack]));
   const ordered=await modPackages.order(set.at(-1),id=>lookup.get(id),conversionFormat.validate);
   if(ordered.length!==set.length||ordered.some((pack,index)=>pack.id!==set[index].id))throw Error('The lobby sent an incomplete or mismatched mod set.');
   if(!set.at(-1).multiplayer?.supported)throw Error('The lobby mod does not support private play.');
   const combined=mergeModSet(set);
   if(conversionFormat.hasStormfront(combined))StormfrontData.applyPacks([combined]);
   if(closed)return;
   await modDatabase.putSet(download.staged,cancelInstall.signal);
   if(closed)return;
   selected=set;
   notice='Ready. Waiting for the host to start.';
   modLobbySend(link,'ready',{hashes:mods.map(item=>item.hash)});modLobbyPublish(lobby);
   return;
  }
  const item=mods[download.index];
  const cached=download.cached.get(item.id);
  if(cached){download.set.push(cached);download.index++;await next();return}
  download.current={item,offset:0,parts:[]};request(download.current);
 }
 modLobbyPacket(link,async packet=>{
  if(closed)return;
  if(packet.kind==='offer'&&!offer){
   mods=modLobbyOffer(packet);offer=packet;id=packet.id;clearTimeout(timer);
   const cached=new Map(),replacements=new Set();
   for(const item of mods){
    const installed=await modDatabase.read(item.id);
    if(installed){
     try{await checkModLobbyPackage(installed,item);cached.set(item.id,installed)}
     catch{replacements.add(item.id)}
    }
   }
   if(closed)return;
   notice='Your party is starting a private mod match.';
   const accept=async share=>{
    if(closed||download)return;
    try{
     download={index:0,cached,staged:[],set:[]};
     modLobbySend(link,'accept',{player:modLobbyPlayer(snapshot,share)});
     notice=cached.size===mods.length?'Checking installed packs…':'Downloading mods…';
     ui.progress(notice);await next();
    }catch(error){fail(error.message)}
   };
   if(cached.size===mods.length)await accept(false);
   else ui.offer(mods,cached,replacements,notice,accept,()=>lobby.close());
   return;
  }
  if(packet.kind==='data'&&download?.current){
   const chunk=download.current;
   const expected=Math.min(modLobbyChunk,chunk.item.bytes-chunk.offset);
   if(packet.id!==chunk.item.id||packet.offset!==chunk.offset||typeof packet.data!=='string'||
      packet.data.length!==Math.ceil(expected/3)*4)throw Error('Invalid chunk in the mod download.');
   const bytes=Uint8Array.from(atob(packet.data),char=>char.charCodeAt(0));
   if(bytes.length!==expected)throw Error('Incorrect chunk size in the mod download.');
   chunk.parts.push(bytes);chunk.offset+=bytes.length;
   ui.progress('Downloading '+chunk.item.name+' · '+modLobbySize(chunk.offset)+' / '+modLobbySize(chunk.item.bytes));
   if(chunk.offset<chunk.item.bytes){setTimeout(()=>{if(!closed)request(chunk)},85);return}
   clearTimeout(timer);
   const pack=await modPackages.read(new Blob(chunk.parts));
   await checkModLobbyPackage(pack,chunk.item);
   if(closed)return;
   download.staged.push(pack);download.set.push(pack);
   download.current=null;download.index++;await next();return;
  }
  if(packet.kind==='roster'){
   if(!Array.isArray(packet.players)||packet.players.length>16)throw Error('Invalid private lobby roster.');
   players=packet.players.map(player=>{
    if(typeof player.id!=='string'||!['Connecting','Not installed','Downloading','Ready'].includes(player.status))throw Error('Invalid lobby player.');
    return {id:player.id,...modLobbyPresence(player),status:player.status};
   });
   modLobbyPublish(lobby);return;
  }
  if(packet.kind==='start'&&selected){
   if(started)return;
   started=true;notice='Private match in progress.';modLobbyPublish(lobby);
   ui.start(selected,lobby);return;
  }
  if(packet.kind==='end'){fail(typeof packet.reason==='string'?packet.reason:'The host closed the lobby.');return}
  if(packet.kind==='message'&&started){modLobbyGamePacket(lobby,packet.value,'host');return}
  throw Error('Unexpected party match message ('+packet.kind+').');
 },error=>fail(error.message));
 timer=setTimeout(()=>fail('The party match did not open. Return to the party and try again.'),30000);
 peer.on('error',()=>fail('Could not connect to the private mod lobby.'));
 link.on('error',()=>fail('The private lobby connection failed.'));
 link.on('close',()=>fail(started?'The host left the private match.':'The host closed the private lobby.'));
 return lobby;
}

function bindModLobbyUI(){
 const panel=document.querySelector('#mod-lobby'),status=document.querySelector('#mod-lobby-status');
 const actions=document.querySelector('#mod-lobby-actions'),offer=document.querySelector('#mod-lobby-offer');
 const roster=document.querySelector('#mod-lobby-roster');
 const trigger=document.querySelector('#mod-lobby-trigger'),share=document.querySelector('#mod-lobby-share');
 const shareRow=share.closest('label');
 const button=(label,run)=>{
  const element=document.createElement('button');element.type='button';element.textContent=label;element.onclick=run;return element;
 };
 const show=()=>{if(!panel.open)panel.showModal()};
 const banner=message=>{status.textContent=message};
 const bytes=item=>modLobbySize(item.bytes);
 let current,failed=false;
 trigger.onclick=show;
 document.querySelector('#mod-lobby-done').onclick=()=>panel.close();
 function render(state){
  if(state.notice)banner(state.notice);
  roster.replaceChildren();
  for(const player of state.players){
   const row=document.createElement('li'),text=document.createElement('span');
   text.textContent=player.name+' · '+player.status;row.append(text);
   roster.append(row);
  }
  if(state.started){trigger.hidden=true;shareRow.hidden=true;if(panel.open)panel.close()}
 }
 function updateContent(mods,cached,replacements,notice,accept,cancel){
  failed=false;show();banner(notice);offer.replaceChildren();actions.replaceChildren();
  const title=document.createElement('p');
  const missing=mods.filter(item=>!cached.has(item.id));
  title.textContent=missing.length?'Download size '+modLobbySize(missing.reduce((total,item)=>total+item.bytes,0)):'All required mods are installed.';
  offer.append(title);
  for(const item of mods){
   const details=document.createElement('details'),label=document.createElement('summary'),line=document.createElement('p'),hash=document.createElement('code');
   label.textContent=item.name+' '+item.version+(item.author?' · '+item.author:'')+
    (cached.has(item.id)?' · Installed':' · '+bytes(item)+(replacements.has(item.id)?' · Replaces your installed version':''));
   line.append('Permissions ');
   for(const [index,permission] of item.permissions.entries()){
    if(index)line.append(' · ');
    if(permission.startsWith('network:')||['raw-engine-patches','engine-hooks','unsafe-balance','shaders','profile:import'].includes(permission)){
     const highlighted=document.createElement('strong');highlighted.textContent=permission;line.append(highlighted);
    }else line.append(permission);
   }
   hash.textContent=item.hash;
   details.append(label,line,hash);offer.append(details);
  }
  shareRow.hidden=false;
  const approve=button(missing.length?'Download and Join':'Join',()=>{
   approve.disabled=true;shareRow.hidden=true;accept(share.checked);
  });
  actions.append(approve,button('Cancel',cancel));
 }
 return {
  render,
  async host(set,snapshot,party){
   trigger.hidden=false;show();banner('Preparing the party match…');
   actions.replaceChildren(button('Return to party',()=>party.leave('The leader cancelled the mod match.')));
   try{
    current=await createModHost(set,snapshot,party,render);
    modLobby=current;current.bridge=modLobbyBridge;
    shareRow.hidden=false;share.checked=false;share.onchange=()=>current.setAppearance(share.checked);
    const names=document.createElement('p');
    names.textContent=set.map(pack=>pack.name+' '+(pack.modVersion||'1.0.0')).join(' · ');offer.append(names);
    banner('Waiting for every party member to be ready.');modLobbyPublish(current);party.announce();
   }catch(error){party.leave(error.message)}
  },
  async join(party,snapshot){
   show();trigger.hidden=false;banner('Preparing the party match…');
   actions.replaceChildren(button('Return to party',()=>party.leave()));
   try{
    current=await joinModHost(party,snapshot,{
     render,offer:updateContent,progress:banner,
     failure(reason){
      failed=true;party.leave(reason);
     },
     start(set,lobby){
      if(failed)return;
      actions.replaceChildren(button('Return to party',()=>party.leave()));
      offer.replaceChildren();panel.close();openConversion({set,snapshot,party});
     }
    });
    modLobby=current;
   }catch(error){banner(error.message)}
  }
 };
}
let modLobbyBridge=null;
const modBudgetLimits={entities:1000,triangles:2000000,drawCalls:2000,textureMemoryMB:512,audioMemoryMB:128,scriptTimeMs:17};
const modBudgetLabels={entities:'Entities',triangles:'Triangles per frame',drawCalls:'Draw calls per frame',
 textureMemoryMB:'Textures (MiB)',audioMemoryMB:'Audio (MiB)',scriptTimeMs:'Frame script time (ms)'};
function bindModBudget(){
 const details=document.querySelector('#conversion-budget'),form=document.querySelector('#mod-budget-form');
 const entries=document.querySelector('#mod-budget-fields'),status=document.querySelector('#mod-budget-status');
 const storageKey='sd-mod-performance-caps';
 let saved;
 try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{saved={}}
 const values=input=>Object.fromEntries(Object.entries(modBudgetLimits).flatMap(([key,max])=>
  Number.isSafeInteger(input?.[key])&&input[key]>=1&&input[key]<=max?[[key,input[key]]]:[]));
 const caps=values(saved);
 if(!details.hidden)return caps;
 details.hidden=false;
 for(const [key,maximum] of Object.entries(modBudgetLimits)){
  const label=document.createElement('label'),field=document.createElement('input');
  label.textContent=modBudgetLabels[key];field.name=key;field.type='number';field.min='1';field.max=String(maximum);
  field.placeholder=String(maximum);field.value=caps[key]??'';label.append(field);entries.append(label);
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const custom=values(Object.fromEntries(Array.from(new FormData(form),([key,value])=>[key,Number(value)])));
  try{localStorage.setItem(storageKey,JSON.stringify(custom));status.textContent='Saved. Applies the next time you enable or join a mod.'}
  catch{status.textContent='Could not save your performance caps.'}
 };
 return caps;
}

function receivePartyFrame(port,details){
 const events=new RelayEvents(),links=new Map();
 function endpoint(id){
  const ownEvents=new RelayEvents(),link={
   peer:id,open:true,
   on(name,fn){ownEvents.on(name,fn);return link},
   send(raw){if(link.open)port.postMessage({action:'send',id,raw})},
   close(){if(link.open){port.postMessage({action:'close',id});dispatch('close')}}
  };
  function dispatch(action,raw){
   if(!link.open)return;
   if(action==='close'){link.open=false;links.delete(id)}
   ownEvents.emit(action,raw);
  }
  links.set(id,{link,dispatch});
  return link;
 }
 port.onmessage=({data})=>{
  if(data.action==='connection'){events.emit('connection',endpoint(data.id));return}
  if(data.action==='error'&&data.id===undefined){events.emit('error');return}
  links.get(data.id)?.dispatch(data.action,data.raw);
 };
 const peer={
  on(name,fn){events.on(name,fn);return peer},
  connect(){const link=endpoint('host');port.postMessage({action:'connect'});return link},
  destroy(){port.postMessage({action:'destroy'})}
 };
 return {...details,peer,markStarted:()=>port.postMessage({action:'started'}),
  announce:()=>port.postMessage({action:'announce'}),leave:message=>port.postMessage({action:'leave',message})};
}

function sendPartyFrame(session,details){
 const frame=session.frame,origin=location.protocol==='file:'?'null':location.origin;
 function listen(event){
  if(event.source!==frame.contentWindow||event.origin!==origin||event.data?.type!=='sd-party-mod-ready'||
     partyModLaunch!==session)return;
  window.removeEventListener('message',listen);
  const {peer,...metadata}=details,{markStarted,announce,leave,...data}=metadata;
  const {port1,port2}=new MessageChannel(),links=new Map();
  let serial=0;
  const attach=(link,id)=>{
   links.set(id,link);
   for(const action of ['open','data','close','error'])link.on(action,raw=>{
    if(action==='close')links.delete(id);
    port1.postMessage({action,id,raw:action==='data'?raw:undefined});
   });
  };
  session.releaseFrameBridge=()=>port1.close();
  peer.on('connection',link=>{
   const id=String(++serial);
   port1.postMessage({action:'connection',id});attach(link,id);
  });
  port1.onmessage=({data:value})=>{
   if(partyModLaunch!==session||!value)return;
   if(value.action==='connect'&&!session.host&&!links.has('host'))attach(peer.connect(),'host');
   else if(value.action==='send'&&typeof value.raw==='string'&&value.raw.length<=48000)links.get(value.id)?.send(value.raw);
   else if(value.action==='close')links.get(value.id)?.close();
   else if(value.action==='destroy')peer.destroy();
   else if(value.action==='started'&&session.host)markStarted();
   else if(value.action==='announce'&&session.host)announce();
   else if(value.action==='leave')leave(typeof value.message==='string'?value.message.slice(0,300):undefined);
  };
  frame.contentWindow.postMessage({type:'sd-party-mod-start',details:data},origin==='null'?'*':origin,[port2]);
 }
 window.addEventListener('message',listen);
 session.releaseFrameBridge=()=>window.removeEventListener('message',listen);
}

async function openConversion(options={}){
 const status=document.querySelector('#conversion-status');
 const frame=document.querySelector('#conversion-frame');
 try{
  const hash=location.hash.slice(1),params=new URLSearchParams(location.search);
  const local=hash==='local';
  if(local&&parent===window)throw Error('This mod session has ended.');
  if(local&&!options.set){
   const origin=location.protocol==='file:'?'null':location.origin;
   const receive=event=>{
    if(event.source!==parent||event.origin!==origin||event.data?.type!=='sd-local-mod-start')return;
    removeEventListener('message',receive);
    openConversion(event.data);
   };
   addEventListener('message',receive);
   parent.postMessage({type:'sd-local-mod-ready'},origin==='null'?'*':origin);
   return;
  }
  let {party,snapshot}=options;
  if(hash==='party'&&!party){
   if(parent===window)throw Error('This party match has ended.');
   if(location.protocol!=='file:'){
    try{party=parent.SDPartyMods?.get(window)}catch{}
   }
   if(!party){
    const origin=location.protocol==='file:'?'null':location.origin;
    const receive=event=>{
     if(event.source!==parent||event.origin!==origin||event.data?.type!=='sd-party-mod-start'||event.ports.length!==1)return;
     removeEventListener('message',receive);
     openConversion({party:receivePartyFrame(event.ports[0],event.data.details)});
    };
    addEventListener('message',receive);
    parent.postMessage({type:'sd-party-mod-ready'},origin==='null'?'*':origin);
    return;
   }
  }
  if(party&&!snapshot)snapshot=structuredClone(party.snapshot);
  if(!snapshot)try{
   const ticket=JSON.parse(sessionStorage.getItem(modProfileKey)||'null');
   if(ticket?.id===hash)snapshot=ticket.snapshot;
  }catch{}
  if(party&&!party.host&&!options.set){
   status.hidden=true;bindModLobbyUI().join(party,snapshot);return;
  }
  const id=options.set?.at(-1).id||party?.set?.at(-1).id||hash;
  if(!conversionFormat.id.test(id))throw Error('Enable a pack from Mods.');
  const partySet=options.set||(party?.set?structuredClone(party.set):null);
  const stored=partySet?.at(-1)||await modDatabase.read(id);
  if(!stored)throw Error('This mod is no longer installed.');
  if(stored.version>1)conversionFormat.validate(stored);
  const set=partySet||(stored.version===4?await modPackages.order(stored,modDatabase.read,conversionFormat.validate):[stored]);
  const pack=mergeModSet(set);
  const warnings=[];
  for(const item of set){
   if(!item.engineVersion)continue;
   try{
    if(!modPackages.matches('4.0.0',item.engineVersion))warnings.push(item.name+' targets engine '+item.engineVersion+'.');
   }catch(error){warnings.push(error.message)}
  }
  const hasStormfront=conversionFormat.hasStormfront(pack);
  if(hasStormfront)StormfrontData.applyPacks([pack]);
  const stormfront=params.get('stormfront')==='1'&&hasStormfront||hasStormfront&&
   !pack.entry&&!conversionFormat.includesEngine(pack)&&!conversionFormat.hasNative(pack);
  if(pack.launch&&(stormfront||pack.entry||pack.engine?.page))throw Error('launch needs the stock Spartan Drill page.');
  const engine=pack.version<4&&pack.entry&&!conversionFormat.hasEngine(pack)&&!stormfront?null:await prepareEngine(pack,status,stormfront);
  const budgetCaps=pack.version>=4?bindModBudget():{};
  const origins=conversionFormat.connections(pack.version===4?modPackages.declaredOrigins(pack):pack.connections);
  const permissions=modPermissions(pack);
  const dependencies=engine?engineDependencies:[];
  const policy=[
   "default-src 'none'","script-src 'unsafe-inline' 'unsafe-eval' blob: data: "+dependencies.join(' '),
   "style-src 'unsafe-inline' blob: data:","img-src blob: data:","media-src blob: data:",
   "font-src blob: data:","worker-src blob: data:","frame-src blob: data:",
   "connect-src "+["blob:","data:",...origins].join(' '),"base-uri 'none'","form-action 'none'"
  ].join('; ');
  document.title=pack.name+' · Spartan Drill Mods';
  document.querySelector('#conversion-bar').hidden=!params.has('modDebug');
  document.querySelector('#conversion-name').textContent=set.map(item=>item.name).join(' + ');
  document.querySelector('#conversion-warning').textContent=warnings.join(' ');
  document.querySelector('#conversion-permissions').textContent=permissions.join(' · ');
  frame.title=pack.name;
  const exit=document.querySelector('#conversion-exit');
  const leave=()=>{
   if(party)party.leave();
   else if(local)parent.postMessage({type:'sd-local-mod-exit'},location.protocol==='file:'?'*':location.origin);
   else location.assign(exit.href);
  };
  exit.onclick=event=>{event.preventDefault();leave()};
  const partyButton=document.querySelector('#conversion-party');
  const canOpenParty=local&&stored.multiplayer?.supported===true;
  const openParty=()=>{
   modLobbyBridge?.('open-party');
   parent.postMessage({type:'sd-local-mod-party'},location.protocol==='file:'?'*':location.origin);
  };
  partyButton.hidden=!canOpenParty||stored.multiplayer.customPartyUI===true;
  partyButton.onclick=openParty;
  let playRequest=0;
  const pendingPartyPlay=new Map();
  if(canOpenParty){
   addEventListener('message',event=>{
    if(event.source!==parent||event.origin!==(location.protocol==='file:'?'null':location.origin)||
       event.data?.type!=='sd-local-mod-play-result')return;
    pendingPartyPlay.get(event.data.request)?.(event.data.result);
   });
  }
  function playParty(){
   if(party)return Promise.resolve('starting');
   if(!canOpenParty)return Promise.resolve('solo');
   return new Promise((resolve,reject)=>{
    const request=++playRequest;
    const timer=setTimeout(()=>{
     pendingPartyPlay.delete(request);
     reject(Error('Spartan Drill did not respond to the Play request.'));
    },8000);
    pendingPartyPlay.set(request,result=>{
     clearTimeout(timer);pendingPartyPlay.delete(request);resolve(result);
    });
    parent.postMessage({type:'sd-local-mod-play',request},location.protocol==='file:'?'*':location.origin);
   });
  }
  if(party){
   if(party.host&&!options.set)await bindModLobbyUI().host(set,snapshot,party);
  }
  function ready(event){
   if(event.source!==frame.contentWindow||event.origin!=='null'||event.data?.type!=='sd-conversion-ready')return;
   removeEventListener('message',ready);
   const channel=new MessageChannel();
   let saving=false,imported=false;
   // The guest cannot address stock storage or another mod's saves through this port.
   channel.port1.onmessage=async({data})=>{
    if(data?.type==='budget-warning'){
     const {key,usage}=data.value||{};
     if(Object.hasOwn(modBudgetLabels,key)&&Number.isFinite(usage)&&usage>=0){
      document.querySelector('#mod-budget-status').textContent=modBudgetLabels[key]+' exceeded ('+usage+').';
     }
     return;
    }
    if(!data||!Number.isSafeInteger(data.id))return;
    const {id:request,type,value,key}=data;
    if(type==='lobby-send'){
     try{
      if(!modLobby)throw Error('Create or join a private lobby first.');
      modLobby.send(value,key);
      channel.port1.postMessage({id:request});
     }catch(error){channel.port1.postMessage({id:request,error:error.message})}
     return;
    }
    if(type==='exit'){leave();return}
    if(type==='open-party'){
     if(canOpenParty)openParty();
     channel.port1.postMessage({id:request,value:canOpenParty});
     return;
    }
    if(type==='lobby-play'){
     try{channel.port1.postMessage({id:request,value:await playParty()})}
     catch(error){channel.port1.postMessage({id:request,error:error.message})}
     return;
    }
    if(type==='stormfront'&&hasStormfront&&!stormfront){
     const url=new URL(location.href);url.searchParams.set('stormfront','1');location.replace(url);return;
    }
    if(!['load','save','clear','import-profile'].includes(type))return;
    if(saving){channel.port1.postMessage({id:request,error:'Wait for the previous mod save operation.'});return}
    saving=true;
    try{
     let result;
     if(type==='import-profile'){
      const allowed=['name','levelBadge','owned','equipped','loadouts','unlocked','settings'];
      if(imported||!permissions.includes('profile:import')||!snapshot||!Array.isArray(value)||
       value.some(field=>!allowed.includes(field))||!value.length)throw Error('This profile import is unavailable.');
      const fields=[...new Set(value)];
      if(!confirm(pack.name+' wants to copy these profile fields into this mod: '+fields.join(', ')+'. Allow once?'))
       throw Error('The player declined profile import.');
      result=Object.fromEntries(fields.map(field=>[field,snapshot.profile[field]]));
      imported=true;
     }else{
      if(key!==undefined&&(!Array.isArray(key)||key.length!==2||!['mod','player','match'].includes(key[0])||
       typeof key[1]!=='string'||!key[1].length||key[1].length>200))throw Error('Invalid mod save scope.');
      const scopedKey=key===undefined?id:[id,...key];
      result=type==='load'?await modDatabase.load(scopedKey):type==='save'?await modDatabase.save(scopedKey,value):await modDatabase.clear(scopedKey);
      if(type!=='load')result=undefined;
     }
     channel.port1.postMessage({id:request,value:result});
    }catch(error){channel.port1.postMessage({id:request,error:error.message||'Mod save failed.'})}
    finally{saving=false}
   };
   modLobbyBridge=(event,value)=>channel.port1.postMessage({event,value});
   if(modLobby)modLobby.bridge=modLobbyBridge;
   addEventListener('pagehide',()=>{modLobby?.close();channel.port1.close();modLobbyBridge=null},{once:true});
   addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
   const {files,...manifest}=pack;
   frame.contentWindow.postMessage({type:'sd-conversion-start',pack:engine?manifest:{...manifest,files},policy,engine,snapshot,origins,budgetCaps,
    partyPlay:!local||options.partyPlay===true,lobby:modLobby?.state()||null},'*',[channel.port2]);
   status.hidden=true;
  }
  addEventListener('message',ready);
  frame.srcdoc='<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">'+
   '<meta http-equiv="Content-Security-Policy" content="'+policy+'"><body><script>('+conversionGuest.toString()+')()<'+ '/script>';
 }catch(error){status.textContent=error.message}
}

if(document.querySelector('#conversion-frame'))openConversion();

;
/* Spartan Drill Mod Kit. Packs are validated data. The match runs in a fresh game instance. */
let modRules = {};
const modPlaylists=new Map();
let activeMod=null,modLobbyLoadout=null;
const modModeKey=id=>'mod-mode:'+id;
const modKit = (() => {
 const bases = ['Vehicle Arena','Scripted','Slayer','Team Deathmatch','Capture the Flag','Domination','Hardpoint','Kill Confirmed','Time Attack','Survival','Zombies','One in the Chamber','Gun Game','Objective Course'];
 const surfaces = ['brick','stucco','plank','concrete','asphalt','grass','shingle','tile','metal','sand','rust','cobble','glass','glow'];
 const weaponBases = ['AR','SMG','BR','SG','MG','MP','VA','BP','KTS','RD','HC','HCA','AN','OH','SW','LT','PD','MVR','TRB','TUR','VMP','CT','CY','SN','RG','RL','TEA'];
 const id = {type:'string',pattern:'^[a-z][a-z0-9-]{0,31}$'};
 const text = maxLength => ({type:'string',minLength:1,maxLength,pattern:'^[^\\u0000-\\u001f]+$'});
 const num = (minimum,maximum,type='number') => ({type,minimum,maximum});
 const int = (a,b) => num(a,b,'integer');
 const choice = (...values) => ({enum:values});
 const obj = (properties,required=[]) => ({type:'object',additionalProperties:false,required,properties});
 const arr = (items,minItems,maxItems) => ({type:'array',items,minItems,maxItems});
 const tuple = (...prefixItems) => ({type:'array',prefixItems,minItems:prefixItems.length,maxItems:prefixItems.length});
 const color = {type:'string',pattern:'^#[0-9a-fA-F]{6}$'};
 const at = tuple(num(-96,96),num(-96,96));
 const xyz = tuple(num(-3,3),num(-3,3),num(-3,3));
 const named = {id,name:{...text(60),pattern:"^[^<>&\"'\\u0000-\\u001f]+$"},description:text(240)};
 const weapon = {type:'string',pattern:'^(?:@[a-z][a-z0-9-]{0,31}|[A-Z][A-Z0-9]{0,11})$'};
 const prop = {
  at, size:tuple(num(.1,80),num(.1,36),num(.1,80)), elevation:num(0,32), color,
  material:choice(...surfaces)
 };
 const asset=text(160),patchAt=tuple(num(-512,512),num(-512,512));
 const region={at:patchAt,radius:num(.1,512)};
 const roomId=int(0,255);
 const mapModes=arr(choice(...bases),1,bases.length);
 const mapFormat=(position)=>({
  spawns:arr(position,1,96),blueSpawns:arr(position,1,48),redSpawns:arr(position,1,48),
  zombieSpawns:arr(obj({at:position,room:roomId},['at']),1,256),
  rooms:arr(obj({id:roomId,name:text(40),open:{type:'boolean'}},['id']),1,256),
  doors:arr(obj({at:position,name:text(40),size:tuple(num(.5,8),num(.5,8)),cost:int(0,25000),rooms:tuple(roomId,roomId),
   material:choice('wood','stone','iron','glass','airlock'),approach:position},['at','name','size','cost','rooms']),0,96),
  stations:arr(obj({at:position,kind:choice('rev','vit','quick','dbl','stam','mule','crypt','pap','box','wall','ammo'),
   facing:choice('N','S','E','W'),weapon,cost:int(0,25000)},['at','kind']),0,128)
 });
 const mapType={kind:choice('arena','zombies'),zm:{type:'boolean'},modes:mapModes};
 const mapTexture={file:asset,tileSize:num(.08,120),roughness:num(0,1),metalness:num(0,1)};
 const vehicleStats=obj({
  size:tuple(num(.5,12),num(.5,12),num(.5,12)),topSpeed:num(1,80),acceleration:num(1,80),
  reverseSpeed:num(1,35),steering:num(.1,8),traction:num(.15,20),brake:num(1,80),
  mass:num(.1,20),restitution:num(0,1),knockback:num(0,3),radius:num(.25,6)
 });
 const modifierStats=obj(Object.fromEntries(Object.entries(vehicleStats.properties).filter(([key])=>key!=='size')));
 const schema = {
  $schema:'https://json-schema.org/draft/2020-12/schema',title:'Spartan Drill .sdmod v1',
  ...obj({
   format:choice('spartan-drill-mod'),version:choice(1),...named,author:text(60),
   weapons:arr(obj({
    ...named,base:choice(...weaponBases),damage:num(1,300),rpm:int(20,1800),magazine:int(1,150),
    reserves:int(0,30),reloadSeconds:num(.2,12),spread:num(0,.25),recoil:num(0,16),
    pellets:int(1,16),automatic:{type:'boolean'},explosion:obj({radius:num(.5,18),damage:num(1,300)},['radius','damage']),
    color,model:obj({
     parts:arr(obj({shape:choice('box','cylinder','sphere','cone'),at:xyz,size:tuple(num(.005,2),num(.005,2),num(.005,2)),rotation:tuple(num(-6.3,6.3),num(-6.3,6.3),num(-6.3,6.3)),color,magazine:{type:'boolean'}},['shape','at','size','color']),1,96),
     grip:xyz,foregrip:xyz,muzzle:xyz
    },['parts','grip','foregrip','muzzle'])
   },['id','name','base']),0,16),
   maps:arr(obj({
    ...named,...mapType,extends:text(60),halfSize:int(14,96),sky:color,ground:color,wall:color,
    surface:choice(...surfaces.slice(0,-2)),night:{type:'boolean'},
    lighting:obj({sunColor:color,ambientColor:color,sunIntensity:num(0,8),ambientIntensity:num(0,8),
     fogNear:num(0,250),fogFar:num(1,500),fogColor:color}),
    platform:obj({halfSize:tuple(num(5,75),num(5,75)),drop:num(8,60),depth:num(.5,10)},['halfSize','drop']),
    ramps:arr(obj({at,size:tuple(num(1,40),num(2,60)),rise:num(.2,12),
     risesToward:choice('north','south','east','west'),color},['at','size','rise','risesToward','color']),0,32),
    boxes:arr(obj(prop,['at','size','color']),0,1600),
    props:arr(obj({...prop,shape:choice('box','cylinder','sphere','cone')},['at','size','color']),0,700),
    lights:arr(obj({at,height:num(.5,30),color,intensity:num(.1,5),radius:num(2,36)},['at','height','color','intensity','radius']),0,8),
    flags:tuple(at,at),zones:tuple(at,at),...mapFormat(patchAt)
   },['id','name']),0,32),
   mapPatches:arr(obj({
    map:text(60),...mapType,...mapFormat(patchAt),sky:color,ground:color,wall:color,surface:choice(...surfaces.slice(0,-2)),
    groundTexture:obj(mapTexture,['file']),
    textures:arr(obj({...mapTexture,surface:choice(...surfaces,'flat','foliage','glassL'),...region},['surface','file']),0,48),
    removeBoxes:arr(obj(region,['at','radius']),0,80),removeProps:arr(obj(region,['at','radius']),0,80),
    replaceBoxes:{type:'boolean'},replaceProps:{type:'boolean'},
    boxes:arr(obj({...prop,at:patchAt},['at','size','color']),0,1600),
    props:arr(obj({...prop,at:patchAt,shape:choice('box','cylinder','sphere','cone')},['at','size','color']),0,700),
    models:arr(obj({
     file:asset,at:patchAt,elevation:num(-16,72),scale:num(.01,48),rotation:num(-360,360),
     color,texture:asset
    },['file','at']),0,48)
   },['map']),0,48),
   playlists:arr(obj({
    ...named,base:choice(...bases),map:text(60),primary:weapon,secondary:weapon,
    vehicle:obj({body:choice('kart','sports-car','truck','bike'),color,camoFrom:choice('primary','secondary'),stats:vehicleStats}),
    rounds:obj({
     maps:arr(text(60),1,8),modifiers:arr(obj({name:text(60),description:text(120),stats:modifierStats},['name','stats']),1,16),
     requireKnockOff:{type:'boolean'},readySeconds:num(0,30),betweenSeconds:num(.25,30),roundSeconds:int(5,3600)
    }),
    scriptMode:id,
    botWeapons:arr(weapon,1,16),weaponLadder:arr(weapon,1,32),bots:int(0,12),scoreLimit:int(1,999),timeSeconds:int(5,3600),
    waveLimit:int(1,100),health:int(1,500),shield:int(0,300),startPoints:int(0,50000),
    infiniteAmmo:{type:'boolean'},
    deathLimit:int(1,50),
    objectives:arr(obj({
     name:text(70),kind:choice('reach','hold','interact','eliminate'),at,radius:num(1.25,14),
     seconds:num(.5,120),count:int(1,100),reward:choice('heal','refill','none')
    },['name','kind']),1,20)
   },['id','name','base','map']),0,24)
  },['format','version','id','name','playlists'])
 };
 const example = {
  format:'spartan-drill-mod',version:1,id:'signal-yard',name:'Signal Yard',author:'Spartan Drill',
  description:'A rain-dark relay station with a custom carbine and three ways to play.',
  weapons:[{id:'relay-carbine',name:'Relay Carbine',base:'MVR',damage:38,rpm:560,magazine:28,reloadSeconds:2,
   color:'#7598a8',model:{grip:[0,-.08,-.08],foregrip:[0,-.08,.38],muzzle:[0,.02,.73],parts:[
    {shape:'box',at:[0,0,.05],size:[.095,.12,.43],color:'#7598a8'},
    {shape:'box',at:[0,.01,.39],size:[.106,.092,.31],color:'#344656'},
    {shape:'cylinder',at:[0,.02,.62],size:[.045,.22,.045],rotation:[1.571,0,0],color:'#263745'},
    {shape:'box',at:[0,.025,.71],size:[.065,.056,.055],color:'#263745'},
    {shape:'box',at:[0,-.13,.12],size:[.069,.18,.1],rotation:[-.19,0,0],color:'#263745',magazine:true},
    {shape:'box',at:[0,-.09,-.09],size:[.055,.13,.075],rotation:[.28,0,0],color:'#23303b'},
    {shape:'box',at:[0,-.015,-.27],size:[.07,.1,.23],color:'#344656'},
    {shape:'box',at:[0,.086,-.11],size:[.048,.038,.035],color:'#263745'},
    {shape:'box',at:[0,.083,.48],size:[.032,.039,.035],color:'#e0aa68'}
   ]}}],
  maps:[{id:'yard',name:'Signal Yard',kind:'arena',halfSize:24,sky:'#586c85',ground:'#61707a',wall:'#566272',surface:'concrete',
   boxes:[
    {at:[0,0],size:[6,4,7],color:'#718092',material:'metal'},
    {at:[-10,-7],size:[6,2.6,2],color:'#a67752',material:'metal'},
    {at:[10,7],size:[6,2.6,2],color:'#a67752',material:'metal'},
    {at:[-9,9],size:[3,1.5,4],color:'#778b93',material:'concrete'},
    {at:[9,-9],size:[3,1.5,4],color:'#778b93',material:'concrete'},
    {at:[0,12],size:[5,2.3,1],color:'#647479',material:'metal'},
    {at:[0,-12],size:[5,2.3,1],color:'#647479',material:'metal'}
   ],props:[{at:[0,0],size:[.55,6,.55],elevation:4,color:'#374e60',shape:'cylinder'},
    {at:[0,0],size:[.95,.35,.95],elevation:10,color:'#f3b462',shape:'sphere',material:'glow'}],
   blueSpawns:[[-17,-7],[-16,5]],redSpawns:[[17,7],[16,-5]],zones:[[-12,0],[0,6],[12,0]]}],
  playlists:[
   {id:'relay-rush',name:'Relay Rush',description:'Six bots. First to eight eliminations or the lead at 75 seconds.',base:'Slayer',map:'@yard',primary:'@relay-carbine',bots:6,scoreLimit:8,timeSeconds:75},
   {id:'relay-control',name:'Relay Control',description:'Fight for three zones with matching carbine loadouts.',base:'Domination',map:'@yard',primary:'@relay-carbine',botWeapons:['@relay-carbine'],bots:7,scoreLimit:60,timeSeconds:150},
   {id:'relay-route',name:'Relay Route',description:'Activate the terminal, then hold the extraction point.',base:'Objective Course',map:'@yard',primary:'@relay-carbine',bots:0,timeSeconds:60,
    objectives:[{name:'Activate the terminal',kind:'interact',at:[-12,0]},{name:'Hold the extraction point',kind:'hold',at:[12,0],seconds:4}]}
  ]
 };
 const fail = (path,reason) => {throw new Error(path+' — '+reason)};
 function check(value,rule,path){
  if(rule.enum){if(!rule.enum.includes(value))fail(path,'use '+rule.enum.join(', '));return}
  if(rule.type==='object'){
   if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)fail(path,'expected an object');
   for(const key of rule.required)if(!hasOwn(value,key))fail(path+'.'+key,'required field');
   for(const key of Object.keys(value)){
    if(!hasOwn(rule.properties,key))fail(path,'unknown field '+key);
    check(value[key],rule.properties[key],path+'.'+key);
   }
  }else if(rule.type==='array'){
   if(!Array.isArray(value)||value.length<rule.minItems||value.length>rule.maxItems)fail(path,'expected '+rule.minItems+'–'+rule.maxItems+' items');
   value.forEach((item,i)=>check(item,rule.prefixItems?.[i]||rule.items,path+'['+i+']'));
  }else if(rule.type==='string'){
   if(typeof value!=='string'||(rule.minLength&&value.trim().length<rule.minLength)||value.length>rule.maxLength||(rule.pattern&&!new RegExp(rule.pattern,'u').test(value)))fail(path,'invalid text or format');
  }else if(rule.type==='boolean'){
   if(typeof value!=='boolean')fail(path,'expected true or false');
  }else if(!Number.isFinite(value)||value<rule.minimum||value>rule.maximum||(rule.type==='integer'&&!Number.isInteger(value))){
   fail(path,'expected '+rule.type+' from '+rule.minimum+' to '+rule.maximum);
  }
 }
 function validateStructure(pack){
  if([2,3,4].includes(pack?.version)){
   for(const key of conversionFormat.sections){
    if(hasOwn(pack,key))check(pack[key],schema.properties[key],'mod.'+key);
   }
  }else{
   if(hasOwn(pack,'mapPatches'))fail('mod.mapPatches','requires version 2');
   check(pack,schema,'mod');
   if(!pack.playlists.length)fail('mod.playlists','version 1 needs at least one playlist');
  }
  if(pack.launch){
   const launchRule=conversionFormat.authorSchema(schema).properties.launch;
   check(pack.launch,{...launchRule,properties:{...launchRule.properties,playlist:id,buttonLabel:text(32)}},'mod.launch');
   if(!pack.playlists?.some(playlist=>playlist.id===pack.launch.playlist&&playlist.base!=='Zombies'))
    fail('mod.launch.playlist','choose an arena playlist defined by the pack');
  }
  const sections = {};
  for(const group of ['weapons','maps','playlists']){
   sections[group]=new Map();
   (pack[group]||[]).forEach((item,i)=>{
    if(sections[group].has(item.id))fail('mod.'+group+'['+i+'].id','duplicate ID '+item.id);
    sections[group].set(item.id,item);
   });
  }
  return sections;
 }
 function validate(pack){
  const sections=validateStructure(pack);
  function checkWeapon(value,path){
   if(value.startsWith('@')? !sections.weapons.has(value.slice(1)): !weaponBases.includes(value))fail(path,'unknown weapon '+value);
  }
  const patched=new Map();
  const zombiesFields=['zombieSpawns','rooms','doors','stations'];
  function effectiveMap(def,base){
   const modes=def.modes??(def.kind!==undefined||def.zm!==undefined?null:base?.modModes);
   const zm=modes?modes.includes('Zombies'):def.zm??(def.kind!==undefined?def.kind==='zombies':!!base?.zm);
   return {H:def.halfSize??base?.H,zm,modModes:modes,spawns:def.spawns??base?.modSpawns?.all??(base?.ps?[base.ps]:null),
    zs:def.zombieSpawns??base?.zs?.map(([x,z,room])=>({at:[x,z],room})),
    dr:def.doors??base?.dr?.map(door=>({rooms:[door.a,door.b]})),links:def.doors&&def.rooms?null:base?.links};
  }
  function validateMap(def,path,base){
   const map=effectiveMap(def,base),H=map.H;
   if(new Set(def.modes||[]).size!==(def.modes||[]).length)fail(path+'.modes','duplicate game mode');
   if(def.modes&&def.zm!==undefined&&def.zm!==map.zm)fail(path+'.zm','must agree with whether modes includes Zombies');
   if(!map.zm&&zombiesFields.some(field=>hasOwn(def,field)))fail(path,'Zombies fields require Zombies in modes, kind "zombies", or zm:true');
   if(map.zm&&((!base?.catalogOnly||!base.zm||def.spawns)&&!map.spawns?.length||
      (!base?.catalogOnly||!base.zm||def.zombieSpawns)&&!map.zs?.some(spawn=>!spawn.room)))
    fail(path,'Zombies maps need a player spawn and at least one zombie spawn in room 0');
   const checkPoint=(point,field,margin=2)=>{
    if(point.some(v=>Math.abs(v)>H-margin))fail(path+'.'+field,'position is outside the map');
   };
   for(const field of ['spawns','blueSpawns','redSpawns','flags','zones'])
    for(const point of def[field]||[])checkPoint(point,field);
   for(const field of ['doors','stations','zombieSpawns','lights'])
    for(const item of def[field]||[]){checkPoint(item.at,field);if(item.approach)checkPoint(item.approach,field+'.approach');}
   if(def.id)for(const field of ['boxes','props'])
    for(const item of def[field]||[])checkPoint(item.at,field,0);
   for(const point of [...(def.spawns||[]),...(def.blueSpawns||[]),...(def.redSpawns||[]),...(def.zombieSpawns||[]).map(spawn=>spawn.at)]){
    if((def.boxes||[]).some(box=>(box.elevation||0)<2&&(box.elevation||0)+box.size[1]>.32&&
       Math.abs(point[0]-box.at[0])<box.size[0]/2+.45&&Math.abs(point[1]-box.at[1])<box.size[2]/2+.45))
     fail(path,'spawn at '+point.join(', ')+' is blocked by a solid box');
   }
   const singles=new Set();
   for(const station of def.stations||[]){
    if(!['box','wall','ammo'].includes(station.kind)){
     if(singles.has(station.kind))fail(path+'.stations','duplicate '+station.kind+' station');
     singles.add(station.kind);
    }
    if(station.kind==='wall'&&!station.weapon)fail(path+'.stations','wall buys need a weapon');
    if(station.kind!=='wall'&&station.weapon)fail(path+'.stations.weapon','use with wall buys');
    if(station.cost!==undefined&&station.kind!=='wall')fail(path+'.stations.cost','only wall buys support custom prices');
    if(station.weapon)checkWeapon(station.weapon,path+'.stations.weapon');
   }
   const ids=new Set([0]),rooms=new Set([0]);
   for(const room of def.rooms||[]){
     ids.add(room.id);if(room.open)rooms.add(room.id);
   }
   if(def.rooms&&new Set(def.rooms.map(room=>room.id)).size!==def.rooms.length)fail(path+'.rooms','duplicate room ID');
   const edges=[...(map.dr||[]).map(door=>door.rooms),...(map.links||[])];
   if(def.doors?.some(door=>door.rooms[0]===door.rooms[1]))fail(path+'.doors','a door must connect distinct rooms');
   if(def.rooms&&(edges.some(edge=>edge.some(room=>!ids.has(room)))||map.zs?.some(spawn=>!ids.has(spawn.room||0))))
    fail(path+'.rooms','declare each room used by doors and zombie spawns');
   for(let i=0;i<edges.length;i++)
    for(const [a,b] of edges)if(rooms.has(a)||rooms.has(b)){rooms.add(a);rooms.add(b)}
   if(map.zm&&(def.zombieSpawns||def.doors||def.rooms)&&(!base?.catalogOnly||!base.zm||def.doors)&&
      map.zs?.some(spawn=>!rooms.has(spawn.room||0)))
    fail(path+'.zombieSpawns','each spawn room must be open or connect to room 0 through doors');
   return map;
  }
  for(const patch of pack.mapPatches||[]){
   const key=currentMapName(patch.map),path='mapPatches.'+patch.map;
   const map=hasOwn(MAPS,key)&&MAPS[key];
   if(!map||key.startsWith('@')||map.modName)fail(path,'choose a built-in map');
   if(patched.has(key))fail(path,'combine edits to this map in one patch');
   patched.set(key,validateMap(patch,path,map));
   for(const texture of patch.textures||[]){
    if(Boolean(texture.at)!==(texture.radius!==undefined))fail(path+'.textures','provide both at and radius for a local texture');
    modImageAsset(pack,texture.file,path);
   }
   if(patch.groundTexture)modImageAsset(pack,patch.groundTexture.file,path);
   const models=new Set();
   for(const model of patch.models||[]){
    if(!models.has(model.file)){modObjAsset(pack,model.file,path);models.add(model.file)}
    if(model.texture)modImageAsset(pack,model.texture,path);
   }
  }
  const customMaps=new Map();
  for(const map of sections.maps.values()){
   const path='maps.'+map.id,key=currentMapName(map.extends);
   const stock=key&&hasOwn(MAPS,key)&&MAPS[key];
   if(key&&(!stock||key.startsWith('@')||stock.modName))fail(path+'.extends','choose a built-in map ID');
   if(stock&&map.halfSize!==undefined&&map.halfSize!==stock.H)fail(path+'.halfSize','inherited maps keep the stock map bounds');
   if(!stock&&(!map.halfSize||!map.boxes||(!map.kind&&!map.modes&&map.zm===undefined)))
    fail(path,'standalone maps need halfSize, boxes, and kind, modes or zm');
   const effective=validateMap(map,path,stock);
   if(map.lighting&&(map.lighting.fogNear??30)>=(map.lighting.fogFar??110))
    fail(path+'.lighting','fogFar must be greater than fogNear');
   for(const ramp of map.ramps||[]){
    const [x,z]=ramp.at,[width,length]=ramp.size,eastWest=['east','west'].includes(ramp.risesToward);
    if(pack.version!==4||effective.zm||ramp.rise/ramp.size[1]>.55)
     fail(path+'.ramps','ramps need a v4 arena and a rise no steeper than 0.55 metres per metre');
    const bounds=map.platform?.halfSize??[effective.H,effective.H];
    if(Math.abs(x)+(eastWest?length:width)/2>bounds[0]||Math.abs(z)+(eastWest?width:length)/2>bounds[1])
     fail(path+'.ramps','keep the full ramp inside the arena floor');
   }
   if(map.platform&&(stock||pack.version!==4||effective.zm||map.platform.halfSize.some(n=>n>effective.H-4)))
    fail(path+'.platform','requires a standalone v4 arena and at least four metres beyond each edge');
   for(const [x,z] of map.platform?map.spawns||[]:[]){
    const [hx,hz]=map.platform.halfSize;
    if(Math.abs(x)>hx-2||Math.abs(z)>hz-2)fail(path+'.spawns','spawn at least two metres inside the platform');
   }
   customMaps.set(map.id,effective);
  }
  for(const game of sections.playlists.values()){
   const path='playlists.'+game.id, zombies=game.base==='Zombies';
   const key=currentMapName(game.map),custom=key.startsWith('@'),map=custom?sections.maps.get(key.slice(1)):hasOwn(MAPS,key)&&MAPS[key];
   if(!map)fail(path+'.map','unknown map '+game.map);
   const supported=custom?customMaps.get(map.id):patched.get(key)||map;
   if(!mapSupportsMode(supported,game.base))fail(path+'.map','map does not support '+game.base);
   if(game.base==='Vehicle Arena'){
    if(pack.version!==4||!custom||!map.platform||!map.spawns||map.spawns.length<2)
     fail(path,'Vehicle Arena requires a v4 arena with a platform and at least two spawns');
    if(game.rounds){
     if(game.timeSeconds!==undefined)fail(path+'.timeSeconds','use rounds.roundSeconds for a round timer');
     const rotation=game.rounds.maps||[game.map];
     if(new Set(rotation).size!==rotation.length)fail(path+'.rounds.maps','use distinct platform maps');
     for(const id of rotation){
      const entry=id.startsWith('@')&&sections.maps.get(id.slice(1));
      if(!entry?.platform||!mapSupportsMode(customMaps.get(entry.id),'Vehicle Arena')||entry.spawns?.length<2||!entry.spawns)
       fail(path+'.rounds.maps','each entry needs a native arena platform and at least two spawns');
     }
    }
    if(['primary','secondary','botWeapons','weaponLadder','health','shield','infiniteAmmo'].some(key=>hasOwn(game,key)))
     fail(path,'Vehicle Arena uses vehicles and the equipped profile for appearance');
   }else if(game.vehicle||game.rounds)fail(path,'vehicle and rounds require Vehicle Arena');
   if(game.base==='Scripted'){
    if(pack.version!==4||!game.scriptMode||!pack.scripts?.length)fail(path,'Scripted requires a v4 scriptMode and top-level scripts');
    if(game.timeSeconds!==undefined)fail(path+'.timeSeconds','use the scripted mode tick to control timing');
   }else if(game.scriptMode)fail(path+'.scriptMode','use with Scripted');
   if(game.waveLimit!==undefined&&!zombies&&game.base!=='Survival')fail(path+'.waveLimit','use with Survival or Zombies');
   if(game.scoreLimit!==undefined&&(zombies||['Survival','One in the Chamber','Time Attack','Gun Game','Objective Course'].includes(game.base)))fail(path+'.scoreLimit','use with a score-based mode');
   if(game.startPoints!==undefined&&!zombies)fail(path+'.startPoints','use with Zombies');
   if(game.base==='Objective Course'){
    if(!game.objectives)fail(path+'.objectives','an Objective Course needs at least one objective');
    for(const [index,objective] of game.objectives.entries()){
     const step=path+'.objectives['+index+']';
     if(objective.kind==='eliminate'){
      if(!objective.count||objective.at||objective.radius||objective.seconds||game.bots===0)fail(step,'eliminate needs a count and at least one bot');
     }else{
      if(!objective.at||objective.count||(objective.kind==='hold')!==(objective.seconds!==undefined))fail(step,'use a position and optional radius; hold also needs seconds');
      if(objective.at.some(v=>Math.abs(v)>(supported.H-2)))fail(step+'.at','position is outside the map');
      if(custom&&map.boxes?.some(box=>(box.elevation||0)<2&&Math.abs(objective.at[0]-box.at[0])<box.size[0]/2&&Math.abs(objective.at[1]-box.at[1])<box.size[2]/2))fail(step+'.at','position is inside a solid box');
     }
    }
   }else if(game.objectives||game.deathLimit!==undefined)fail(path,'objectives and deathLimit require Objective Course');
   if(game.weaponLadder&&game.base!=='Gun Game')fail(path+'.weaponLadder','use with Gun Game');
   if(game.base==='Gun Game'&&(game.primary||game.secondary))fail(path,'use weaponLadder to set the Gun Game loadout');
   if(game.base==='One in the Chamber'&&['primary','secondary','botWeapons','infiniteAmmo','health','shield'].some(key=>hasOwn(game,key)))fail(path,'One in the Chamber uses its own fixed weapons, health and ammo');
   if(zombies&&(game.bots!==undefined||game.botWeapons))fail(path,'Zombies uses waves instead of arena bots');
   for(const weapon of [game.primary,game.secondary,...(game.botWeapons||[]),...(game.weaponLadder||[])].filter(Boolean))checkWeapon(weapon,path+'.weapon');
  }
  return pack;
 }
 function checkMapItem(field,value,H){
  check(value,mapFormat(patchAt)[field].items,'zombies.'+field);
  if(value.at.some(coordinate=>Math.abs(coordinate)>H-2))fail('zombies.'+field,'position is outside the map');
 }
 return {schema,example,validate,validateStructure,checkMapItem};
})();

function modWeaponKey(id){
 return id?.startsWith('@')?'mod:'+id.slice(1):id;
}
function modColor(value){
 return parseInt(value.slice(1),16);
}
function installModWeapons(weapons){
 const geometries={box:new THREE.BoxGeometry(1,1,1),cylinder:new THREE.CylinderGeometry(.5,.5,1,16),
  sphere:new THREE.SphereGeometry(.5,16,10),cone:new THREE.ConeGeometry(.5,1,16)};
 for(const def of weapons){
  const key='mod:'+def.id,base=W[def.base],gun={...base,n:def.name};
  for(const [input,field] of Object.entries({damage:'d',magazine:'m',reserves:'rs',reloadSeconds:'rl',spread:'sp',recoil:'rc',pellets:'pel',automatic:'au'})){
   if(def[input]!==undefined)gun[field]=def[input];
  }
  if(def.rpm)gun.r=60/def.rpm;
  if(def.color)gun.col=modColor(def.color);
  if(def.explosion||gun.ex){
   const explosion=def.explosion;
   gun.ex={...gun.ex,R:explosion?.radius??gun.ex.R,d:explosion?.damage??gun.ex.d,imp:gun.ex?.imp||0,w:key,c:gun.ex?.c||gun.col};
  }
  W[key]=gun;
  WG[key]=[...(WG[def.base]||WG.AR)];WG[key][1]=gun.col;
  if(GS[def.base])GS[key]=GS[def.base];
  RLK[key]=RLK[def.base]||'mag';
  BOTGUNS.push(key);
  (SEC.includes(def.base)?SEC:PRI).push(key);
  CLS[key]=CLS[def.base]||'CUSTOM WEAPON';
  if(def.description)WDS[key]=esc(def.description);
  const model=def.model;
  MODELS[key]=(group,finish)=>{
    if(!model)return modelWeapon(def.base,finish||(def.color?new THREE.MeshLambertMaterial({color:gun.col}):null),group);
   const mags=[];
   for(const part of model.parts){
    const mesh=new THREE.Mesh(geometries[part.shape],finish||new THREE.MeshLambertMaterial({color:modColor(part.color)}));
    mesh.position.set(...part.at);mesh.scale.set(...part.size);
    if(part.rotation)mesh.rotation.set(...part.rotation);
    mesh.castShadow=true;group.add(mesh);
    if(part.magazine)mags.push(mesh);
   }
   group.userData.authored=true;
   group.userData.a={r:model.grip,l:model.foregrip,m:model.muzzle};
   group.userData.barrelExit={x:model.muzzle[0],y:model.muzzle[1],z:model.muzzle[2]};
   group.userData.mags=mags;
   return group;
  };
 }
}
function modMapPreview(def){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
 const ctx=canvas.getContext('2d'),span=def.halfSize*2,scale=280/span,center=[320,180];
 const sky=ctx.createLinearGradient(0,0,640,360);
 sky.addColorStop(0,def.sky||'#8fadc2');sky.addColorStop(1,'#101a23');
 ctx.fillStyle=sky;ctx.fillRect(0,0,640,360);
 ctx.save();ctx.translate(...center);ctx.transform(1,.29,-.54,.69,0,0);ctx.scale(scale,scale);
 ctx.fillStyle=def.ground||'#747874';
 ctx.shadowColor='#070d14bb';ctx.shadowOffsetY=16;ctx.shadowBlur=28;
 ctx.fillRect(-def.halfSize,-def.halfSize,span,span);
 ctx.shadowBlur=ctx.shadowOffsetY=0;
 ctx.strokeStyle=def.wall||'#626d78';ctx.lineWidth=.8;
 ctx.strokeRect(-def.halfSize,-def.halfSize,span,span);
 for(const part of [...def.boxes,...(def.props||[])].sort((a,b)=>a.at[1]-b.at[1])){
  const [x,z]=part.at,[w,h,d]=part.size,y=-((part.elevation||0)+h)*.58;
  ctx.fillStyle='#101a24ab';ctx.fillRect(x-w/2+.6,z-d/2+y+1,w,d+1);
  ctx.fillStyle=part.color;ctx.fillRect(x-w/2,z-d/2+y,w,d);
 }
 ctx.restore();
 return canvas.toDataURL('image/webp',.76);
}
function modPaintMapCards(root){
 for(const card of $$(root+' [data-map-art]')){
  const map=MAPS[card.dataset.mapArt],art=map?.modArt;
  if(map?.modBaseMap)card.dataset.mapArt=map.modBaseMap;
  if(art)card.style.setProperty('--map-shot','url("'+art+'")');
  else card.style.removeProperty('--map-shot');
 }
}
function modArenaRamp(def){
 const [x,z]=def.at,[width,length]=def.size,half=length*.5,side=width*.5;
 const [fx,fz]={north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]}[def.risesToward];
 const at=(u,t,y)=>V(x+fz*u+fx*t,y,z-fx*u+fz*t);
 const a=at(-side,-half,0),b=at(side,-half,0),c=at(side,half,0),d=at(-side,half,0);
 const e=at(-side,half,def.rise),f=at(side,half,def.rise);
 const faces=[[a,b,f],[a,f,e],[a,e,d],[b,c,f],[d,e,f],[d,f,c]];
 return {
  def,faces,
  height(px,pz){
   const dx=px-x,dz=pz-z,t=dx*fx+dz*fz;
   if(Math.abs(dx*fz-dz*fx)>side+.0001||Math.abs(t)>half+.0001)return 0;
   return def.rise*cl((t+half)/length,0,1);
  }
 };
}
function attachModRamps(map,definitions){
 const ramps=definitions.map(modArenaRamp),baseHeight=map.groundHeight||(()=>0),baseRay=map.groundRay;
 const surface=(x,z)=>ramps.reduce((highest,ramp)=>Math.max(highest,ramp.height(x,z)),0);
 map.rampHeight=surface;
 map.navGround=true;
 map.groundHeight=(x,z)=>Math.max(baseHeight(x,z),surface(x,z)||-Infinity);
 map.groundRay=(origin,direction,limit)=>{
  const floor=direction.y<0?-origin.y/direction.y:Infinity;
  let distance=baseRay?baseRay(origin,direction,limit):floor>=0?Math.min(limit,floor):limit;
  const ray=new THREE.Ray(origin,direction),hit=new THREE.Vector3();
  for(const ramp of ramps)for(const [a,b,c] of ramp.faces){
   if(ray.intersectTriangle(a,b,c,false,hit))distance=Math.min(distance,origin.distanceTo(hit));
  }
  return distance;
 };
 const post=map.post;
 map.post=group=>{
  post?.call(map,group);
  for(const {def,faces} of ramps){
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces.flatMap(face=>face.flatMap(point=>point.toArray())),3));
   geometry.computeVertexNormals();
   const material=new THREE.MeshStandardMaterial({color:modColor(def.color),roughness:.77,metalness:.19,side:THREE.DoubleSide});
   const mesh=new THREE.Mesh(geometry,material);
   mesh.castShadow=mesh.receiveShadow=true;
   mesh.userData.mapResources=[];
   group.add(mesh);
  }
 };
}
function modStockMap(id){
 const stock=MAPS[id],map={...stock,_v:[]};
 // Older generators write loose props through their original map key.
 for(const field of ['b','deco','post']){
  const hook=stock[field];
  if(!hook)continue;
  map[field]=function(...args){
   const original=MAPS[id];
   MAPS[id]=this;
   try{return hook.apply(this,args)}finally{MAPS[id]=original}
  };
 }
 map.modBaseMap=id;
 return map;
}
function modZDoor(door){
 return {x:door.at[0],z:door.at[1],w:door.size[0],d:door.size[1],n:door.name,c:door.cost,
  a:door.rooms[0],b:door.rooms[1],s:door.material||'wood',approach:door.approach};
}
function modZStation(station){
 return {x:station.at[0],z:station.at[1],t:station.kind,f:(station.facing||'N').toLowerCase(),
  k:modWeaponKey(station.weapon),modPrice:station.cost};
}
function modMapGameplay(map,def){
 const stockZombies=!!map.zm;
 if(def.modes!==undefined)map.modModes=def.modes.slice();
 else if(def.zm!==undefined||def.kind!==undefined)delete map.modModes;
 if(map.modModes)map.zm=map.modModes.includes('Zombies');
 else if(def.zm!==undefined||def.kind!==undefined)map.zm=def.zm??def.kind==='zombies';
 if(def.spawns||def.blueSpawns||def.redSpawns){
  const previous=map.modSpawns||{};
  map.modSpawns={all:def.spawns??previous.all,A:def.blueSpawns??previous.A,B:def.redSpawns??previous.B};
 }
 if(!map.zm)return;
 if(def.spawns)map.ps=def.spawns[0];
 if(def.zombieSpawns){
  map.zs=def.zombieSpawns.map(spawn=>[...spawn.at,spawn.room||0]);
  // A supplied spawn list always drives the stock wave scheduler.
  delete map.spawn;
 }
 if(def.rooms)map.modRooms=def.rooms.map(room=>({...room}));
 if(def.doors){map.dr=def.doors.map(modZDoor);if(def.rooms)map.links=[]}
 if(def.stations){
  map.mc=def.stations.map(modZStation);
  delete map.modWallCosts;
 }
 map.dr??=[];map.mc??=[];
 if(!stockZombies||def.zombieSpawns)map.modZTerrain=true;
 if(!stockZombies){
  const post=map.post;
  map.nf=0;map.day??=map.skyk!=='night';
  map.post=function(group){
   post?.call(this,group);
   EST.tm=0;EST.dyn=[];EST.spots=[];EST.mapG=group;
   EST.pool=Array.from({length:4},()=>{
    const L=new THREE.PointLight(0xffffff,0,18,1.6);group.add(L);return {L,s:null};
   });
  };
 }
}
function installModMaps(maps){
 for(const def of maps){
  const source=currentMapName(def.extends),stock=source?modStockMap(source):null;
  const props=(def.props||[]).map(part=>modPatchPart(part,true));
  const boxes=(def.boxes||[]).map(part=>modPatchPart(part,false));
  const map=stock||{H:def.halfSize,sky:0x8fadc2,gr:0x747874,bc:0x626d78,gt:'concrete',hemi:.88,sunI:.72};
  const build=map.b;
  map.b=function(){
   const base=build?.call(this)||[];
   this._v=[...(this._v||[]),...props];
   return [...base,...boxes];
  };
  map.d=def.description??stock?.d??('Custom map · '+map.H*2+' × '+map.H*2+' m');
  map.modName=def.name;
  if(!stock)map.modArt=modMapPreview({...def,boxes:def.boxes||[]});
  for(const [field,key] of Object.entries({sky:'sky',ground:'gr',wall:'bc'}))
   if(def[field])map[key]=modColor(def[field]);
  if(def.surface)map.gt=def.surface;
  if(def.flags)map.fb=def.flags;
  if(def.zones)map.zn=def.zones;
  if(def.night!==undefined){
   map.skyk=def.night?'night':undefined;map.hemi=def.night?.4:.88;map.sunI=def.night?.24:.72;
   map.day=!def.night;
  }
  if(def.lights)map.lights=[...(map.lights||[]),...def.lights.map(light=>[light.at[0],light.height,light.at[1],modColor(light.color),light.intensity,light.radius])];
  if(def.lighting){
   const fields={sunColor:'sunC',ambientColor:'hemiC',fogColor:'fogColor',fogNear:'fogN',fogFar:'fogF',sunIntensity:'sunI',ambientIntensity:'hemi'};
   for(const [key,field] of Object.entries(fields))
    if(def.lighting[key]!==undefined)map[field]=key.endsWith('Color')?modColor(def.lighting[key]):def.lighting[key];
  }
  if(def.platform){
   const {halfSize:[x,z],drop,depth=4}=def.platform;
   Object.assign(map,{modPlatform:def.platform,groundLevel:-drop,groundSpan:def.halfSize*6,
    groundHeight:(px,pz)=>Math.abs(px)<=x&&Math.abs(pz)<=z?0:-drop,
    groundRay:(origin,dir,limit)=>{
     const distance=dir.y<0?(-drop-origin.y)/dir.y:Infinity;
     if(distance<0||distance>=limit)return limit;
     const extent=def.halfSize*3;
     return Math.abs(origin.x+dir.x*distance)<=extent&&Math.abs(origin.z+dir.z*distance)<=extent?distance:limit;
    }});
   boxes.unshift([0,0,x*2,z*2,0,-Math.min(depth,drop),map.bc,def.surface||'concrete']);
  }
  modMapGameplay(map,def);
  if(def.ramps?.length)attachModRamps(map,def.ramps);
  MAPS['@'+def.id]=map;
 }
}
let modObjective=null;
function modObjectiveNext(index){
 if(modObjective?.marker){
  const marker=modObjective.marker;mapG.remove(marker);marker.geometry.dispose();marker.material.dispose();
 }
 const step=modRules.objectives[index];
 if(!step){modObjective=null;endGame('Victory');return}
 let marker;
 if(step.at){
  marker=new THREE.Mesh(new THREE.RingGeometry((step.radius??3)*.91,step.radius??3,36),
   new THREE.MeshBasicMaterial({color:0x7beaff,side:THREE.DoubleSide,transparent:true,opacity:.8}));
  marker.rotation.x=-Math.PI/2;marker.position.set(step.at[0],.055,step.at[1]);mapG.add(marker);
 }
 modObjective={step,index,marker,kills,held:0};
}
function modObjectiveTick(dt){
 if(!modObjective)return;
 const {step,index}=modObjective;
 if(modRules.deathLimit&&deaths>=modRules.deathLimit){endGame('Defeat');return}
 const nearby=step.at&&!P.dead&&P.y<2&&Math.hypot(P.x-step.at[0],P.z-step.at[1])<=(step.radius??3);
 if(step.kind==='hold')modObjective.held=nearby?modObjective.held+dt:0;
 const gained=kills-modObjective.kills,seconds=Math.ceil(Math.max(0,(step.seconds||0)-modObjective.held));
 const progress=step.kind==='hold'?(' · '+seconds+'s to hold'):step.kind==='eliminate'?(' · '+gained+'/'+step.count):step.kind==='interact'&&nearby?' · '+ctlKey('use')+' to interact':'';
 const heading=(index+1)+'/'+modRules.objectives.length+' · '+step.name+progress;
 setObjectiveText(heading);
 if(step.kind==='reach'?nearby:step.kind==='hold'?seconds===0:step.kind==='eliminate'?gained>=step.count:false)modObjectiveComplete();
}
function modObjectiveComplete(){
 const {step,index}=modObjective;
 if(step.reward==='heal'){P.hp=P.mhp;P.sh=P.msh}
 if(step.reward==='refill'){for(const w of wp){w.mag=w.m;w.res=w.m*(w.rs??4)}rel=0}
 modObjectiveNext(index+1);
}
function modObjectiveInteract(){
 if(!modObjective||P.dead||P.y>=2)return false;
 const {step}=modObjective;
 if(step.kind!=='interact'||Math.hypot(P.x-step.at[0],P.z-step.at[1])>(step.radius??3))return false;
 modObjectiveComplete();return true;
}
function modInitializePlayer(){
 if(mode==='Zombies'){
  zq.pts=modRules.startPoints??zq.pts;
  if(modRules.primary||modRules.secondary){
   wp=[zGunObj(modWeaponKey(modRules.primary)||'CT')];
   if(modRules.secondary)wp.push(zGunObj(modWeaponKey(modRules.secondary)));
   cur=0;setGun();
  }
 }
 P.hp=P.mhp=modRules.health??P.mhp;
 P.sh=P.msh=modRules.shield??P.msh;
 const clock=$('#mod-clock');
 clock.hidden=!modRules.timeSeconds||mode==='Time Attack';
 clock.textContent='';
 if(modRules.objectives)modObjectiveNext(0);
}

function modTimeTick(){
 if(!modRules.timeSeconds||mode==='Time Attack')return false;
 const remaining=Math.max(0,Math.ceil(modRules.timeSeconds-t0));
 const clock=$('#mod-clock'),text=remaining+'s left';
 if(clock.textContent!==text)clock.textContent=text;
 if(remaining>0)return false;
 if(modRules.objectives){endGame('Defeat');return true}
 if(teamMode()){
  const scores=mode==='Capture the Flag'?cs:mode==='Kill Confirmed'?kc:mode==='Team Deathmatch'?ts:ds;
  const a=scores.A||0,b=scores.B||0;
  endGame(a===b?'Draw':a>b?'Victory':'Defeat');
 }else if(mode==='Zombies'||mode==='Survival')endGame(P.dead?'Defeat':'Victory');
 else {
  const top=leader(),tied=bots.some(bot=>bot.k===kills);
  endGame(top.me?(tied?'Draw':'Victory'):'Defeat');
 }
 return true;
}

function modRestoreLoadout(){
 if(modLobbyLoadout){L=modLobbyLoadout;modLobbyLoadout=null}
 modObjective=null;
}
function modSelectMode(key){
 const game=modPlaylists.get(key);
 if(!game)return;
 sel.map=game.map;sel.rp=0;
}
function modZombiePlaylist(){
 const game=modPlaylists.get($('#mod-zplaylist').value);
 if(game)selectZMap(game.map);
}
function modInstallHooks(){
 if(!window.__sdInstallModHooks)return;
 const targets={
  'world.startGame':[()=>startGame,fn=>{startGame=fn}],
  'world.endGame':[()=>endGame,fn=>{endGame=fn}],
  'world.buildWeapon':[()=>buildGun,fn=>{buildGun=fn}],
  'world.buildOperator':[()=>mkHuman,fn=>{mkHuman=fn}],
  'systems.damagePlayer':[()=>hurt,fn=>{hurt=fn}],
  'systems.throwEquipment':[()=>throwG,fn=>{throwG=fn}],
  'interface.showPause':[()=>showPause,fn=>{showPause=fn}]
 };
 const installed=new Map();
 function add(name,phase,callback){
  if(!Object.hasOwn(targets,name)||typeof callback!=='function')throw Error('Unknown hook or invalid callback for '+name+'.');
  if(!installed.has(name)){
   const [get,set]=targets[name],original=get(),stack={before:new Set(),after:new Set(),replace:new Set()};
   set(function(...args){
    for(const fn of stack.before)fn.call(this,...args);
    const call=[...stack.replace].reduceRight((next,fn)=>(...values)=>fn.call(this,next,...values),original.bind(this));
    const value=call(...args);
    for(const fn of stack.after)fn.call(this,value,...args);
    return value;
   });
   installed.set(name,stack);
  }
  const callbacks=installed.get(name)[phase];
  callbacks.add(callback);
  return ()=>callbacks.delete(callback);
 }
 window.__sdInstallModHooks(Object.freeze({
  version:1,names:Object.freeze(Object.keys(targets)),
  before:(name,callback)=>add(name,'before',callback),after:(name,callback)=>add(name,'after',callback),
  replace:(name,callback)=>add(name,'replace',callback)
 }));
}
function modApplyOverrides(pack){
 const tables={weapon:W,map:MAPS,mode:MODES,attachment:A,perk:K,throwable:GR,operator:OPERATORS,
  streak:STK,'zombie-perk':PERKS,'calling-card':IDR_CARDS,emblem:IDR_PRESETS};
 const lookup=id=>{
  const split=id.indexOf(':'),kind=id.slice(0,split),key=id.slice(split+1);
  return [Object.hasOwn(tables,kind)?tables[kind]:null,key];
 };
 function applyPointer(value,edit,parts){
  if(!value||typeof value!=='object')throw Error('Override path '+edit.path+' traverses a non-object value.');
  const [segment,...rest]=parts,array=Array.isArray(value);
  if(['__proto__','constructor','prototype'].includes(segment))throw Error('Invalid override path '+edit.path+'.');
  const index=array?(segment==='-'?value.length:Number(segment)):segment;
  if(array&&(segment!=='-'&&!/^(0|[1-9][0-9]*)$/.test(segment)||index>value.length))
   throw Error('Invalid array index in '+edit.path+'.');
  const needsExisting=rest.length||edit.op!=='add';
  if(needsExisting&&!Object.hasOwn(value,index))throw Error('Missing override path '+edit.path+'.');
  const copy=array?value.slice():{...value};
  if(rest.length)copy[index]=applyPointer(value[index],edit,rest);
  else if(edit.op==='remove'){if(array)copy.splice(index,1);else delete copy[index]}
  else if(edit.op==='add'&&array)copy.splice(index,0,edit.value);
  else copy[index]=edit.value;
  return copy;
 }
 for(const change of pack.overrides||[]){
  const {override,op='replace'}=change,[table,key]=lookup(override);
  const stock=table&&Object.hasOwn(table,key)?table[key]:undefined;
  if(op==='remove'){
   if(table)delete table[key];else SpartanMod.content.remove(override);
   continue;
  }
  let data=change.value;
  if(change.with){
   const [source,name]=lookup(change.with);
   data=SpartanMod.content.get(change.with)??(source&&Object.hasOwn(source,name)?source[name]:undefined);
   if(data===undefined)throw Error('Unknown override source '+change.with+'.');
  }
  if(op==='patch'){
   data=change.patches.reduce((value,edit)=>applyPointer(value,edit,edit.path.slice(1).split('/').map(part=>part.replace(/~1/g,'/').replace(/~0/g,'~'))),
    stock??SpartanMod.content.get(override));
  }else if(op==='merge'){
   const original=stock??SpartanMod.content.get(override);
   if(!original||typeof original!=='object'||!data||typeof data!=='object')throw Error('Cannot merge non-object entry '+override+'.');
   data={...original,...data};
  }
  if(table)Object.defineProperty(table,key,{value:data,writable:true,enumerable:true,configurable:true});
  else SpartanMod.content.set(override,data);
 }
}
function modInstall(pack){
 activeMod=pack;
 installModWeapons(pack.weapons||[]);
 installModMaps(pack.maps||[]);
 installMapPatches(pack);
 const zombies=$('#mod-zplaylist'),standard=document.createElement('option');
 standard.value='';standard.textContent='Standard Survival';zombies.append(standard);
 for(const game of pack.playlists||[]){
  const key=modModeKey(game.id);
  const map=currentMapName(game.map);
  modPlaylists.set(key,map===game.map?game:{...game,map});
  if(game.base==='Zombies'){
   const option=document.createElement('option');option.value=key;option.textContent=game.name;zombies.append(option);
  }else{
   MODES[key]=game.description||game.name;
   modeLabels[key]=game.name;
  }
 }
 if(pack.launch){
  const key=modModeKey(pack.launch.playlist);
  Object.assign(sel,{mode:key,rm:0});modSelectMode(key);
  document.body.classList.toggle('mod-fixed-playlist',!!pack.launch.hideSelection);
 }
 $('#go').textContent=pack.launch?.buttonLabel||'Play local';
 $('#hmp .home-mode > span').textContent='Local arena matches with bots';
 $('#hz .home-mode > span').textContent='Solo survival';
 $('#mod-zops').hidden=zombies.options.length<2;
 zombies.onchange=modZombiePlaylist;
 $('#md').replaceChildren();$('#mp').replaceChildren();
}

if(window.SD_MOD_SESSION){
 const begin=startGame,defaultBots=BOTGUNS.slice(),defaultLadder=GG.lad.slice();
 startGame=function(){
  modRestoreLoadout();
  const selected=sel.mode;
  const key=selected==='Zombies'?$('#mod-zplaylist').value:selected;
  modRules=practiceSession?{}:modPlaylists.get(key)||{};
  const rules=modRules;
  if(['Vehicle Arena','Scripted'].includes(rules.base))sel.map=rules.map;
  if(rules.base&&!practiceSession)sel.mode=rules.objectives?'Slayer':rules.base;
  const pool=rules.botWeapons?.map(modWeaponKey)||[...defaultBots,...(activeMod?.weapons||[]).map(weapon=>'mod:'+weapon.id)];
  BOTGUNS.splice(0,BOTGUNS.length,...pool);
  GG.lad=rules.weaponLadder?.map(modWeaponKey)||defaultLadder;
  if(rules.primary||rules.secondary){
   modLobbyLoadout=L;
   L={...L,p:modWeaponKey(rules.primary)||L.p,s:modWeaponKey(rules.secondary)||L.s,
    pa:rules.primary?[]:L.pa,sa:rules.secondary?[]:L.sa};
  }
  try{return begin.apply(this,arguments)}finally{sel.mode=selected}
 };
}

function validateInstalledMod(pack){
 if(pack?.version>1)conversionFormat.validate(pack);
 const resolved=modPackages.resolveContent(pack,conversionFormat.sections);
 if(conversionFormat.hasStormfront(resolved))StormfrontData.applyPacks([resolved]);
 return modKit.validate(resolved);
}
function modProfileSnapshot(){
 const weapons=Object.keys(W).filter(key=>!key.startsWith('mod:')&&unlocked(key));
 const attachments=Object.keys(A).filter(unlocked),perks=Object.keys(K).filter(unlocked);
 const keysOnly=(values,keys)=>Array.isArray(values)?values.filter(key=>keys.includes(key)):[];
 const setup=value=>({
  p:weapons.includes(value?.p)?value.p:'AR',s:weapons.includes(value?.s)?value.s:null,
  pa:keysOnly(value?.pa,attachments),sa:keysOnly(value?.sa,attachments),
  pk:keysOnly(value?.pk,perks),g:Object.hasOwn(GR,value?.g)&&unlocked(value.g)?value.g:null
 });
 const classes=LSL.slots.map((slot,i)=>slot?.L?{name:'Class '+(i+1),setup:setup(slot.L)}:null).filter(Boolean);
 const identity=idrLocal(),owned={
  camos:Object.fromEntries(Object.keys(W).filter(key=>!key.startsWith('mod:')).map(key=>[key,allCamos(key)
   .filter(camo=>camo.ok).map(camo=>({id:camo.n,color:camo.c,style:camo.s||'mp',animated:!!camo.anim}))
   .concat(Object.entries(PASS_FINISHES).filter(([id,finish])=>finish.weapon?finish.weapon===key&&passOwns('blueprint',id):passOwns('camo',id))
    .map(([id,finish])=>({id:'pass/'+id,color:finish.colors?.[0]||'#bdc4c5',style:'season'})))])),
  operators:Object.keys(OPERATORS).filter(id=>lockerOwns('operator',id)),
  cards:Object.keys(IDR_CARDS).filter(id=>idrCardProgress(id).unlocked),
  emblems:Object.keys(IDR_PRESETS).filter(idrEmblemUnlocked),
  season:Object.fromEntries(['charm','tracer','title','emote','blueprint','camo'].map(kind=>[kind,[...new Set(PASS_TRACK.concat(CHRISTMAS_TRACK).flatMap(t=>[
   t.free,t.premium,...(t.bonus||[])
  ]).filter(item=>item?.[0]===kind&&passOwns(kind,item[1])).map(item=>item[1]))]]))
 };
 const equipped={...identity,camos:Object.fromEntries(Object.keys(owned.camos).map(key=>{
  const finish=passWeaponData(key)?'pass/'+pass.blueprints[key]:passOwns('camo',pass.finish)?'pass/'+pass.finish:prof.camo[key];
  return [key,owned.camos[key].some(camo=>camo.id===finish)?finish:null];
 }))};
 const fov=Number($('#fv').value),sensitivity=Number($('#sn').value),aimAssist=$('#aa').value;
 const settings={fov,sensitivity,aimAssist,keybinds:Object.fromEntries(Object.entries(BIND).filter(([,code])=>typeof code==='string')),
  aim:{ads:aimOptions.ads,color:aimOptions.color,size:aimOptions.size},
  audio:{master:vol,...Object.fromEntries(['effects','ambience','captions'].map(key=>[key,PlayerAudio.get(key)]))},
  graphics:{quality:LX.q,brightness:LX.bright,motionBlur:!!LX.mblur}};
 const name=$('#nm').value.trim().slice(0,12)||'Player';
 const profile={name,levelBadge:{level:prof.master?prof.ml:prof.lvl,prestige:prof.pres,master:!!prof.master},
  owned,equipped,loadouts:[{name:'Active',setup:setup(L)},...classes],unlocked:{weapons,attachments,perks},settings};
 const stockSettings={
  'sdrill-name':name,'sdrill-gfx':LX.q,'sdrill-bright':String(LX.bright),'sdrill-mblur':LX.mblur?'1':'0','sdrill-vol':String(vol),
  'sd-keys':JSON.stringify(settings.keybinds),'sd-audio-options':JSON.stringify(settings.audio),'sd-aim-options':JSON.stringify(settings.aim),
  'sd-load':JSON.stringify({L:profile.loadouts[0].setup,sn:String(sensitivity),fv:String(fov),aa:aimAssist}),
  'sd-slots':JSON.stringify(classes.map(item=>({L:item.setup}))),
  'sd-identity':JSON.stringify(identity)
 };
 return {profile,stockSettings};
}
let localModSession=null,selectedPartyMod=null,partyModLaunch=null,partyModOpening=false;
async function enableInstalledMod(pack){
 const stored=await modDatabase.read(pack.id);
 if(!stored)throw Error('This mod is no longer installed.');
 if(stored.version>1)conversionFormat.validate(stored);
 const set=stored.version===4?await modPackages.order(stored,modDatabase.read,conversionFormat.validate):[stored];
 if(net||netOn||run||localModSession||partyModLaunch)throw Error('Return to the menus before enabling a mod.');
 const frame=document.createElement('iframe'),snapshot=modProfileSnapshot(),panel=$('#mods-panel');
 const origin=location.protocol==='file:'?'null':location.origin;
 frame.className='party-mod-frame';frame.title=pack.name;
 frame.allow='gamepad *; autoplay *';frame.src='conversion.html?v=4.1#local';
 const session={frame,pack:stored,close(showLibrary){
  if(localModSession!==session)return;
  localModSession=null;
  frame.remove();removeEventListener('message',receive);
  if(!partyModLaunch){
   document.body.classList.remove('party-mod-active');
   $('#home').inert=false;$('#menu').inert=false;
  }
  if(showLibrary){
   if(!panel.open)panel.showModal();
   $('#mods-browse').focus();
  }
 }};
 let delivered=false;
 const receive=event=>{
  if(event.source!==frame.contentWindow||event.origin!==origin||localModSession!==session)return;
  if(event.data?.type==='sd-local-mod-ready'&&!delivered){
   delivered=true;
   frame.contentWindow.postMessage({type:'sd-local-mod-start',set,snapshot,partyPlay:true},origin==='null'?'*':origin);
  }else if(event.data?.type==='sd-local-mod-exit')session.close(true);
  else if(event.data?.type==='sd-local-mod-party'&&stored.multiplayer?.supported&&!partyModLaunch){
   partyStatus(partyActive&&isHost?'Invite your party, then start '+stored.name+'.':null);
   openGameParty();
  }else if(event.data?.type==='sd-local-mod-play'&&stored.multiplayer?.supported&&Number.isSafeInteger(event.data.request)){
   const {request}=event.data,reply=result=>{
    if(localModSession===session)
     frame.contentWindow.postMessage({type:'sd-local-mod-play-result',request,result},origin==='null'?'*':origin);
   };
   if(!partyActive)reply('solo');
   else if(partyModLaunch||partyModOpening)reply('starting');
   else if(!isHost||!privatePartyReady()){
    partyStatus(isHost?'Invite at least one player to start '+stored.name+'.':'Waiting for the party leader to start '+stored.name+'.');
    openGameParty();reply('waiting');
   }else startPartyMod().then(started=>{
    if(!started)openGameParty();
    reply(started?'starting':'waiting');
   });
  }
 };
 localModSession=session;
 addEventListener('message',receive);
 panel.close();document.exitPointerLock?.();
 document.body.classList.add('party-mod-active');
 $('#home').inert=true;$('#menu').inert=true;
 document.body.append(frame);
}
function activePartyMod(){return localModSession?.pack?.multiplayer?.supported?localModSession.pack:selectedPartyMod}
function modPartyLabel(){return partyActive&&isHost?activePartyMod()?.name:''}
function modPartyLinks(){
 return conns.filter(link=>link.vf&&link.open&&!link.blocked&&Object.hasOwn(names,link.peer));
}
function modPartyMounted(){return !!partyModLaunch}
function modPartyButton(){
 const button=$('#party-private-match');
 if(button)button.textContent=modPartyLabel()?'Start '+modPartyLabel():'Private match';
 if(localModSession?.pack?.multiplayer?.supported)$('#party-choose-mod').hidden=true;
}
function modPartyExit(message='',notify=true){
 const session=partyModLaunch;
 if(!session)return;
 partyModLaunch=null;partyModOpening=false;
 if(notify&&session.host){
  for(const link of session.members.values())sendMatchPacket(link,{t:'party-mod-end',match:session.id});
 }else if(notify&&!session.host){
  for(const link of session.members.values())sendMatchPacket(link,{t:'party-mod-link',match:session.id,action:'close'});
 }
 session.peer.end();
 session.releaseFrameBridge?.();
 session.frame.remove();
 delete window.SDPartyMods;
 if(localModSession)localModSession.frame.style.display='';
 else{
  document.body.classList.remove('party-mod-active');
  $('#home').inert=false;$('#menu').inert=false;
 }
 if(partyActive){partyStatus(message||'Party ready for another match.');openGameParty()}
}
function modPartyConnectionLost(connection){
 const session=partyModLaunch;
 if(!session||!session.members.has(connection.peer))return;
 if(!session.host)modPartyExit('The leader left the private match.',false);
 else if(!session.started)modPartyExit('A party member disconnected before the match started.');
 else session.peer.disconnect(connection.peer);
}
function modPartyReset(){
 selectedPartyMod=null;partyModOpening=false;
 if(partyModLaunch)modPartyExit('',false);
}
function modPartyOpen({id,members,set,host,expected}){
 const frame=document.createElement('iframe');
 frame.className='party-mod-frame';frame.title='Private mod match';
 frame.allow='gamepad *; autoplay *';frame.src='conversion.html?v=4.1#party';
 const session={id,members,host,expected,set,frame,announced:false,snapshot:modProfileSnapshot()};
 const channels=new Map();
 const emitters=new RelayEvents();
 const classify=(connection,action,raw)=>sendMatchPacket(connection,{t:'party-mod-link',match:id,action,raw});
 function linkFor(connection){
  const events=new RelayEvents(),link={
   peer:connection.peer,open:true,
   on:(name,fn)=>{events.on(name,fn);return link},
   send(raw){if(link.open)classify(connection,'data',raw)},
   close(){if(!link.open)return;classify(connection,'close');detach()},
   receive:raw=>events.emit('data',raw),connected:()=>events.emit('open')
  };
  function detach(){
   if(!link.open)return;
   link.open=false;channels.delete(connection.peer);events.emit('close');
  }
  channels.set(connection.peer,{link,detach});
  return link;
 }
 const peer={
  on:(name,fn)=>{emitters.on(name,fn);return peer},
  connect(){
   const connection=members.values().next().value,link=linkFor(connection);
   queueMicrotask(()=>{if(link.open)classify(connection,'open')});return link;
  },
  receive(connection,action,raw){
   if(members.get(connection.peer)!==connection)return;
   const channel=channels.get(connection.peer);
   if(action==='open'&&host&&!channel){
    const link=linkFor(connection);emitters.emit('connection',link);link.connected();
   }else if(action==='data')channel?.link.receive(raw);
   else if(action==='close')channel?.detach();
  },
  disconnect(id){channels.get(id)?.detach()},
  end(){for(const channel of channels.values())channel.detach()},
  destroy(){peer.end()}
 };
 session.peer=peer;
 partyModLaunch=session;
 const details={host,expected,peer,set,snapshot:session.snapshot,markStarted(){session.started=true},
  announce(){
   if(!host||session.announced||partyModLaunch!==session)return;
   session.announced=true;
   for(const connection of members.values())sendMatchPacket(connection,{t:'party-mod-launch',match:id,expected});
  },
  leave(message){if(partyModLaunch===session)modPartyExit(message)}
 };
 window.SDPartyMods={get(source){return source===frame.contentWindow&&partyModLaunch===session?details:null}};
 sendPartyFrame(session,details);
 if(localModSession)localModSession.frame.style.display='none';
 for(const dialog of [$('#game-party'),$('#mods-panel')])if(dialog.open)dialog.close();
 document.exitPointerLock?.();
 document.body.classList.add('party-mod-active');
 $('#home').inert=true;$('#menu').inert=true;
 document.body.append(frame);
}
async function startPartyMod(){
 if(!modPartyLabel()||!privatePartyReady()||partyModOpening||partyModLaunch||run||netOn)return false;
 partyModOpening=true;
 const token=activePartyMod();
 try{
  const raw=await modDatabase.read(token.id);
  if(!raw?.multiplayer?.supported)throw Error('This mod does not support private multiplayer.');
  const set=await modPackages.order(raw,modDatabase.read,conversionFormat.validate);
  const links=modPartyLinks(),expected=links.length+1;
  if(!partyActive||!isHost||activePartyMod()!==token||netOn||run)return false;
  if(expected<(raw.multiplayer.minPlayers??1)||expected>(raw.multiplayer.maxPlayers??16))
   throw Error('This mod supports '+(raw.multiplayer.minPlayers??1)+'–'+(raw.multiplayer.maxPlayers??16)+' players.');
  if(!links.length)throw Error('Invite at least one player to the party.');
  clearMatchSearch();
  modPartyOpen({id:crypto.randomUUID(),members:new Map(links.map(link=>[link.peer,link])),expected,set,host:true});
  return true;
 }catch(error){partyStatus(error.message);return false}
 finally{partyModOpening=false}
}
function receivePartyMod(data,connection){
 if(!partyActive||!connection.vf||connection.blocked||
    typeof data.match!=='string'||!/^[a-f0-9-]{36}$/.test(data.match))return;
 const session=partyModLaunch;
 if(data.t==='party-mod-launch'){
  if(session||isHost||connection.peer!==hostPid||run||netOn||!Number.isInteger(data.expected)||data.expected<2||data.expected>4)return;
  clearMatchSearch();
  modPartyOpen({id:data.match,members:new Map([[connection.peer,connection]]),expected:data.expected,host:false});
 }else if(session?.id===data.match&&session.members.has(connection.peer)){
  if(data.t==='party-mod-end'&&!isHost&&connection.peer===hostPid)modPartyExit('The private mod match ended.',false);
  if(data.t==='party-mod-link'&&['open','data','close'].includes(data.action)){
   if(data.action==='data'&&(typeof data.raw!=='string'||data.raw.length>48000))return;
   session.peer.receive(connection,data.action,data.raw);
  }
 }
}

function modAuthorPrompt(){
 const schema=conversionFormat.authorSchema(modKit.schema);
 const mapFields=Object.fromEntries(Object.entries(MAPS).map(([id,map])=>[id,
  Object.fromEntries(Object.entries(map).filter(([,value])=>typeof value==='number'||typeof value==='string'||typeof value==='boolean'))
 ]));
 const catalogue={
  W,primaryWeaponIds:PRI,secondaryWeaponIds:SEC,botWeaponIds:BOTGUNS,unlockLevels:UNL,attachmentDefinitions:A,perks:K,
  throwables:GR,modes:MODES,playlistKinds,maps:mapFields,operators:Object.fromEntries(Object.entries(OPERATORS).map(([id,data])=>[id,data.name])),
  stormfrontIds:Object.fromEntries(Object.entries(StormfrontData.content).map(([kind,records])=>[kind,Object.keys(records)])),
  streaks:STK,zombiePerks:PERKS,zombiePowerUps:ZPU,defaultLoadouts:PRE,
  weaponFields:{n:'display name',d:'damage',r:'seconds between shots',m:'magazine size',rs:'reserves',sp:'spread',
   rc:'recoil',pel:'pellets',au:'automatic flag',rl:'reload seconds',len:'model length',col:'numeric color'},
  mapFields:{H:'half size',d:'description',b:'function generating map geometry',zm:'Zombies flag',sky:'sky color',gr:'ground color',bc:'wall color'},
  stormfrontCatalogues:'StormfrontData.content in js/stormfront-data.js contains the live hero, enemy, weapon, trap, mission and zone catalogues.'
 };
 const manifest={
  format:'spartan-drill-mod',version:4,id:'arena-example',name:'Arena Example',mode:'addon',
  maps:[{id:'cliff',name:'Cliff',kind:'arena',halfSize:40,platform:{halfSize:[18,16],drop:24},
   ground:'#546d79',wall:'#535a65',surface:'concrete',boxes:[],spawns:[[-10,0],[10,0],[0,-10],[0,10]],
   lighting:{sunColor:'#ffdcaa',ambientColor:'#a8c7ee',fogNear:28,fogFar:110}}],
  playlists:[{id:'ring-out',name:'Ring-out',base:'Vehicle Arena',map:'@cliff',bots:3,scoreLimit:5,
   vehicle:{body:'kart',camoFrom:'primary',stats:{topSpeed:23,knockback:1.55}}}]
 };
 return [
  'Make one installable Spartan Drill .sdmod v4 pack for the idea I give you. Return a downloadable .sdmod or the exact contents if you can only write text. Enable it from Mods. Never make changes to the stock installation.',
  'Use a v4 addon on the shipped Spartan Drill page for anything that should retain the game. Omit entry, engine.page and engine.order. Use the stock renderer, lighting, maps, assets, controller input and progression-safe profile view. A custom HTML entry is for projects explicitly asking for a separate game or renderer. Add-ons can replace the complete in-game UI with module-built DOM and packaged CSS.',
  'CUSTOM MODES. Choose Vehicle Arena for ring-outs or Scripted for your own stock-engine game rules. A Scripted playlist points at a scriptMode ID. In the ES module onLoad(mod), use mod.game.modes.register(id,{onStart(context),onTick(dt,context),onEnd(context)}). The engine gives this playlist its own rule tick and retains the stock world, input, camera and characters. Use modes.setObjective(text), modes.end(result), modes.launch(playlistId) and modes.returnToMenu(). Spawn any bots you want through game.bots. Scripted private modes can listen to the party and implement their own replication.',
  'VEHICLE ARENA. A native v4 map with platform:{halfSize:[halfWidth,halfDepth],drop,depth?} and two or more spawns is enough. The deck is at y=0 and uses stock lighting, materials and collision geometry. Use playlist.vehicle:{body:"kart"|"sports-car"|"truck"|"bike",color?,camoFrom:"primary"|"secondary",stats:{size,topSpeed,acceleration,reverseSpeed,steering,traction,brake,mass,restitution,knockback,radius}}. All fields are optional. bots controls solo drivers, scoreLimit sets ring-outs to win and timeSeconds sets the time limit. Native Vehicle Arena uses the existing party with host-authoritative input, collisions, positions, scores and results. Set multiplayer.supported and generate hashes for private play.',
  'NATIVE ROUND SERIES. For Vehicle Arena, add rounds:{maps:["@first","@second"],readySeconds:2,betweenSeconds:2,requireKnockOff:true,modifiers:[{name:"Turbo",stats:{topSpeed:32}}]}. Without requireKnockOff, the last survivor earns the round. Use rounds.roundSeconds for an optional timer; a timeout or a simultaneous elimination awards no point. The engine rotates maps and modifiers, handles spectator cameras, and replicates rounds in private parties. scoreLimit is round wins in this mode. Observe game.modes.currentRound(), game.events.onRoundStart and onRoundEnd. These APIs are additive to the original continuous ring-out mode.',
  'WORLD INTERACTION. Native arena maps accept ramps:[{at:[x,z],size:[width,length],rise:height,risesToward:"north",color:"#667788"}]. Ramps are solid for the stock movement and terrain-ray systems. Use game.world.addZone(center,size,{types:["player","vehicle"],once:false,onEnter,onLeave}) for checkpoints, goals and hazards; zones sample entity positions each tick. Zone events carry zone, name and entity. world.castRay(origin,direction,maxDistance) returns a terrain/collider hit point and distance, or null. world.listMaps() lists stock and pack maps. A Scripted playlist can use world.changeMap(id,{keepObjects:true}) to retain scripted world objects and colliders. Players move to a new spawn and bots reset. onMapChange supplies previous and map. modes.setScoreboard([{id:"player",name:"Player",score:5}]) supplies a custom score table.',
  'PARTY ENTRY. Private-party-enabled packs can open the trusted Party lobby with mod.net.openParty(). Set multiplayer.customPartyUI to hide the shell Party button when the mod supplies one. Use await mod.net.playParty() from Play to get "solo" when the player is alone, "starting" when a party match is opening, or "waiting" when the player needs to invite someone or wait for the leader. Scripted modes define and send their own gameplay state.',
  'STOCK UI. launch:{playlist:"playlist-id",hideSelection:true,buttonLabel:"Play"} optionally fixes the arena playlist and hides both stock selectors. In scripts, game.ui.getSurface(id) returns the native home, menu, hud, pause or results root. game.ui.mountSurface(id,element,{replace:true}) hides native controls and displays your own DOM on that surface. It returns an unmount function. Leave the native nodes mounted so the game can update them. Use ui.loadStyle(path), ui.goHome(), ui.openMenu(panel), ui.resume() and game.modes.launch(id)/returnToMenu() to connect custom interactions. Exit mod belongs to the host shell.',
  'STOCK MODELS AND LIGHTING. game.assets.createOperator() makes the equipped operator; createOperator(id) makes a named stock model. game.assets.createWeapon(id) applies the equipped weapon finish. camoMaterial(weaponId,camoId?) returns the actual owned stock material, including animated finishes. Those stock geometries and materials are shared. Render stock models or your own Three.js/GLTF objects using game.world.addObject3D(object,[x,y,z]); despawn detaches them and caller-owned resources stay with the caller. Use entities.setVisual(actorId,object,{offset}), player.setVisual(object,{offset}) or vehicles.setDriverModel(vehicleId,object,[x,y,z]) for custom character appearances. Null clears the override. Player replacement is visible in a third-person or custom camera. Define map.lighting:{sunColor,ambientColor,sunIntensity,ambientIntensity,fogColor,fogNear,fogFar} or change it at runtime with world.setMapSettings (use ambient for ambient intensity). Map lights and world.addLight use the stock renderer.',
  'All source changes are local to the mod session. The active stock progression is paused. Copy the player’s allowed look, loadout and settings from profile or use the mod’s own. Award custom progress to a mod save only. Do not expose private profile fields or implement stock networking.',
  'PACKAGING. v4 accepts JSON or a stored/deflated ZIP renamed .sdmod. ZIP: manifest.json at root, no files property, with accompanying files at exact paths. JSON: files maps paths to strings or {base64,type}. Use separate binary entries for large assets. Limit: 512 MiB of packaged data and 512 MiB uncompressed by default. Paths are case-sensitive, relative and use forward slashes. content lists JSON paths or one-level globs such as content/*.json. Each file contains named sections: weapons, maps, playlists, mapPatches, stormfront, registry or overrides. {$ref:"content/rifle.json"} replaces that entire value. All content resolves before use.',
  'SOURCE ACCESS. Read the same installed build before writing raw patches. Virtual files are '+[...engineFiles,...engineAdapter].join(', ')+'. If you can read the game folder, use the file with the same name, or extract the matching /* @sd-source PATH */ block from a combined file. Virtual paths by physical file: '+JSON.stringify(engineSourceGroups)+'. conversion.html contains the two adapter sources and the gzip+Base64 sd-engine-source snapshot (a JSON map of exact virtual paths to contents). When you lack these files, ask for the relevant source excerpt before writing an exact patch. Never invent a patch anchor.',
  'VERSIONING. Use modVersion (default 1.0.0). Local dependencies map IDs to installed version ranges. The selected pack loads after its dependencies, subject to loadAfter and conflicts. Dependencies must already be installed. Scripts, assets, registry entries and source edits from the selected set share a sandbox, with the selected pack owning the save. Use distinct paths to avoid collisions, and use explicit overrides to change another pack’s content. An engineVersion range is compared against 4.0.0 and can warn about source drift.',
  'CLI. In the game folder, use node tools/mod-kit.cjs pack FOLDER OUT.sdmod, validate FILE.sdmod, or unpack FILE.sdmod NEW_FOLDER. pack generates per-file and package SHA-256 hashes. node tools/mod-kit.cjs types prints the TypeScript declarations included below. The game also accepts a single JSON file directly.',
  'SOURCE EDITS. files can shadow any virtual path. engine.replace maps any virtual path to a packaged path, or null to remove it. assetOverrides works for any packaged asset. engine.patches uses exact find text and a replace string, with count defaulting to one. Patches apply in listed order to the resolved virtual files. engine.order replaces the classic script order completely; engine.scripts appends same-scope code after it. Default order: '+engineScripts.join(', ')+'. Classic files share a scope, including internal variables such as W, MAPS, MODES, P, bots, R, S and C. engine.styles appends CSS. Set engine.adapter:false to drop the convenience adapter, or supply your own adapter. For engine edits that replace DOM or lifecycle functions, update the dependent code too. engine.page overrides entry. The shipped sd-game-loader calls SpartanMod.engine.start(). A custom entry can call that after supplying the DOM the stock code expects, or omit it and run only your own code. engine.bootstrap:"manual" opts out of automatic module startup for a custom page. Call SpartanMod.engine.runModules() explicitly when ready.',
  'REGISTRIES. Built-in table overrides are {override:"weapon:AR",op:"merge",value:{d:35}}, {override:"mode:Slayer",op:"remove"}, or {override:"weapon:AR",with:"@my-mod/rifle"}. For fields inside objects or arrays use {override:"weapon:AR",op:"patch",patches:[{op:"replace",path:"/d",value:35}]}. Patch paths use JSON Pointer; add, replace and remove are supported. Use an exact ID from the catalogue. Available stock table kinds: weapon, map, mode, attachment, perk, throwable, operator, streak, zombie-perk, calling-card, emblem. A merge is shallow. Unknown kinds are available through the open registry for your code to consume. A roster/menu or renderer can depend on additional internal tables. For new behavior, edit the dependent source or register your own types in scripts; a bare data object does not create new physics, animation or game rules automatically.',
  'STOCK MAP INHERITANCE. Add maps:[{id:"fort",name:"Fort Survival",extends:"Blockfort",modes:["Scripted","Zombies"],spawns:[[0,15]],zombieSpawns:[{at:[-12,12],room:0}]}]. Use map:"@fort" in playlists. Map patches can set the same modes, spawn arrays, rooms, doors and stations using the original ID. Room 0 is always open. Rooms use numeric ids with optional name and open. Doors connect two room IDs. Map positions are [x,z]. Use node tools/mod-kit.cjs maps to discover stock IDs, and validate FILE.sdmod before installing.',
  'ZOMBIES SCRIPTING. Use game.zombies in a running Zombies playlist. Add doors, stations and spawn points with the same descriptors as in the map data. Use getPoints/setPoints/addPoints, grantPerk, packAPunch, getWave/setWavePaused/setPendingSpawns/startWave, and game.events.onZombieWaveStart/onZombieWaveEnd. See the TypeScript declarations for signatures.',
  'NATIVE ADD-ONS. Built-in add-on fields use the schema below; @id references another native weapon/map defined in the same pack. Box at is [x,z], size is [width,height,depth], and elevation is optional. Zombies requires a player spawn and a zombie spawn in room 0. Use mapPatches to edit built-in maps. Add-on shapes/ranges describe what the stock adapters accept. Raw engine work and fully custom content use the code you supply.',
  'ASSETS. Use {{file:path}} in HTML/CSS, SpartanMod.url(path) in JavaScript, and import from "@mod/path.js" for packaged ES modules. SpartanMod.readText(path) and readBytes(path) return packaged contents. The engine recognizes local HTML src/href/poster and CSS url() paths. GLTF/GLB can use SpartanMod.assets.loadGLTF(path,{Loader,configure}), with a Three.js-compatible GLTFLoader packaged by the author. Add any decoders the asset requires via configure(loader). The result supplies scene, cameras and animation clips for THREE.AnimationMixer or your own animation graphs. Package textures, shaders, sounds, videos and fonts as ordinary files and load them in your game code.',
  'ANIMATION. SpartanMod.animation.createClip({name,duration,tracks}) accepts tracks with path, type (number, vector, quaternion or boolean), times in seconds and flat values. Use remapClip(clip,{SourceBone:"TargetBone"}) for rigs with compatible rest orientations. Use player(root,clips).play(name,{speed,loop,fade}) to switch clips on a model, .tick(dt) from the game loop, .stop() and .onFinished(callback) for transitions. Use humanoidBoneMap(sourceRig,targetRig) to seed a map from common naming conventions. remapClip accepts {sourceRig,targetRig,translationScale} to adapt local rest transforms. Review the result for rigs with different hierarchies or limb axes. graph(root,clips,spec) accepts layered JSON states, bone masks, additive layers, one-dimensional blend trees, condition-driven crossfades and timed notifies. Supply parameters, layer IDs and initial states; call graph.set, graph.trigger and graph.tick from your loop and subscribe to onNotify for effects.',
  'BUDGETS. v4 tracks WebGL draw calls, submitted triangles and standard texture uploads across the mod page, plus Web Audio PCM buffers and animation-frame callback time. The trusted Performance panel lets players set lower caps. Explicit draw limits skip excess submissions. Explicit texture and PCM caps reject allocations, and entity caps apply to the stock world adapter. Timing reports are advisory. SpartanMod.performance.stats() and lastFrame() return counters. Worker or WebGPU rendering, media-element memory and script time outside animation-frame callbacks require author-side accounting.',
  'PROFILE. SpartanMod.profile has name, emblem, levelBadge {level,prestige,master}, settings, cosmetics.owned(), cosmetics.equipped(), cosmetics.camoFor(weaponId, optionalCamoId), cosmetics.skinFor(characterId), loadouts.list(), loadouts.get("Active"), unlocked.weapons(), unlocked.attachments(), and unlocked.perks(). Loadouts return {name,setup:{p,s,pa,sa,pk,g}}. Camos return {id,color,style,animated}. SpartanMod.assets.applyCamo(threeObject,stockWeaponId,{slots:{MaterialName:0},id}) applies a compatible owned camo to UV0. Leaves meshes without UVs and unselected materials alone. For a custom shader, read the descriptor and supply your own animation. await SpartanMod.importProfile(["loadouts"]) requires the declared profile:import permission and confirmation. Snapshot objects are frozen. The stock save never exists in the frame.',
  'MODULE API. Top-level scripts are ES modules loaded in list order; export onLoad(mod) and optionally onUnload(mod). Inside the stock engine use SpartanMod.hooks.before(name,fn), after(name,fn), or replace(name,(next,...args)=>...). after receives (result,...args); each registration returns an unsubscribe function. Hooks v1 names: world.startGame, world.endGame, world.buildWeapon, world.buildOperator, systems.damagePlayer, systems.throwEquipment, interface.showPause. Stock convenience game namespaces are documented below. Use raw source when the adapter doesn’t cover a behavior.',
  'SAVE AND NETWORK. await SpartanMod.load(), save(value), clearSave() use the existing save for this ID. SpartanMod.storage.mod and .player provide separate load/save/clear; .match(id) scopes by match. Await writes before leaving. Optional connections and network: permissions declare allowed HTTPS/WSS origins (HTTP/WS only on loopback). SpartanMod.net.openSocket(url) requires an allowed WebSocket origin. Servers must allow Origin: null. Set multiplayer.supported:true and hashes and packageHash on the root pack and its dependencies for private party matches. The party leader selects the mod and starts a private match through Party. The existing party carries the mod transfer, consent, hash checks and ready states. Register SpartanMod.net.onMatchStart(lobby=>...) and onMessage(({from,value})=>...). A guest uses net.send(value) to reach the host. The host uses net.send(value) to broadcast or net.send(value,playerId) for one player. net.lobby() returns the current roster; onLobby and onDisconnect observe updates. Implement gameplay synchronization for your Scripted modes. Vehicle Arena provides it. The party stays the only source of players. Only the trusted lobby shares opted-in display names and equipped cosmetic IDs. Stock matchmaking and stock rooms are unavailable. SHA-256 is lowercase hex; hash each file’s exact UTF-8 or binary bytes. packageHash hashes compact UTF-8 JSON [manifestWithoutFilesHashesOrPackageHash, [[path,"text" or MIME,sha256],...]], recursively sorted manifest object keys and rows sorted by path.',
  'STOCK GAME API. Coordinates are [x,y,z]. Register callbacks with game.events.onStart, onTick, onRender, onPlayerSpawn, onPlayerDeath, onBotSpawn, onDamage, onVehicleCollision, onKeyDown, onKeyUp or onMatchEnd. Most mutations need an active match. Rules: scoreLimit 1–100000, speed .05–10, damageMultiplier/playerDamageMultiplier/botDamageMultiplier/vehicleDamageMultiplier 0–20. World map keys: skyColor, fogColor, fogNear, fogFar, ambient, ambientColor, sunIntensity, sunColor. Entity types: bot, zombie, object/model/prop, collider, light, vehicle. Entity accessors: get/set Position, Velocity, Health, Team, Model; list(filter), get(id), spawn(type,position,options), despawn, setMaxHealth. Convenience models: box, sphere, cylinder, cone, OBJ. Vehicles: registerVehicle(definition), spawn(type,position,options), enter, exit, get, list, types, getSeat, damage, remove, setInput(id,{throttle,steering,brake}). registerVehicle accepts body:"kart" and bumper:true for momentum transfer; stats supports seats, size, health, topSpeed, acceleration, reverseSpeed, steering, traction, brake, crashDamage, mass, restitution, knockback and radius. Collision events supply a, b, source, target, speed and impulse. Shipped vehicle IDs: sports-car, truck, bike. Bots: list, spawn, remove, setEnabled/isEnabled, setCount/getCount, setBehaviour, setWeapons. Player: get/getPosition, teleport, get/setHealth, setMaxHealth, get/setWeapons, equipWeapon, get/setCamera, getInput. World: add/remove Collider, Model, Light, Prop, get/setGravity, get/setTimeOfDay, get/setMapSettings, getMap, isAreaClear, groundHeight. UI: keybinds, addMenu, addKeybind, addHudButton, addPauseMenuEntry, showToast. Read js/mod-game.js at the indexed lines for their options, argument shapes and defaults.',
  'BUILD REFERENCE. Lines are relative to each virtual file. '+JSON.stringify(modSourceReference,null,1),
  'CURRENT STOCK VALUES\n'+JSON.stringify(catalogue,null,1),
  'PACKAGE AND NATIVE CONTENT SCHEMA\n'+JSON.stringify(schema,null,1),
  'TYPESCRIPT DECLARATIONS\n'+modPackages.types,
  'NATIVE ADD-ON JSON EXAMPLE\n'+JSON.stringify(manifest,null,2)
 ].join('\n\n');
}
async function modLibraryUI(){
 const panel=$('#mods-panel'),list=$('#mods-library'),status=$('#mods-status'),zone=$('#mods-drop'),input=$('#mods-file');
 const storageKey='sd-mod-library-v1',library=new Map(),persisted=new Set();
 let importing=false,canPersist=true;
 const note=message=>{status.textContent=message};
 const button=(label,action)=>{
  const item=document.createElement('button');item.type='button';item.className='btn alt';item.textContent=label;item.onclick=action;return item;
 };
 const open=()=>{render();panel.showModal();$('#mods-browse').focus()};
 for(const button of $$('.mods-open'))button.onclick=open;
 $('#mods-close').onclick=()=>panel.close();
 const url=new URL(location.href);
 if(url.searchParams.get('mods')==='1'){
  const backTo=url.searchParams.get('modMenu');
  if(backTo==='mp'||backTo==='zm')setApp(backTo);
  url.searchParams.delete('mods');url.searchParams.delete('modMenu');
  try{history.replaceState(null,'',url)}catch{}
  open();note('Loading installed mods…');
 }
 $('#mods-browse').disabled=true;
 try{
  const saved=await modDatabase.list();
  for(const pack of saved){library.set(pack.id,pack);persisted.add(pack.id)}
 }catch{canPersist=false}
 try{
  const legacy=JSON.parse(localStorage.getItem(storageKey)||'[]');
  for(const pack of (Array.isArray(legacy)?legacy:[])){
   if(library.has(pack?.id))continue;
   try{modKit.validate(pack)}catch{continue}
   if(canPersist){await modDatabase.put(pack);persisted.add(pack.id)}
   library.set(pack.id,canPersist?modDatabase.describe(pack):pack);
  }
  if(canPersist)localStorage.removeItem(storageKey);
 }catch{}
 if(panel.open){render();note('');$('#mods-browse').focus()}
 $('#mods-browse').disabled=false;
 function render(){
  list.replaceChildren();
  if(!library.size){const empty=document.createElement('p');empty.textContent='No mods installed.';list.append(empty);return}
  for(const pack of library.values()){
   const card=document.createElement('article'),header=document.createElement('header'),name=document.createElement('h3'),description=document.createElement('p');
   name.textContent=pack.name;description.textContent=[pack.author,pack.description].filter(Boolean).join(' · ');
   const game=pack.game??conversionFormat.hasGame(pack);
   const storm=pack.stormfront===true||conversionFormat.hasStormfront(pack);
   header.append(name,button(selectedPartyMod?.id===pack.id&&partyActive?'Disable':'Enable',()=>activate(pack)));
   header.append(button('Remove',async()=>{
    if(!confirm('Remove '+pack.name+' from the mod library?'))return;
    try{
     if(persisted.has(pack.id))await modDatabase.remove(pack.id);
     if(selectedPartyMod?.id===pack.id){selectedPartyMod=null;modPartyButton()}
     persisted.delete(pack.id);library.delete(pack.id);render();
     note('Removed '+pack.name+'.');$('#mods-browse').focus();
    }catch(error){note('Could not remove this mod. '+error.message)}
   }));
   card.append(header);if(description.textContent)card.append(description);
   const content=document.createElement('p');
   content.textContent=[...(pack.playlists||[]).map(playlist=>playlist.name),pack.engine?'Engine mod':game?'Custom game':'',storm?'Stormfront':''].filter(Boolean).join(' · ');
   if(content.textContent)card.append(content);
   const permissions=document.createElement('p');
   permissions.textContent=(pack.permissions||modPermissions(pack)).join(' · ');
   card.append(permissions);
   list.append(card);
  }
 }
 async function add(pack){
  validateInstalledMod(pack);
  if(pack.version===4)await modPackages.verify(pack);
  const previous=library.get(pack.id);
  const message=(previous?'Replace ':'Install ')+pack.name+'?\n\nPermissions: '+modPermissions(pack).join(', ')+
   '\nStock progression is paused while the mod runs.';
  if(!confirm(message)){note('Installation cancelled.');return}
  if(!canPersist)throw Error('Browser storage is unavailable. Enable site storage to install this mod.');
  await modDatabase.put(pack);
  persisted.add(pack.id);library.set(pack.id,modDatabase.describe(pack));render();
  note((previous?'Updated ':'Installed ')+pack.name+'. Choose Enable to play.');
 }
 async function importFile(files){
  if(importing||!files.length)return;
  if(files.length!==1){note('Drop one .sdmod file at a time.');return}
  const file=files[0];
  if(!/\.sdmod$/i.test(file.name)){note('Choose a file ending in .sdmod.');return}
  importing=true;note('Reading '+file.name+'…');
  try{
   await add(await modPackages.read(file));
  }catch(error){note(error.message)}finally{importing=false}
 }
 async function activate(pack){
  if(partyActive){
   if(!isHost){note('The party leader selects the mod.');return}
   const owner=net;
   let supports;
   try{supports=pack.multiplayer??(await modDatabase.read(pack.id))?.multiplayer?.supported}
   catch(error){note(error.message);return}
   if(!partyActive||!isHost||owner!==net)return;
   if(!supports){note('This mod does not support private multiplayer.');return}
   selectedPartyMod=selectedPartyMod?.id===pack.id?null:pack;
   partyStatus(selectedPartyMod?'Selected '+pack.name+'. Start a private match to bring the party.':'No mod selected for the party.');
   render();panel.close();openGameParty();return;
  }
  if(net||netOn){note('Leave your online match before enabling a mod.');return}
  try{
   await enableInstalledMod(pack);
  }catch(error){note('Could not enable this mod. '+error.message)}
 }
 $('#mods-browse').onclick=()=>input.click();
 input.onchange=()=>{importFile(input.files);input.value=''};
 panel.addEventListener('dragover',event=>{
  if(event.dataTransfer.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';zone.classList.add('dragging')}
 });
 panel.addEventListener('dragleave',event=>{if(!panel.contains(event.relatedTarget))zone.classList.remove('dragging')});
 panel.addEventListener('drop',event=>{event.preventDefault();zone.classList.remove('dragging');importFile(event.dataTransfer.files)});
 $('#mods-prompt').onclick=async()=>{
  const prompt=modAuthorPrompt();
  const fallback=$('#mods-prompt-text');
  try{await navigator.clipboard.writeText(prompt);fallback.hidden=true;note('Prompt copied. Paste it into an AI chat with your mod idea.')}
  catch{fallback.value=prompt;fallback.hidden=false;fallback.focus();fallback.select();note('Copy the selected prompt and paste it into an AI chat with your mod idea.')}
 };
}

if(!window.SD_ENGINE_MOD&&!document.querySelector('#conversion-frame')){
 window.SDPartyModRouter={label:modPartyLabel,mounted:modPartyMounted,start:startPartyMod,exit:modPartyExit,
  receive:receivePartyMod,reset:modPartyReset,lost:modPartyConnectionLost,button:modPartyButton,
  beforeStockMatch:()=>localModSession?.close(false)};
}

addEventListener('sd-ready',async()=>{
 if(window.SD_SPLIT||window.SD_ENGINE_MOD&&!window.SD_MOD_SESSION)return;
 if(window.SD_ENGINE_MOD&&document.querySelector('#menu')){
  document.body.classList.add('mod-session','script-mod-session');
  document.body.classList.toggle('mod-campaign',window.SD_MOD_CAMPAIGN_AVAILABLE);
  for(const [selector,text] of [['#go','Play local'],['#hmp .home-mode > span','Local arena matches with bots'],['#hz .home-mode > span','Solo survival']]){
   const label=$(selector);
   if(label)label.textContent=text;
  }
 }
 if(window.SD_ENGINE_MOD&&window.__SD_MOD_CONTENT){
  try{
   const pack=window.__SD_MOD_CONTENT;
   delete window.__SD_MOD_CONTENT;
   modKit.validate(pack);
   if(pack.overrides?.length)modApplyOverrides(pack);
   modInstall(pack);
  }catch(error){
   console.error('Could not enable the mod',error);
   const alert=document.createElement('p');alert.className='sd-script-error';alert.setAttribute('role','alert');
   alert.textContent='Could not enable mod content. '+error.message;document.body.append(alert);
   return;
  }
 }
 if(window.SD_ENGINE_MOD){
  modInstallHooks();
  sdGameRuntime?.bindVehicleParty();
 }else await modLibraryUI();
});


/* Native map edits use packaged data and the stock map's usual entry points. */
function modImageAsset(pack,path,label){
 const asset=pack.files&&hasOwn(pack.files,path)&&pack.files[path];
 if(!asset||!['image/png','image/jpeg','image/webp'].includes(asset.type)||
    !asset.base64||asset.base64.length>2800000){
  throw new Error(label+' needs a packaged PNG, JPEG, or WebP image under 2 MB at '+path+'.');
 }
 return asset;
}

function modObjAsset(pack,path,label,maxTriangles=30000,v4=false){
 const source=pack.files&&hasOwn(pack.files,path)&&pack.files[path];
 if(typeof source!=='string'||!v4&&source.length>1800000||!/\.obj$/i.test(path)){
  throw new Error(label+' needs a packaged OBJ text file'+(v4?'':' under 1.8 MB')+' at '+path+'.');
 }
 const points=[],texcoords=[],positions=[],uv=[];
 const invalid=()=>{throw new Error(label+' has invalid OBJ geometry in '+path+'.')};
 const index=(text,length,optional=false)=>{
  if(optional&&!text)return -1;
  const n=Number(text),i=n>0?n-1:length+n;
  if(!Number.isSafeInteger(n)||n===0||i<0||i>=length)invalid();
  return i;
 };
 for(const line of source.split(/\r?\n/)){
  const trim=line.split('#',1)[0].trim();
  if(!trim)continue;
  const [type,...fields]=trim.split(/\s+/);
  if(type==='v'||type==='vt'){
   const count=type==='v'?3:2,values=fields.slice(0,count).map(Number);
   if(values.length!==count||values.some(n=>!Number.isFinite(n)||Math.abs(n)>1e5))invalid();
   (type==='v'?points:texcoords).push(values);
  }else if(type==='f'){
   if(fields.length<3||fields.length>64)invalid();
   const face=fields.map(part=>{
    const [vertex,texture]=part.split('/');
    return [index(vertex,points.length),index(texture,texcoords.length,true)];
   });
   for(let k=1;k<face.length-1;k++){
    for(const [v,t] of [face[0],face[k],face[k+1]]){
     positions.push(...points[v]);uv.push(...(texcoords[t]||[0,0]));
    }
   }
   if(positions.length>maxTriangles*9)throw new Error('OBJ triangle budget exceeded by '+path+' in '+label+'.');
  }
 }
 if(!positions.length)invalid();
 return {positions,uv};
}

function modTexture(pack,path){
 const {type,base64}=modImageAsset(pack,path,pack.name);
 const texture=new THREE.TextureLoader().load('data:'+type+';base64,'+base64);
 texture.encoding=THREE.sRGBEncoding;
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.anisotropy=Math.min(4,R.capabilities.getMaxAnisotropy());
 return texture;
}

function modPaintMaterial(surface,color,vertexColors){
 const id=color+'/'+vertexColors;
 let material=surface.materials.get(id);
 if(!material){
  const common={color,map:surface.texture,vertexColors};
  material=LX.pbr
    ?LX.patch(new THREE.MeshStandardMaterial({...common,roughness:surface.roughness??.85,metalness:surface.metalness??0}))
    :new THREE.MeshLambertMaterial(common);
  surface.materials.set(id,material);
 }
 return material;
}

function modPaintAt(patch,surface,x,z){
 const edits=patch.textures.get(surface);
 if(!edits)return null;
 let fallback=null;
 for(let i=edits.length-1;i>=0;i--){
  const item=edits[i];
  if(item.at&&Math.hypot(x-item.at[0],z-item.at[1])<=item.radius)return item;
  if(!item.at&&!fallback)fallback=item;
 }
 return fallback;
}

function modPatchPart(part,visual){
 const [x,z]=part.at,[w,h,d]=part.size,y=part.elevation||0,color=modColor(part.color);
 if(!visual)return [x,z,w,d,y+h,y,color,part.material];
 const shape={box:'b',cylinder:'c',sphere:'s',cone:'k'}[part.shape||'box'];
 const kind=shape==='b'&&part.material==='glow'?'e':shape==='b'&&part.material==='glass'?'g':shape;
 return [x,z,w,d,y+h,y,color,kind,part.material];
}

function installMapPatches(pack){
 for(const patch of pack.mapPatches||[]){
  const map=MAPS[currentMapName(patch.map)],build=map.b,deco=map.deco;
  const excludes=regions=>item=>!(regions||[]).some(region=>Math.hypot(item[0]-region.at[0],item[1]-region.at[1])<=region.radius);
  const allowedBoxes=excludes(patch.removeBoxes),allowedProps=excludes(patch.removeProps);
  const boxes=(patch.boxes||[]).map(part=>modPatchPart(part,false));
  const props=(patch.props||[]).map(part=>modPatchPart(part,true));
  const paint=(style,id)=>({...style,id,texture:modTexture(pack,style.file),materials:new Map()});
  const textures=new Map();
  for(const [id,style] of (patch.textures||[]).entries()){
   const items=textures.get(style.surface)||[];
   items.push(paint(style,id));
   textures.set(style.surface,items);
  }
  const objFiles=new Map();
  const models=(patch.models||[]).map(model=>{
   let data=objFiles.get(model.file);
   if(!data){data=modObjAsset(pack,model.file,patch.map);objFiles.set(model.file,data)}
   return {...model,data,paint:model.texture?paint({file:model.texture},model.file):null};
  });
  map.modMapPatch={textures,ground:patch.groundTexture?paint(patch.groundTexture,'ground'):null,models};
  if(patch.sky)map.sky=modColor(patch.sky);
  if(patch.ground)map.gr=modColor(patch.ground);
  if(patch.wall)map.bc=modColor(patch.wall);
  if(patch.surface)map.gt=patch.surface;
  modMapGameplay(map,patch);
  if(patch.replaceProps){map.deco=null;map.facade=false}
  else if(deco&&patch.removeProps?.length)map.deco=function(){return deco.call(this).filter(allowedProps)};
  if(patch.replaceBoxes||patch.replaceProps||boxes.length||props.length||patch.removeBoxes?.length||patch.removeProps?.length){
   map.b=function(){
    const stock=build.call(this)||[];
    this._v=[...(patch.replaceProps?[]:(this._v||[]).filter(allowedProps)),...props];
    return [...(patch.replaceBoxes?[]:stock.filter(allowedBoxes)),...boxes];
   };
  }
 }
}

function modBuildMapModels(patch,root){
 for(const model of patch.models){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(model.data.positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(model.data.uv,2));
  geometry.computeVertexNormals();
  const color=model.color?modColor(model.color):0xffffff;
  const material=model.paint?modPaintMaterial(model.paint,color,false):
   LX.pbr?new THREE.MeshStandardMaterial({color,roughness:.82}):new THREE.MeshLambertMaterial({color});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(model.at[0],model.elevation||0,model.at[1]);
  mesh.scale.setScalar(model.scale||1);mesh.rotation.y=(model.rotation||0)*Math.PI/180;
  mesh.castShadow=mesh.receiveShadow=true;
  if(!model.paint)mesh.userData.mapResources=[];
  root.add(mesh);
 }
}
