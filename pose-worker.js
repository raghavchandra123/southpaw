// This must remain a classic worker. The bundled vision ES module loads
// its local Emscripten runtime synchronously via importScripts().
let model
const round = n => Math.round(n*1e4)/1e4
const report = e => self.postMessage({type:'error',message:String(e?.message || e).slice(0,240)})

async function initialize(delegate) {
  const {FilesetResolver,PoseLandmarker} = await import('./vendor/vision_bundle.js')
  // Resolve from the worker's own folder, including the project path on Pages.
  // Non-browser CPU tests supply a virtual filesystem rooted at '/'.
  const wasm = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',self.location.href).href)
  const canvas = new OffscreenCanvas(1,1)
  canvas.addEventListener('webglcontextlost', () => report('Lost pose rendering context.'))
  model = await PoseLandmarker.createFromOptions(wasm, {
    canvas, baseOptions:{modelAssetPath:new URL('./vendor/pose.task',self.location.href).href,delegate},
    runningMode:'VIDEO',numPoses:1,
    minPoseDetectionConfidence:.55,minPosePresenceConfidence:.55,minTrackingConfidence:.55
  })
  self.postMessage({type:'ready'})
}

self.onmessage = ({data}) => {
  if (data.type === 'init') {
    initialize(data.delegate).catch(report)
    return
  }
  if (data.type !== 'frame') return
  const {id,image,mediaMs} = data
  try {
    const t = performance.now()
    const r = model.detectForVideo(image,mediaMs)
    const ms = performance.now()-t
    const p = r.landmarks[0]?.map(a => [round(a.x),round(a.y),round(a.z),round(a.visibility ?? 1)]) || null
    const world = r.worldLandmarks[0]?.map(a => [round(a.x),round(a.y),round(a.z)]) || null
    self.postMessage({type:'result',id,p,world,ms})
  } catch (error) {
    report(error)
  } finally {
    image.close()
  }
}
