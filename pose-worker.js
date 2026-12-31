// This must remain a classic worker. The bundled vision ES module loads
// its local Emscripten runtime synchronously via importScripts().
let model, search, stills, stillsError, image, square, zoomed, startStills
const round = n => Math.round(n*1e4)/1e4
const report = e => self.postMessage({type:'error',message:String(e?.message || e).slice(0,240)})
const arrays = r => r.landmarks[0] ? {
  p:r.landmarks[0].map(a => [a.x,a.y,a.z,a.visibility ?? 1]),
  world:r.worldLandmarks[0]?.map(a => [a.x,a.y,a.z]) || null
} : null

function crop(canvas,x,y,w,h) {
  const g = canvas.context ??= canvas.getContext('2d',{alpha:false,desynchronized:true})
  g.imageSmoothingQuality = 'high'
  g.fillStyle = '#808080'
  g.fillRect(0,0,canvas.width,canvas.height)
  const scale = canvas.width/w
  g.drawImage(image,-x*scale,-y*scale,size(image)[0]*scale,size(image)[1]*scale)
  return canvas
}
// The still model only helps to find somebody. Losing it must not stop the tracking.
function endSearch(e) {
  stillsError = String(e?.message || e).slice(0,120)
  const m = stills
  stills = null
  try { m?.close() } catch {}
}
const size = i => [i.displayWidth || i.width,i.displayHeight || i.height]

const eye = {
  track(view,t) {
    if (!view) return arrays(model.detectForVideo(image,t))
    const [w,h] = size(image)
    if (zoomed?.width !== w || zoomed.height !== h) zoomed = new OffscreenCanvas(w,h)
    return arrays(model.detectForVideo(crop(zoomed,view.x*w,view.y*h,view.z*w,view.z*h),t))
  },
  // A flat picture makes the tracker let go of whatever it was following.
  forget(t) {
    const blank = new OffscreenCanvas(64,64)
    blank.getContext('2d').fillRect(0,0,64,64)
    model.detectForVideo(blank,t)
  },
  look({x,y,side}) {
    if (!stills) { startStills(); return undefined }
    square ??= new OffscreenCanvas(448,448)
    try { return arrays(stills.detect(crop(square,x,y,side,side))) }
    catch (e) { endSearch(e); return undefined }
  }
}

async function initialize(delegate) {
  const [{FilesetResolver,PoseLandmarker},{PlayerSearch}] = await Promise.all([
    import('./vendor/vision_bundle.js'),import('./player-search.js?v=60')])
  // Resolve from the worker's own folder, including the project path on Pages.
  // Non-browser CPU tests supply a virtual filesystem rooted at '/'.
  const wasm = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',self.location.href).href)
  const create = (runningMode,lost) => {
    const canvas = new OffscreenCanvas(1,1)
    canvas.addEventListener('webglcontextlost',lost)
    return PoseLandmarker.createFromOptions(wasm, {
      canvas, baseOptions:{modelAssetPath:new URL('./vendor/pose.task',self.location.href).href,delegate},
      runningMode,numPoses:1,
      minPoseDetectionConfidence:.55,minPosePresenceConfidence:.55,minTrackingConfidence:.55
    })
  }
  model = await create('VIDEO',() => report('Lost pose rendering context.'))
  // The still model finds a distant player. It costs memory, so it waits
  // until somebody has to be looked for.
  startStills = () => {
    startStills = () => {}
    create('IMAGE',() => endSearch('Lost search rendering context.')).then(m => { stills = m },endSearch)
  }
  search = new PlayerSearch(eye)
  self.postMessage({type:'ready'})
}

self.onmessage = ({data}) => {
  if (data.type === 'init') {
    initialize(data.delegate).catch(report)
    return
  }
  if (data.type !== 'frame') return
  const {id,mediaMs} = data
  image = data.image
  try {
    const t = performance.now(), [w,h] = size(image)
    const r = search.update({w,h,t:mediaMs})
    const ms = performance.now()-t
    const p = r.p?.map(a => a.map(round)) || null
    const world = r.world?.map(a => a.map(round)) || null
    if (r.search?.state === 'starting' && stillsError) r.search = {...r.search,state:'off',reason:stillsError}
    self.postMessage({type:'result',id,p,world,ms,search:r.search})
  } catch (error) {
    report(error)
  } finally {
    image.close()
    image = null
  }
}
