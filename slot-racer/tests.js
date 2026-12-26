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
  for(const T of tracks.filter(t=>t.x)){const R=run(T,[{lane:0},{lane:1}],2,[.4,.36],200),[a,b]=R.cars;
    A.equal(a.crashes+b.crashes,0,T.def.id);A.equal(a.lane,0);A.equal(T.lanes[0].L+T.lanes[1].L,T.lanes[1].L+T.lanes[0].L);
    // each lane's slot ends where the other's begins
    const [l0,l1]=T.lanes;A.ok(Math.hypot(l0.p[T.N-1][0]-l1.p[0][0],l0.p[T.N-1][1]-l1.p[0][1])<K.STEP*1.5,T.def.id);
    A.ok(!E.onBridge(T,T.x.c),T.def.id+': X not under the bridge')}
  const R=E.createRace(tracks.find(t=>t.x),{laps:4,cars:[{lane:0}]});R.t=0;const lanes=[];
  while(R.cars[0].lap<3){const l=R.cars[0].lap;E.step(R,1/240,[.4]);if(R.cars[0].lap!==l)lanes.push(R.cars[0].lane)}
  A.deepEqual(lanes,[1,0,1]);
});
test('two cars meeting in the X collide; a car length apart they do not',()=>{
  for(const T of tracks.filter(t=>t.x)){
    const at=(gap)=>{const R=E.createRace(T,{laps:4,cars:[{lane:0},{lane:1}]});R.t=0;
      R.cars.forEach((c,n)=>{const l=T.lanes[c.lane];c.i=T.x.a-30-(n?gap:0);c.d=l.s[c.i];c.total=c.d;c.v=400});
      for(let k=0;k<120;k++)E.step(R,1/240,[400/K.VMAX,400/K.VMAX]);return R.cars.map(c=>c.crashes)};
    A.deepEqual(at(0),[1,1],T.def.id+' side by side');A.deepEqual(at(25),[0,0],T.def.id+' 100 units apart')}
});
test('after a crash in the X both cars are put back together, just past it',()=>{
  for(const T of tracks.filter(t=>t.x)){const R=E.createRace(T,{laps:4,cars:[{lane:0},{lane:1}]});R.t=0;
    R.cars.forEach(c=>{const l=T.lanes[c.lane];c.i=T.x.a-30;c.d=l.s[c.i];c.total=c.d;c.v=400});
    let t=0;while(!R.cars[0].off&&t<1){E.step(R,1/240,[.53,.53]);t+=1/240}
    A.ok(R.cars.every(c=>c.off),T.def.id);
    while(R.cars.some(c=>c.off))E.step(R,1/240,[0,0]);
    const ti=T.x.b+K.XPAST,wrap=ti>=T.N;
    R.cars.forEach((c,n)=>{A.equal(c.lap,wrap?1:0,T.def.id);A.equal(c.lane,wrap?1-n:n);A.equal(c.i,wrap?ti-T.N:ti);A.equal(c.d,T.lanes[c.lane].s[c.i]);A.equal(c.laps.length,wrap?1:0)});
    // and they drive away side by side without touching
    R.ev.length=0;let clashes=0;for(let k=0;k<240;k++){E.step(R,1/240,[.5,.5]);clashes+=R.ev.filter(e=>e.type==='clash').length;R.ev.length=0}
    A.equal(clashes,0,T.def.id)}
});
test('tracks without an X: each car keeps its lane, and side by side they never touch',()=>{
  const noX=tracks.filter(t=>!t.x);A.ok(noX.length>=2);
  for(const T of noX){const R=run(T,[{lane:0},{lane:1}],4,[.42,.42],200);
    A.ok(R.over,T.def.id);R.cars.forEach((c,n)=>{A.equal(c.lane,n);A.equal(c.crashes,0,T.def.id)});
    A.ok(Math.abs(R.cars[0].fin-R.cars[1].fin)<.05,T.def.id+': level cars finish level')}
});

