import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {PoseEngine} from '../pose-engine.js'
import * as playerSearch from '../player-search.js'

function image() {
  return {closed:0,close(){this.closed++}}
}
function mock(options={}) {
  const workers=[],errors=[],results=[],delegates=[]
  const engine=new PoseEngine({
    onError:e=>errors.push(e),onReady:d=>delegates.push(d),onResult:x=>results.push(x),
    workerFactory(url) {
      assert(url.pathname.endsWith('/pose-worker.js'))
      const w={
        frames:[],stopped:0,
        postMessage(m,transfer) {
          if(m.type==='init'){this.delegate=m.delegate;return}
          assert.equal(m.type,'frame')
          assert.equal(transfer.length,1)
          assert.equal(transfer[0],m.image)
          if(this.throwTransfer)throw Error('transfer failed')
          this.frames.push(m)
        },
        ready(){this.onmessage({data:{type:'ready'}})},
        result(which=0) {
          const frame=this.frames[which]
          frame.image.close()
          this.onmessage({data:{type:'result',id:frame.id,p:[[1,2,3,1]],world:null,ms:6}})
        },
        fail(){this.onmessage({data:{type:'error',message:'model error'}})},
        terminate(){ this.stopped++ }
      }
      workers.push(w)
      return w
    },
    ...options
  })
  return {engine,workers,errors,results,delegates}
}

test('one in flight and one latest frame, with ownership and source metadata preserved',async()=>{
  const {engine,workers,results}=mock()
  const starting=engine.start()
  assert.equal(engine.start(),starting)
  const w=workers[0]
  assert.equal(w.delegate,'GPU')
  w.ready()
  assert.equal(await starting,'GPU')
  const images=Array.from({length:120},image)
  const meta=images.map((_,i)=>({mediaMs:i*1000/60,seq:i,source:'pixel'}))
  images.forEach((x,i)=>assert(engine.submit(x,meta[i])))
  assert.equal(w.frames.length,1)
  assert.equal(engine.dropped,118)
  assert(images.slice(1,-1).every(x=>x.closed===1))
  w.result()
  assert.equal(w.frames.length,2)
  assert.equal(w.frames[1].mediaMs,meta.at(-1).mediaMs)
  w.result(1)
  assert(images.every(x=>x.closed===1))
  assert.equal(results.length,2)
  assert.equal(results[0].meta,meta[0])
  assert.equal(results[1].meta,meta.at(-1))
  assert.equal(results[1].ms,6)
  assert.equal(results[1].dropped,118)
  assert(results[1].queueMs>=0 && results[1].turnaroundMs>=0)
  engine.close()
  assert.equal(w.stopped,1)
})

test('startup keeps the latest frame and stale timestamps cannot evict it',async()=>{
  const {engine,workers}=mock()
  const first=image()
  assert.equal(engine.submit(first,{mediaMs:100}),false)
  assert.equal(first.closed,1)
  const starting=engine.start()
  const a=image(),b=image()
  engine.submit(a,{mediaMs:12})
  engine.submit(b,{mediaMs:15})
  assert.equal(a.closed,1)
  assert.equal(b.closed,0)
  for(const mediaMs of [15,14,NaN,Infinity,undefined]){
    const x=image()
    assert.equal(engine.submit(x,{mediaMs}),false)
    assert.equal(x.closed,1)
  }
  const w=workers[0]
  assert.equal(w.frames.length,0)
  w.ready()
  await starting
  assert.equal(w.frames[0].image,b)
  w.result()
  engine.close()
})

test('a short network burst is tracked in order when a queue is allowed',async t=>{
  let at=1000
  t.mock.method(performance,'now',()=>at)
  const {engine,workers,results}=mock({waiting:3})
  const starting=engine.start(),w=workers[0]
  w.ready()
  await starting
  const images=Array.from({length:4},image)
  images.forEach((x,i)=>assert(engine.submit(x,{mediaMs:i*41})))
  assert.equal(engine.dropped,0)
  for(let i=0;i<4;i++){at+=11;w.result(i)}
  assert.deepEqual(w.frames.map(f=>f.mediaMs),[0,41,82,123])
  assert.deepEqual(results.map(r=>r.meta.mediaMs),[0,41,82,123])
  assert(images.every(x=>x.closed===1))
  assert.equal(results[3].queueMs,33)
  engine.close()
})

