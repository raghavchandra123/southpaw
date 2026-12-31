import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {QRCode} from '../qr-tools.js'
import {newSecret} from '../room.js'

const page='https://example.invalid/southpaw/phone.html#'
test('the pairing address makes a small code that a phone reads from across a room',()=>{
 for(let i=0;i<40;i++)assert.ok(QRCode.create(page+newSecret(),{errorCorrectionLevel:'M'}).modules.size<=37)
})
test('the code is drawn exactly as a published decoder has confirmed',()=>{
 const {modules}=QRCode.create(page+'AAAAAAAAAAAAAAAAAAAAAA',{errorCorrectionLevel:'M'})
 assert.equal(createHash('sha256').update(modules.data).digest('hex'),'d22dc15c2165e86b29bdf5c28de0d1399f1826c81543709fb6b33509d4e811d5')
})
