// The message servers are public. One random secret gives two addresses there
// and two keys, one for each direction, so a note sent back to its own sender
// cannot be opened.
export const NOTE=4096
const NONCE=12,TAG=16,STEP=1024
const text=new TextEncoder()
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const hex=bytes=>[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('')

export const newSecret=()=>encode(crypto.getRandomValues(new Uint8Array(16)))
export const cleanSecret=s=>typeof s==='string'&&/^[\w-]{21}[AQgw]$/.test(s)?s:null

export async function openRoom(secret,role){
 const {subtle}=crypto
 const base=await subtle.importKey('raw',decode(secret),'HKDF',false,['deriveBits'])
 const derive=async(info,bits,salt='')=>new Uint8Array(await subtle.deriveBits(
  {name:'HKDF',hash:'SHA-256',salt:text.encode(salt),info:text.encode(info)},base,bits))
 const [mine,theirs]=role==='mac'?['mac','phone']:['phone','mac']
 const key=async(to,use)=>subtle.importKey('raw',await derive('key to '+to,256),'AES-GCM',false,[use])
 const [listen,speak,opener,sealer]=await Promise.all([
  derive('address of '+mine,128).then(hex),derive('address of '+theirs,128).then(hex),key(mine,'decrypt'),key(theirs,'encrypt')])
 return {
  listen,speak,
  next:async salt=>encode(await derive('next',128,salt)),
  vouch:async (line,side)=>encode(await derive('the same '+side+' as before',128,line)),
  // Filled up with blanks, so that no note can be told from another by its size.
  async seal(message){
   const said=text.encode(JSON.stringify(message)),size=Math.ceil((NONCE+said.length+TAG)/STEP)*STEP
   if(size>NOTE)throw Error('Note too large')
   const iv=crypto.getRandomValues(new Uint8Array(NONCE)),out=new Uint8Array(size),body=new Uint8Array(size-NONCE-TAG).fill(32)
   body.set(said)
   out.set(iv)
   out.set(new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv},sealer,body)),NONCE)
   return out
  },
  async open(sealed){
   if(sealed.length<=NONCE+TAG||sealed.length>NOTE)return null
   try{
    const body=await subtle.decrypt({name:'AES-GCM',iv:sealed.slice(0,NONCE)},opener,sealed.slice(NONCE))
    const message=JSON.parse(new TextDecoder().decode(body))
    return typeof message?.type==='string'?message:null
   }catch{return null}
  }
 }
}
