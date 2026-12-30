// The range and the multiplayer service use the same error accounting.
(function (root) {
  'use strict';
  const PER_ERROR = 5, MAX_RISK = 40;
  const health=6, legPenalty=15;
  const zones={
    body:{label:'Body',power:2,detail:'2 damage'},
    leg:{label:'Leg',power:2,detail:'2 damage · −15% aim next round'},
    hand:{label:'Hand',power:1,detail:'1 damage · cancels an unfired shot'},
    head:{label:'Head',power:4,detail:'4 damage'}
  };
  const weapons=[
    {id:'drifter',name:'The Drifter',price:0,desc:'Walnut and blued steel. 100% base accuracy on body shots.',odds:{body:100,leg:75,hand:55,head:45},forgive:0},
    {id:'wayfarer',name:'Wayfarer',price:0,desc:'Shorter lines for slower typists. Forgives one typo, with lower odds.',odds:{body:85,leg:65,hand:45,head:35},forgive:1,assist:true},
    {id:'copper',name:'Copperhead',price:45,desc:'Forgives the first two typos on every line. Slightly less precise.',odds:{body:95,leg:70,hand:50,head:40},forgive:2},
    {id:'midnight',name:'Midnight Trail',price:90,desc:'Better leg and hand shots. Good for disarming a rival.',odds:{body:95,leg:90,hand:75,head:45},forgive:0},
    {id:'sunburst',name:'Sunburst',price:160,desc:'Best headshot odds. Forgives one typo per line.',odds:{body:95,leg:75,hand:55,head:65},forgive:1}
  ];
  const gun=id=>weapons.find(w=>w.id===id)||weapons[0];
  function zoneAt(x,y){
    if(y<.186)return 'head';
    if(y>=.405&&y<=.585&&(x<.245||x>.755))return 'hand';
    return y>=.545?'leg':'body';
  }
  const risk=(errors,weapon)=>Math.min(MAX_RISK, PER_ERROR * Math.max(0,errors-gun(weapon).forgive));
  function odds(zone,weapon,errors=0,shaken=false){
    return Math.max(5,(gun(weapon).odds[zone]??100)-risk(errors,weapon)-(shaken?legPenalty:0));
  }
  function resolve(errors,roll,zone='body',weapon='drifter',shaken=false){
    const chance=100-odds(zone,weapon,errors,shaken);
    return {chance,hit:chance===0||roll(100)>=chance};
  }
  // Shorter, complete sentences paired with the regular prompts by index.
  const shortLines=['A desert wind blows.','A rider crossed town.','The trail bends west.','A train left at dusk.',
    'Dust fills the room.','Watch the horizon.','A tired horse rests.','Gold cannot buy peace.',
    'The stars shine down.','A quiet town waits.','The sun will rise.','The noon bell rang.',
    'A promise has value.','The frontier remembers.','Rain fell at night.','A stranger appeared.',
    'Luck favors patience.','We left at dawn.','Shadows fade at dawn.','The dusty road waits.',
    'The river runs deep.','A canyon wind blows.','Every outlaw has a tale.','A steady heart endures.'];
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
  const rules={health,legPenalty,zones,weapons,gun,zoneAt,odds,shortLines,risk, resolve, change, empty, apply, review, PER_ERROR, MAX_RISK};
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  else root.DuelRules = rules;
})(typeof window==='undefined' ? null : window);
