// Holding both fists up moves the game on wherever it waits for the player. In
// a rest, fists can stay at the face for over two seconds, so every pause takes
// a longer hold, whether he chose it or not.
export const READ=10000
const sure={hold:2500,high:false}
export function fistsUp({mode,since,hidden,dialog,saving,keys,mac,closed}){
 if(hidden||dialog||saving)return null
 if(mode==='lobby')return mac||closed?null:{}
 if(keys)return null
 return mode==='pause'||['over','recap'].includes(mode)&&since>=READ?sure:null
}
