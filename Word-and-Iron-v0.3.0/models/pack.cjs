// Optional art-pipeline tool. Run with sharp installed in your artwork workspace.
const sharp=require('sharp'),path=require('node:path'),fs=require('node:fs');
const dir=path.join(__dirname,'..','public','art');
async function main(){
  for(const style of ['drifter','wayfarer','midnight','copper','sunburst']){
    if(!fs.existsSync(style+'-8.png'))continue;
    const files=Array.from({length:9},(_,i)=>({input:style+'-'+i+'.png',left:i%3*720,top:Math.floor(i/3)*720}));
    await sharp({create:{width:2160,height:2160,channels:4,background:'#0000'}}).composite(files)
      .webp({quality:89,alphaQuality:90}).toFile(path.join(dir,style+'.webp'));
    await sharp(style+'-shop.png').webp({quality:91}).toFile(path.join(dir,style+'-shop.webp'));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
