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
test('old standoff rule is available, with no second hit on a downed rival',()=>{
  const {r,call,aim,draw,fire}=group(3,'survivor');
  call(0,'start');aim(0,1);aim(1,2);aim(2,1);draw();
  assert.equal(fire(0).phase,'type');assert.throws(()=>fire(1),/cannot/);
  const s=fire(2);assert.equal(s.events[1].outcome,'gone');assert.equal(s.winnerId,r.players[0].id);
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
