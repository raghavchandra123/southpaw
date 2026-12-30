// Package one local workout in a standard ZIP. Videos are already encoded,
// so keep references to their blobs. Read one round of tracking at a time.
// No service, worker URL, external library or network permission needed.
const table=Uint32Array.from({length:256},(_,n)=>{
 for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1
 return n
})
const tooLarge=()=>new RangeError('Session too large. Try tracking only or download individual rounds.')
const checkSize=n=>{if(n>0x7fffffff||n<0||!Number.isSafeInteger(n))throw tooLarge()}
async function pack(blob,compress,check){
 checkSize(blob.size)
 let crc=0xffffffff,encoder
 if(compress)try{encoder=new CompressionStream('deflate-raw')}catch{}
 const meter=new TransformStream({
  transform(chunk,out){
   check()
   for(let k=0;k<chunk.length;k++)crc=table[(crc^chunk[k])&255]^(crc>>>8)
   out.enqueue(chunk)
  }
 })
 const measured=blob.stream().pipeThrough(meter)
 let data=blob
 if(encoder)data=await new Response(measured.pipeThrough(encoder)).blob()
 else await measured.pipeTo(new WritableStream({write(){}}))
 return {data,crc:(crc^0xffffffff)>>>0,method:encoder?8:0}
}
function header(central,name,when,method,crc,size,raw,offset){
 const base=central?46:30
 const data=new Uint8Array(base+name.length),v=new DataView(data.buffer)
 const u=(i,n)=>v.setUint16(i,n,true),w=(i,n)=>v.setUint32(i,n,true)
 const a=central?2:0
 w(0,central?0x02014b50:0x04034b50)
 if(central)u(4,20)
 u(4+a,20);u(6+a,0x800);u(8+a,method)
 u(10+a,when.getHours()*2048+when.getMinutes()*32+(when.getSeconds()>>1))
 u(12+a,(Math.max(1980,Math.min(2107,when.getFullYear()))-1980)*512+(when.getMonth()+1)*32+when.getDate())
 w(14+a,crc);w(18+a,size);w(22+a,raw);u(26+a,name.length)
 if(central)w(42,offset)
 data.set(name,base)
 return data
}
export async function makeZip(entries,check=()=>{}){
 const files=[],records=[],seen=new Set()
 let pos=0,total=0
 for await(const entry of entries){
  check()
  const {name,blob,date,compress}=entry
  if(!/^[a-zA-Z0-9_-]+\.(json|webm|mp4)$/.test(name)||seen.has(name)||name.length>256)throw Error('Invalid entry name')
  if(records.length>=65534)throw tooLarge()
  seen.add(name)
  const text=new TextEncoder().encode(name)
  const {data,method,crc}=await pack(blob,compress,check)
  const args=[text,new Date(date),method,crc,data.size,blob.size,pos]
  const item=header(false,...args),dir=header(true,...args)
  files.push(item,data);records.push(dir)
  pos+=item.length+data.size;total+=dir.length
  checkSize(pos+total+22)
 }
 if(!records.length)throw Error('Empty archive')
 const last=new DataView(new ArrayBuffer(22))
 last.setUint32(0,0x06054b50,true)
 last.setUint16(8,records.length,true);last.setUint16(10,records.length,true)
 last.setUint32(12,total,true);last.setUint32(16,pos,true)
 check()
 return new Blob([...files,...records,last],{type:'application/zip'})
}

export async function sessionZip(rows,{video,progress,loadVideo,tracking,check}){
 async function* files(){
  for(const [i,row] of [...rows].reverse().entries()){
   check()
   progress(i+1,rows.length)
   const date=row.startedAt
   const key=String(i+1).padStart(2,'0')+'-round-'+row.settings.round
   if(!row.videoOnly)yield {name:key+'.json',blob:await tracking(row),date,compress:true}
   if(video)for(const [j,c] of row.clips.entries()){
    check()
    if(!c.bytes)continue
    const ext=c.mimeType.includes('mp4')?'.mp4':'.webm'
    const name=key+'-clip-'+(j+1)+(c.complete?'':'-partial')+ext
    yield {name,blob:await loadVideo(c),date:c.startedAt}
   }
  }
 }
 return makeZip(files(),check)
}
