// Left on auto, a phone slows its sensor to about 24 fps indoors. Hold the
// shutter at 1/60 s and let ISO carry the light: grain is fine, darkness is not.
// Times are in units of 100 microseconds.
const SHUTTER=160,GAMMA=2.2,DARK=.72,COVERED=8,STEADY=.25,CAPPED=50
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
export class Exposure{
 constructor(track,keep={}){
  this.track=track;this.keep=keep
  this.phase='look';this.why='';this.refused=[]
  this.lights=[];this.rates=[]
  this.autoFps=this.autoLight=this.manualFps=this.manualLight=this.target=this.set=null
  this.tries=0
 }
 close(){this.closed=true}
 get steady(){return this.phase==='auto'?!this.judging:this.phase==='hold'&&this.checked&&this.offSince===null&&this.darkSince===null}
 state(){
  return {shutter:this.phase==='hold'?'manual':'auto',why:this.why,target:this.target===null?null:Math.round(this.target),
   setTime:this.set?.time??null,setIso:this.set?.iso??null,autoFps:this.autoFps,autoLight:this.autoLight,manualFps:this.manualFps,exposureRefused:this.refused}
 }
 limits(){
  const c=this.track.getCapabilities?.()||{},missing=[]
  if(!c.exposureMode?.includes?.('manual'))missing.push('no manual mode')
  if(!(c.exposureTime?.max>0&&c.exposureTime.min<SHUTTER))missing.push('no short exposure')
  if(!(c.iso?.max>c.iso?.min&&c.iso.min>0))missing.push('no iso')
  return missing.length?{missing}:{shortest:c.exposureTime.min,longest:Math.min(SHUTTER,c.exposureTime.max),isoMin:c.iso.min,isoMax:c.iso.max}
 }
 async tick(t,light,fps){
  if(this.busy||this.closed)return
  this.begun??=t
  if(Number.isFinite(light))this.lights.push({t,v:light})
  if(Number.isFinite(fps))this.rates.push({t,v:fps})
  for(const a of [this.lights,this.rates])while(a.length>12)a.shift()
  this.busy=true
  try{await this[this.phase](t)}finally{this.busy=false}
 }
 since(rows,t){return rows.filter(r=>r.t>=t).map(r=>r.v)}
 async look(t){
  const l=this.limits()
  if(l.missing){
   if(t-this.begun<3000)return
   this.refused.push(...l.missing);this.phase='auto';this.why='no manual';this.again=Infinity
   return
  }
  const seen=this.measure(t)
  if(!seen)return
  this.l=l
  await this.take(seen,t)
 }
 // What auto delivers, or null while it is still settling or the lens is covered.
 measure(t){
  const waited=t-this.begun,lights=this.since(this.lights,this.begun+600),rates=this.since(this.rates,this.begun+600)
  if(waited<1400||lights.length<3||!rates.length&&waited<3000)return null
  const last=lights.slice(-4),light=median(last)
  if(light<COVERED||waited<4000&&Math.max(...last)-Math.min(...last)>.05*Math.max(...last))return null
  return {light,fps:rates.length?median(rates):null}
 }
 async take({light,fps},t){
  this.autoLight=light;this.autoFps=fps;this.judging=false
  if(this.manualFps!==null&&this.manualFps<CAPPED&&this.manualFps<fps-3){
   Object.assign(this,{phase:'auto',why:'auto faster',begun:t,again:Infinity})
   return
  }
  // Below 100, auto itself was short of light and is no guide to a good picture.
  if(this.target===null||light>=100)this.target=clamp(light,100,170)
  Object.assign(this,{why:'',held:t,scene:null,darkSince:null,offSince:null,checked:false,phase:'hold'})
  await this.expose(this.gain??this.l.longest*Math.sqrt(this.l.isoMin*this.l.isoMax),t)
 }
 async expose(gain,t){
  const {shortest,longest,isoMin,isoMax}=this.l
  const time=clamp(gain/isoMin,shortest,longest),iso=Math.round(clamp(gain/time,isoMin,isoMax))
  this.gain=time*iso;this.changed=t;this.set={time,iso}
  try{await this.track.applyConstraints({advanced:[{...this.keep,exposureMode:'manual',exposureTime:time,iso}]})}
  catch(e){this.refused.push('manual '+(e.constraint||e.name));await this.release('refused',t)}
 }
 darker(level,auto){return level<DARK*Math.min(this.target,auto)}
 async hold(t){
  const lights=this.since(this.lights,this.changed+300)
  if(lights.length<2)return
  const {shortest,longest,isoMin,isoMax}=this.l,level=median(lights.slice(-4))
  const stops=clamp(GAMMA*Math.log2(this.target/Math.max(1,level)),-2,2)
  const full=this.gain>=longest*isoMax*.99,empty=this.gain<=shortest*isoMin*1.01
  // Auto was measured at the start. If the scene has brightened since, so would auto have.
  const scene=level**GAMMA/this.gain
  this.scene??=scene
  const auto=this.autoLight*Math.max(1,scene/this.scene)**(1/GAMMA)
  this.darkSince=full&&level>=COVERED&&this.darker(level,auto)?this.darkSince??t:null
  if(this.darkSince===null&&t-this.held>=30000)this.tries=0
  if(this.darkSince!==null&&t-this.darkSince>=(this.tries?1000:2500)){
   this.manualLight=level
   return this.release('too dark',t)
  }
  if(Math.abs(stops)<STEADY||stops>0&&full||stops<0&&empty){
   this.offSince=null
   return this.compare(t,this.gain*2**stops)
  }
  this.offSince??=t
  const big=Math.abs(stops)>=1
  if(!big&&t-this.offSince<800)return
  this.offSince=null
  await this.expose(this.gain*2**(stops*(big?1:.8)),t)
 }
 // With auto exposure off, the phone chooses the frame time and may stop at 30.
 // Such a phone is better off on auto once there is enough light for it.
 async compare(t,need){
  if(!this.checked){
   const rates=this.since(this.rates,this.changed+1500)
   if(rates.length<4)return
   this.checked=true;this.manualFps=median(rates);this.need=need
   if(this.manualFps<CAPPED&&this.manualFps<this.autoFps-3)await this.release('auto faster',t)
  }else if(this.manualFps<CAPPED&&t-this.held>=10000&&this.manualFps<this.autoFps*this.need/need-8)await this.release('auto faster',t)
 }
 async release(why,t){
  Object.assign(this,{phase:'auto',why,set:null,begun:t,again:Infinity,judging:why==='too dark'})
  try{await this.track.applyConstraints({advanced:[{...this.keep,exposureMode:'continuous'}]})}
  catch(e){this.refused.push('auto '+(e.constraint||e.name));this.why+=', stuck'}
 }
 async auto(t){
  if(this.judging){
   const seen=this.measure(t)
   if(!seen)return
   if(!this.darker(this.manualLight,seen.light))return this.take(seen,t)
   this.judging=false;this.again=t+Math.min(160000,20000*2**this.tries++)
  }
  if(t>=this.again){this.phase='look';this.begun=t;return}
  if(this.why!=='auto faster'||t-this.begun<4500)return
  const rates=this.since(this.rates,t-3000),lights=this.since(this.lights,t-3000)
  if(rates.length<4||Math.max(...rates)>=this.manualFps-4||!(median(lights)>=COVERED))return
  await this.take({light:median(lights),fps:median(rates)},t)
 }
}
