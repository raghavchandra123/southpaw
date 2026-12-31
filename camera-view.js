// Ask for the least cropped picture this browser offers, then report what
// actually arrived. Sizes are landscape: Android turns them for portrait.
const full=[[1280,960],[1024,768]]
export async function openCamera(get,facing){
 const base={facingMode:{exact:facing},zoom:true}
 const wide=(frameRate,mark)=>full.map(([w,h])=>({name:w+'x'+h+'@'+mark,
  video:{...base,width:{exact:w},height:{exact:h},resizeMode:{exact:'none'},frameRate}}))
 const tries=[...wide({min:50,ideal:60},'50+'),...wide({ideal:60},'any'),
  {name:'1280x720@60',video:{...base,width:{ideal:1280},height:{ideal:720},frameRate:{ideal:60}}}]
 const refused=[]
 for(const {name,video} of tries){
  try{
   const stream=await get({audio:false,video})
   return {stream,refused,asked:name.replace(/@.*/,'@60')}
  }catch(e){
   if(!['OverconstrainedError','NotReadableError','AbortError'].includes(e.name)||video===tries.at(-1).video)throw e
   refused.push(name+' '+(e.constraint||e.name))
  }
 }
}
export async function zoomOut(track){
 const range=track.getCapabilities?.().zoom,before=track.getSettings().zoom
 if(!range)return 'not offered'
 if(!(range.min<(before??1)))return 'already widest'
 try{await track.applyConstraints({advanced:[{zoom:range.min}]})}
 catch(e){return 'refused '+e.name}
 return track.getSettings().zoom<=range.min+.01?'zoomed out':'ignored'
}
// Frames counted by the camera track itself. The requested rate is only echoed
// back by the browser, even while the sensor runs at a third of it.
export class Rate{
 constructor(){this.samples=[];this.fps=null}
 add(t,count){
  const s=this.samples
  if(!Number.isFinite(count))return
  if(s.length&&count<s.at(-1).count){s.length=0;this.fps=null}
  s.push({t,count})
  while(s.length>2&&t-s[1].t>=1000)s.shift()
  const dt=t-s[0].t
  if(dt>=900)this.fps=1000*(count-s[0].count)/dt
 }
}
export async function browserBuild(nav=navigator){
 let found={}
 try{found=await nav.userAgentData?.getHighEntropyValues(['uaFullVersion','model'])||{}}catch{}
 return {chrome:found.uaFullVersion||/Chrome\/(\S+)/.exec(nav.userAgent)?.[1]||nav.userAgent,model:found.model||null}
}
const n=x=>Number.isFinite(x)?Math.round(x*1000)/1000:null
export function cameraReport(track,video,{asked,refused=[],zoomed=null,fps=null,fpsFrom=null,light=null,state={},build={}}){
 const s=track.getSettings(),c=track.getCapabilities?.()||{}
 const w=video.videoWidth,h=video.videoHeight
 return {label:track.label||'',chrome:build.chrome??null,model:build.model??null,
  asked,refused,w,h,full:Math.abs(Math.min(w,h)/Math.max(w,h)-.75)<.01,
  settingsW:n(s.width),settingsH:n(s.height),maxW:n(c.width?.max),maxH:n(c.height?.max),resizeMode:s.resizeMode??null,
  fps:n(fps),fpsFrom,rateSetting:n(s.frameRate),rateMax:n(c.frameRate?.max),
  zoom:n(s.zoom),zoomMin:n(c.zoom?.min),zoomMax:n(c.zoom?.max),zoomed,
  exposureMode:s.exposureMode??null,exposureModes:[...c.exposureMode||[]],
  exposureTime:n(s.exposureTime),exposureMin:n(c.exposureTime?.min),exposureMax:n(c.exposureTime?.max),
  iso:n(s.iso),isoMin:n(c.iso?.min),isoMax:n(c.iso?.max),light:n(light),...state}
}
export function cameraLine(r){
 const zoom=r.zoom===null?'1x?':+r.zoom.toFixed(1)+'x'
 const shutter=r.shutter==='manual'?'1/'+Math.round(1e4/r.setTime)+' s ISO '+r.setIso:
  'auto'+(r.why?': '+r.why:'')
 return [(r.fps===null?'…':Math.round(r.fps))+' fps',r.full?'4:3':'sides cut',zoom,shutter].join(' · ')
}
// A round can open before the phone has measured anything. WebRTC also starts
// with a small picture, so over that link only the phone knows the real size.
export function roundSource(input,m,camera){
 const seen=m?.pipeline==='webrtc-mac'?camera:m
 return {input,pipeline:m?.pipeline??null,w:seen?.w??null,h:seen?.h??null,rate:m?.rate??null,
  lens:m?.lens??null,zoom:m?.zoom??null,camera:camera??null}
}
export const unmeasured=source=>!Number.isFinite(source.camera?.fps)
