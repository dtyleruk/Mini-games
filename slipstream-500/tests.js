// Slipstream 500 simulation tests. Run from the repo root with Node 18+:  node --test slipstream-500/tests.js
const test=require('node:test'),A=require('node:assert');
const base=require('./config.js'),Sim=require('./sim.js');
const cfgWith=f=>{const c=JSON.parse(JSON.stringify(base));f&&f(c);return c};
const run=(S,secs)=>{for(let t=0;t<secs;t+=1/60){Sim.step(S,1/60);S.events.length=0}return S};
// A field that never changes lane, all with the same top speed, lined up in one lane.
const oneLine=(n,f)=>cfgWith(c=>{c.race.cars=n;c.start.lanes=[1,1];c.start.stagger=c.start.rowGap;c.ai.think=[1e9,1e9];c.car.topSpeedSpread=0;f&&f(c)});

test('grid: 12 cars two by two, you last, nobody touching',()=>{
  const S=Sim.create(base,{seed:1}),me=S.cars[S.player];
  A.equal(S.cars.length,12);A.ok(S.cars.every(c=>c===me||c.s>me.s),'you start last');
  for(const a of S.cars)for(const b of S.cars)if(a!==b&&a.lane===b.lane)A.ok(Math.abs(a.s-b.s)>=base.track.carLength,'gap');
});

test('a car alone in clean air settles at top speed',()=>{
  const S=run(Sim.create(oneLine(1),{seed:1}),30);
  A.ok(Math.abs(S.cars[0].v-base.car.topSpeed)<.05,S.cars[0].v);
});

test('longer lines run faster, and the whole line holds together',()=>{
  const speed=n=>{const S=run(Sim.create(oneLine(n),{seed:2}),40);
    for(const c of S.cars)if(c.ahead>=0)A.ok(c.gapA<base.draft.chainGap,`line of ${n} stays together`);
    return S.cars[0].v};
  const v=[1,2,4,6].map(speed);
  for(let k=1;k<v.length;k++)A.ok(v[k]>v[k-1]+.2,`line speeds ${v.map(x=>x.toFixed(2))}`);
});

test('the draft pulls a dropped car back up to a lone car ahead',()=>{
  const S=Sim.create(oneLine(2,c=>{c.start.rowGap=22;c.start.stagger=22}),{seed:3});
  run(S,25);A.ok(S.cars[1].gapA<3,'caught up: '+S.cars[1].gapA.toFixed(1));
});

test('pulling out of a full draft into clean air fires a slingshot that gains ground',()=>{
  const S=run(Sim.create(oneLine(2),{seed:4}),15),me=S.cars[S.player];
  A.ok(me.charge>.8,'meter filled: '+me.charge.toFixed(2));
  A.ok(Sim.steer(S,S.player,1));let sl=null;
  for(let t=0;t<1&&!sl;t+=1/60){Sim.step(S,1/60);sl=S.events.find(e=>e.type==='sling');S.events.length=0}
  A.ok(sl,'slingshot event');A.ok(me.sling>base.sling.gain*.8,'boost');
  run(S,4);A.ok(me.s>S.cars[0].s,'passed the car it was drafting');
});

test('no slingshot with an empty meter',()=>{
  const S=Sim.create(oneLine(1),{seed:5});Sim.steer(S,S.player,1);
  let fired=false;for(let t=0;t<1;t+=1/60){Sim.step(S,1/60);fired||=S.events.some(e=>e.type==='sling');S.events.length=0}
  A.ok(!fired);
});

test('a press during a lane change waits for it to finish',()=>{
  const S=Sim.create(base,{seed:6}),me=S.cars[S.player],L=me.lane;   // back row, outside lane of the two
  A.ok(Sim.steer(S,S.player,1));A.equal(me.lane,L+1);
  Sim.steer(S,S.player,-1);A.equal(me.queued,-1,'queued');
  run(S,1);A.equal(me.lane,L,'and then carried out');
});

test('no lane beyond the wall or the apron',()=>{
  const S=Sim.create(base,{seed:6}),me=S.cars[S.player];
  me.lane=me.x=me.from=base.track.lanes-1;A.equal(Sim.steer(S,S.player,1),false);
  me.lane=me.x=me.from=0;A.equal(Sim.steer(S,S.player,-1),false);
});

test('a copied race plays on exactly like the original',()=>{
  const S=run(Sim.create(base,{seed:7}),20),T=Sim.clone(S);run(S,20);run(T,20);
  A.equal(JSON.stringify(S.cars),JSON.stringify(T.cars));
});

test('the same seed gives the same race',()=>{
  const a=Sim.run(base,{seed:8}),b=Sim.run(base,{seed:8});
  A.deepEqual(a.cars.map(c=>c.place),b.cars.map(c=>c.place));
});

test('a race takes about 2 minutes and everyone gets a place',()=>{
  const S=Sim.run(base,{seed:9});
  A.ok(S.done&&S.finishers.length===12);A.deepEqual([...S.cars.map(c=>c.place)].sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10,11,12]);
  const t=S.cars[S.finishers[0]].finishT;A.ok(t>100&&t<150,t);
});

