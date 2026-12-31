import test from 'node:test'
import assert from 'node:assert/strict'
import {askCamera,watchPictures} from '../camera-watch.js'

function camera(t,{stats=true,quality=true}={}){
 t.mock.timers.enable({apis:['setTimeout','setInterval']})
 let at=0,reports=0
 const c={delivered:0,shown:0,get reports(){return reports}}
 const track={readyState:'live',get stats(){return stats?{deliveredFrames:c.delivered}:undefined}}
 const video={...(quality&&{getVideoPlaybackQuality:()=>({totalVideoFrames:c.shown})})}
 watchPictures(track,video,()=>++reports,()=>at)
 c.track=track
 c.pass=(ms,{sensor=true,screen=true}={})=>{
  for(const end=at+ms;at<end;){at+=50;if(sensor)++c.delivered;if(screen)++c.shown;t.mock.timers.tick(50)}
 }
 c.sleep=ms=>{at+=ms;t.mock.timers.tick(250)}
 return c
}
test('a live phone camera without pictures is reported once, within three seconds',t=>{
 const c=camera(t);c.pass(5000);assert.equal(c.reports,0)
 c.pass(2000,{sensor:false,screen:false});assert.equal(c.reports,0,'a short hiccup is left alone')
 c.pass(1000,{sensor:false,screen:false});assert.equal(c.reports,1)
 c.pass(9000,{sensor:false,screen:false});assert.equal(c.reports,1)
})
test('a camera that needs long for its first picture is waited for, and watched from then on',t=>{
 const c=camera(t);c.pass(19000,{sensor:false,screen:false});assert.equal(c.reports,0)
 c.pass(3000);assert.equal(c.reports,0)
 c.pass(3000,{sensor:false,screen:false});assert.equal(c.reports,1)
})
test('a camera that never gives its first picture is reported too',t=>{
 const c=camera(t);c.pass(21000,{sensor:false,screen:false});assert.equal(c.reports,1)
})
test('a preview that stands still does not blame a camera that delivers',t=>{
 const c=camera(t);c.pass(9000,{screen:false});assert.equal(c.reports,0)
})
test('a phone page that slept does not blame its camera',t=>{
 const c=camera(t);c.pass(1000);c.sleep(9000);c.pass(1000);assert.equal(c.reports,0)
})
test('a camera that was switched off is not watched any more',t=>{
 const c=camera(t);c.pass(1000);c.track.readyState='ended';c.pass(9000,{sensor:false,screen:false});assert.equal(c.reports,0)
})
test('a browser that counts nothing is not taken for a silent camera',t=>{
 const c=camera(t,{stats:false,quality:false});c.pass(9000);assert.equal(c.reports,0)
})
test('a camera that does not answer is given up before Chrome does, and closed when it answers late',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 let give,off=0
 const p=askCamera(()=>new Promise(r=>{give=r}),{video:true},true),gone=assert.rejects(p,{name:'TimeoutError'})
 let over=false;p.catch(()=>{over=true})
 t.mock.timers.tick(8000);await new Promise(setImmediate);assert.equal(over,false)
 t.mock.timers.tick(1500);await gone
 give({getTracks:()=>[{stop(){++off}}]});await new Promise(setImmediate)
 assert.equal(off,1)
})
test('the question whether the camera may be used has no time limit',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 let give
 const p=askCamera(()=>new Promise(r=>{give=r}),{video:true},false)
 t.mock.timers.tick(60000);give('stream')
 assert.equal(await p,'stream')
})
