import {createHash} from 'node:crypto'

// Search stays local. Preserve combining marks for scripts where they are vowels.
const fold=s=>s.normalize('NFKC').toLowerCase()
  .normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1').normalize('NFC')
  .replace(/[\u200b-\u200f\ufeff]/gu,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
const compact=s=>s.replace(/ /g,'')
const bn=/\p{Script=Bengali}/u,hi=/\p{Script=Devanagari}/u,latin=/\p{Script=Latin}/u
const consonants=['k','kh','g','gh','ng','ch','chh','j','jh','n','t','th','d','dh','n','t','th','d','dh','n','','p','ph','b','bh','m','y','r','','l','','','','sh','sh','s','h']
const marks={1:'',2:'ng',3:'h',5:'o',6:'a',7:'i',8:'i',9:'u',10:'u',11:'ri',15:'e',16:'oi',19:'o',20:'ou',60:'',62:'a',63:'i',64:'i',65:'u',66:'u',67:'ri',71:'e',72:'oi',75:'o',76:'ou',77:'',78:'t',92:'r',93:'rh',95:'y',112:'r',113:'w'}
export function romanize(text){
  const chars=Array.from(text.normalize('NFC'))
  return chars.map((c,i)=>{
    const base=bn.test(c)?0x980:hi.test(c)?0x900:0
    if(!base)return c
    const cp=c.codePointAt(0)-base,next=(chars[i+1]||' ').codePointAt(0)-base
    if(cp>=102&&cp<=111)return String(cp-102)
    if(cp>=21&&cp<=57){
      let k=consonants[cp-21]||c
      if(cp===47&&base===0x980&&chars[i-1]!=='\u09cd')k='j'
      if(cp===53&&base===0x900)k='v'
      if(next===60&&[33,34,47].includes(cp))k=cp===47?'y':'r'
      const implicit=(next>=21&&next<=57)||(next===2)
      return k+(implicit?(base===0x980?'o':'a'):'')
    }
    return marks[cp]??c
  }).join('')
}
const latinKey=s=>compact(fold(romanize(s))).replace(/ee/g,'i').replace(/oo/g,'u').replace(/aa/g,'a')
const sound=s=>s.replace(/chh?/g,'s').replace(/sh/g,'s').replace(/ph/g,'f').replace(/bh/g,'v').replace(/[bv]/g,'b').replace(/([kgtdjp])h/g,'$1').replace(/y/g,'i').replace(/([a-z])\1+/g,'$1')
const skeleton=s=>sound(s).replace(/[aeiou]/g,'')
const token=name=>'rr:'+createHash('sha256').update(name).digest('hex').slice(0,24)
const variants=(name,folder)=>folder?[name]:name.split('/').at(-1).replace(/\.[^.]+$/,'').split('__').map(s=>s.trim()).filter(Boolean)
export const displayName=name=>variants(name,false)[0]||'Untitled'
function score(label,q,latinQ){
 const s=fold(label),f=compact(s),c=compact(q)
 if(!c)return 1
 if(s===q||c===f)return 100
 if(s.startsWith(q))return 96
 if(s.includes(q)||f.includes(c))return 90
 if(q.includes(' ')&&q.split(' ').every(w=>s.includes(w)))return 85
 if(!latinQ||!(bn.test(s)||hi.test(s)||bn.test(q)||hi.test(q)))return 0
 const k=latinKey(s)
 if(k===latinQ)return 80
 if(latinQ.length>1&&k.includes(latinQ))return 76
 const phon=sound(latinQ)
 if(phon.length>1&&sound(k).includes(phon))return 71
 const key=skeleton(latinQ)
 if(key.length>=3&&skeleton(k).includes(key))return 55
 return 0
}
export function choices(names,query,folder=false){
 const q=fold(query),latinQ=/^[a-z0-9 ]+$/.test(q)||bn.test(q)||hi.test(q)?latinKey(q):''
 const results=[]
 for(const file of names){
   const labels=variants(file,folder)
   let best=0,label=labels[0]||file
   for(const s of labels){
     const n=score(s,q,latinQ)
     if(n>best){best=n;label=s}
   }
   if(!best&&!folder&&fold(file).includes(q)){best=35}
   if(!best)continue
   if(latin.test(q)&&(bn.test(label)||hi.test(label))){
     const alt=labels.find(s=>latin.test(s)&&!bn.test(s)&&!hi.test(s))
     label=alt||romanize(label)
   }
   if((bn.test(q)||hi.test(q))&&/^[a-z0-9 ]+$/.test(fold(label))){
     const native=labels.find(s=>bn.test(q)?bn.test(s):hi.test(s))
     if(native)label=native
     else if(sound(latinKey(label))===sound(latinQ))label=query.trim()
   }
   results.push({file,label,best})
 }
 return results.sort((a,b)=>b.best-a.best||a.file.localeCompare(b.file))
}
function short(s){return s.slice(0,100).replace(/[\uD800-\uDBFF]$/,'').trim()||'Track'}
export function suggest(files,query,folder=false){
 const list=choices(files,query,folder).slice(0,25)
 return list.map(({file,label},i)=>{
   const dup=list.some((v,j)=>j!==i&&short(v.label)===short(label))
   const dir=file.includes('/')?file.slice(0,file.lastIndexOf('/')):file
   return {name:short(dup?(i+1)+'. '+label+' · '+dir:label),value:token(file)}
 })
}
export function select(files,query,folder=false){
 if(!query)return []
 if(query.startsWith('rr:'))return files.filter(f=>token(f)===query)
 if(files.includes(query))return [query]
 const list=choices(files,query,folder)
 // Never auto-play a weak phonetic guess. Let the listener select it.
 if(list[0]?.best===55)return []
 return list.filter(item=>item.best===list[0]?.best).map(item=>item.file)
}
export const folderOf=n=>n.includes('/')?n.slice(0,n.lastIndexOf('/')):'.'
export const folders=names=>[...new Set(names.map(folderOf))]