test('balance: staying in your starting lane rarely wins',()=>{
  let wins=0;for(let k=0;k<40;k++)wins+=Sim.run(base,{seed:100+k}).cars[11].place===1;
  A.ok(wins<=2,`${wins} wins in 40`);
});

// Two cars side by side: an AI on the inside (lane 1) and you on the outside (lane 2).
const sideBySide=(ahead,f)=>{const c=cfgWith(c=>{c.race.cars=2;c.ai.temperaments.steady.yield=1;c.start.lanes=[1,2];c.start.stagger=0;c.ai.think=[1e9,1e9];c.car.topSpeedSpread=0;f&&f(c)});
  const S=Sim.create(c,{seed:11});S.cars[0].s=S.cars[1].s+ahead;return S};

test('squeezing in: a car level with you or behind eases off and lets you in',()=>{
  const S=sideBySide(-.3),me=S.cars[S.player],ai=S.cars[0];
  A.ok(Sim.steer(S,S.player,-1),'accepted');A.ok(S.events.some(e=>e.type==='squeeze'));A.ok(me.pending,'waiting for room');
  run(S,3);A.equal(me.lane,1,'moved in');A.ok(me.s-ai.s>=base.track.carLength-.01,'in front of it, not on top of it');
});

// Runs S for secs and returns every event it produced.
const events=(S,secs)=>{const out=[];for(let t=0;t<secs;t+=1/60){Sim.step(S,1/60);out.push(...S.events);S.events.length=0}return out};

test('driving into a car alongside bounces you back and costs you both speed',()=>{
  const S=sideBySide(1,c=>{c.contact.sideSpinMax=0;c.ai.temperaments.steady.yield=0}),me=S.cars[S.player],ai=S.cars[0],v=me.v;
  A.ok(Sim.steer(S,S.player,-1),'you go for it');
  const ev=events(S,.4),rub=ev.find(e=>e.type==='rub');
  A.ok(rub&&rub.other===0,'rubbed the AI car');A.ok(me.v<v-1&&ai.v<v,'both lost speed');
  run(S,1);A.equal(me.lane,2,'back in your lane');
});

test('leaning on a car right alongside can spin you; a spinning car slows hard and cannot steer',()=>{
  const S=sideBySide(0,c=>{c.contact.sideSpinMax=1;c.ai.temperaments.steady.yield=0}),me=S.cars[S.player];
  Sim.steer(S,S.player,-1);const ev=events(S,1);
  A.ok(ev.some(e=>e.type==='spin'&&e.car===S.player&&e.why==='side'),'spun');
  A.equal(Sim.steer(S,S.player,1),false,'no steering mid-spin');
  run(S,1.5);A.ok(me.v<=base.contact.spinFloor+.01,'slowed right down');
  run(S,6);A.equal(me.spin<=0,true,'and recovers');A.ok(me.v>me.vTop*.6,'back up to speed');
});

// You, a few metres behind one AI car in the same lane and closing at dv m/s.
const closing=(dv,f,seed=13)=>{const c=oneLine(2,c=>{c.contact.liftRange=0;f&&f(c)}),S=Sim.create(c,{seed});   // (your auto-lift off, to force the hit)run(S,3);
  const me=S.cars[S.player],a=S.cars[0];me.s=a.s-base.track.carLength-1;me.v=a.v+dv;return S};

test('a gentle bump drafts both cars along faster than clean air',()=>{
  const S=closing(1.5),me=S.cars[S.player],a=S.cars[0];
  const ev=events(S,1.2);A.ok(ev.some(e=>e.type==='bump'),'bumped');
  A.ok(me.bump>0&&a.bump>0,'both get the push');A.ok(!ev.some(e=>e.type==='spin'),'nobody spins');
  run(S,1);A.ok(a.v>a.vTop*1.01,'the car ahead is carried along above its clean-air speed');
});

test('ramming the car ahead spins it, and the car behind has to get out of the way',()=>{
  const S=closing(8),a=S.cars[0];
  const ev=events(S,.5);A.ok(ev.some(e=>e.type==='spin'&&e.car===0),'the car ahead spins');
  run(S,1.5);A.ok(a.v<a.vTop*.7,'and slows hard');
});

test('a medium bump makes the car ahead loose, without spinning it every time',()=>{
  let loose=0,spun=0;
  for(let k=0;k<30;k++){const S=closing(3.6,null,100+k),ev=events(S,.5);
    if(ev.some(e=>e.type==='spin'))spun++;else if(ev.some(e=>e.type==='loose'))loose++}
  A.ok(loose>0,'sometimes just loose');A.ok(spun<30,'not always a spin');
});

test('AI cars steer round a spinning car in their lane',()=>{
  const c=oneLine(5,c=>{c.ai.think=[.25,.55]}),S=Sim.create(c,{seed:14,playerBrain:'steady'});run(S,4);
  Sim.spinOut(S,S.cars[0],'test');const ev=events(S,6);
  A.equal(ev.filter(e=>e.type==='spin'&&e.why!=='test').length,0,'no pile-up');
});

