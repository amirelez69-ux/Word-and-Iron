'use strict';
// Exercise the actual client scripts against the room service, with a controlled
// clock and a minimal test DOM. No browser or extra dependencies needed.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {act,rooms}=require('../server');
const root=path.join(__dirname,'..','public');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
function client({width=380,rng=0,netRoll=0}={}){
  const nodes={},clock={ms:Date.now()},jobs=new Map(),frames=[],data={};
  let next=1;
  class Element {
    constructor(tag,id,cls=''){
      this.tag=tag;this.id=id;this.value='';this.dataset={};this.style={};this.disabled=false;
      this.handlers={};this.children=[];this.className=cls;this.textContent='';
      this.classList={
        contains:c=>this.className.split(' ').includes(c),
        add:c=>{if(!this.classList.contains(c))this.className+=' '+c},
        remove:c=>{this.className=this.className.split(' ').filter(x=>x!==c).join(' ')},
        toggle:(c,on)=>on?this.classList.add(c):this.classList.remove(c)
      };
    }
    getClientRects(){return [this.getBoundingClientRect()]}
    getBoundingClientRect(){return {width,height:width<600?270:430,bottom:510}}
    getContext(){return new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})}
    append(e){this.children.push(e)}
    prepend(e){this.children.unshift(e)}
    replaceChildren(...els){this.children=els}
    setAttribute(k,v){this[k]=v}
    addEventListener(k,fn){this.handlers[k]=fn}
    focus(){doc.activeElement=this}
    scrollIntoView(){}
    showModal(){this.open=true}
    close(){this.open=false}
    click(){if(!this.disabled)return this.onclick()}
  }
  for(const [_,tag,attrs] of html.matchAll(/<([a-z0-9]+)\b([^>]+)>/g)){
    const id=attrs.match(/\bid="([^"]+)"/)?.[1];if(!id)continue;
    const cl=attrs.match(/\bclass="([^"]+)"/)?.[1]||'';
    nodes[id]=new Element(tag,id,cl);
  }
  const panel=new Element('div','panel','typing-panel');
  const doc={getElementById:id=>nodes[id],querySelector:s=>s==='.typing-panel'?panel:null,
    querySelectorAll:s=>s==='.screen'?Object.values(nodes).filter(n=>n.classList.contains('screen')):[],
    createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('fragment')};
  const sandbox={
    document:doc,console,location:{protocol:'http:'},matchMedia:()=>({matches:width<=480}),innerHeight:700,
    Image:class{complete=true;naturalWidth=414;naturalHeight=1024;},
    Date:{now:()=>clock.ms},Math:Object.assign(Object.create(Math),{random:()=>rng}),performance:{now:()=>clock.ms},
    localStorage:{getItem:k=>data[k]||null,setItem:(k,v)=>{data[k]=v}},
    requestAnimationFrame:fn=>frames.push(fn),scrollTo(){},confirm:()=>true,
    setTimeout:(fn,ms)=>{const id=next++;jobs.set(id,{at:clock.ms+ms,fn});return id},
    clearTimeout:id=>jobs.delete(id),fetch:async(url,o)=>{
      try{
        const b=JSON.parse(o.body),action=url.split('/').pop();
        const value=act(action==='draw'?'state':action,b,()=>netRoll);
        return {ok:true,json:async()=>value}
      }catch(e){return {ok:false,json:async()=>({error:e.message})}}
    }
  };
  sandbox.window=sandbox;vm.createContext(sandbox);
  for(const script of ['rules.js','lines.js','scene.js','game.js'])vm.runInContext(fs.readFileSync(path.join(root,script),'utf8'),sandbox,{filename:script});
  async function frame(by=32){
    clock.ms+=by;
    for(const [id,job] of [...jobs])if(job.at<=clock.ms){jobs.delete(id);await job.fn()}
    for(const fn of frames.splice(0))fn(clock.ms);
    await new Promise(r=>setImmediate(r));
  }
  function type(s){
    assert.equal(nodes.typingInput.disabled,false);nodes.typingInput.value=s;
    nodes.typingInput.handlers.input();
  }
  function phrase(){return nodes.prompt.children[0].children.map(x=>x.textContent).join('')}
  function tap(i,heightRatio){
    const b=nodes.targetButtons.children[i];assert(!b.disabled);
    const x=parseFloat(b.style.left)+.5*parseFloat(b.style.width),y=parseFloat(b.style.top)+heightRatio*parseFloat(b.style.height);
    const marked=nodes.targetButtons.children.filter(t=>x>=parseFloat(t.style.left)&&x<=parseFloat(t.style.left)+parseFloat(t.style.width)&&y>=parseFloat(t.style.top)&&y<=parseFloat(t.style.top)+parseFloat(t.style.height));
    assert.equal(marked.length,1);assert.equal(marked[0],b);return b.click();
  }
  return {n:nodes,frame,type,phrase,tap,clock};
}
test('range control covers the hat, torso and base across mobile and desktop',async()=>{
  for(const width of [320,390,1440]){
    const {n,frame,tap,type,phrase}=client({width});
    n.practiceBtn.click();n.startPractice.click();await frame();
    assert.equal(n.targetButtons.children.length,3);assert(!n.aimConfirm);
    for(let i=0;i<3;i++){
      await tap(i,[.03,.5,.95][i]);assert(n.targetButtons.children.every(b=>b.disabled));
      assert.equal(n.phaseBadge.textContent,'STAND BY');
      if(width<=480){type('Early');assert.equal(n.typingInput.value,'')}
      await frame(3100);assert.equal(n.phaseBadge.textContent,'DRAW');
      const line=phrase();assert(line.endsWith('.'));
      type(line[0]);type('');assert.equal(n.liveRisk.textContent,'0%');
      await frame(2000);type(line);await frame(1400);
      assert.equal(n.resultTitle.textContent,'Clean hit.');assert.equal(n.coins.textContent,(i+1)*4);
      n.nextRound.click();await frame();
    }
  }
});
test('practice miss after one corrected typo, no extra penalty on deletion, timeout',async()=>{
  const {n,frame,tap,type,phrase}=client();
  n.startPractice.click();await frame();await tap(0,.3);await frame(3100);
  const line=phrase();type('!');assert.equal(n.liveRisk.textContent,'5%');type('');
  assert.equal(n.liveRisk.textContent,'5%');type(line);await frame(1800);
  assert.equal(n.resultTitle.textContent,'Shot missed.');assert.equal(n.coins.textContent,0);
  n.nextRound.click();await frame();assert.equal(n.liveRisk.textContent,'0%');
  await tap(2,.75);await frame(3010);await frame(31000);await frame(1400);
  assert.equal(n.resultTitle.textContent,'Time ran out.');
});
test('two client sessions, one-click private choices, corrected miss, clean reply and next round',async()=>{
  const a=client({width:1200}),b=client();
  a.n.playerName.value='A';await a.n.createRoom.click();await a.frame();
  b.n.playerName.value='B';b.n.roomCode.value=a.n.lobbyCode.textContent;await b.n.joinRoom.click();
  await a.frame(600);await b.frame(600);
  await a.n.startMatch.click();await a.frame(600);await b.frame(600);
  await a.tap(0,.9);await b.tap(0,.14);
  const r=rooms.get(a.n.lobbyCode.textContent);
  assert.equal(r.phase,'countdown');
  r.deadline=Date.now()-4800;await a.frame(3800);await b.frame(3800);
  assert.equal(a.phrase(),b.phrase());const p=a.phrase();
  a.type('?');a.type('');a.type(p);await a.frame(250);await b.frame(250);
  assert.equal(r.events[0].outcome,'miss');assert.equal(b.n.typingInput.disabled,false);
  b.type(p);await b.frame(300);await a.frame(300);await b.frame(1500);await a.frame(1500);
  assert.equal(b.n.resultTitle.textContent,'Round won.');assert.equal(a.n.resultTitle.textContent,'B wins.');
  assert.equal(b.n.coins.textContent,15);assert.equal(a.n.coins.textContent,0);
  assert.equal(b.n.nextRound.disabled,true);await a.n.nextRound.click();await b.frame(500);
  assert.equal(b.n.roundTitle.textContent,'Standoff · Round 2');
  assert.equal(a.n.liveRisk.textContent,'0%');assert.equal(b.n.liveRisk.textContent,'0%');
});