// ---------- track builder ----------
const same=(a,b)=>a.t===b.t&&a.x===b.x&&a.y===b.y&&a.r===b.r;
const P=(t,x,y,r=0)=>({t,x,y,r});
// a plain ring, a figure eight over a bridge, the same with an X, and one with a bit of everything
const BOARDS={
  smallest:[P('start',1,0),P('tight',2,0,0),P('tight',2,1,1),P('straight',1,1),P('tight',0,1,2),P('tight',0,0,3)],
  sweepers:[P('sweep',0,0,3),P('start',3,0),P('sweep',4,0,0),P('sweep',4,3,1),P('straight',3,5),P('sweep',0,3,2)],
  eight:[P('start',1,0),P('tight',0,0,3),P('tight',0,1,2),P('straight',1,1),P('tight',2,0,0),P('cross',2,1),P('straight',2,2,1),P('tight',2,3,2),P('tight',3,1,0),P('straight',3,2,1),P('tight',3,3,1)],
};
BOARDS.eightX=BOARDS.eight.map(q=>q.t==='straight'&&q.y===2&&q.x===2?P('x',2,2,1):q);
BOARDS.mix=[P('start',4,0),P('chicane',5,0),P('wide',7,0),P('straight',8,2,1),P('wide',7,3,1),P('long',5,4),P('x',4,4),P('chicane',2,4,2),P('wide',0,3,2),P('straight',0,2,1),P('wide',0,0,3),P('long',2,0)];
test('builder: whole boards make tracks that race cleanly',()=>{
  for(const [n,b] of Object.entries(BOARDS)){
    const code=E.encode(b),d=E.mapDef(code,n);A.ok(d,n+' is a loop: '+JSON.stringify(E.trace(b).loose));
    const T=E.buildTrack(d);A.equal(T.bridges.length,b.filter(q=>q.t==='cross').length,n);
    A.ok(1/Math.max(...T.cl.k.map(Math.abs))>K.LANE*2.5,n+' bends');A.ok(Math.abs(T.cl.k[0])<1/500,n+' start is straight');A.ok(!E.onBridge(T,0));
    A.ok(Math.hypot(T.c[0][0]-(b.find(q=>q.t==='start').x+.5)*E.G,T.c[0][1]-(b.find(q=>q.t==='start').y+.5)*E.G)<K.STEP*1.5,n+' line in the middle of the start piece');
    for(const s of [.8,.88,.94])A.equal(run(T,[cpu(s)],4).cars[0].crashes,0,n+' computer '+s);
    A.ok(run(T,[{lane:0}],2,[1],60).cars[0].crashes>0||n==='sweepers',n+' flat out');
    const [a,c]=T.lanes.map(l=>l.L);if(d.noX)A.equal(d.fair,Math.abs(a-c)/a<.005,n+' fairness');
    if(!d.noX){A.ok(Math.hypot(T.c[T.x.c][0]-d.xAt[0],T.c[T.x.c][1]-d.xAt[1])<K.STEP,n);A.ok(!E.onBridge(T,T.x.c))}}
});
test('builder: the bridge goes over the way its piece says',()=>{
  for(const r of [0,1]){const T=E.buildTrack(E.mapDef(E.encode(BOARDS.eight.map(q=>q.t==='cross'?{...q,r}:q)),'e')),b=T.bridges[0],m=(b.a+b.b)/2;
    A.equal(Math.abs(T.c[m+3][0]-T.c[m-3][0])>12,r===0)}
});
test('builder: codes round-trip, one per layout, and bad ones are refused',()=>{
  for(const b of Object.values(BOARDS)){const c=E.encode(b),d=E.decode(c);A.equal(d.length,b.length);A.equal(E.encode(d.reverse()),c);A.ok(b.every(q=>d.some(p=>same(p,q))))}
  const ok=E.encode(BOARDS.smallest);
  for(const bad of [null,'','1','2'+ok.slice(1),ok+'0',ok+'00',ok+ok.slice(1),'1zz','1ZZ','1<b',E.encode([P('straight',0,0)]),E.encode([P('start',0,0),P('sweep',9,5)]),E.encode([P('start',0,0),P('x',1,0),P('x',2,0)])])A.equal(E.decode(bad),null,String(bad));
  A.ok(E.decode(E.encode([P('start',0,0)])),'unfinished boards decode');A.equal(E.mapDef(E.encode([P('start',0,0)]),'u'),null,'but make no track');
});
test('builder: loose ends and separate loops are not a track',()=>{
  A.equal(E.trace(BOARDS.smallest.slice(0,-1)).loose.length,2);
  const two=BOARDS.smallest.concat(BOARDS.smallest.map(q=>({...q,x:q.x+4,t:q.t==='start'?'straight':q.t,r:q.t==='start'?0:q.r}))),R=E.trace(two);
  A.equal(R.loose.length,0);A.ok(R.closed);A.ok(!R.ok);
});
test('builder: every piece, every way round, keeps its road inside its squares and meets the middle of a side',()=>{
  for(const t of E.TYPES)for(let r=0;r<E.PIECES[t].rot;r++){const S=E.shape(t,r);A.equal(S.cells.length,new Set(S.cells.map(String)).size);
    for(const w of S.ways){let len=0,prev=w.p(0);
      for(const [e,q] of [[w.a,w.p(0)],[w.b,w.p(1)]]){const m=[(e[0]+.5+[.5,0,-.5,0][e[2]])*E.G,(e[1]+.5+[0,.5,0,-.5][e[2]])*E.G];A.ok(Math.hypot(q[0]-m[0],q[1]-m[1])<1e-6,t+r)}
      for(let k=1;k<=400;k++){const q=w.p(k/400);len+=Math.hypot(q[0]-prev[0],q[1]-prev[1]);prev=q;A.ok(S.cells.some(c=>q[0]>=c[0]*E.G-1e-6&&q[0]<=(c[0]+1)*E.G+1e-6&&q[1]>=c[1]*E.G-1e-6&&q[1]<=(c[1]+1)*E.G+1e-6),t+r)}
      A.ok(Math.abs(len-w.len)<w.len*.03,`${t}: ${len} against ${w.len}`)}}
});
test('builder: a tapped piece snaps to the road, and tapping again turns it',()=>{
  const b=[P('start',4,2)];
  for(const t of E.TYPES.slice(1)){const [q]=E.placements(b,t,5,2);A.equal(q.joins,1,t);A.equal(E.trace(b.concat(q)).loose.length,t==='cross'?4:2,t);
    const turns=E.turnings(b,t,5,2);A.ok(turns.length>1,t);A.ok(turns.every(p=>E.occupy(b.concat(p))),t)}
  // the last gap fills itself the right way round
  for(const q of BOARDS.smallest.slice(1))A.ok(same(E.placements(BOARDS.smallest.filter(p=>p!==q),q.t,q.x,q.y)[0],q));
});
test('builder: random boards that close always make a track the computer can finish',()=>{
  const rnd=seeded(11);let made=0;
  for(let n=0;n<4000&&made<60;n++){let b=[P('start',2+Math.floor(rnd()*6),Math.floor(rnd()*6))];
    for(let k=0;k<34;k++){const R=E.trace(b);if(!R.loose.length)break;const e=R.loose[0],x=e[0]+[1,0,-1,0][e[2]],y=e[1]+[0,1,0,-1][e[2]];
      const c=E.TYPES.slice(1).filter(t=>t!=='x'||!b.some(q=>q.t==='x')).flatMap(t=>E.placements(b,t,x,y)).filter(q=>q.joins&&q.score>0);if(!c.length)break;
      c.sort((p,q)=>q.joins-p.joins);b.push(c[0].joins>1?c[0]:c[Math.floor(rnd()*c.length)])}
    const d=E.mapDef(E.encode(b),'r');if(!d)continue;made++;const T=E.buildTrack(d);
    A.equal(T.bridges.length,b.filter(q=>q.t==='cross').length,d.map);
    const R=run(T,[cpu(.94)],2);A.ok(R.over,d.map);A.equal(R.cars[0].crashes,0,d.map)}
  A.ok(made>=30,made+' boards closed');
});
