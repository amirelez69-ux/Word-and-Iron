'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {act,rooms,tick,server} = require('../server');
const R = require('../public/rules');
function group(n=2, rule='first') {
  const a = act('create',{name:'Ada'});
  const r = rooms.get(a.state.code);
  const people = Array.from({length:n},(_,i)=>i ? act('join',{code:r.code,name:'Rider '+i}) : a);
  const call = (i, name, data={}, roll) => act(name,{code:r.code,playerId:people[i].playerId,token:people[i].token,roundId:r.roundId,...data},roll).state;
  const aim = (i,j) => call(i,'aim',{targetId:people[j].playerId});
  const fire = (i,errors=0,roll=80) => call(i,'submit',{text:r.phrase,edits:history(r.phrase,errors)},()=>roll);
  const start = () => { call(0,'start'); people.forEach((_,i)=>aim(i,(i+1)%n)); draw(); };
  const draw = () => {r.deadline=Date.now()-4200;tick(r);};
  if(rule!=='first')call(0,'rule',{rule});
  return {r,call,aim,fire,start,draw,people};
}
function history(phrase,n) {
  const edits=[];
  for(let i=0;i<n;i++) edits.push([0,0,'!'],[0,1,'']);
  return edits.concat([...phrase].map((ch,i)=>[i,0,ch]));
}
test('one choice per player, hidden prompts and private choices',()=>{
  const {r,call,aim,draw}=group(3);
  assert.throws(()=>call(1,'start'),/Only the host/);
  assert.throws(()=>call(1,'rule',{rule:'survivor'}),/Only the host/);
  assert.equal(call(0,'start').phrase,'');
  assert.throws(()=>aim(0,0),/another player/);
  assert.equal(aim(0,1).phase,'aim');
  assert.throws(()=>aim(0,2),/already/);
  const view=call(2,'state');
  assert.equal(view.myTarget,null);
  assert(!('target' in view.players[0]) && !('token' in view.players[0]));
  aim(1,2); const c=aim(2,0);
  assert.equal(c.phrase,'');assert.equal(c.phase,'countdown');
  assert.throws(()=>call(0,'submit',{text:r.phrase}),/cannot/);
  draw();assert.ok(call(1,'state').phrase);
});
test('clean finish hits even with the lowest possible roll and wins immediately',()=>{
  for(const n of [2,3,6]){
    const {r,fire,start,call,people}=group(n);start();
    assert.throws(()=>call(1,'submit',{text:'wrong'}),/exact phrase/);
    assert.throws(()=>call(1,'submit',{text:r.phrase,edits:[]}),/typing record/);
    const s=fire(1,0,0);assert.equal(s.phase,'result');
    assert.equal(s.winnerId,people[1].playerId);assert.equal(s.events[0].chance,0);
    assert.throws(()=>fire(0),/cannot/);assert.equal(r.players[1].points,1);
  }
});
test('a fast miss leaves a window for the rival, and the first player cannot retry',()=>{
  const {fire,start,r}=group();start();const a=fire(0,2,9);
  assert.equal(a.phase,'type');assert.equal(a.events[0].outcome,'miss');assert.equal(a.players[0].shot.chance,10);
  assert(a.players.every(x=>x.alive));assert.throws(()=>fire(0),/cannot/);
  const b=fire(1,1,5);assert.equal(b.winnerId,r.players[1].id);assert.equal(b.phase,'result');
});
test('two misses give no point and the next round resets risk and choices',()=>{
  const {fire,start,call}=group();start();fire(0,1,0);const s=fire(1,9,39);
  assert.equal(s.winnerId,null);assert.equal(s.phase,'result');assert.equal(s.players[1].shot.chance,40);
  const next=call(0,'next');assert.notEqual(next.roundId,s.roundId);
  assert(next.players.every(x=>!x.shot&&!x.aimed&&!x.points&&x.alive));
});
test('backspaces and changing a correct letter do not double count, caps at 40%',()=>{
  assert.equal(R.review('West',[[0,0,'We'],[2,0,'x'],[2,1,''],[2,0,'st']]).errors,1);
  assert.equal(R.review('West',[[0,0,'We'],[1,1,''],[1,0,'est']]).errors,0);
  assert.equal(R.review('West',[[0,0,'Wast'],[1,1,'e']]).errors,1);
  assert.equal(R.risk(999),40);
  assert.throws(()=>R.review('West',[[-1,0,'West']]));
  assert.throws(()=>R.review('West',[[0,0,'Wes']]));
  for(let n=0;n<=12;n++){
    let misses=0;
    for(let z=0;z<100;z++) if(!R.resolve(n,()=>z).hit)misses++;
    assert.equal(misses,Math.min(n*5,40));
  }
});
test('a body hit only wounds, then elimination persists between volleys and a late shot is spent',()=>{
  const {r,call,aim,draw,fire,people}=group(3,'survivor');
  call(0,'start');aim(0,1);aim(1,2);aim(2,1);draw();
  assert.equal(fire(0).players[1].hp,4);
  assert.equal(fire(1).events[1].hit,true);
  let s=fire(2);assert.equal(s.winnerId,null);assert.equal(s.phase,'result');
  assert.deepEqual(s.players.map(x=>x.hp),[6,2,4]);
  call(0,'next');aim(0,1);aim(1,2);aim(2,1);draw();
  assert.equal(fire(0).events[0].ko,true);assert.throws(()=>fire(1),/cannot/);
  s=fire(2);assert.equal(s.events[1].outcome,'gone');assert.equal(s.matchOver,false);
  call(0,'next');assert.throws(()=>aim(1,0),/Watch/);assert.throws(()=>aim(0,1),/another/);
  aim(0,2);assert.equal(aim(2,0).phase,'countdown');draw();
  assert.throws(()=>fire(1),/cannot/);fire(0);fire(2);
  call(0,'next');aim(0,2);aim(2,0);draw();s=fire(0);
  assert.equal(s.winnerId,people[0].playerId);assert.equal(s.matchOver,true);
  assert(call(0,'rematch').players.every(p=>p.hp===6&&p.alive&&!p.limp));
});
test('disarm cancels an unused shot only in this volley and a leg penalty lasts just one more',()=>{
  const {r,call,aim,draw,fire,people}=group(2,'survivor');
  const pick=(i,zone)=>call(i,'aim',{zone,side:-1,targetId:people[1-i].playerId});
  call(0,'start');assert.throws(()=>pick(0,'elbow'),/Unknown/);
  pick(0,'hand');assert.equal(call(1,'state').myZone,'body');aim(1,0);draw();
  const a=fire(0);assert(a.events[0].disarm);assert.equal(a.events[0].hpAfter,5);
  assert.equal(a.phase,'result');assert.throws(()=>fire(1),/cannot/);
  assert.equal(call(0,'next').players[1].disarmed,false);
  pick(0,'leg');pick(1,'hand');draw();fire(0);const b=fire(1);
  assert(!b.events[1].disarm);assert.equal(b.events[0].limp,true);
  assert.equal(call(0,'next').players[1].shaken,true);
  aim(0,1);aim(1,0);draw();const c=fire(1,0,14);
  assert.equal(c.events[0].chance,15);assert.equal(c.events[0].hit,false);fire(0);
  assert.equal(call(0,'next').players[1].shaken,false);
});
test('a clean headshot is a risk and cannot eliminate a fresh rider',()=>{
  const {r,call,aim,draw,fire,people}=group(2,'survivor');
  call(0,'start');call(0,'aim',{zone:'head',targetId:people[1].playerId});aim(1,0);draw();
  const a=fire(0,0,55);assert.equal(a.events[0].chance,55);assert.equal(a.events[0].damage,4);
  assert.equal(a.players[1].hp,2);assert(!a.events[0].ko);assert(a.players[1].alive);
  assert.equal(call(1,'state').events[0].take,a.events[0].take);fire(1);
});
test('Wayfarer receives only its own shorter line, with normal timing and server-side gear checks',()=>{
  const {r,call,aim,draw,people}=group();
  call(0,'equip',{weapon:'wayfarer'});assert.throws(()=>call(1,'equip',{weapon:'magic'}),/Unknown/);
  call(0,'start');aim(0,1);aim(1,0);assert.equal(call(0,'state').phrase,'');
  assert.throws(()=>call(0,'equip',{weapon:'drifter'}),/between rounds/);draw();
  const a=call(0,'state'),b=call(1,'state');
  assert.equal(a.deadline,b.deadline);assert.ok(a.phrase.length<b.phrase.length);
  assert.throws(()=>call(0,'submit',{text:b.phrase,edits:history(b.phrase,0)}),/exact phrase/);
  const s=call(0,'submit',{text:a.phrase,edits:history(a.phrase,1),weapon:'drifter',zone:'head'},()=>15);
  assert.equal(s.events[0].chance,15);assert.equal(s.winnerId,people[0].playerId);
});
test('zone boundaries, perks and every probability threshold agree with the displayed odds',()=>{
  assert.deepEqual([[.5,.1],[.2,.5],[.8,.5],[.5,.45],[.5,.81]].map(([x,y])=>R.zoneAt(x,y)),['head','hand','hand','belly','leg']);
  assert.equal(R.odds('hand','midnight'),75);assert.equal(R.odds('head','sunburst',1),65);
  assert.equal(R.odds('body','copper',2),95);assert.equal(R.odds('body','copper',3),90);
  assert.equal(R.odds('head','wayfarer',55,true),5);
  for(const gun of R.weapons)for(const zone of Object.keys(R.zones))for(const shaken of [true,false])for(const n of [0,1,2,3,25]){
    let hits=0;for(let i=0;i<100;i++)hits+=Number(R.resolve(n,()=>i,zone,gun.id,shaken).hit);
    assert.equal(hits,R.odds(zone,gun.id,n,shaken));
  }
});
test('aim and typing timeouts, late actions, three wins and a rematch',()=>{
  const {r,call,draw,fire}=group();
  const oldId=call(0,'start').roundId;
  r.deadline=Date.now()-4000;tick(r);assert.equal(r.phase,'type');assert(r.players.every(x=>x.target));
  r.deadline=Date.now()-1;tick(r);assert.equal(r.winnerId,null);assert.throws(()=>fire(0));
  for(let i=0;i<3;i++){
    call(0,'next');r.deadline=Date.now()-4000;tick(r);
    assert.throws(()=>call(0,'submit',{text:r.phrase,roundId:oldId,edits:history(r.phrase,0)}),/ended/);
    assert.equal(fire(0).matchOver,i===2);
  }
  const b=call(0,'rematch');assert.equal(b.round,1);assert(b.players.every(x=>!x.points));
});
test('real HTTP draw requests wait on the same deadline and expose the same phrase',async t=>{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const {r,people,call,aim}=group();call(0,'start');aim(0,1);aim(1,0);
  const deadline=r.deadline=Date.now()+150;
  const result=await Promise.all(people.map(p=>fetch(base+'/api/draw',{method:'POST',body:JSON.stringify({playerId:p.playerId,token:p.token,code:r.code,roundId:r.roundId})}).then(x=>x.json())));
  assert(Date.now()>=deadline);
  for(const v of result){assert.equal(v.state.roundStart,deadline);assert.equal(v.state.phase,'type');assert.equal(v.state.phrase,r.phrase)}
});
test('MP3 streaming supports range probes, suffix requests and invalid ranges',async t=>{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  for(const key of ['embers','saloon','iron']){
    const url=base+'/music/'+key+'.mp3';
    const h=await fetch(url,{method:'HEAD'});assert.equal(h.status,200);
    const size=Number(h.headers.get('content-length'));assert(size>200000);
    assert.equal(h.headers.get('content-type'),'audio/mpeg');
    for(const range of ['bytes=0-1','bytes=-2']){
      const a=await fetch(url,{headers:{Range:range}});
      assert.equal(a.status,206);assert.equal((await a.arrayBuffer()).byteLength,2);
      assert.equal(a.headers.get('content-range'),'bytes '+(range.endsWith('1')?'0-1':(size-2)+'-'+(size-1))+'/'+size);
    }
    assert.equal((await fetch(url,{headers:{Range:'bytes='+size+'-'}})).status,416);
  }
});
test('full decks, including the boundary between two shuffles, avoid repeat lines',()=>{
  const Lines=require('../public/lines');
  for(const [name,pool] of Object.entries(Lines.pools)){
    const deck={},alwaysZero=()=>0;
    const first=pool.map(()=>Lines.next(name,deck,alwaysZero));
    assert.equal(new Set(first).size,pool.length);
    const second=pool.map(()=>Lines.next(name,deck,n=>n-1));
    assert.notEqual(first.at(-1),second[0]);assert.equal(new Set(second).size,pool.length);
    for(const line of pool)assert.match(line,/^[A-Z][a-z, ]+\.$/);
  }
  for(const [key,low,high] of [['normal',31,34],['short',18,23]]){
    assert.equal(Lines.pools[key].length,120);
    for(const line of Lines.pools[key]){
      assert.match(line,/^[A-Z][a-z ]+\.$/);assert(line.length>=low&&line.length<=high,line);
    }
  }
});
test('players with different wounds get the same line across the whole multiplayer deck',()=>{
  const {r,call,draw,aim}=group(3,'survivor');
  call(2,'equip',{weapon:'wayfarer'});
  const normal=new Set(),assisted=new Set();
  for(let j=0;j<120;j++){
    const opening=call(0,j?'next':'start');
    assert(!opening.phrase);
    r.players[1].hp=1;r.players[1].shaken=true;
    aim(0,1);aim(1,0);aim(2,0);draw();
    const a=call(0,'state'),b=call(1,'state'),c=call(2,'state');
    assert.equal(a.phrase,b.phrase);assert.equal(a.deadline,b.deadline);assert.equal(b.deadline,c.deadline);
    assert(c.phrase.length<a.phrase.length);
    normal.add(a.phrase);assisted.add(c.phrase);
    r.deadline=Date.now()-1;tick(r);
  }
  assert.equal(normal.size,120);assert.equal(assisted.size,120);
});
test('wear is visible to everyone, remains between rounds and is cleared on rematch',()=>{
  const {r,people,call,aim,draw,fire}=group(2,'survivor');
  call(0,'start');call(0,'aim',{targetId:people[1].playerId,zone:'head',side:-1});aim(1,0);draw();
  const shot=fire(0,0,99);
  const a=shot.players[1],b=call(1,'state').players[1];
  assert.deepEqual(a.wear,b.wear);assert.equal(a.wear.length,1);assert.equal(a.hp,2);
  assert.equal(a.wear[0].zone,'head');assert.equal(a.wear[0].side,-1);
  assert.equal(a.startWear.length,0);fire(1,2,0);
  const next=call(0,'next');
  assert.deepEqual(next.players[1].startWear,a.wear);assert.deepEqual(next.players[0].wear,[]);
  aim(0,1);aim(1,0);draw();
  const end=fire(0);assert(end.matchOver);assert.equal(end.players[1].wear.length,2);
  assert.equal(end.players[1].startWear.length,1);assert.equal(a.wear.length,1);
  const fresh=call(0,'rematch');assert(fresh.players.every(p=>!p.startWear.length&&!p.wear.length));
});
test('first-hit wear is cosmetic and all marks are cleared on leaving a duel',()=>{
  const {call,start,fire}=group(2);
  start();fire(0);const s=call(0,'next');
  assert.equal(s.players[1].wear.length,1);assert.equal(s.players[1].hp,6);
  call(1,'leave');assert.equal(call(0,'state').players[0].wear.length,0);
});
test('aim coordinates take precedence, stay private and travel unchanged into wear and replay',()=>{
  const {call,people,aim,draw,fire}=group(2,'survivor');
  call(0,'start');
  const choose=spot=>call(0,'aim',{targetId:people[1].playerId,zone:'head',side:1,aim:spot});
  for(const xy of [{x:1.1,y:.5},{x:0,y:-1},{x:NaN,y:0},{y:0},{x:'.8',y:1},null])
    assert.throws(()=>choose(xy),/coordinates/);
  const click={x:.421,y:.293};
  const own=choose(click);
  assert.equal(own.myZone,'body');assert.deepEqual(own.myPoint,click);assert.equal(own.mySide,-1);
  const other=call(1,'state');
  assert.equal(other.myPoint,null);assert(!('point' in other.players[0]));assert(!('zone' in other.players[0]));
  aim(1,0);draw();
  const s=fire(0),event=s.events[0],rival=call(1,'state');
  assert.equal(event.damage,2);assert.equal(event.zone,'body');
  assert.deepEqual(event.point,click);assert.deepEqual(rival.events[0],event);
  assert.deepEqual(rival.players[1].wear[0].point,click);
  assert.equal(rival.players[1].nextInjury.loss,5);
  assert.equal(fire(1).events[1].chance,0);
  assert.equal(call(0,'next').players[1].injury.loss,5);
});
test('an arm hit restricts one draw, including direct coordinates and presets, without exposing the phrase',()=>{
  const {r,call,people,aim,draw,fire}=group(2,'survivor');
  const pick=(i,d)=>call(i,'aim',{targetId:people[1-i].playerId,...d});
  call(0,'start');pick(0,{aim:{x:.21,y:.31}});pick(1,{zone:'head'});draw();
  const s=fire(0);
  assert.equal(s.events[0].zone,'arm');assert.equal(s.events[0].damage,1);
  assert(s.players[1].nextInjury.hip);assert(!s.players[1].injury);
  assert.equal(fire(1,0,0).events[1].zone,'head');
  call(0,'next');
  for(const data of [{zone:'arm'},{zone:'hand'},{zone:'head'},{zone:'body',aim:{x:.5,y:.08}}])
    assert.throws(()=>pick(1,data),/Hip fire/);
  assert(!r.players[1].target);
  assert.equal(pick(1,{zone:'belly'}).phrase,'');aim(0,1);draw();
  assert.equal(call(1,'state').phrase,call(0,'state').phrase);
  const result=fire(1);assert.equal(result.events[0].hip,true);assert.equal(result.events[0].chance,5);
  fire(0,1,0);
  const next=call(0,'next');assert.equal(next.players[1].injury,null);
  assert.equal(pick(1,{zone:'head'}).myZone,'head');
});
test('effects expire after one volley, do not stack accuracy and never apply in First Hit',()=>{
  for(const [zone,loss] of Object.entries({body:5,belly:10,leg:15,hand:5,head:10})){
    const {call,people,aim,draw,fire}=group(2,'survivor');
    call(0,'start');call(0,'aim',{zone,targetId:people[1].playerId});aim(1,0);draw();
    fire(1,1,0);
    const s=fire(0);assert.equal(s.players[1].nextInjury.loss,loss);
    call(0,'next');aim(0,1);aim(1,0);draw();
    const shot=fire(1,1,loss+4).events[0];assert.equal(shot.chance,loss+5);assert(!shot.hit);
    fire(0,1,0);
    assert.equal(call(0,'next').players[1].injury,null);
  }
  const {call,people,aim,draw,fire}=group(4,'survivor');
  call(0,'start');
  for(const [i,zone] of ['body','leg','arm'].entries())call(i,'aim',{zone,targetId:people[3].playerId});
  aim(3,0);draw();fire(0);fire(1);fire(2);fire(3,1,0);
  const next=call(0,'next');assert.equal(next.players[3].injury.loss,15);assert(next.players[3].injury.hip);
  const q=group();q.call(0,'start');q.call(0,'aim',{targetId:q.people[1].playerId,zone:'arm'});q.aim(1,0);q.draw();q.fire(0);
  assert(!q.call(0,'next').players[1].injury);
});
test('hip fire timeout assigns a safe chest shot and rematch clears every injury',()=>{
  const {r,call,people,aim,draw,fire}=group(2,'survivor');
  call(0,'start');call(0,'aim',{zone:'arm',targetId:people[1].playerId});aim(1,0);draw();fire(0);fire(1);
  call(0,'next');aim(0,1);tick(r,r.deadline+1);draw();const e=fire(1).events[0];
  assert(e.hip);assert.equal(e.zone,'body');assert(e.point.x>0);
  fire(0);call(0,'next');aim(0,1);aim(1,0);draw();assert(fire(1).matchOver);
  assert(call(0,'rematch').players.every(p=>!p.injury&&!p.nextInjury&&!p.wear.length));
});
