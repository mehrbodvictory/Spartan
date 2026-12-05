/* .sdmod v4 package reader. This runs in the trusted installer before any mod code runs. */
const modPackages=(()=>{
 const maxBytes=512*1024*1024;
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),encoder=new TextEncoder();
 const pathPattern=/^[a-zA-Z0-9_@.-]+(?:\/[a-zA-Z0-9_@.-]+)*$/;
 const pathOK=name=>typeof name==='string'&&pathPattern.test(name)&&!name.split('/').some(part=>part==='.'||part==='..');
 const textTypes=new Set(['html','css','js','mjs','json','gltf','obj','mtl','svg','txt','csv','glsl','wgsl','vert','frag']);
 const media={
  glb:'model/gltf-binary',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',ktx2:'image/ktx2',
  ogg:'audio/ogg',mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac',webm:'video/webm',mp4:'video/mp4',
  ttf:'font/ttf',woff2:'font/woff2',wasm:'application/wasm'
 };
 const ext=name=>name.split('.').at(-1).toLowerCase();
 const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const sha=/^[0-9a-f]{64}$/;
 const idPattern=/^[a-z][a-z0-9-]*$/;
 const permissions=new Set(['profile:read','profile:import','audio','engine-hooks','unsafe-balance','raw-engine-patches','shaders']);
 const base64=bytes=>{
  if(bytes.toBase64)return bytes.toBase64();
  let data='';
  for(let offset=0;offset<bytes.length;offset+=24576)data+=btoa(String.fromCharCode(...bytes.subarray(offset,offset+24576)));
  return data;
 };
 const bytes=file=>typeof file==='string'?encoder.encode(file):
  Uint8Array.fromBase64?Uint8Array.fromBase64(file.base64):Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));
 async function inflate(data,expected){
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const result=new Uint8Array(expected);
  let length=0;
  try{
   while(true){
    const {value,done}=await reader.read();
    if(done)break;
    if(length+value.length>expected)throw Error('ZIP entry exceeds its declared size.');
    result.set(value,length);length+=value.length;
   }
   if(length!==expected)throw Error('ZIP entry does not match its declared size.');
   return result;
  }finally{await reader.cancel()}
 }
 const crcTable=Uint32Array.from({length:256},(_,value)=>{
  for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);
  return value;
 });
 function crc32(data){
  let crc=0xffffffff;
  for(const byte of data)crc=(crc>>>8)^crcTable[(crc^byte)&255];
  return (crc^0xffffffff)>>>0;
 }
 async function readZip(buffer,limit){
  const data=new Uint8Array(buffer),view=new DataView(buffer);
  const u16=offset=>view.getUint16(offset,true),u32=offset=>view.getUint32(offset,true);
  let end=data.length-22;
  const floor=Math.max(0,end-65535);
  while(end>=floor&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==data.length))end--;
  if(end<floor)throw Error('Missing ZIP directory.');
  const count=u16(end+10),directory=u32(end+16),directorySize=u32(end+12);
  if(u16(end+4)||u16(end+6)||u16(end+8)!==count||directory+directorySize!==end)throw Error('Use a single-volume ZIP archive.');
  let total=0,cursor=directory,manifest;
  const files=Object.create(null),seen=new Set();
  for(let i=0;i<count;i++){
   if(cursor+46>end||u32(cursor)!==0x02014b50)throw Error('Invalid ZIP directory entry.');
   const flags=u16(cursor+8),method=u16(cursor+10),crc=u32(cursor+16),packed=u32(cursor+20),size=u32(cursor+24);
   const length=u16(cursor+28),offset=u32(cursor+42),nameStart=cursor+46;
   cursor=nameStart+length+u16(cursor+30)+u16(cursor+32);
   if(cursor>end)throw Error('Truncated ZIP directory entry.');
   const name=decoder.decode(data.subarray(nameStart,nameStart+length));
   if(name.endsWith('/')&&pathOK(name.slice(0,-1))&&size===0)continue;
   if(!pathOK(name)||seen.has(name))throw Error('Invalid or duplicate ZIP path '+name+'.');
   seen.add(name);
   if(flags&1||![0,8].includes(method)||offset+30>directory||u32(offset)!==0x04034b50||u16(offset+8)!==method)
    throw Error('Use stored or deflated ZIP files without encryption. Check '+name+'.');
   const start=offset+30+u16(offset+26)+u16(offset+28);
   total+=size;
   if(start+packed>directory||total>limit)throw Error('ZIP contents exceed the mod size limit or are truncated.');
   const compressed=data.subarray(start,start+packed),decoded=method===0?compressed:await inflate(compressed,size);
   if(decoded.length!==size||crc32(decoded)!==crc)throw Error('ZIP integrity check failed for '+name+'.');
   if(name==='manifest.json'){manifest=JSON.parse(decoder.decode(decoded));continue}
   files[name]=textTypes.has(ext(name))?decoder.decode(decoded):{base64:base64(decoded),type:media[ext(name)]||'application/octet-stream'};
  }
  if(cursor!==end||!plain(manifest)||manifest.version!==4||Object.hasOwn(manifest,'files'))throw Error('A v4 ZIP needs manifest.json at its root and separate packaged files.');
  return {...manifest,files:{...files}};
 }
 function declaredOrigins(pack){
  return [...new Set([...(pack.connections||[]),...(pack.permissions||[]).filter(value=>value.startsWith('network:')).map(value=>value.slice(8))])];
 }
 function validate(pack){
  const {mode,permissions:requested=[],content=[],hashes,packageHash,multiplayer}=pack;
  if(mode!==undefined&&!['addon','total-conversion'].includes(mode))throw Error('mode must be addon or total-conversion.');
  if(pack.connections!==undefined&&!Array.isArray(pack.connections))throw Error('connections must contain server origins.');
  if(!Array.isArray(requested)||requested.some(value=>typeof value!=='string'||!permissions.has(value)&&!value.startsWith('network:')))throw Error('Unknown mod permission.');
  if(!Array.isArray(content)||content.some(pattern=>typeof pattern!=='string'||!pathOK(pattern.replace('*.json','placeholder.json'))||!pattern.endsWith('.json')))
   throw Error('content must list JSON paths or patterns such as content/*.json.');
  if(pack.registry!==undefined&&!plain(pack.registry))throw Error('registry must map IDs to definitions.');
  if(pack.overrides!==undefined&&(!Array.isArray(pack.overrides)||pack.overrides.some(change=>
   !plain(change)||typeof change.override!=='string'||!/^[a-z][a-z0-9-]*:.+$/i.test(change.override)||
   !['replace','merge','remove','patch'].includes(change.op||'replace')||
   (change.op==='patch'?(!Array.isArray(change.patches)||change.patches.some(edit=>
    !plain(edit)||!['add','replace','remove'].includes(edit.op)||typeof edit.path!=='string'||!edit.path.startsWith('/')||
    edit.op!=='remove'&&!Object.hasOwn(edit,'value'))):
    change.op!=='remove'&&(typeof change.with!=='string'&&!Object.hasOwn(change,'value'))))))
   throw Error('Use overrides entries with an override ID and replace, merge, remove or patch operations.');
  if(pack.assetOverrides!==undefined&&(!plain(pack.assetOverrides)||Object.entries(pack.assetOverrides).some(([id,path])=>!pathOK(id)||!pathOK(path)||!Object.hasOwn(pack.files||{},path))))throw Error('assetOverrides must map virtual paths to packaged files.');
  if(pack.entry!==undefined&&(!pathOK(pack.entry)||typeof pack.files?.[pack.entry]!=='string'))throw Error('entry must point to a packaged HTML text file.');
  if(mode==='total-conversion'&&!pack.entry&&!pack.engine?.page)throw Error('A total conversion needs its own entry or engine.page.');
  if(multiplayer!==undefined){
   if(!plain(multiplayer)||typeof multiplayer.supported!=='boolean')throw Error('multiplayer.supported must be true or false.');
  const {minPlayers=1,maxPlayers=16,requiredOnAllClients,serverAuthoritative,customPartyUI}=multiplayer;
   if(!Number.isInteger(minPlayers)||!Number.isInteger(maxPlayers)||minPlayers<1||maxPlayers>16||minPlayers>maxPlayers)
    throw Error('Multiplayer needs a player range from 1 to 16.');
  if([requiredOnAllClients,serverAuthoritative,customPartyUI].some(value=>value!==undefined&&typeof value!=='boolean'))
    throw Error('Multiplayer flags must be true or false.');
  }
  if((hashes!==undefined&&(!plain(hashes)||Object.entries(hashes).some(([path,value])=>!pathOK(path)||!sha.test(value))))||
    (packageHash!==undefined&&!sha.test(packageHash)))throw Error('Use lowercase SHA-256 hex for hashes and packageHash.');
  for(const key of ['dependencies','localization','budget'])if(pack[key]!==undefined&&!plain(pack[key]))throw Error(key+' must be an object.');
  if(Object.entries(pack.budget||{}).some(([key,value])=>
   !['entities','triangles','drawCalls','textureMemoryMB','audioMemoryMB','scriptTimeMs'].includes(key)||!Number.isSafeInteger(value)||value<1))
   throw Error('Budget values must be positive integers for entities, triangles, drawCalls, textureMemoryMB, audioMemoryMB or scriptTimeMs.');
  if(Object.entries(pack.dependencies||{}).some(([id,range])=>!idPattern.test(id)||typeof range!=='string'||!range.trim()))
   throw Error('dependencies must map mod IDs to version ranges.');
  for(const key of ['conflicts','loadAfter'])if(pack[key]!==undefined&&(!Array.isArray(pack[key])||pack[key].some(id=>typeof id!=='string'||!idPattern.test(id))))throw Error(key+' must contain mod IDs.');
  for(const key of ['license','homepage','thumbnail','engineVersion','modVersion'])if(pack[key]!==undefined&&typeof pack[key]!=='string')throw Error(key+' must be text.');
 }
 async function integrity(pack){
  if(!globalThis.crypto?.subtle)throw Error('SHA-256 verification requires a secure browser context.');
  const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
  const files=Object.entries(pack.files||{}).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const table=[];
  for(const [path,file] of files){
   const hash=await digest(bytes(file));
   table.push([path,typeof file==='string'?'text':file.type,hash]);
  }
  const {files:unusedFiles,hashes:unusedHashes,packageHash,...manifest}=pack;
  function ordered(value){
   if(Array.isArray(value))return value.map(ordered);
   if(plain(value))return Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])]));
   return value;
  }
  return {hashes:Object.fromEntries(table.map(([path,,hash])=>[path,hash])),
   packageHash:await digest(encoder.encode(JSON.stringify([ordered(manifest),table])))};
 }
 async function verify(pack){
  if(pack.multiplayer?.supported&&(!pack.hashes||!pack.packageHash))throw Error('Multiplayer mods require per-file hashes and a package hash.');
  if(!pack.hashes&&!pack.packageHash)return;
  const expected=await integrity(pack);
  if(pack.hashes){
   if(Object.keys(pack.hashes).length!==Object.keys(expected.hashes).length)throw Error('hashes must cover every packaged file.');
   for(const [path,hash] of Object.entries(expected.hashes)){
    if(pack.hashes[path]!==hash)throw Error('SHA-256 mismatch for '+path+'.');
   }
  }
  if(pack.packageHash&&expected.packageHash!==pack.packageHash)throw Error('Mod package SHA-256 mismatch.');
 }
 function resolveContent(pack,sections){
  if(pack.version!==4)return pack;
  const parsed=new Map(),active=new Set();
  function resolve(value){
   if(Array.isArray(value))return value.map(resolve);
   if(!plain(value))return value;
   if(Object.keys(value).length===1&&typeof value.$ref==='string')return read(value.$ref);
   return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,resolve(item)]));
  }
  function read(path){
   if(!pathOK(path)||!Object.hasOwn(pack.files||{},path)||typeof pack.files[path]!=='string')throw Error('Missing JSON content file '+path+'.');
   if(active.has(path))throw Error('Circular JSON reference at '+path+'.');
   if(parsed.has(path))return parsed.get(path);
   active.add(path);
   try{
    let value;
    try{value=JSON.parse(pack.files[path])}catch{throw Error('Invalid JSON in '+path+'.')}
    const resolved=resolve(value);parsed.set(path,resolved);return resolved;
   }finally{active.delete(path)}
  }
  const keys=[...sections,'stormfront','registry','overrides'];
  const output={...pack};
  function merge(key,value){
   if(sections.includes(key)||key==='overrides'){
    if(!Array.isArray(value))throw Error(key+' content must be an array.');
    output[key]=[...(output[key]||[]),...value];
   }else{
    if(!plain(value))throw Error(key+' content must be an object.');
    output[key]=Object.fromEntries([...Object.entries(output[key]||{}),...Object.entries(value).map(([kind,items])=>[
     kind,key==='stormfront'&&Array.isArray(items)&&Array.isArray(output[key]?.[kind])?[...output[key][kind],...items]:items
    ])]);
   }
  }
  for(const key of keys)if(Object.hasOwn(pack,key))output[key]=resolve(pack[key]);
  const paths=new Set();
  for(const pattern of pack.content||[]){
   if(!pattern.includes('*')){paths.add(pattern);continue}
   const [prefix,suffix]=pattern.split('*');
   for(const path of Object.keys(pack.files||{}).sort()){
    if(path.startsWith(prefix)&&path.endsWith(suffix)&&!path.slice(prefix.length).includes('/'))paths.add(path);
   }
  }
  for(const path of paths){
   const data=read(path);
   if(!plain(data)||Object.keys(data).some(key=>!keys.includes(key)))throw Error(path+' must contain named content sections: '+keys.join(', ')+'.');
   for(const [key,value] of Object.entries(data))merge(key,value);
  }
  return output;
 }
 function matches(version,range){
  // Stable releases and the most common semver range forms. Prereleases may be pinned exactly.
  if(version===range.trim())return true;
  const current=/^(\d+)\.(\d+)\.(\d+)(?:\+[\w.-]+)?$/.exec(version);
  if(!current)return false;
  const numbers=current.slice(1).map(Number);
  const compare=other=>numbers[0]-other[0]||numbers[1]-other[1]||numbers[2]-other[2];
  return range.split('||').some(group=>{
   const terms=group.trim().split(/[\s,]+/);
   return terms.every(term=>{
    if(['*','x','X'].includes(term))return true;
    const parsed=/^(>=|<=|>|<|=|\^|~)?(\d+)(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?$/.exec(term);
    if(!parsed)throw Error('Unsupported version range '+range+'.');
    const [,op,major,minor,patch]=parsed,required=[major,minor,patch].map(value=>Number(value)||0);
    const difference=compare(required);
    switch(op){
     case '>=':return difference>=0;
     case '<=':return difference<=0;
     case '>':return difference>0;
     case '<':return difference<0;
     case '^':return difference>=0&&compare(major!=='0'?[required[0]+1,0,0]:required[1]?[0,required[1]+1,0]:[0,0,required[2]+1])<0;
     case '~':return difference>=0&&compare(minor?[required[0],required[1]+1,0]:[required[0]+1,0,0])<0;
     default:return [major,minor,patch].every((part,index)=>part===undefined||/[xX*]/.test(part)||Number(part)===numbers[index]);
    }
   });
  });
 }
 async function order(root,read,validatePack){
  const installed=new Map([[root.id,root]]);
  async function collect(pack){
   for(const [id,range] of Object.entries(pack.dependencies||{})){
    if(!installed.has(id)){
     const dependency=await read(id);
     if(!dependency)throw Error(pack.name+' needs '+id+' '+range+'. Install it before enabling this mod.');
     if(dependency.version!==4)throw Error('Dependency '+id+' needs a v4 package.');
     validatePack(dependency);
     installed.set(id,dependency);
     await collect(dependency);
    }
    if(!matches(installed.get(id).modVersion||'1.0.0',range))throw Error(pack.name+' needs '+id+' '+range+'. Installed: '+(installed.get(id).modVersion||'1.0.0')+'.');
   }
  }
  await collect(root);
  const active=new Set(),ordered=new Set();
  function visit(pack){
   if(ordered.has(pack))return;
   if(active.has(pack))throw Error('Circular dependency or loadAfter order at '+pack.id+'.');
   active.add(pack);
   for(const conflict of pack.conflicts||[])if(installed.has(conflict))throw Error(pack.name+' conflicts with '+installed.get(conflict).name+'.');
   for(const id of new Set([...Object.keys(pack.dependencies||{}),...(pack.loadAfter||[])])){
    if(installed.has(id))visit(installed.get(id));
   }
   active.delete(pack);
   ordered.add(pack);
  }
  visit(root);
  return [...ordered];
 }
 async function read(file,limit=maxBytes){
  if(file.size>limit)throw Error('Mod exceeds the '+Math.floor(limit/1048576)+' MB package size limit.');
  const prefix=new Uint8Array(await file.slice(0,4).arrayBuffer());
  if(prefix[0]===0x50&&prefix[1]===0x4b)return readZip(await file.arrayBuffer(),limit);
  try{return JSON.parse(await file.text())}catch{throw Error('Invalid JSON. Check for trailing commas or Markdown code fences.')}
 }
 const types=`export {};
declare global {
 type SDVector3 = readonly [number, number, number];
 interface SDLoadout {
   readonly name: string;
   readonly setup: Readonly<{p: string; s: string|null; pa: readonly string[];
     sa: readonly string[]; pk: readonly string[]; g: string|null}>;
 }
 interface SDCamo { readonly id: string; readonly color: string; readonly style: string; readonly animated?: boolean }
 interface SDProfile {
   readonly name: string;
   readonly emblem: string;
   readonly levelBadge: Readonly<{level: number; prestige: number; master: boolean}>;
   readonly settings: Readonly<Record<string, unknown>>;
   readonly cosmetics: {
     owned(): Readonly<Record<string, unknown>>;
     equipped(): Readonly<Record<string, unknown>>;
     camoFor(weaponId: string, camoId?: string): SDCamo|null;
     skinFor(characterId?: string): string|null;
   };
   readonly loadouts: {list(): readonly SDLoadout[]; get(name: string): SDLoadout|null};
   readonly unlocked: {weapons(): readonly string[]; attachments(): readonly string[]; perks(): readonly string[]};
 }
 interface SDSave {
   load<T = unknown>(): Promise<T|undefined>;
   save<T>(value: T): Promise<void>;
   clear(): Promise<void>;
 }
 interface SDHooks {
   readonly version: 1;
   readonly names: readonly string[];
   before(name: string, callback: (...args: any[]) => void): () => boolean;
   after(name: string, callback: (result: any, ...args: any[]) => void): () => boolean;
   replace(name: string, callback: (next: (...args: any[]) => any, ...args: any[]) => any): () => boolean;
 }
 type SDUISurface = 'home'|'menu'|'hud'|'pause'|'results';
 interface SDMatchContext { readonly mode: string; readonly map: string; readonly playlist: string|null; readonly time: number }
 interface SDZoneEvent {
   readonly zone: string;
   readonly name: string;
   readonly entity: {readonly id: string; readonly type: string; readonly position: SDVector3};
 }
 interface SDMapInfo {
   readonly id: string; readonly name: string; readonly halfSize: number;
   readonly mode: string; readonly zombies: boolean; readonly spawns: readonly (readonly [number,number])[];
   readonly modes: readonly string[]; readonly stock: boolean; readonly extends: string|null;
 }
 type SDMapPoint = readonly [x: number, z: number];
 interface SDZombieDoor {
   at: SDMapPoint; name: string; size: readonly [width: number, depth: number]; cost: number;
   rooms: readonly [number, number]; material?: 'wood'|'stone'|'iron'|'glass'|'airlock'; approach?: SDMapPoint;
 }
 type SDZombiePerk = 'rev'|'vit'|'quick'|'dbl'|'stam'|'mule'|'crypt';
 type SDZombieStation = {at: SDMapPoint; facing?: 'N'|'S'|'E'|'W'} &
   ({kind: 'wall'; weapon: string; cost?: number} | {kind: SDZombiePerk|'pap'|'box'|'ammo'});
 interface SDZombieWave {
   readonly round: number; readonly phase: 'prep'|'active'; readonly pending: number;
   readonly alive: number; readonly paused: boolean;
 }
 interface SDKeyEvent {
   readonly code: string; readonly key: string; readonly repeat: boolean; readonly alt: boolean;
   readonly ctrl: boolean; readonly shift: boolean; readonly meta: boolean;
 }
 interface SDModelSpec {
   primitive?: 'box'|'sphere'|'cylinder'|'cone'|'obj'; size?: SDVector3; color?: number|string; file?: string;
 }
 interface SDEntityInfo {
   readonly id: string; readonly name: string; readonly type: string; readonly team: string;
   readonly position: SDVector3; readonly velocity: SDVector3; readonly health: number|null;
   readonly maxHealth: number|null; readonly model: SDModelSpec|null; readonly alive: boolean;
 }
 interface SDSpawnOptions {name?: string; health?: number; team?: string}
 interface SDNPCSpawnOptions extends SDSpawnOptions {
   difficulty?: number; shield?: number; weapon?: string; brute?: boolean; model?: SDModelSpec;
   behaviour?: 'normal'|'passive'|'idle'|((bot: SDEntityInfo, dt: number) => unknown);
 }
 interface SDWeaponState {
   readonly id: string; readonly magazine: number; readonly reserve: number; readonly maxMagazine: number;
   readonly equipped: boolean; readonly packAPunch: number;
 }
 interface SDRoundStatus {
   readonly number: number; readonly map: string; readonly modifier: string|null;
   readonly phase: 'ready'|'live'|'result'; readonly winner: string|null; readonly reason: string|null;
   readonly remaining: number|null; readonly alive: readonly string[];
 }
 interface SDVehicleInput { throttle?: number; steering?: number; brake?: boolean }
 interface SDVehicleDefinition {
   id: string; name: string; body?: 'stock'|'kart'; bumper?: boolean; model?: unknown;
   stats?: Partial<Record<'seats'|'health'|'topSpeed'|'acceleration'|'reverseSpeed'|'steering'|'traction'|
     'brake'|'crashDamage'|'mass'|'restitution'|'knockback'|'radius',number>> & {size?: SDVector3};
 }
 interface SDGame {
   readonly version: 1;
   readonly events: Readonly<{
     onKeyDown(callback: (event: SDKeyEvent) => unknown): () => boolean;
     onKeyUp(callback: (event: SDKeyEvent) => unknown): () => boolean;
     onZombieWaveStart(callback: (wave: SDZombieWave) => unknown): () => boolean;
     onZombieWaveEnd(callback: (wave: SDZombieWave) => unknown): () => boolean;
     [event: string]: (callback: (...args: any[]) => unknown) => () => boolean;
   }>;
   readonly entities: Readonly<{
     spawn(type: 'bot'|'zombie', position: SDVector3, options?: SDNPCSpawnOptions): string;
     spawn(type: 'model'|'prop', position: SDVector3, options: SDSpawnOptions &
       {model: SDModelSpec; heading?: number; velocity?: SDVector3}): string;
     spawn(type: 'collider', position: SDVector3, options: {size: SDVector3}): string;
     spawn(type: 'light', position: SDVector3, options?: SDSpawnOptions &
       {color?: number|string; intensity?: number; distance?: number}): string;
     spawn(type: 'vehicle', position: SDVector3, options: SDSpawnOptions &
       {vehicle: string; model?: SDModelSpec; heading?: number; color?: number|string; camo?: {weapon: string; id?: string}}): string;
     get(id: string): SDEntityInfo|null;
     list(filter?: {type?: string; team?: string; alive?: boolean}): SDEntityInfo[];
     despawn(id: string): boolean;
     [method: string]: (...args: any[]) => unknown;
   }>;
   readonly bots: Readonly<Record<string, (...args: any[]) => unknown>>;
   readonly player: {getPosition(): SDVector3|null; teleport(position: SDVector3): unknown;
     getWeapons(): SDWeaponState[];
     setWeapons(weapons: ReadonlyArray<string | {id: string; magazine?: number; reserve?: number}>): SDWeaponState[];
     setVisual(object: any|null, options?: {offset?: number}): boolean; [method: string]: unknown};
   readonly vehicles: Readonly<{
     registerVehicle(definition: SDVehicleDefinition): string;
     setInput(id: string, input: SDVehicleInput|null): boolean;
     setDriverModel(id: string, model: any|null, offset?: SDVector3): boolean;
     [method: string]: (...args: any[]) => unknown;
   }>;
   readonly world: Readonly<{
     addObject3D(object: any, position: SDVector3, options?: {name?: string; team?: string; health?: number}): string;
     addZone(position: SDVector3, size: SDVector3, options?: {name?: string; types?: ('player'|'bot'|'zombie'|'vehicle')[];
       once?: boolean; onEnter?: (event: SDZoneEvent) => void; onLeave?: (event: SDZoneEvent) => void}): string;
     getZone(id: string): {readonly id: string; readonly position: SDVector3; readonly size: SDVector3; readonly occupants: readonly string[]}|null;
     castRay(origin: SDVector3, direction: SDVector3, maxDistance?: number): {readonly point: SDVector3; readonly distance: number}|null;
     listMaps(): SDMapInfo[];
     getMap(): SDMapInfo|null;
     changeMap(id: string, options?: {keepObjects?: boolean}): boolean;
     groundHeight(x: number, z: number, maxY?: number): number;
     [method: string]: (...args: any[]) => unknown;
   }>;
   readonly zombies: Readonly<{
     getPoints(): number;
     setPoints(value: number): number;
     addPoints(amount: number): number;
     grantPerk(id: SDZombiePerk): boolean;
     packAPunch(tier?: 1|2|3): SDWeaponState|null;
     addSpawn(spawn: {at: SDMapPoint; room?: number}): number;
     addDoor(door: SDZombieDoor): number;
     openDoor(index: number): boolean;
     addStation(station: SDZombieStation): boolean;
     getWave(): SDZombieWave;
     setWavePaused(paused: boolean): void;
     setPendingSpawns(count: number): void;
     startWave(count?: number): boolean;
   }>;
   readonly rules: {get(field: string): number|null; set(field: string, value: number|null): void; list(): Readonly<Record<string, number|null>>};
   readonly ui: Readonly<{
     getSurface(id: SDUISurface): HTMLElement|null;
     mountSurface(id: SDUISurface, element: HTMLElement, options?: {replace?: boolean}): () => void;
     loadStyle(path: string): () => void;
     goHome(): void;
     openMenu(panel?: string): void;
     resume(): void;
     openParty(): Promise<boolean>;
     [key: string]: unknown;
   }>;
   readonly assets: {
     operatorIds(): string[];
     createOperator(id?: string): any;
     weaponIds(): string[];
     createWeapon(weapon: string): any;
     camoMaterial(weapon: string, camoId?: string): any|null;
   };
   readonly modes: {
     register(id: string, callbacks: {
       keepRunningInParty?: boolean;
       onStart?(context: SDMatchContext): void;
       onTick(dt: number, context: SDMatchContext): void;
       onEnd?(context: SDMatchContext & {result: string; score: number}): void;
     }): void;
     current(): SDMatchContext|null;
     currentRound(): SDRoundStatus|null;
     setScoreboard(rows: Array<{id: string; name: string; score: number; deaths?: number|null; operator?: string}>|null): void;
     setObjective(text: string): void;
     end(result?: string): void;
     launch(playlistId: string): boolean;
     returnToMenu(): void;
   };
 }
 interface SpartanModRuntime {
   readonly id: string;
   readonly name: string;
   readonly files: readonly string[];
   readonly profile: SDProfile;
   readonly version: number;
   readonly budget: Readonly<{entities: number; triangles: number; drawCalls: number; textureMemoryMB: number; audioMemoryMB: number; scriptTimeMs: number}>;
   readonly performance: {stats(): SDPerformance; lastFrame(): SDPerformance|null};
   readonly hooks?: SDHooks;
   readonly game?: SDGame;
   readonly content: {
     weapons: unknown[]; maps: unknown[]; playlists: unknown[]; mapPatches: unknown[];
     stormfront: Record<string, unknown>; localization: Record<string, string>; overrides: unknown[];
     get(id: string): unknown; set(id: string, value: unknown): unknown; remove(id: string): boolean; ids(): string[];
   };
   readonly engine?: {start(): void; startStormfront(): void; runModules(): Promise<void>; has(path: string): boolean};
   readonly storage: {mod: SDSave; player: SDSave; match(id: string): SDSave};
   readonly net: {
     origins: readonly string[];
     openSocket(url: string, protocols?: string|string[]): WebSocket;
     lobby(): SDLobby|null;
     openParty(): Promise<boolean>;
     playParty?(): Promise<'solo'|'starting'|'waiting'>;
     send(value: unknown, target?: string): Promise<void>;
     onLobby(callback: (lobby: SDLobby) => void): () => void;
     onMatchStart(callback: (lobby: SDLobby) => void): () => void;
     onDisconnect(callback: (lobby: SDLobby) => void): () => void;
     onMessage(callback: (message: {readonly from: string; readonly value: unknown}) => void): () => void;
   };
   readonly assets: {
     url(path: string): string;
     readText(path: string): string;
     loadGLTF(path: string, options?: {Loader?: any; configure?: (loader: any) => void}): Promise<unknown>;
     applyCamo(root: any, weaponId: string, options?: {slots?: Record<string, 0|'uv'>; id?: string}): number;
   };
   readonly animation: {
     createClip(spec: {name: string; duration?: number; tracks: {
       path: string; type: 'number'|'vector'|'quaternion'|'boolean'; times: number[]; values: number[]|boolean[]
     }[]}): any;
     humanoidBoneMap(sourceRig: any, targetRig: any): Record<string, string>;
     remapClip(clip: any, bones: Record<string, string>, options?: {sourceRig?: any; targetRig?: any; translationScale?: number}): any;
     player(root: any, clips: any[]): {
       play(name: string, options?: {speed?: number; loop?: boolean; fade?: number}): any;
       tick(seconds: number): any; stop(): void;
       onFinished(callback: (clipName: string) => void): () => void;
     };
     graph(root: any, clips: any[], spec: SDAnimationGraph): {
       set(name: string, value: boolean|number|string): void; get(name: string): unknown;
       trigger(event: string): void; state(layer: string): string|undefined; tick(seconds: number): void;
       onNotify(callback: (notify: {event: string; layer: string; state: string; count: number}) => void): () => boolean;
     };
   };
   url(path: string): string;
   readText(path: string): string;
   readBytes(path: string): Uint8Array;
   load<T = unknown>(): Promise<T|undefined>;
   save<T>(value: T): Promise<void>;
   clearSave(): Promise<void>;
   exit(): Promise<void>;
   importProfile(fields: string[]): Promise<Readonly<Record<string, unknown>>>;
 }
 interface SDLobby {
   readonly role: 'host'|'guest';
   readonly started: boolean;
   readonly closed: boolean;
   readonly id?: string;
   readonly players: ReadonlyArray<{readonly id: string; readonly name: string; readonly status: string; readonly cosmetics: Readonly<Record<string, unknown>>}>;
   readonly mods: ReadonlyArray<{readonly id: string; readonly name: string; readonly version: string; readonly hash: string}>;
 }
 type SDAnimationCondition =
   | {all: SDAnimationCondition[]} | {any: SDAnimationCondition[]} | {not: SDAnimationCondition}
   | {event: string} | {exitTime: number}
   | {parameter: string; op?: 'eq'|'neq'|'lt'|'lte'|'gt'|'gte'; value: boolean|number|string};
 interface SDPerformance {
   readonly triangles: number;
   readonly drawCalls: number;
   readonly textureMemoryMB: number;
   readonly audioMemoryMB: number;
   readonly scriptTimeMs: number;
 }
 interface SDAnimationGraph {
   parameters?: Record<string, boolean|number|string>;
   layers: Array<{id: string; initial: string; weight?: number; mode?: 'override'|'additive'; mask?: string[];
     states: Array<{id: string; clip?: string; blend?: {parameter: string; samples: Array<{at: number; clip: string}>};
       speed?: number; loop?: boolean; notifies?: Array<{at: number; event: string}>;
       transitions?: Array<{to: string; fade?: number; when?: SDAnimationCondition}>}>}>;
 }
 const SpartanMod: SpartanModRuntime;
}
`;
 return {read,verify,integrity,validate,resolveContent,declaredOrigins,matches,order,types,maxBytes,pathOK};
})();
