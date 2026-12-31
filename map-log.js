import {trainingMap,training} from './equipment.js?v=60'
// Replay collision geometry between camera frames without rerendering a fight.
// v1 uses aim.js silhouettes. Keep that geometry with its version, and bump
// the version before changing shapes, IDs or the chest boundary.
import {arenaTargets} from './aim.js?v=60'

const names=['trunk','ear-1','ear1','head',...['left','right'].flatMap(hand=>
  ['Upper','Shoulder','Elbow','Fore','Cuff','Tape','Thumb',''].map(part=>hand+part))]
const ids=new Map(names.map((name,i)=>[name,i]))
const keys=['a','b','c','d','e','f']
const shared=128, maxBytes=names.length*(1+8*keys.length)
const invalid=()=>{throw new TypeError('Invalid Southpaw contact map')}

// Wire format in paint order: one byte per layer ID, then six little-endian
// doubles. The high bit reuses the previous transform (cuff/tape, thumb/pad).
// Copy values at capture time. No mutable scene objects go into the journal.
export function snapshot(map){
  if(map==null)return null
  if(map.equipment)return {...map.equipment}
  const {width,t,layers}=map
  if(!Number.isFinite(width)||width<=0||!Number.isFinite(t)||!Array.isArray(layers)||layers.length!==names.length)return null
  const buf=new Uint8Array(maxBytes), data=new DataView(buf.buffer)
  let offset=0, last, seen=0
  for(const {id,m} of layers){
    const index=ids.get(id)
    if(index===undefined||!m||(seen & (1<<index)))return null
    seen|=1<<index
    if(m===last){buf[offset++]=index|shared;continue}
    buf[offset++]=index
    for(const k of keys){
      if(!Number.isFinite(m[k]))return null
      data.setFloat64(offset,m[k],true)
      offset+=8
    }
    last=m
  }
  return {v:1,t,width,radius:12,layers:btoa(String.fromCharCode(...buf.subarray(0,offset)))}
}

// Register the same shape objects and anchor lookups as the renderer.
// The placeholder transforms are replaced before any hit is evaluated.
function baseMap(width,t){
  const canvas={width,height:900,getBoundingClientRect:()=>({left:0,top:0,width,height:900})}
  const c={canvas,getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0})}
  const map=arenaTargets(canvas,t)
  map.torso(c,0)
  map.head(c)
  for(const side of [-1,1])map.arm(c,{side,sx:0,sy:0,ex:0,ey:1,cuffX:0,cuffY:2,x:0,y:2,size:1,a:0,attack:0})
  map.width=width
  return map
}

export function restore(saved){
  if(saved==null)return null
  const {v,t,width,radius,layers}=saved
  if(v===2||v===3||v===4&&saved.kind==='pair'||v===6&&saved.kind!=='bag'){
    const {kind,time,swing,pattern,seq}=saved
    if(!training.has(kind)||![width,t,time,swing,pattern,seq].every(Number.isFinite)||width<=0||
      !Number.isSafeInteger(pattern)||pattern<0||!Number.isSafeInteger(seq)||seq<0||time<0)invalid()
    return trainingMap(width,t,saved)
  }
  if(v!==1||!Number.isFinite(t)||!Number.isFinite(width)||width<=0||radius!==12||
     typeof layers!=='string'||layers.length>Math.ceil(maxBytes/3)*4)invalid()
  let binary
  try{binary=atob(layers)}catch{invalid()}
  const data=new DataView(Uint8Array.from(binary,ch=>ch.charCodeAt(0)).buffer)
  const map=baseMap(width,t)
  const byName=new Map(map.layers.map(layer=>[layer.id,layer]))
  map.layers.length=0
  map.radius=radius
  let offset=0,last
  while(offset<data.byteLength){
    const head=data.getUint8(offset++),id=names[head & 127],layer=byName.get(id)
    if(!layer)invalid()
    byName.delete(id)
    if(head & shared){
      if(!last)invalid()
      layer.m=last
    }else{
      if(offset+48>data.byteLength)invalid()
      for(const k of keys){
        const value=data.getFloat64(offset,true)
        if(!Number.isFinite(value))invalid()
        layer.m[k]=value
        offset+=8
      }
      last=layer.m
    }
    map.layers.push(layer)
  }
  // A partial input must not leave phantom opponents at placeholder locations.
  if(byName.size)invalid()
  return map
}
