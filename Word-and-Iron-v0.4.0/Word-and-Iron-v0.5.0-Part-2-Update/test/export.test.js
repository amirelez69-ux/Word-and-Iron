'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const root=path.join(__dirname,'..');
test('offline game includes matching images, playable audio sources and all game scripts',t=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wi-export-'));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  const target=path.join(temp,'range.html');
  execFileSync(process.execPath,[path.join(root,'scripts/offline.js'),target]);
  const html=fs.readFileSync(target,'utf8');
  assert(!html.includes('<script src=')&&!html.includes('<link rel="stylesheet"'));
  const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
  assert.equal(scripts.length,5);
  for(const s of scripts)new vm.Script(s);
  const c={window:{}};vm.runInNewContext(scripts[0],c);
  vm.runInNewContext(scripts[1],c);assert.equal(c.window.FrontierLines.pools.normal.length,120);
  const {WI_MUSIC,WI_ASSETS,WI_OFFLINE,DuelRules}=c.window;
  assert(WI_OFFLINE);assert.deepEqual(Object.keys(WI_MUSIC),['embers','iron','saloon']);
  for(const [key,uri] of Object.entries(WI_MUSIC)){
    assert(uri.startsWith('data:audio/mpeg;base64,'));
    assert(Buffer.from(uri.split(',')[1],'base64').equals(fs.readFileSync(path.join(root,'public/music',key+'.mp3'))));
  }
  for(const pose of ['rider','ready','lift','fire','aim2','hip','head','chest','belly','arm','hand','leg','drop','fall'])
    for(let i=0;i<6;i++)assert(WI_ASSETS[pose+i].startsWith('data:image/webp;base64,'));
  for(const gun of DuelRules.weapons)assert(WI_ASSETS[gun.id]&&WI_ASSETS[gun.id+'-shop']);
});
