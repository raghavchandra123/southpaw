export const files=['pose.task','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_internal.js']
let loading=null
// Asked for exactly as the tracker's worker asks, so that after an update both
// use the new copy. A forced cache would read the old one and leave the worker
// to download 15 MB once the camera is already on.
export function preload(get=globalThis.fetch){
 return loading??=Promise.all(files.map(f=>get(new URL('./vendor/'+f,import.meta.url)).then(r=>r.arrayBuffer())))
  .then(()=>true,()=>{loading=null;return false})
}