test('the frames held by half a second of dead Wi-Fi are all tracked, even by a worker having a slow spell',async t=>{
  let at=0
  t.mock.method(performance,'now',()=>at)
  for(const work of [8,14,18]){
    at=0
    const {engine,workers,results}=mock({waiting:12})
    const starting=engine.start(),w=workers[0]
    w.ready()
    await starting
    const arrivals=Array.from({length:60},(_,k)=>{const live=k*1000/24;return live>1000&&live<1480?1480:live})
    let sent=0,end=null,done=0
    for(at=0;at<3000;at++){
      if(end!==null&&end<=at){end=null;w.result(done++)}
      while(arrivals[sent]<=at){engine.submit(image(),{mediaMs:1+sent*1000/24});sent++}
      if(engine.running&&end===null)end=at+work
    }
    assert.equal(engine.dropped,0,work+' ms worker')
    assert.equal(results.length,60)
    assert(Math.max(...results.map(r=>r.queueMs))<12*work)
    engine.close()
  }
})

test('a full queue thins out evenly before the oldest frame goes, and the newest always stays',async()=>{
  const {engine,workers}=mock({waiting:3})
  const starting=engine.start(),w=workers[0]
  w.ready()
  await starting
  const images=Array.from({length:9},image)
  images.forEach((x,i)=>engine.submit(x,{mediaMs:i*41}))
  assert.equal(engine.dropped,5)
  for(let i=0;i<4;i++)w.result(i)
  assert.deepEqual(w.frames.map(f=>f.mediaMs),[0,164,246,328])
  engine.close()
  assert(images.every(x=>x.closed===1))
})

// Pictures at `fps` through a link that is dead for `hole` ms, into a worker that needs `work` ms for each.
async function afterHole(t,{fps,hole,work}) {
  let at=0
  t.mock.method(performance,'now',()=>at)
  const {engine,workers,results}=mock({waiting:12})
  const starting=engine.start(),w=workers[0],images=[],late=[]
  w.ready()
  await starting
  const due=k=>{const live=k*1000/fps;return live>1000&&live<1000+hole?1000+hole:live}
  let sent=0,end=null,done=0
  for(;at<3000;at++){
    if(end!==null&&end<=at){end=null;w.result(done++);late.push({at,ms:at-results.at(-1).meta.mediaMs})}
    while(due(sent)<=at){const x=image();images.push(x);engine.submit(x,{mediaMs:1+sent*1000/fps});sent++}
    if(engine.running&&end===null)end=at+work
  }
  const media=results.map(r=>r.meta.mediaMs)
  engine.close()
  assert(images.every(x=>x.closed===1))
  assert.deepEqual(media,media.slice().sort((a,b)=>a-b))
  return {dropped:engine.dropped,gap:Math.max(...media.slice(1).map((m,i)=>m-media[i])),fresh:late.find(r=>r.at>1000+hole&&r.ms<work+20).at-1000-hole}
}
test('at 60 a second no punch falls into a hole after dead Wi-Fi, and the queue empties fast',async t=>{
  for(const [hole,back,widest=34] of [[75,60],[200,130],[300,190],[450,290,67]])for(const work of [9,11]){
    const {gap,fresh}=await afterHole(t,{fps:60,hole,work})
    assert(gap<widest,hole+' ms: a hole of '+gap);assert(fresh<=back,hole+' ms: fresh after '+fresh)
  }
})
test('at 24 a second nothing is left out until the queue is full',async t=>{
  for(const hole of [75,300,450])assert.equal((await afterHole(t,{fps:24,hole,work:11})).dropped,0)
  const {gap}=await afterHole(t,{fps:24,hole:900,work:11})
  assert(gap<84,'a hole of '+gap)
})

