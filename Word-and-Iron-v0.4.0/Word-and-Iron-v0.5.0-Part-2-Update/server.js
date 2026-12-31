'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const Rules = require('./public/rules');
const PUBLIC = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 6;
const AIM_MS = 12000, COUNTDOWN_MS = 3000, DUEL_MS = 30000;
const WIN_POINTS = 3;
const rooms = new Map();
const Lines = require('./public/lines');
const now=()=>Date.now();
function id(){return crypto.randomUUID()}
function code(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s;
  do{s=Array.from({length:5},()=>chars[crypto.randomInt(chars.length)]).join('')}while(rooms.has(s));
  return s;
}
function nameOf(s){return String(s||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,22)||'Drifter'}
function player(name,weapon,avatar=0){
  return {id:id(),token:id(),name:nameOf(name),weapon:Rules.gun(weapon).id,avatar,points:0,alive:true,
    hp:Rules.health,point:null,injury:null,nextInjury:null,wear:[],startWear:[],shaken:false,limp:false,disarmed:false,target:null,zone:'body',side:1,shot:null,lastSeen:now()}
}
function line(r,p){return Rules.gun(p.weapon).assist ? Lines.pools.short[r.deck.last] : r.phrase}
function fail(msg,status=400){throw Object.assign(new Error(msg),{status})}
function makeRoom(name,weapon){
  const p=player(name,weapon), r={code:code(),rule:'first',hostId:p.id,players:[p],phase:'lobby',round:0,deadline:null,phrase:'',events:[],winnerId:null,matchOver:false,deck:{},lastActive:now(),roundStart:null};
  rooms.set(r.code,r); return {r,p};
}
function auth(body){
  const r=rooms.get(String(body.code||'').toUpperCase()); if(!r) fail('Room not found. Check the code.',404);
  const p=r.players.find(p=>p.id===body.playerId && p.token===body.token); if(!p) fail('Your seat in this room has expired.',401);
  p.lastSeen=r.lastActive=now(); tick(r); return {r,p};
}
function choosePrompt(r){return Lines.next('normal',r.deck,crypto.randomInt)}
function startRound(r){
  if(r.players.length<2)fail('At least two players are needed.');
  r.round++;r.roundId=id();r.phase='aim';r.deadline=now()+AIM_MS;r.phrase=choosePrompt(r);r.events=[];r.winnerId=null;r.matchOver=false;r.roundStart=null;r.reason=null;
  for(const p of r.players){
    if(r.round===1||r.rule==='first'){p.hp=Rules.health;p.limp=false}
    if(r.round===1)p.wear=[];
    p.injury=r.round>1&&r.rule==='survivor'&&p.hp>0?p.nextInjury:null;
    p.nextInjury=null;p.point=null;
    p.startWear=p.wear;
    p.alive=p.hp>0;p.wasAlive=p.alive;p.startHp=p.hp;p.shaken=p.limp;p.limp=false;
    p.disarmed=false;p.shot=null;p.target=null;p.zone='body';p.side=1;
  }
}
function countdown(r,t=now()){
  for(const p of r.players){
    if(p.alive&&!r.players.some(q=>q.alive&&q.id===p.target&&q.id!==p.id)){
      p.target=r.players.find(q=>q.alive&&q.id!==p.id)?.id||null;
      p.zone='body';p.side=1;p.point=null;
    }
  }
  r.phase='countdown';r.deadline=t+COUNTDOWN_MS;
}
function finish(r,reason,firstHit=null){
  if(r.phase==='result')return;
  const live=r.players.filter(p=>p.alive);
  const winner=r.rule==='first'?firstHit:live.length===1?live[0]:null;
  if(winner)winner.points++;
  r.winnerId=winner?.id||null;
  r.matchOver=!!winner&&(r.rule==='survivor'||winner.points>=WIN_POINTS);
  r.phase='result';r.deadline=null;r.reason=reason;
}
function checkResolution(r){
  const alive=r.players.filter(p=>p.alive);
  if(alive.length<=1){finish(r,'last standing');return}
  if(alive.every(p=>p.shot||p.disarmed))finish(r,'all shots resolved');
}
function tick(r,t=now()){
  if(r.phase==='aim' && t>=r.deadline)countdown(r,r.deadline);
  if(r.phase==='countdown' && t>=r.deadline){r.phase='type';r.roundStart=r.deadline;r.deadline=r.roundStart+DUEL_MS}
  if(r.phase==='type' && t>=r.deadline)finish(r,'time expired');
}
function view(r,p){
  // Never reveal the phrase until the typing phase. Never reveal other players' aim choices or credentials.
  const active=['type','result'].includes(r.phase);
  return {code:r.code,rule:r.rule,roundId:r.roundId,hostId:r.hostId,meId:p.id,phase:r.phase,round:r.round,
    deadline:r.deadline,roundStart:r.roundStart,serverTime:now(),phrase:active?line(r,p):'',
    maxPlayers:MAX_PLAYERS,winPoints:WIN_POINTS,matchOver:r.matchOver,winnerId:r.winnerId,reason:r.reason,
    myTarget:p.target,myZone:p.zone,mySide:p.side,myPoint:p.point,players:r.players.map(x=>({
      avatar:x.avatar,id:x.id,name:x.name,weapon:x.weapon,points:x.points,alive:x.alive,
      wasAlive:x.wasAlive,wear:x.wear,startWear:x.startWear,hp:x.hp,startHp:x.startHp,shaken:x.shaken,injury:x.injury,nextInjury:x.nextInjury,limp:x.limp,disarmed:x.disarmed,
      aimed:!!x.target,fired:!!x.shot,shot:x.shot})),events:r.events};
}
function act(action,b,roll=crypto.randomInt){
  if(action==='create'){
    const {r,p}=makeRoom(b.name,b.weapon);return {state:view(r,p),playerId:p.id,token:p.token};
  }
  if(action==='join'){
    const r=rooms.get(String(b.code||'').trim().toUpperCase()); if(!r)fail('Room not found. Check the code.',404);
    if(r.phase!=='lobby')fail('This match has already started.');
    if(r.players.length>=MAX_PLAYERS)fail('The room is full.');
    const avatar=Array.from({length:MAX_PLAYERS},(_,i)=>i).find(i=>!r.players.some(x=>x.avatar===i));
    const p=player(b.name,b.weapon,avatar);r.players.push(p);r.lastActive=now();return {state:view(r,p),playerId:p.id,token:p.token};
  }
  const {r,p}=auth(b);
  if(action==='state')return {state:view(r,p)};
  if(action==='equip'){
    if(r.phase!=='lobby'&&r.phase!=='result')fail('Change gear between rounds.');
    if(!Rules.weapons.some(w=>w.id===b.weapon))fail('Unknown revolver.');
    p.weapon=b.weapon;return {state:view(r,p)};
  }
  if(action==='rule'){
    if(r.hostId!==p.id || r.phase!=='lobby') fail('Only the host can change the rule in the lobby.',403);
    if(!['first','survivor'].includes(b.rule)) fail('Unknown round rule.');
    r.rule=b.rule;
    return {state:view(r,p)};
  }
  if(action==='start' || action==='next'){
    if(r.hostId!==p.id)fail('Only the host can start a round.',403);
    if(action==='start'&&r.phase!=='lobby')fail('The match is already underway.');
    if(action==='next'&&(r.phase!=='result'||r.matchOver))fail('The next round is not ready.');
    startRound(r);return {state:view(r,p)};
  }
  if(action==='rematch'){
    if(r.hostId!==p.id || r.phase!=='result'||!r.matchOver)fail('The rematch is not ready.');
    r.players.forEach(x=>x.points=0);r.round=0;startRound(r);return {state:view(r,p)};
  }
  if(action==='aim'){
    if(r.phase!=='aim')fail('The aiming window has closed.');
    if(b.roundId!==r.roundId)fail('That round has ended.');
    if(!p.alive)fail('Watch the surviving players.');
    if(b.zone!==undefined&&(typeof b.zone!=='string'||!Object.hasOwn(Rules.zones,b.zone)))fail('Unknown target zone.');
    if(p.target)fail('You already chose a rival.');
    const target=r.players.find(x=>x.id===b.targetId&&x.alive&&x.id!==p.id);
    if(!target)fail('Choose another player.');
    const raw=b.aim;
    if(raw!==undefined&&(!raw||![raw.x,raw.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)))fail('Invalid aim coordinates.');
    const site=raw?Rules.aimAt(raw.x,raw.y,target.avatar):Rules.locate(b.zone||'body',b.side===-1?-1:1,target.avatar);
    if(!Rules.allowed(site.zone,p.injury))fail('Hip fire only. Choose chest, abdomen or legs.');
    p.target=b.targetId;Object.assign(p,site);
    if(r.players.every(x=>!x.alive||x.target))countdown(r);
    return {state:view(r,p)};
  }
  if(action==='submit'){
    if(r.phase!=='type'||!p.alive||p.disarmed||p.shot)fail('You cannot finish this round.');
    if(typeof b.text!=='string'||b.text!==line(r,p))fail('Finish the exact phrase before firing.');
    if(b.roundId!==r.roundId)fail('That round has ended.');
    const at=now();
    if(at>=r.deadline){tick(r,at);fail('Time expired.')}
    let entry;
    try { entry=Rules.review(line(r,p),b.edits); }
    catch { fail('The typing record did not match the sentence.'); }
    const target=r.players.find(x=>x.id===p.target);
    const elapsed=Math.max(1,at-r.roundStart);
    const shot=Rules.resolve(entry.errors,roll,p.zone,p.weapon,p.injury);
    const outcome=!target?.alive?'gone':shot.hit?'hit':'miss',hit=outcome==='hit';
    const survival=r.rule==='survivor';
    let damage=0,disarm=false,limp=false,ko=false;
    if(hit&&survival){
      damage=Math.min(target.hp,Rules.zones[p.zone].power);
      target.hp-=damage;target.alive=target.hp>0;ko=!target.alive;
      if(target.alive&&p.zone==='hand'&&!target.shot&&!target.disarmed)disarm=target.disarmed=true;
      if(target.alive&&p.zone==='leg')limp=target.limp=true;
      target.nextInjury=target.alive?Rules.injury(target.nextInjury,p.zone,target.disarmed):null;
    }
    if(hit&&!survival){finish(r,'first hit',p);ko=r.matchOver}
    // The visual take is sampled once for everyone. It never changes the roll or the clock.
    const take=crypto.randomInt(6);
    p.shot={elapsed,wpm:Math.round(b.text.length*12000/elapsed),hit,outcome,errors:entry.errors,
      chance:shot.chance,zone:p.zone,side:p.side,point:p.point||Rules.locate(p.zone,p.side,target?.avatar).point,hip:!!p.injury?.hip,weapon:p.weapon,damage,disarm,limp,ko,
      hpAfter:survival?target?.hp:null,take};
    if(hit)target.wear=Rules.addWear(target.wear,p.shot);
    r.events.push({...p.shot,shooterId:p.id,targetId:p.target,at});
    if(r.phase!=='result')checkResolution(r);
    return {state:view(r,p)};
  }
  if(action==='leave'){
    r.players=r.players.filter(x=>x.id!==p.id);
    if(!r.players.length){rooms.delete(r.code);return {ok:true}}
    if(r.hostId===p.id)r.hostId=r.players[0].id;
    if(r.phase==='aim'||r.phase==='countdown'){
      for(const x of r.players){
        if(x.target===p.id){x.target=r.phase==='aim'?null:r.players.find(y=>y.alive&&y.id!==x.id)?.id||null;x.zone='body';x.side=1;x.point=null}
      }
      if(r.phase==='aim'&&r.players.every(x=>!x.alive||x.target))countdown(r);
    }
    if(r.players.length<2 && r.phase!=='lobby'){
      r.phase='lobby';r.round=0;r.deadline=null;r.matchOver=false;r.winnerId=null;r.events=[];
      r.players.forEach(x=>{x.points=0;x.alive=true;x.hp=Rules.health;x.wear=x.startWear=[];x.point=x.injury=x.nextInjury=null;x.limp=x.shaken=x.disarmed=false;x.target=null;x.shot=null});
    } else if(r.rule==='survivor'&&r.phase!=='lobby'&&!r.matchOver&&r.players.filter(x=>x.alive).length<=1){
      if(r.phase==='result')r.phase='type';
      finish(r,'last standing');
      if(!r.winnerId)r.matchOver=true;
    } else if(r.phase==='type')checkResolution(r);
    return {ok:true};
  }
  fail('Unknown action.',404);
}
const MIME={'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp'};
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
function readBody(req){return new Promise((resolve,reject)=>{let s='',tooLarge=false;req.on('data',c=>{if(tooLarge)return;s+=c;if(s.length>64000){tooLarge=true;reject(Object.assign(new Error('Request too large.'),{status:413}));}});req.on('end',()=>{if(tooLarge)return;try{resolve(JSON.parse(s||'{}'))}catch{reject(Object.assign(new Error('Invalid request.'),{status:400}))}});req.on('error',reject)})}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  try{
    if(url.pathname==='/health')return json(res,200,{ok:true});
    if(url.pathname.startsWith('/api/')){
      if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
      const b=await readBody(req);
      // Each client waits on the same server deadline. This removes the old
      // per-browser polling delay from the moment the prompt is revealed.
      if(url.pathname==='/api/draw'){
        const {r}=auth(b);
        while(r.phase==='countdown' && r.roundId===b.roundId && r.deadline>now()){
          await new Promise(resolve=>setTimeout(resolve,Math.max(1,r.deadline-now())));
        }
        if(res.destroyed)return;
        return json(res,200,act('state',b));
      }
      return json(res,200,act(url.pathname.slice(5),b));
    }
    if(req.method!=='GET'&&req.method!=='HEAD')return json(res,405,{error:'Method not allowed.'});
    const file=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
    const full=path.resolve(PUBLIC,file);
    if(!full.startsWith(PUBLIC+path.sep))return json(res,403,{error:'Forbidden.'});
    fs.stat(full,(err,stat)=>{
      if(err||!stat.isFile())return json(res,404,{error:'Not found.'});
      const headers={'Content-Type':MIME[path.extname(full)]||'application/octet-stream','Cache-Control':'no-cache','Content-Length':stat.size};
      let start=0,end=stat.size-1,partial=false;
      if(full.endsWith('.mp3')){
        headers['Accept-Ranges']='bytes';
        const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
        if(m&&(m[1]||m[2])){
          start=m[1]?Number(m[1]):Math.max(0,stat.size-Number(m[2]));
          if(m[1]&&m[2])end=Math.min(end,Number(m[2]));
          if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+stat.size});return res.end()}
          partial=true;headers['Content-Length']=end-start+1;
          headers['Content-Range']='bytes '+start+'-'+end+'/'+stat.size;
        }
      }
      res.writeHead(partial?206:200,headers);
      if(req.method==='HEAD')return res.end();
      fs.createReadStream(full,partial?{start,end}:{}).pipe(res);
    });
  }catch(e){if(!e.status)console.error(e);return json(res,e.status||500,{error:e.status?e.message:'Something went wrong.'})}
});
const cleanup=setInterval(()=>{
  const t=now();
  for(const [key,r] of rooms){tick(r,t);if(t-r.lastActive>45*60*1000)rooms.delete(key)}
},1000);cleanup.unref();
if(require.main===module)server.listen(PORT,'0.0.0.0',()=>console.log('Word & Iron listening on '+PORT));
module.exports={server,rooms,act,tick};
