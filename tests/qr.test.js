import test from 'node:test'
import assert from 'node:assert/strict'
import {QRCode,jsQR} from '../qr-tools.js'
for (const n of [312,470,880]){
 test('QR round trip at '+n+' characters',()=>{
  const input='https://example.invalid/southpaw/phone.html#'+Array.from({length:n},(_,i)=>'aQb6_-xy9'[i%9]).join('')
  const m=QRCode.create(input,{errorCorrectionLevel:'L'}).modules
  const w=(m.size+8)*5
  const bytes=new Uint8ClampedArray(w*w*4).fill(255)
  for(let i=0;i<w*w;i++){
   const r=Math.floor(i/w/5)-4,c=Math.floor(i%w/5)-4
   if(r>=0&&c>=0&&r<m.size&&c<m.size&&m.get(r,c))bytes.fill(0,i*4,i*4+3)
  }
  assert.equal(jsQR(bytes,w,w)?.data,input)
 })
}
