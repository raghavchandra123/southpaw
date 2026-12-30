import test from 'node:test'
import assert from 'node:assert/strict'
import {shareRemote,fullJournal} from '../remote-journal.js'
import {jsonWriter} from '../tracking-pages.js'
import {TrackingRescue} from '../tracking-rescue.js'

function makePage(i, altered = false) {
  const packet = {seq:i,streamId:88,pathId:'loop',pipeline:'webrtc-mac',t:i*40,mediaMs:i*39,
    p:[[.46,.2,.08,.97]], world:[[.21,.81,-.75]], extra:{left:0,right:1}}
  const frame = {...structuredClone(packet),sourceSeq:i,seq:i+10,sourceMediaMs:packet.mediaMs,
    mediaMs:packet.mediaMs+10,callbackMs:packet.t,t:packet.t+1,at:packet.t+10}
  if (altered) frame.p[0][2] += .000001
  return {frames:[frame], events:[], journal:[{kind:'remotePose',at:frame.at,packet}]}
}

test('only identical received packets share a stored pose, without changing the export',()=>{
  const page = makePage(9)
  const original = structuredClone(page)
  shareRemote(page)
  assert.equal(page.journal[0].packet,null)
  assert.equal(page.remote.refs.length,1)
  assert.deepEqual(fullJournal(page),original.journal)
  assert.deepEqual(fullJournal(structuredClone(page)),original.journal)
  assert.deepEqual(page.frames,original.frames)
  for (const mutate of [p=>p.journal[0].at++,p=>p.frames[0].pathId='reconnected',
    p=>p.frames.splice(0),p=>p.journal[0].packet.seq--,p=>p.journal[0].kind='stalePose',
    p=>p.frames[0].world[0][1]+=.000001,p=>p.frames[0].p[0][2]+=.000001]) {
    const mismatch=makePage(8)
    mutate(mismatch)
    const before=structuredClone(mismatch)
    shareRemote(mismatch)
    assert.deepEqual(mismatch,before)
  }
})
test('a mixed old and new round reconstructs every receive time and final landed list in order', async()=>{
  const meta={id:'blue',summary:{score:120}}, videos=[{bytes:5}], pages=[]
  for(let i=0;i<80;i++){
    const page=makePage(i,i%8===0)
    if(i%3===0)page.events.push({type:'punch',number:i})
    pages.push(page)
  }
  const landed=[{hand:'left'}]
  pages.at(-1).landed=landed
  const before=JSON.stringify({...meta,summary:{...meta.summary,clean:landed},clips:videos,
    frames:pages.flatMap(p=>p.frames),events:pages.flatMap(p=>p.events),journal:pages.flatMap(p=>p.journal)})
  const writer=jsonWriter(meta,videos,fullJournal)
  for(const [i,page] of pages.entries()){
    if(i%2)shareRemote(page)
    writer.add(page)
  }
  const blob=writer.finish()
  assert.equal(await blob.text(),before)
  assert.equal(blob.type,'application/json')
})
test('the recovery download keeps a completed failed round after rotation and respects removal', async()=>{
  const shelf = new TrackingRescue()
  const meta={id:'red',summary:{score:1},startedAt:'before',finishedAt:'now',frameCount:96}
  const pages=Array.from({length:96},(_,i)=>makePage(i))
  const packets=pages.map(p=>p.journal[0].packet)
  pages.forEach(shareRemote)
  shelf.keep({...meta,finishedAt:null},pages,[])
  assert.equal(shelf.size,0)
  shelf.keep(meta,pages,[])
  shelf.keep({...meta,id:'next'},[makePage(98)],[])
  assert.equal(shelf.size,2)
  const file=await shelf.blob('red')
  assert.equal(file.type,'application/json')
  const report=JSON.parse(await file.text())
  assert.equal(report.id,'red')
  assert.equal(report.frames.length,96)
  assert.deepEqual(report.journal.map(e=>e.packet),packets)
  shelf.forget('red')
  await assert.rejects(shelf.blob('red'),/unavailable/)
  const other=await shelf.blob('next')
  assert.equal(JSON.parse(await other.text()).id,'next')
})
