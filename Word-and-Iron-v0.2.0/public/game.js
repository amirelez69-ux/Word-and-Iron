(() => {
'use strict';
const $=id=>document.getElementById(id);
const screens=[...document.querySelectorAll('.screen')];
const safeStorage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
const initial={coins:0,owned:['drifter'],equipped:'drifter',practice:0,hits:0,bestWpm:0,attempts:0,accuracyTotal:0,roundWins:0,matchWins:0};
let profile={...initial};
try{profile={...initial,...JSON.parse(safeStorage.get('word-iron-profile-v1')||'{}')}}catch{}
if(!Array.isArray(profile.owned)||!profile.owned.includes('drifter'))profile.owned=['drifter'];
const weapons=[
  {id:'drifter',name:'The Drifter',price:0,desc:'Weathered steel and a well-worn walnut grip.'},
  {id:'copper',name:'Copperhead',price:45,desc:'A warm copper finish and dark frontier leather.'},
  {id:'midnight',name:'Midnight Trail',price:90,desc:'Smoked metal with a restrained charcoal finish.'},
  {id:'sunburst',name:'Sunburst',price:160,desc:'Sunlit brass, warm wood and an ornate finish.'}
];
const practicePrompts={
 easy:['Dust on the trail.','The sun is low.','A quiet town.','Ride into town.','Follow the river.','The bell rang.','The horse waits.','A warm desert wind.','The road bends west.','A rider at dawn.','No time to waste.','The moon is bright.'],
 normal:['A lone rider crossed the valley.','The desert wind carries a tale.','Every trail leads somewhere new.','The train vanished into the dusk.','Dust settles on the old saloon.','Keep your eyes on the horizon.','The truth rides a tired horse.','Gold cannot buy a clear conscience.','The old bell rang at high noon.','A promise is worth more than gold.','The river runs beneath the moon.','Luck favors the patient traveler.'],
 hard:['The lantern flickered as the last train left town.','Beyond the canyon, a cold wind swept across the desert.','The quiet stranger smiled, tipped his hat, and walked away.','When the sun set, the whole town gathered by the station.','The old map was torn, faded, and covered in dust.','Across the prairie, lanterns glowed beneath the silver moon.','A patient traveler knows when to rest and when to ride.','Fortune may favor the brave, but wisdom keeps them alive.','The shopkeeper locked the door just as the storm arrived.','The mountains stood silent while the dusty wagons rolled west.']
};
const difficultyInfo={easy:{name:'Warm-up',time:30,reward:4},normal:{name:'Trail hand',time:25,reward:7},hard:{name:'Sharpshooter',time:22,reward:10}};
let difficulty='easy', mode=null, room=null, state=null, clockOffset=0, selected=null, phase='', round=0, practice=null, pollTimer=null, pollGeneration=0, wasSubmitting=false, locked=false, lastStateTime=0, errorAt=0;
let localPrompt='',inputStart=0,typed='',lastTyped='',attempts=0,correctAttempts=0,done=false,feedbackUntil=0,seenEvents=0,settledRounds=new Set(),resultTimer=null,toastTimer=null;
let entry=DuelRules.empty(), edits=[], pendingChoice=false, lastCount=-1, targetSignature='', resultSeen=false;
let soundOn=safeStorage.get('word-iron-sound')!=='off';
const menuScene=new FrontierScene($('menuScene'),{menu:true});
const scene=new FrontierScene($('gameScene'));
function save(){safeStorage.set('word-iron-profile-v1',JSON.stringify(profile));$('coins').textContent=profile.coins;$('weaponLabel').textContent=(weapons.find(x=>x.id===profile.equipped)||weapons[0]).name.toUpperCase();scene.skin=profile.equipped;window.preloadFinish(profile.equipped)}
save();
function show(id){screens.forEach(s=>s.classList.toggle('active',s.id===id));window.scrollTo({top:0,behavior:'instant'});if(id!=='game')$('resultSheet').classList.add('hidden')}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function flashText(s,sub='',ms=700){$('bigText').textContent=s;$('bigSub').textContent=sub;$('bigOverlay').classList.remove('hidden');feedbackUntil=performance.now()+ms}
function bigHide(){feedbackUntil=0;$('bigOverlay').classList.add('hidden')}
function setSound(){ $('soundBtn').textContent=soundOn?'Sound on':'Sound off';$('soundBtn').setAttribute('aria-pressed',String(soundOn));safeStorage.set('word-iron-sound',soundOn?'on':'off') }
setSound();
let audioCtx=null;
function unlockAudio(){if(!soundOn)return;try{audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume()}catch{}}
function tone(freq=390,dur=.07,volume=.045,type='sine'){if(!soundOn)return;unlockAudio();if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime;o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+dur)}
function shotSound(){if(!soundOn)return;unlockAudio();if(!audioCtx)return;const n=Math.floor(audioCtx.sampleRate*.18),buf=audioCtx.createBuffer(1,n,audioCtx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/n*7);const src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),gain=audioCtx.createGain();src.buffer=buf;filter.type='lowpass';filter.frequency.value=670;gain.gain.value=.22;src.connect(filter);filter.connect(gain);gain.connect(audioCtx.destination);src.start();tone(145,.13,.055,'triangle')}
$('soundBtn').onclick=()=>{soundOn=!soundOn;setSound();if(soundOn)tone()};
function showModal(title,body,kicker='WORD & IRON'){ $('modalKicker').textContent=kicker;$('modalTitle').textContent=title;$('modalBody').innerHTML=body;const d=$('modal');if(!d.open)d.showModal() }
$('closeModal').onclick=()=>$('modal').close();$('modal').addEventListener('click',e=>{if(e.target===$('modal'))$('modal').close()});
function openShop(){
  showModal('Gunsmith', '<p class="shop-intro">Your gear is cosmetic only. Earn frontier coins in the range and in head-to-head matches. Balance: <strong>'+profile.coins+' ✦</strong></p><div class="shop-grid">'+weapons.map(w=>'<div class="shop-card '+(profile.equipped===w.id?'equipped':'')+'"><canvas data-preview="'+w.id+'" aria-label="'+w.name+' preview"></canvas><h3>'+w.name+'</h3><p>'+w.desc+'</p><button class="'+(profile.equipped===w.id?'secondary-btn':'primary-btn')+'" data-weapon="'+w.id+'" '+(profile.equipped===w.id?'disabled':'')+'>'+ (profile.equipped===w.id?'Equipped':profile.owned.includes(w.id)?'Equip':'Unlock · '+w.price+' ✦')+'</button></div>').join('')+'</div>','FRONTIER GEAR');
  requestAnimationFrame(()=>document.querySelectorAll('[data-preview]').forEach(c=>drawWeaponPreview(c,c.dataset.preview)));
}
$('shopBtn').onclick=openShop;$('shopBtn2').onclick=openShop;
$('modalBody').addEventListener('click',e=>{const btn=e.target.closest('[data-weapon]');if(!btn)return;const w=weapons.find(x=>x.id===btn.dataset.weapon);if(!w)return;if(!profile.owned.includes(w.id)){if(profile.coins<w.price){btn.textContent='Need '+(w.price-profile.coins)+' more coins';return;}profile.coins-=w.price;profile.owned.push(w.id);toast(w.name+' unlocked.')}else toast(w.name+' equipped.');profile.equipped=w.id;save();tone(530);openShop()});
$('statsBtn').onclick=()=>showModal('Your frontier record','<p class="dialog-copy">Your stats and unlocked gear are saved in this browser. Practice your typing, then challenge the posse.</p><div class="record-grid">'+[
  [profile.bestWpm,'BEST WPM'],[profile.attempts?Math.round(profile.accuracyTotal/profile.attempts)+'%':'—','AVG ACCURACY'],[profile.practice,'RANGE ATTEMPTS'],[profile.hits,'RANGE HITS'],[profile.roundWins,'ROUND WINS'],[profile.matchWins,'MATCH WINS']
].map(x=>metric(x[0],x[1])).join('')+'</div>','PERSONAL RECORD');
$('howBtn').onclick=()=>showModal('How to play','<div class="rules">'+[
 ['1','Choose once','Click or tap anywhere on a target or rival. In a room, your choice stays private. If the 12 seconds run out, the game chooses for you.'],
 ['2','Wait for the bell','Everyone sees the same line after the three-second countdown. Type every capital, space and punctuation mark. Your last correct character fires automatically.'],
 ['3','Watch your miss risk','Each wrong character adds 5 percentage points, up to 40%. Corrections take time but the backspace key adds no extra risk. A perfect line always hits a standing target.'],
 ['4','First hit wins','The server checks finished lines in arrival order. The first hit wins the round. If you miss, your rivals can still finish. You get one shot each. No hits means no point. First to three wins the match.'],
 ['5','Last standing','The host can choose this rule in the lobby. Eliminated players cannot shoot. A shot at a fallen rival is spent. The last player standing wins. If several survive, the first surviving player to hit scores the point.'],
 ['6','Earn new finishes','Earn coins for range hits and duel wins. All four finishes play the same.']
].map(x=>'<div class="rule"><b>'+x[0]+'</b><div><strong>'+x[1]+'</strong><p>'+x[2]+'</p></div></div>').join('')+'</div>','THE RULES');
function metric(value,label){return '<div class="metric"><strong>'+esc(value)+'</strong><small>'+esc(label)+'</small></div>'}
$('practiceBtn').onclick=()=>{unlockAudio();show('rangeSetup')};
$('multiplayerBtn').onclick=()=>{unlockAudio();
  if(window.WI_OFFLINE||location.protocol==='file:'){
    showModal('Play with friends','<p class="dialog-copy">Rooms run on the Word &amp; Iron game server. Open the multiplayer project from the ZIP and run <strong>npm start</strong>, or use your deployed game URL. You can play the full practice range in this file.</p>','MULTIPLAYER');return
  }$('playerName').value=safeStorage.get('word-iron-name')||'';$('setupError').textContent='';show('setup')};
