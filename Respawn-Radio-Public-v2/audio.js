import ff from 'ffmpeg-static'
import {spawn,execFile} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {check,clean} from './deck.js'
import {mixes} from './commands.js'
export {mixes}
import {ext} from './rooms.js'
export const tmp=fs.mkdtempSync('cache-'+process.pid+'-')
export async function upload(a,dir){
  const u=new URL(a.url),max=30*1024**2
  check(ext.test(a.name)&&a.size<=max&&u.origin==='https://cdn.discordapp.com'&&u.pathname.startsWith('/attachments/'),'Use an audio attachment up to 30 MB.')
  fs.mkdirSync(dir,{recursive:true})
  const occupied=fs.readdirSync(dir).reduce((n,file)=>n+fs.statSync(path.join(dir,file)).size,0)
  check(occupied+a.size<=180*1024**2,'Upload storage full for this server. Clear the queue or end the session.')
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(45000)})
  check(r.ok,'Upload expired. Try again.')
  const file=path.join(dir,randomUUID()+path.extname(a.name))
  const handle=await fs.promises.open(file,'wx')
  let size=0
  try{
    for await(const bytes of r.body){
      size+=bytes.length
      check(size<=a.size&&size<=max,'File too large.')
      await handle.writeFile(bytes)
    }
    check(size===a.size,'Incomplete upload.')
  }finally{await handle.close()}
  return file
}
const input=f=>['-nostdin','-hide_banner','-protocol_whitelist','file','-f',({m4a:'mov',opus:'ogg',oga:'ogg',webm:'matroska'})[path.extname(f).slice(1).toLowerCase()]||path.extname(f).slice(1).toLowerCase(),'-i',f]
export async function inspect(file,name,by){
  const info=await new Promise(resolve=>execFile(ff,input(file),{windowsHide:true,timeout:8000},(_,out,err)=>resolve(err||'')))
  const m=info.match(/Duration: (\d+):(\d+):([\d.]+)/)
  const len=m&&(+m[1]*3600 + +m[2]*60 + +m[3])
  check(len>0&&len<=14400&&info.includes('Audio:'),'Unreadable audio or duration outside 0–4 hours. Try MP3.')
  return {file,name:clean(path.parse(name).name),by,len}
}
export function decode(t,offset,fx){
  return spawn(ff,['-ss',String(offset),...input(t.file),'-map','0:a:0','-vn','-af',mixes[fx],'-ar','48000','-ac','2','-f','s16le','pipe:1'],{windowsHide:true,stdio:['ignore','pipe','ignore']})
}


