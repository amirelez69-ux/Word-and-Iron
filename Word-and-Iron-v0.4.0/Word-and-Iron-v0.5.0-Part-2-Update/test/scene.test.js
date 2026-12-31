'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const DuelRules=require('../public/rules');
const source=fs.readFileSync(path.join(__dirname,'../public/scene.js'),'utf8');
// Track which sprite reaches the main canvas, even through a cached costume.
// Every shadow transforms its own canvas. Ignore those when checking the pose.
function stage(){
  let ms=1000;
  const draws=[],glows=[];
  function canvas(screen=false){
    let flip=false;
    const stack=[];
    const c={width:1000,height:600,getClientRects:()=>[1],getBoundingClientRect:()=>({width:1000,height:600})};
    const ctx=new Proxy({
      save(){stack.push(flip)},restore(){flip=stack.pop()},
      scale(x){if(x<0)flip=!flip},
      createRadialGradient(x,y){return {addColorStop(k,v){if(screen&&v==='#ffdb86ec')glows.push({x,y})}}},
      drawImage(im,...args){
        if(!screen){c.src=im.src;c.shadow=c.width===136;return}
        if(!im.shadow)draws.push({key:im.src?.split('/').pop().split('.')[0],flip,args});
      }
    },{get:(t,k)=>t[k]||(()=>{})});
    c.getContext=()=>ctx;return c;
  }
  const env={DuelRules,window:{},Image:class{complete=true;naturalWidth=420;naturalHeight=1000},
    document:{createElement:()=>canvas()},performance:{now:()=>ms},requestAnimationFrame(){}};
  vm.runInNewContext(source,env);
  const scene=new env.window.FrontierScene(canvas(true));
  let rect;
  scene.onPositions=positions=>rect=positions[0];
  function frame(dt){ms+=dt;draws.length=glows.length=0;scene.frame(ms);return draws}
  return {scene,frame,glows,bounds:()=>rect};
}
const player=avatar=>({id:avatar+1,name:'Test '+avatar,avatar,weapon:'drifter',startWear:[],startHp:6,alive:true});
const hit=(avatar,zone,side)=>({shooterId:(avatar+1)%6+1,targetId:avatar+1,hit:true,...DuelRules.locate(zone,side,avatar),damage:DuelRules.zones[zone].power,take:1});
test('all six riders react to the correct zone and side, live and on replay',()=>{
  const {scene,frame,bounds,glows}=stage();
  for(let i=0;i<6;i++)for(const z of Object.keys(DuelRules.zones))for(const side of [-1,1]){
    const victim=player(i),shooter=player((i+1)%6),e=hit(i,z,side);
    const pose=(z==='body'?'chest':z)+i;
    const check=draws=>assert.equal(draws.find(d=>d.key===pose)?.flip,side>0,pose+' on side '+side);
    scene.holster();scene.set({localId:shooter.id,avatar:shooter.avatar,targets:[victim]});
    scene.play(e);
    frame(302);const r=bounds();
    assert.equal(glows.length,1);assert.equal(glows[0].x,r.left+r.width*e.point.x);
    assert.equal(glows[0].y,r.y+r.height*e.point.y);
    check(frame(240));scene.replay([victim,shooter],[e],()=>{},()=>{});check(frame(900));
  }
});
test('coincident hits show both reactions, fatal impacts precede landing, misses stay neutral',()=>{
  const {scene,frame}=stage();
  const victim=player(0);scene.set({localId:2,avatar:1,targets:[victim]});
  scene.play(hit(0,'body',-1));scene.play({...hit(0,'arm',1),shooterId:3,ko:true});
  const shows=(dt,key)=>assert(frame(dt).some(d=>d.key===key),key);
  shows(405,'chest0');shows(214,'arm0');shows(275,'drop0');shows(450,'fall0');
  scene.holster();scene.play({...hit(0,'leg',-1),hit:false});shows(580,'rider0');
});
test('hip-fire stance is carried by the shot into the replay for every shooter',()=>{
  const {scene,frame}=stage();
  for(let i=0;i<6;i++){
    const shooter=player(i),victim=player((i+5)%6);
    const e={...hit(victim.avatar,'belly',1),hip:true};
    scene.replay([shooter,victim],[e],()=>{},()=>{});
    assert(frame(400).some(d=>d.key==='hip'+i));
  }
});
