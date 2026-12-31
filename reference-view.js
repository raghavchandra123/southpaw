// The punch detectors learned from a phone's 16:9 crop at 1x. Express a wider
// picture in that same view, so a small body is not mistaken for a turned one.
// `edges` (left, right, top, bottom) are the true picture's borders in it.
export function referenceView(f){
 const {aspect,p,source}=f,zoom=f.zoom>0?f.zoom:1
 if(source==='mac'||!(aspect>0))return f
 const upright=aspect<1,old=upright?9/16:16/9
 const kx=(upright?aspect/old:1)/zoom,ky=(upright?1:old/aspect)/zoom
 if(Math.abs(kx-1)<.01&&Math.abs(ky-1)<.01)return f
 return {...f,aspect:old,edges:[.5-.5*kx,.5+.5*kx,.5-.5*ky,.5+.5*ky],
  p:p&&p.map(([x,y,z,...rest])=>[.5+(x-.5)*kx,.5+(y-.5)*ky,z*kx,...rest])}
}