function aimAt(client,i,x,y){
  const b=client.n.targetButtons.children[i];
  assert(!b.disabled);
  const width=parseFloat(b.style.width),height=parseFloat(b.style.height);
  b.getBoundingClientRect=()=>({left:13,top:21,width,height});
  return b.onclick({detail:1,clientX:13+width*x,clientY:21+height*y});
}
test('pointer coordinates select head, hands, legs and body with one click and accurate feedback',async()=>{
  for(const [x,y,zone,risk] of [[.48,.065,'Head',55],[.11,.5,'Hand',45],[.92,.485,'Hand',45],[.35,.82,'Leg',25],[.5,.35,'Chest',0]]){
    const a=client({rng:.99});a.n.startPractice.click();await a.frame();
    await aimAt(a,0,x,y);
    assert(a.n.targetStatus.textContent.includes(zone));
    assert.equal(a.n.liveRisk.textContent,risk+'%');await a.frame(3100);
    a.type(a.phrase());await a.frame(1350);
    assert(a.n.resultDesc.textContent.includes(zone));assert(a.n.game.classList.contains('reviewing'));
    assert(a.n.game.classList.contains('replaying'));assert.equal(a.n.coins.textContent,4);
    a.n.replayBtn.click();await a.frame(900);assert.equal(a.n.coins.textContent,4);
  }
});
test('range rivals stay hurt, go down at zero, respawn and never double-award replays',async()=>{
  const a=client({rng:.99,width:1200});a.n.rangeType.value='riders2';a.n.startPractice.click();await a.frame();
  for(const remaining of [4,2,0,4]){
    await aimAt(a,2,.5,.28);await a.frame(3100);a.type(a.phrase());await a.frame(1400);
    assert(a.n.resultDesc.textContent.includes(remaining+' HP left'));
    assert.equal(a.n.resultDesc.textContent.includes('Out'),remaining===0);
    await a.frame(520);await a.frame(300);await a.frame(900);
    a.n.nextRound.click();await a.frame();assert(!a.n.game.classList.contains('reviewing'));
  }
  assert.equal(a.n.coins.textContent,16);
});
test('steel plate practice and optional phone aim preset both work',async()=>{
  const a=client();a.n.rangeType.value='steel';a.n.startPractice.click();await a.frame();
  await aimAt(a,2,.5,.1);assert.equal(a.n.liveRisk.textContent,'0%');await a.frame(3100);
  a.type(a.phrase());await a.frame(500);await a.frame(950);assert(a.n.replayBtn.classList.contains('hidden'));
  const b=client();b.n.startPractice.click();await b.frame();
  b.n.zones.children[4].click();await aimAt(b,1,.5,.31);assert.equal(b.n.liveRisk.textContent,'45%');
});
test('both clients watch the same hand disarm and next round starts with health intact',async()=>{
  const a=client({width:1200,netRoll:99}),b=client();
  a.n.playerName.value='A';await a.n.createRoom.click();await a.frame();
  b.n.playerName.value='B';b.n.roomCode.value=a.n.lobbyCode.textContent;await b.n.joinRoom.click();
  a.n.roundRule.value='survivor';await a.n.roundRule.onchange();await a.frame(600);await b.frame(600);
  await a.n.startMatch.click();await a.frame(600);await b.frame(600);
  await aimAt(a,0,.9,.51);await aimAt(b,0,.5,.35);
  const r=rooms.get(a.n.lobbyCode.textContent);
  r.deadline=Date.now()-4300;await a.frame(3800);await b.frame(3800);
  a.type(a.phrase());await a.frame(275);await b.frame(275);
  assert(b.n.typingInput.disabled);assert.equal(r.events[0].zone,'hand');
  await a.frame(1500);await b.frame(1500);
  for(const person of [a,b]){
    assert(person.n.resultDesc.textContent.includes('Disarmed'));
    assert(person.n.game.classList.contains('replaying'));assert.equal(person.n.timer.textContent,'1 / 1');
    await person.frame(520);await person.frame(280);await person.frame(1230);
  }
  await a.n.nextRound.click();await b.frame(500);
  assert.equal(r.players[1].hp,5);assert(!r.players[1].disarmed);
  assert(!b.n.targetButtons.children[0].disabled);
});
test('inspect wear shows the last hit, survives a replay, and resets after a range knockout',async()=>{
  const a=client({rng:.99,width:360});
  a.n.startPractice.click();await a.frame();
  await aimAt(a,0,.42,.108);await a.frame(3100);a.type(a.phrase());await a.frame(1500);
  assert.equal(a.n.inspectName.textContent,'Rook · Head');assert(!a.n.inspectBtn.classList.contains('hidden'));
  a.n.inspectBtn.click();assert(a.n.modalBody.innerHTML.includes('cheek graze'));
  a.n.closeModal.click();a.n.replayBtn.click();await a.frame(550);
  a.n.nextRound.click();await a.frame();
  await aimAt(a,0,.44,.31);await a.frame(3100);a.type(a.phrase());await a.frame(1400);
  a.n.inspectBtn.click();assert(a.n.modalBody.innerHTML.includes('cheek graze'));
  assert(a.n.modalBody.innerHTML.includes('Torn coat'));a.n.closeModal.click();
  a.n.nextRound.click();await a.frame();
  await aimAt(a,0,.8,.48);await a.frame(3100);a.type(a.phrase());await a.frame(1500);
  a.n.inspectBtn.click();assert(!a.n.modalBody.innerHTML.includes('cheek graze'));
  assert(a.n.modalBody.innerHTML.includes('Grazed hand'));
});
test('hip fire disables precision presets and leaves an invalid tap open for correction',async()=>{
  const a=client({rng:.99});
  a.n.rangeInjury.value='arm';a.n.startPractice.click();await a.frame();
  assert.match(a.n.prompt.textContent,/Hip fire/);
  assert.deepEqual(a.n.zones.children.map(x=>x.disabled),[false,false,true,false,true,true]);
  for(const [x,y] of [[.5,.09],[.2,.31],[.9,.51]]){
    await aimAt(a,0,x,y);assert.match(a.n.toast.textContent,/Hip fire/);
    assert(!a.n.targetButtons.children[0].disabled);
  }
  await aimAt(a,0,.48,.32);assert.match(a.n.targetStatus.textContent,/Chest/);
  await a.frame(3100);a.type(a.phrase());await a.frame(1470);await a.frame(500);
  assert.match(a.n.resultDesc.textContent,/Chest/);
  const b=client({rng:.09});b.n.rangeInjury.value='leg';b.n.startPractice.click();await b.frame();
  await aimAt(b,0,.5,.3);assert.equal(b.n.liveRisk.textContent,'15%');
  await b.frame(3100);b.type(b.phrase());await b.frame(1500);
  assert.match(b.n.resultDesc.textContent,/Miss/);
});
test('two clients carry an arm wound from the result into a restricted return shot',async()=>{
  const a=client({width:1200,netRoll:99}),b=client({netRoll:99});
  a.n.playerName.value='A';await a.n.createRoom.click();await a.frame();
  b.n.playerName.value='B';b.n.roomCode.value=a.n.lobbyCode.textContent;await b.n.joinRoom.click();
  a.n.roundRule.value='survivor';await a.n.roundRule.onchange();await a.frame(600);await b.frame(600);
  await a.n.startMatch.click();await a.frame(600);await b.frame(600);
  await aimAt(a,0,.18,.32);await aimAt(b,0,.5,.30);
  const r=rooms.get(a.n.lobbyCode.textContent);
  r.deadline=Date.now()-4300;await a.frame(3800);await b.frame(3800);
  a.type(a.phrase());await a.frame(275);await b.frame(275);
  b.type(b.phrase());await a.frame(450);await b.frame(450);await a.frame(1550);await b.frame(1550);
  assert.match(b.n.resultDesc.textContent,/hip fire/);
  await a.n.nextRound.click();await b.frame(520);
  assert.match(b.n.prompt.textContent,/Hip fire/);assert(b.n.zones.children[5].disabled);
  assert.equal(a.n.liveRisk.textContent,'5%');assert.equal(b.n.liveRisk.textContent,'0%');
  await aimAt(b,0,.5,.1);assert(!r.players[1].target);
  await aimAt(b,0,.5,.42);await aimAt(a,0,.56,.31);
  r.deadline=Date.now()-4300;await a.frame(3800);await b.frame(3800);
  assert.equal(b.phrase(),a.phrase());b.type(b.phrase());await a.frame(255);
  assert.equal(r.events[0].hip,true);assert.equal(r.events[0].zone,'belly');
});
