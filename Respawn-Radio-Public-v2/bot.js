import {suggest,folders} from './search.js'
import * as discord from 'discord.js'
import * as voice from '@discordjs/voice'
import * as audio from './audio.js'
import {Rooms,paths} from './rooms.js'
import {createRoom} from './player.js'
import {commands,invite,legacy} from './commands.js'
import fs from 'node:fs'

const {Client,GatewayIntentBits:I,MessageFlags,Routes}=discord
if(!process.env.DISCORD_TOKEN)throw Error('Set DISCORD_TOKEN in .env or your host environment.')
const client=new Client({
  intents:[I.Guilds,I.GuildVoiceStates],
  allowedMentions:{parse:[]}
})
const rooms=new Rooms(id=>createRoom(id,paths(id,audio.tmp),discord,voice,audio))
let stopping=false
const migrating=new Set()

// On the first invocation of an old guild command, remove only matching v1 copies.
async function migrate(id){
  if(!id||migrating.has(id))return
  migrating.add(id)
  try{
    const route=Routes.applicationGuildCommands(client.user.id,id)
    const old=await client.rest.get(route)
    for(const c of old){
      if(c.type===1&&Object.hasOwn(legacy,c.name)&&legacy[c.name]===c.description){
        await client.rest.delete(Routes.applicationGuildCommand(client.user.id,id,c.id))
      }
    }
  }catch(e){console.warn('Legacy command cleanup skipped',e.code)}
  finally{migrating.delete(id)}
}
client.once('clientReady',async()=>{
  try{
    await client.rest.put(Routes.applicationCommands(client.user.id),{body:commands})
    client.user.setActivity('/play | Respawn Radio',{type:2})
    console.log('Respawn Radio ready · '+commands.length+' global commands')
    console.log('Invite link: '+invite(client.user.id))
  }catch(e){
    console.error('Global command setup failed',e.code)
    process.exitCode=1
    await client.destroy()
  }
})
client.on('interactionCreate',async i=>{
  if(stopping||!i.inCachedGuild())return
  try{
    if(i.isAutocomplete()){
      const names=paths(i.guildId,audio.tmp).library()
      const folder=i.commandName==='playlist'
      return await i.respond(suggest(folder?folders(names):names,i.options.getFocused(),folder))
    }
    if(!i.isButton()&&!i.isChatInputCommand())return
    const silent=i.isButton()&&i.customId!=='queue'
    if(silent)await i.deferUpdate()
    else await i.deferReply({flags:MessageFlags.Ephemeral})
    if(stopping||!client.guilds.cache.has(i.guildId))return
    if(i.isChatInputCommand()&&i.commandGuildId===i.guildId)void migrate(i.guildId)
    await rooms.get(i.guildId).handle(i,silent)
  }catch(e){console.warn('Interaction failed',e.code)}
})
client.on('guildDelete',g=>void rooms.remove(g.id))
setInterval(()=>rooms.tick(),10000).unref()
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,async()=>{
  if(stopping)return
  stopping=true
  await rooms.stop()
  await client.destroy()
  fs.rmSync(audio.tmp,{recursive:true,force:true,maxRetries:3})
})
client.login(process.env.DISCORD_TOKEN).catch(()=>{
  console.error('Login failed. Check DISCORD_TOKEN and internet access.')
  process.exitCode=1
})