test('a car stranded well behind the pack is slowly pulled back into the draft',()=>{
  const S=Sim.create(oneLine(7),{seed:12}),me=S.cars[S.player];run(S,15);
  const tail=S.cars[5];me.s=tail.s-base.track.carLength-100;me.v=base.car.topSpeed;me.x=me.lane=me.from=3;
  run(S,40);A.ok(tail.s-me.s-base.track.carLength<base.draft.range,'back within draft range');
});

test('after a spin at the back of the pack you get back on within about a lap',()=>{
  const c=cfgWith(c=>{c.race.laps=6}),S=Sim.create(c,{seed:301,playerBrain:'steady'}),me=S.cars[S.player];
  run(S,40);Sim.spinOut(S,me,'test');run(S,50);
  const last=Math.min(...S.cars.filter(o=>o!==me).map(o=>o.s));
  A.ok(me.s>=last-base.track.carLength-15,'back with the last car');
});

test('two cars that spin together both get back to the pack, not just the first one',()=>{
  for(const seed of [301,302,303]){
    const c=cfgWith(c=>{c.race.laps=6}),S=Sim.create(c,{seed,playerBrain:'steady'}),me=S.cars[S.player];
    run(S,40);
    const other=S.cars.filter(o=>o!==me).sort((a,b)=>a.s-b.s)[0];   // the car just ahead of you at the back
    other.s=me.s+8;other.lane=other.from=other.x=me.lane;other.v=me.v;
    Sim.spinOut(S,other,'test');Sim.spinOut(S,me,'test');run(S,60);
    const pack=Math.min(...S.cars.filter(o=>o!==me&&o!==other).map(o=>o.s));
    A.ok(other.s>=pack-base.track.carLength-15,`seed ${seed}: the first car is back`);
    A.ok(me.s>=pack-base.track.carLength-15,`seed ${seed}: and so are you (${(pack-me.s).toFixed(0)} m back)`);
  }
});

test('closing fast on the car ahead, your throttle eases off so it ends in a bump draft, not a wreck',()=>{
  for(const seed of [21,22,23,24,25]){
    const c=oneLine(2),S=Sim.create(c,{seed});run(S,3);
    const me=S.cars[S.player],a=S.cars[0];me.s=a.s-base.track.carLength-12;me.v=a.v+8;
    const ev=events(S,3);A.ok(!ev.some(e=>e.type==='spin'||e.type==='hit'||e.type==='loose'),`seed ${seed}: no wreck`);
  }
});

test('a spin with nobody steering your car still gets you back to the pack within about a lap',()=>{
  for(const seed of [300,301,302]){
    const c=cfgWith(c=>{c.race.laps=6}),S=Sim.create(c,{seed}),me=S.cars[S.player];   // nobody steers your car
    run(S,20);Sim.spinOut(S,me,'test');run(S,55);
    const last=Math.min(...S.cars.filter(o=>o!==me).map(o=>o.s));
    A.ok(me.s>=last-base.track.carLength-15,`seed ${seed}: back with the last car (${(last-me.s).toFixed(0)} m off)`);
  }
});

// ---------- championship ----------
const Champ=require('./champ.js');
test('championship points add up, and ties go to more wins then more seconds',()=>{
  const C=Champ.create(base,3),n=base.race.cars,ids=[...Array(n).keys()];
  Champ.record(C,base,ids);                              // car 0 wins, car 1 second...
  Champ.record(C,base,[1,0,...ids.slice(2)]);            // car 1 wins, car 0 second
  A.equal(C.points[0],C.points[1],'level on points');
  Champ.record(C,base,[2,1,0,...ids.slice(3)]);          // car 1 second again, car 0 third
  A.equal(C.points[1],20+16+16);A.ok(Champ.over(C));A.equal(Champ.table(C)[0],1,'car 1 leads');
  const D=Champ.create(base,3);Champ.record(D,base,[0,1,...ids.slice(2)]);Champ.record(D,base,[1,0,...ids.slice(2)]);
  D.points[0]=D.points[1]=30;D.places[0]=[1,0,...Array(n-2).fill(0)];D.places[1]=[0,2,...Array(n-2).fill(0)];
  A.equal(Champ.table(D)[0],0,'a win beats two seconds on equal points');
});

test('a saved championship reloads, and a broken or finished one is ignored',()=>{
  const C=Champ.create(base,5);Champ.record(C,base,[...Array(base.race.cars).keys()]);
  A.deepEqual(Champ.load(JSON.stringify(C),base),C);
  A.equal(Champ.load('{oops',base),null);A.equal(Champ.load(JSON.stringify({...C,races:12}),base).races,12,'a custom length reloads');
  A.equal(Champ.load(JSON.stringify({...C,races:99}),base),null,'out of range');
  const F=Champ.create(base,3);for(let k=0;k<3;k++)Champ.record(F,base,[...Array(base.race.cars).keys()]);
  A.equal(Champ.load(JSON.stringify(F),base),null,'finished seasons are not resumed');
});
