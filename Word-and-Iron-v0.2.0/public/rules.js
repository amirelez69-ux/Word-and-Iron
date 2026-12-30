// The range and the multiplayer service use the same error accounting.
(function (root) {
  'use strict';
  const PER_ERROR = 5, MAX_RISK = 40;
  const risk = errors => Math.min(MAX_RISK, PER_ERROR * errors);
  function resolve(errors, roll) {
    const chance = risk(errors);
    return {chance, hit: chance === 0 || roll(100) >= chance};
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
  const rules={risk, resolve, change, empty, apply, review, PER_ERROR, MAX_RISK};
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  else root.DuelRules = rules;
})(typeof window==='undefined' ? null : window);
