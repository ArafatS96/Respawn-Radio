import fs from 'node:fs'
import path from 'node:path'
import {check} from './deck.js'

export const ext=/\.(mp3|m4a|ogg|opus|wav|flac|aac|webm|oga)$/i
export function paths(id,cache,base='music'){
  check(/^\d{16,22}$/.test(id),'Invalid server.')
  const root=path.resolve(base,id),tmp=path.join(cache,id)
  function library(){
    const files=[]
    function scan(dir,depth){
      for(const e of fs.readdirSync(dir,{withFileTypes:true})){
        const f=path.join(dir,e.name)
        if(e.isDirectory()&&depth<4)scan(f,depth+1)
        if(e.isFile()&&ext.test(f))files.push(path.relative(root,f).split(path.sep).join('/'))
      }
    }
    if(fs.existsSync(root)&&fs.lstatSync(root).isDirectory())scan(root,0)
    return files.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
  }
  function local(name){
    const file=path.resolve(root,name)
    check(file.startsWith(root+path.sep)&&ext.test(file),'Invalid track.')
    return file
  }
  function sweep(deck){
    if(!fs.existsSync(tmp))return
    const keep=new Set(deck?[deck.now,...deck.q,...deck.history].filter(Boolean).map(t=>t.file):[])
    for(const name of fs.readdirSync(tmp)){
      const file=path.join(tmp,name)
      if(!keep.has(file))try{fs.unlinkSync(file)}catch{}
    }
    try{fs.rmdirSync(tmp)}catch{}
  }
  return {tmp,library,local,sweep}
}

// Commands serialize within a server, but never block another server.
export class Rooms {
  rooms=new Map()
  constructor(create){this.create=create}
  get(id){
    if(!this.rooms.has(id))this.rooms.set(id,this.create(id))
    return this.rooms.get(id)
  }
  tick(){
    for(const [id,room] of this.rooms){
      if(room.idle())this.rooms.delete(id)
      else room.tick()
    }
  }
  remove(id){
    const r=this.rooms.get(id)
    if(r){this.rooms.delete(id);return r.dispose()}
  }
  stop(){return Promise.all([...this.rooms.keys()].map(id=>this.remove(id)))}
}
export function checkVoice(vc,active){
  check(vc,'Join a regular voice channel first.')
  check(!active||active.vc.id===vc.id,'Join the same voice channel as the bot.')
}