document.querySelectorAll('.back-menu').forEach(b=>b.onclick=()=>show('menu'));
document.querySelectorAll('[data-difficulty]').forEach(b=>b.onclick=()=>{difficulty=b.dataset.difficulty;document.querySelectorAll('[data-difficulty]').forEach(c=>c.classList.toggle('selected',c===b));tone(350,.04)});
$('startPractice').onclick=()=>{unlockAudio();mode='practice';startPractice()};
$('homeBtn').onclick=()=>exitGame(true);
$('leaveLobby').onclick=()=>exitGame(true);
$('leaveGame').onclick=()=>exitGame(true);
$('resultHome').onclick=()=>exitGame(true);
async function exitGame(confirmLeave=false){
  if(room&&confirmLeave&&!window.confirm('Leave this standoff?'))return;
  const old=room;room=null;mode=null;state=null;practice=null;phase='';pollGeneration++;clearTimeout(pollTimer);clearTimeout(resultTimer);scene.holster();$('resultSheet').classList.add('hidden');show('menu');
  if(old)try{await request('leave',{},old)}catch{}
}
function request(action,data={},session=room){
  const body=session?{...session,...data}:data;
  return fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(async res=>{let j;try{j=await res.json()}catch{throw Error('The game server is not available. Run the included server for multiplayer.')};if(!res.ok)throw Error(j.error||'Could not connect.');return j});
}
async function connect(kind){
  const name=$('playerName').value.trim()||'Drifter';safeStorage.set('word-iron-name',name);$('setupError').textContent='';
  $('createRoom').disabled=$('joinRoom').disabled=true;
  try{
    if(location.protocol==='file:')throw Error('Run npm start, then open localhost:3000 to play multiplayer.');
    const response=await request(kind,{name,code:$('roomCode').value.trim().toUpperCase()},null);
    mode='multi';room={code:response.state.code,playerId:response.playerId,token:response.token};lastStateTime=0;settledRounds=new Set();state=null;round=0;applyState(response.state);startPolling()
  }catch(e){$('setupError').textContent=e.message}finally{$('createRoom').disabled=$('joinRoom').disabled=false}
}
$('createRoom').onclick=()=>connect('create');$('joinRoom').onclick=()=>connect('join');$('roomCode').oninput=()=>{$('roomCode').value=$('roomCode').value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5)};
$('roomCode').addEventListener('keydown',e=>{if(e.key==='Enter')connect('join')});
$('copyCode').onclick=async()=>{if(!room)return;try{await navigator.clipboard.writeText(room.code);toast('Room code copied.')}catch{toast('Room code: '+room.code)}};
async function action(name,data={}){const active=room;if(!active)return;try{const j=await request(name,data,active);if(room===active&&j.state)applyState(j.state);return true}catch(e){if(room===active){if(name!=='submit')toast(e.message);if(name==='start')$('lobbyError').textContent=e.message}return false}}
$('startMatch').onclick=()=>action('start');
function startPolling(){
  const g=++pollGeneration;
  async function poll(){
    if(g!==pollGeneration||!room)return;
    const active=room;try{const j=state?.phase==='countdown'?await request('draw',{roundId:state.roundId},active):await request('state',{},active);if(room===active&&g===pollGeneration){applyState(j.state);errorAt=0}}catch(e){if(g!==pollGeneration)return;if(!errorAt){errorAt=Date.now();toast('Connection interrupted. Retrying…')}if(Date.now()-errorAt>12000){toast('Could not reconnect. Return to the menu and rejoin.');errorAt=Date.now()}}
    if(g===pollGeneration&&room)pollTimer=setTimeout(poll,state?.phase==='lobby'?450:state?.phase==='countdown'?10:145)
  }
  clearTimeout(pollTimer);poll()
}
$('roundRule').onchange=()=>action('rule',{rule:$('roundRule').value});
function avatar(p){
  const key='rider'+p.avatar;
  return '<div class="player-avatar"><img alt="" src="'+(window.WI_ASSETS?.[key]||'./art/'+key+'.webp')+'"></div>'
}
function renderLobby(){
  if(!state)return;
  if(!$('lobby').classList.contains('active')){clearTimeout(resultTimer);show('lobby');$('lobbyError').textContent=''}
  $('roundRule').disabled=state.meId!==state.hostId;
  if(document.activeElement!==$('roundRule')||$('roundRule').disabled)$('roundRule').value=state.rule;
  $('ruleText').textContent=state.rule==='first'?'First hit takes the point. A miss leaves the round open.':'Survive the standoff. The fastest hit among survivors breaks a tie.';$('lobbyCode').textContent=state.code;$('lobbyCount').textContent=state.players.length+' / '+state.maxPlayers;
  $('lobbyPlayers').innerHTML=state.players.map(p=>'<div class="lobby-player">'+avatar(p)+'<span>'+esc(p.name)+(p.id===state.meId?' (you)':'')+'</span><span class="tag">'+(p.id===state.hostId?'HOST':'READY')+'</span></div>').join('')+Array.from({length:state.maxPlayers-state.players.length},()=>'<div class="lobby-player empty"><div class="player-avatar">·</div><span>Open seat</span></div>').join('');
  const host=state.hostId===state.meId;$('startMatch').disabled=!host||state.players.length<2;$('startMatch').innerHTML=host?'Start standoff <span>→</span>':'Waiting for host';$('lobbyHint').textContent=host?'Share the room code. When everyone is here, start the match.':'You are in. The host will start the match.';
}
function resetRound(){
  clearTimeout(resultTimer);
  $('resultSheet').classList.add('hidden');
  $('eventFeed').replaceChildren();
  seenEvents=0;selected=null;locked=false;pendingChoice=false;wasSubmitting=false;
  entry=DuelRules.empty();edits=[];lastCount=-1;targetSignature='';resultSeen=false;
  scene.holster();
  localPrompt='';typed='';lastTyped='';attempts=0;correctAttempts=0;done=false;inputStart=0;feedbackUntil=0;
  input.value='';input.classList.remove('error');
  $('progressBar').style.width='0%';$('liveWpm').textContent='—';$('liveAccuracy').textContent='—';
  updateRisk();bigHide();
}
function startPractice(){
  resetRound();phase='aim';round++;
  const d=difficultyInfo[difficulty],list=practicePrompts[difficulty];
  let phrase=list[Math.floor(Math.random()*list.length)];
  if(phrase===practice?.phrase)phrase=list[(list.indexOf(phrase)+1)%list.length];
  const targets=['Left silhouette','Sheriff silhouette','Right silhouette'].map((name,i)=>({id:['left','center','right'][i],name,alive:true}));
  practice={phase:'aim',phrase,targets,deadline:null,start:null,time:d.time};
  show('game');$('modeLabel').textContent='SOLO PRACTICE';$('roundTitle').textContent=d.name+' range';
  scene.set({range:true,targets,skin:profile.equipped});
  renderStandings();renderPhase('aim');
}
function applyState(next){
  if(!room||next.code!==room.code||next.serverTime<lastStateTime)return;
  lastStateTime=next.serverTime;clockOffset=next.serverTime-Date.now();
  const old=state;state=next;
  if(state.phase==='lobby'){renderLobby();return}
  if(!$('game').classList.contains('active'))show('game');
  if(!old||old.phase==='lobby'||old.roundId!==state.roundId){resetRound();round=state.round;phase=''}
  mode='multi';$('modeLabel').textContent=(state.rule==='first'?'FIRST HIT WINS':'LAST STANDING')+' · '+state.code;
  $('roundTitle').textContent='Standoff · Round '+state.round;
  if(state.myTarget){selected=state.myTarget;locked=true;scene.selected=selected}
  else if(!pendingChoice&&phase==='aim'&&locked){locked=false;selected=scene.selected=null;renderPhase('aim')}
  const rivals=currentTargets();
  scene.set({range:false,targets:rivals,skin:profile.equipped});
  setTargets(rivals);renderStandings();
  if(phase!==state.phase)renderPhase(state.phase);
  const me=state.players.find(p=>p.id===state.meId);
  if(state.phase==='aim'&&locked)waiting();
  if(state.phase==='type'&&me&&(!me.alive||me.fired)){
    input.disabled=true;done=true;
    if(!me.alive){$('typingTitle').textContent='Out this round';$('typingHint').textContent='Watch the remaining players.'}
    else{
      $('typingTitle').textContent=me.shot.hit?'Hit!':me.shot.outcome==='gone'?'Target down':'Miss!';
      $('typingHint').textContent=me.shot.hit?'Your shot landed. The standoff continues.':me.shot.outcome==='gone'?'Your rival was already out.':riskText(me.shot.errors)+' Your rivals can still fire.';
    }
  }
  renderEvents();
  if(state.phase==='result'){
    scheduleMultiResult();
    if(!$('resultSheet').classList.contains('hidden'))setNext();
  }
}
function waiting(){
  const n=currentTargets().find(x=>x.id===selected)?.name;
  $('targetStatus').textContent=n?'Aiming at '+n:'Waiting for rivals';
  $('typingTitle').textContent='Mark chosen';
  $('prompt').textContent='Waiting for the other players…';
  $('phaseBadge').textContent='READY';
}
function currentTargets(){return mode==='practice'?practice?.targets||[]:state?.players.filter(p=>p.id!==state.meId)||[]}
function setTargets(list){
  const layer=$('targetButtons'), signature=mode+'|'+list.map(p=>p.id).join('|');
  if(signature!==targetSignature){
    targetSignature=signature;layer.replaceChildren();scene.key='';
    list.forEach(p=>{
      const b=document.createElement('button');b.className='target-btn';b.dataset.target=p.id;
      b.setAttribute('aria-label','Choose '+p.name);
      if(mode==='multi'){
        const tag=document.createElement('span');tag.className='target-name';tag.textContent=p.name;b.append(tag)
      }
      b.onclick=()=>selectTarget(p.id);
      b.onpointerenter=b.onfocus=()=>{if(!locked&&phase==='aim')scene.hover=p.id};
      b.onpointerleave=b.onblur=()=>{if(scene.hover===p.id)scene.hover=null};
      layer.append(b);
    });
  }
  for(const b of layer.children){
    const target=list.find(x=>x.id===b.dataset.target);
    b.classList.toggle('selected',b.dataset.target===selected);
    b.classList.toggle('down',!target?.alive);
    b.disabled=phase!=='aim'||locked||!target?.alive;
  }
}
// Project the HTML controls from the very same bounds used to draw the artwork.
scene.onPositions=positions=>{
  for(const b of $('targetButtons').children){
    const p=positions.find(x=>x.id===b.dataset.target);if(!p)continue;
    const pad=Math.max(0,Math.min(5,(44-p.width)/2));
    Object.assign(b.style,{left:(p.left-pad)+'px',top:p.y+'px',width:(p.width+pad*2)+'px',height:p.height+'px'});
  }
};
async function selectTarget(id){
  if(phase!=='aim'||locked||!currentTargets().some(p=>p.id===id&&p.alive))return;
  locked=true;selected=scene.selected=id;scene.hover=null;setTargets(currentTargets());
  unlockAudio();tone(355,.065);
  if(mode==='practice'){
    practice.phase='countdown';practice.deadline=Date.now()+3000;
    renderPhase('countdown');prepareTouch();return
  }
  waiting();pendingChoice=true;prepareTouch();
  const curr=state.roundId;
  const ok=await action('aim',{targetId:id,roundId:curr});
  if(state?.roundId!==curr)return;
  pendingChoice=false;
  if(!ok&&state.phase==='aim'&&!state.myTarget){selected=scene.selected=null;locked=false;renderPhase('aim')}
}
function prepareTouch(){
  if(!matchMedia('(pointer:coarse)').matches)return;
  const panel=document.querySelector('.typing-panel');
  panel.classList.add('primed');input.disabled=false;input.placeholder='Wait for the bell…';
  input.focus({preventScroll:true});
}
function renderPhase(p){
  phase=p;
  const panel=document.querySelector('.typing-panel');
  if(p==='aim'||p==='result')panel.classList.remove('primed');
  if(!panel.classList.contains('primed'))input.disabled=true;
  setTargets(currentTargets());
  document.querySelector('.typing-panel').classList.toggle('choosing',p==='aim'||p==='countdown');
  if(p==='aim'){
    $('phaseBadge').textContent=mode==='practice'?'CHOOSE A TARGET':'CHOOSE A RIVAL';
    $('typingLabel').textContent='AIM';$('typingTitle').textContent='Pick your mark';
    $('prompt').className='prompt muted';
    $('prompt').textContent=mode==='practice'?'Tap anywhere on a silhouette to start the countdown.':'Tap any rival to choose them. Your choice stays private.';
    $('targetStatus').textContent=mode==='practice'?'Choose any silhouette':'Choose a rival';
    $('typingHint').textContent=mode==='practice'?'Type exactly when the bell rings. Each typo adds 5% miss risk, up to 40%.':'The draw begins when everyone chooses or the timer expires.';
    bigHide();scene.holster();
    if(selected)scene.selected=selected;
  }else if(p==='countdown'){
    $('phaseBadge').textContent='STAND BY';$('typingLabel').textContent='GET READY';$('typingTitle').textContent='Steady…';
    $('prompt').className='prompt muted';$('prompt').textContent='Watch for the sentence at the bell.';
    $('typingHint').textContent='A clean line always hits. Each wrong character adds 5% miss risk, up to 40%.';
    scene.ready();$('targetStatus').textContent=mode==='multi'?'Aiming at '+(currentTargets().find(x=>x.id===selected)?.name||'rival'):'Stand by';
  }else if(p==='type'){
    localPrompt=mode==='practice'?practice.phrase:state.phrase;
    inputStart=mode==='practice'?practice.start:state.roundStart-clockOffset;
    $('phaseBadge').textContent='DRAW';$('typingLabel').textContent='TYPE TO FIRE';$('typingTitle').textContent='Match the line';
    input.value='';input.placeholder='Type the line here…';input.disabled=false;input.maxLength=localPrompt.length;
    $('typingHint').textContent='Capitals, spaces and punctuation count. A clean line always hits.';
    $('targetStatus').textContent='One shot';renderPrompt();flashText('DRAW','',465);tone(640,.24,.06,'triangle');
    input.focus({preventScroll:true});
    if(input.getBoundingClientRect().bottom>window.innerHeight)input.scrollIntoView({block:'nearest'});
  }else if(p==='result'){
    $('phaseBadge').textContent='ROUND COMPLETE';$('typingLabel').textContent='ROUND COMPLETE';
    $('typingTitle').textContent='The dust settles';bigHide();$('timer').textContent='';$('typingHint').textContent='';$('targetStatus').textContent='Round complete';
  }
}
function updateRisk(){
  const chance=DuelRules.risk(entry.errors);
  $('liveRisk').textContent=chance+'%';$('liveRisk').classList.toggle('risky',chance>0);
}
function riskText(errors){
  return errors+' '+(errors===1?'typo':'typos')+' · '+DuelRules.risk(errors)+'% miss risk.';
}
function renderPrompt(){
  const p=$('prompt');p.className='prompt';
  const frag=document.createDocumentFragment();
  let good=0,bad=0;
  for(let i=0;i<localPrompt.length;i++){
    const span=document.createElement('span');span.textContent=localPrompt[i];
    if(i<typed.length){
      if(typed[i]===localPrompt[i]){span.className='good';good++}
      else {span.className='bad';bad++;if(localPrompt[i]===' ')span.textContent='␣'}
    }else if(i===typed.length)span.className='cursor';
    frag.append(span)
  }
  p.replaceChildren(frag);
  scene.progress=good/localPrompt.length;
  $('progressBar').style.width=Math.round(scene.progress*100)+'%';
  input.classList.toggle('error',bad>0);
  $('typingHint').textContent=bad?'Fix the underlined characters to fire. '+riskText(entry.errors):
    entry.errors?riskText(entry.errors)+' Backspace adds no extra risk.':'Capitals, spaces and punctuation count. A clean line always hits.';
}
function stats(elapsed){
  const ms=Math.max(1,elapsed??Date.now()-inputStart);
  return {elapsed:ms,acc:attempts?Math.round(correctAttempts/attempts*100):0,wpm:Math.round(localPrompt.length*12000/ms)};
}
function liveStats(){
  if(!inputStart||!localPrompt)return;
  const elapsed=Math.max(1,Date.now()-inputStart);
  const correct=[...typed].filter((c,i)=>c===localPrompt[i]).length;
  $('liveWpm').textContent=correct?Math.min(999,Math.round(correct*12000/elapsed)):'—';
  $('liveAccuracy').textContent=attempts?Math.round(correctAttempts/attempts*100)+'%':'—';
}
function updateRecord(s,range=false,hit=true){
  if(attempts){profile.attempts++;profile.accuracyTotal+=s.acc}
  if(typed===localPrompt&&localPrompt)profile.bestWpm=Math.max(profile.bestWpm,s.wpm);
  if(range){profile.practice++;if(hit)profile.hits++}
  save()
}
const input=$('typingInput');
input.addEventListener('paste',e=>{e.preventDefault();toast('Type the sentence yourself. Pasting is disabled.')});
input.addEventListener('drop',e=>e.preventDefault());
input.addEventListener('beforeinput',e=>{if(phase!=='type'||['insertFromPaste','insertFromDrop'].includes(e.inputType))e.preventDefault()});
input.addEventListener('input',()=>{
  if(phase!=='type'){input.value='';return}
  if(done||wasSubmitting)return;
  if(mode==='practice'&&Date.now()>=practice.deadline){finishPractice('timeout',stats(practice.time*1000));return}
  const value=input.value.slice(0,localPrompt.length);if(input.value!==value)input.value=value;
  if(value===lastTyped)return;
  const edit=DuelRules.change(lastTyped,value);
  entry=DuelRules.apply(entry,localPrompt,edit);edits.push(edit);
  attempts=entry.attempts;correctAttempts=attempts-entry.errors;
  typed=lastTyped=value;updateRisk();renderPrompt();liveStats();
  if(typed===localPrompt){
    done=true;input.disabled=true;
    const s=stats();
    if(mode==='practice'){
      const resolved=DuelRules.resolve(entry.errors,size=>Math.floor(Math.random()*size));
      finishPractice(resolved.hit?'hit':'miss',s);
    }else submitMulti(s)
  }
});
async function submitMulti(s){
  if(wasSubmitting)return;
  wasSubmitting=true;
  const stamp=state.roundId;
  $('typingTitle').textContent='Line complete';$('typingHint').textContent='Resolving your shot…';
  const ok=await action('submit',{text:typed,edits,roundId:stamp});
  if(state?.roundId!==stamp)return;
  if(ok){updateRecord(s,false,true);return}
  await action('state');
  if(state?.roundId!==stamp)return;
  const me=state.players.find(x=>x.id===state.meId);
  if(state.phase==='type'&&me?.alive&&!me.fired){
    // A lost response never gives a second roll. A server-accepted shot is final.
    wasSubmitting=false;done=false;
    edits.pop();entry=edits.reduce((r,e)=>DuelRules.apply(r,localPrompt,e),DuelRules.empty());
    typed=lastTyped=input.value=entry.text;attempts=entry.attempts;correctAttempts=attempts-entry.errors;
    updateRisk();renderPrompt();input.disabled=false;input.focus({preventScroll:true});
    $('typingHint').textContent='Connection interrupted. Finish the line to retry.';
  }
}
function renderStandings(){
  if(mode==='practice'){
    $('standTitle').textContent='RANGE RECORD';
    $('standings').innerHTML='<div class="practice-row">Best speed <strong>'+profile.bestWpm+' WPM</strong></div><div class="practice-row">Range hits <strong>'+profile.hits+' / '+profile.practice+'</strong></div><div class="practice-row">Reward <strong>+'+difficultyInfo[difficulty].reward+' ✦</strong></div>';return
  }
  $('standTitle').textContent='FIRST TO THREE';
  const arr=[...state.players].sort((a,b)=>b.points-a.points);
  $('standings').innerHTML=arr.map(p=>'<div class="stand-row '+(p.id===state.meId?'me ':'')+(!p.alive?'out':'')+'">'+avatar(p)+'<span class="stand-name">'+esc(p.name)+(p.id===state.meId?' · You':'')+'</span><span class="stand-status">'+(!p.alive?'OUT':p.fired?(p.shot.hit?'HIT':'MISS'):state.phase==='aim'&&p.aimed?'READY':'')+'</span><span class="score-pips" aria-label="'+p.points+' points">'+Array.from({length:state.winPoints},(_,i)=>'<b class="'+(i<p.points?'on':'')+'"></b>').join('')+'</span></div>').join('')
}
function renderEvents(){
  const feed=$('eventFeed');
  for(const event of state.events.slice(seenEvents)){
    const from=state.players.find(p=>p.id===event.shooterId)?.name||'A rival',to=state.players.find(p=>p.id===event.targetId)?.name||'the target';
    const row=document.createElement('div');row.className='event-item';
    row.textContent=event.hit?from+' hit '+to:event.outcome==='gone'?from+' aimed at a fallen rival':from+' missed · '+event.chance+'% risk';
    feed.prepend(row);if(feed.children.length>3)feed.lastChild.remove();
    if(event.shooterId===state.meId){
      scene.shoot(event.hit,shotSound);
      $('targetStatus').textContent=event.hit?'Hit!':event.outcome==='gone'?'Target already down':'Miss!';
    }else if(event.targetId===state.meId&&event.hit){shotSound();flashText('OUT','',700)}
    else tone(150,.07,.032,'triangle');
  }
  seenEvents=state.events.length;
}
function finishPractice(outcome,s){
  if(!practice||practice.phase==='result')return;
  const hit=outcome==='hit',fired=outcome!=='timeout',reward=hit?difficultyInfo[difficulty].reward:0;
  practice.phase=phase='result';practice.deadline=null;done=true;input.disabled=true;bigHide();
  const title=hit?'Clean hit.':fired?'Shot missed.':'Time ran out.';
  if(fired){
    if(hit)practice.targets.find(p=>p.id===selected).alive=false;
    scene.shoot(hit,()=>{shotSound();if(hit)tone(1160,.33,.023,'triangle')});
    setTargets(practice.targets);
  }else tone(185,.18,.05);
  updateRecord(s,true,hit);profile.coins+=reward;save();renderStandings();
  $('phaseBadge').textContent=hit?'HIT':fired?'MISS':'TIME EXPIRED';
  $('typingTitle').textContent=title;$('targetStatus').textContent=title;
  $('timer').textContent=fired?(s.elapsed/1000).toFixed(2)+'s':'0.0';
  $('typingHint').textContent=riskText(entry.errors);
  const reason=fired?(hit?(entry.errors?'Your shot landed despite the risk.':'Perfect typing guaranteed the hit.'):'You finished the line, but the shot went wide.'):'Finish the entire line before the bell to fire.';
  resultTimer=setTimeout(()=>{if(mode!=='practice'||phase!=='result')return;
    showResult(title,reason+'\n'+riskText(entry.errors),[
      [fired?s.wpm:'—','WPM'],[attempts?s.acc+'%':'—','ACCURACY'],[(s.elapsed/1000).toFixed(2)+'s','TIME'],['+'+reward,'COINS']
    ],'Shoot again',startPractice,'RANGE COMPLETE');
  },fired?1290:450);
}
function setNext(){
  const host=state.hostId===state.meId;
  $('nextRound').disabled=!host;
  $('nextRound').textContent=host?(state.matchOver?'Rematch':'Next round'):'Waiting for host';
  $('nextRound').onclick=host?()=>action(state.matchOver?'rematch':'next'):null;
}
function scheduleMultiResult(){
  if(resultSeen)return;resultSeen=true;
  const key=state.roundId;
  if(settledRounds.has(key))return;
  settledRounds.add(key);clearTimeout(resultTimer);
  const me=state.players.find(p=>p.id===state.meId),winner=state.players.find(p=>p.id===state.winnerId),won=!!winner&&me?.id===winner.id,match=state.matchOver;
  let reward=0;
  if(won){profile.roundWins++;reward=15;if(match){profile.matchWins++;reward+=45}profile.coins+=reward;save()}
  const thisRoom=room;
  resultTimer=setTimeout(()=>{
    if(room!==thisRoom||state?.phase!=='result'||state.roundId!==key)return;
    const title=match?(won?'You win the match!':(winner?.name||'A rival')+' wins the match.'):(won?'Round won.':winner?winner.name+' wins.':'Stalemate.');
    const elapsed=winner?.shot?(winner.shot.elapsed/1000).toFixed(2)+'s':'';
    const summary=winner?(state.rule==='first'?'First hit in '+elapsed+' by '+(won?'you':winner.name)+'.':(won?'You scored.':winner.name+' scored.')+' '+(elapsed?'Hit in '+elapsed+'.':'')):'No one landed a winning shot. No point awarded.';
    const own=me?.shot?((me.shot.hit?'You hit. ':me.shot.outcome==='gone'?'Target already down. ':'You missed. ')+riskText(me.shot.errors)):'You did not fire.';
    const metrics=[[me?.shot?.wpm??'—','WPM'],[attempts?Math.round(correctAttempts/attempts*100)+'%':'—','ACCURACY'],[me?.points||0,'POINTS'],['+'+reward,'COINS']];
    showResult(title,summary+'\n'+own,metrics,'',null,match?'MATCH COMPLETE':'ROUND COMPLETE');setNext();
  },1350);
}
function showResult(title,desc,metrics,label,callback,kicker){
  $('resultEyebrow').textContent=kicker;$('resultTitle').textContent=title;$('resultDesc').textContent=desc;
  $('resultMetrics').innerHTML=metrics.map(x=>metric(x[0],x[1])).join('');
  $('nextRound').textContent=label;$('nextRound').disabled=!callback;
  $('nextRound').onclick=callback?()=>{unlockAudio();callback()}:null;
  $('resultSheet').classList.remove('hidden');
  if(callback)$('nextRound').focus({preventScroll:true});
}
function frame(){
  requestAnimationFrame(frame);
  if(!$('game').classList.contains('active')||!mode)return;
  const t=mode==='multi'?Date.now()+clockOffset:Date.now();
  const deadline=mode==='multi'?state?.deadline:practice?.deadline;
  if(deadline&&phase!=='result'){
    const remaining=Math.max(0,deadline-t);
    $('timer').textContent=phase==='type'?(remaining/1000).toFixed(1):Math.ceil(remaining/1000)+'s';
    if(phase==='countdown'){
      const n=Math.max(1,Math.ceil(remaining/1000));
      if(n!==lastCount){lastCount=n;tone(260,.08,.055,'triangle');
        $('bigText').textContent=String(n);$('bigSub').textContent='STAND BY';$('bigOverlay').classList.remove('hidden')
      }
      if(mode==='practice'&&remaining<=0){practice.phase='type';practice.start=deadline;practice.deadline=deadline+practice.time*1000;renderPhase('type')}
    }else if(phase==='type'){
      if(!done)liveStats();
      if(mode==='practice'&&remaining<=0&&!done)finishPractice('timeout',stats(practice.time*1000))
    }
  }else if(phase!=='result')$('timer').textContent='';
  if(feedbackUntil&&performance.now()>=feedbackUntil)bigHide();
}
requestAnimationFrame(frame);
})();
