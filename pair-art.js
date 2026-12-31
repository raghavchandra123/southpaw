// Small pictures that say what to do, for people who do not read.
const logo='M12 7h21l-3 7H16l-1 3h14l-6 16H4l3-7h12l1-3H6z'
const mark=(x,y,size)=>`<g transform="translate(${x} ${y}) scale(${size/40})"><rect width="40" height="40" rx="10" fill="#24384a"/><path d="${logo}" fill="#d2ff58"/></g>`
const phone=(x,y,inside='')=>`<g transform="translate(${x} ${y})"><rect class="body" width="46" height="84" rx="9"/><path class="line" d="M18 77h10"/>${inside}</g>`
const mac=(x,y,inside='')=>`<g transform="translate(${x} ${y})"><rect class="body" x="8" width="104" height="68" rx="7"/><path class="body" d="M0 72h120l-6 9H6z"/>${inside}</g>`
const waves=(x,y,extra='')=>`<g transform="translate(${x} ${y})" class="waves"><path d="M-9-9a13 13 0 0 1 18 0"/><path d="M-17-17a24 24 0 0 1 34 0"/><path d="M-25-25a35 35 0 0 1 50 0"/><circle r="3.5"/>${extra}</g>`
const code=(x,y)=>`<g transform="translate(${x} ${y})" fill="#fafbf6"><path d="M0 0h14v14H0zM22 0h14v14H22zM0 22h14v14H0z"/><path d="M22 22h6v6h-6zM30 30h6v6h-6zM30 20h4v5h-4zM20 31h5v5h-5zM16 4h4v5h-4zM16 14h4v5h-4zM4 16h5v4H4z"/><path fill="#24384a" d="M4 4h6v6H4zM26 4h6v6H26zM4 26h6v6H4z"/></g>`
const lens='<circle cx="23" cy="34" r="12" fill="none" stroke="#fafbf6" stroke-width="4"/><circle cx="23" cy="34" r="4" fill="#fafbf6"/>'
const tap=(x,y)=>`<g transform="translate(${x} ${y})"><circle class="ring" r="15"/><circle r="7" fill="#ff6b3d"/></g>`
const cross=(x,y)=>`<g transform="translate(${x} ${y})"><circle r="13" fill="#ff6b3d"/><path d="M-5-5l10 10M5-5l-10 10" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>`
const tick=(x,y)=>`<g transform="translate(${x} ${y})"><circle r="13" fill="#d2ff58"/><path d="M-6 0l4 5 8-9" stroke="#10181e" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`
const pictures={
 scan:mac(6,14,code(42,16))+phone(132,24,'<path class="beam" d="M-6 24L-46 6M-6 44l-40 14"/><path class="frame" d="M9 30v-8h8M37 30v-8h-8M9 48v8h8M37 48v8h-8"/>'),
 openMac:mac(40,14,mark(42,16,36))+tap(127,68),
 openPhone:phone(77,8,mark(8,24,30))+tap(118,62),
 connecting:mac(4,20,mark(46,18,28))+phone(150,16,mark(9,26,28))+'<g class="dots"><circle cx="128" cy="50" r="3"/><circle cx="137" cy="50" r="3"/><circle cx="146" cy="50" r="3"/></g>',
 wifi:waves(100,76,'<path class="slash" d="M-26-36L26 6"/>'),
 same:'<g transform="translate(4 45) scale(.75)">'+mac(0,0)+phone(208,-6)+'</g>'+waves(127,42)+'<text x="127" y="92" class="ask">?</text>',
 camera:phone(77,8,lens)+tap(118,62),
 shut:phone(77,8,lens)+cross(121,40),
 another:mac(20,14,code(42,16))+'<text x="164" y="74" class="ask big">?</text>',
 stand:phone(24,18,tick(23,36))+'<g transform="translate(140 14)" class="figure"><circle cx="0" cy="12" r="10"/><path d="M0 26c-14 0-20 8-20 22v30h40V48c0-14-6-22-20-22z"/></g>',
 taken:phone(36,12,cross(23,38))+phone(118,12,tick(23,38)),
 used:mac(6,14,code(42,16))+phone(136,24,cross(23,38)),
 tabs:mac(14,10)+mac(70,22,mark(42,16,36)),
 sheets:phone(56,6)+phone(90,22,mark(8,24,30))
}
export const picture=name=>`<svg class="pairArt" viewBox="0 0 200 112" aria-hidden="true">${pictures[name]}</svg>`
export const names=Object.keys(pictures)
