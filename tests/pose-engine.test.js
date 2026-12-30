import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {PoseEngine} from '../pose-engine.js'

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

test('classic worker uses local assets and a VIDEO task, rounds coordinates, and closes all inputs',async()=>{
  const code=readFileSync(new URL('../pose-worker.js',import.meta.url),'utf8')
    .replace("import('./vendor/vision_bundle.js')",'Promise.resolve(vision)')
  const results=[],calls=[],ready=Promise.withResolvers()
  const self={location:{href:'https://test.invalid/southpaw/pose-worker.js'},postMessage(m){results.push(m);if(m.type==='ready')ready.resolve();if(m.type==='error')ready.reject(new Error(m.message))}}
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
        const marks=[[{x:.888888,y:.222222,z:-.45678}]]
        return at===20?{landmarks:[],worldLandmarks:[]}:{landmarks:marks,worldLandmarks:marks}
      }}
    }}
  }
  runInNewContext(code,{URL,self,vision,performance,OffscreenCanvas:class{addEventListener(){}}})
  self.onmessage({data:{type:'init',delegate:'GPU'}})
  await ready.promise
  for(const t of [10,20,30]){
    const frame=image()
    self.onmessage({data:{type:'frame',image:frame,id:t,mediaMs:t}})
    assert.equal(frame.closed,1)
  }
  assert.deepEqual(calls,[10,20,30])
  assert.deepEqual([...results[1].p[0]],[.8889,.2222,-.4568,1])
  assert.deepEqual([...results[1].world[0]],[.8889,.2222,-.4568])
  assert.equal(results[2].p,null)
  assert.equal(results[2].world,null)
  assert.equal(results[3].type,'error')
  assert.equal(results[3].message,'bad image')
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