test('a worker that cannot keep up goes back to the latest frame only',async t=>{
  let at=1000
  t.mock.method(performance,'now',()=>at)
  const {engine,workers,results}=mock({waiting:3})
  const starting=engine.start(),w=workers[0]
  w.ready()
  await starting
  // 60 ms of work for a frame every 40 ms.
  let done=0
  for(let step=0;step<=2400;step+=20){
    at=1000+step
    if(step%60===0&&step)w.result(done++)
    if(step%40===0)engine.submit(image(),{mediaMs:step})
  }
  const waits=results.slice(8).map(r=>r.queueMs)
  assert(Math.max(...waits)<=60,'waited '+Math.max(...waits)+' ms')
  // Once it has been idle again a burst is welcome.
  while(engine.running){at+=5;w.result(done++)}
  const before=engine.dropped
  for(const k of [1,2,3,4])engine.submit(image(),{mediaMs:3000+k})
  assert.equal(engine.dropped,before)
  engine.close()
})

test('GPU loading failure retries in a fresh CPU worker without reporting a fatal error',async()=>{
  const {engine,workers,errors,delegates}=mock()
  const starting=engine.start()
  const late=workers[0].onmessage
  workers[0].fail()
  assert.equal(workers[0].stopped,1)
  assert.equal(workers[1].delegate,'CPU')
  late({data:{type:'ready'}})
  assert.equal(engine.ready,false)
  workers[1].ready()
  assert.equal(await starting,'CPU')
  assert.deepEqual(delegates,['CPU'])
  assert.deepEqual(errors,[])
  engine.close()
})

test('GPU runtime failure discards the failed image, then resumes with latest on CPU',async()=>{
  const {engine,workers,errors,results,delegates}=mock()
  const starting=engine.start(),gpu=workers[0]
  gpu.ready()
  await starting
  engine.submit(image(),{mediaMs:1})
  engine.submit(image(),{mediaMs:2})
  const stale=gpu.onmessage
  gpu.onerror({message:'GPU lost'})
  engine.submit(image(),{mediaMs:3})
  const cpu=workers[1]
  cpu.ready()
  stale({data:{type:'result',id:1}})
  assert.equal(cpu.frames.length,1)
  assert.equal(cpu.frames[0].mediaMs,3)
  cpu.result()
  assert.deepEqual(delegates,['GPU','CPU'])
  assert.equal(engine.dropped,2)
  assert.equal(results.length,1)
  assert.equal(results[0].delegate,'CPU')
  assert.deepEqual(errors,[])
  engine.close()
})

test('shutdown before ready rejects once, closes pending frames and ignores late callbacks',async()=>{
  const {engine,workers,errors}=mock()
  const starting=engine.start(),w=workers[0]
  const late=w.onerror
  const a=image(),b=image()
  engine.submit(a,{mediaMs:1})
  engine.close()
  late({message:'ignored'})
  engine.close()
  await assert.rejects(starting,/stopped/)
  assert.equal(engine.submit(b,{mediaMs:2}),false)
  assert.equal(a.closed,1)
  assert.equal(b.closed,1)
  assert.equal(w.stopped,1)
  assert.equal(workers.length,1)
  assert.deepEqual(errors,[])
})

test('fatal errors close both worker and pending frame without duplicate notifications',async()=>{
  const {engine,workers,errors}=mock()
  const starting=engine.start()
  const pending=image()
  engine.submit(pending,{mediaMs:1})
  workers[0].fail()
  const late=workers[1].onmessageerror
  workers[1].fail()
  late()
  await assert.rejects(starting,/model error/)
  assert.equal(errors.length,1)
  assert.equal(pending.closed,1)
  assert.equal(engine.closed,true)
  assert(workers.every(x=>x.stopped===1))
})

