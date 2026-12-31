// Opponents are fictional. Style, distance, attack preference and dominant
// side affect play. The portrait parameters also drive the in-ring model.
const skins=[
 ['#b44d30','#fa8840','#ffce70','#572131','#2a192b'],
 ['#cf7850','#faab69','#ffe5a2','#773b39','#352134'],
 ['#783b30','#b85d38','#ffad5d','#401e29','#1b1626'],
 ['#563034','#97503a','#eb8956','#301a27','#171527'],
 ['#9b5332','#e28a45','#ffcc71','#512538','#27192a']
]
export const vermilion=['#c73522','#491426','#8a1c24','#ff5929','#ffb146']
export const palettes={
 jade:['#117d74','#103749','#155363','#29c0a1','#89f5c8'],
 gold:['#c78118','#4c2616','#8b4f16','#f8b427','#ffeb9f'],
 violet:['#8348ce','#2d1c51','#52338a','#bb80ff','#ffd0f7'],
 blue:['#2459be','#101738','#193679','#489df8','#93edff'],
 white:['#d6c4a0','#3f3042','#918474','#fff2c6','#ffffff'],
 ink:['#2b3550','#080b14','#151e32','#52638d','#bed4ed'],
 rust:['#b8341a','#411a27','#782124','#ec5326','#ffbe6b'],
 rose:['#c02455','#49122b','#791936','#fb537a','#ffcdae'],
 switch:['#19a097','#052337','#0e5059','#4ad1c4','#fff0c2'],
 arctic:['#457ad5','#151b3e','#27447c','#86dffd','#e5fffe'],
 cardinal:['#920a2c','#260d19','#500f26','#ec1846','#ffcf91'],
 crown:['#202331','#05080d','#171421','#514556','#ffd681'],
 pearl:['#c1c2ea','#27182f','#73638e','#fff4e2','#fffcff']
}
// id, name, tactical family, skin, cut, facial hair, kit, height in ring
// units, favoured side, hook bias, tempo, visible tactical wrinkle.
const entries=[
 ['flint','Flint','flint',2,'shave',1,'rust',8,0,.11,1,'Presses with hooks. Interrupt the windup.'],
 ['vex','Vex','vex',1,'crest',0,'blue',-15,1,-.12,1,'Chases the outside angle. Work the middle.'],
 ['rook','Rook','rook',0,'crop',1,'jade',0,0,0,1,'Waits for a miss. Watch for the shoulder fake.'],
 ['atlas','Atlas','atlas',3,'shave',2,'gold',-19,0,.10,1,'Attacks under your guard. Slip the blue straight.'],
 ['vale','Vale','vale',4,'braid',0,'violet',0,1,.03,1,'Switches lead and tempo. Watch for a third shot.'],
 ['reece','Reece Donovan','flint',1,'ginger',3,'jade',5,0,-.20,1.11,'Loves a double jab. Wait for the second.'],
 ['marcus','Marcus Cole','vale',3,'fade',1,'white',-12,1,.05,.98,'Draws the counter. Never gives you the same look twice.'],
 ['gate','Pete Gates','rook',1,'shave',0,'blue',10,0,.02,1.16,'Drops his guard after a feint. Pick the gap.'],
 ['albie','Albie Starr','flint',1,'crop',0,'gold',15,1,-.11,1.14,'Walks straight in. Keep him at the end of your jab.'],
 ['dev','Dev Singh','vex',4,'bun',2,'white',-9,0,-.03,1.10,'Quick exit to his right. Track the chest.'],
 ['maurice','Maurice Blake','atlas',3,'fade',0,'rose',-6,1,-.20,1.13,'Alternates body and head. Slip as he drops.'],
 ['toby','Toby King','rook',1,'crest',3,'rust',-10,1,.12,1.08,'Lures you with an open side. Take one shot and reset.'],
 ['pavel','Pavel Marek','atlas',1,'crop',2,'ink',4,0,.01,1.05,'Compact. Watch the elbows for body shots.'],
 ['harry','Harry John','flint',2,'curl',0,'blue',-4,0,.11,1.03,'Comes out swinging. Make him miss the first hook.'],
 ['nabil','Nabil Said','vex',4,'shave',1,'gold',7,0,-.08,1.04,'Slides outside. Change levels when he moves.'],
 ['archie','Archie Rice','vale',1,'ginger',0,'violet',-8,1,.12,1.07,'Gets quicker in pairs. Slip then cover.'],
 ['teo','Teo Luna','vex',0,'crop',3,'rose',0,1,.11,1.03,'Moves his head after your second punch up top.'],
 ['sully','Sully Wood','flint',1,'shave',2,'white',18,1,.18,.98,'Walks through light flurries. Hit and move.'],
 ['joss','Joss Amoah','rook',3,'braid',1,'blue',-20,0,-.14,1.04,'Long counter jab. Stay patient between his feints.'],
 ['coast','Coast Powell','vale',2,'fade',2,'ink',-3,0,.06,1.04,'Follows a slow single with a sharp burst.'],
 ['lewis','Lew Mason','flint',1,'crest',1,'jade',-12,0,.04,.99,'Fast on the follow-up. Keep the spare hand high.'],
 ['grey','Dion Grey','rook',2,'shave',0,'violet',12,1,.14,.98,'Wants you reaching. Don’t chase the first twitch.'],
 ['farid','Farid Din','atlas',4,'crop',2,'blue',-4,0,-.09,1.02,'Often goes low off the jab. Don’t plant your feet.'],
 ['owen','Owen Griffiths','vex',1,'curl',3,'ink',-16,0,-.15,.99,'Sneaks in a straight on the way back across.'],
 ['tony','Tony Day','flint',0,'bun',0,'rose',7,1,-.14,.96,'Closes fast. Step in with a clean first shot.'],
 ['mace','Mace Bennett','atlas',2,'curl',1,'white',13,1,.08,.96,'Digs to the ribs then looks for a high hook.'],
 ['lev','Lev Roman','rook',1,'shave',3,'gold',-8,0,.16,.96,'Counter hooks. Let him go first.'],
 ['dari','Darius Foale','vale',3,'curl',0,'rust',-15,0,-.10,.98,'Changes lead. Never assume the second punch.'],
 ['santi','Santi Alba','vex',4,'crest',1,'jade',-9,1,.09,.94,'Small target up top. Catch him across the body.'],
 ['bird','Jak Bird','flint',2,'braid',2,'gold',-1,0,.16,.93,'Throws in threes when you run low on stamina.'],
 ['north','Ollie North','rook',1,'ginger',2,'ink',-13,1,.01,.97,'Takes a half beat before answering. Don’t rush in.'],
 ['iyad','Iyad Kamal','atlas',4,'shave',0,'violet',8,0,-.04,.94,'Hits the body with either hand. Duck with your guard up.'],
 ['luke','Luke Collins','vale',0,'fade',3,'gold',-11,1,.08,.93,'Can switch and lead from either side.']
]
// Shoulder build, jaw shape, brow angle, trunk design and stance offset.
const shapes={
 flint:[1.08,1.02,2,2,8],vex:[.93,.93,1,1,-5],rook:[1,1,0,0,0],
 atlas:[1.11,.97,1,3,9],vale:[.97,.93,3,2,-6],
 reece:[.99,1.02,1,0,6],marcus:[1.04,.96,3,3,-4],gate:[1.08,1.01,0,1,8],
 albie:[.94,1.1,1,0,-6],dev:[.93,1.04,1,1,1],maurice:[1.01,.98,3,0,1],
 toby:[.95,.96,2,2,5],pavel:[1.09,1.02,0,3,11],harry:[1.05,.94,2,2,8],
 nabil:[.96,.93,1,3,-7],archie:[.98,1.01,3,0,4],teo:[.93,1.04,1,1,4],
 sully:[1.11,.96,0,3,12],joss:[.94,1.06,3,2,-7],coast:[.93,1.01,0,1,0],
 lewis:[.97,1.03,1,2,5],grey:[1.06,1.06,0,3,3],farid:[1.08,.92,0,1,-1],
 owen:[.92,1,3,1,-5],tony:[1.03,1.04,2,2,4],mace:[1.11,1.02,0,2,11],
 lev:[1.04,1.06,3,0,4],dari:[.97,.98,0,2,-4],santi:[.92,.95,1,3,-7],
 bird:[1.09,.99,2,1,10],north:[.97,1.06,1,3,2],iyad:[1.02,.98,2,2,4],luke:[.96,.96,3,0,-2]
}
export const fighters=Object.fromEntries(entries.map(([id,name,style,skin,hair,beard,kit,height,south,hook,tempo,tip])=>[id,
 {id,name,style,shape:shapes[id],skin:skins[skin],hair,beard,kit:palettes[kit],height,south,hook,tempo,tip}]))
export const opponent=id=>Object.hasOwn(fighters,id)?fighters[id]:fighters.rook

// A full free-sparring rotation before repeats, including across the
// boundary between two draws. Never change a scheduled story opponent.
export function drawOpponents(random=Math.random){
 const left=[]
 let last
 return ()=>{
  if(!left.length)left.push(...Object.keys(fighters))
  const eligible=left.length===1?left:left.filter(id=>id!==last)
  last=eligible[Math.floor(random()*eligible.length)]
  left.splice(left.indexOf(last),1)
  return last
 }
}
