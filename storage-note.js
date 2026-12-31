const full=e=>e?.name==='QuotaExceededError'
export const saveNote=(what,e)=>full(e)?'Disk full':what+' save failed'
// Chrome reports a disk without room as a full quota, as an unknown error, or
// by never answering at all.
export function listNote(e){
 if(full(e))return 'Your Mac’s disk is full. Free some space, then open this again.'
 if(e==='slow'||e?.name==='UnknownError')return 'Your Mac’s disk may be full. Free some space, then open this again.'
 return 'Browser storage is unavailable. Check your site settings.'
}
export async function patiently(answer,onSlow,ms=8000){
 const timer=setTimeout(onSlow,ms)
 try{return await answer}finally{clearTimeout(timer)}
}