test('worker initialization and runtime timeouts release pending resources',async()=>{
  const {engine,workers,errors}=mock({startTimeoutMs:5})
  await assert.rejects(engine.start(),/startup timed out/)
  assert.equal(errors.length,1)
  assert(workers.length===2 && workers.every(x=>x.stopped===1))
  const failed=Promise.withResolvers()
  const cpu=mock({delegate:'CPU',frameTimeoutMs:5,onError:failed.resolve})
  const starting=cpu.engine.start()
  cpu.workers[0].ready()
  await starting
  cpu.engine.submit(image(),{mediaMs:1})
  cpu.engine.submit(image(),{mediaMs:2})
  assert.match((await failed.promise).message,/inference timed out/)
  assert.equal(cpu.engine.closed,true)
  assert.equal(cpu.engine.dropped,2)
})

test('a failed transfer releases the image still owned by the sender',async()=>{
  const {engine,workers,errors}=mock({delegate:'CPU'})
  const starting=engine.start(),w=workers[0]
  w.ready()
  await starting
  w.throwTransfer=true
  const frame=image()
  assert.equal(engine.submit(frame,{mediaMs:1}),false)
  assert.equal(frame.closed,1)
  assert.equal(errors.length,1)
  assert.equal(engine.closed,true)
})

// Nose to ankle fills `tall` of the picture, standing at x.
function standing(x,y,tall,aspect) {
  const p=Array.from({length:33},()=>[0,-.45])
  for(const [i,dx,dy] of [[11,.09,-.33],[12,-.09,-.33],[13,.13,-.2],[14,-.13,-.2],[15,.06,-.36],[16,-.06,-.36],
    [23,.05,0],[24,-.05,0],[25,.06,.28],[26,-.06,.28],[27,.07,.55],[28,-.07,.55]])p[i]=[dx,dy]
  return p.map(([dx,dy])=>({x:x+dx*tall/aspect,y:y+dy*tall,z:0,visibility:.97}))
}
function workerHarness(vision,Canvas) {
  const code=readFileSync(new URL('../pose-worker.js',import.meta.url),'utf8')
    .replace(/import\('\.\/vendor\/vision_bundle\.js(\?v=\w+)?'\)/,'Promise.resolve(vision)')
    .replace(/import\('\.\/player-search\.js(\?v=\w+)?'\)/,'Promise.resolve(playerSearch)')
  const results=[],ready=Promise.withResolvers()
  const self={location:{href:'https://test.invalid/southpaw/pose-worker.js'},postMessage(m){results.push(m);if(m.type==='ready')ready.resolve();if(m.type==='error')ready.reject(new Error(m.message))}}
  runInNewContext(code,{URL,self,vision,playerSearch,performance,OffscreenCanvas:Canvas})
  return {self,results,ready:ready.promise}
}

test('classic worker uses local assets and a VIDEO task, rounds coordinates, and closes all inputs',async()=>{
  const calls=[]
  const vision={
    FilesetResolver:{forVisionTasks:async p=>p},
    PoseLandmarker:{async createFromOptions(wasm,opts){
      assert.equal(wasm,'https://test.invalid/southpaw/vendor/wasm')
      assert.equal(opts.runningMode,'VIDEO')
      assert.equal(opts.baseOptions.delegate,'GPU')
      assert.equal(opts.baseOptions.modelAssetPath,'https://test.invalid/southpaw/vendor/pose.task')
      assert.equal(opts.numPoses,1)
      assert(opts.canvas)
      return {detectForVideo(frame,at){
        calls.push(at)
        if(at===30)throw Error('bad image')
        if(at===20)return {landmarks:[],worldLandmarks:[]}
        const marks=standing(.5,.45,.5,9/16)
        marks[1]={x:.888888,y:.222222,z:-.45678}
        return {landmarks:[marks],worldLandmarks:[marks]}
      }}
    }}
  }
  const {self,results,ready}=workerHarness(vision,class{addEventListener(){}})
  self.onmessage({data:{type:'init',delegate:'GPU'}})
  await ready
  for(const t of [10,20,30]){
    const frame={...image(),width:720,height:1280}
    self.onmessage({data:{type:'frame',image:frame,id:t,mediaMs:t}})
    assert.equal(frame.closed,1)
  }
  assert.deepEqual(calls,[10,20,30])
  assert.deepEqual([...results[1].p[1]],[.8889,.2222,-.4568,1])
  assert.deepEqual([...results[1].world[1]],[.8889,.2222,-.4568])
  assert.equal(results[1].search,null)
  assert.equal(results[2].p,null)
  assert.equal(results[2].world,null)
  assert.equal(results[2].search.state,'starting')
  assert.equal(results[3].type,'error')
  assert.equal(results[3].message,'bad image')
})

