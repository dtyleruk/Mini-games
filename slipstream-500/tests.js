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

test('you cannot move into a car alongside; a press during a move waits for it to finish',()=>{
  const S=Sim.create(base,{seed:6}),me=S.cars[S.player],L=me.lane;  // back row, outside: a car alongside on the inside
  A.equal(Sim.steer(S,S.player,-1),false);A.ok(S.events.some(e=>e.type==='blocked'));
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
const sideBySide=ahead=>{const c=cfgWith(c=>{c.race.cars=2;c.ai.temperaments.steady.yield=1;c.start.lanes=[1,2];c.start.stagger=0;c.ai.think=[1e9,1e9];c.car.topSpeedSpread=0});
  const S=Sim.create(c,{seed:11});S.cars[0].s=S.cars[1].s+ahead;return S};

test('squeezing in: a car level with you or behind eases off and lets you in',()=>{
  const S=sideBySide(-.3),me=S.cars[S.player],ai=S.cars[0];
  A.ok(Sim.steer(S,S.player,-1),'accepted');A.ok(S.events.some(e=>e.type==='squeeze'));A.ok(me.pending,'waiting for room');
  run(S,3);A.equal(me.lane,1,'moved in');A.ok(me.s-ai.s>=base.track.carLength-.01,'in front of it, not on top of it');
});

test('a car ahead of you alongside still blocks you, and says which one',()=>{
  const S=sideBySide(2);
  A.equal(Sim.steer(S,S.player,-1),false);
  const e=S.events.find(e=>e.type==='blocked');A.ok(e&&e.by===0,'blocked by the AI car');
});

test('a car stranded well behind the pack is slowly pulled back into the draft',()=>{
  const S=Sim.create(oneLine(7),{seed:12}),me=S.cars[S.player];run(S,15);
  const tail=S.cars[5];me.s=tail.s-base.track.carLength-100;me.v=base.car.topSpeed;me.x=me.lane=me.from=3;
  run(S,40);A.ok(tail.s-me.s-base.track.carLength<base.draft.range,'back within draft range');
});
