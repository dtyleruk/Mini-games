// Run with: node --test snooker-room-tycoon/tests.js
const {test}=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const m={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(m);
const E=m.exports;
const start=seed=>{const S=E.newClub('Test',seed);for(const a of[['old',1,3,0],['old',6,3,0],['pool',2,7,0],['bench',5,0,0]])assert.equal(E.buy(S,...a),null,a.join());return S};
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
      for(const q of S.parties)for(const m of q.m){assert(Number.isFinite(m.x+m.z));if(q.st==='wait'||q.st==='go'||q.st==='fun')assert(m.hide||m.do==='bar'||q.oche||p.free(Math.floor(m.x),Math.floor(m.z)),`${q.st} at ${m.x},${m.z}`)}
      for(const t of E.tables(S))if(t.busy)assert(S.parties.some(q=>q.id===t.busy&&q.table===t.id))});
    const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
    assert(Math.abs(S.cash-c-sum(S.today.in)+sum(S.today.out))<.01,'books, day '+S.day);assert.equal(S.parties.length,0);
    if(S.phase==='bust')break;S=JSON.parse(JSON.stringify(S));c=S.cash;E.nextDay(S);if(S.offer)E.answer(S,d%2===0);upkeep(S);
  }
  assert(S.total.served>150);
});
test('sensible play survives seven weeks, silly prices do not',()=>{
  const go=(seed,k)=>{const S=start(seed);fair(S,k);E.openUp(S);for(let d=0;d<49;d++){day(S);if(S.phase==='bust')return S;E.nextDay(S);if(S.offer)E.answer(S,false);if(k===1&&d<35)upkeep(S);else fair(S,k)}return S};
  for(const s of[1,2,3]){assert.notEqual(go(s,1).phase,'bust','seed '+s);assert.equal(go(s,2.2).phase,'bust','seed '+s)}
});
test('the bill shown is the bill paid, every night, and going bust',()=>{
  const S=start(5);E.openUp(S);assert.equal(S.day,1);S.cash=3000;E.borrow(S,0);assert.equal(S.cash,5000);assert.equal(E.debt(S),2300);
  const close=S=>{S.t=1379.9;S.parties=[];S.guests=[];S.did=E.GOALS.map(g=>g.id);E.tick(S,.25);E.tick(S,.25)};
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
  const S=start(7);S.cash=1e6;S.rep=95;S.room=S.shape=3;S.layout++;
  for(const a of[['champ',13,3,0],['champ',13,7,0],['pool',18,3,0],['darts',0,12,1]])assert.equal(E.buy(S,...a),null);
  for(const t of E.tables(S))for(const g in t.gear)for(let i=0;i<2;i++)E.upgrade(S,t.id,g);
  E.openUp(S);
  S.dues=3;for(let i=0;i<6;i++)E.addRegular(S,'local',900+i*41,90);
  for(const k in E.EVENTS){S.rep=95;S.cash=1e6;for(const r of E.ours(S))r.love=90;for(const t of E.tables(S))t.wear=0;assert.equal(E.bookEvent(S,k),null,k);day(S);E.nextDay(S);S.offer=null;day(S);assert.equal(S.held[k],1,k);assert(S.today.verdict);E.nextDay(S);S.offer=null}
  assert(S.won);
});
test('frames: every one finishes with a winner, no ball gets lost, and better players win more',()=>{
  let q=1;const rand=()=>(q=q*16807%2147483647)/2147483647;
  const go=(kind,a,b,n)=>{let won=0,made=0,shots=0;for(let i=0;i<n;i++){const f=E.rack(kind);f.turn=i%2;
    for(let k=0;f.over===null;k++){assert(k<220,'it ends');const s=E.takeShot(f,f.turn?b:a,rand),me=f.turn,T=E.TOP[kind];assert(s.n<700,'balls stop');E.afterShot(f,s.o,rand);shots++;made+=f.turn===me;
      assert.equal(f.b[0].c,'white');for(const b of f.b)assert(Math.abs(b.x)<=T.L+.1&&Math.abs(b.z)<=T.W+.15,'on the table')}
    if(kind==='snooker')assert(f.sc[f.over]>=f.sc[1-f.over]);won+=f.over===0}return[won/n,made/shots]};
  const[w,pots]=go('snooker',.95,.45,80);assert(w>.62,'won '+w);assert(pots>.25&&pots<.75,'potted '+pots);go('pool',.35,.35,30);
});
test('everyone is somebody, and always the same somebody, with something to say at every moment',()=>{
  const S=start(8);fair(S);E.openUp(S);const names=new Set();let n=0;
  day(S,S=>{if(++n%9)return;for(const p of S.parties)for(const m of p.m){
    const w=E.who(p.folk,m.look);assert.deepEqual(w,E.who(p.folk,m.look));names.add(w.name);assert(w.age>15&&w.age<90&&w.job&&w.quirk&&w.best<=147);
    const t=E.thoughts(S,p,m);assert(t.length,`${p.st} thinks nothing`);for(const[x]of t)assert(!/undefined|NaN/.test(x),x);
    assert(Number.isFinite(E.budget(S,p)));if(p.st==='play')assert(E.score(S,p)>=0)}});
  assert(names.size>15);
  const T=start(9);T.items=T.items.filter(i=>i.k!=='pool');T.layout++;fair(T,3);E.openUp(T);const why=new Set();
  day(T,S=>{for(const p of S.parties)if(p.why){why.add(p.why);assert.equal(E.thoughts(S,p,p.m[0])[0][1],-1)}});assert(why.has('nopool')&&why.has('dear'));
});
test('regulars come, get cross, leave for the rival and can come back',()=>{
  const S=start(11);fair(S);E.openUp(S);for(let d=0;d<21;d++){day(S);E.nextDay(S);S.offer=null;upkeep(S)}
  assert(E.ours(S).length>=1,'someone comes back');for(const r of S.regs)assert(r.love>=0&&r.love<=100);
  const r=E.addRegular(S,'club',4242,90);S.dues=2;assert(E.members(S).includes(r));day(S);E.nextDay(S);assert(S.today.in.Memberships>=2);
  E.defect(S,r);assert(!E.ours(S).includes(r));assert(!E.members(S).includes(r));
  const a=E.pull(S);S.rival.rep=90;assert(E.pull(S)<a);
});
test('the league: a whole season adds up, home and away, and the derby comes last',()=>{
  let S=start(12);fair(S);assert.match(E.joinLeague(S),/three regulars/);for(let i=0;i<4;i++)E.addRegular(S,'club',1000+i*777,95);
  assert.equal(E.joinLeague(S),null);assert.equal(E.squad(S).length,3);const P=S.league.team[0];E.pickPlayer(S,P);assert.equal(E.squad(S).length,2);E.pickPlayer(S,P);
  E.openUp(S);const seen=[];let live=0;
  while(seen.length<6){assert(S.day<60);S.cash=5000;day(S);const M=S.today.match;if(M){seen.length?assert.equal((S.day-1)%7,3,'a Thursday'):assert.equal(S.day,3,'the first is two days after joining');assert.equal(M.us,M.frames.filter(f=>f.win).length);assert.equal(M.won,M.us>1);live+=M.frames.filter(f=>f.live).length;seen.push(M);
      const rows=M.rows||S.league.rows,n=seen.length;for(const r of rows){assert.equal(r.p,n);assert.equal(r.pts,r.w*2);assert.equal(r.f+r.a,n*3)}}
    S=JSON.parse(JSON.stringify(S));E.nextDay(S);S.offer=null;upkeep(S)}
  assert(seen[5].derby&&seen[5].home);assert.equal(seen.filter(m=>m.home).length,3);assert(live>0,'home frames are played at the tables');assert.equal(S.league.season,2);assert.equal(S.league.round,0);
});
test('carpets, walls and seats wear, spoil the mood, and can be put right',()=>{
  const S=start(13);S.cash=9000;assert.equal(E.decorate(S,'carpet',2),null);const fresh=E.mood(S);fair(S);E.openUp(S);for(let d=0;d<14;d++){day(S);E.nextDay(S);S.offer=null}
  assert(S.tired.carpet>.05&&S.tired.wall>0&&E.seats(S)[0].tired>0);S.tired={carpet:1,wall:1};E.seats(S)[0].tired=1;assert(E.mood(S)<fresh-10);
  S.cash=5000;for(const k of['carpet','wall','seats'])assert.equal(E.freshen(S,k),null);assert.equal(E.shabby(S),0);
  for(const k in E.STAFF){const[t,g]=E.worthIt(S,k);assert(t.length>20&&!/NaN|undefined/.test(t),t);assert(Math.abs(g)<=1)}
});
test('a club saved before the league existed still opens and plays',()=>{
  const S=start(14);fair(S);E.openUp(S);for(let i=0;i<900;i++)E.tick(S,.25);for(const k of['regs','nextR','dues','rival','league','tired','record'])delete S[k];for(const t of E.tables(S))delete t.f;for(const p of S.parties)delete p.won;S.goal=12;for(const k of['did','side','brew'])delete S[k];
  const T=E.update(JSON.parse(JSON.stringify(S)));assert(T.did.length>=13&&T.did.includes('star3')&&!T.did.includes('derby'));day(T);assert.equal(T.phase,'report');E.nextDay(T);
});
test('a home match does not queue behind people who wandered in',()=>{
  const S=start(15);fair(S);for(let i=0;i<4;i++)E.addRegular(S,'club',1000+i*777,95);E.joinLeague(S);S.league.round=5;S.league.next=1;E.openUp(S);
  const M=S.today.match;assert(M.derby&&M.home);while(S.t<1090)E.tick(S,.25);assert.equal(S.parties.filter(p=>p.match!=null&&(p.st==='go'||p.st==='play')).length,2);
  day(S);assert(M.frames.every(f=>f.live),'the whole match is seen');assert.equal(M.final>0,true);assert(M.rows.length===4);
});
test('goal bars: always a sensible number, and full once the goal is done',()=>{
  const S=start(16);for(const g of E.GOALS)if(g.at){const[a,b]=g.at(S);assert(Number.isFinite(a)&&b>0,g.text)}
  S.rep=95;S.best=6000;S.total.served=50;S.cash=1e6;for(let i=0;i<4;i++)E.addRegular(S,'club',1000+i*777,95);
  for(const text of['Have three tables','Reach four stars','Win over three regulars','Make £5,000 profit in a day']){const g=E.GOALS.find(g=>g.text===text),[a,b]=g.at(S);assert(g.done(S)&&a>=b,text)}
});
test('members pay a fee, get money off, and are harder to lose',()=>{
  const S=start(17);fair(S);S.dues=4;const r=E.addRegular(S,'senior',4242,70),o=E.addRegular(S,'senior',5353,30);E.openUp(S);
  assert(E.isMember(S,r)&&!E.isMember(S,o));r.member=true;r.love=35;assert(E.isMember(S,r));r.love=20;assert(!E.isMember(S,r));r.love=90;
  let seen=0,n=0;for(let d=0;d<12;d++){day(S,S=>{const p=S.parties.find(p=>p.reg===r.id&&p.st==='play'&&p.match==null);if(p&&p!==n){n=p;seen++;const t=S.items.find(i=>i.id===p.table);assert(Math.abs(p.rate-t.price*.75)<.01);assert(Math.abs(p.saved-t.price*.25)<.01)}});E.nextDay(S);S.offer=null;r.love=90;upkeep(S);assert.equal(S.today.in.Memberships,E.members(S).length*4)}
  assert(seen>2);
  const a=r.love,b=o.love=40;S.offer='war';E.answer(S,false);assert.equal(r.love,a);assert(o.love<b);
});
test('a member gets the next free table',()=>{
  const S=start(18);fair(S);S.dues=2;const r=E.addRegular(S,'senior',4242,90);E.openUp(S);let n=0,late=0;
  for(let d=0;d<14;d++){day(S,S=>{const q=S.parties.find(p=>p.reg===r.id&&p.st==='wait'&&p.wait>1.5);if(q){n++;if(E.tables(S,'snooker').some(t=>!t.busy))late++}});E.nextDay(S);S.offer=null;r.love=90;upkeep(S)}
  assert(n>0&&late/n<.1,late+' of '+n);
});
test('club prices: follow quality, split by game, and leave hand-set tables alone',()=>{
  const S=start(19),[a,b,p]=E.tables(S);a.price=30;E.setAuto(S,{on:true});for(const t of[a,b,p])assert.equal(t.price,E.fairPrice(S,t));
  E.setAuto(S,{split:true});E.setAuto(S,{pool:50});assert(p.price>E.fairPrice(S,p)*1.35);assert.equal(a.price,E.fairPrice(S,a));
  E.setAuto(S,{pool:500});assert.equal(S.auto.pool,60);E.setAuto(S,{pool:0});
  S.cash=9000;const was=a.price;E.upgrade(S,a.id,'cloth');E.upgrade(S,a.id,'light');assert(a.price>was);assert.equal(a.price,E.fairPrice(S,a));
  b.price=25;b.own=true;E.openUp(S);for(let d=0;d<4;d++){day(S);E.nextDay(S);S.offer=null}assert.equal(b.price,25);assert.equal(a.price,E.fairPrice(S,a));
  E.setAuto(S,{on:false});a.price=3;day(S);assert.equal(a.price,3);
  E.setAuto(S,{on:true});assert.equal(b.price,E.fairPrice(S,b));E.setAuto(S,{snooker:20});E.setAuto(S,{split:false});assert.equal(S.auto.all,20);
  const o=E.newClub('x',1);delete o.auto;E.update(o);assert.equal(o.auto.on,false);
});
test('the event forecast is a number with reasons, and better clubs get a better one',()=>{
  const S=start(20);S.room=S.shape=3;S.layout++;S.cash=1e6;E.buy(S,'champ',13,3,0);E.buy(S,'champ',13,7,0);E.buy(S,'pool',18,11,0);
  for(const k in E.EVENTS){const f=E.forecast(S,k);assert(f.score>=0&&f.score<=100&&f.why.length<=2,k)}
  const a=E.forecast(S,'exhibition').score;E.decorate(S,'carpet',4);E.decorate(S,'wall',4);S.staff.bar=3;assert(E.forecast(S,'exhibition').score>a+5);
});
test('match day: the order and a word change the frames, until the players arrive',()=>{
  const S=start(21);fair(S);for(let i=0;i<5;i++)E.addRegular(S,'club',1000+i*777,95);E.joinLeague(S);E.openUp(S);
  while(!S.today.match){day(S);E.nextDay(S);S.offer=null}
  const M=S.today.match,T=[...S.league.team];assert.equal(T.length,3);assert(E.canChange(S));
  assert.equal(S.guests.filter(g=>g.x.match!=null).length,M.home?3:0);
  E.lineUp(S,[T[2],T[0],T[1]]);assert.deepEqual(M.frames.map(f=>f.id),[T[2],T[0],T[1]]);
  const r=S.regs.find(r=>r.id===T[2]),was=M.frames[0].sk[0],k=M.them[0].style==='tight'?'attack':'tight';
  E.lineUp(S,null,{id:r.id,k});assert(M.frames[0].sk[0]>=Math.min(.99,was+.1));assert.equal(M.frames[0].style[0],k);
  E.lineUp(S,null,{id:r.id,k:k==='tight'?'attack':'tight'});assert(M.frames[0].sk[0]<was);
  E.lineUp(S,null,null);assert(Math.abs(M.frames[0].sk[0]-was)<1e-9);
  assert.equal(S.guests.filter(g=>g.x.match!=null).length,M.home?3:0,'nobody turns up twice');
  while(S.t<1026)E.tick(S,.25);assert(!E.canChange(S));day(S);
  assert(M.frames.every(f=>f.win===0||f.win===1));assert.equal(r.nights,1);assert(S.regs.every(r=>Math.abs(r.form||0)<=1));
});
test('darts: the board scores properly and a game of 301 ends on a double',()=>{
  const at=(v,q)=>{const B=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5],a=B.indexOf(v)*Math.PI/10;return E.dartScore(Math.sin(a)*q,Math.cos(a)*q)};
  assert.equal(at(20,103).n,60);assert.equal(at(20,166).n,40);assert(at(20,166).dbl);assert.equal(at(3,130).n,3);assert.equal(at(5,103).n,15);assert.equal(at(11,166).n,22);assert.equal(E.dartScore(0,0).n,50);assert.equal(E.dartScore(0,10).n,25);assert.equal(E.dartScore(0,171).n,0);
  for(let l=2;l<=301;l++){const s=E.dartScore(...E.dartAim(l));assert(l-s.n>=2||l===s.n&&s.dbl,'aim at '+l)}
  const S=start(22);fair(S);S.cash=9000;S.rep=50;let put=null;for(let r=0;r<4&&!put;r++)for(let z=0;z<9&&!put;z++)for(let x=0;x<12&&!put;x++)if(!E.blocked(S,'darts',x,z,r)){put=[x,z,r];E.buy(S,'darts',x,z,r)}
  assert(put);const b=S.items.find(i=>i.k==='darts'),o=E.oche(...put);assert(E.grid(S).free(...o));assert(!E.grid(S).empty(...o));assert(E.blocked(S,'plant',...o,0));
  E.openUp(S);let games=0,wins=0,paid=0;const seen=new Set();
  for(let d=0;d<8;d++){day(S,S=>{for(const p of S.parties)if(p.oche){assert(p.oche.left.every(l=>l===0||l>=2&&l<=301));assert(p.oche.in.length<=3);const k=S.day+'.'+p.id;if(p.oche.on&&!seen.has(k)){seen.add(k);games++}if(p.oche.over!==null&&!seen.has(k+'w')){seen.add(k+'w');wins+=p.oche.left[p.oche.over]===0}}});paid+=S.today.in.Darts||0;E.nextDay(S);S.offer=null;S.rep=50;upkeep(S);S.cash=9000}
  assert(games>5&&wins>=games*.3,`${wins} of ${games} finished`);assert(paid>0);assert(S.checkout.n>=2);
});
test('a dartboard from before lanes finds room, or is paid back',()=>{
  const S=start(23);E.buy(S,'plant',0,8,0);const i=S.items.find(i=>i.k==='plant');i.k='darts';delete S.lanes;E.update(S);const b=S.items.find(i=>i.k==='darts');
  if(b)assert.equal(E.blocked(S,'darts',b.x,b.z,b.r,b.id),null);assert.equal(S.lanes,1);
  const T=start(24);const{w,d}=E.ROOMS[0];let n=0;for(let z=0;z<d;z++)for(let x=0;x<w;x++)if(!E.blocked(T,'plant',x,z,0)){T.items.push({id:T.next++,k:'plant',x,z,r:0});T.layout++;n=1}
  T.items.find(i=>i.k==='plant').k='darts';delete T.lanes;const c=T.cash;E.update(T);assert(!T.items.some(i=>i.k==='darts'));assert.equal(T.cash,c+220);
});
test('each bigger room moves one wall, and takes what stood against it along',()=>{
  const S=start(25);S.cash=1e6;S.rep=99;S.items=S.items.filter(i=>i.k==='bar');S.layout++;
  const put=(k,x,z,r)=>{assert.equal(E.buy(S,k,x,z,r),null);return S.items[S.items.length-1]},a=put('sofa',5,8,2),b=put('plant',11,5,3),c=put('bench',0,4,1),d=put('darts',8,4,0);
  for(let n=0;n<3;n++){const was=E.roomAt(S),at=JSON.stringify([c.x,c.z,d.x,d.z]),bz=b.z;S.cash=1e6;assert.equal(E.expand(S),null);const R=E.roomAt(S);assert.equal((R.w>was.w)+(R.d>was.d),1);assert.equal(a.z,R.d-1);assert.equal(b.x,R.w-1);assert.equal(b.z,bz);assert.equal(JSON.stringify([c.x,c.z,d.x,d.z]),at);
    for(const i of S.items)assert.equal(E.blocked(S,i.k,i.x,i.z,i.r,i.id),null,i.k)}
  const o=E.newClub('x',1);o.room=1;delete o.shape;E.update(o);assert.deepEqual([E.roomAt(o).w,E.roomAt(o).d],[16,11]);assert.deepEqual([E.roomAt(o,2).w,E.roomAt(o,2).d],[24,11]);
});
test('moving several things: judged by where they all end up',()=>{
  const S=start(26);S.cash=1e5;S.items=S.items.filter(i=>i.k==='bar');S.layout++;E.buy(S,'plant',5,5,0);E.buy(S,'juke',6,5,0);const[,p,j]=S.items;
  assert.equal(E.moveMany(S,[{id:p.id,x:6,z:5,r:0},{id:j.id,x:5,z:5,r:0}]),null);assert.deepEqual([p.x,j.x],[6,5]);
  assert(E.moveMany(S,[{id:p.id,x:5,z:5,r:0}]));assert.equal(p.x,6);assert.equal(E.moveMany(S,[{id:p.id,x:7,z:5,r:0}],true),null);assert.equal(p.x,6);
});
test('cue racks: cues go out, come back, and members keep their own',()=>{
  const S=start(27);fair(S);S.cash=9000;S.rep=50;S.dues=3;let ok=null;for(let r=0;r<4&&ok===null;r++)for(let z=0;z<9&&ok===null;z++)for(let x=0;x<12&&ok===null;x++)if(!E.blocked(S,'rack',x,z,r)&&!E.buy(S,'rack',x,z,r))ok=1;assert(ok);
  const k=S.items.find(i=>i.k==='rack'),r=E.addRegular(S,'senior',4242,90,{mv:5,member:true});E.openUp(S);let out=0,own=0,back=0;const had=new Set();
  for(let d=0;d<6;d++){day(S,S=>{const n=E.cuesOut(S,k.id);assert(n<=8);out=Math.max(out,n);for(const p of S.parties){if(p.own&&p.st==='play')own++;for(const m of p.m){if(m.cue)had.add(m);else if(p.st==='leave'&&had.has(m)){had.delete(m);back++}}}});E.nextDay(S);S.offer=null;r.love=90;S.cash=9000;S.rep=50;upkeep(S)}
  assert(out>=4,'out '+out);assert(own>0);assert(back>10,'back '+back);assert.equal(E.cuesOut(S,k.id),0);
});
test('coats get hung up and collected, songs get put on, and people watch the big match',()=>{
  const S=start(28);fair(S);S.cash=9000;S.rep=52;S.room=S.shape=1;S.layout++;
  for(const k of['coats','juke','tv']){let ok=0;for(let z=0;z<11&&!ok;z++)for(let x=0;x<16&&!ok;x++)if(x+z>3&&!E.blocked(S,k,x,z,0)&&!E.blocked(S,'plant',x,Math.min(10,z+3),0))ok=!E.buy(S,k,x,z,0);assert(ok,k)}
  const id=k=>S.items.find(i=>i.k===k).id,had=new Set();E.openUp(S);let coats=0,songs=new Set(),fans=0,on=0,got=0;
  for(let d=0;d<9;d++){day(S,S=>{const n=E.coatsOn(S,id('coats'));assert(n<=10);coats=Math.max(coats,n);if(E.song(S))songs.add(S.day+'.'+S.song.end);if(E.telly(S))on++;
      for(const p of S.parties){if(p.tv){assert(E.telly(S)||p.st==='telly'||p.st==='wait');fans=Math.max(fans,p.m.length)}for(const m of p.m){if(m.coat)had.add(m);else if(had.has(m)){had.delete(m);assert(m.on);got++}}}});
    assert.equal(S.parties.length,0);E.nextDay(S);S.offer=null;S.cash=9000;S.rep=52;upkeep(S)}
  assert(coats>=4,'coats '+coats);assert(got>20,'got '+got);assert(songs.size>20&&songs.size<400,'songs '+songs.size);assert(on>0);assert(fans>0,'nobody watched');
});
test('plants droop and fish get hungry unless somebody sees to them',()=>{
  const S=start(29);fair(S);S.cash=9000;let n=0;for(const k of['plant','fish','trophy'])for(let z=8,o=0;z>2&&!o;z--)for(let x=0;x<12&&!o;x++)if(!E.blocked(S,k,x,z,2)){o=1;n++;assert.equal(E.buy(S,k,x,z,2),null)}assert.equal(n,3);
  const P=S.items.find(i=>i.k==='plant'),F=S.items.find(i=>i.k==='fish'),fresh=[E.charm(S,P),E.charm(S,F)];E.openUp(S);S.staff.clean=0;
  for(let d=0;d<5;d++){day(S);E.nextDay(S);S.offer=null;S.cash=9000;S.regs=[];upkeep(S)}
  assert(P.need>.8);assert(E.charm(S,P)<fresh[0]/2);E.tendTo(S,P.id);assert.equal(P.need,0);E.tendTo(S,0);assert.equal(F.need,0);
  S.staff.clean=1;const had=F.n||4;let looked=0;for(let d=0;d<8;d++){day(S,S=>{for(const p of S.parties)if(p.gaze)looked++});E.nextDay(S);S.offer=null;S.cash=9000;upkeep(S);assert(P.need<.5&&F.need<.6,'the cleaner sees to them')}
  assert(F.n>had,'a new fish');assert(looked>0);assert.equal(JSON.stringify(S).includes('null,null,null,null'),false);
});
test('trophies: won things go in the cabinet and make the place nicer',()=>{
  const S=start(30),c={k:'trophy',id:99};assert.equal(E.charm(S,c),3);E.award(S,'second','Season 1');E.award(S,'league','Season 2');E.award(S,'record','20, by A');E.award(S,'record','25, by B');
  assert.equal(E.onShelf(S)[0].k,'league');assert.equal(S.trophies.filter(t=>t.k==='record').length,1);assert.equal(E.charm(S,c),14);
  const o=E.newClub('x',1);delete o.trophies;o.league={titles:2};o.held={masters:1};E.update(o);assert.deepEqual(E.onShelf(o).map(t=>t.k),['masters','league','league']);
});
test('the bar queue keeps off the darts lane, the doorway and the furniture',()=>{
  let tried=0;for(let seed=31;seed<37;seed++){const S=start(seed);S.cash=9000;const R=E.ROOMS[0];let n=0;
    for(let r=0;r<4;r++)for(let z=0;z<R.d;z++)for(let x=0;x<R.w;x++)if((x*7+z*3+r+seed)%5===0&&!S.items.some(i=>i.k==='darts')&&!E.blocked(S,'darts',x,z,r)){E.buy(S,'darts',x,z,r);n++}
    assert.equal(n,1);tried++;const d=S.items.find(i=>i.k==='darts'),w=d.r%2?3:1,h=d.r%2?1:3,g=E.grid(S),l=E.queueLine(S);assert(l.length>8);
    for(const[x,z]of l){assert(!(x>=d.x&&x<d.x+w&&z>=d.z&&z<d.z+h),'in the lane');assert(g.free(Math.floor(x),Math.floor(z)),'in the furniture')}}
  assert.equal(tried,6);
});
test('home league frames start in order, even with one snooker table',()=>{
  for(let seed=40;seed<44;seed++){const S=start(seed);S.items=S.items.filter((i,n,a)=>i.k!=='old'||a.findIndex(o=>o.k==='old')===n);S.layout++;fair(S);S.cash=9000;for(let i=0;i<5;i++)E.addRegular(S,'club',seed*99+i,70);E.joinLeague(S);E.openUp(S);let seen=0;
    for(let d=0;d<12&&!seen;d++){const order=[];day(S,S=>{for(const p of S.parties)if(p.match!=null&&(p.st==='go'||p.st==='play')&&!order.includes(p.match))order.push(p.match)});if(order.length){seen=1;assert(order.length>1);assert.deepEqual(order,[...order].sort())}E.nextDay(S);S.offer=null;S.cash=9000;upkeep(S)}
    assert(seen,'a home match')}
});
test('the report only mentions thirsty plants if they are still thirsty, and new tables arrive at a fair price',()=>{
  const S=start(45);S.cash=9000;E.buy(S,'plant',0,8,0);const P=S.items.find(i=>i.k==='plant');for(const t of E.tables(S))assert(Math.abs(t.price-E.fairPrice(S,t))<=1);
  E.openUp(S);const dry=()=>(S.today.news||[]).some(n=>/drooping/.test(n));P.need=.7;day(S);assert(dry());E.nextDay(S);S.offer=null;E.tendTo(S,0);day(S);assert(!dry());
});
test('staff are people: you choose from two, they have habits that work, and letting one go lets that one go',()=>{
  const S=start(50);S.cash=9000;const a=E.applicants(S,'bar');assert.equal(a.length,2);assert.notEqual(a[0].q,a[1].q);E.hire(S,'bar',1,a[0]);E.hire(S,'bar',1,E.applicants(S,'bar')[1]);
  const l=E.crew(S,'bar');assert.equal(l.length,2);assert.equal(S.staff.bar,2);const keep=l[1].look;E.hire(S,'bar',-1,l[0].look);assert.deepEqual(E.crew(S,'bar').map(c=>c.look),[keep]);
  const Q=k=>{const S=start(51);fair(S);S.cash=9000;S.staff.fit=1;E.crew(S,'fit')[0].q=k;return S},t=S=>E.tables(S)[0];assert.equal(Math.round(E.quality(Q('fuss'),t(Q('fuss')))-E.quality(Q('care'),t(Q('care')))),3);assert(E.mood(Q('whistle'))>E.mood(Q('care'))+2);
  E.openUp(S);S.staff.bar=3;day(S);assert(E.crew(S,'bar').reduce((n,c)=>n+c.n,0)>5,'they serve');
  const o=JSON.parse(JSON.stringify(S));delete o.people;E.update(o);assert.equal(E.crew(o,'bar').length,3);
});
test('darts night: seven games, one winner, and nobody left behind',()=>{
  for(let seed=60;seed<64;seed++){const S=start(seed);fair(S);S.cash=9000;S.staff.bar=1;let put=null;for(let z=0;z<9&&!put;z++)for(let x=0;x<12&&!put;x++)for(let r=0;r<4&&!put;r++)if(!E.blocked(S,'darts',x,z,r))put=E.buy(S,'darts',x,z,r)||1;
    for(let i=0;i<4;i++)E.addRegular(S,'local',seed*7+i,60);E.openUp(S);assert.equal(E.bookEvent(S,'dartsnight'),null);day(S);E.nextDay(S);S.offer=null;let most=0;
    day(S,S=>{most=Math.max(most,S.parties.filter(p=>p.st==='ko').length);const d=S.parties.filter(p=>p.dn!=null).flatMap(p=>p.st==='ko'?[p.dn,p.mate.dn]:[p.dn]);assert.equal(new Set(d).size,d.length)});
    const K=S.today.ko;assert.equal(most,1);assert(K.over&&K.champ);assert.equal(K.games.filter(g=>g.w!=null).length,7,'games finished');assert.equal(S.held.dartsnight,1);assert.equal(S.trophies.filter(t=>t.k==='darts').length,1)}
});
test('regulars ask for things, and are grateful',()=>{
  const S=start(70);fair(S);S.cash=5000;const r=E.addRegular(S,'local',777,40);E.openUp(S);S.day=6;S.askNext=0;E.askDay(S);assert(E.asking(S));assert(E.askLine(S,S.ask).length>20);
  S.ask={r:r.id,k:'item',x:'plant',day:6,until:13};const rep=S.rep;E.buy(S,'plant',0,8,0);assert.equal(S.ask,null);assert(r.love>=60);assert.equal(r.got,'a pot plant');assert(S.rep>rep);
  S.ask={r:r.id,k:'item',x:'fish',day:1,until:3};E.askDay(S);assert.equal(S.ask,null);assert(r.love>=60,'no harm in leaving it');
});
test('jobs on the report: paid for once, and counted in the day',()=>{
  const S=start(71);fair(S);S.cash=3000;E.openUp(S);day(S);for(const t of E.tables(S))t.wear=.8;const c=S.cash,n=S.today.net,f=E.fixes(S).find(f=>f.k==='cloths');assert(f.cost>0);assert.equal(E.fix(S,'cloths'),null);assert.equal(S.cash,c-f.cost);assert.equal(Math.round(S.today.net),Math.round(n-f.cost));assert(!E.fixes(S).some(f=>f.k==='cloths'));
  S.cash=100;E.tables(S)[0].wear=.9;assert.equal(E.fixes(S).find(f=>f.k==='cloths').ids.length,1);assert(E.fix(S,'cloths'));
});
const club=(seed,n,x={})=>{const S=start(seed);fair(S);S.cash=9000;S.dues=3;for(let i=0;i<n;i++)E.addRegular(S,i%2?'senior':'local',seed*31+i*77,80,x);return S};
test('members settle in over time: a usual, a cue, a seat, a name in gold',()=>{
  const S=club(80,1),r=S.regs[0];E.openUp(S);assert.equal(S.board.length,1);assert.equal(S.board[0].gold,0);const at=k=>E.been(S,r,k);
  assert(!at('usual'));E.settleIn(S,r,2);assert(at('usual')&&!at('cue'));E.settleIn(S,r,3);assert(at('cue')&&!at('seat'));E.settleIn(S,r,5);assert(at('seat'));assert(S.items.some(i=>i.id===r.seat));E.settleIn(S,r,30);assert.equal(S.board[0].gold,1);
  E.defect(S,r);assert(S.board[0].gone);assert(!E.been(S,r,'usual'));
  const T=club(81,3);T.regs[0].mv=12;E.openUp(T);let sat=0;for(let d=0;d<10;d++){day(T,T=>{for(const p of T.parties)if(p.st==='telly'&&p.seat)sat++});E.nextDay(T);T.offer=null;T.cash=9000;for(const r of T.regs)r.love=80;upkeep(T)}assert(T.regs.slice(0,3).every(r=>r.mv>2),'visits count');assert(sat>0,'a drink in the favourite seat');
  const o=JSON.parse(JSON.stringify(T));delete o.board;delete o.weekly;o.dues=4;const k=o.regs.filter(r=>r.member&&!r.gone).length;E.update(o);assert.equal(o.dues,3);assert.equal(o.board.length,k);
});
test('members’ evening: only members after five, they like it, and it can be every week',()=>{
  const S=club(82,7);S.staff.bar=1;E.openUp(S);const out=E.addRegular(S,'local',99,35);assert.equal(E.setWeekly(S,'membersnight',1),null);assert(E.setWeekly(S,'dartsnight',1));assert.equal(E.diary(S,2).join().includes('members'),true);
  day(S);const mv=S.regs.slice(0,7).reduce((n,r)=>n+(r.mv||0),0),love=out.love;E.nextDay(S);S.offer=null;assert.equal(S.event.k,'membersnight');assert.equal(S.today.out.Events,60);assert(out.love>love);
  const late=new Set();let n=0;day(S,S=>{for(const p of S.parties)if(!late.has(p.id)){late.add(p.id);if(S.t>1026){assert(p.mem,'only members');n++}}});assert(n>=4);assert.equal(S.held.membersnight,1);assert(S.regs.slice(0,7).reduce((n,r)=>n+(r.mv||0),0)>=mv+8);assert(!S.event);
  for(let d=0;d<7;d++){E.nextDay(S);S.offer=null;S.cash=9000;for(const r of S.regs)r.love=Math.max(r.love,70);day(S)}assert.equal(S.held.membersnight,2);
});
test('the members choose a captain, who steadies nerves and is missed',()=>{
  const S=club(83,6);E.openUp(S);assert(S.captain);assert(E.captainSays(S).length>5);const c=S.regs.find(r=>r.id===S.captain),o=S.regs.find(r=>r!==c),l=o.love;E.defect(S,c);assert.equal(S.captain,null);assert(o.love<l);E.election(S);assert(S.captain&&S.captain!==c.id);S.dues=0;E.election(S);assert.equal(S.captain,null);
});
test('darts players come for the darts: they pay, wait, grumble and come back',()=>{
  const S=start(90);fair(S);S.cash=9000;S.rep=60;assert(!(E.crowd(S).darter>0));let put=null;for(let z=8;z>1&&!put;z--)for(let x=0;x<12&&!put;x++)for(let r=0;r<4&&!put;r++)if(!E.blocked(S,'darts',x,z,r)&&!E.buy(S,'darts',x,z,r))put=1;
  const f=E.boards(S)[0],n=E.crowd(S).darter;assert(n>2);f.price=16;assert(E.crowd(S).darter<n*.7);f.price=E.laneFair(f);E.openUp(S);let play=0,wait=0,took=0,ids=new Set();
  for(let d=0;d<10;d++){day(S,S=>{const on=S.parties.filter(p=>p.fun===f.id);assert(on.length<2,'one group at a time');for(const p of S.parties)if(p.folk==='darter'){ids.add(p.id);if(p.st==='darts')play++;if(p.st==='wait')wait++}});assert(!S.parties.length);took+=S.today.in.Darts||0;S.rep=60;E.nextDay(S);S.offer=null;S.cash=9000;upkeep(S)}
  assert(took>150,'takings '+took);assert(play>100);assert(ids.size>12);assert(f.wear>.1);
  f.wear=.9;const q=E.laneQ(f),w=E.laneFair(f);assert(E.fixes(S).some(x=>x.k==='board'));assert.equal(E.newBoard(S,f.id),null);assert(E.laneQ(f)>q&&E.laneFair(f)>w);assert.equal(E.matchBoard(S,f.id),null);assert.equal(E.laneFair(f),9);assert(E.matchBoard(S,f.id));
  const o=JSON.parse(JSON.stringify(S)),g=o.items.find(i=>i.k==='darts');delete g.price;delete g.wear;delete g.level;delete g.took;E.update(o);assert.equal(g.price,7);day(o);assert(Number.isFinite(o.cash));
});
test('the bar takes time to pour a drink',()=>{
  const S=start(95);fair(S);E.openUp(S);const need=E.BAR[E.bar(S).level].time;let quick=0,n=0;const at=new Map();
  day(S,S=>{for(const p of S.parties)for(const m of p.m){if(m.do==='bar'){if(!at.has(m))at.set(m,S.t)}else if(at.has(m)){n++;if(S.t-at.get(m)<need*.7)quick++;at.delete(m)}}});assert(n>10);assert(quick<=n*.05,quick+' of '+n);
});
test('the page’s scripts share one set of names without clashing',()=>{
  const all=[...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert(all.length>1);new Function(all.join('\n'));
});
test('some darts players become regulars, though not in every club',()=>{
  let won=0;for(let s=90;s<98;s++){const S=start(s);fair(S);S.cash=9000;S.rep=60;let put=null;for(let z=8;z>1&&!put;z--)for(let x=0;x<12&&!put;x++)for(let r=0;r<4&&!put;r++)if(!E.blocked(S,'darts',x,z,r)&&!E.buy(S,'darts',x,z,r))put=1;
    E.openUp(S);for(let d=0;d<8;d++){day(S);S.rep=60;E.nextDay(S);S.offer=null;S.cash=9000;upkeep(S)}if(S.regs.some(r=>r.folk==='darter'))won++}
  assert(won>=2,won+' of 8 clubs');
});
test('settled members always have something to say, whatever they are doing',()=>{
  const S=start(97);fair(S);S.cash=9000;S.dues=3;let put=null;for(let z=8;z>1&&!put;z--)for(let x=0;x<12&&!put;x++)for(let r=0;r<4&&!put;r++)if(!E.blocked(S,'rack',x,z,r)&&!E.buy(S,'rack',x,z,r))put=1;assert(put);
  for(let i=0;i<9;i++)E.addRegular(S,i%3?'local':'senior',500+i*771,92,{mv:12,member:true});E.openUp(S);let own=0;const said=new Set();
  for(let d=0;d<5;d++){day(S,S=>{for(const p of S.parties)for(const m of p.m)for(const[x]of E.thoughts(S,p,m)){assert(!/undefined|NaN/.test(x),x);said.add(x);if(/^My own cue/.test(x))own++}});E.nextDay(S);S.offer=null;S.cash=9000;upkeep(S)}
  assert(own>0,'own cues');
});
test('a perfect leg is six darts, and starts with a 180',()=>{
  const at=(v,q)=>{const B=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5],a=B.indexOf(v)*Math.PI/10;return[Math.sin(a)*q,Math.cos(a)*q]},hit=l=>E.dartScore(...l);
  let left=E.LEG,last;for(let i=0;i<6;i++){assert.equal(E.stillPerfect({of:E.LEG,left:[left],n:[i]},0),i>=3);last=hit(E.dartAim(left));left-=last.n}assert(left===0&&last.dbl);assert(!E.stillPerfect({of:E.LEG,left:[141],n:[3]},0));assert(!E.stillPerfect({left:[121],n:[3]},0));const d=hit(E.dartAim(24));assert(d.n===24&&d.dbl);assert(!hit(E.dartAim(21)).dbl);
  const S=start(31);fair(S);E.addRegular(S,'local',5,50);E.openUp(S);for(let i=0;i<500;i++)E.tick(S,.25);const was=S.rep,r=S.regs[0],love=r.love;
  E.honour(S,'max',180,'A',{x:1,z:1});E.honour(S,'leg',6,'B B',{x:1,z:1},r);assert(S.rep>was&&r.love>love);assert(S.parties.filter(p=>p.st==='play').every(p=>p.buzz===12));
  for(let i=0;i<60;i++)E.honour(S,'max',180,'C',{x:1,z:1});assert(!S.honours.some(h=>h.k==='max'));assert.equal(S.total.max,61);assert.equal(S.maxes.find(h=>h.name==='C').n,60);assert(S.book.some(b=>/first 180 on your/.test(b.t))&&!S.book.some(b=>/C hit a 180/.test(b.t)));E.honour(S,'max',180,E.regName(r),{x:1,z:1},r);assert(S.book.some(b=>/hit their first 180/.test(b.t)));S.total.max--;for(let i=0;i<60;i++)E.honour(S,'out',101,'C',{x:1,z:1});assert(S.honours.length<=40);assert.equal(E.onHonours(S)[0].k,'leg');assert(E.onHonours(S).length<=9);
  for(const p of S.parties)for(const m of p.m)for(const[x]of E.thoughts(S,p,m))assert(!/undefined|NaN/.test(x),x);
  const o=JSON.parse(JSON.stringify(S));delete o.honours;E.update(o);assert.deepEqual(o.honours,[]);day(o);
  const q=JSON.parse(JSON.stringify(S));delete q.maxes;q.honours=[{k:'max',n:180,name:'A',day:2},{k:'leg',n:4,name:'B',day:3},{k:'max',n:180,name:'A',day:5}];E.update(q);assert.deepEqual(q.maxes,[{name:'A',n:2,day:5}]);assert.equal(q.honours.length,1);
});
test('the two from 1979 turn back at the bus stop twice, and only then go',()=>{
  const S=E.newClub('x',5,'tough','village'),q=S.oldq;S.cash=2e4;for(const k of[q.a,q.b]){S.folk=S.folk.filter(v=>v.look!==k||v.folk!=='senior');E.addRegular(S,'senior',k,50)}const r=E.lookFor(S,q.a);E.openUp(S);r.gripe='dear';assert(E.stubborn(S,r));
  const seen=[];for(let d=0;d<90&&!r.gone;d++){r.love=Math.min(r.love,2);day(S);r.love=Math.min(r.love,2);r.gripe='dear';S.cash=2e4;E.nextDay(S);S.offer=null;if((q.back?.[0]||0)>seen.length){seen.push(S.day);assert(r.love>20&&!r.gone)}}
  assert.equal(seen.length,2);assert(r.gone,'they can still be lost');assert(S.tales.find(t=>t.k==='old').lines.some(l=>/bus stop/.test(l[1])));q.done=1;assert(!E.stubborn(S,r));
});
test('every table and lane keeps its last frames, and who won them',()=>{
  const S=start(41);fair(S);S.cash=9000;for(let r=0,p=0;r<4&&!p;r++)for(let z=0;z<9&&!p;z++)for(let x=0;x<12&&!p;x++)if(!E.blocked(S,'darts',x,z,r)){p=1;E.buy(S,'darts',x,z,r)}
  E.openUp(S);S.rep=60;let n=0;E.setHook(t=>{if(t==='frame')n++});for(let d=0;d<6;d++){day(S);E.nextDay(S);S.offer=null;S.rep=60;S.cash=9000;upkeep(S)}E.setHook(()=>{});
  const T=E.tables(S),B=S.items.find(i=>i.k==='darts');assert.equal(T.reduce((a,t)=>a+(t.done||0),0),n);assert(n>20);assert(B.done>3);
  for(const t of T)for(const q of t.log||[]){assert(q.w&&q.l&&q.d<=S.day);assert(E.KINDS[t.k].table==='pool'||q.s[0]>=q.s[1],q.s.join())}for(const t of T)assert((t.log||[]).length<=20);
  for(const q of B.log){assert(q.w&&q.l&&q.out>=2&&q.out<=170&&q.left.every(l=>l>1))}
  const o=JSON.parse(JSON.stringify(S));assert.deepEqual(o.items,S.items);assert(JSON.stringify(T.map(t=>t.log)).length<9000);
});
test('pool: five each, you play the colour you pot off the break, and a break and run goes in the club book',()=>{
  const f=E.rack('pool'),rand=()=>.5,n=c=>f.b.filter(b=>b.c===c).length,pot=c=>{const b=f.b.map(q=>({...q}));const[d]=b.splice(b.findIndex(q=>q.c===c),1);E.afterShot(f,{b,down:[d]},rand)};
  assert.deepEqual([n('red'),n('yellow'),n('black')],[5,5,1]);f.turn=0;pot('yellow');assert.equal(f.turn,0);assert.equal(E.sideCol(f,0),'yellow');assert.deepEqual(f.sc,[1,0]);
  const g=JSON.parse(JSON.stringify(f));for(let i=0;i<4;i++)pot('yellow');pot('black');assert.equal(f.over,0);assert.equal(f.clean,1);
  Object.assign(f,g);f.over=null;delete f.clean;pot('red');assert.equal(f.turn,1);assert.deepEqual(f.sc,[1,1]);for(let i=0;i<4;i++)pot('red');pot('black');assert.equal(f.over,1);assert(!f.clean,'not from the break');
  let s=5;const R=()=>(s=s*16807%2147483647)/2147483647;let runs=0,weak=0;for(let i=0;i<400;i++){const a=E.playOut(E.rack('pool'),.9,.9,R),b=E.playOut(E.rack('pool'),.3,.3,R);runs+=!!a.clean;weak+=!!b.clean}assert(runs>3&&runs<45,runs+' break and runs');assert(weak<runs);
  const S=start(33),r=E.addRegular(S,'local',5,50);E.openUp(S);E.honour(S,'run',1,E.regName(r),{x:1,z:1},r);E.honour(S,'run',1,E.regName(r),{x:1,z:1},r);assert.equal(S.runs[0].n,2);assert.equal(S.total.run,2);assert.equal(S.honours.length,0);assert(r.log.some(l=>/Broke and ran/.test(l[1])));assert(S.book.some(b=>/the first time anyone has here/.test(b.t)));
  const o=JSON.parse(JSON.stringify(S));delete o.runs;E.update(o);assert.deepEqual(o.runs,[]);
});
test('a perfect break: 75 with six reds, 51 with three, and nobody stops it early',()=>{
  const V={red:1,yellow:2,green:3,brown:4,blue:5,pink:6,black:7};
  for(const[reds,n]of[[6,75],[3,51]]){const f=E.rack('snooker',reds),rand=()=>.5;assert.equal(E.perfectSum(f),n);f.turn=0;
    const pot=c=>{const b=f.b.map(q=>({...q})),i=b.findIndex(q=>q.c===c),[d]=b.splice(i,1);assert.equal(f.over,null,'stopped at '+f.run);E.afterShot(f,{b,down:[d]},rand)};
    for(let i=0;i<reds;i++){pot('red');assert(E.flawless(f));pot('black');assert(E.flawless(f),'after black '+(i+1))}
    for(const c of['yellow','green','brown','blue','pink','black'])pot(c);assert.equal(f.over,0);assert.equal(f.tops[0],n);assert.equal(f.sc[0],n)}
  const f=E.rack('snooker'),rand=()=>.5;for(const c of['red','blue']){const b=f.b.map(q=>({...q})),[d]=b.splice(b.findIndex(q=>q.c===c),1);E.afterShot(f,{b,down:[d]},rand)}assert(!E.flawless(f));
});
test('a new club has everything an old save is given',()=>{
  const a=E.newClub('A',1),b=E.update(JSON.parse(JSON.stringify(a)));for(const k in b)assert(k in a,'newClub forgets S.'+k);assert.deepEqual(a,b);
});
test('a one-off event on a weekly night says what it replaced',()=>{
  const S=start(33);fair(S);S.cash=9000;S.rep=60;let put=null;for(let z=8;z>1&&!put;z--)for(let x=0;x<12&&!put;x++)for(let r=0;r<4&&!put;r++)if(!E.blocked(S,'darts',x,z,r)&&!E.buy(S,'darts',x,z,r))put=1;
  E.setWeekly(S,'dartsnight',S.day%7);S.event={k:'membersnight',day:S.day+1};E.openUp(S);day(S);S.cash=9000;S.event={k:'membersnight',day:S.day+1};E.nextDay(S);assert.equal(S.event.k,'membersnight');assert(S.today.news.some(n=>/^No darts night this week/.test(n)),JSON.stringify(S.today.news));
});
const nextDoor=seed=>{const S=start(seed);S.room=1;S.rep=60;S.cash=60000;S.layout++;assert.equal(E.takeSide(S),null);return S};
test('the shop next door: its own floor, reached only through the archway',()=>{
  const S=E.newClub('Test',70);S.rep=60;S.cash=60000;assert.match(E.takeSide(S),/bigger room/);S.room=1;S.layout++;
  const rent=E.rent(S);for(let z=2;z<9;z++)E.buy(S,'plant',0,z,0);assert.match(E.takeSide(S),/left wall/);for(const i of S.items.filter(i=>i.k==='plant'))E.sell(S,i.id);
  assert.equal(E.takeSide(S),null);assert(E.rent(S)>rent&&S.did!==undefined);const z=S.side.z;
  assert.match(E.blocked(S,'plant',-1,0,0),/outside/);assert.match(E.blocked(S,'plant',-2,z,0),/doorway/);assert.match(E.blocked(S,'plant',0,z+1,0),/doorway/);assert.match(E.blocked(S,'plant',-5,10,0),/outside/);
  assert.equal(E.buy(S,'club',-8,2,0),null);const t=E.tables(S).find(t=>t.x<0),w=E.walk(S,[2,1],[t.x+.5,t.z-.5]);
  let at=[2,1],crossed=0;for(const q of w){for(let i=0;i<=40;i++){const x=at[0]+(q[0]-at[0])*i/40,y=at[1]+(q[1]-at[1])*i/40;if(x<0&&x>-1){crossed=1;assert(y>z&&y<z+2,'only through the arch')}}at=q}assert(crossed);
  const other=S.items.find(i=>i.k==='wc');assert.equal(E.move(S,other.id,-13,7,1),null);
});
test('each room has its own feel, and its own carpet to wear out',()=>{
  const S=nextDoor(71),a=E.mood(S),b=E.mood(S,1);assert(b<a+1);S.side.tired={carpet:0,wall:0};const b0=E.mood(S,1);assert.equal(E.decorate(S,'carpet',3,1),null);assert(E.mood(S,1)>b0+10);assert.equal(E.mood(S),a);assert.equal(S.carpet,0);
  S.side.tired.carpet=.8;assert(E.fixes(S).some(f=>f.k==='carpet2'));assert.equal(E.fix(S,'carpet2'),null);assert.equal(S.side.tired.carpet,0);
});
test('people use both rooms, nobody gets stuck, and the main room can still grow',()=>{
  const S=nextDoor(72);for(const a of[['club',-8,1,0],['club',-8,6,0],['bench',-13,0,0],['rack',-13,4,1]])assert.equal(E.buy(S,...a),null,a.join());fair(S);E.openUp(S);let there=0;
  for(let d=0;d<3;d++){day(S,S=>{there+=S.parties.some(p=>p.st==='play'&&p.m[0].x<-1)?1:0;const g=p=>p.m.every(m=>m.x>-14&&m.x<20);for(const p of S.parties)if(p.st==='play')assert(g(p))});assert.equal(S.phase,'report');assert(S.t<1380+121,'everyone got home');E.nextDay(S);S.offer=null}
  assert(there>200);assert(S.side.tired.carpet>.2);const old=S.items.filter(i=>i.x<0).map(i=>[i.x,i.z].join());S.cash=90000;S.rep=80;assert.equal(E.expand(S),null);assert.equal(E.expand(S),null);assert.deepEqual(S.items.filter(i=>i.x<0).map(i=>[i.x,i.z].join()),old);
  const T=E.update(JSON.parse(JSON.stringify(S)));assert.deepEqual(T.side,S.side);day(T);assert.equal(T.phase,'report');
});
test('noise: who minds, and the wall that keeps it out',()=>{
  const S=nextDoor(73),t=E.tables(S,'snooker')[0],was=E.hum(S,t);assert.equal(E.buy(S,'juke',0,1,1),null);assert(E.hum(S,t)>was+2);
  const loud=E.hum(S,t);assert(E.feel(S,'pro',t)<E.feel(S,'student',t)||loud<6);const j=S.items.find(i=>i.k==='juke');assert.equal(E.move(S,j.id,-4,0,0),null);assert(E.hum(S,t)<was+1.5,'through the wall');
  for(const[x,z]of[[-4,8],[-6,8],[-8,8]])assert.equal(E.buy(S,'arcade',x,z,2),null);assert.equal(E.buy(S,'club',-8,3,0),null);const u=E.tables(S).find(t=>t.x<0);assert(E.feel(S,'pro',u)<-3&&E.feel(S,'student',u)>1);assert.equal(E.noiseWord(E.hum(S,u)).length>0,true);
});
test('what the bar is known for changes who comes and what they drink',()=>{
  const S=start(74);S.rep=60;S.cash=20000;assert.match(E.setBrew(S,'ale'),/draught/);E.upgradeBar(S);assert.match(E.setBrew(S,'food'),/kitchen/);const c=E.crowd(S);
  assert.equal(E.setBrew(S,'ale'),null);const a=E.crowd(S);assert(a.senior>c.senior&&a.student<c.student);assert.equal(E.setBrew(S,'lager'),null);const l=E.crowd(S);assert(l.student>c.student&&l.senior<c.senior);
  E.upgradeBar(S);assert.equal(E.setBrew(S,'food'),null);fair(S);E.openUp(S);let pies=0;day(S,S=>{pies+=S.parties.some(p=>p.m.some(m=>m.pint===4))});assert(pies>50);assert.equal(E.setBrew(S,'plain'),null);assert.deepEqual(E.crowd(S).senior>0,true);
});
test('three goals at a time, and a hard one never holds up the rest',()=>{
  const S=E.newClub('Test',75);assert.deepEqual(E.todo(S).map(g=>g.id),['table','three','ten']);S.did=E.GOALS.map(g=>g.id).filter(i=>!['star4','grand','masters','title'].includes(i));
  assert.deepEqual(E.todo(S).map(g=>g.id),['star4','grand','masters']);S.room=3;const cash=S.cash=9999;E.buy(S,'plant',0,0,0);assert(S.did.includes('grand')&&S.cash>cash);assert.deepEqual(E.todo(S).map(g=>g.id),['star4','masters','title']);
  const O=start(76);delete O.did;O.goal=16;assert.deepEqual(E.update(O).did.length,16);assert(!O.did.includes('star4')&&O.did.includes('p1500')&&O.goal===undefined);assert.equal(new Set(E.GOALS.map(g=>g.id)).size,E.GOALS.length);
});
test('four places to start, each with an aim of its own',()=>{
  for(const k in E.SITES){const S=E.newClub('Test',5,'tough',k);assert.equal(E.site(S),E.SITES[k]);
    for(const i of S.items)if(i.k!=='bar'){S.items=S.items.filter(o=>o!==i);assert.equal(E.blocked(S,i.k,i.x,i.z,i.r),null,k+' '+i.k);S.items.push(i)}
    assert.equal(E.todo(S).length,3);if(!E.tables(S).length)E.buy(S,'pool',2,5,0);assert.equal(E.openUp(S),null);assert(E.bills(S)<S.cash,k);day(S);assert.notEqual(S.phase,'bust',k)}
  const P=E.newClub('Test',5,'tough','pub');P.cash=1e6;P.rep=100;assert(E.decorate(P,'wall',4),'the oak stays');assert(E.takeSide(P));E.expand(P);assert.equal(P.room,2);assert(E.expand(P));assert.equal(P.room,2);
  const O=E.newClub('Test',5,'tough','old');assert.equal(E.oldCrowd(O).length,5);O.rep=75;assert(E.aimGoal(O).done(O)===false);O.cash=9e4;assert.equal(E.repay(O,0),null);assert(E.aimGoal(O).done(O));O.regs[0].gone=1;assert(!E.aimGoal(O).done(O));
  const T=E.newClub('Test',5,'tough','town');assert(!E.studentsAway(T,21)&&E.studentsAway(T,22)&&E.studentsAway(T,28)&&!E.studentsAway(T,29));const n=E.crowd(T).student;T.day=22;assert(E.crowd(T).student<n/4);
});
test('the club remembers: a book, a life for each regular, every season and every record',()=>{
  const S=club(60,6);E.joinLeague(S);S.league.round=0;E.openUp(S);
  for(let d=0;d<48&&S.seasons.length<1;d++){day(S);E.nextDay(S);S.offer=null;S.cash=9000;for(const r of S.regs)r.love=80;S.league.team=E.ours(S).slice(0,3).map(r=>r.id);upkeep(S)}
  const q=S.seasons[0];assert(q,'a season was played');assert.equal(q.games.length,6);assert(q.team.length>=3);assert(q.games.every(g=>g.f.length===3));assert.equal(S.derbies.length,2);assert.equal(E.derbyRecord(S)[0]+E.derbyRecord(S)[1],2);assert(E.photos(S).length>=2&&E.photos(S).some(p=>p.pos));
  assert(S.book.some(b=>b.k==='league'));const P=E.paperFor(S,1);assert(P.head&&P.lines.length>2);assert.equal(E.paperFor(S,9),null);
  const r=S.regs.find(r=>S.league.team.includes(r.id));assert(r.log.length>1);assert(E.remember(S,r).every(t=>typeof t==='string'&&!/undefined|NaN/.test(t)));assert(!/undefined|NaN/.test(JSON.stringify(S.book)+JSON.stringify(P.lines)+JSON.stringify(S.regs.map(r=>r.log))));
  for(let i=0;i<400;i++)E.told(S,'match','x');assert(S.book.length<=180);assert(S.book.some(b=>b.k==='league'),'the big days stay');for(let i=0;i<40;i++)E.lived(S,r,'y');assert(r.log.length<=14);
});
test('regulars who keep meeting become friends or rivals',()=>{
  const S=club(61,4),[a,b,c]=S.regs;for(let i=0;i<6;i++)E.tally(S,{reg:a.id,pal:b.id,m:[{},{}]},i%2);assert.equal(E.pairOf(S,b.id,a.id).k,'rivals');
  for(let i=0;i<6;i++)E.tally(S,{reg:a.id,pal:c.id,m:[{},{}]},0);const P=E.pairOf(S,a.id,c.id);assert.equal(P.k,'friends');assert.equal(P.w[0]+P.w[1],6);assert(S.book.some(k=>k.k==='pair'));
});
test('a crowd gathers round a home match, clear of the players, and goes home after',()=>{
  let most=0;for(let s=1;s<5;s++){const S=club(70+s,6);S.cash=9e4;S.rep=70;E.expand(S);S.cash=9e3;E.joinLeague(S);S.league.round=5;S.league.next=S.day;S.league.team=S.regs.slice(0,3).map(r=>r.id);E.openUp(S);assert(S.today.match?.home);
    let vic=0;day(S,S=>{const r=S.parties.filter(p=>p.round);vic+=S.parties.some(p=>p.vic);most=Math.max(most,r.length);for(const p of r){const t=S.items.find(i=>i.id===p.round);for(const m of p.m)if(m.spot)assert(!E.ring(t.k,t.x,t.z,t.r).some(c=>c[0]===Math.floor(m.spot[0])&&c[1]===Math.floor(m.spot[1])))}});
    assert(vic,'Vic comes to the derby');assert.equal(S.parties.length,0)}
  assert(most>2,'people gather');
});
test('each sort of customer tells their own sort',()=>{
  const S=club(62,0);S.word={...S.word};const n=E.crowd(S);S.word.student=5;S.word.local=95;const m=E.crowd(S);assert(m.student<n.student);assert(m.local>n.local);
  const o=JSON.parse(JSON.stringify(S));for(const k of['word','book','records','seasons','pals','derbies','site'])delete o[k];for(const r of o.regs){delete r.log}E.update(o);assert(o.book&&o.seasons&&o.pals&&o.records);E.openUp(o);day(o);assert(Number.isFinite(o.cash));
});
test('memories are true: only what someone was here for, and only the record as it stands',()=>{
  const S=club(63,2),[a,b]=S.regs;S.cash=9e4;S.rep=70;a.log=[[1,'First came in.']];S.day=6;E.expand(S);S.record={name:'Old Hand',n:30};E.told(S,'record','x','Old Hand holds the record now. 30.');S.day=12;b.log=[[10,'First came in.']];S.record={name:'New Hand',n:44};
  const A=E.remember(S,a).join(),B=E.remember(S,b).join();assert(/little room/.test(A));assert(!/little room/.test(B));for(const t of[A,B]){assert(/New Hand/.test(t));assert(!/Old Hand/.test(t))}
  let n=0;for(let s=1;s<30;s++){const S=club(200+s,4);E.joinLeague(S);S.league.round=5;S.league.next=S.day;S.league.team=S.regs.slice(0,3).map(r=>r.id);E.openUp(S);day(S);const l=S.today.match.frames[2],t=S.book.find(k=>k.k==='derby')?.t;if(t&&/last frame/.test(t)){n++;assert(t.includes('with '+(l.win?l.a:l.b)+' winning'),t)}}assert(n>3);
});
test('the village: everyone is somebody, and upsetting them empties the club for good',()=>{
  const go=(k,seed)=>{const S=E.newClub('Test',seed,'tough','village');assert.equal(S.folk.length,44);assert.equal(new Set(S.folk.map(v=>E.who(v.folk,v.look).name)).size,44);S.cash=2e4;E.buy(S,'pool',7,4,0);E.buy(S,'pool',7,7,0);E.buy(S,'sofa',3,0,0);E.buy(S,'plant',0,8,0);S.carpet=S.wall=3;E.bar(S).level=3;E.hire(S,'bar',1);for(const t of E.tables(S))t.gear={cloth:1,balls:1,light:1,cues:1,score:1};fair(S,k);E.openUp(S);
    for(let d=0;d<32&&S.phase!=='bust';d++){for(const r of S.regs)assert(!S.folk.some(v=>v.look===r.look));day(S);E.nextDay(S);S.offer=null;S.cash=2e4;for(const t of E.tables(S))if(t.wear>.5)E.recover(S,t.id);fair(S,k)}return S};
  const A=[5,6,7].map(n=>go(1,n)),B=[5,6,7].map(n=>go(2.2,n)),a=A[0],b=B[0],mean=(l,f)=>l.reduce((n,S)=>n+f(S),0)/l.length,out=S=>S.regs.filter(r=>r.gone).length,hap=S=>E.content(S).length;      // one village alone is down to luck
  assert(mean(B,out)>mean(A,out)+8,`${mean(B,out)} v ${mean(A,out)}`);assert(mean(A,hap)>mean(B,hap)+5,`${mean(A,hap)} v ${mean(B,hap)}`);assert(b.regs.length+b.folk.length<=44+8,'few new faces');assert(b.book.some(k=>k.k==='gone'));
  const S=E.newClub('Test',6,'tough','village');assert(!E.caters(S,'darter')&&E.caters(S,'senior'));
  const o=JSON.parse(JSON.stringify(a));E.update(o);E.openUp(o);day(o);assert(Number.isFinite(o.cash));
});
test('a challenge match: announced, watched, settled, and written down',()=>{
  let crowd=0,done=0;for(let s=1;s<5;s++){const S=club(300+s,10);S.cash=9e4;S.rep=70;E.expand(S);S.cash=9e3;const[a,b]=S.regs;E.startTale(S,'duel',a.id,b.id,'x',{on:S.day,off:0,cup:1});S.pals.push({a:a.id,b:b.id,w:[5,5],k:'rivals',d:1});
    E.openUp(S);assert(E.diary(S).some(t=>/against/.test(t)));day(S,S=>{if(E.duelOn(S))crowd=Math.max(crowd,S.parties.filter(p=>p.round).length)});
    const t=S.oldTales?.[0];if(t){done++;assert.match(t.lines.at(-1)[1],/ beat .* \d+–\d+ for the cup/);assert(S.trophies.some(t=>t.k==='cup'));assert(a.log.some(l=>/challenge match/.test(l[1]))&&b.log.some(l=>/challenge match/.test(l[1])))}
    else{E.nextDay(S);assert(S.tales[0].on>=S.day)}}
  assert(done>=3,'settled '+done);assert(crowd>1,'people watch');
});
test('a friend who is missed comes back once the reason is put right, and not before',()=>{
  const S=club(310,5),[a,b]=S.regs;S.pals.push({a:a.id,b:b.id,w:[5,1],k:'friends',d:1});for(const t of E.tables(S))t.price*=3;b.gripe='dear';E.defect(S,b);assert.equal(S.tales[0].k,'miss');a.love=90;
  S.day=S.tales[0].next;assert(!E.righted(S,b));E.talesDay(S);assert(b.gone);assert.equal(S.tales[0].tries,1);
  for(const t of E.tables(S))t.price=E.fairPrice(S,t);S.day=S.tales[0].next;assert(E.righted(S,b));E.talesDay(S);assert(!b.gone&&b.love>40);assert(!S.tales.some(t=>t.k==='miss'));assert.match(S.oldTales[0].lines.at(-1)[1],/now the prices are fair/);
});
test('losing runs end, and stolen records can be won back',()=>{
  const S=club(311,5),[a,b]=S.regs;a.skid=9;a.visits=9;S.day=8;S.offer='pipe';E.talesDay(S);assert.equal(S.tales[0].a,a.id);S.day=S.tales[0].next;E.talesDay(S);const l=a.love;E.skidOver(S,a);assert.equal(a.skid,0);assert(a.love>l);assert(!S.tales.length);
  E.recordTale(S,b,a,40);assert.equal(S.tales[0].k,'record');S.day+=3;E.recordTale(S,a,b,41);assert.match(S.oldTales.at(-1).lines.at(-1)[1],/record back/);
  for(let d=0;d<12;d++){S.phase='open';day(S);E.nextDay(S);S.offer=null;S.cash=9e3}assert(!/undefined|NaN|null/.test(JSON.stringify(S.oldTales.map(t=>t.lines))+JSON.stringify(S.tales.map(t=>t.lines))));
  const o=JSON.parse(JSON.stringify(S));delete o.tales;delete o.oldTales;E.update(o);assert(Array.isArray(o.tales));
});
test('the crowd stays for the last ball of a challenge, and only comes if it can be played',()=>{
  let seen=0,stay=0;for(let s=1;s<4;s++){const S=club(330+s,10);S.cash=9e4;S.rep=70;E.expand(S);const[a,b]=S.regs;E.startTale(S,'duel',a.id,b.id,'x',{on:S.day,off:0,cup:1});E.openUp(S);let was=0;
    day(S,S=>{if(E.duelOn(S)){const n=S.parties.filter(p=>p.crowd&&p.st==='watch').length;seen=Math.max(seen,n);was=n}});if(was>=seen-1)stay++}
  assert(seen>0&&stay>=2,seen+' '+stay);
});
test('no frame of snooker ends level',()=>{
  const f=E.rack('snooker',3);f.sc=[20,20];assert.equal(E.settle7(f,1),1);assert.deepEqual(f.sc,[20,27]);
  let k=7;const rand=()=>(k=(k*16807)%2147483647)/2147483647;for(let i=0;i<60;i++){const g=E.playOut(E.rack('snooker',3),.4,.4,rand);assert.notEqual(g.sc[0],g.sc[1]);assert.equal(g.over,g.sc[0]>g.sc[1]?0:1)}
});
test('in the village everyone who drops in lives there',()=>{
  const S=E.newClub('x',12,'tough','village');S.cash=9e3;E.openUp(S);let n=0;for(let d=0;d<14;d++){day(S,S=>{for(const p of S.parties)if(!p.watch&&p.match==null&&!p.ev&&p.folk!=='learner'){n++;assert(p.reg,'a stranger')}});E.nextDay(S);S.offer=null;S.cash=9e3}assert(n>100);
});
test('a worn dartboard is called a worn dartboard, and a new one puts it right',()=>{
  const S=club(340,3),r=S.regs[0];S.cash=9e3;r.gripe='board';assert(!E.righted(S,r));assert.match(E.cure(S,r),/dartboard/);for(const k in E.GRIPE){r.gripe=k;assert(E.cure(S,r)||k==='table',k)}
});
test('the last snooker club: the elders tell it in turn, and the frame from 1979 gets finished',()=>{
  const S=E.newClub('x',5,'tough','village');S.cash=2e4;assert.match(S.tales[0].lines[0][1],/1979/);const q=S.oldq;assert(q.a!==q.b);E.openUp(S);let asked=0;
  for(let d=0;d<60&&!q.done;d++){day(S);for(const v of S.regs){v.love=90;if(v.gone)v.gone=0}S.cash=2e4;E.nextDay(S);if(S.offer==='old'){asked++;const t=E.answer(S,true);assert.match(t,/What time/)}S.offer=null;
    for(const g of S.guests)if(g.x.reg&&g.x.pal&&!g.x.duel&&!q.done){const a=S.regs.find(r=>r.id===g.x.reg),b=S.regs.find(r=>r.id===g.x.pal);assert(!E.feud(S,a,b),'not together')}}
  assert(asked>=1&&q.done,'finished');assert(S.trophies.some(t=>t.k==='old'));const t=S.oldTales.find(t=>t.k==='old');assert.equal(t.lines.length,5);assert.match(t.lines[4][1],/did touch my sleeve/);assert(!S.tales.some(t=>t.quarrel));
  for(const w of['back','pub'])assert(!E.newClub('x',5,'tough',w).oldq);
});
// a club with one story ready to be asked about
const asked=(seed,k,x)=>{const S=club(seed,6);S.cash=9e3;const[a,b]=S.regs;S.tales=[];S.pals=[];S.day=9;S.offer=null;for(const r of S.regs){r.love=70;r.visits=9;r.skid=0}const t=E.startTale(S,k,a.id,b.id,'It began.',{ask:S.day,...x});return{S,a,b,t}};
test('every story asks what you think, and every answer does something different',()=>{
  for(const[k,x]of[['skid',{next:99}],['record',{n:40}],['miss',{next:99,tries:0}]])for(const ans of[true,2,false]){const{S,a,b,t}=asked(350,k,x);if(k==='skid'){a.skid=9;t.c=S.regs[2].id}if(k==='miss'){b.gone=5;b.love=0;b.gripe='dear';for(const t of E.tables(S))t.price*=3}
    E.talesDay(S);assert.equal(S.offer,k);const o=E.offer(S);for(const w of[o.text,o.a[0],o.b[0],o.c[0]])assert(!/undefined|null|NaN/.test(E.said(S,w)),E.said(S,w));
    const sk=a.skill,love=a.love;assert(E.answer(S,ans).length>5);assert.equal(S.offer,null);
    if(k==='skid'){if(ans)assert(a.skill>sk);assert(ans===2?a.love<love:ans?a.love>love:t.alone)}
    if(k==='record')assert(ans===2?t.end&&E.pairOf(S,a.id,b.id).k==='friends':ans?t.on>S.day:!t.on);
    if(k==='miss')assert(ans===2?t.promise>S.day:ans?t.treat===S.day+1:!t.promise&&!t.treat)}
  const{S}=asked(351,'record',{n:40});E.talesDay(S);S.tales=[];assert.match(E.answer(S,true),/Too late/);
});
test('a promise kept brings them back, and a broken one is remembered',()=>{
  for(const keep of[1,0]){const{S,a,b,t}=asked(352,'miss',{next:99,tries:0});b.gone=5;b.love=0;b.gripe='dear';for(const t of E.tables(S))t.price*=3;E.talesDay(S);E.answer(S,2);a.love=90;
    if(keep)for(const t of E.tables(S))t.price=E.fairPrice(S,t);for(let d=0;d<8&&!t.end;d++){S.day++;E.talesDay(S)}
    assert.equal(!b.gone,!!keep);if(keep)assert.match(t.lines.at(-1)[1],/kept your word/);else{assert(a.love<85);assert(t.lines.some(l=>/nothing has changed/.test(l[1])))}}
});
test('an evening on the house is free, gets a table, and can win them back',()=>{
  let back=0,came=0;for(let s=0;s<5;s++){const{S,a,b,t}=asked(360+s,'miss',{next:99,tries:0});b.gone=5;b.love=0;b.gripe='visit';S.dirt=0;for(const t of E.tables(S)){t.wear=0;for(const g in t.gear)t.gear[g]=2;t.price*=4}E.openUp(S);S.tales=[t];t.ask=0;t.treat=S.day;S.guests=[];E.talesGuests(S);S.guests.sort((p,q)=>p.t-q.t);assert(S.guests.some(g=>g.x.treat));
    day(S,S=>{const p=S.parties.find(p=>p.treat);if(p?.st==='play'){came=1;assert.equal(p.rate,0)}});assert(t.lines.length>1);if(!b.gone)back++}
  assert(came&&back>0,back+' back');
});
test('record night: goes at it, watched, and the record is only beaten by beating it',()=>{
  let won=0,goes=0,crowd=0;for(let s=0;s<4;s++){const{S,a,b,t}=asked(370+s,'record',{n:20});a.skill=.9;S.record={name:E.regName(b),n:20};S.records=[{name:E.regName(b),n:20,r:b.id,day:3}];t.ask=0;t.on=S.day;t.off=0;S.league=null;S.event=null;E.openUp(S);if(!S.guests.some(g=>g.x.solo)){S.guests=[];E.talesGuests(S);S.guests.sort((p,q)=>p.t-q.t)}let best=0;
    day(S,S=>{const p=S.parties.find(p=>p.solo);if(p){goes=Math.max(goes,p.goes||0);best=Math.max(best,p.best||0);crowd=Math.max(crowd,S.parties.filter(q=>q.round===p.table).length)}});
    const txt=t.lines.at(-1)[1];if(best>20){won++;assert.match(txt,/did it/);assert.equal(S.record.name,E.regName(a));assert.equal(S.record.n,best)}else assert.match(txt,/goes at it|record/)}
  assert(goes>1,'goes '+goes);assert(won>0,'won');assert(crowd>0,'crowd');
});
test('the loser of a bet brushes the tables for a week',()=>{const{S,b}=asked(380,'record',{n:20});S.tales=[];const T=E.tables(S);for(const t of T)t.wear=.5;S.brush={r:b.id,until:S.day+2};E.talesDay(S);assert(T.every(t=>t.wear<.5));assert(E.remember(S,b).some(l=>/brushing/.test(l)));S.day+=3;E.talesDay(S);assert(!S.brush)});

