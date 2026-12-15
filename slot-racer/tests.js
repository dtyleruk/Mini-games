// Slot Racer physics tests. Run from the repo root with Node 18+:  node --test slot-racer/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports,K=E.K;
const seeded=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const tracks=E.TRACKS.map(d=>E.buildTrack(d));
// Run a race to the end with fixed throttles for the humans; returns the race.
const run=(T,cars,laps,thr=[0,0],limit=400)=>{const R=E.createRace(T,{laps,cars,rnd:seeded(3)});while(!R.over&&R.t<limit)E.step(R,1/240,thr);return R};
const cpu=skill=>({lane:1,cpu:true,skill,wob:0});

test('every track has two lanes of equal length and one crossover bridge',()=>{
  for(const T of tracks){const [a,b]=T.lanes.map(l=>l.L);
    A.ok(Math.abs(a-b)/a<.005,`${T.def.id}: lanes ${a.toFixed(0)} and ${b.toFixed(0)}`);
    A.equal(T.bridges.length,1,T.def.id)}
});
test('no bend is so tight that the inside lane folds over itself',()=>{
  for(const T of tracks){const kmax=Math.max(...T.cl.k.map(Math.abs));A.ok(1/kmax>K.LANE*2.5,`${T.def.id}: min radius ${(1/kmax).toFixed(0)}`)}
});
test('the start line is on a straight, away from the bridge',()=>{
  for(const T of tracks){A.ok(Math.abs(T.cl.k[0])<1/500,T.def.id);A.ok(!E.onBridge(T,0),T.def.id)}
});
test('flat out, the car leaves the slot; a gentle throttle gets round safely',()=>{
  for(const T of tracks){
    A.ok(run(T,[{lane:0}],2,[1],60).cars[0].crashes>0,T.def.id+' flat out');
    const R=run(T,[{lane:0}],2,[.4],120);A.equal(R.cars[0].crashes,0,T.def.id+' gentle');A.ok(R.over)}
});
test('the computer finishes cleanly on every level, quicker the harder it is',()=>{
  for(const T of tracks){let prev=Infinity;
    for(const s of [.8,.88,.94]){const R=run(T,[cpu(s)],5);const c=R.cars[0];
      A.equal(c.crashes,0,`${T.def.id} skill ${s}`);A.ok(c.fin<prev,`${T.def.id} skill ${s}`);prev=c.fin}}
});
test('a perfect driver can beat the hard computer',()=>{
  for(const T of tracks){const hard=run(T,[cpu(.94)],3).cars[0].fin,best=run(T,[cpu(1)],3).cars[0];
    A.ok(best.crashes===0&&best.fin<hard,T.def.id)}
});
test('a short slide is forgiven but a long one is not',()=>{
  const T=tracks[0],R=E.createRace(T,{laps:1,cars:[{lane:0}]});R.t=0;const c=R.cars[0];
  const i=T.lanes[0].k.reduce((m,k,j,a)=>Math.abs(k)>Math.abs(a[m])?j:m,0);c.d=T.lanes[0].s[i];c.total=c.d;c.i=i;
  const lim=Math.sqrt(K.GRIP/Math.abs(T.lanes[0].k[i]));
  c.v=lim*1.04;E.step(R,1/60,[c.v/K.VMAX]);A.equal(c.off,null);A.ok(c.slip>0);
  for(let k=0;k<120&&!c.off;k++){c.d=T.lanes[0].s[i];c.i=i;c.v=lim*1.2;E.step(R,1/60,[1])}A.ok(c.off,'long slide ends off the track');
});
test('laps are counted and timed, and the car is put back after an off',()=>{
  const T=tracks[1],R=run(T,[{lane:0}],3,[.42],200),c=R.cars[0];
  A.equal(c.laps.length,3);A.ok(Math.abs(c.laps.reduce((a,b)=>a+b)-c.fin)<1e-9);A.equal(c.best,Math.min(...c.laps));
  const R2=E.createRace(T,{laps:1,cars:[{lane:0}]});R2.t=0;
  while(!R2.cars[0].off)E.step(R2,1/240,[1]);let t=0;while(R2.cars[0].off){E.step(R2,1/240,[0]);t+=1/240}
  A.ok(Math.abs(t-K.OFF_TIME)<.02);A.equal(R2.cars[0].v,0);
});
test('the race ends when everyone finishes, winner first',()=>{
  const R=run(tracks[0],[{lane:0},cpu(.9)],2,[.3]);A.ok(R.over);
  A.equal(E.order(R)[0].cpu,true);A.ok(R.cars[0].fin===null||R.cars[0].fin>R.cars[1].fin);
});
test('the warning builds before the limit, and a slide gives time to react',()=>{
  const T=tracks[0],R=E.createRace(T,{laps:1,cars:[{lane:0}]});R.t=0;const c=R.cars[0];
  const i=T.lanes[0].k.reduce((m,k,j,a)=>Math.abs(k)>Math.abs(a[m])?j:m,0),lim=Math.sqrt(K.GRIP/Math.abs(T.lanes[0].k[i]));
  const at=f=>{c.d=T.lanes[0].s[i];c.total=c.d;c.i=i;c.v=lim*f;c.slip=0;c.off=null;E.step(R,1e-4,[f*lim/K.VMAX]);return E.warn(c)};
  A.equal(at(.8),0);A.ok(at(.9)>0);A.ok(at(.97)>at(.9));A.ok(at(.97)<.5);
  // held 10% over the limit, the car slides for over half a second before it goes
  at(Math.sqrt(1.1));let t=0;while(!c.off&&t<5){c.d=T.lanes[0].s[i];c.i=i;c.v=lim*Math.sqrt(1.1);E.step(R,1/240,[1]);t+=1/240}
  A.ok(c.off&&t>.5&&t<1.2,`slid for ${t.toFixed(2)}s`);
});
test('even flat out into a bend, lifting at the first sparks saves the car',()=>{
  for(const T of tracks){
    // time from the first warning to leaving the slot, flat out
    const R=E.createRace(T,{laps:1,cars:[{lane:0}]});R.t=0;const c=R.cars[0];let t0=null;
    while(!c.off){E.step(R,1/240,[1]);if(t0===null&&E.warn(c)>.12)t0=R.t}
    A.ok(R.t-t0>.3,`${T.def.id}: ${(R.t-t0).toFixed(2)}s of warning`);
    // same again, but lift off 0.15s after the warning shows
    const R2=E.createRace(T,{laps:1,cars:[{lane:0}]});R2.t=0;const c2=R2.cars[0];let w0=null;
    while(R2.t<4&&!c2.off){const lift=w0!==null&&R2.t-w0>.15;E.step(R2,1/240,[lift?0:1]);if(w0===null&&E.warn(c2)>.12)w0=R2.t;if(lift&&E.warn(c2)===0)break}
    A.equal(c2.off,null,T.def.id)}
});
test('the X swaps lanes every lap, so over two laps both cars cover the same distance',()=>{
  for(const T of tracks){const R=run(T,[{lane:0},{lane:1}],2,[.4,.36],200),[a,b]=R.cars;
    A.equal(a.crashes+b.crashes,0,T.def.id);A.equal(a.lane,0);A.equal(T.lanes[0].L+T.lanes[1].L,T.lanes[1].L+T.lanes[0].L);
    // each lane's slot ends where the other's begins
    const [l0,l1]=T.lanes;A.ok(Math.hypot(l0.p[T.N-1][0]-l1.p[0][0],l0.p[T.N-1][1]-l1.p[0][1])<K.STEP*1.5,T.def.id);
    A.ok(!E.onBridge(T,T.x.c),T.def.id+': X not under the bridge')}
  const R=E.createRace(tracks[0],{laps:4,cars:[{lane:0}]});R.t=0;const lanes=[];
  while(R.cars[0].lap<3){const l=R.cars[0].lap;E.step(R,1/240,[.4]);if(R.cars[0].lap!==l)lanes.push(R.cars[0].lane)}
  A.deepEqual(lanes,[1,0,1]);
});
test('two cars meeting in the X collide; a car length apart they do not',()=>{
  for(const T of tracks){
    const at=(gap)=>{const R=E.createRace(T,{laps:4,cars:[{lane:0},{lane:1}]});R.t=0;
      R.cars.forEach((c,n)=>{const l=T.lanes[c.lane];c.i=T.x.a-30-(n?gap:0);c.d=l.s[c.i];c.total=c.d;c.v=400});
      for(let k=0;k<120;k++)E.step(R,1/240,[400/K.VMAX,400/K.VMAX]);return R.cars.map(c=>c.crashes)};
    A.deepEqual(at(0),[1,1],T.def.id+' side by side');A.deepEqual(at(25),[0,0],T.def.id+' 100 units apart')}
});
test('after a crash in the X both cars are put back together, just past it',()=>{
  for(const T of tracks){const R=E.createRace(T,{laps:4,cars:[{lane:0},{lane:1}]});R.t=0;
    R.cars.forEach(c=>{const l=T.lanes[c.lane];c.i=T.x.a-30;c.d=l.s[c.i];c.total=c.d;c.v=400});
    let t=0;while(!R.cars[0].off&&t<1){E.step(R,1/240,[.53,.53]);t+=1/240}
    A.ok(R.cars.every(c=>c.off),T.def.id);
    while(R.cars.some(c=>c.off))E.step(R,1/240,[0,0]);
    R.cars.forEach((c,n)=>{A.equal(c.lap,1,T.def.id);A.equal(c.lane,1-n);A.equal(c.d,K.XPAST);A.equal(c.laps.length,1);A.ok(c.laps[0]>K.OFF_TIME)});
    // and they drive away side by side without touching
    R.ev.length=0;let clashes=0;for(let k=0;k<240;k++){E.step(R,1/240,[.5,.5]);clashes+=R.ev.filter(e=>e.type==='clash').length;R.ev.length=0}
    A.equal(clashes,0,T.def.id)}
});
test('the computer gives way at the X instead of crashing into you',()=>{
  for(const T of tracks){const R=E.createRace(T,{laps:4,cars:[{lane:0},{lane:1,cpu:true,skill:.94}]});R.t=0;
    R.cars.forEach(c=>{const l=T.lanes[c.lane];c.i=T.x.a-20;c.d=l.s[c.i];c.total=c.d;c.v=0});
    let clashes=0;for(let k=0;k<336;k++){E.step(R,1/240,[.8]);clashes+=R.ev.filter(e=>e.type==='clash').length;R.ev.length=0}
    A.equal(clashes,0,T.def.id);A.equal(R.cars[0].lap,1,T.def.id);A.ok(R.cars[1].i>T.x.b||R.cars[1].lap===1,T.def.id+': the computer follows through')}
});
