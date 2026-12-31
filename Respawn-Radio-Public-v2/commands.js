export const mixes={Flat:'anull',Bass:'bass=g=5,alimiter=limit=0.95',Vocal:'equalizer=f=2400:t=q:w=1:g=4,alimiter=limit=0.95',Night:'acompressor=threshold=0.1:ratio=4:makeup=1.5'}
const integer=(name,min_value=1,max_value=100,required=true)=>({name,description:name,type:4,min_value,max_value,required})
const choice=(name,arr)=>({name,description:name,type:3,required:true,choices:arr.map(value=>({name:value,value}))})
const search=name=>({type:3,name,description:'Search your library by title in any script, including Banglish',autocomplete:true})
const opts={
 play:[search('song'),{name:'file',type:11,description:'Upload audio'},{name:'next',type:5,description:'Add to front'}],
 playlist:[{...search('folder'),required:true}],volume:[integer('percent',0)],seek:[integer('seconds',0,14400)],loop:[choice('mode',['Off','Track','Queue'])],mix:[choice('preset',Object.keys(mixes))],
 remove:[integer('position')],move:[integer('from'),integer('to')],jump:[integer('position')],queue:[integer('page',1,10,false)],library:[integer('page',1,10000,false)]
}
const descriptions={play:'Play a file or library song',playlist:'Queue a whole music folder',library:'Browse server music',volume:'Set volume from 0 to 100',seek:'Go to a timestamp in seconds',loop:'Repeat one track or the queue',mix:'Choose a sound preset',remove:'Remove a queued track',move:'Reorder the queue',jump:'Skip to queue position',queue:'Show upcoming tracks',pause:'Pause playback',resume:'Continue playback',skip:'Play next',previous:'Play previous',shuffle:'Shuffle upcoming tracks',restart:'Replay current track',clear:'Clear upcoming tracks',stop:'End session and disconnect',history:'Show recently played',now:'Bring player here',help:'Show command guide'}
export const legacy={...descriptions}
descriptions.invite='Get a link to add Respawn Radio to another server'
export const commands=Object.entries(descriptions).map(([name,description])=>({
  type:1,name,description,options:opts[name]||[],integration_types:[0],contexts:[0]
}))
export function invite(id){
 return 'https://discord.com/oauth2/authorize?'+new URLSearchParams({
  client_id:id,scope:'bot applications.commands',permissions:String(1024+2048+16384+65536+1048576+2097152),integration_type:'0'
 })
}
export const help='**Respawn Radio**\nJoin voice, then choose **/play → file**. Everyone in that voice channel can control playback.\n\n'+Object.entries(descriptions).map(([k,v])=>'\u0060/'+k+'\u0060  '+v).join('\n')

