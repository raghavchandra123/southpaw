import {stand} from './stance.js?v=60'
import {playerNote} from './player-note.js?v=60'
// Why the clock is stopped, as one of two pictures and a few words. A quiet
// phone link comes first: old pictures say nothing about the player. When it
// stays quiet the pairing card takes over, which knows what the phone needs.
export const SILENT=400
const AWAY=3000,STEP={near:'Step back',far:'Step closer',left:'Step into view',right:'Step into view',sitting:'Stand up'}
export function stopCard({mac,linked,quiet,off,m,pose,away}){
 if(mac&&quiet>SILENT)return {mark:'none',place:'none',title:mac.name,detail:mac.message}
 if(!mac&&(off||quiet>AWAY))return {mark:'pair',place:'none',title:'',detail:''}
 if(!mac&&(!linked||quiet>SILENT))return {mark:'phone',place:'none',title:'Phone link lost',detail:''}
 if(!m?.p)away=null
 const place=away==='low'?'sitting':away??stand(m).place,[title,detail]=playerNote(m,pose,away)
 if(STEP[place]&&!pose?.ready&&!pose?.framing)return {mark:'body',place,title:STEP[place],detail:''}
 return {mark:'body',place,title,detail:place==='ready'&&!pose?.framing?'':detail}
}
