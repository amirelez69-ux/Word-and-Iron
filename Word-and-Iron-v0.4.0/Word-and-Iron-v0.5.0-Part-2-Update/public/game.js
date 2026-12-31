(() => {
'use strict';
const $=id=>document.getElementById(id);
const screens=[...document.querySelectorAll('.screen')];
const safeStorage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
const initial={coins:0,owned:['drifter'],equipped:'drifter',practice:0,hits:0,bestWpm:0,attempts:0,accuracyTotal:0,roundWins:0,matchWins:0};
let profile={...initial};
try{profile={...initial,...JSON.parse(safeStorage.get('word-iron-profile-v1')||'{}')}}catch{}
if(!Array.isArray(profile.owned)||!profile.owned.includes('drifter'))profile.owned=['drifter'];
const weapons=DuelRules.weapons;
if(!profile.owned.includes('wayfarer'))profile.owned.push('wayfarer');
if(!profile.owned.includes(profile.equipped)||!weapons.some(w=>w.id===profile.equipped))profile.equipped='drifter';
let zone='body',side=1,preset=null;
const self=()=>mode==='multi'?state?.players.find(p=>p.id===state.meId):null;
const gunId=()=>self()?.weapon||profile.equipped;
const steel=()=>mode==='practice'&&practice?.steel;
const healthMode=()=>mode==='practice'?!steel():state?.rule==='survivor';
const drawInjury=()=>mode==='practice'?practice?.injury:self()?.injury;
const odds=(z=zone,errors=entry.errors)=>DuelRules.odds(z,gunId(),errors,drawInjury());
const music=window.createJukebox?.([['embers','Embers on the Trail'],['iron','The Iron Crossing'],['saloon','Last Call at the Saloon']]
  .map(([id,title])=>({id,title,src:window.WI_MUSIC?.[id]||'./music/'+id+'.mp3'})),
  'word-iron-jukebox-v1',{track:$('track'),toggle:$('musicToggle'),volume:$('musicVolume'),label:$('volumeLabel'),
  next:$('nextTrack'),prev:$('prevTrack'),indicator:$('musicIcon'),status:$('musicStatus')});
$('musicBtn').onclick=()=>$('musicPanel').showModal();
$('closeMusic').onclick=()=>$('musicPanel').close();
$('musicPanel').addEventListener('click',e=>{if(e.target===$('musicPanel'))$('musicPanel').close()});
$('musicPanel').addEventListener('close',()=>{if(phase==='type'&&!done)input.focus({preventScroll:true})});
const practiceDecks={};
const difficultyInfo={easy:{name:'Warm-up',time:30,reward:4},normal:{name:'Trail hand',time:25,reward:7},hard:{name:'Sharpshooter',time:22,reward:10}};
let difficulty='easy', mode=null, room=null, state=null, clockOffset=0, selected=null, phase='', round=0, practice=null, pollTimer=null, pollGeneration=0, wasSubmitting=false, locked=false, lastStateTime=0, errorAt=0;
let localPrompt='',inputStart=0,typed='',lastTyped='',attempts=0,correctAttempts=0,done=false,feedbackUntil=0,seenEvents=0,settledRounds=new Set(),resultTimer=null,toastTimer=null;
let entry=DuelRules.empty(), edits=[], pendingChoice=false, lastCount=-1, targetSignature='', resultSeen=false;
let soundOn=safeStorage.get('word-iron-sound')!=='off';
const menuScene=new FrontierScene($('menuScene'),{menu:true});
const scene=new FrontierScene($('gameScene'));
function save(){safeStorage.set('word-iron-profile-v1',JSON.stringify(profile));$('coins').textContent=profile.coins;$('weaponLabel').textContent=(weapons.find(x=>x.id===profile.equipped)||weapons[0]).name.toUpperCase();scene.skin=profile.equipped;window.preloadFinish(profile.equipped)}
save();
function show(id){if(id!=='game')music?.duck(false);screens.forEach(s=>s.classList.toggle('active',s.id===id));window.scrollTo({top:0,behavior:'instant'});if(id!=='game')$('resultSheet').classList.add('hidden')}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600)}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function flashText(s,sub='',ms=700){$('bigText').textContent=s;$('bigSub').textContent=sub;$('bigOverlay').classList.remove('hidden');feedbackUntil=performance.now()+ms}
function bigHide(){feedbackUntil=0;$('bigOverlay').classList.add('hidden')}
function setSound(){ $('soundBtn').textContent=soundOn?'FX on':'FX off';$('soundBtn').setAttribute('aria-pressed',String(soundOn));safeStorage.set('word-iron-sound',soundOn?'on':'off') }
setSound();
let audioCtx=null;
function unlockAudio(){if(!soundOn)return;try{audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume()}catch{}}
function tone(freq=390,dur=.07,volume=.045,type='sine'){if(!soundOn)return;unlockAudio();if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime;o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+dur)}
function shotSound(){if(!soundOn)return;unlockAudio();if(!audioCtx)return;const n=Math.floor(audioCtx.sampleRate*.18),buf=audioCtx.createBuffer(1,n,audioCtx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/n*7);const src=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),gain=audioCtx.createGain();src.buffer=buf;filter.type='lowpass';filter.frequency.value=670;gain.gain.value=.22;src.connect(filter);filter.connect(gain);gain.connect(audioCtx.destination);src.start();tone(145,.13,.055,'triangle')}
$('soundBtn').onclick=()=>{soundOn=!soundOn;setSound();if(soundOn)tone()};
function showModal(title,body,kicker='WORD & IRON'){ $('modalKicker').textContent=kicker;$('modalTitle').textContent=title;$('modalBody').innerHTML=body;const d=$('modal');if(!d.open)d.showModal() }
$('closeModal').onclick=()=>$('modal').close();$('modal').addEventListener('click',e=>{if(e.target===$('modal'))$('modal').close()});
function openShop(){
  if((room||practice)&&phase&&phase!=='result'&&state?.phase!=='lobby'){toast('Change gear between rounds.');return}
  showModal('Gunsmith', '<p class="shop-intro">Tap a revolver for a closer look. Odds assume a clean line. Wayfarer is free for slower typists. Earn coins in practice and duels. You have <strong>'+profile.coins+' ✦</strong></p><div class="shop-grid">'+weapons.map(w=>'<div class="shop-card '+(profile.equipped===w.id?'equipped':'')+'"><canvas data-preview="'+w.id+'" aria-label="'+w.name+' preview"></canvas><h3>'+w.name+'</h3><p>'+w.desc+'</p><div class="gun-odds">'+Object.entries(w.odds).map(([z,v])=>'<span>'+DuelRules.zones[z].label+' <b>'+v+'%</b></span>').join('')+'</div><button class="'+(profile.equipped===w.id?'secondary-btn':'primary-btn')+'" data-weapon="'+w.id+'" '+(profile.equipped===w.id?'disabled':'')+'>'+ (profile.equipped===w.id?'Equipped':profile.owned.includes(w.id)?'Equip':'Unlock · '+w.price+' ✦')+'</button></div>').join('')+'</div>','FRONTIER GEAR');
  requestAnimationFrame(()=>document.querySelectorAll('[data-preview]').forEach(c=>{
    const gun=DuelRules.gun(c.dataset.preview);
    drawWeaponPreview(c,gun.id);
    c.tabIndex=0;c.setAttribute('role','button');c.title='Enlarge '+gun.name;
    c.setAttribute('aria-label',c.title);
    c.onclick=()=>inspectGun(gun);
    c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();c.click()}};
  }));
}
function inspectGun(gun){
  const key=gun.id+'-shop';
  const src=window.WI_ASSETS?.[key]||'./art/'+key+'.webp';
  const body='<div class="gun-zoom"><img alt="'+gun.name+'" src="'+src+'"><p class="dialog-copy">'+gun.desc+'</p>'+
    '<div class="gun-view-nav"><button class="quiet-btn" data-step="-1">‹ Previous</button><button class="secondary-btn" data-step="0">Gunsmith</button><button class="quiet-btn" data-step="1">Next ›</button></div></div>';
  showModal(gun.name,body,'FRONTIER GEAR');
  document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{
    const delta=Number(b.dataset.step);
    if(!delta)openShop();
    else inspectGun(weapons[(weapons.indexOf(gun)+delta+weapons.length)%weapons.length]);
  });
}
$('shopBtn').onclick=openShop;$('shopBtn2').onclick=openShop;
$('modalBody').addEventListener('click',async e=>{
  const btn=e.target.closest('[data-weapon]');if(!btn||btn.disabled)return;
  const w=weapons.find(x=>x.id===btn.dataset.weapon);if(!w)return;
  const cost=profile.owned.includes(w.id)?0:w.price;
  if(profile.coins<cost){btn.textContent='Need '+(cost-profile.coins)+' more coins';return}
  if(room){
    btn.disabled=true;
    const here=room;
    if(!await action('equip',{weapon:w.id})||room!==here){btn.disabled=false;return}
  }
  if(!profile.owned.includes(w.id)){profile.coins-=cost;profile.owned.push(w.id)}
  profile.equipped=w.id;save();tone(530);openShop()
});
$('statsBtn').onclick=()=>showModal('Your frontier record','<p class="dialog-copy">Your stats and unlocked gear are saved in this browser. Practice your typing, then challenge the posse.</p><div class="record-grid">'+[
  [profile.bestWpm,'BEST WPM'],[profile.attempts?Math.round(profile.accuracyTotal/profile.attempts)+'%':'—','AVG ACCURACY'],[profile.practice,'RANGE ATTEMPTS'],[profile.hits,'RANGE HITS'],[profile.roundWins,'ROUND WINS'],[profile.matchWins,'MATCH WINS']
].map(x=>metric(x[0],x[1])).join('')+'</div>','PERSONAL RECORD');
$('howBtn').onclick=()=>showModal('How to play','<div class="rules">'+[
 ['1','Pick your mark','Tap a body part to commit. For a small screen, pick a zone below the scene first, then tap any part of the rival. Your aim is private. Left and right are as you see them. After 12 seconds the game assigns a chest shot.'],
 ['2','Wait for the bell','Type the full line including capitals, spaces and punctuation. Your last correct character fires automatically. Wayfarer gives you a shorter sentence.'],
 ['3','Watch your odds','The Drifter starts at 100% for chest, 95% for abdomen, 75% for leg, 65% for arm, 55% for hand and 45% for head. Each unforgiven wrong character costs 5 percentage points, up to 40. Minimum chance is 5%. Backspace adds no penalty.'],
 ['4','First hit wins','The server checks finished lines in arrival order. The first hit wins the round. If you miss, rivals can still finish. One shot each. First to three points wins. All zones score equally.'],
 ['5','Last standing','Start with 6 HP. Each survivor gets one shot per round. Chest, abdomen and leg cost 2 HP. Head costs 4. Arm and hand cost 1. An arm hit forces hip fire next round. Aim only at the chest, abdomen or legs. A hand hit cancels an unused shot. The last survivor wins.'],
 ['6','Recover your aim','For one round, lose 5 percentage points for a chest hit or a hand hit after firing, 10 for abdomen or head, 15 for leg. Only the largest aim loss applies. Hip fire can apply alongside it. Wounds never change the line or timer.'],
 ['7','Practice and gear','Range riders keep their health until knocked out, then return next round. Steel plates use chest odds. Earn coins to unlock revolvers. Change guns in the lobby or between rounds.']
].map(x=>'<div class="rule"><b>'+x[0]+'</b><div><strong>'+x[1]+'</strong><p>'+x[2]+'</p></div></div>').join('')+'</div>','THE RULES');
function metric(value,label){return '<div class="metric"><strong>'+esc(value)+'</strong><small>'+esc(label)+'</small></div>'}
$('practiceBtn').onclick=()=>{unlockAudio();show('rangeSetup')};
$('multiplayerBtn').onclick=()=>{unlockAudio();
  if(window.WI_OFFLINE||location.protocol==='file:'){
    showModal('Play with friends','<p class="dialog-copy">Rooms run on the Word &amp; Iron game server. Open the multiplayer project from the ZIP and run <strong>npm start</strong>, or use your deployed game URL. You can play the full practice range in this file.</p>','MULTIPLAYER');return
  }$('playerName').value=safeStorage.get('word-iron-name')||'';$('setupError').textContent='';show('setup')};
