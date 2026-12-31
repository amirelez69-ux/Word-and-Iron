'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..','public');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const version=require('../package.json').version;
const out=process.argv[2]||('Word-and-Iron-Practice-v'+version+'.html');
const art={};
for(const file of fs.readdirSync(path.join(root,'art')).sort()){
  if(file.endsWith('.webp'))art[file.slice(0,-5)]='data:image/webp;base64,'+fs.readFileSync(path.join(root,'art',file)).toString('base64');
}
const music={};
for(const file of fs.readdirSync(path.join(root,'music')).sort()){
  if(file.endsWith('.mp3'))music[file.slice(0,-4)]='data:audio/mpeg;base64,'+fs.readFileSync(path.join(root,'music',file)).toString('base64');
}
const scripts=['rules.js','lines.js','jukebox.js','scene.js','game.js'];
let doc=read('index.html').replace('<link rel="stylesheet" href="./styles.css">',()=>'<style>\n'+read('styles.css')+'\n</style>');
doc=doc.replace('Multiplayer standoff <span>','Play with friends <span>');
for(const file of scripts){
  const js=read(file);
  if(/<\/script/i.test(js))throw Error('Unexpected closing script tag');
  const init=file==='rules.js'?'window.WI_OFFLINE=true;window.WI_MUSIC='+JSON.stringify(music)+';window.WI_ASSETS='+JSON.stringify(art)+';\n':'';
  doc=doc.replace('<script src="./'+file+'"></script>',()=>'<script>\n'+init+js+'\n</script>');
}
if(/<script src=|<link rel="stylesheet"/.test(doc))throw Error('External code remains in standalone file.');
fs.writeFileSync(out,doc,{flag:'wx'});console.log('Created '+out+' with '+Object.keys(art).length+' embedded assets.');
