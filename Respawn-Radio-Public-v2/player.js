import {select,folderOf,folders,displayName} from './search.js'
import {Deck,check,panel,listing,clean,time} from './deck.js'
import {checkVoice} from './rooms.js'
import {help,invite} from './commands.js'

export function createRoom(id,files,discord,voice,audio){
  const {ChannelType,PermissionFlagsBits:P,MessageFlags}=discord
  const {joinVoiceChannel,createAudioPlayer,createAudioResource,StreamType,AudioPlayerStatus:A,VoiceConnectionStatus:V,entersState}=voice
  const {inspect,decode,upload}=audio
  const {library,local}=files
  let s,chain=Promise.resolve(),pending=0,disposed=false
  function run(f){
   pending++
   chain=chain.then(f).catch(e=>console.error('Room action',e.name,e.code)).finally(()=>{pending--})
   return chain
  }

  const position=()=>s.offset+(s.res?.playbackDuration||0)/1000
  const sweep=()=>files.sweep(s)
  async function render(){
   if(!s?.now)return
   const body=panel(s,position())
   if(s.msg)try{await s.msg.edit(body);return}catch(e){if(e.code!==10008)throw e}
   s.msg=await s.channel.send(body)
  }
  async function close(reason){
   const d=s;if(!d)return
   s=null;d.proc?.kill();d.player.stop(true)
   if(d.conn.state.status!==V.Destroyed)d.conn.destroy()
   if(d.msg)await d.msg.edit({embeds:[{color:0x596377,title:'◈  RESPAWN RADIO',description:reason+'  ·  Use `/play` to start again.'}],components:[]}).catch(()=>{})
   sweep()
  }
  async function advance(why){
   if(!s)return
   s.next(why)
   if(!s.now)return close(why==='error'?'Playback failed':'Queue finished')
   await start()
  }
  async function start(offset=0,paused=false){
   const d=s,t=d.now;d.hold=0
   d.proc?.kill()
   d.offset=offset;d.paused=paused
   const proc=d.proc=decode(t,offset,d.fx)
   const res=d.res=createAudioResource(proc.stdout,{inputType:StreamType.Raw,inlineVolume:true})
   res.volume.setVolume(d.vol/100)
   proc.on('error',()=>{res.failed=true;proc.stdout.destroy()})
   proc.on('exit',code=>{if(code)res.failed=true})
   d.player.play(res)
   sweep()
   await render()
  }
  async function connect(vc,channel){
   const conn=joinVoiceChannel({guildId:id,channelId:vc.id,adapterCreator:vc.guild.voiceAdapterCreator,selfDeaf:true})
   const player=createAudioPlayer()
   const d=s=Object.assign(new Deck(),{conn,player,vc,channel})
   conn.on('error',()=>console.warn('Voice connection error'))
   conn.on(V.Disconnected,()=>entersState(conn,V.Ready,15000).catch(()=>run(()=>s===d&&close('Connection lost'))))
   player.on('error',e=>{e.resource.failed=true})
   player.on('stateChange',(old,state)=>{
     if(state.status===A.Playing&&d.paused)player.pause()
     if(state.status===A.Idle&&old.resource)run(async()=>{
       if(s!==d||old.resource!==d.res)return
       const bad=old.resource.failed||!old.resource.playbackDuration||(!d.paused&&position()+3<d.now.len)
       if(bad)await d.channel.send('Could not finish **'+d.now.name+'**. Skipping.').catch(()=>{})
       await advance(bad?'error':'end')
     })
   })
   conn.subscribe(player)
   try{await entersState(conn,V.Ready,20000)}catch{await close('Connection failed');check(false,'Voice unavailable. Check Connect, Speak and outbound UDP.')}
  }
  async function action(i){
   const btn=i.isButton(),cmd=btn?i.customId:i.commandName,o=btn?undefined:i.options
   const num=k=>o?.getInteger(k),str=k=>o?.getString(k),page=num('page')||1
   if(cmd==='help')return help
   if(cmd==='invite')return invite(i.applicationId)
   if(cmd==='library')return '**Music library · '+page+'**\n'+(library().slice((page-1)*10,page*10).map(clean).join('\n')||'No tracks here. Try /play file.')
   if(btn)check(s?.msg?.id===i.message.id,'Expired controls. Use /now.')
   const vc=i.member.voice.channel
   checkVoice(vc?.type===ChannelType.GuildVoice?vc:null,s)
   if(cmd==='queue'||cmd==='history'){
     check(s,'No active session.')
     return '**'+cmd.toUpperCase()+'**\n'+listing(cmd==='queue'?s.q:s.history,page)
   }
   if(['play','playlist','now'].includes(cmd)){
     check(i.channel.type===ChannelType.GuildText&&i.channel.permissionsFor(i.guild.members.me).has([P.SendMessages,P.EmbedLinks,P.ViewChannel]),'Use a text channel with Send Messages and Embed Links enabled.')
   }
   if(cmd==='play'||cmd==='playlist'){
     check(vc.permissionsFor(i.guild.members.me).has([P.Connect,P.Speak,P.ViewChannel]),'Allow Connect and Speak.')
     check((s?.q.length||0)<100,'Queue full.')
     const by=clean(i.user.username),a=o.getAttachment('file'),query=str('song'),items=[]
     if(cmd==='play')check(Boolean(a)!==Boolean(query),'Choose one file or one song.')
     if(a)items.push(await inspect(await upload(a,files.tmp),a.name,by))
     else{
       const names=library()
       let chosen=[]
       if(query){
         chosen=select(names,query)
         check(chosen.length===1,'Select one match from autocomplete or upload a file.')
        }else{
           const matches=select(folders(names),str('folder'),true)
           check(matches.length===1,'Select a folder from the suggestions.')
           chosen=names.filter(n=>folderOf(n)===matches[0])
         }
       check(chosen.length>0&&chosen.length<=100-(s?.q.length||0),'Folder empty or queue limit exceeded.')
       for(const n of chosen){
         if(disposed)throw Error('Session ended')
         const item=await inspect(local(n),n,by)
         item.name=clean(displayName(n))
         items.push(item)
       }
     }
     check(i.member.voice.channelId===vc.id,'Voice channel changed. Retry.')
     check(!disposed,'Session ended.')
     if(!s)await connect(vc,i.channel)
     if(disposed||i.member.voice.channelId!==vc.id){
       if(!s.now)await close('Voice channel changed')
       check(false,'Voice channel changed. Retry.')
     }
     s.add(items,o.getBoolean('next')===true)
     if(!s.now)await advance('play');else await render()
     return 'Added **'+(items.length===1?items[0].name:items.length+' tracks')+'**.'
   }
   check(s?.now,'Nothing playing. Use /play.')
   const d=s
   switch(cmd){
   case 'now':
     await d.msg?.delete().catch(()=>{});d.msg=null;d.channel=i.channel;break
   case 'stop':await close('Session ended');return 'Disconnected.'
   case 'jump':check(d.q[num('position')-1],'Invalid position.');d.q.splice(0,num('position')-1)
   case 'skip':await advance('skip');return 'Skipped.'
   case 'previous':case 'back':d.back();await start();return 'Previous track.'
   case 'toggle':case 'pause':case 'resume':
     d.paused=cmd==='toggle'?!d.paused:cmd==='pause'
     if(d.paused)d.player.pause();else d.player.unpause()
     break
   case 'loop':d.loop=str('mode')||({Off:'Track',Track:'Queue',Queue:'Off'})[d.loop];break
   case 'shuffle':d.shuffle();break
   case 'clear':d.q=[];break
   case 'remove':d.move(num('position'));break
   case 'move':d.move(num('from'),num('to'));break
   case 'volume':
     d.vol=num('percent')
     d.res.volume.setVolume(d.vol/100);break
   case 'mix':case 'restart':case 'seek':{

     const dest=cmd==='restart'?0:num('seconds')??position()
     check(dest<d.now.len,'Past the end. Use Skip.')
     if(cmd==='mix')d.fx=str('preset')
     await start(dest,d.paused);return 'Position '+time(dest)+' · '+d.fx
   }
   default:return 'Unknown control.'
   }
   sweep();await render();return 'Player updated.'
  }
  function tick(){
   if(!s||pending||disposed)return
   run(async()=>{
     if(!s)return
     if(s.vc.guild.members.me.voice.channelId!==s.vc.id)return close('Voice channel changed')
     if(s.vc.members.some(m=>!m.user.bot))s.empty=0
     else if((s.empty=(s.empty||0)+1)>=7)return close('Room empty')
     if(s.paused){if((s.hold=(s.hold||0)+1)>=90)return close('Pause timeout')}
     else {s.hold=0;await render()}
   })
  }
  function handle(i,silent){
   if(pending>=8||disposed){
     const content='Player busy. Try again shortly.'
     return silent?i.followUp({content,flags:MessageFlags.Ephemeral}):i.editReply(content)
   }
   return run(async()=>{
     try{
       check(!disposed,'Session ended.')
       const msg=await action(i)
       if(!silent)await i.editReply(msg)
     }catch(e){
       const content=e.friendly?e.message:'Action failed. Check the audio file, bot permissions and connection.'
       if(!e.friendly)console.error(e.name,e.code)
       if(silent)await i.followUp({content,flags:MessageFlags.Ephemeral})
       else await i.editReply(content)
     }finally{sweep()}
   })
  }
  return {tick,handle,idle:()=>!pending&&!s,dispose:()=>{
   disposed=true
   return run(()=>close('Offline'))
  }}
}
