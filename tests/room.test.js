import test from 'node:test'
import assert from 'node:assert/strict'
import {openRoom,newSecret,cleanSecret,NOTE} from '../room.js'

const pair=async(secret=newSecret())=>[await openRoom(secret,'mac'),await openRoom(secret,'phone'),secret]

test('a secret is 128 random bits and anything else is refused',()=>{
 const many=Array.from({length:300},newSecret)
 assert.equal(new Set(many).size,300)
 for(const s of many){
  assert.equal(Buffer.from(s,'base64url').length,16)
  assert.equal(Buffer.from(s,'base64url').toString('base64url'),s)
  assert.equal(cleanSecret(s),s)
 }
 for(const bad of ['',null,undefined,7,'K7QF2M',many[0]+'A',many[0].slice(1),' '+many[0].slice(1),many[0].slice(0,21)+'B','='.repeat(22),'SO1'.repeat(200)])
  assert.equal(cleanSecret(bad),null)
})
test('each side listens where the other speaks',async()=>{
 const [mac,phone]=await pair()
 assert.equal(mac.speak,phone.listen)
 assert.equal(mac.listen,phone.speak)
 assert.notEqual(mac.listen,mac.speak)
 assert.deepEqual(await phone.open(await mac.seal({type:'here',n:1})),{type:'here',n:1})
 assert.deepEqual(await mac.open(await phone.seal({type:'knock'})),{type:'knock'})
})
test('addresses are random looking, say nothing and do not give the secret away',async()=>{
 const [mac,phone,secret]=await pair(),[other]=await pair()
 const all=[mac.listen,mac.speak,other.listen,other.speak]
 for(const a of all)assert.match(a,/^[0-9a-f]{32}$/)
 assert.equal(new Set(all).size,4)
 const hex=Buffer.from(secret,'base64url').toString('hex')
 for(const a of [phone.listen,phone.speak])assert.equal(a.includes(hex.slice(0,8)),false)
})
test('a sealed note cannot be read, changed, reflected or opened with another secret',async()=>{
 const [mac,phone]=await pair(),[,stranger]=await pair()
 const sealed=await mac.seal({type:'offer',link:'readable words'})
 assert.equal(Buffer.from(sealed).toString('latin1').includes('readable'),false)
 assert.equal(await stranger.open(sealed),null)
 assert.equal(await mac.open(sealed),null)
 for(const i of [0,11,12,20,sealed.length-1]){
  const changed=sealed.slice();changed[i]^=1
  assert.equal(await phone.open(changed),null)
 }
 assert.notDeepEqual(await mac.seal({type:'x'}),await mac.seal({type:'x'}))
})
test('malformed, empty and oversized notes are refused',async()=>{
 const [mac,phone]=await pair()
 for(const junk of [new Uint8Array(0),new Uint8Array(28),Uint8Array.of(1,2,3),new Uint8Array(NOTE+1),new Uint8Array(NOTE)])
  assert.equal(await phone.open(junk),null)
 for(const message of [null,[],'text',7,{},{type:4}])assert.equal(await phone.open(await mac.seal(message)),null)
 await assert.rejects(mac.seal({type:'x',big:'y'.repeat(NOTE)}))
})
test('the next secret needs both the old one and the salt',async()=>{
 const [mac,phone]=await pair(),[other]=await pair(),salt=newSecret()
 const next=await mac.next(salt)
 assert.equal(cleanSecret(next),next)
 assert.equal(await phone.next(salt),next)
 assert.notEqual(await phone.next(newSecret()),next)
 assert.notEqual(await other.next(salt),next)
 const [a,b]=[await openRoom(next,'mac'),await openRoom(next,'phone')]
 assert.notEqual(a.listen,mac.listen)
 assert.equal(await b.open(await mac.seal({type:'x'})),null)
})
test('only the holder of the old secret can vouch for a line, only for that one line, and only for itself',async()=>{
 const [mac,phone]=await pair(),[other]=await pair()
 for(const side of ['mac','phone'])assert.equal(await mac.vouch('line one',side),await phone.vouch('line one',side))
 const word=await mac.vouch('line one','mac')
 for(const another of [await mac.vouch('line one','phone'),await mac.vouch('line two','mac'),await other.vouch('line one','mac'),await mac.next('line one')])
  assert.notEqual(word,another)
})
test('the size of a note does not tell what it is about',async()=>{
 const [mac,phone]=await pair(),sizes=new Set()
 for(const length of [0,1,300,900]){
  const note={type:'x',text:'é'.repeat(length/2)},sealed=await mac.seal(note)
  sizes.add(sealed.length)
  assert.deepEqual(await phone.open(sealed),note)
 }
 assert.deepEqual([...sizes],[1024])
 const most={type:'x',text:'y'.repeat(NOTE-60)}
 assert.deepEqual(await phone.open(await mac.seal(most)),most)
})
