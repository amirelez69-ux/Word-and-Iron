// One reusable player per page. Startup is deferred to a real browser interaction.
(function(root){
  'use strict';
  function jukebox(tracks,key,ui){
    const player=new Audio();
    player.preload='none';
    let saved={};
    try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
    let index=Math.max(0,tracks.findIndex(t=>t.id===saved.id)),enabled=saved.enabled!==false;
    let volume=Number.isFinite(saved.volume)?Math.max(0,Math.min(100,saved.volume)):40;
    let quiet=false,status=enabled?'ready':'paused',version=0;
    function paint(){
      ui.track.value=tracks[index].id;
      ui.toggle.textContent=status==='playing'||status==='loading'?'Pause':'Play';
      ui.volume.value=volume;
      ui.label.textContent=volume+'%';
      ui.status.textContent=({playing:quiet?'Playing softly during the draw':'Now playing',paused:'Paused',loading:'Loading…',ready:'Press play to begin',blocked:'Press play to resume',error:'Track unavailable. Retry or skip.'})[status];
      ui.indicator.textContent=status==='playing'?'♫':'♪';
      ui.indicator.parentElement?.setAttribute('title',ui.status.textContent+' · '+tracks[index].title);
    }
    function mix(){player.volume=volume/100*(quiet?.42:1)}
    function save(){try{localStorage.setItem(key,JSON.stringify({id:tracks[index].id,enabled,volume}))}catch{}}
    function play(reload=false){
      const v=++version;
      enabled=true;save();
      if(!player.src||reload||status==='error')player.src=tracks[index].src;
      mix();status='loading';paint();
      try{
        Promise.resolve(player.play()).then(()=>{
          if(v===version){status='playing';paint()}
        },e=>{if(v===version){status=e?.name==='NotAllowedError'?'blocked':'error';paint()}});
      }catch{status='error';paint()}
    }
    function select(i){index=(i+tracks.length)%tracks.length;play(true)}
    ui.track.innerHTML=tracks.map(t=>'<option value="'+t.id+'">'+t.title+'</option>').join('');
    ui.track.onchange=()=>select(tracks.findIndex(t=>t.id===ui.track.value));
    ui.next.onclick=()=>select(index+1);ui.prev.onclick=()=>select(index-1);
    ui.toggle.onclick=()=>{
      if(status==='playing'||status==='loading'){
        enabled=false;version++;player.pause();status='paused';paint();save();
      }else play();
    };
    ui.volume.oninput=()=>{volume=Number(ui.volume.value);mix();paint();save()};
    player.onended=()=>{if(enabled)select(index+1)};
    player.onerror=()=>{if(enabled&&player.error){status='error';paint()}};
    player.onpause=()=>{if(enabled&&player.paused&&!player.ended&&status==='playing'){status='blocked';paint()}};
    function unlock(e){
      if(e.target===ui.toggle||e.target===ui.next||e.target===ui.prev||e.repeat)return;
      if(enabled&&(status==='ready'||status==='blocked'))play()
    }
    for(const name of ['click','keydown'])document.addEventListener(name,unlock,true);
    paint();
    return {duck(active){if(quiet!==active){quiet=active;mix();paint()}}}
  }
  root.createJukebox=jukebox;
})(window);