test('the nightly figure matches the till, goals and loans included',()=>{
  for(const w of Object.keys(E.SITES)){const S=E.newClub('Test',7,'tough',w);assert(S.items.some(i=>i.k==='wc'),w);if(w==='back'){assert.equal(E.buy(S,'old',1,3,0),null)}fair(S);S.cash+=3000;
    const c=S.cash;E.openUp(S);const before=S.cash-Object.values(S.today.in).reduce((a,b)=>a+b,0)+Object.values(S.today.out).reduce((a,b)=>a+b,0);E.borrow(S,0);S.total.served=50;day(S);assert(Math.abs(S.cash-before-S.today.net)<1,`${w} ${S.cash-before} ${S.today.net}`);assert(S.today.in['Money borrowed']>0);assert(S.today.profit<900)}});
test('a villager gets over a grudge after good visits',()=>{
  const S=E.newClub('Test',5,'tough','village'),r=E.addRegular(S,'local',4242,50);r.gripe='dear';r.love=50;E.fond(S,r,6,'visit');assert.equal(r.gripe,null)});
test('darts alone doesn\u2019t take a club past three stars',()=>{
  const S=start(91);S.cash=9000;S.rep=59;S.staff.bar=1;let put=0;for(let z=8;z>1&&!put;z--)for(let x=0;x<12&&!put;x++)for(let r=0;r<4&&!put;r++)if(!E.blocked(S,'darts',x,z,r)&&!E.buy(S,'darts',x,z,r))put=1;
  const f=E.boards(S)[0];f.level=1;f.price=5;let n=0;const only=()=>{S.guests=S.guests.filter(g=>g.folk==='darter')};E.openUp(S);only();
  for(let d=0;d<12;d++){day(S);n+=S.today.served;assert(S.rep<=60.01,'stars '+S.rep/20);f.wear=0;E.nextDay(S);only();S.offer=null;S.cash=9000;upkeep(S)}assert(n>15,'served '+n)});

