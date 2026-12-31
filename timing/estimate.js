import {instant,review} from './params.js?v=60'
import {profile} from './profiles.js?v=60'
// Feed Shots.trail. Stage 'review' becomes available 240ms after trigger.
// Neither stage measures physical speed or force.
export function durationMs(trail,i,onset,stage='instant'){
 const model=stage==='instant'?instant:stage==='review'?review:null
 if(!model||!Number.isFinite(onset)||![0,1].includes(i)||!Array.isArray(trail)||!(trail.at(-1)?.t>=onset+model.lag))return null
 const x=profile(trail,i,onset,model.lag)
 if(!x)return null
 let result=model.intercept,j=0
 for(const row of x)for(const k of model.columns)result+=row[k]*model.coefs[j++]
 return j===model.coefs.length&&Number.isFinite(result)?result:null
}
