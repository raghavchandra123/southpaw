// The phone answered after its last picture, so its camera is quiet and not the
// link. When that lasts, the phone says itself what it needs.
export function noPicture({at,lastFrame,heard,off}){
 return !off&&heard-lastFrame>300&&at-lastFrame<3000?{name:'No picture from phone',message:''}:null
}
