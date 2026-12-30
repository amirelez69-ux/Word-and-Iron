/* Original pre-rendered view models, depth layers and projected steel hinges. */
(() => {
  'use strict';
  const images=new Map(), TAU=2*Math.PI;
  const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
  function load(key) {
    if(!images.has(key)){
      const image=new Image();
      image.src=window.WI_ASSETS?.[key] || './art/'+key+'.webp';
      images.set(key,image);
    }
    return images.get(key);
  }
  const available=im=>im.complete && im.naturalWidth>0;
  function rects(w,h,range,players) {
    const n=players.length, spread=n===1?0:Math.min(w*(n===2?.48:n===3?.63:.78),h*(n-1)*(range?.79:.67));
    const slot=n>1?spread/(n-1):w*.9;
    return players.map((p,i)=>{
      const offset=n===1?0:i/(n-1)-.5;
      const key=range?'plate'+i:'rider'+(p.avatar??i)%6;
      const im=load(key);
      const ratio=available(im)?im.naturalWidth/im.naturalHeight:range?.48:.41;
      const height=Math.min(h*(range?.65:.70),slot*.94/ratio)*(1-.135*Math.abs(offset));
      const width=height*ratio;
      const x=w/2+offset*spread;
      const base=h*(.85-.064*Math.abs(offset)) - Math.max(0,h*.50-height)*.52;
      return {id:p.id,name:p.name,im,alive:p.alive,x,y:base-height,base,width,height,left:x-width/2,aim:base-height*(range?.51:.67)};
    })
  }
  function backdrop(ctx,im,w,h,ox=0){
    if(!available(im)){ctx.fillStyle='#453328';ctx.fillRect(0,0,w,h);return}
    const ratio=im.naturalWidth/im.naturalHeight;
    const W=Math.max(w,Math.min(h*ratio,w*1.57))*1.025;
    const H=Math.max(h,Math.min(w/ratio,h*1.29))*1.025;
    ctx.drawImage(im,(w-W)*.5+ox,(h-H)*.47,W,H);
  }
  function mist(ctx,x,y,r,tint){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,tint);g.addColorStop(1,'rgba(244,183,92,0)');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  function dust(ctx,w,h,t){
    ctx.fillStyle='#ffdf9d';
    for(let i=1;i<46;i++){
      const x=(i*.618+t*.000014*(1+i%4))%1*w;
      const y=(.66+.24*Math.sin(i*74.16+t*.0004))*h;
      const r=.4+(i%8)*.115;
      ctx.globalAlpha=.16+.16*Math.cos(t*.001+i);
      ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill()
    }
    ctx.globalAlpha=1;
  }
  // Cache the projected shadow so mobile GPUs do not have to blur a large
  // source texture every frame. Browsers without 2D filters still get a dark shadow.
  const shadows=new WeakMap();
  function shade(im){
    if(!shadows.has(im)){
      const c=document.createElement('canvas');c.width=136;c.height=300;
      const g=c.getContext('2d');g.drawImage(im,0,0,c.width,c.height);
      g.globalCompositeOperation='source-in';g.fillStyle='#241505';g.fillRect(0,0,c.width,c.height);
      shadows.set(im,c);
    }
    return shadows.get(im);
  }
  function shadow(ctx,r) {
    const {x,base,width:w,height:h,im}=r;
    ctx.save();
    ctx.translate(x,base-h*.019);
    ctx.transform(1,-.015,-.43,-.13,0,0);
    ctx.globalAlpha=.44;
    ctx.drawImage(shade(im),-w/2,-h,w,h);ctx.restore();
    ctx.save();
    ctx.translate(x,base-h*.018);ctx.scale(1,.095);
    const g=ctx.createRadialGradient(0,0,0,0,0,w*.77);
    g.addColorStop(0,'#271508dc');g.addColorStop(.55,'#361c0d7c');g.addColorStop(1,'#37190600');
    ctx.fillStyle=g;ctx.fillRect(-w,-w,w*2,w*2);ctx.restore();
  }
  function crosshair(ctx,r,selected,t) {
    const R=clamp(r.width*.32,12,35)*(selected?1:1.04+.035*Math.cos(t*.006));
    ctx.save();ctx.translate(r.x,r.aim);
    ctx.shadowColor='#120b06';ctx.shadowBlur=4;ctx.lineWidth=2;
    ctx.strokeStyle=selected?'#ffd06e':'#fff2ce';ctx.fillStyle='#fff2ce';
    for(let k=0;k<4;k++){
      ctx.beginPath();ctx.arc(0,0,R,k*TAU/4+.17,(k+1)*TAU/4-.17);ctx.stroke();
      ctx.beginPath();ctx.moveTo(R*.72,0);ctx.lineTo(R*1.23,0);ctx.stroke();ctx.rotate(TAU/4);
    }
    ctx.beginPath();ctx.arc(0,0,2,0,TAU);ctx.fill();ctx.restore();
  }
  // Project each strip around the bottom hinge in perspective. The foot stays planted.
  function swing(ctx,r,age) {
    const {im,x,y,width:w,height:h}=r, pivot=y+h*.878;
    const elapsed=Math.max(0,age)/1000;
    const theta=Math.min(1,Math.pow(elapsed/.34,1.68))*1.52 - (elapsed>.34?.32*Math.abs(Math.sin((elapsed-.34)*18))*Math.exp(-(elapsed-.34)*6):0);
    const c=Math.cos(theta),s=Math.sin(theta),f=h*2.45;
    const split=Math.round(im.naturalHeight*.878);
    ctx.drawImage(im,0,split,im.naturalWidth,im.naturalHeight-split,x-w/2,pivot,w,h*.122);
    function project(u){const offset=h*.878*u,z=offset*s;return [pivot-(offset*c+.26*z)*f/(f+z),w*f/(f+z)]}
    for(let i=31;i>=0;i--){
      const [top,ww]=project((i+1)/32),[bottom]=project(i/32);
      ctx.drawImage(im,0,split*(31-i)/32,im.naturalWidth,split/32,x-ww/2,top,ww,bottom-top+.7);
    }
  }
  function sparks(ctx,x,y,t,hit,size){
    if(t<0 || t>840)return;
    ctx.save();const age=t/1000;
    if(hit&&age<.12)mist(ctx,x,y,size*.29,'#ffdb86ec');
    for(let i=0;i<(hit?22:12);i++){
      const angle=i*2.4,speed=size*(.29+.39*(i%8)/8),dx=Math.cos(angle)*speed,dy=Math.sin(angle)*speed-size*.21;
      const a=x+dx*age,b=y+dy*age+age*age*size*1.42;
      ctx.globalAlpha=1-clamp(age*(hit?2.65:1.55));
      if(hit){
        ctx.strokeStyle=i%2?'#ffbd54':'#ffefac';ctx.lineWidth=1.75;
        ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a-dx*.027,b-(dy+age*size*2.84)*.027);ctx.stroke();
      } else mist(ctx,a,b,size*(.04+age*.08),'#dfa46caa')
    }
    ctx.globalAlpha=1-clamp(age*1.35);
    mist(ctx,x+age*size*.11,y-age*size*.21,size*(.088+age*.32),'#ffdbacaa');
    ctx.restore();
  }
  class FrontierScene {
    constructor(canvas,{menu=false}={}){
      this.canvas=canvas;this.ctx=canvas.getContext('2d');
      this.menu=menu;this.targets=[];this.range=false;this.selected=null;this.hover=null;
      this.skin='drifter';this.shot=null;this.progress=0;this.standby=false;
      this.last=0;this.down=new Map();this.key='';
      this.reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if(menu){for(const k of ['town','rider0','rider1','rider2'])load(k)}
      else{for(const k of ['range','plate0','plate1','plate2','drifter','rider3','rider4','rider5'])load(k)}
      this.frame=this.frame.bind(this);requestAnimationFrame(this.frame);
    }
    set(data) {Object.assign(this,data)}
    ready(){this.standby=true}
    holster(){this.shot=null;this.selected=null;this.hover=null;this.progress=0;this.standby=false;this.down.clear()}
    shoot(hit,callback){this.shot={time:performance.now(),hit,callback,sounded:false}}
    poster(ctx,w,h,t){
      const tight=w/h<1.15;
      const shift=this.reduced?0:Math.sin(t*.00025)*w*.004;
      backdrop(ctx,load('town'),w,h,-shift*.65);
      const cast=tight?[[1,.49,.175,1.22],[0,.845,.065,1.66]]:[[1,.565,.257,1.42],[2,.922,.235,1.44],[0,.762,.048,2.14]];
      for(const [i,rx,ry,scale] of cast){
        const img=load('rider'+i);if(!available(img))continue;
        const H=Math.min(h*scale,w*(tight?1.86:1.02)),W=H*img.naturalWidth/img.naturalHeight;
        ctx.drawImage(img,w*rx-W/2+shift*scale,h*ry,W,H);
      }
      mist(ctx,w*.56,h*.94,w*.3,'#f29c4744');dust(ctx,w,h,t);
    }
    frame(t){
      requestAnimationFrame(this.frame);
      if(!this.canvas.getClientRects().length||document.hidden)return;
      const shotAge=this.shot?t-this.shot.time:9999;
      if(t-this.last < (shotAge<1300?12:this.menu?40:25))return;
      this.last=t;
      const {width:w,height:h}=this.canvas.getBoundingClientRect();
      if(w<1||h<1)return;
      const dpr=Math.min(2,window.devicePixelRatio||1);
      if(this.canvas.width!==Math.round(w*dpr)||this.canvas.height!==Math.round(h*dpr)){
        this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr)
      }
      const ctx=this.ctx;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingQuality='high';
      if(this.menu){this.poster(ctx,w,h,this.reduced?0:t);return}
      const list=rects(w,h,this.range,this.targets);
      const key=[w,h,this.range,...list.map(r=>r.id+'_'+r.width)].join('|');
      if(key!==this.key){this.key=key;this.onPositions?.(list)}
      const mark=list.find(r=>r.id===this.selected);
      const firing=this.shot && shotAge<1280;
      const dt=shotAge-235;
      const kick=this.reduced?0:dt>=0?Math.sin(Math.min(1,dt/300)*Math.PI)*Math.exp(-dt/270):0;
      if(this.shot&&!this.shot.sounded&&dt>=0){this.shot.sounded=true;this.shot.callback?.()}
      ctx.save();
      if(kick){ctx.translate(w/2,h/2+kick*4);ctx.scale(1+kick*.016,1+kick*.016);ctx.translate(-w/2,-h/2)}
      backdrop(ctx,load(this.range?'range':'town'),w,h);
      for(const r of list){
        if(!available(r.im))continue;
        if(!r.alive&&!this.down.has(r.id))this.down.set(r.id,r.id===mark?.id&&this.shot?.hit?this.shot.time+252:t);
        const age=t-(this.down.get(r.id)??Infinity);
        if(age<0)shadow(ctx,r);
        ctx.save();
        const highlighted=r.id===this.hover||r===mark;
        if(highlighted&&age<0){
          ctx.shadowColor='#ffc451';ctx.shadowBlur=16;
          ctx.drawImage(r.im,r.left,r.y,r.width,r.height);
          ctx.shadowBlur=0;
        }
        if(age>=0&&this.range)swing(ctx,r,age);
        else {
          if(age>=0)ctx.globalAlpha=1-ease(age/380)*.83;
          ctx.drawImage(r.im,r.left,r.y,r.width,r.height);
        }
        ctx.restore();
        if(highlighted&&age<0&&!firing)crosshair(ctx,r,r===mark,t);
        if(age>=0)sparks(ctx,r.x,r.aim,age,true,h);
      }
      dust(ctx,w,h,this.reduced?0:t);
      if(firing && !this.shot.hit && mark)sparks(ctx,clamp(mark.x+mark.width*.69,15,w-15),mark.base-h*.045,dt-30,false,h);
      ctx.restore();
      this.hand(ctx,w,h,t,mark,shotAge,kick);
    }
    hand(ctx,w,h,t,mark,age,kick){
      if(!this.standby&&!this.shot)return;
      const sheet=load(this.skin);
      if(!available(sheet))return;
      const follow=age<1280 ? ease(age/225)*(1-ease((age-760)/475)) : 0;
      const lift=follow+(1-follow)*(this.standby?.17+.29*this.progress:.025);
      const aim=mark?mark.x/w:.5;
      const frame=Math.round(clamp((.1+aim*.87)*lift)*8);
      const size=Math.min(w*.915,h*1.16);
      // The muzzle follows the sight line of each Blender pose.
      const u=[.239,.267,.291,.319,.35,.385,.408,.438,.462][frame];
      const v=[.276,.266,.258,.249,.242,.235,.231,.227,.223][frame];
      const px=(1-follow)*(w*.86-size*.20)+follow*(mark?.x??w/2);
      const py=h*(.957-lift*.41)+(mark?follow*(mark.aim-h*.43)*.60:0)-kick*size*.09;
      const bob=this.reduced?0:Math.sin(t*.0023)*1.35;
      ctx.save();ctx.translate(px,py+bob);
      ctx.rotate((1-lift)*.104+kick*.14);
      const s=sheet.naturalWidth/3;
      ctx.drawImage(sheet,(frame%3)*s,Math.floor(frame/3)*s,s,s,-u*size,-v*size,size,size);
      ctx.restore();
      const ms=age-235;
      if(ms>=0&&ms<115){
        ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-ms/115)*(this.reduced?.45:1);
        mist(ctx,px,py,size*.23,'#ff9f45');mist(ctx,px,py,size*.105,'#fff7c9');
        ctx.fillStyle='#ffe08b';ctx.beginPath();
        for(let i=0;i<22;i++){const a=TAU*i/22,R=i%2?size*.024:size*(.05+.067*Math.abs(Math.cos(7*i)));ctx.lineTo(px+Math.cos(a)*R,py+Math.sin(a)*R)}
        ctx.fill();ctx.restore()
      }
      if(ms>=0&&ms<870){
        ctx.save();ctx.globalAlpha=1-ms/870;
        for(let j=0;j<4;j++)mist(ctx,px+size*(ms/5000+.03*Math.sin(j*11)),py-size*(.04*j+ms/2800),size*(.04+ms/5800),'#e7e3d686');
        ctx.restore()
      }
    }
  }
  window.FrontierScene=FrontierScene;
  window.preloadFinish=key=>load(key);
  window.drawWeaponPreview=(canvas,skin)=>{
    const image=load(skin+'-shop');
    const draw=()=>{
      const r=canvas.getBoundingClientRect(),w=canvas.width=Math.round(r.width*2),h=canvas.height=Math.round(r.height*2);
      const width=Math.min(w,h*image.naturalWidth/image.naturalHeight);
      const height=width*image.naturalHeight/image.naturalWidth;
      const ctx=canvas.getContext('2d');ctx.filter='drop-shadow(2px 8px 8px rgba(0,0,0,.55))';
      ctx.drawImage(image,(w-width)/2,(h-height)/2,width,height);
    };
    if(available(image))draw();else image.addEventListener('load',draw,{once:true})
  };
})();
