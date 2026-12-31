import {HandChoice,visible} from './career/interval.js?v=60'

const HOLD=1000,CREDIT=400,GAP=700,SLIP=160,LOWER=250
const near=(v,conf)=>v&&v[3]>=conf

// Lengths are in torsos. Shoulder width changes with every turn of the
// body, the torso does not, even seen from a phone lying on the floor.
export function stand(m){
 const p=m?.p,a=m?.aspect,out={place:'none',up:[false,false]}
 if(!p||!(a>0)||!near(p[0],.6)||!near(p[11],.6)&&!near(p[12],.6))return out
 const shoulders=(p[11][1]+p[12][1])/2,hips=(p[23][1]+p[24][1])/2,torso=hips-shoulders
 const middle=(p[11][0]+p[12][0])/2
 if(!(torso>.03))return out
 Object.assign(out,{torso,middle:middle*a})
 if(near(p[11],.6)&&near(p[12],.6)&&(p[11][0]-p[12][0])*a<.28*torso)return {...out,place:'turned'}
 if(middle<.15||middle>.85)return {...out,place:middle<.5?'left':'right'}
 if(!near(p[11],.6)||!near(p[12],.6))return out
 if(![23,24].every(i=>visible(p[i],.5))||p[0][1]<.05||torso>.3)return {...out,place:'near'}
 if(torso<.055)return {...out,place:'far'}
 if([25,26].every(i=>near(p[i],.5))&&Math.max(p[25][1],p[26][1])-hips<.45*torso)return {...out,place:'sitting'}
 const fists=[0,1].map(i=>{
  const wrist=p[15+i],elbow=p[13+i],drop=(wrist[1]-p[0][1])/torso
  return {x:wrist[0],up:visible(wrist,.5)&&near(elbow,.45)&&drop>-.32&&drop<.48&&
   Math.abs(wrist[0]-p[0][0])*a<.55*torso&&elbow[1]>shoulders-.05*torso&&elbow[1]-wrist[1]>.12*torso}
 })
 const crossed=fists.every(f=>f.up)&&(fists[0].x-fists[1].x)*a<=.03*torso
 return {...out,place:'ready',up:fists.map(f=>f.up&&!crossed)}
}

export class Stance{
 constructor(){this.hands=new HandChoice();this.tired=false;this.clear()}
 clear(){this.view=stand(null);this.last=this.stream=null;this.empty()}
 empty(){this.held=0;this.progress=0;this.steady=false;this.good=this.from=null;this.rest=0;this.hands.reset()}
 // A round that was just left ends with the fists still up.
 lower(){this.clear();this.tired=true}
 update(m,t,{hold=HOLD,high=true}={}){
  const stream=m?.streamId??null
  if(t===this.last)return false
  if(this.last!==null&&(t<this.last||t-this.last>GAP||stream!==this.stream))this.empty()
  const dt=this.last===null?0:Math.max(0,Math.min(CREDIT,t-this.last))
  this.last=t;this.stream=stream
  const view=this.view=stand(m),both=view.up[0]&&view.up[1]
  if(view.place!=='ready')this.hands.reset()
  const gesture=high&&view.place==='ready'&&this.hands.update(m,t,true,true)===2
  if(both){
   this.rest=0
   if(!this.tired){
    const moved=this.from&&(Math.abs(view.middle-this.from.middle)>.35*this.from.torso||
     Math.max(view.torso/this.from.torso,this.from.torso/view.torso)>1.18)
    if(!this.from||moved){this.held=0;this.from=view}
    else if(this.steady)this.held+=dt
    this.good=t
   }
  }else{
   this.rest+=dt
   if(this.rest>=LOWER)this.tired=false
   if(this.good!==null&&t-this.good>SLIP){this.held=0;this.good=this.from=null}
  }
  this.steady=both
  this.progress=Math.min(1,Math.max(this.held/hold,this.hands.progress))
  if(!gesture&&this.held<hold)return false
  this.lower()
  return gesture?'high':'guard'
 }
}
