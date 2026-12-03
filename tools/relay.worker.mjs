const roomPath='/sd-relay';
const maxFrame=128*1024;
const maxBatch=640*1024;
const staleAfter=90000;
const maxSessions=256;
const maxLinks=12;
const maxQueue=512;
const idPattern=/^[A-Za-z0-9][A-Za-z0-9_-]{5,95}$/;
const encoder=new TextEncoder();
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(value,status=200)=>Response.json(value,{status,headers});
const token=()=>[...crypto.getRandomValues(new Uint8Array(24))]
 .map(byte=>byte.toString(16).padStart(2,'0')).join('');

export class SpartanRelay {
 constructor(){
  this.addresses=new Map();
  this.sessions=new Map();
 }
 emit(session,event){
  if(session.events.length>=maxQueue)return false;
  const size=event.frame?encoder.encode(event.frame).length:0;
  if(session.queuedBytes+size>2*maxBatch)return false;
  session.events.push(event);
  session.queuedBytes+=size;
  session.wake?.();
  return true;
 }
 unlink(a,b){
  if(!a.links.delete(b.id))return;
  b.links.delete(a.id);
  this.emit(b,{type:'close',peer:a.id});
 }
 close(session){
  this.sessions.delete(session.token);
  this.addresses.delete(session.id);
  for(const id of session.links.keys()){
   const target=this.addresses.get(id);
   if(target)this.unlink(session,target);
  }
  session.wake?.();
 }
 async poll(session){
  if(session.wake)return json([],409);
  if(!session.events.length){
   await new Promise(resolve=>{
    const wake=()=>{clearTimeout(timer);session.wake=null;resolve()};
    const timer=setTimeout(wake,20000);
    session.wake=wake;
   });
  }
  const events=session.events.splice(0);
  session.queuedBytes=0;
  return json(events);
 }
 send(session,batch){
  if(!Array.isArray(batch)||batch.length>100)return json(false,400);
  for(const event of batch){
   if(!event||typeof event.peer!=='string'||!idPattern.test(event.peer)||event.peer===session.id)continue;
   const target=this.addresses.get(event.peer);
   if(!target){
    if(event.type==='connect')this.emit(session,{type:'missing',peer:event.peer});
    continue;
   }
   if(event.type==='connect'){
    if(session.links.has(target.id))continue;
    if(session.links.size>=maxLinks||target.links.size>=maxLinks){
     this.emit(session,{type:'missing',peer:target.id});
     continue;
    }
    const binding=token();
    if(!this.emit(target,{type:'connect',peer:session.id,binding})){
     this.emit(session,{type:'missing',peer:target.id});
     continue;
    }
    if(!this.emit(session,{type:'open',peer:target.id,binding})){
     this.emit(target,{type:'close',peer:session.id});
     continue;
    }
    session.links.set(target.id,binding);
    target.links.set(session.id,binding);
   }else if(session.links.has(target.id)){
    if(event.type==='close')this.unlink(session,target);
    if(event.type==='data'&&typeof event.frame==='string'&&encoder.encode(event.frame).length<=maxFrame){
     if(!this.emit(target,{type:'data',peer:session.id,frame:event.frame})){
      this.unlink(session,target);
      this.emit(session,{type:'close',peer:target.id});
     }
    }
   }
  }
  return json(true);
 }
 async fetch(request){
  const url=new URL(request.url);
  const method=request.method;
  if(method==='GET'&&url.pathname===roomPath){
   return new Response(null,{status:204,headers:{...headers,'X-Spartan-Relay':'1'}});
  }
  const action=url.pathname.slice(roomPath.length+1);
  if(!url.pathname.startsWith(roomPath+'/')||method!=='POST'||
     !['open','poll','send','leave'].includes(action))return json(false,404);
  const origin=request.headers.get('Origin');
  if(origin&&origin!==url.origin)return json(false,403);
  const now=Date.now();
  for(const session of this.sessions.values())if(now-session.last>staleAfter)this.close(session);
  if(action==='open'){
   const address=await readBody(request,256);
   if(typeof address!=='string'||!idPattern.test(address))return json(false,400);
   if(this.addresses.has(address))return json(false,409);
   if(this.sessions.size>=maxSessions)return json(false,503);
   const session={id:address,token:token(),last:now,links:new Map(),events:[],queuedBytes:0,wake:null};
   this.addresses.set(address,session);
   this.sessions.set(session.token,session);
   return json(session.token);
  }
  const session=this.sessions.get(request.headers.get('X-Spartan-Session'));
  if(!session)return json(false,401);
  session.last=now;
  if(action==='poll')return this.poll(session);
  if(action==='leave'){this.close(session);return json(true)}
  const batch=await readBody(request,maxBatch);
  if(this.sessions.get(session.token)!==session)return json(false,401);
  return this.send(session,batch);
 }
}
async function readBody(request,limit){
 if(!request.body)return null;
 const reader=request.body.getReader(),decoder=new TextDecoder();
 let length=0,text='';
 try{
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   length+=value.byteLength;
   if(length>limit){await reader.cancel();return null}
   text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 }catch{return null}
 finally{reader.releaseLock()}
}

export default {
 fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path===roomPath||path.startsWith(roomPath+'/')){
   return env.SP_ROOM_RELAY.get(env.SP_ROOM_RELAY.idFromName('spartan-drill')).fetch(request);
  }
  if(path.split('/').some(part=>part.startsWith('.'))||path.startsWith('/tools/')){
   return new Response('Not found',{status:404});
  }
  return env.ASSETS.fetch(request);
 }
};