test('the worker loads a second still model only when nobody is found, and reports a distant player in whole-picture coordinates',async()=>{
  const player=standing(.6,.5,.2,9/16),shown=(x,y,w,h)=>player.map(a=>({...a,x:(a.x*720-x)/w,y:(a.y*1280-y)/h}))
  const made=[]
  const answer=rect=>{
    const l=shown(...rect),tall=l[27].y-l[0].y
    return tall*rect[3]/Math.max(rect[2],rect[3])>.3&&l[23].x>0&&l[23].x<1&&l[23].y>0&&l[23].y<1?{landmarks:[l],worldLandmarks:[l]}:{landmarks:[],worldLandmarks:[]}
  }
  let following=false
  const seen=frame=>frame.rect||[0,0,720,1280]
  const vision={FilesetResolver:{forVisionTasks:async p=>p},PoseLandmarker:{async createFromOptions(wasm,opts){
    made.push(opts.runningMode)
    return {
      detect:frame=>answer(seen(frame)),
      detectForVideo(frame){
        const r=following&&frame.rect!=='blank'?{landmarks:[shown(...seen(frame))],worldLandmarks:[player]}:answer(seen(frame))
        following=!!r.landmarks[0]
        return r
      }
    }
  }}}
  class Canvas{
    constructor(w,h){this.width=w;this.height=h;this.rect='blank'}
    addEventListener(){}
    getContext(){const canvas=this;return {fillRect(){},drawImage(image,x,y,w){const k=w/image.width;canvas.rect=[-x/k,-y/k,canvas.width/k,canvas.height/k]}}}
  }
  const {self,results,ready}=workerHarness(vision,Canvas)
  self.onmessage({data:{type:'init',delegate:'GPU'}})
  await ready
  const send=t=>self.onmessage({data:{type:'frame',id:t,mediaMs:t,image:{...image(),width:720,height:1280}}})
  assert.deepEqual(made,['VIDEO'])
  send(10)
  await new Promise(r=>setTimeout(r))
  assert.deepEqual(made,['VIDEO','IMAGE'])
  for(let i=1;i<40;i++)send(10+i*42)
  const got=results.filter(r=>r.type==='result'),first=got.findIndex(r=>r.p)
  assert(first>0&&first<24,String(first))
  assert(got.slice(0,first).every(r=>r.search.state))
  for(const r of got.slice(first))for(const i of [0,11,16,28]){
    assert(Math.abs(r.p[i][0]-player[i].x)<2e-4&&Math.abs(r.p[i][1]-player[i].y)<2e-4)
    assert(r.p[i].every(v=>v===Math.round(v*1e4)/1e4))
  }
  assert.equal(got.at(-1).search,null)
  assert.deepEqual(made,['VIDEO','IMAGE'])
})

test('a second model that cannot start leaves ordinary tracking running and says so in every searched frame',async()=>{
  const vision={FilesetResolver:{forVisionTasks:async p=>p},PoseLandmarker:{async createFromOptions(wasm,opts){
    if(opts.runningMode==='IMAGE')throw Error('no memory')
    return {detectForVideo:(frame,at)=>at<100?{landmarks:[],worldLandmarks:[]}:{landmarks:[standing(.5,.45,.5,9/16)],worldLandmarks:[standing(.5,.45,.5,9/16)]}}
  }}}
  const {self,results,ready}=workerHarness(vision,class{addEventListener(){}})
  self.onmessage({data:{type:'init',delegate:'GPU'}})
  await ready
  for(const t of [10,50,90,130]){
    self.onmessage({data:{type:'frame',id:t,mediaMs:t,image:{...image(),width:720,height:1280}}})
    await new Promise(r=>setTimeout(r))
  }
  const got=results.filter(r=>r.type==='result')
  assert.deepEqual(got.map(r=>r.search?.state),['starting','off','off',undefined])
  assert.equal(got[1].search.reason,'no memory')
  assert(got[3].p)
  assert(!results.some(r=>r.type==='error'))
})

