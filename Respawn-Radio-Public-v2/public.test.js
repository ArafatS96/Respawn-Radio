import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {EventEmitter} from 'node:events'
import {commands,invite,help} from './commands.js'
import {paths,Rooms} from './rooms.js'
import {createRoom} from './player.js'

const A='123456789012345678',B='987654321098765432'
test('global commands only available inside installed servers',()=>{
  assert.equal(commands.length,23)
  assert.equal(new Set(commands.map(c=>c.name)).size,23)
  assert.ok(help.length<2000)
  for(const c of commands){
    assert.deepEqual(c.contexts,[0])
    assert.deepEqual(c.integration_types,[0])
    assert.ok(c.description.length<=100)
    assert.ok(!c.default_member_permissions)
  }
})
test('shareable invite uses current application ID and no administrator permission',()=>{
  const u=new URL(invite(A))
  assert.equal(u.hostname,'discord.com')
  assert.equal(u.searchParams.get('client_id'),A)
  assert.equal(u.searchParams.get('scope'),'bot applications.commands')
  assert.equal(Number(u.searchParams.get('permissions'))&8,0)
})
test('separate music roots and temporary file cleanup',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'radio-test-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const [a,b]=[A,B].map(id=>paths(id,path.join(root,'cache'),root))
  for(const [id,p] of [[A,a],[B,b]]){
    fs.mkdirSync(path.join(root,id))
    fs.writeFileSync(p.local(id+'.mp3'),'')
    fs.mkdirSync(p.tmp,{recursive:true})
    fs.writeFileSync(path.join(p.tmp,'cache.mp3'),'')
  }
  assert.deepEqual(a.library(),[A+'.mp3'])
  assert.deepEqual(b.library(),[B+'.mp3'])
  assert.throws(()=>a.local('../'+B+'/file.mp3'))
  a.sweep(null)
  assert.ok(!fs.existsSync(a.tmp)&&fs.existsSync(path.join(b.tmp,'cache.mp3')))
})

function setup(){
  const panels={},connections={},downloads=[]
  const discord={ChannelType:{GuildVoice:2,GuildText:0},PermissionFlagsBits:{},MessageFlags:{}}
  const voice={
    AudioPlayerStatus:{Idle:'idle',Playing:'playing'},StreamType:{Raw:'raw'},
    VoiceConnectionStatus:{Ready:'ready',Destroyed:'destroyed',Disconnected:'disconnected'},
    entersState:async()=>{},
    joinVoiceChannel({guildId,channelId}){
      const c=Object.assign(new EventEmitter(),{channelId,state:{status:'ready'},
        subscribe(p){this.player=p},destroy(){this.state.status='destroyed'}})
      connections[guildId]=c
      return c
    },
    createAudioPlayer:()=>Object.assign(new EventEmitter(),{
      play(res){this.res=res},stop(){},pause(){},unpause(){}
    }),
    createAudioResource:()=>({volume:{setVolume(n){this.n=n}},playbackDuration:0})
  }
  const audio={upload:async(a,dir)=>{downloads.push(dir);return dir+'/'+a.name},
    inspect:async(file,name,by)=>({file,name,len:90,by}),
    decode:()=>Object.assign(new EventEmitter(),{kill(){},stdout:{}})}
  const rooms=new Rooms(id=>createRoom(id,{tmp:id,sweep(){},library:()=>[]},discord,voice,audio))
  async function send(id,command,file,channelId=id,button=false){
    const permissionsFor=()=>({has:()=>true})
    const guild={members:{me:{voice:{channelId:id}}}}
    const vc={id:channelId,type:2,guild,permissionsFor,members:[{user:{bot:false}}]}
    const channel={type:0,permissionsFor,async send(body){
      panels[id]=body
      return {id,edit:async b=>{panels[id]=b}}
    }}
    let result
    const reply=async v=>{result=v}
    await rooms.get(id).handle({guild,channel,user:{username:'Listener'},
      member:{voice:{channel:vc,channelId}},applicationId:A,message:{id},
      commandName:command,isButton:()=>button,customId:command,
      options:button?undefined:{getInteger:()=>null,getBoolean:()=>null,getString:()=>null,getAttachment:()=>file?{name:file}:null},
      editReply:reply,followUp:reply
    },button)
    return result
  }
  return {rooms,send,connections,panels,downloads}
}
test('two independent servers can play, queue, skip and stop with no role lookup',async()=>{
  const {rooms,send,connections,panels,downloads}=setup()
  await Promise.all([send(A,'play','one'),send(B,'play','two')])
  assert.deepEqual(downloads.sort(),[A,B].sort())
  assert.equal(connections[A].channelId,A)
  assert.equal(connections[B].channelId,B)
  await Promise.all([send(A,'play','three'),send(B,'play','four')])
  await send(A,'skip',null,A,true)
  assert.equal(panels[A].embeds[0].title,'three')
  assert.equal(panels[B].embeds[0].title,'two')
  assert.match(await send(B,'queue'),/four/)
  await send(A,'stop')
  assert.equal(connections[A].state.status,'destroyed')
  assert.equal(connections[B].state.status,'ready')
  rooms.tick()
  assert.ok(!rooms.rooms.has(A))
  await rooms.stop()
  assert.equal(connections[B].state.status,'destroyed')
})
test('wrong channel blocked, same-channel listener controls playback',async()=>{
  const {send,panels,rooms}=setup()
  await send(A,'play','track')
  assert.match(await send(A,'stop',null,'another channel'),/same voice/)
  await send(A,'toggle',null,A,true)
  assert.match(panels[A].embeds[0].author.name,/PAUSED/)
  await rooms.remove(A)
  assert.equal(rooms.rooms.size,0)
})
test('queue operations serialize per guild and old panel is rejected',async()=>{
  const {send,rooms,panels}=setup()
  await Promise.all([send(A,'play','first'),send(A,'play','second'),send(A,'play','third')])
  assert.match(await send(A,'queue'),/second.*\n.*third/)
  await send(A,'stop')
  assert.match((await send(A,'skip',null,A,true)).content,/Expired/)
  await rooms.stop()
})

