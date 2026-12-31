import {generateDependencyReport,createAudioResource,StreamType} from '@discordjs/voice'
import {Client} from 'discord.js'
import {execFileSync} from 'node:child_process'
import ff from 'ffmpeg-static'
import fs from 'node:fs'
import {inspect,decode,tmp} from './audio.js'
console.log(generateDependencyReport())
try{
 const f=tmp+'/silent.wav'
 execFileSync(ff,['-v','error','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','1',f])
 const track=await inspect(f,'silent.wav','Test')
 const p=decode(track,0,'Flat')
 const resource=createAudioResource(p.stdout,{inputType:StreamType.Raw,inlineVolume:true})
 let packets=0
 for await(const chunk of resource.playStream)packets++
 if(!packets||!Client)throw Error('No Opus packets')
 console.log('PASS • FFmpeg → PCM → Opus · '+packets+' packets. Discord login not tested.')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
