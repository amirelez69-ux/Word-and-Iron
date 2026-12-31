const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function rig(saved={},blocked=false){
  const ui=Object.fromEntries(['track','toggle','volume','label','status','indicator','next','prev'].map(i=>[i,{}]));
  const events={},data={},window={};
  let player;
  class Audio {
    constructor(){this.paused=true;this.calls=0;player=this}
    async play(){this.calls++;if(blocked){blocked=false;throw {name:'NotAllowedError'}}this.paused=false}
    pause(){this.paused=true;this.onpause()}
  }
  const ctx={Audio,document:{addEventListener:(k,fn)=>events[k]=fn},window,localStorage:{getItem:()=>JSON.stringify(saved),setItem:(k,v)=>data[k]=JSON.parse(v)}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/jukebox.js'),'utf8'),ctx);
  const box=window.createJukebox(['one','two','three'].map(id=>({id,title:id,src:id+'.mp3'})),'prefs',ui);
  return {ui,player,data,box,events}
}
const settle=()=>new Promise(r=>setImmediate(r));
test('jukebox unlocks on a gesture, ducks, wraps, pauses, and remembers settings across reloads',async()=>{
  const {player,box,ui,events,data}=rig();
  assert.equal(player.calls,0);events.click({});await settle();assert.equal(player.src,'one.mp3');
  assert.equal(player.volume,.4);events.keydown({});assert.equal(player.calls,1);
  box.duck(true);assert(player.volume<.2);ui.volume.value='54';ui.volume.oninput();
  box.duck(false);assert.equal(player.volume,.54);
  ui.prev.onclick();await settle();assert.equal(player.src,'three.mp3');
  player.onended();await settle();assert.equal(player.src,'one.mp3');
  ui.next.onclick();await settle();assert.equal(player.src,'two.mp3');
  ui.track.value='three';ui.track.onchange();await settle();assert.equal(player.src,'three.mp3');
  ui.toggle.onclick();assert(player.paused);events.click({});assert(player.paused);
  const other=rig(data.prefs);other.events.click({});assert.equal(other.player.calls,0);
  other.ui.toggle.onclick();await settle();assert.equal(other.player.src,'three.mp3');assert.equal(other.player.volume,.54);
});
test('a blocked first play can be recovered through the play button',async()=>{
  const {ui,events,player}=rig({},true);
  events.click({});await settle();assert.equal(ui.toggle.textContent,'Play');
  events.click({target:ui.toggle});ui.toggle.onclick();await settle();assert.equal(player.calls,2);
  assert.equal(ui.toggle.textContent,'Pause');assert.equal(player.paused,false);
});