document.querySelectorAll('.back-menu').forEach(b=>b.onclick=()=>show('menu'));
document.querySelectorAll('[data-difficulty]').forEach(b=>b.onclick=()=>{difficulty=b.dataset.difficulty;document.querySelectorAll('[data-difficulty]').forEach(c=>c.classList.toggle('selected',c===b));tone(350,.04)});
$('rangeType').onchange=()=>$('drawDrill').classList.toggle('hidden',$('rangeType').value==='steel');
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
    const response=await request(kind,{name,weapon:profile.equipped,code:$('roomCode').value.trim().toUpperCase()},null);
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
  $('ruleText').textContent=state.rule==='first'?'First hit takes the point. A miss leaves the round open.':'6 HP each. Wounds carry across rounds. One shot per round until only one player remains.';$('lobbyCode').textContent=state.code;$('lobbyCount').textContent=state.players.length+' / '+state.maxPlayers;
  $('lobbyPlayers').innerHTML=state.players.map(p=>'<div class="lobby-player">'+avatar(p)+'<span>'+esc(p.name)+(p.id===state.meId?' (you)':'')+'<small class="loadout">'+DuelRules.gun(p.weapon).name+'</small></span><span class="tag">'+(p.id===state.hostId?'HOST':'READY')+'</span></div>').join('')+Array.from({length:state.maxPlayers-state.players.length},()=>'<div class="lobby-player empty"><div class="player-avatar">·</div><span>Open seat</span></div>').join('');
  const host=state.hostId===state.meId;$('startMatch').disabled=!host||state.players.length<2;$('startMatch').innerHTML=host?'Start standoff <span>→</span>':'Waiting for host';$('lobbyHint').textContent=host?'Share the room code. When everyone is here, start the match.':'You are in. The host will start the match.';
}
function resetRound(){
  zone='body';side=1;preset=null;
  $('game').classList.remove('reviewing');$('game').classList.remove('replaying');
  $('zones').classList.add('hidden');$('replayBtn').onclick=null;
  if($('modal').open)$('modal').close();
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
  const d=difficultyInfo[difficulty];
  const pool=DuelRules.gun(gunId()).assist?{easy:'brief',normal:'short',hard:'normal'}[difficulty]:difficulty;
  const deck=practiceDecks[pool]??={};
  const phrase=FrontierLines.next(pool,deck);
  const plates=$('rangeType').value==='steel',first=$('rangeType').value==='riders2'?3:0;
  const roster=['Rook','Mae','Cruz','Holt','Nell','Boone'];
  const targets=['left','center','right'].map((id,i)=>{
    const prev=practice?.targets[i],avatar=i+first;
    const hp=prev?.hp||DuelRules.health;
    const wear=prev?.alive&&prev.avatar===avatar?prev.wear:[];
    return {id,avatar,wear,startWear:wear,name:plates?['Left plate','Star plate','Right plate'][i]:roster[avatar],alive:true,wasAlive:true,hp,startHp:hp,weapon:'drifter'}
  });
  const wound=plates?'':$('rangeInjury').value;
  const injury=wound?DuelRules.injury(null,wound,false):null;
  practice={phase:'aim',phrase,targets,wound,injury,deadline:null,start:null,time:d.time,steel:plates,events:[]};
  show('game');$('modeLabel').textContent='SOLO PRACTICE';$('roundTitle').textContent=d.name+' range';
  scene.set({range:plates,training:true,targets,hip:!!injury?.hip,skin:profile.equipped,localId:'you',avatar:(first+3)%6});
  renderStandings();renderPhase('aim');
}
function applyState(next){
  if(!room||next.code!==room.code||next.serverTime<lastStateTime)return;
  lastStateTime=next.serverTime;clockOffset=next.serverTime-Date.now();
  const old=state;state=next;
  if(state.phase==='lobby'){phase='';scene.holster();renderLobby();return}
  if(!$('game').classList.contains('active'))show('game');
  if(!old||old.phase==='lobby'||old.roundId!==state.roundId){resetRound();round=state.round;phase=''}
  mode='multi';$('modeLabel').textContent=(state.rule==='first'?'FIRST HIT WINS':'LAST STANDING')+' · '+state.code;
  $('roundTitle').textContent='Standoff · Round '+state.round;
  if(state.myTarget){
    zone=scene.zone=state.myZone;side=scene.side=state.mySide;scene.point=state.myPoint;
    selected=scene.selected=state.myTarget;locked=true;
    if(phase!==state.phase)updateRisk();
  }
  else if(!pendingChoice&&phase==='aim'&&locked){locked=false;selected=scene.selected=null;renderPhase('aim')}
  const rivals=currentTargets();
  scene.set({range:false,training:false,targets:rivals,hip:!!drawInjury()?.hip,skin:gunId(),localId:state.meId,avatar:self().avatar});
  $('weaponLabel').textContent=DuelRules.gun(gunId()).name.toUpperCase();
  setTargets(rivals);renderStandings();
  if(phase!==state.phase)renderPhase(state.phase);
  const me=state.players.find(p=>p.id===state.meId);
  if(state.phase==='aim'&&locked)waiting();
  if(state.phase!=='result'&&me&&!me.wasAlive){
    $('typingTitle').textContent='Watching the duel';$('typingHint').textContent='You are out until the rematch.';
    $('phaseBadge').textContent='SPECTATING';$('prompt').textContent='Watch the remaining riders.';input.disabled=true;done=true;
    $('zones').classList.add('hidden');$('targetStatus').textContent='Spectating';scene.standby=false;
  }
  if(state.phase==='type'&&me?.wasAlive&&(!me.alive||me.fired||me.disarmed)){
    input.disabled=true;done=true;
    if(me.disarmed&&me.alive){$('typingTitle').textContent='Disarmed';$('typingHint').textContent='Your shot is lost this round. You can draw again next round.'}
    else if(!me.alive){$('typingTitle').textContent='Out this round';$('typingHint').textContent='Watch the remaining players.'}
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
  $('zones').classList.add('hidden');
  $('targetStatus').textContent=aimText(n);
  $('typingTitle').textContent='Mark chosen';
  $('prompt').textContent='Waiting for the other players…';
  $('phaseBadge').textContent='READY';
}
function currentTargets(){return mode==='practice'?practice?.targets||[]:state?.players.filter(p=>p.id!==state.meId&&p.wasAlive)||[]}
function aimText(name){
  return [name,steel()?'':DuelRules.label({zone,side}),odds()+'% hit'].filter(Boolean).join(' · ');
}
const hipHint='Hip fire only. Aim at the chest, abdomen or legs.';
function canAim(z){return DuelRules.allowed(z,drawInjury())}
function zonePreview(z){
  if(!canAim(z)){
    $('targetStatus').textContent=hipHint;$('liveRisk').textContent='—';return;
  }
  const value=DuelRules.zones[z];
  const detail=healthMode()?' · '+(mode==='multi'?value.detail:value.power+' damage'):'';
  const part=scene.hover?DuelRules.label({zone:z,side:scene.side}):value.label;
  $('targetStatus').textContent=part+' · '+odds(z)+'% hit'+detail;
  $('liveRisk').textContent=(100-odds(z))+'%';
}
function showZones(){
  const box=$('zones');box.replaceChildren();box.classList.toggle('hidden',!!steel()||locked);
  if(steel()||locked)return;
  for(const [z,value] of Object.entries(DuelRules.zones)){
    const button=document.createElement('button');
    button.setAttribute('aria-pressed',String(preset===z));
    button.disabled=!canAim(z);
    const note=mode==='practice'?value.power+' HP':value.short;
    button.innerHTML='<strong>'+value.label+' <b>'+(button.disabled?'—':odds(z)+'%')+'</b></strong>'+
      (healthMode()?'<small>'+(button.disabled?'Unavailable':note)+'</small>':'');
    button.title=button.disabled?hipHint:healthMode()&&mode==='multi'?value.detail:value.label;
    button.onclick=()=>{
      if(phase!=='aim'||locked||!canAim(z))return;
      preset=preset===z?null:z;scene.hover=null;scene.point=null;scene.zone=preset||'body';zonePreview(scene.zone);showZones();
      $('prompt').textContent=preset?value.label+' selected. Tap a rival. Tap the zone again to cancel.':drawInjury()?.hip?hipHint:'Aim directly or choose a zone first.';
    };
    box.append(button);
  }
}
function sight(b,e){
  const r=b.getBoundingClientRect(),pointer=e&&Number.isFinite(e.clientX)&&(e.detail!==0||e.pointerType);
  const pad=b.aimPad||0;
  const unit=n=>Math.max(0,Math.min(1,n));
  const x=pointer?unit((e.clientX-r.left-pad)/(r.width-2*pad)):.5;
  const y=pointer?unit((e.clientY-r.top)/r.height):.302;
  const avatar=currentTargets().find(t=>t.id===b.dataset.target)?.avatar;
  if(steel()||preset||!pointer)return DuelRules.locate(steel()?'body':preset||'body',x<.5?-1:1,avatar);
  return {...DuelRules.aimAt(x,y,avatar),aim:{x,y}};
}
function setTargets(list){
  const layer=$('targetButtons'), signature=mode+'|'+list.map(p=>p.id).join('|');
  if(signature!==targetSignature){
    targetSignature=signature;layer.replaceChildren();scene.key='';
    list.forEach(p=>{
      const b=document.createElement('button');b.className='target-btn';b.dataset.target=p.id;
      b.setAttribute('aria-label','Choose '+p.name);
      if(!steel()){
        const tag=document.createElement('span');tag.className='target-name';tag.textContent=p.name;b.append(tag)
      }
      b.onclick=e=>selectTarget(p.id,sight(b,e));
      b.onpointermove=b.onpointerenter=b.onfocus=e=>{
        if(locked||phase!=='aim'||b.disabled)return;
        const s=sight(b,e?.type==='pointermove'||e?.type==='pointerenter'?{clientX:e.clientX,clientY:e.clientY,detail:1}:e);
        scene.hover=canAim(s.zone)?p.id:null;scene.point=s.point;scene.zone=s.zone;scene.side=s.side;
        if(!steel())zonePreview(s.zone)
      };
      b.onpointerleave=b.onblur=()=>{if((scene.hover===p.id||!canAim(scene.zone))&&!locked){scene.hover=null;scene.point=null;scene.zone=preset||'body';if(!steel())zonePreview(scene.zone)}};
      layer.append(b);
    });
  }
  for(const b of layer.children){
    const target=list.find(x=>x.id===b.dataset.target);
    b.classList.toggle('selected',b.dataset.target===selected);
    b.classList.toggle('down',!target?.alive);
    b.disabled=phase!=='aim'||locked||!target?.alive||self()?.alive===false;
    if(b.children[0])b.children[0].textContent=target.name+(healthMode()?' · '+target.hp+' HP':'');
  }
}
// Project the HTML controls from the very same bounds used to draw the artwork.
scene.onPositions=positions=>{
  for(const b of $('targetButtons').children){
    const p=positions.find(x=>x.id===b.dataset.target);if(!p)continue;
    const gap=Math.min(...positions.filter(q=>q!==p).map(q=>Math.abs(p.x-q.x)-(p.width+q.width)/2));
    const pad=Math.max(0,Math.min(5,(44-p.width)/2,gap/2-.1));
    b.aimPad=pad;
    Object.assign(b.style,{left:(p.left-pad)+'px',top:p.y+'px',width:(p.width+pad*2)+'px',height:p.height+'px'});
  }
};
async function selectTarget(id,s){
  if(phase!=='aim'||locked||!currentTargets().some(p=>p.id===id&&p.alive))return;
  if(!canAim(s.zone)){scene.hover=null;zonePreview(s.zone);toast(hipHint);return}
  zone=scene.zone=s.zone;side=scene.side=s.side;scene.point=s.point;updateRisk();$('zones').classList.add('hidden');
  locked=true;selected=scene.selected=id;scene.hover=null;setTargets(currentTargets());
  unlockAudio();tone(355,.065);
  if(mode==='practice'){
    practice.phase='countdown';practice.deadline=Date.now()+3000;
    renderPhase('countdown');prepareTouch();return
  }
  waiting();pendingChoice=true;prepareTouch();
  const curr=state.roundId;
  const ok=await action('aim',{targetId:id,zone,side,aim:s.aim,roundId:curr});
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
  phase=p;music?.duck(p==='countdown'||p==='type');
  const panel=document.querySelector('.typing-panel');
  if(p==='aim'||p==='result')panel.classList.remove('primed');
  if(!panel.classList.contains('primed'))input.disabled=true;
  setTargets(currentTargets());
  document.querySelector('.typing-panel').classList.toggle('choosing',p==='aim'||p==='countdown');
  if(p==='aim'){
    showZones();updateRisk();
    $('phaseBadge').textContent=mode==='practice'?'CHOOSE A TARGET':'CHOOSE A RIVAL';
    $('typingLabel').textContent='AIM';$('typingTitle').textContent='Pick your mark';
    $('prompt').className='prompt muted';
    const injury=drawInjury();
    $('prompt').textContent=steel()?'Tap any plate.':injury?.hip?hipHint:'Tap a body part or pick a zone first.';
    $('targetStatus').textContent=steel()?'Choose any plate':'Aim directly at a rival';
    $('typingHint').textContent=injury?DuelRules.effect(injury)+' this round. Odds shown include your wound.':
      mode==='practice'&&!steel()?'Left and right are from your viewpoint. Range riders do not return fire.':
      healthMode()?'Arm forces hip fire. Hand can disarm. Aim losses are percentage points.':'Each unforgiven typo costs 5 percentage points.';
    bigHide();scene.holster();
    if(selected){scene.selected=selected;scene.zone=zone;scene.side=side;scene.point=state?.myPoint}
  }else if(p==='countdown'){
    $('phaseBadge').textContent='STAND BY';$('typingLabel').textContent='GET READY';$('typingTitle').textContent='Steady…';
    $('prompt').className='prompt muted';$('prompt').textContent='Watch for the sentence at the bell.';
    $('typingHint').textContent=aimText()+' · '+(DuelRules.effect(drawInjury())||DuelRules.gun(gunId()).name);
    if(self()?.wasAlive!==false)scene.ready();
    $('targetStatus').textContent=aimText(currentTargets().find(x=>x.id===selected)?.name);
  }else if(p==='type'){
    if(self()?.wasAlive===false){bigHide();return}
    localPrompt=mode==='practice'?practice.phrase:state.phrase;
    inputStart=mode==='practice'?practice.start:state.roundStart-clockOffset;
    $('phaseBadge').textContent='DRAW';$('typingLabel').textContent='TYPE TO FIRE';$('typingTitle').textContent='Match the line';
    input.value='';input.placeholder='Type the line here…';input.disabled=false;input.maxLength=localPrompt.length;
    $('typingHint').textContent='Match capitals, spaces and punctuation. '+aimText()+'.';
    $('targetStatus').textContent=aimText();renderPrompt();flashText('DRAW','',465);tone(640,.24,.06,'triangle');
    input.focus({preventScroll:true});
    if(input.getBoundingClientRect().bottom>window.innerHeight)input.scrollIntoView({block:'nearest'});
  }else if(p==='result'){
    $('phaseBadge').textContent='ROUND COMPLETE';$('typingLabel').textContent='ROUND COMPLETE';
    $('typingTitle').textContent='The dust settles';bigHide();$('timer').textContent='';$('typingHint').textContent='';$('targetStatus').textContent='Round complete';
  }
}
function updateRisk(){
  const chance=100-odds();
  if(phase==='type'&&!done)$('targetStatus').textContent=aimText();
  $('liveRisk').textContent=chance+'%';$('liveRisk').classList.toggle('risky',chance>0);
}
function riskText(errors){
  const free=Math.min(errors,DuelRules.gun(gunId()).forgive);
  return errors+' '+(errors===1?'typo':'typos')+(free?' · '+free+' forgiven':'')+' · '+odds(zone,errors)+'% hit chance.';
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
    entry.errors?riskText(entry.errors)+' Backspace adds no extra risk.':'Match capitals, spaces and punctuation. '+aimText()+'.';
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
      const resolved=DuelRules.resolve(entry.errors,size=>Math.floor(Math.random()*size),zone,gunId(),drawInjury());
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
  if(state.phase==='type'&&me?.alive&&!me.fired&&!me.disarmed){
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
  if(healthMode()){
    $('standTitle').textContent='LAST STANDING · 6 HP';
    $('standings').innerHTML=state.players.map(p=>'<div class="stand-row '+(p.id===state.meId?'me ':'')+(!p.alive?'out':'')+'">'+avatar(p)+'<span class="stand-name">'+esc(p.name)+(p.id===state.meId?' · You':'')+'</span><span class="stand-status">'+(!p.alive?'OUT':p.disarmed?'DISARMED':p.fired?'FIRED':p.injury?.hip?'HIP FIRE':p.injury?.loss?'−'+p.injury.loss+'%':'')+'</span><b class="hp">'+p.hp+' HP</b></div>').join('');
    return;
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
    row.textContent=from+' → '+to+' · '+describe(event);
    feed.prepend(row);if(feed.children.length>3)feed.lastChild.remove();
    scene.play(event,shotSound);
    if(event.shooterId===state.meId)$('targetStatus').textContent=describe(event);
    if(event.targetId===state.meId&&event.hit){
      $('targetStatus').textContent=from+' · '+describe(event)+(event.hpAfter!=null?' · '+event.hpAfter+' HP left':'');
      if(event.ko||event.disarm)scene.standby=false;
    }
  }
  seenEvents=state.events.length;
}
function describe(e){
  if(e.outcome==='gone')return 'Already down';
  const next=e.hit&&e.damage&&!e.ko&&!e.disarm&&mode==='multi'&&!state?.matchOver;
  return DuelRules.label(e)+' · '+(!e.hit?'Miss':(e.damage?'−'+e.damage+' HP':'Hit')+
    (e.ko?' · Out':e.disarm?' · Disarmed':next?(e.zone==='arm'?' · Hip fire next round':' · −'+DuelRules.zones[e.zone].loss+' aim next round'):''));
}
function finishPractice(outcome,s){
  if(!practice||practice.phase==='result')return;
  const hit=outcome==='hit',fired=outcome!=='timeout',reward=hit?difficultyInfo[difficulty].reward:0;
  practice.phase=phase='result';practice.deadline=null;done=true;input.disabled=true;bigHide();
  music?.duck(false);
  const title=hit?(entry.errors?'Hit.':'Clean hit.'):fired?'Shot missed.':'Time ran out.';
  if(fired){
    const rival=practice.targets.find(p=>p.id===selected);
    if(!steel())scene.avatar=(rival.avatar+3)%6;
    const damage=hit&&!steel()?Math.min(rival.hp,DuelRules.zones[zone].power):0;
    rival.hp-=damage;
    rival.alive=steel()?!hit:rival.hp>0;
    const event={shooterId:'you',targetId:selected,zone,side,point:scene.point,hip:!!drawInjury()?.hip,hit,outcome,damage,ko:!rival.alive,weapon:gunId(),
      disarm:!!(damage&&zone==='hand'&&rival.alive),limp:!!(damage&&zone==='leg'&&rival.alive),
      hpAfter:steel()?null:rival.hp,take:Math.floor(Math.random()*6),chance:100-odds()};
    if(!steel())rival.wear=DuelRules.addWear(rival.wear,event);
    practice.events.push(event);
    scene.play(event,()=>{shotSound();if(hit)tone(1160,.33,.023,'triangle')});
    setTargets(practice.targets);
  }else tone(185,.18,.05);
  updateRecord(s,true,hit);profile.coins+=reward;save();renderStandings();
  $('phaseBadge').textContent=hit?'HIT':fired?'MISS':'TIME EXPIRED';
  $('typingTitle').textContent=title;$('targetStatus').textContent=title;
  $('timer').textContent=fired?(s.elapsed/1000).toFixed(2)+'s':'0.0';
  $('typingHint').textContent=riskText(entry.errors);
  const event=practice.events[0];
  const reason=fired?(steel()?(hit?'Plate knocked down.':'The shot went wide.'):describe(event))+(event.hpAfter!=null?' · '+event.hpAfter+' HP left':''):'Finish the entire line before the bell to fire.';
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
    let title=match?(won?'You win the match!':(winner?.name||'A rival')+' wins the match.'):(won?'Round won.':winner?winner.name+' wins.':'Stalemate.');
    const elapsed=winner?.shot?(winner.shot.elapsed/1000).toFixed(2)+'s':'';
    let summary=winner?(state.rule==='first'?'First hit in '+elapsed+' by '+(won?'you':winner.name)+'.':(won?'You scored.':winner.name+' scored.')+' '+(elapsed?'Hit in '+elapsed+'.':'')):'No one landed a winning shot. No point awarded.';
    if(healthMode()){
      const left=state.players.filter(p=>p.alive).length;
      if(!match)title=me.alive?left+' still standing.':'You’re out.';
      summary=me.hp+' / 6 HP'+(me.disarmed?' · Disarmed':'')+(me.alive&&!match&&me.nextInjury?' · '+DuelRules.effect(me.nextInjury)+' next round':'')+
        (me.alive||match?'':' · Watch until the rematch.');
    }
    const own=me?.shot?describe(me.shot)+' · '+(100-me.shot.chance)+'% hit chance.':me.disarmed?'Your shot was canceled.':me.wasAlive?'You did not fire.':'Spectating.';
    const metrics=[[me?.shot?.wpm??'—','WPM'],[attempts?Math.round(correctAttempts/attempts*100)+'%':'—','ACCURACY'],healthMode()?[me.hp,'HP']:[me?.points||0,'POINTS'],['+'+reward,'COINS']];
    showResult(title,summary+'\n'+own,metrics,'',null,match?'MATCH COMPLETE':'ROUND COMPLETE');setNext();
  },1350);
}
function watchReplay(){
  const multi=mode==='multi';
  const players=multi?state.players.map(p=>p.id===state.meId?{...p,name:'You'}:p):[{id:'you',avatar:scene.avatar,name:'You',weapon:gunId(),startWear:practice.wound?[{...DuelRules.locate(practice.wound,1,scene.avatar),take:0}]:[]},...practice.targets];
  const events=multi?state.events:practice.events;
  if(!events.length||steel())return;
  $('game').classList.add('replaying');$('phaseBadge').textContent='REPLAY';
  scene.replay(players,events,shotSound,(e,i)=>{
    const name=id=>id===state?.meId?'You':players.find(p=>p.id===id)?.name||'Rival';
    $('timer').textContent=(i+1)+' / '+events.length;
    $('targetStatus').textContent=name(e.shooterId)+' → '+name(e.targetId)+' · '+describe(e);
  });
}
function inspectable(){
  const people=mode==='practice'?practice.targets:state.players;
  return people.filter(p=>p.wear?.length).map(p=>p.id===state?.meId?{...p,name:'You'}:p);
}
function showWearReport(chosen){
  const people=inspectable(),subject=people.find(p=>p.id===chosen)||people[0];
  if(!subject)return;
  const zones={head:'Pierced hat and cheek graze',body:'Torn coat or vest',belly:'Damaged waist or belt',arm:'Torn sleeve',leg:'Torn trouser leg',hand:'Grazed hand'};
  const tabs=people.length<2?'':'<div class="inspect-tabs">'+people.map((p,i)=>'<button class="quiet-btn" data-inspect="'+i+'" aria-pressed="'+(p===subject)+'">'+esc(p.name)+'</button>').join('')+'</div>';
  const summary=subject.name+(healthMode()?' · '+subject.hp+' / 6 HP':'');
  const marks=subject.wear.map((e,i)=>'<div class="wear-sample"><canvas data-detail="'+i+'" width="232" height="232" aria-label="'+zones[e.zone]+'"></canvas><span><strong>'+DuelRules.label(e)+'</strong><small>'+zones[e.zone]+'</small></span></div>').join('');
  showModal(summary,tabs+'<div class="wear-inspect"><canvas data-detail="-1" width="400" height="810" aria-label="Full outfit"></canvas><div class="wear-hits">'+marks+'</div></div>','BATTLE WEAR');
  document.querySelectorAll('[data-detail]').forEach(c=>drawWearDetail(c,subject,subject.wear[Number(c.dataset.detail)]));
  document.querySelectorAll('[data-inspect]').forEach(btn=>btn.onclick=()=>showWearReport(people[Number(btn.dataset.inspect)].id));
}
function setupWearReport(){
  const people=inspectable();
  const last=(mode==='practice'?practice:state).events.filter(e=>e.hit).at(-1);
  const subject=people.find(p=>p.id===last?.targetId)||people[0];
  const btn=$('inspectBtn');
  btn.classList.toggle('hidden',!subject||!!steel());
  if(!subject||steel())return;
  const mark=subject.wear.at(-1);
  $('inspectName').textContent=subject.name+' · '+DuelRules.label(mark);
  drawWearDetail($('inspectArt'),subject,mark);
  btn.onclick=()=>showWearReport(subject.id);
}
function showResult(title,desc,metrics,label,callback,kicker){
  $('game').classList.add('reviewing');
  window.scrollTo({top:0,behavior:'instant'});
  const canReplay=!steel()&&(mode==='multi'?state:practice).events.length>0;
  $('replayBtn').classList.toggle('hidden',!canReplay);
  $('replayBtn').onclick=watchReplay;
  setupWearReport();
  if(canReplay)watchReplay();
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
