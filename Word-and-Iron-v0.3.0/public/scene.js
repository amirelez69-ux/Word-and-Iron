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
      return {...p,avatar:p.avatar??i,id:p.id,name:p.name,im,alive:p.alive,x,y:base-height,base,width,height,left:x-width/2,aim:base-height*(range?.51:.67)};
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
    const R=clamp(r.width*.19,8,23)*(selected?1:1.04+.035*Math.cos(t*.006));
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
  // Heights relative to the standing artwork. Never stretch individual body parts.
  const scales={
    ready:[1,1,1,1,1,1],lift:[.89,.98,.94,.85,.84,1.03],
    aim2:[.94,.93,.94,.72,1,.97],fire:[1,1,1,1,1,1],
    wound:[.96,.84,.96,.83,.67,.93],drop:[.69,.54,.60,.59,.52,.60]
  };
  const flashTip={
    aim2:[[.096,.324],[.035,.163],[.04,.28],[.12,.126],[.082,.279],[.037,.157]],
    fire:[[.18,.14],[.15,.14],[.08,.14],[.075,.14],[.08,.15],[.09,.15]]
  };
  const replayRate=.625, exchangeMs=2320;
  const heightAt={head:.113,body:.325,leg:.72,hand:.502};
  function point(r,zone,side){
    const dx=zone==='hand'?.405:zone==='leg'?.255:0;
    return {...r,x:r.x+r.width*dx*side,aim:r.y+r.height*(heightAt[zone]||.325)};
  }
  function marker(ctx,label,x,y,accent=false){
    ctx.save();ctx.font='bold 12px system-ui, sans-serif';ctx.textAlign='center';
    const w=(ctx.measureText(label)?.width||80)+18;
    ctx.fillStyle=accent?'#ffc46b':'#211810ef';ctx.fillRect(x-w/2,y-16,w,23);
    ctx.fillStyle=accent?'#24160f':'#fff2cb';ctx.fillText(label,x,y);ctx.restore()
  }
  function impactText(e){
    return e.ko?'OUT':e.disarm?'DISARMED':e.limp?'LEG  −'+e.damage:e.damage?'−'+e.damage+' HP':'HIT'
  }
  function prime(i){
    for(const key of ['rider','ready','lift','fire','aim2','wound','drop','fall'])load(key+i);
  }
  function droppedGun(ctx,r,age,skin,side){
    const im=load((skin||'drifter')+'-shop');
    if(!available(im))return;
    const t=Math.min(.85,age/1000),w=r.height*.175;
    let y=.5-.74*t+2.45*t*t;
    if(t>.607)y=.963-.062*Math.abs(Math.sin((t-.607)*15))*Math.exp(-6*(t-.607));
    ctx.save();ctx.translate(r.x+side*(r.width*.37+r.height*t*.24),r.y+y*r.height);
    ctx.rotate(side*t*11);ctx.drawImage(im,-w/2,-w*.265,w,w*.53);ctx.restore()
  }
  function actor(ctx,r,draw,hit,t,w,review,reduced){
    const i=r.avatar,step=draw?.event,impact=hit?.event;
    const elapsed=draw?t-draw.time:Infinity,age=hit?t-hit.time-278:-1;
    const take=step?.take||0,variant=(take+i)%3;
    const reach=[91,76,112,83,63,104][i]+(take%3-1)*15;
    const settling=[625,690,590,745,565,655][i]+take*13;
    const fallAt=[174,132,216,152,142,185][i],landAt=fallAt+[317,231,248,316,242,281][i];
    const injured=age>=0;
    const drawing=elapsed>=0&&elapsed<settling&&(!injured||draw.time>=hit.time);
    let pose='rider',flip=false,dx=0,dy=0;
    if(r.alreadyOut)pose='fall';
    else if(drawing){
      pose=elapsed<reach?'ready':elapsed<192?'lift':(variant?'aim2':'fire');
      if(elapsed>settling-104)pose='lift';
      flip=draw.faceRight&&(pose!=='lift'||i>2);
      if(!reduced){
        const kick=Math.max(0,elapsed-235);
        dx=(draw.faceRight?-1:1)*r.height*.026*Math.sin(Math.min(1,kick/235)*Math.PI);
        dy=r.height*.012*Math.sin(Math.PI*clamp(elapsed/200));
      }
    }else if(injured){
      if(impact.ko){
        pose=age<fallAt?'wound':age<landAt?'drop':'fall';
        if(!reduced){
          const f=clamp((age-fallAt)/(landAt-fallAt));
          dx=[-.07,.115,-.035,.068,-.084,.06][i]*r.height*ease(f);
          dy=-Math.sin(f*Math.PI)*r.height*[.041,.112,.014,.027,.057,.02][i];
        }
      }else if(review||age<1300||impact.disarm)pose='wound';
      if(!reduced&&pose==='wound')dx=(i%2===0?-1:1)*r.height*.043*Math.sin(Math.PI*clamp(age/320));
    }
    let im=load(pose+i);
    if(!available(im)){im=r.im;pose='rider'}
    if(!available(im))return;
    const ar=im.naturalWidth/im.naturalHeight;
    const H=pose==='fall'?r.height*[1.00,1.08,.895,.99,1.06,.94][i]/ar:r.height*(scales[pose]?.[i]||1);
    const W=H*ar;
    const x=clamp(r.x+dx,W/2+2,w-W/2-2),base=r.base+dy,top=base-H;
    shadow(ctx,{...r,im,x,base,height:H,width:W});
    ctx.save();ctx.translate(x,top);if(flip)ctx.scale(-1,1);
    if(r.highlighted&&!drawing&&!injured){ctx.shadowColor='#fbd074';ctx.shadowBlur=14}
    ctx.drawImage(im,-W/2,0,W,H);ctx.restore();
    if(drawing&&flashTip[pose]){
      const [u,v]=flashTip[pose][i],a=elapsed-235;
      const xx=x+(u-.5)*(flip?-W:W),yy=top+v*H;
      if(a>=0&&a<123){
        ctx.save();ctx.globalAlpha=(1-a/123)*(reduced?.35:1);ctx.globalCompositeOperation='lighter';
        mist(ctx,xx,yy,r.height*.182,'#ffa44c');mist(ctx,xx,yy,r.height*.087,'#fff1c8');ctx.restore()
      }
      if(a>=0&&a<340)mist(ctx,xx+(draw.faceRight?1:-1)*a*.00035*H,yy-a*.00023*H,H*(.04+a*.00031),'#fff6dc70');
    }
    if(injured){
      const site=point(r,impact.zone,impact.side);
      if(!reduced)sparks(ctx,site.x,site.aim,age,true,r.height);
      if(impact.disarm)droppedGun(ctx,r,age,r.weapon,impact.side);
      if(impact.ko&&!reduced)sparks(ctx,x,r.base,age-landAt,false,r.height*.72);
      if(age<1030||review)marker(ctx,impactText(impact),x,Math.max(30,top-11),true);
    }
    if(review){
      const label=r.name.slice(0,16);
      const hp=injured?impact.hpAfter:r.startHp;
      marker(ctx,label+(r.showHp&&Number.isInteger(hp)?' · '+hp+' HP':''),r.x,r.base+19);
    }
  }
  class FrontierScene {
    constructor(canvas,{menu=false}={}){
      this.canvas=canvas;this.ctx=canvas.getContext('2d');
      this.menu=menu;this.targets=[];this.range=false;this.selected=null;this.hover=null;
      this.skin='drifter';this.shot=null;this.progress=0;this.standby=false;
      this.last=0;this.key='';this.holster();
      this.reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if(menu){for(const k of ['town','rider0','rider1','rider2'])load(k)}
      else{for(const k of ['range','plate0','plate1','plate2','drifter','rider3','rider4','rider5'])load(k)}
      this.frame=this.frame.bind(this);requestAnimationFrame(this.frame);
    }
    set(data) {
      Object.assign(this,data);
      if(!this.range){
        for(const p of data.targets){prime(p.avatar);load((p.weapon||'drifter')+'-shop')}
        if(this.training){for(let i=0;i<6;i++)prime(i)}else prime(this.avatar);
      }
    }
    ready(){this.standby=true}
    holster(){
      this.shot=null;this.selected=null;this.hover=null;this.progress=0;this.standby=false;
      this.zone='body';this.side=1;this.history=[];this.review=null;this.key='';
    }
    play(event,callback){
      const time=performance.now();
      const step={time,event,callback,faceRight:false};
      this.history.push(step);
      if(event.shooterId===this.localId)this.shot={time,hit:event.hit,take:event.take};
    }
    replay(players,events,callback,caption){
      const time=performance.now();
      this.review={players,caption,steps:events.map((event,i)=>({event,time:time+i*exchangeMs,callback,faceRight:true}))};
      this.key='';
    }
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
      const review=this.review;
      let targets=this.targets,steps=this.history;
      if(review){
        // Present each exchange once from the same side of the street on all clients.
        const index=clamp(Math.floor((t-review.steps[0].time)/exchangeMs),0,review.steps.length-1);
        const current=review.steps[index],e=current.event;
        if(!current.announced){current.announced=true;review.caption(e,index)}
        // A slower replay keeps each draw legible without modifying the live clock.
        t=current.time+Math.max(0,t-current.time)*replayRate;
        steps=[current];
        targets=[e.shooterId,e.targetId].map(id=>{
          const p=review.players.find(x=>x.id===id);
          if(!p)return null;
          const prior=review.steps.slice(0,index).reverse().find(x=>x.event.targetId===id&&x.event.hit);
          return {...p,alreadyOut:!!prior?.event.ko,showHp:e.hpAfter!=null,startHp:prior?.event.hpAfter??p.startHp,alive:true};
        }).filter(Boolean);
      }
      const list=rects(w,h,this.range,targets);
      if(review&&list.length===2){
        for(let i=0;i<2;i++){
          const r=list[i],newHeight=Math.min(h*.64,w*.405);
          r.width*=newHeight/r.height;r.height=newHeight;r.x=w*(i?.735:.265);
          r.base=h*.78;r.y=r.base-r.height;r.left=r.x-r.width/2;
        }
      }
      const key=[w,h,this.range,...list.map(r=>r.id+'_'+r.width)].join('|');
      if(!review&&key!==this.key){this.key=key;this.onPositions?.(list)}
      const found=list.find(r=>r.id===this.selected);
      const mark=found?(this.range?found:point(found,this.zone,this.side)):null;
      const firing=this.shot&&shotAge<1280;
      const dt=shotAge-235;
      const kick=this.reduced||review?0:dt>=0?Math.sin(Math.min(1,dt/300)*Math.PI)*Math.exp(-dt/270):0;
      const shooters=new Map(),hits=new Map(),misses=new Map();
      for(const step of steps){
        const event=step.event;
        if(!step.sounded&&t-step.time>=235){step.sounded=true;if(t-step.time<1300)step.callback?.()}
        shooters.set(event.shooterId,step);
        if(t-step.time>=278)(event.hit?hits:misses).set(event.targetId,step);
      }
      ctx.save();
      if(kick){ctx.translate(w/2,h/2+kick*4);ctx.scale(1+kick*.016,1+kick*.016);ctx.translate(-w/2,-h/2)}
      backdrop(ctx,load(this.range||this.training?'range':'town'),w,h);
      for(const r of list){
        if(!available(r.im))continue;
        const hit=hits.get(r.id),miss=misses.get(r.id);
        const highlighted=r.highlighted=!review&&(r.id===this.hover||r.id===this.selected);
        if(this.range){
          if(hit){
            const age=t-hit.time-278;
            swing(ctx,r,age);sparks(ctx,r.x,r.aim,age,true,h);
          }else{
            shadow(ctx,r);ctx.save();
            if(highlighted){ctx.shadowColor='#ffc451';ctx.shadowBlur=16}
            ctx.drawImage(r.im,r.left,r.y,r.width,r.height);ctx.restore()
          }
        }else actor(ctx,r,shooters.get(r.id),hit,t,w,!!review,this.reduced);
        if(highlighted&&!hit&&!firing&&!this.shot)crosshair(ctx,this.range?r:point(r,this.zone,this.side),r.id===this.selected,t);
        if(miss){
          const age=t-miss.time-278;
          sparks(ctx,clamp(r.x+r.width*.69,15,w-15),r.base-h*.045,age,false,h);
          if(review||age<620)marker(ctx,miss.event.outcome==='gone'?'ALREADY OUT':'MISS',r.x,Math.max(32,r.y-7));
        }
      }
      dust(ctx,w,h,this.reduced?0:t);ctx.restore();
      if(!review){
        this.hand(ctx,w,h,t,mark,shotAge,kick);
        const incoming=hits.get(this.localId);
        if(incoming){
          const age=t-incoming.time-278;
          if(age<1000){
            const shade=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.55);
            shade.addColorStop(.35,'#8a250000');shade.addColorStop(1,'#9a2905dc');
            ctx.save();ctx.globalAlpha=(1-age/1000)*(this.reduced?.4:1);ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);ctx.restore();
            marker(ctx,impactText(incoming.event),w/2,h*.78,true)
          }
        }
      }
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
      const lengthShift={drifter:0,copper:.023,midnight:-.022,wayfarer:.044,sunburst:-.012}[this.skin]||0;
      const u=[.255,.285,.31,.334,.356,.382,.411,.435,.46][frame]+lengthShift*(1-frame*.094);
      const v=[.276,.266,.258,.249,.242,.235,.231,.227,.223][frame]+lengthShift*.51;
      const variation=((this.shot?.take||0)+(this.avatar||0))%6;
      const sweep=this.reduced?0:Math.sin(follow*Math.PI)*[-.064,.024,-.032,.042,-.081,.055][variation];
      const px=sweep*size+(1-follow)*(w*.86-size*.20)+follow*(mark?.x??w/2);
      const py=h*(.957-lift*.41)+(mark?follow*(mark.aim-h*.43)*.60:0)-kick*size*.09;
      const bob=this.reduced?0:Math.sin(t*.0023)*1.35;
      ctx.save();ctx.translate(px,py+bob);
      ctx.rotate((1-lift)*.104+kick*.14+sweep*1.8);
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
