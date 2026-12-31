// The range and the multiplayer service use the same error accounting.
(function (root) {
  'use strict';
  const PER_ERROR = 5, MAX_RISK = 40;
  const health=6, legPenalty=15;
  const zones={
    body:{label:'Chest',power:2,loss:5,short:'2 HP · −5',detail:'2 damage · −5 aim next draw'},
    belly:{label:'Abdomen',power:2,loss:10,short:'2 HP · −10',detail:'2 damage · −10 aim next draw'},
    arm:{label:'Arm',power:1,short:'1 HP · hip fire',detail:'1 damage · hip fire next draw'},
    leg:{label:'Leg',power:2,loss:legPenalty,short:'2 HP · −15',detail:'2 damage · −15 aim next draw'},
    hand:{label:'Hand',power:1,loss:5,short:'1 HP · disarm',detail:'1 damage · disarm or −5 if fired'},
    head:{label:'Head',power:4,loss:10,short:'4 HP · −10',detail:'4 damage · −10 aim next draw'}
  };
  const weapons=[
    {id:'drifter',name:'The Drifter',price:0,desc:'Walnut and blued steel. 100% base accuracy on chest shots.',odds:{body:100,belly:95,arm:65,leg:75,hand:55,head:45},forgive:0},
    {id:'wayfarer',name:'Wayfarer',price:0,desc:'Shorter lines for slower typists. Forgives one typo, with lower odds.',odds:{body:85,belly:80,arm:55,leg:65,hand:45,head:35},forgive:1,assist:true},
    {id:'copper',name:'Copperhead',price:45,desc:'Forgives the first two typos on every line. Slightly less precise.',odds:{body:95,belly:90,arm:60,leg:70,hand:50,head:40},forgive:2},
    {id:'midnight',name:'Midnight Trail',price:90,desc:'Better leg and hand shots. Good for disarming a rival.',odds:{body:95,belly:90,arm:80,leg:90,hand:75,head:45},forgive:0},
    {id:'sunburst',name:'Sunburst',price:160,desc:'Best headshot odds. Forgives one typo per line.',odds:{body:95,belly:90,arm:65,leg:75,hand:55,head:65},forgive:1}
  ];
  const gun=id=>weapons.find(w=>w.id===id)||weapons[0];
  // The normalized bounds of each standing rider, from the shooter's viewpoint.
  // Columns are face center, left/right palms, and left/right legs at belt, knee and boot.
  const anatomy=[
    [.515,.074,.930,.335,.685,.252,.754,.177,.797],
    [.515,.068,.94,.335,.676,.242,.753,.182,.81],
    [.495,.078,.945,.329,.652,.239,.719,.153,.810],
    [.512,.079,.948,.35,.684,.285,.734,.188,.802],
    [.511,.145,.884,.367,.653,.302,.697,.242,.749],
    [.478,.098,.878,.332,.632,.267,.68,.21,.745]
  ];
  // Sleeve centerlines at the shoulder, elbow and cuff, in the standing artwork.
  const sleeves=[
    [.25,.77,.19,.827,.094,.902],
    [.256,.764,.219,.80,.092,.905],
    [.231,.787,.174,.835,.078,.914],
    [.26,.761,.192,.815,.10,.906],
    [.318,.715,.268,.755,.175,.838],
    [.241,.731,.195,.78,.112,.86]
  ];
  function sleeve(i,y,right){
    const s=sleeves[i]||sleeves[0],k=right?1:0;
    return y<.31?mix(s[k],s[k+2],(y-.21)/.1):mix(s[k+2],s[k+4],(y-.31)/.14);
  }
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const mix=(a,b,t)=>a+(b-a)*clamp(t,0,1);
  function zoneAt(x,y,i=0){
    const a=anatomy[i]||anatomy[0],center=a[0];
    if(y<.163 || (y<.18&&Math.abs(x-center)<.16))return 'head';
    const left=x<center;
    const wrist=a[left?1:2];
    // Sleeves slope away from the torso. Narrow the hit band at the waist.
    const edge=y<.462?sleeve(i,y,!left)+(left?1:-1)*mix(.098,.075,(y-.2)/.25):
      wrist+(left?1:-1)*(i===4?.088:.137);
    if(y<.574&&(left?x<edge:x>edge))return y>=.462?'hand':'arm';
    return y>=.54?'leg':y>=.368?'belly':'body';
  }
  function locate(zone,side,i=0,u,v){
    const a=anatomy[i]||anatomy[0],mid=a[0],right=side===1;
    const wrist=a[right?2:1];
    let x,y;
    // Preserve the point of contact. Snap padded clicks, hat edges and coat
    // tails onto the corresponding anatomy so marks stay on the figure.
    switch(zone){
      case 'head':
        y=clamp(v??.111,.085,.139);
        x=clamp(u??mid+.05*side,mid-.069,mid+.069);break;
      case 'arm': {
        y=clamp(v??.303,.21,.451);
        const center=sleeve(i,y,right),span=mix(i===4?.035:.046,.024,(y-.31)/.12);
        x=clamp(u??center,center-span,center+span);break;
      }
      case 'hand':
        x=clamp(u??wrist,wrist-.016,wrist+.016);y=clamp(v??.508,.492,.52);break;
      case 'leg': {
        y=clamp(v??.682,.552,.947);
        const n=right?4:3;
        const center=y<.71?mix(a[n],a[n+2],(y-.54)/.17):mix(a[n+2],a[n+4],(y-.71)/.24);
        const span=mix(.072,i===4?.034:.043,(y-.69)/.19);
        x=clamp(u??center,center-span,center+span);break;
      }
      default:
        y=zone==='belly'?clamp(v??.423,.37,.512):clamp(v??.302,.188,.366);
        x=clamp(u??.5,mid-.149,mid+.149);
    }
    return {zone,side,point:{x,y}};
  }
  function aimAt(x,y,i=0){
    const zone=zoneAt(x,y,i);
    return locate(zone,x<(zone==='head'?(anatomy[i]||anatomy[0])[0]:.5)?-1:1,i,x,y);
  }
  function label(e){
    const part=zones[e.zone].label;
    return ['arm','hand','leg'].includes(e.zone)?part+' · '+(e.side<0?'left':'right'):part;
  }
  // A rider can have one restricted draw and one accuracy loss. Keep the largest loss.
  function injury(prev,zone,disarmed){
    if(zone==='hand'&&disarmed)return prev;
    const loss=zones[zone].loss||0;
    return {hip:zone==='arm'||!!prev?.hip,loss:Math.max(loss,prev?.loss||0),
      source:loss>(prev?.loss||0)?zone:prev?.source||zone};
  }
  function allowed(zone,injury){
    return !injury?.hip || ['body','belly','leg'].includes(zone);
  }
  function effect(injury){
    if(!injury)return '';
    const parts=[];
    if(injury.hip)parts.push('Arm hit · hip fire only');
    if(injury.loss)parts.push(zones[injury.source].label+' hit · −'+injury.loss+' aim');
    return parts.join(' / ');
  }
  const risk=(errors,weapon)=>Math.min(MAX_RISK, PER_ERROR * Math.max(0,errors-gun(weapon).forgive));
  function odds(zone,weapon,errors=0,shaken=false){
    return Math.max(5,(gun(weapon).odds[zone]??100)-risk(errors,weapon)-(shaken===true?legPenalty:shaken?.loss||0));
  }
  function resolve(errors,roll,zone='body',weapon='drifter',shaken=false){
    const chance=100-odds(zone,weapon,errors,shaken);
    return {chance,hit:chance===0||roll(100)>=chance};
  }
  // A hit adds one visual mark. A new array leaves earlier snapshots intact.
  function addWear(wear,e){
    return e.hit ? [...wear,{zone:e.zone,side:e.side,point:e.point,take:e.take}].slice(-8) : wear;
  }
  // [offset, characters removed, inserted text]. Count inserts and replacements once.
  function change(old, value) {
    let left = 0, right = 0;
    while (left < old.length && left < value.length && old[left] === value[left]) left++;
    while (right < old.length - left && right < value.length - left &&
      old[old.length-right-1] === value[value.length-right-1]) right++;
    return [left, old.length-left-right, value.slice(left, value.length-right)];
  }
  function empty() { return {text:'', attempts:0, errors:0}; }
  function apply(record, phrase, edit) {
    if (!Array.isArray(edit) || edit.length !== 3) throw Error('Invalid edit');
    const [at, remove, add] = edit;
    if (!Number.isSafeInteger(at) || !Number.isSafeInteger(remove) ||
        at < 0 || remove < 0 || at + remove > record.text.length ||
        typeof add !== 'string' || record.text.length - remove + add.length > phrase.length)
      throw Error('Invalid edit');
    let errors = record.errors;
    for (let i=0; i<add.length; i++) if (add[i] !== phrase[at+i]) errors++;
    return {text:record.text.slice(0,at) + add + record.text.slice(at+remove),
      attempts:record.attempts + add.length, errors};
  }
  function review(phrase, edits) {
    if (!Array.isArray(edits) || !edits.length || edits.length>1200) throw Error('Invalid entry');
    let r = empty();
    for (const edit of edits) {
      if (r.text === phrase) throw Error('Already complete');
      r = apply(r,phrase,edit);
    }
    if (r.text !== phrase) throw Error('Incomplete');
    return r;
  }
  const rules={health,legPenalty,zones,weapons,gun,zoneAt,locate,aimAt,label,injury,allowed,effect,odds,addWear,risk, resolve, change, empty, apply, review, PER_ERROR, MAX_RISK};
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  else root.DuelRules = rules;
})(typeof window==='undefined' ? null : window);
