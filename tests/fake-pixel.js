// A phone camera as Chrome on Android presents it. Auto exposure may slow the
// sensor. With it off, `manualCap` stands for the frame time the phone keeps.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const over=constraint=>Object.assign(Error('refused'),{name:'OverconstrainedError',constraint})
const photo=['zoom','exposureMode','exposureTime','iso']
export class FakePixel{
 constructor({scene=1,sizes=['1280x960@60','1024x768@60','1280x720@60'],zoom={min:1,max:8},iso={min:50,max:6400},
  exposureTime={min:.1,max:10000},modes=['continuous','manual'],manualCap=60,refuse=false}={}){
  Object.assign(this,{scene,sizes,manualCap,refuse,now:0,asked:[],calls:[],history:[]})
  this.caps={frameRate:{max:60}}
  if(zoom)this.caps.zoom=zoom
  if(iso)this.caps.iso=iso
  if(exposureTime)this.caps.exposureTime=exposureTime
  if(modes)this.caps.exposureMode=modes
  this.state={zoom:zoom?1:undefined,mode:'continuous',time:0,iso:0}
  this.track={label:'camera2 1, facing front',getCapabilities:()=>this.caps,
   getSettings:()=>({width:this.h,height:this.w,frameRate:this.rate,resizeMode:'none',zoom:this.state.zoom,
    exposureMode:this.state.mode==='manual'?'none':'continuous',exposureTime:this.state.time||this.auto().time,iso:this.state.iso||100}),
   applyConstraints:c=>this.apply(c)}
 }
 get=async({video})=>{
  this.asked.push(video)
  const w=video.width.exact??video.width.ideal,h=video.height.exact??video.height.ideal
  const match=this.sizes.map(s=>s.split(/[x@]/).map(Number)).find(s=>s[0]===w&&s[1]===h&&s[2]>=(video.frameRate.min??0))
  if(!match)throw over('width')
  this.w=w;this.h=h;this.rate=Math.min(60,match[2])
  return {getVideoTracks:()=>[this.track]}
 }
 async apply(c){
  const [set]=c.advanced
  this.calls.push(set)
  if(Object.keys(c).length>1||Object.keys(set).some(k=>!photo.includes(k)))throw Object.assign(Error('Mixing ImageCapture and non-ImageCapture constraints'),{name:'OverconstrainedError'})
  if(this.refuse&&set.exposureMode==='manual')throw over('exposureMode')
  for(const k of ['zoom','exposureTime','iso'])if(k in set&&!(set[k]>=this.caps[k].min&&set[k]<=this.caps[k].max))throw over(k)
  if('zoom' in set)this.state.zoom=set.zoom
  if(set.exposureMode)this.state.mode=set.exposureMode
  if(set.exposureTime)this.state.time=set.exposureTime
  if(set.iso)this.state.iso=set.iso
  this.history.push({at:this.now+120,...this.state})
 }
 // Light needed for the usual picture, in exposure units times ISO.
 needed(){return 160*2000/this.scene}
 auto(){
  const need=this.needed(),iso=clamp(need/160,50,800)
  return {time:clamp(need/iso,1,666),iso}
 }
 active(){
  const s=this.history.filter(h=>h.at<=this.now).at(-1)
  return s?.mode==='manual'?s:{mode:'continuous',...this.auto()}
 }
 light(){
  if(this.covered)return 2
  const {time,iso}=this.active()
  return Math.min(255,142*(time*iso/this.needed())**(1/2.2))
 }
 fps(){
  const {mode,time}=this.active()
  return Math.min(mode==='manual'?this.manualCap:60,1e4/time)
 }
}