// ---- Stories for when things are going well
const happy=(seed,k)=>{
  const S=E.newClub('Test',seed);S.cash=2e5;S.rep=90;E.expand(S);for(const k of['club','club','bench','sofa','bench','darts','rack']){let ok=0;const R=E.roomAt(S);for(let z=0;z<R.d&&!ok;z++)for(let x=0;x<R.w&&!ok;x++)for(let r=0;r<4&&!ok;r++)if(!E.blocked(S,k,x,z,r)&&!E.buy(S,k,x,z,r))ok=1;assert(ok,k)}
  S.rep=55;S.cash=9000;S.dues=3;S.staff.bar=2;fair(S);for(let i=0;i<14;i++)E.addRegular(S,['senior','local','senior','club','darter','darter','local'][i%7],seed*31+i*977,80-i,{visits:20,mv:i<5?14:i<9?6:0,member:i<9,skill:[.7,.3,.6,.62,.3,.3,.35][i%7]});
  S.day=25;S.happyNext=S.skidNext=S.duelNext=999;const c=S.regs,sofa=S.items.find(i=>i.k==='sofa').id;for(const r of c)if(r.mv>9)r.seat=sofa;S.captain=c[0].id;S.pals=[{a:c[4].id,b:c[5].id,w:[3,2],k:'rivals',d:1},{a:c[0].id,b:c[2].id,w:[6,4],k:'friends',d:1}];
  E.openUp(S);S.tales=[];if(!E.happyStart(S,k,S.regs))return null;S.guests=[];E.talesGuests(S);S.guests.sort((a,b)=>a.t-b.t);return{S,t:S.tales[0],a:E.regular(S,S.tales[0].a),b:E.regular(S,S.tales[0].b)}};
