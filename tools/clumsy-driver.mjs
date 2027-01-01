// Drives like a beginner: late, holding keys down, misjudging corners. Run it after every change to the handling.
// Usage: node tools/clumsy-driver.mjs
const u=new URL('..',import.meta.url).href; const {createStage}=await import(u+'src/core/stage.js'),{Run}=await import(u+'src/core/run.js'),d=(await import(u+'stages/test.js')).default;
const st=createStage(d), open={...st,solidNear:()=>[]};
console.log('HOLD THE RIGHT KEY on a straight, gas on. after 0.5 s / 1.0 s: turned, slide');
for(const help of ['full','light','off']) for(const v of [15,25,40]) for(const hb of [0,1]){
  const r=new Run(open); r.help=help; r.restart({countdown:false}); const {newCar}=await import(u+'src/core/physics.js'); Object.assign(r.car,newCar(open,1480,0,v)); const h=r.car.h; Object.assign(r.controls,{right:1,gas:hb?0:1,handbrake:hb}); const out=[];
  for(let i=1;i<=120;i++){r.tick(); if(i%60==0)out.push(`${((r.car.h-h)*57.3).toFixed(0)}° slide ${(r.car.sl*57.3).toFixed(0)}° side ${r.car.d.toFixed(1)} m`);} console.log(help.padEnd(6),(v*2.237|0)+' mph',hb?'HANDBRAKE':'         ',out.join('  |  '));}
// a person: 0.25 s late, holds a key at least 0.18 s, steers by where the road is a second ahead, misjudges corner speed
function rnd(s){return()=>(s=(s*16807)%2147483647)/2147483647}
export function person(help,seed,bold){ const q=rnd(seed*7919+13),r=new Run(st); r.help=help; r.restart({countdown:false}); const seen=[]; let key=0,until=0,crash=0,off=0,brake=0,guess=1,last=-99;
  while(!r.finished&&r.time<300){ const c=r.car; seen.push({s:c.s,d:c.d,h:c.h,sl:c.sl,v:c.v,x:c.x,z:c.z}); if(seen.length>40)seen.shift(); const p=seen[Math.max(0,seen.length-31)];
    if(c.s-last>60){guess=bold+0.25*(q()-0.5);last=c.s;}
    if(r.step>=until){ const a=st.track.point(Math.min(st.track.length,p.s+6+0.75*p.v),0); let e=Math.atan2(a.x-p.x,-(a.z-p.z))-(p.h+p.sl); e=Math.atan2(Math.sin(e),Math.cos(e)); const n=Math.abs(e)>(key?0.03:0.07)?Math.sign(e):0; if(n!==key){key=n;until=r.step+14+Math.floor(q()*10);} }
    const lim=st.speedLimit(c.s+0.25*c.v)*guess; brake=c.v>lim+2; Object.assign(r.controls,{left:+(key<0),right:+(key>0),gas:+(c.v<lim),brake:+brake}); r.tick(); if(c.crash>3)crash++; if(Math.abs(c.d)>3.8)off++; }
  return [r.finishTime??300,r.resets,crash,off/120]; }
console.log('\nPERSON, average of 8: time, resets, crashes, seconds off the road');
for(const bold of [0.75,1,1.25]) for(const help of ['full','light','off']){ const a=Array.from({length:8},(_,i)=>person(help,i+1,bold)); console.log('pace',bold,help.padEnd(6),[0,1,2,3].map(k=>(a.reduce((t,x)=>t+x[k],0)/8).toFixed(1).padStart(6)).join(' ')); }
// how close solid things are
const near=[0,0,0]; for(let s=60;s<st.finish;s+=1){let m=99;for(let o=-9;o<=9;o+=3){const p=st.track.point(s,o);for(const w of st.solidNear(p.x,p.z)){const a=st.track.locate(w.x,w.z,s);m=Math.min(m,Math.abs(a.d)-w.radius);}} if(m<4.5)near[0]++;if(m<6)near[1]++;if(m<8)near[2]++;}
console.log('\nmetres of road with something solid closer than 4.5 / 6 / 8 m to the middle:',near.join(' / '),'of',st.finish-60);