import {suggest,select,romanize,folders} from './search.js'
test('Bangla and Banglish search the same track and show matching script',()=>{
 const song='Set/নীল আকাশ.mp3',list=[song,'Set/রাত.flac']
 for(const q of ['nil akash','Neel Akash','nil akas','নীল আকাশ']){
   const out=suggest(list,q)
   assert.equal(out.length,1)
   assert.equal(out[0].name,q.includes('নীল')?'নীল আকাশ':'nil akash')
   assert.deepEqual(select(list,out[0].value),[song])
 }
 assert.equal(romanize('বাংলা গান'),'bangla gan')
 assert.equal(romanize('আমার গান'),'amar gan')
 assert.equal(suggest(['amar gan.mp3'],'আমার গান')[0].name,'আমার গান')
})
test('native scripts, accents and case-insensitive matching',()=>{
 const words=['আকাশ','東京','바다','مرحبا','звезда','ทะเล','音乐','Ελλάδα','संगीत','நிலா','天空','РАНОК']
 const names=words.map(x=>x+'.mp3')
 for(const w of words)assert.deepEqual(select(names,w),[w+'.mp3'])
 assert.deepEqual(select(['Café.mp3'],'CAFE'),['Café.mp3'])
 assert.equal(romanize('दिल की बात'),'dil ki bat')
})
test('aliases preserve original spelling and selected values are scoped',()=>{
 const lib=['Set/চাঁদ__Chaand__Moon.mp3']
 for(const query of ['চাঁদ','Chaand','Moon']){
   const [item]=suggest(lib,query)
   assert.equal(item.name,query)
   assert.deepEqual(select(['Other.mp3'],item.value),[])
   assert.deepEqual(select(lib,item.value),lib)
 }
})
test('duplicate titles, playlist paths, and Discord choice limits',()=>{
 const files=Array.from({length:40},(_,i)=>i+'/বাংলা গান.mp3')
 const results=suggest(files,'bangla')
 assert.equal(results.length,25)
 assert.equal(new Set(results.map(r=>r.name)).size,25)
 assert.equal(new Set(results.map(r=>r.value)).size,25)
 for(const r of results)assert.equal(select(files,r.value).length,1)
 const a=folders(['বাংলা গান/file.mp3'])
 assert.deepEqual(select(a,suggest(a,'bangla',true)[0].value,true),a)
})