const play7=(S,t,ans,each,n=18)=>{for(let d=0;d<n&&!t.end;d++){day(S,each);assert(S.phase==='report');E.nextDay(S);S.cash=9000;if(S.offer===t.k){const o=E.offer(S);for(const w of[o.text,o.a[0],o.b[0],o.c&&o.c[0]].map(x=>E.said(S,x)))assert(!/undefined|NaN/.test(w),w);assert(E.answer(S,ans).length>5)}S.offer=null}
  assert(!/undefined|NaN/.test(JSON.stringify([S.book,t,S.oldTales])))};
for(const[k,roles]of[['seat',['sit','glare','own']],['cap',['camp']],['turned',['vic','mark']],['darts',[]],['love',['pair','couple','guest']],['bye',[]]])test(`happy clubs: ${k} can be seen in the room, every answer ends it, and nobody is left behind`,()=>{
  for(const ans of[true,2,false]){const h=happy(2,k)||happy(5,k);assert(h,'starts');const{S,t,a,b}=h,seen=new Set();play7(S,t,ans,S=>{for(const p of S.parties)if(p.scene){seen.add(p.role);assert(p.m.length===(p.role==='pair'||p.role==='couple'?2:1))}});
    assert(t.end,k+' ends');if(ans===true)for(const r of roles)assert(seen.has(r),r);
    if(k==='seat'){const s=S.items.find(i=>i.id===t.seat);assert.equal(!!s.plate,ans===true);if(s.plate){S.parties=[];const l=a.love;E.sell(S,s.id);assert(a.love<l)}}
    if(k==='cap')assert([a.id,b.id].includes(S.captain)&&(ans||S.captain===a.id));
    if(k==='turned'){if(ans===true)assert(!a.gone);if(ans===2)assert(a.gone,'a broken promise')}
    if(k==='darts'){assert.match(t.lines.at(-1)[1],/2–[01] at darts/);assert.equal(S.trophies.some(t=>t.k==='cup'),ans===true)}
    if(k==='love'){assert.equal(a.wed,b.id);assert.equal(E.photos(S).some(p=>p.wed),ans!==false)}
    if(k==='bye'){S.offer=null;if(E.regular(S,t.a)){day(S);E.nextDay(S)}assert(!E.regular(S,t.a));assert.equal(S.left.length,1);assert(!S.regs.some(r=>r.gone&&r.id===t.a));const q=S.board.find(b=>b.r===t.a);assert(!q||q.away&&!q.gone);S.left[0].mail=S.day+1;S.cash=9000;S.offer=null;day(S);E.nextDay(S);assert(S.book.some(b=>b.k==='post'))}}
});
test('a promise of a better table, kept, keeps a star',()=>{const{S,t,a}=happy(2,'turned');day(S);E.nextDay(S);if(S.offer!=='turned'){S.offer=null;day(S);E.nextDay(S)}assert.equal(S.offer,'turned');E.answer(S,2);assert(t.promise);S.cash=5e4;S.parties=[];for(const x of E.tables(S,'snooker'))for(const g in E.GEAR)for(let i=0;i<2;i++)E.upgrade(S,x.id,g);S.offer=null;day(S);E.nextDay(S);assert(t.end&&!a.gone);assert.match(t.lines.at(-1)[1],/there it is/)});
test('a pupil gets better, and one day beats the teacher',()=>{let won=0;for(const s of[1,2,3]){const{S,t,b}=happy(s,'learn'),was=b.skill;let n=0;play7(S,t,true,S=>{for(const p of S.parties)if(p.lesson&&p.st==='play'){n++;assert.equal(p.rate,t.free?0:p.rate)}},24);assert(n&&b.skill>was+.05);if(t.end)won++}assert(won>1,'won '+won)});
test('nothing else takes the last dartboard before a grudge match',()=>{const{S,t}=happy(2,'darts');t.on=S.day;S.t=990;assert.equal(E.dartDue(S),1);S.t=700;assert.equal(E.dartDue(S),0)});
test('a busy club has a story of this sort about once a week, never the same one twice running',()=>{const{S}=happy(3,'turned');S.tales=[];S.happyNext=0;S.taleLast={};const k=[];for(let d=0;d<40;d++){S.day++;const n=S.nextTale;S.offer=null;E.happyNext(S,S.regs.filter(r=>!r.gone));if(S.nextTale>n){k.push(S.tales.at(-1).k);S.tales=[]}}assert(k.length>=4&&k.length<=11,k.join());for(let i=1;i<k.length;i++)assert(k[i]!==k[i-1])});

