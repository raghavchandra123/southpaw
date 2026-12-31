import {Stance} from './stance.js?v=60'
import {referenceView} from './reference-view.js?v=60'

export class Ready{
 constructor({detector,node,page}){
  Object.assign(this,{detector,node,page})
  this.stance=new Stance();this.from=null;this.shown=null;this.alone=false
 }
 touch(){this.stance.clear();this.from=null;this.alone=false;this.shown=null}
 pointer(){this.alone=false;this.shown=null}
 lower(){this.stance.lower();this.from=null}
 // The player did not stop, so his fists may still be up.
 uncover(){this.stance.clear();this.stance.tired=false;this.from=null}
 // The seconds spent holding the guard are also the best calibration the
 // tracker can get, so the round does not have to ask for the pose again.
 watch(m,at,open){
  if(!open){this.stance.clear();this.from=null;return false}
  const how=this.stance.update(m,at,open===true?{}:open)
  if(how)return how
  const from=this.stance.from
  if(from!==this.from){this.from=from;if(from)this.detector.reset()}
  if(from)this.detector.update({...referenceView(m),at})
  return false
 }
 draw(t,on,{host=this.page,full=true}={}){
  const {node,page,stance}=this,put=(e,k,v)=>{if(e.dataset[k]!==v)e.dataset[k]=v}
  if(node.hidden===on)node.hidden=!on
  if(!on){this.shown=null;this.alone=false;put(page,'figure','off');return}
  if(node.parentNode!==host)host.append?.(node)
  const {place,up}=stance.view,high=stance.hands.progress>0
  this.shown??=t
  if(t-this.shown>(['none','turned'].includes(place)?8000:1200))this.alone=true
  put(node,'place',place)
  put(node,'left',String(up[0]||high))
  put(node,'right',String(up[1]||high))
  node.style.setProperty('--held',stance.progress)
  put(page,'figure',this.alone&&full?'full':'side')
 }
}
