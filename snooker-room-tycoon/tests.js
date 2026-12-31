// Run with: node --test snooker-room-tycoon/tests.js
const {test}=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const m={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(m);
const E=m.exports;
const start=seed=>{const S=E.newClub('Test',seed);for(const a of[['old',1,3,0],['old',6,3,0],['pool',2,7,0],['wc',10,6,3],['bench',5,0,0]])assert.equal(E.buy(S,...a),null,a.join());return S};
const fair=(S,k=1)=>{for(const t of E.tables(S))t.price=Math.round(E.fairPrice(S,t)*k)};
const day=(S,each)=>{while(S.phase==='open'||S.phase==='closing'){E.tick(S,.25);each?.(S)}};
const upkeep=S=>{for(const t of E.tables(S))if(t.wear>.5&&S.cash>1200)E.recover(S,t.id);fair(S)};

test('where things can go',()=>{
  const S=E.newClub('Test',1);
  assert.equal(E.blocked(S,'old',1,3,0),null);
  assert.match(E.blocked(S,'old',0,3,0),/clear square/);      // against the wall
  assert.match(E.blocked(S,'old',10,3,0),/outside/);
  assert.match(E.blocked(S,'plant',1,0,0),/doorway/);
  assert.match(E.blocked(S,'plant',9,1,0),/in the way/);       // on the bar
  E.buy(S,'old',1,3,0);
  assert.match(E.blocked(S,'plant',5,4,0),/cue/);
  assert.equal(E.blocked(S,'old',6,3,0),null);                 // sharing the gap is allowed
  E.buy(S,'old',6,3,0);assert(E.shared(S,E.tables(S)[0])>0);
  assert.match(E.blocked(S,'bench',5,0,2),/get to it/);        // facing the wall
});
test('nothing can be walled in',()=>{
  const S=E.newClub('Test',1);S.cash=1e6;
  for(let x=0;x<12;x++)for(const k of['plant'])if(!E.blocked(S,k,x,2,0))E.buy(S,k,x,2,0);
  const p=E.grid(S);let gap=0;for(let x=0;x<12;x++)gap+=p.free(x,2);
  assert(gap>=1,'the bar can still be reached');
});
test('buying, selling and moving keep the books straight',()=>{
  const S=start(2),c=S.cash;
  assert.equal(E.sell(S,E.bar(S).id),'You can’t sell the bar');
  const t=E.tables(S)[0],r=E.resale(t);assert(r<E.KINDS.old.cost);assert.equal(E.sell(S,t.id),null);assert.equal(S.cash,c+r);
  S.cash=10;assert.match(E.buy(S,'club',1,3,0),/afford/);assert.equal(S.cash,10);
  const o=E.tables(S)[0];assert.equal(E.move(S,o.id,o.x,o.z+1,o.r),'A table needs one clear square all round');
});
test('better gear is worth more, wear is worth less',()=>{
  const S=start(3),t=E.tables(S)[0],q=E.quality(S,t),f=E.fairPrice(S,t);t.wear=0;
  E.upgrade(S,t.id,'light');assert(E.quality(S,t)>q);assert(E.fairPrice(S,t)>=f);
  const g=E.quality(S,t);t.wear=1;assert(E.quality(S,t)<g-25);
});
test('three weeks of play: money adds up, nobody walks through furniture, and it can be saved at any moment',()=>{
  let S=start(4);fair(S);assert.equal(E.openUp(S),null);
  let c=S.cash+Object.values(S.today.out).reduce((a,b)=>a+b,0)-Object.values(S.today.in).reduce((a,b)=>a+b,0);
  for(let d=0;d<21&&S.phase!=='bust';d++){
    let n=0;
    day(S,S=>{if(++n%40)return;const p=E.grid(S);assert(Number.isFinite(S.cash)&&S.rep>=0&&S.rep<=100);
      for(const q of S.parties)for(const m of q.m){assert(Number.isFinite(m.x+m.z));if(q.st==='wait'||q.st==='go'||q.st==='fun')assert(m.hide||m.do==='bar'||p.free(Math.floor(m.x),Math.floor(m.z)),`${q.st} at ${m.x},${m.z}`)}
      for(const t of E.tables(S))if(t.busy)assert(S.parties.some(q=>q.id===t.busy&&q.table===t.id))});
    const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
    assert(Math.abs(S.cash-c-sum(S.today.in)+sum(S.today.out))<.01,'books, day '+S.day);assert.equal(S.parties.length,0);
    if(S.phase==='bust')break;S=JSON.parse(JSON.stringify(S));c=S.cash;E.nextDay(S);if(S.offer)E.answer(S,d%2===0);upkeep(S);
  }
  assert(S.total.served>150);
});
test('sensible play survives five weeks, doubling the prices does not',()=>{
  const go=(seed,k)=>{const S=start(seed);fair(S,k);E.openUp(S);for(let d=0;d<49;d++){day(S);if(S.phase==='bust')return S;E.nextDay(S);if(S.offer)E.answer(S,false);if(k===1&&d<35)upkeep(S);else fair(S,k)}return S};
  for(const s of[1,2,3]){assert.notEqual(go(s,1).phase,'bust','seed '+s);assert.equal(go(s,2.2).phase,'bust','seed '+s)}
});
test('the bill shown is the bill paid, every night, and going bust',()=>{
  const S=start(5);E.openUp(S);assert.equal(S.day,1);S.cash=3000;E.borrow(S,0);assert.equal(S.cash,5000);assert.equal(E.debt(S),2300);
  const close=S=>{S.t=1379.9;S.parties=[];S.guests=[];S.goal=99;E.tick(S,.25);E.tick(S,.25)};
  const due=E.bills(S),c=S.cash;close(S);assert.equal(S.phase,'report');assert.equal(S.cash,c-due);assert.equal(S.today.out.Rent,E.ROOMS[0].rent);assert.equal(E.debt(S),2300-66);
  for(let i=0;i<40;i++){E.nextDay(S);S.offer=null;S.cash=5000;close(S);assert.equal(S.today.out.Rent,E.ROOMS[0].rent)}assert.equal(E.debt(S),0);
  for(let i=0;i<5;i++){assert.equal(S.phase,'report');E.nextDay(S);S.offer=null;S.cash=-100;close(S)}
  assert.equal(S.phase,'bust');
});
test('staff who worked today are paid today, and hiring by mistake before opening costs nothing',()=>{
  const S=start(5);E.hire(S,'clean',1);E.hire(S,'clean',-1);assert.equal(E.wages(S),0);E.openUp(S);
  E.hire(S,'bar',1);E.hire(S,'bar',1);E.hire(S,'bar',-1);E.hire(S,'bar',-1);assert.equal(S.staff.bar,0);assert.equal(E.wages(S),130);
  day(S);assert.equal(S.today.out.Wages,130);E.nextDay(S);assert.equal(E.wages(S),0);
});
test('a price change reaches the street straight away',()=>{
  const S=start(5);fair(S);E.openUp(S);E.tick(S,.1);const a=S.crowdC.local;fair(S,.4);E.tick(S,.1);assert(S.crowdC.local>a);fair(S,2);E.tick(S,.1);assert(S.crowdC.local<a);
});
test('every event and every morning visitor works',()=>{
  for(const o of E.OFFERS)for(const yes of[true,false]){const S=start(6);E.openUp(S);S.offer=o.id;assert(E.answer(S,yes).length>5);assert.equal(S.offer,null);assert(Number.isFinite(S.cash))}
  const S=start(7);S.cash=1e6;S.rep=95;S.room=3;S.layout++;
  for(const a of[['champ',13,3,0],['champ',13,7,0],['pool',18,3,0]])assert.equal(E.buy(S,...a),null);
  for(const t of E.tables(S))for(const g in t.gear)for(let i=0;i<2;i++)E.upgrade(S,t.id,g);
  E.openUp(S);
  for(const k in E.EVENTS){S.rep=95;S.cash=1e6;for(const t of E.tables(S))t.wear=0;assert.equal(E.bookEvent(S,k),null,k);day(S);E.nextDay(S);S.offer=null;day(S);assert.equal(S.held[k],1,k);assert(S.today.verdict);E.nextDay(S);S.offer=null}
  assert(S.won);
});
test('the frames on show: balls drop, better players pot more, and no ball gets lost',()=>{
  const Frame=new Function('hook','clamp',html.match(/const TOP=.*\n/)[0]+html.match(/class Frame\{[\s\S]*?\n\}\n/)[0]+'return Frame')(()=>{},(v,a=0,b=1)=>Math.max(a,Math.min(b,v)));
  const rate=(kind,skill)=>{const f=new Frame(kind);let made=0;for(let i=0;i<500;i++){
    f.down=[];const s=f.aim(skill);if(!s){f.rack();continue}f.b[0].vx=Math.cos(s.a)*s.v;f.b[0].vz=Math.sin(s.a)*s.v;f.st='roll';for(let n=0;f.st==='roll';n++){assert(n<900,'balls stop');f.roll(.03)}
    if(f.down.length&&!f.down.some(b=>b.c==='white'))made++;f.settle();
    assert.equal(f.b[0].c,'white');for(const b of f.b)assert(Math.abs(b.x)<=f.t.L+.1&&Math.abs(b.z)<=f.t.W+.15,'on the table')}return made/500};
  const low=rate('snooker',.2),high=rate('snooker',.95);
  assert(low>.12&&high>low+.04&&high<.8,`${low} ${high}`);assert(rate('pool',.35)>.3);
});
test('everyone is somebody, and always the same somebody, with something to say at every moment',()=>{
  const S=start(8);fair(S);E.openUp(S);const names=new Set();let n=0;
  day(S,S=>{if(++n%9)return;for(const p of S.parties)for(const m of p.m){
    const w=E.who(p.folk,m.look);assert.deepEqual(w,E.who(p.folk,m.look));names.add(w.name);assert(w.age>15&&w.age<90&&w.job&&w.quirk&&w.best<=147);
    const t=E.thoughts(S,p,m);assert(t.length,`${p.st} thinks nothing`);for(const[x]of t)assert(!/undefined|NaN/.test(x),x);
    assert(Number.isFinite(E.budget(S,p)));if(p.st==='play')assert(E.score(S,p)>=0)}});
  assert(names.size>25);
  const T=start(9);T.items=T.items.filter(i=>i.k!=='pool');T.layout++;fair(T,3);E.openUp(T);const why=new Set();
  day(T,S=>{for(const p of S.parties)if(p.why){why.add(p.why);assert.equal(E.thoughts(S,p,p.m[0])[0][1],-1)}});assert(why.has('nopool')&&why.has('dear'));
});