test('a look that fails ends the search, not the tracking, and the reason is kept',async()=>{
  let looks=0,closed=0
  const vision={FilesetResolver:{forVisionTasks:async p=>p},PoseLandmarker:{async createFromOptions(wasm,opts){
    if(opts.runningMode==='IMAGE')return {detect(){looks++;throw Error('graph stopped')},close(){closed++;throw Error('already gone')}}
    return {detectForVideo:(frame,at)=>at<200?{landmarks:[],worldLandmarks:[]}:{landmarks:[standing(.5,.45,.5,9/16)],worldLandmarks:[standing(.5,.45,.5,9/16)]}}
  }}}
  const {self,results,ready}=workerHarness(vision,class{addEventListener(){} getContext(){return {fillRect(){},drawImage(){}}}})
  self.onmessage({data:{type:'init',delegate:'GPU'}})
  await ready
  for(const t of [10,50,90,130,210]){
    self.onmessage({data:{type:'frame',id:t,mediaMs:t,image:{...image(),width:720,height:1280}}})
    await new Promise(r=>setTimeout(r))
  }
  assert(!results.some(r=>r.type==='error'))
  const got=results.filter(r=>r.type==='result')
  assert.deepEqual(got.map(r=>r.search?.state),['starting','off','off','off',undefined])
  assert.equal(got[1].search.reason,'graph stopped')
  assert.equal(got[4].p.length,33)
  assert.equal(looks,1);assert.equal(closed,1)
})

// Exercise the actual model and WASM loader, with a local-only worker shim.
// Node has no browser graphics context. CPU graph startup is the last step
// we can check here before WebGL texture submission needs a real browser.
test('local MediaPipe bundle, WASM and pose.task start a CPU graph in an isolated worker',async()=>{
  const {Worker}=await import('node:worker_threads')
  const worker=new Worker(`
    const {parentPort,workerData:root}=require('node:worker_threads')
    const {readFileSync}=require('node:fs')
    const {fileURLToPath}=require('node:url')
    const file=p=>{
      if(!p.startsWith('https://test.invalid/southpaw/vendor/'))throw Error('Unexpected path')
      return fileURLToPath(new URL(p.slice('https://test.invalid/southpaw/'.length),root))
    }
    globalThis.location={href:'https://test.invalid/southpaw/pose-worker.js'}
    globalThis.self=globalThis
    globalThis.postMessage=data=>parentPort.postMessage(data)
    globalThis.importScripts=p=>{
      const factory=require(file(p))
      globalThis.ModuleFactory=opts=>factory({...opts,wasmBinary:readFileSync(file(opts.locateFile('vision.wasm')))})
    }
    globalThis.fetch=async p=>{
      if(p!=='https://test.invalid/southpaw/vendor/pose.task')throw Error('Unexpected asset path')
      return new Response(readFileSync(file(p)))
    }
    globalThis.WebGLRenderingContext=class{}
    globalThis.WebGL2RenderingContext=class{}
    globalThis.OffscreenCanvas=class{addEventListener(){} getContext(){return null}}
    import(new URL('pose-worker.js',root)).then(()=>self.onmessage({data:{type:'init',delegate:'CPU'}}))
  `,{eval:true,workerData:new URL('../',import.meta.url).href,stdout:true,stderr:true})
  worker.stdout.resume()
  worker.stderr.resume()
  let deadline
  try {
    const reply=await new Promise((resolve,reject)=>{
      worker.once('message',resolve)
      worker.once('error',reject)
      worker.once('exit',code=>reject(Error('Worker exited early with '+code)))
      deadline=setTimeout(()=>reject(Error('Model startup timed out')),10000)
    })
    assert.equal(reply.type,'ready',reply.message)
  } finally {
    clearTimeout(deadline)
    await worker.terminate()
  }
})
