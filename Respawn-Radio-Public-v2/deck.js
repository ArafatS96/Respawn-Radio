export function check(ok,msg){if(!ok)throw Object.assign(new Error(msg),{friendly:true})}
export class Deck {
  q=[]; history=[]; now=null; loop='Off'; vol=75; paused=false; fx='Flat'
  add(items,first=false){
    check(items.length && this.q.length+items.length<=100,'Queue limit is 100. Check your selection.')
    if(first)this.q.unshift(...items);else this.q.push(...items)
  }
  next(reason='skip'){
    const t=this.now
    if(t && reason==='end' && this.loop==='Track')return t
    if(t && reason!=='error'){
      this.history.unshift(t); this.history.length=Math.min(this.history.length,20)
      if(reason==='end' && this.loop==='Queue')this.q.push(t)
    }
    return this.now=this.q.shift()??null
  }
  back(){
    check(this.history.length,'No previous track.')
    if(this.now)this.add([this.now],true)
    return this.now=this.history.shift()
  }
  move(from,to){
    check(this.q[from-1] && (!to||this.q[to-1]),'Check the queue position.')
    const [t]=this.q.splice(from-1,1)
    if(to)this.q.splice(to-1,0,t)
  }
  shuffle(){
    for(let i=this.q.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[this.q[i],this.q[j]]=[this.q[j],this.q[i]]
    }
  }
}
export const time=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
export const clean=s=>s.replace(/[\x00-\x1f*_~|<>@#\x60\\[\]]/g,' ').trim().slice(0,78)||'Untitled'
const row=(...buttons)=>({type:1,components:buttons.map(([custom_id,label,style=2,disabled=false])=>({type:2,custom_id,label,style,disabled}))})
export function panel(d,pos){
  const t=d.now,p=d.paused,n=d.q[0],k=Math.min(17,Math.floor(pos/t.len*18))
  const bar='━'.repeat(k)+'●'+'─'.repeat(17-k)
  return {allowedMentions:{parse:[]},embeds:[{
    color:p?0xffbc54:0x38e8bf,author:{name:'◈  RESPAWN RADIO    /    '+(p?'PAUSED':'NOW PLAYING')},
    title:t.name,description:'`'+time(pos)+'  '+bar+'  '+time(t.len)+'`\n\n**Up next**   '+(d.loop==='Track'?t.name:n?.name??(d.loop==='Queue'?t.name:'End of queue')),
    fields:[['VOLUME',d.vol+'%'],['REPEAT',d.loop],['QUEUE',String(d.q.length)]].map(([name,value])=>({name,value,inline:true})),
    footer:{text:'Queued by '+t.by}
  }],components:[
    row(['back','Prev',2,!d.history.length],['toggle',p?'Play':'Pause',3],['skip','Next',1],['stop','Stop',4]),
    row(['shuffle','Shuffle',2,d.q.length<2],['loop','Loop',d.loop==='Off'?2:1],['queue','Queue'])
  ]}
}
export function listing(items,page=1){
  const start=(page-1)*10
  return items.slice(start,start+10).map((t,i)=>'**'+(start+i+1)+'.** '+t.name+'  ·  `'+time(t.len)+'`').join('\n')||'Nothing on this page.'
}
