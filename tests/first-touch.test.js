import test from 'node:test'
import assert from 'node:assert/strict'
import {FirstTouch} from '../first-touch.js'

function sound(state){
 return {ctx:state?{state}:undefined,asked:0,async unlock(){this.asked++;this.ctx??={state:'suspended'};if(this.allowed)this.ctx.state='running'}}
}
test('blocked sound is announced as soon as the page is open, while he is still at the Mac, and any key or click clears it',()=>{
 const audio=sound(),sign={hidden:true};let muted=false
 const first=new FirstTouch({audio,sign,muted:()=>muted,full:()=>{}})
 first.draw(0);assert.equal(audio.asked,1);assert.equal(sign.hidden,true)
 first.draw(500);assert.equal(sign.hidden,false)
 for(let t=600;t<4000;t+=100)first.draw(t)
 assert.equal(audio.asked,1);assert.equal(sign.hidden,false)
 muted=true;first.draw(4000);assert.equal(sign.hidden,true)
 muted=false;first.draw(4100);first.draw(4600);assert.equal(sign.hidden,false)
 audio.allowed=true
 assert.equal(first.key({key:'Escape'}),false)
 assert.equal(first.key({key:' '}),true)
 first.draw(4700);assert.equal(sign.hidden,true)
 assert.equal(first.key({key:' '}),false)
})
test('allowed sound never shows the sign',()=>{
 const audio=sound(),sign={hidden:true};audio.allowed=true
 const first=new FirstTouch({audio,sign,muted:()=>false,full:()=>{}})
 for(let t=0;t<2000;t+=50){first.draw(t);assert.equal(sign.hidden,true)}
})
test('the first click of a visit asks for full screen, once',()=>{
 let asked=0
 const make=()=>new FirstTouch({audio:sound('running'),sign:{hidden:true},muted:()=>false,full:()=>asked++})
 const on=(...names)=>({closest:q=>q.split(',').some(s=>names.includes(s))?{}:null})
 let first=make();first.click(on('button'));first.click(on('button'))
 assert.equal(asked,1)
 first=make();first.click(on('select'));assert.equal(asked,1)
 first.click(on());assert.equal(asked,2)
 first=make();first.click(on('#full'));first.click(on());assert.equal(asked,2)
 first=make();first.changed();first.click(on());assert.equal(asked,2)
})
