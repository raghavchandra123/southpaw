import test from 'node:test'
import assert from 'node:assert/strict'
import {openCamera,zoomOut,cameraReport,cameraLine,roundSource,unmeasured,Rate} from '../camera-view.js'
import {FakePixel} from './fake-pixel.js'

const open=async(options,shutter={shutter:'manual',why:''})=>{
 const p=new FakePixel(options),o=await openCamera(p.get,'user'),track=o.stream.getVideoTracks()[0]
 const zoomed=await zoomOut(track)
 return {p,r:cameraReport(track,{videoWidth:p.h,videoHeight:p.w},{...o,zoomed,state:shutter,fps:59.6,build:{chrome:'160.0.1.2',model:'Pixel'}})}
}
test('asks for the uncropped 4:3 picture at 60 fps first',async()=>{
 const {p,r}=await open()
 assert.equal(p.asked.length,1)
 assert.deepEqual([p.asked[0].width.exact,p.asked[0].height.exact,p.asked[0].frameRate.min],[1280,960,50])
 assert.deepEqual([r.asked,r.w,r.h,r.full,r.refused],['1280x960@60',960,1280,true,[]])
 assert.deepEqual([r.zoom,r.zoomMin,r.zoomMax,r.zoomed],[1,1,8,'already widest'])
})
test('a smaller full picture at 60 beats a larger one at 30',async()=>{
 const {r}=await open({sizes:['1280x960@30','1024x768@60','1280x720@60']})
 assert.deepEqual([r.w,r.h,r.rateSetting,r.full],[768,1024,60,true])
 assert.equal(r.refused.length,1)
})
test('the full view is kept at 30 when only the cropped picture reaches 60',async()=>{
 const {r}=await open({sizes:['1280x960@30','1024x768@30','1280x720@60']})
 assert.deepEqual([r.w,r.h,r.rateSetting,r.full],[960,1280,30,true])
 assert.equal(r.refused.length,2)
})
test('falls back to the old picture and shows it',async()=>{
 const {p,r}=await open({sizes:['1280x720@60'],zoom:null})
 assert.equal(p.asked.length,5)
 assert.deepEqual([r.w,r.h,r.full,r.zoomed,r.zoom],[720,1280,false,'not offered',null])
 assert.equal(r.refused.length,4);assert.match(r.refused[0],/1280x960@50\+ width/)
 assert.match(cameraLine(r),/sides cut/)
})
test('zooms out as soon as a browser offers less than 1x',async()=>{
 const {p,r}=await open({zoom:{min:.67,max:8}})
 assert.deepEqual(p.calls,[{zoom:.67}])
 assert.deepEqual([r.zoom,r.zoomed],[.67,'zoomed out'])
 assert.match(cameraLine(r),/0\.7x/)
})
test('a blocked camera is not mistaken for an unsupported size',async()=>{
 let n=0
 const blocked=async()=>{n++;throw Object.assign(Error('no'),{name:'NotAllowedError'})}
 await assert.rejects(openCamera(blocked,'user'),{name:'NotAllowedError'})
 assert.equal(n,1)
})
test('a camera that will not start in one size is tried in the next',async()=>{
 const p=new FakePixel(),starts=async c=>{if(c.video.width.exact===1280)throw Object.assign(Error('no'),{name:'NotReadableError'});return p.get(c)}
 const o=await openCamera(starts,'user')
 assert.equal(o.asked,'1024x768@60');assert.match(o.refused[0],/NotReadableError/)
})
test('the report carries measured speed, not the requested one',async()=>{
 const {r}=await open()
 assert.equal(r.fps,59.6);assert.equal(r.rateSetting,60)
 for(const k of ['label','chrome','model','exposureMode','exposureTime','exposureMin','exposureMax','iso','isoMin','isoMax'])assert.ok(k in r,k)
 assert.deepEqual([r.chrome,r.isoMax],['160.0.1.2',6400])
})
test('one short line on the phone',async()=>{
 const {r}=await open()
 assert.equal(cameraLine({...r,setTime:160,setIso:640}),'60 fps · 4:3 · 1x · 1/63 s ISO 640')
 assert.equal(cameraLine({...r,fps:24.2,shutter:'auto',why:'too dark'}),'24 fps · 4:3 · 1x · auto: too dark')
 assert.equal(cameraLine({...r,fps:null}).slice(0,5),'… fps')
})
test('camera speed is counted over about a second and survives a restart of the count',()=>{
 const rate=new Rate()
 for(let i=0;i<=10;i++)rate.add(i*200,i*12)
 assert.ok(Math.abs(rate.fps-60)<.01)
 rate.add(2200,3);assert.equal(rate.fps,null)
 for(let i=1;i<=6;i++)rate.add(2200+i*200,3+i*5)
 assert.ok(Math.abs(rate.fps-25)<.01)
})
test('a round records the camera size, never the small picture WebRTC starts with',async()=>{
 const {r}=await open(),packet={pipeline:'webrtc-mac',w:240,h:320,rate:null,lens:'user',zoom:1}
 const first={...r,fps:null,light:null},early=roundSource('pixel',packet,first)
 assert.deepEqual([early.w,early.h,early.rate,early.camera],[960,1280,null,first])
 assert.ok(unmeasured(early))
 const later=roundSource('pixel',{...packet,rate:59.6},{...r,light:112})
 assert.deepEqual([later.w,later.h,later.rate,later.lens,later.zoom],[960,1280,59.6,'user',1])
 assert.ok(!unmeasured(later))
})
test('a size nobody has reported yet is marked as unknown',()=>{
 const packet={pipeline:'webrtc-mac',w:240,h:320,lens:'user'}
 for(const source of [roundSource('pixel',packet,null),roundSource('pixel',null,null),roundSource('mac',null,null)]){
  assert.deepEqual([source.w,source.h,source.rate,source.camera],[null,null,null,null])
  assert.ok(unmeasured(source))
 }
 const local=roundSource('mac',{pipeline:'mac-worker',w:1280,h:720,rate:30},null)
 assert.deepEqual([local.w,local.h,local.rate],[1280,720,30])
})
