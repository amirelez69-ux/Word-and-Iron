/* Original pre-rendered view models, depth layers and projected steel hinges. */
(() => {
  'use strict';
  const tips={"copper":[[0.2944,0.2859],[0.3114,0.2765],[0.3302,0.2676],[0.3532,0.26],[0.3774,0.254],[0.4021,0.2518],[0.4264,0.2513],[0.4476,0.2501],[0.4689,0.2503]],"drifter":[[0.266,0.2799],[0.2857,0.2692],[0.3072,0.2592],[0.3335,0.2507],[0.361,0.2437],[0.3891,0.2409],[0.4166,0.24],[0.4406,0.2386],[0.4648,0.2387]],"midnight":[[0.2299,0.2722],[0.2531,0.2601],[0.2783,0.2487],[0.3087,0.2389],[0.3405,0.2307],[0.3727,0.2272],[0.4043,0.2257],[0.4319,0.2242],[0.4597,0.2243]],"sunburst":[[0.2487,0.2762],[0.2701,0.2649],[0.2934,0.2542],[0.3216,0.245],[0.3512,0.2375],[0.3812,0.2343],[0.4107,0.2331],[0.4365,0.2317],[0.4624,0.2318]],"wayfarer":[[0.335,0.2946],[0.3484,0.2868],[0.3633,0.2796],[0.3816,0.2735],[0.401,0.2689],[0.4209,0.2676],[0.4406,0.2678],[0.4577,0.2667],[0.4749,0.2669]]};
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
    chest:[.96,.98,.955,.96,.965,.956],belly:[.83,.84,.84,.84,.82,.83],
    arm:[.97,.96,.965,.97,.96,.972],hand:[.954,.96,.95,.952,.96,.956],
    head:[.946,.961,.92,.95,.96,.95],leg:[.862,.86,.852,.866,.875,.86],
    hip:[.957,.955,.95,.952,.954,.954],drop:[.69,.54,.60,.59,.52,.60]
  };
  const reaction={body:'chest',belly:'belly',arm:'arm',hand:'hand',leg:'leg',head:'head'};
  const flashTip={
    hip:[[.25,.414],[.254,.426],[.268,.429],[.252,.408],[.297,.407],[.305,.415]],
    aim2:[[.096,.324],[.035,.163],[.04,.28],[.12,.126],[.082,.279],[.037,.157]],
    fire:[[.18,.14],[.15,.14],[.08,.14],[.075,.14],[.08,.15],[.09,.15]]
  };
  const replayRate=.625, exchangeMs=2320;
  function point(r,zone,side,contact){
    const p=contact||DuelRules.locate(zone,side,r.avatar).point;
    return {...r,x:r.left+r.width*p.x,aim:r.y+r.height*p.y};
  }
  function marker(ctx,label,x,y,accent=false){
    ctx.save();ctx.font='bold 12px system-ui, sans-serif';ctx.textAlign='center';
    const w=(ctx.measureText(label)?.width||80)+18;
    ctx.fillStyle=accent?'#ffc46b':'#211810ef';ctx.fillRect(x-w/2,y-16,w,23);
    ctx.fillStyle=accent?'#24160f':'#fff2cb';ctx.fillText(label,x,y);ctx.restore()
  }
  function impactText(e){
    const where=DuelRules.zones[e.zone].label.toUpperCase();
    return where+'  '+(e.ko?'OUT':e.disarm?'DISARMED':e.damage?'−'+e.damage:'HIT')
  }
  function prime(i){
    for(const key of ['rider','ready','lift','fire','aim2','hip',...Object.values(reaction),'drop','fall'])load(key+i);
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
  // Cheek, hat, vest, both hands and both legs, in the local space of each painted pose.
  const anchors={
    rider:[
      [0.4528,0.1037,0.4434,0.0407,0.5189,0.3037,0.0849,0.5148,0.9151,0.5148,0.2924,0.6778,0.717,0.6778],
      [0.4464,0.1111,0.4357,0.0519,0.5107,0.3,0.0822,0.5148,0.8857,0.5148,0.3072,0.663,0.7036,0.663],
      [0.4199,0.1037,0.3599,0.0556,0.48,0.3037,0.1097,0.5259,0.9103,0.5185,0.2798,0.6778,0.6801,0.6741],
      [0.4527,0.1074,0.4527,0.037,0.5095,0.3074,0.0839,0.5185,0.9067,0.5185,0.3298,0.6741,0.7081,0.6778],
      [0.4568,0.1185,0.4568,0.0519,0.5173,0.3037,0.1547,0.5296,0.8539,0.5296,0.336,0.6741,0.6727,0.6778],
      [0.4172,0.1,0.4172,0.0407,0.4834,0.3037,0.1109,0.5185,0.856,0.5222,0.3013,0.6815,0.6407,0.6704]
    ],
    ready:[
      [0.447,0.1148,0.4319,0.0444,0.5151,0.2926,0.2199,0.3926,0.9164,0.4556,0.341,0.6741,0.6514,0.6741],
      [0.4437,0.1259,0.4437,0.0593,0.508,0.3,0.2103,0.3778,0.9103,0.4778,0.331,0.6593,0.6529,0.6667],
      [0.4215,0.1074,0.4137,0.0481,0.5078,0.3037,0.2017,0.3852,0.9003,0.4815,0.343,0.6778,0.6648,0.6778],
      [0.4622,0.1111,0.4546,0.0407,0.5151,0.2889,0.2502,0.3889,0.9163,0.4778,0.3562,0.6741,0.659,0.6741],
      [0.4698,0.1185,0.4623,0.0481,0.5226,0.3,0.2585,0.3926,0.9151,0.4778,0.3415,0.6815,0.6509,0.6815],
      [0.4925,0.1037,0.4851,0.037,0.5448,0.2889,0.2613,0.3889,0.9253,0.4815,0.3806,0.6741,0.6716,0.6741]
    ],
    lift:[
      [0.2826,0.1444,0.2884,0.0593,0.3684,0.3407,0.1854,0.363,0.8375,0.2519,0.2369,0.6815,0.6373,0.6],
      [0.477,0.1519,0.454,0.0593,0.546,0.2519,0.431,0.3259,0.6609,0.3333,0.3391,0.5889,0.6379,0.6778],
      [0.6307,0.1481,0.5895,0.0704,0.6307,0.2556,0.734,0.3778,0.734,0.3778,0.5344,0.7,0.8441,0.7111],
      [0.4439,0.1444,0.3948,0.0704,0.5421,0.2593,0.4158,0.3444,0.521,0.3593,0.2545,0.6333,0.6824,0.6667],
      [0.5778,0.1704,0.5778,0.1,0.6279,0.3333,0.3499,0.4407,0.7168,0.0444,0.3888,0.7481,0.8558,0.5593],
      [0.5,0.1037,0.4749,0.0444,0.6005,0.3111,0.3744,0.2037,0.9104,0.5037,0.3744,0.6593,0.6759,0.6407]
    ],
    fire:[
      [0.459,0.1148,0.4508,0.0593,0.5737,0.3111,0.2542,0.2074,0.926,0.5296,0.3853,0.6556,0.713,0.6667],
      [0.4351,0.1185,0.4536,0.0556,0.5649,0.3185,0.2033,0.2,0.9358,0.5185,0.3053,0.6667,0.7133,0.6741],
      [0.4289,0.1111,0.3845,0.0481,0.5355,0.3111,0.198,0.2185,0.9263,0.5259,0.3401,0.6593,0.6776,0.6704],
      [0.4751,0.1296,0.4501,0.0593,0.5998,0.3148,0.2672,0.2296,0.9406,0.5296,0.3587,0.6667,0.7245,0.663],
      [0.4504,0.1148,0.4174,0.0556,0.5579,0.3148,0.2355,0.2111,0.9132,0.5333,0.3347,0.6667,0.7149,0.6704],
      [0.4836,0.1074,0.4589,0.0519,0.5822,0.3185,0.2782,0.2259,0.9519,0.5222,0.385,0.6704,0.73,0.6704]
    ],
    aim2:[
      [0.3819,0.1444,0.3611,0.0667,0.6042,0.2926,0.2292,0.3556,0.7569,0.1852,0.3889,0.6778,0.8333,0.6519],
      [0.3391,0.1667,0.361,0.0778,0.4634,0.3815,0.1635,0.2667,0.3464,0.2815,0.3244,0.6296,0.6756,0.637],
      [0.3392,0.1444,0.2833,0.0741,0.486,0.3667,0.1714,0.3333,0.7657,0.1926,0.3252,0.6481,0.7307,0.6741],
      [0.5,0.1778,0.4816,0.1,0.6228,0.3926,0.2422,0.2333,0.8315,0.6222,0.3404,0.5667,0.7578,0.7296],
      [0.4531,0.1481,0.3983,0.0778,0.5469,0.3444,0.2498,0.3259,0.6486,0.0444,0.2732,0.7185,0.672,0.6667],
      [0.3429,0.137,0.2929,0.063,0.5214,0.3519,0.15,0.2111,0.9285,0.1926,0.3429,0.7,0.7714,0.7037]
    ],
    drop:[
      [0.2551,0.199,0.2092,0.1468,0.4184,0.3555,0.1071,0.4318,0.7653,0.0585,0.449,0.7328,0.75,0.6325],
      [0.6071,0.264,0.5714,0.1188,0.4847,0.4395,0.6429,0.6755,0.898,0.5061,0.199,0.7118,0.3214,0.73],
      [0.6071,0.2678,0.5459,0.1338,0.5816,0.4553,0.2857,0.2767,0.8827,0.8215,0.3265,0.7367,0.6378,0.7947],
      [0.2857,0.2764,0.2449,0.1869,0.4898,0.4441,0.1122,0.8652,0.7806,0.0826,0.5051,0.7497,0.7602,0.5522],
      [0.2347,0.2964,0.1735,0.1381,0.3827,0.4208,0.1071,0.9468,0.301,0.811,0.6378,0.6357,0.8418,0.7601],
      [0.6786,0.1661,0.6837,0.0387,0.7041,0.355,0.2704,0.1485,0.9133,0.8691,0.4337,0.6318,0.6888,0.6098]
    ],
    fall:[
      [0.2551,0.1236,0.0867,0.1451,0.3878,0.3817,0.0663,0.543,0.6582,0.0698,0.5,0.6291,0.7602,0.6183],
      [0.7602,0.5759,0.7704,0.4368,0.5612,0.5885,0.5,0.7656,0.9133,0.8921,0.2806,0.6012,0.2347,0.3862],
      [0.5459,0.4899,0.5816,0.2066,0.6531,0.5911,0.5051,0.8035,0.6633,0.8642,0.3163,0.763,0.75,0.6214],
      [0.8112,0.1978,0.8571,0.1373,0.5663,0.3489,0.2806,0.3791,0.949,0.7418,0.3673,0.4496,0.4082,0.631],
      [0.3367,0.3907,0.2704,0.1599,0.4745,0.3299,0.0714,0.6579,0.648,0.5121,0.4286,0.6215,0.7857,0.7186],
      [0.4031,0.2558,0.4286,0.0828,0.3673,0.5,0.0561,0.8358,0.7908,0.673,0.5306,0.7747,0.7806,0.7747]
    ]
  };
  // Reference points from the 160 × 240 inspection grid for each painting.
  // Face center, chest, hands L/R, thighs L/R, sleeves L/R, belt.
  const actionJoints={
    chest:[
      [54,24,76,62,69,54,145,106,62,151,124,156,32,61,96,53,88,91],
      [50,31,61,64,61,62,141,106,39,147,113,151,22,65,103,60,65,97],
      [51,27,75,62,74,58,145,113,56,143,123,150,32,64,98,55,82,92],
      [61,25,80,60,75,53,144,109,56,145,121,163,33,60,103,58,90,96],
      [61,32,75,69,71,65,146,104,55,149,118,156,36,66,100,58,82,98],
      [53,26,76,64,76,55,144,114,63,147,125,156,34,67,102,62,92,95]
    ],
    belly:[
      [99,41,91,71,77,101,91,110,58,147,126,161,43,65,126,70,82,101],
      [104,45,96,77,78,102,102,105,64,145,133,156,39,61,137,75,87,105],
      [90,42,82,72,64,102,144,153,45,144,103,161,26,61,119,74,69,103],
      [96,43,96,72,76,103,102,107,54,145,127,163,46,65,136,74,85,105],
      [104,42,90,70,76,104,94,108,70,147,113,164,49,64,125,70,85,105],
      [99,42,89,75,73,104,94,109,54,146,121,163,27,62,133,74,82,107]
    ],
    head:[
      [50,31,65,75,39,35,141,95,51,156,118,151,25,62,96,60,74,99],
      [46,32,65,76,31,37,141,96,57,156,111,147,24,63,94,58,69,98],
      [43,31,66,74,33,38,145,93,55,152,118,152,29,61,98,63,72,98],
      [44,31,65,74,36,36,137,94,50,155,118,148,26,64,88,57,70,102],
      [51,34,66,74,34,35,144,98,58,149,118,153,31,65,95,64,74,99],
      [50,31,70,75,40,36,144,102,60,150,124,148,31,64,96,62,81,102]
    ],
    arm:[
      [79,36,84,75,24,128,53,66,48,160,108,160,50,69,108,66,88,101],
      [80,34,85,78,15,124,61,64,51,154,128,157,52,65,116,65,88,100],
      [79,36,84,73,18,127,54,69,49,156,126,158,50,66,114,68,87,102],
      [82,34,85,76,20,126,55,68,44,156,118,160,49,65,112,70,88,106],
      [86,35,85,73,27,130,57,66,56,156,109,155,52,72,113,65,89,100],
      [80,35,85,75,25,128,55,70,52,158,120,162,53,68,116,68,88,100]
    ],
    hand:[
      [83,35,81,73,67,124,69,106,50,160,119,162,50,66,113,70,84,101],
      [89,35,85,71,55,121,67,104,55,157,126,159,46,67,117,66,87,100],
      [88,35,83,71,57,120,66,102,46,154,124,160,49,69,118,71,82,101],
      [90,35,82,71,65,122,68,104,51,153,121,156,49,70,118,69,84,100],
      [87,34,80,70,63,119,63,102,56,158,110,159,53,66,104,67,79,101],
      [91,34,83,74,61,120,66,101,54,157,127,159,50,76,114,74,86,100]
    ],
    leg:[
      [86,41,77,78,35,125,60,143,45,140,116,160,27,74,104,79,76,105],
      [94,40,85,75,43,119,63,143,47,134,129,155,30,65,119,77,79,99],
      [83,43,74,79,32,134,55,155,47,134,115,155,23,75,120,86,74,111],
      [85,43,80,76,37,122,59,144,46,135,116,156,29,68,109,82,78,103],
      [89,42,79,72,40,123,58,144,53,138,125,152,32,72,107,78,81,103],
      [87,41,79,79,39,127,57,143,53,137,125,155,30,73,119,84,80,106]
    ],
    hip:[
      [81,33,85,72,50,109,107,88,49,159,128,157,35,72,121,64,88,98],
      [90,34,84,70,51,109,107,89,47,160,134,159,42,68,131,67,85,99],
      [91,34,86,73,51,110,106,94,52,150,134,159,42,68,130,73,85,98],
      [91,32,90,72,48,107,106,87,55,155,127,159,40,68,129,68,89,99],
      [86,32,84,72,52,109,105,86,56,157,128,157,43,69,124,66,87,99],
      [86,32,88,73,57,109,110,91,52,151,133,163,44,71,130,70,88,99]
    ]
  };
  for(const [pose,rows] of Object.entries(actionJoints)){
    anchors[pose]=rows.map(([x,y,...rest])=>[x-7,y,x-9,y-19,...rest].map((v,k)=>v/(k%2?240:160)));
  }
  // The same normalized point drives the sight, flash, standing mark and inspection crop.
  // Action poses use their own landmarks. A hand covering the wound hides the fresh tear.
  function spot(e,i,pose){
    const site=e.point||DuelRules.locate(e.zone,e.side,i).point;
    if(pose==='rider')return [site.x,site.y];
    const a=anchors[pose][i],right=e.side>0,side=right?1:-1;
    const small=pose==='fall'||pose==='drop';
    const xy=k=>[a[k],a[k+1]];
    if(e.zone==='head')return [a[0]+(right&&!small?.085:0),a[1]];
    if(e.zone==='hand')return xy(right?8:6);
    if(e.zone==='leg'){
      const [x,y]=xy(right?12:10);
      const d=small?0:clamp(site.y-.68,-.09,.16);
      return [x+side*d*.24,y+d];
    }
    if(e.zone==='arm'){
      const [x,y]=xy(right?8:6);
      if(a.length>14){
        const [ax,ay]=xy(right?16:14);
        const k=clamp((site.y-.31)/.22,0,.7);
        return [ax+(x-ax)*k,ay+(y-ay)*k];
      }
      return [a[4]+(x-a[4])*.56,a[5]+(y-a[5])*.35];
    }
    const dx=(site.x-.5)*(small?.24:.68);
    if(e.zone==='belly'){
      if(a.length>14)return [a[18]+dx,a[19]+(site.y-.42)*.53];
      return [a[4]*.52+(a[10]+a[12])*.24+dx,a[5]*.62+(a[11]+a[13])*.19];
    }
    return [a[4]+dx,a[5]+(small?0:(site.y-.30)*.64)];
  }
  // Keep one composited costume per sprite. Re-entering a replay never bakes a
  // new hole into the source painting or changes the stored hit history.
  const costumes=new WeakMap();
  function stipple(seed){
    let n=seed|0;
    return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
  }
  function streak(c,color,w,points){
    c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';
    c.beginPath();c.moveTo(...points[0]);
    for(const p of points.slice(1))c.lineTo(...p);
    c.stroke()
  }
  function tear(c,x,y,r,seed,skin=false){
    const rand=stipple(seed*301913+5219);
    c.save();c.translate(x,y);c.rotate((rand()-.5)*2.4);
    const rim=c.createRadialGradient(0,0,0,0,0,r*2.8);
    rim.addColorStop(0,skin?'#641512c2':'#411311ec');
    rim.addColorStop(.38,skin?'#84251f87':'#6b1d12a8');rim.addColorStop(1,'#8c412000');
    c.fillStyle=rim;c.fillRect(-r*3,-r*3,r*6,r*6);
    const edges=[];
    for(let i=0;i<21;i++){
      const a=TAU*i/21,d=r*(.43+rand()*.71),u=Math.cos(a),v=Math.sin(a);
      edges.push([u*d,v*d*.73]);
      if(!skin&&i%2===0){
        const f=r*(1.07+rand()*.76);
        streak(c,i%4?'#cfa57eaa':'#522819e8',r*.11,[[u*d,v*d*.7],[u*f,v*f*.76]]);
      }
    }
    c.fillStyle=skin?'#751819':'#23100d';c.beginPath();
    for(const [a,b] of edges)c.lineTo(a,b);
    c.closePath();c.fill();
    c.strokeStyle=skin?'#c45935':'#9c6e49';c.lineWidth=.083*r;c.stroke();
    if(!skin)streak(c,'#070605',r*.41,[[-r*.52,0],[0,-r*.09],[r*.65,0]]);
    for(let k=0;k<18;k++){
      const a=rand()*TAU,d=(1.05+rand()*1.5)*r;
      c.fillStyle=k%4?'#4a1914b0':'#deb783af';c.beginPath();
      c.arc(Math.cos(a)*d,Math.sin(a)*d,r*(rand()*.115+.034),0,TAU);c.fill();
    }
    c.restore();
  }
  function grade(c,x,y,r,sign,seed){
    c.save();c.translate(x,y);c.scale(sign,1);
    const s=(seed%5-2)*.09;
    c.rotate(s);
    mist(c,0,0,2*r,'#79221add');
    streak(c,'#3b130dce',r*.43,[[-.88*r,-.4*r],[-.41*r,-.04*r],[-.12*r,.06*r],[.48*r,.12*r],[.95*r,.29*r]]);
    streak(c,'#9b2d21',r*.23,[[-.86*r,-.53*r],[-.48*r,-.16*r],[-.15*r,-.06*r],[.7*r,.1*r]]);
    const rand=stipple(seed*6925+13);
    for(let m=0;m<29;m++){
      const u=(rand()-.5)*r*2.33;
      const v=(rand()-.5)*r*.83+u*.36;
      c.fillStyle=m%4?'#711f13ba':'#ae5845aa';c.beginPath();c.arc(u,v,(.025+rand()*.083)*r,0,TAU);c.fill();
    }
    streak(c,'#e1906e',r*.073,[[-.7*r,-.58*r],[-.2*r,-.29*r],[.34*r,-.09*r]]);
    streak(c,'#65160fbb',r*.155,[[-.14*r,.02*r],[.08*r,.72*r],[-.09*r,1.31*r]]);
    streak(c,'#571816',r*.1,[[.3*r,.2*r],[.39*r,.89*r]]);
    c.restore()
  }
  function worn(im,pose,i,marks){
    if(!marks?.length)return im;
    const key=marks.map(e=>e.zone+e.side+':'+e.take+':'+e.point?.x+','+e.point?.y).join('/');
    const cached=costumes.get(im);
    if(cached?.key===key)return cached.layer;
    const layer=document.createElement('canvas');
    const w=layer.width=im.naturalWidth,h=layer.height=im.naturalHeight;
    const c=layer.getContext('2d');c.drawImage(im,0,0,w,h);
    // Source-atop keeps scuffs, snags and stains inside the moving silhouette.
    c.globalCompositeOperation='source-atop';
    const a=anchors[pose][i];
    const size=pose==='fall'?w:h/(scales[pose]?.[i]||1);
    const xy=(at)=>[a[at]*w,a[at+1]*h];
    marks.forEach((e,j)=>{
      const side=e.side===-1?-1:1,seed=(e.take||0)*185+i*131+117*j+31;
      const covered=pose===reaction[e.zone]&&(e.side<0||pose==='chest'||pose==='belly');
      const small=pose==='fall'||pose==='drop';
      const rand=stipple(seed),r=size*(small?.013:.016);
      const [u,v]=spot(e,i,pose),x=u*w,y=v*h;
      if(e.zone==='head'){
        const [hx,hy]=xy(2);
        if(!covered&&!(small&&[2,4].includes(i)))grade(c,x,y,size*(small?.009:.012),-side,seed);
        tear(c,pose==='rider'?x:hx+(side>0&&!small?.083*w:0),hy,r*.67,seed);
      }else if(!covered){
        if(e.zone==='hand'){
          tear(c,x,y,r*.77,seed,true);
          streak(c,'#76261ebd',r*.3,[[x,y],[x-r*.24,y+r*.64],[x+r*.2,y+r*1.14]]);
        }else{
          mist(c,x,y,r*4,'#6c1914eb');
          for(let n=0;n<21;n++){
            const u=x+(rand()-.5)*r*2.73,v=y+(rand()-.3)*r*2.6;
            mist(c,u,v,r*(.35+rand()*.73),'#6618127b')
          }
          streak(c,'#581714b8',r*.55,[[x,y],[x-r*.28,y+r*.94],[x-r*.16,y+r*1.93]]);
          tear(c,x,y,r*(e.zone==='leg'?.89:1.06),seed);
        }
      }
      // Weather the hem and sleeves a little more after each surviving hit.
      for(const k of [4,6,8,10,12]){
        const [x,y]=xy(k);
        for(let p=0;p<9;p++){
          const u=x+(rand()-.5)*r*4.4,v=y+(rand()-.46)*r*4.4;
          streak(c,p%4?'#c7a07655':'#311b12aa',r*(.05+rand()*.14),[[u,v],[u+r*.36,v-r*rand()*.52]]);
        }
      }
    });
    costumes.set(im,{key,layer});
    return layer
  }
  // Positions of the hat, shoulders, hips, heels and palms which contact
  // the street. Each set belongs to a different final silhouette.
  const rests=[
    [[.10,.29,.12,.055],[.12,.61,.15,.07],[.36,.85,.28,.12],[.55,.757,.30,.115],[.5,.969,.072,.046],[.91,.91,.092,.052]],
    [[.16,.80,.17,.071],[.24,.608,.10,.078],[.46,.71,.27,.132],[.72,.737,.17,.09],[.593,.94,.13,.054],[.905,.977,.096,.045]],
    [[.166,.896,.17,.072],[.59,.873,.41,.12],[.555,.952,.115,.052],[.73,.971,.08,.04],[.88,.914,.111,.043]],
    [[.146,.806,.13,.07],[.38,.84,.24,.119],[.264,.98,.09,.068],[.61,.788,.24,.137],[.788,.435,.16,.09],[.962,.851,.065,.055]],
    [[.097,.641,.12,.047],[.30,.688,.17,.108],[.458,.854,.34,.114],[.55,.961,.118,.05],[.843,.826,.17,.08],[.966,.935,.067,.045]],
    [[.058,.818,.1,.045],[.33,.88,.27,.095],[.51,.943,.137,.092],[.705,.87,.21,.098],[.91,.945,.109,.061]]
  ];
  function contact(c,x,y,rx,ry,alpha){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba(20,9,4,'+alpha+')');g.addColorStop(.56,'rgba(33,15,7,'+alpha*.64+')');g.addColorStop(1,'rgba(45,22,6,0)');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  function settledShadow(c,im,i,x,base,W,H){
    const left=x-W/2,top=base-H;
    // Soft occlusion follows the underside. The cast shadow never lifts with a pose.
    contact(c,x+W*.045,base-H*.218,W*.57,H*.285,.65);
    c.save();
    c.globalAlpha=.26;c.drawImage(shade(im),left+.033*W,top+.415*H,W*.998,H*.68);
    c.globalAlpha=.72;c.drawImage(shade(im),left+.005*W,top+.027*H,W,H);
    c.restore();
    for(const [u,v,r,d] of rests[i]){
      contact(c,left+u*W,top+v*H,r*W,d*H,.88);
      contact(c,left+u*W,top+v*H,r*W*.76,d*H*.41,.88);
    }
  }
  function wearSoFar(r,steps,t){
    const marks=(r.startWear||[]).slice();
    for(const s of steps){
      if(s.event.targetId===r.id&&s.event.hit&&t-s.time>=278)marks.push(s.event);
    }
    return marks;
  }
  function actor(ctx,r,draw,hit,t,w,review,reduced){
    const i=r.avatar,step=draw?.event,impact=hit?.event;
    const elapsed=draw?t-draw.time:Infinity,age=hit?t-hit.time-278:-1;
    const take=step?.take||0,variant=(take+i)%3;
    const reach=[91,76,112,83,63,104][i]+(take%3-1)*15;
    const settling=[625,690,590,745,565,655][i]+take*13;
    const fallAt=[357,335,394,368,341,376][i],landAt=fallAt+[317,231,248,316,242,281][i];
    const injured=age>=0;
    // Let a concurrent return shot finish its muzzle flash, then show the injury.
    const drawing=elapsed>=0&&elapsed<settling&&(!injured||(!impact.ko&&draw.time>=hit.time&&
      (elapsed<303||draw.time-hit.time>480)));
    let pose='rider',flip=false,dx=0,dy=0;
    if(r.alreadyOut)pose='fall';
    else if(drawing){
      if(step.hip)pose=elapsed<reach+57||elapsed>settling-86?'ready':'hip';
      else {
        pose=elapsed<reach?'ready':elapsed<192?'lift':(variant?'aim2':'fire');
        if(elapsed>settling-104)pose='lift';
      }
      flip=draw.faceRight&&(pose!=='lift'||i>2);
      if(!reduced){
        const kick=Math.max(0,elapsed-235);
        dx=(draw.faceRight?-1:1)*r.height*.026*Math.sin(Math.min(1,kick/235)*Math.PI);
        dy=r.height*.012*Math.sin(Math.PI*clamp(elapsed/200));
      }
    }else if(injured){
      const reactionPose=reaction[impact.zone];
      if(age>=82&&(review||age<1300||impact.disarm))pose=reactionPose;
      if(impact.ko&&age>=fallAt){
        pose=age<landAt?'drop':'fall';
        if(!reduced){
          const f=clamp((age-fallAt)/(landAt-fallAt));
          dx=[-.07,.115,-.035,.068,-.084,.06][i]*r.height*ease(f);
          // Move down into the ground plane. Never lift the contact edge.
          dy=r.height*.054*f*f;
        }
      }else if(pose===reactionPose){
        // The paintings favor the viewer's left. Keep the clutch on the struck side.
        flip=impact.side>0;
        if(!reduced){
          const amplitude={body:.039,belly:.021,head:.052,leg:.025,arm:.037,hand:.018}[impact.zone];
          dx=-impact.side*r.height*amplitude*Math.sin(Math.PI*clamp((age-82)/340));
        }
      }
    }
    let im=load(pose+i);
    if(!available(im)){im=r.im;pose='rider';flip=false}
    if(!available(im))return;
    const ar=im.naturalWidth/im.naturalHeight;
    const H=pose==='fall'?r.height*[.88,.94,.805,.844,.96,.854][i]/ar:r.height*(scales[pose]?.[i]||1);
    const W=H*ar;
    const x=clamp(r.x+dx,W/2+2,w-W/2-2);
    const down=pose==='fall';
    const base=r.base+(down?r.height*[.09,.084,.066,.092,.081,.077][i]:dy),top=base-H;
    if(down)settledShadow(ctx,im,i,x,base,W,H);
    else {
      shadow(ctx,{...r,im,x,base:r.base,height:H,width:W});
      if(pose==='drop')contact(ctx,x,base-H*.065,W*.58,H*.135,.77);
    }
    ctx.save();ctx.translate(x,top);if(flip)ctx.scale(-1,1);
    if(r.highlighted&&!drawing&&!injured){ctx.shadowColor='#fbd074';ctx.shadowBlur=14}
    const marks=flip?r.shownWear.map(e=>({...e,side:-e.side,point:e.point&&{x:1-e.point.x,y:e.point.y}})):r.shownWear;
    ctx.drawImage(worn(im,pose,i,marks),-W/2,0,W,H);ctx.restore();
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
      const site=point(r,impact.zone,impact.side,impact.point);
      if(!reduced)sparks(ctx,site.x,site.aim,age,true,r.height);
      if(impact.disarm)droppedGun(ctx,r,age,r.weapon,impact.side);
      if(impact.ko&&down&&!reduced){
        const a=age-landAt;
        if(a<570){
          ctx.save();ctx.globalAlpha=.72*(1-a/570);
          for(let j=0;j<9;j++){
            const offset=(j-4)/4;
            mist(ctx,x+W*offset*(.45+a*.00022),base-H*(.135+.00028*a),W*(.065+a*.000087),'#dda46697');
          }
          ctx.restore()
        }
      }
      if(age<1030||review)marker(ctx,impactText(impact),x,Math.max(30,top-11),true);
    }
    if(review){
      const label=r.name.slice(0,16);
      const hp=injured?impact.hpAfter:r.startHp;
      marker(ctx,label+(r.showHp&&Number.isInteger(hp)?' · '+hp+' HP':''),r.x,r.labelY);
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
      this.zone='body';this.side=1;this.point=null;this.history=[];this.review=null;this.key='';
    }
    play(event,callback){
      // A single poll can deliver several shots at the same rider. Stagger
      // the pictures just enough to see each reaction, without moving the game clock.
      let time=performance.now();
      if(event.hit)for(const step of this.history){
        if(step.event.hit&&step.event.targetId===event.targetId)time=Math.max(time,step.time+204);
      }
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
      let targets=this.targets,steps=this.history,visible=this.history;
      if(review){
        // Present each exchange once from the same side of the street on all clients.
        const index=clamp(Math.floor((t-review.steps[0].time)/exchangeMs),0,review.steps.length-1);
        const current=review.steps[index],e=current.event;
        if(!current.announced){current.announced=true;review.caption(e,index)}
        // A slower replay keeps each draw legible without modifying the live clock.
        t=current.time+Math.max(0,t-current.time)*replayRate;
        steps=[current];visible=review.steps.slice(0,index+1);
        targets=[e.shooterId,e.targetId].map(id=>{
          const p=review.players.find(x=>x.id===id);
          if(!p)return null;
          const prior=review.steps.slice(0,index).reverse().find(x=>x.event.targetId===id&&x.event.hit);
          return {...p,alreadyOut:!!prior?.event.ko,showHp:e.hpAfter!=null,startHp:prior?.event.hpAfter??p.startHp,alive:true};
        }).filter(Boolean);
      }
      const list=rects(w,h,this.range,targets);
      if(review)for(const r of list)r.labelY=Math.min(r.base+18,h-34);
      if(review&&list.length===2){
        for(let i=0;i<2;i++){
          const r=list[i],newHeight=Math.min(h*.64,w*.405);
          r.width*=newHeight/r.height;r.height=newHeight;r.x=w*(i?.735:.265);
          r.base=h*(h<320?.754:.789);r.labelY=Math.min(r.base+r.height*.093+18,h-34);r.y=r.base-r.height;r.left=r.x-r.width/2;
        }
      }
      const key=[w,h,this.range,...list.map(r=>r.id+'_'+r.width)].join('|');
      if(!review&&key!==this.key){this.key=key;this.onPositions?.(list)}
      const found=list.find(r=>r.id===this.selected);
      const mark=found?(this.range?found:point(found,this.zone,this.side,this.point)):null;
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
        r.shownWear=wearSoFar(r,visible,t);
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
        if(highlighted&&!hit&&!firing&&!this.shot)crosshair(ctx,this.range?r:point(r,this.zone,this.side,this.point),r.id===this.selected,t);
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
            const e=incoming.event;
            const region=DuelRules.label(e).toUpperCase();
            marker(ctx,region+(e.ko?'  OUT':e.disarm?'  DISARMED':e.damage?'  −'+e.damage+' HP':'  HIT'),w/2,h*.78,true)
          }
        }
      }
    }
    hand(ctx,w,h,t,mark,age,kick){
      if(!this.standby&&!this.shot)return;
      const sheet=load(this.skin);
      if(!available(sheet))return;
      const follow=age<1280 ? ease(age/225)*(1-ease((age-760)/475)) : 0;
      const lift=(follow+(1-follow)*(this.standby?.17+.29*this.progress:.025))*(this.hip?.66:1);
      const aim=mark?mark.x/w:.5;
      const frame=Math.round(clamp((.1+aim*.87)*lift)*8);
      const size=Math.min(w*.915,h*1.16);
      // The muzzle follows the sight line of each Blender pose.
      const [u,v]=(tips[this.skin]||tips.drifter)[frame];
      const variation=((this.shot?.take||0)+(this.avatar||0))%6;
      const sweep=this.reduced?0:Math.sin(follow*Math.PI)*[-.064,.024,-.032,.042,-.081,.055][variation];
      const target=mark?.x??w/2;
      const px=sweep*size+(1-follow)*(w*.86-size*.20)+follow*(this.hip?w*.22+.7*target:target);
      const py=h*(.957-lift*.41)+(mark?follow*(mark.aim-h*.43)*.60:0)-kick*size*.09;
      const bob=this.reduced?0:Math.sin(t*.0023)*1.35;
      ctx.save();ctx.translate(px,py+bob);
      ctx.rotate((1-lift)*.104+kick*.14+sweep*1.8+(this.hip?.145*follow:0));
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
  // Draw the same layered costume in the round report and in the action.
  window.drawWearDetail=(canvas,rider,mark)=>{
    const im=load('rider'+rider.avatar);
    const draw=()=>{
      const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
      const img=worn(im,'rider',rider.avatar,rider.wear);
      ctx.clearRect(0,0,w,h);
      if(!mark){
        const ratio=Math.min(w/im.naturalWidth,h/im.naturalHeight)*.975;
        const W=im.naturalWidth*ratio,H=im.naturalHeight*ratio;
        contact(ctx,w/2,h*.968,W*.54,h*.028,.9);
        ctx.drawImage(img,(w-W)/2,(h-H)/2,W,H);
      }else{
        const [cx,cy]=spot(mark,rider.avatar,'rider');
        const span=({head:.225,body:.272,belly:.246,leg:.23,arm:.204,hand:.185})[mark.zone];
        const k=Math.min(w,h)/(span*im.naturalHeight);
        ctx.drawImage(img,w/2-im.naturalWidth*k*cx,h/2-im.naturalHeight*k*cy,im.naturalWidth*k,im.naturalHeight*k);
      }
    };
    if(available(im))draw();else im.addEventListener('load',draw,{once:true})
  };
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
