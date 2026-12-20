// Gift Express engine tests. Run from the repo root with Node 18+:  node --test gift-express/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports,K=E.K;
// Boards in game units: wide, landscape, square (rare), portrait phones.
const BOARDS=[[1260,720],[1100,720],[720,720],[720,1100],[720,1152]];
const tracksOf=(L,W,H)=>L.trains.map(d=>({d,T:E.buildTrack(d.track,W,H)}));
const cannonOf=(L,W,H)=>L.cannon||E.buildTrack(L.trains[0].track,W,H).cannon;

// A simple player: aims (leading the target) at the furthest-along wagon it can hit cleanly with the
// gift in the cannon, swaps if only the next gift has a clean shot, otherwise dumps the gift into empty snow.
function bot(G){
 if(G.hook)return;
 // a gift is stuck: get the hook out and pull it back if there's a clear line to it
 const jam=E.allCars(G).flatMap(c=>c.stuck.map((x,i)=>x!=null&&E.visibleS(c.tr,c.s)?[c,i]:null).filter(Boolean)).find(([c,i])=>{const r=E.rayHit(G,E.leadAim(G,c,i,K.HOOK_V));return r.car===c&&r.slot===i});
 if(jam){E.toggleHook(G);G.cannon.a=E.leadAim(G,jam[0],jam[1],K.HOOK_V);E.fire(G);return}
 // targets are [wagon, empty slot]; the shot must reach that very slot first
 const clean=g=>E.allCars(G).filter(c=>E.visibleS(c.tr,c.s)&&(g===E.RAINBOW||c.c===g)).sort((a,b)=>(b.s/b.tr.T.L)-(a.s/a.tr.T.L))
  .flatMap(c=>c.slots.map((f,i)=>E.open(c,i)?[c,i]:null).filter(Boolean)).find(([c,i])=>{const r=E.rayHit(G,E.leadAim(G,c,i));return r.car===c&&r.slot===i});
 let t=clean(G.cur);
 if(!t&&clean(G.next)){E.swap(G);t=clean(G.cur)}
 if(t){G.cannon.a=E.leadAim(G,t[0],t[1])}
 else{for(let i=0;i<72;i++){const a=i*E.TAU/72;if(E.rayHit(G,a).none){G.cannon.a=a;break}}}
 E.fire(G);
}
function play(li,W,H,every,seed=1){
 const G=E.createGame(li,W,H,E.rng(seed));let next=0;
 while(!G.done&&G.t<400){E.step(G,1/60);if(G.phase==='run'&&G.t>=next){bot(G);next=G.t+every}}
 return G;
}

test('every track fits on every board shape and leaves room to play',()=>{
 for(const L of E.LEVELS)for(const [W,H] of BOARDS){const C=cannonOf(L,W,H);
  for(const {d,T} of tracksOf(L,W,H)){const tag=`${L.name} ${d.track} ${W}x${H}`;
   for(let i=0;i<T.n;i++){A.ok(T.x[i]>20&&T.x[i]<W-20&&T.y[i]>20&&T.y[i]<H-20,tag+' track off the board')}
   const avg=L.caps.reduce((n,c)=>n+K.carLen(c)+K.GAP,0)/L.caps.length,train=Math.round(K.LOCO_L+d.cars*avg);A.ok(T.L>train*(W===H?1.3:1.5),`${tag}: track ${T.L|0} vs train ${train}`);
   for(let i=0;i<T.n;i+=2){A.ok(Math.hypot(T.x[i]-C[0],T.y[i]-C[1])>75,tag+' track too close to the cannon')}
  }}
});
test('no track runs over itself or over another train\'s track',()=>{
 for(const L of E.LEVELS)for(const [W,H] of BOARDS){const ts=tracksOf(L,W,H).map(x=>x.T);
  for(let a=0;a<ts.length;a++)for(let b=a;b<ts.length;b++){const P=ts[a],Q=ts[b];
   for(let i=0;i<P.n;i+=3)for(let j=a===b?i+60:0;j<Q.n;j+=3){const d=Math.hypot(P.x[i]-Q.x[j],P.y[i]-Q.y[j]);
    A.ok(d>K.CAR_W+30,`${L.name} ${W}x${H}: ${P.id}@${i} and ${Q.id}@${j} only ${d.toFixed(0)} apart`)}}}
});
test('no bend is too tight for a wagon',()=>{
 for(const id of Object.keys(E.TRACKS))for(const [W,H] of BOARDS){const T=E.buildTrack(id,W,H);
  for(let i=10;i<T.n-10;i++){let da=T.a[i+10]-T.a[i-10];da=Math.atan2(Math.sin(da),Math.cos(da));const r=40/Math.abs(da||1e-9);A.ok(r>50,`${id} ${W}x${H}: radius ${r.toFixed(0)} at ${i}`)}}
});
test('the cannon only offers colours still on the trains',()=>{
 const G=E.createGame(13,1260,720,E.rng(5));
 for(let k=0;k<500;k++){const c=E.pick(G);A.ok(c===E.RAINBOW||E.allCars(G).some(x=>x.c===c))}
});
const toRun=G=>{while(G.phase!=='run')E.step(G,1/60);return G};
const clearShot=G=>E.allCars(G).find(c=>!c.pw&&c.cap===1&&E.rayHit(G,E.leadAim(G,c)).car===c);
const shoot=(G,car,colour)=>{G.cur=colour;G.cool=0;G.cannon.a=E.leadAim(G,car);E.fire(G);for(let i=0;i<60;i++)E.step(G,1/60)};
test('a matching gift fills a wagon; a wrong one jams its slot until the hook pulls it back as the next shot',()=>{
 const G=toRun(E.createGame(0,1260,720,E.rng(2)));const car=clearShot(G);A.ok(car);const n=E.carsLeft(G),wrong=(car.c+1)%G.level.colors;
 A.equal(E.toggleHook(G),false,'nothing stuck: no hook');
 shoot(G,car,wrong);A.equal(car.stuck[0],wrong);A.equal(G.wrong,1);A.equal(E.carsLeft(G),n);
 shoot(G,car,car.c);A.equal(E.carsLeft(G),n,'blocked: the right gift bounces off');A.equal(car.fill,0);
 G.cur=car.c;A.ok(E.toggleHook(G));A.ok(G.hookMode);G.cannon.a=E.leadAim(G,car,0,K.HOOK_V);A.ok(E.fire(G));A.ok(G.hook);A.equal(G.cur,car.c,'firing the hook keeps your gift');
 for(let i=0;i<90&&G.hook;i++)E.step(G,1/60);
 A.equal(G.hook,null,'hook is back');A.equal(car.stuck[0],null,'slot cleared');A.equal(G.cur,wrong,'the stuck gift is your next shot');A.equal(G.next,car.c);
 shoot(G,car,car.c);A.equal(E.carsLeft(G),n-1);
});
test('a hook that misses comes back empty, and tapping again puts the hook away',()=>{
 const G=toRun(E.createGame(0,1260,720,E.rng(2)));const car=clearShot(G);shoot(G,car,(car.c+1)%G.level.colors);
 A.ok(E.toggleHook(G));A.ok(E.toggleHook(G));A.equal(G.hookMode,false);
 const cur=G.cur;E.toggleHook(G);for(let i=0;i<72;i++){const a=i*E.TAU/72;if(E.rayHit(G,a).none){G.cannon.a=a;break}}E.fire(G);
 for(let i=0;i<120&&G.hook;i++)E.step(G,1/60);A.equal(G.hook,null);A.equal(G.cur,cur);A.notEqual(car.stuck[0],null);
});
test('bonus wagons: freeze stops the trains, cracker pops its neighbours, rainbow loads rainbow gifts, back up reverses',()=>{
 const mk=(pw,wait=300)=>{const G=toRun(E.createGame(2,1260,720,E.rng(4)));for(const c of E.allCars(G)){c.pw=null;c.cap=1;c.slots=[false];c.stuck=[null]}for(let i=0;i<wait;i++)E.step(G,1/60);const car=clearShot(G);car.pw=pw;return{G,car,tr:car.tr}};
 {const {G,car,tr}=mk('freeze');shoot(G,car,car.c);const h=tr.head;for(let i=0;i<120;i++)E.step(G,1/60);A.equal(tr.head,h,'frozen');for(let i=0;i<300;i++)E.step(G,1/60);A.ok(tr.head>h,'moving again')}
 {const {G,car,tr}=mk('cracker');const i=tr.cars.indexOf(car),n=E.carsLeft(G),want=(i>0)+(i<tr.cars.length-1);shoot(G,car,car.c);A.equal(E.carsLeft(G),n-1-want)}
 {const {G,car}=mk('rainbow');shoot(G,car,car.c);A.equal(G.cur,E.RAINBOW);A.equal(G.next,E.RAINBOW);E.fire(G);A.equal(G.next,E.RAINBOW)}
 {const {G,car,tr}=mk('backup',360);const h=tr.head;shoot(G,car,car.c);A.ok(tr.head<h-K.PITCH*2,'rolled back')}
});
test('wagons that crash together pop if they match, and chain; wagons that do not match just couple up',()=>{
 const setup=cols=>{const G=toRun(E.createGame(0,1260,720,E.rng(3)));const tr=G.trains[0];for(let i=0;i<tr.cars.length;i++){tr.cars[i].c=cols[i]??2;tr.cars[i].cap=1;tr.cars[i].slots=[false];tr.cars[i].stuck=[null];tr.cars[i].pw=null}return{G,tr}};
 const settle=G=>{for(let i=0;i<360;i++)E.step(G,1/60)};
 {const {G,tr}=setup([0,1,0]);E.popCar(G,tr.cars[1]);settle(G);A.equal(G.popped,3,'the two reds crash and pop')}
 {const {G,tr}=setup([1,0,2,0,1]);E.popCar(G,tr.cars[2]);settle(G);A.equal(G.popped,5,'red pair pops, then the blue pair it brings together')}
 {const {G,tr}=setup([0,1,2,0]);const n=tr.cars.length;E.popCar(G,tr.cars[1]);settle(G);A.equal(G.popped,1);A.equal(tr.cars.length,n-1)}
 {const {G,tr}=setup([1,0,1]);tr.cars[0].stuck[0]=3;E.popCar(G,tr.cars[1]);settle(G);A.equal(G.popped,3,'a wagon with a stuck gift still pops in a crash')}
});
test("a double wagon is a bit shorter than two singles and takes a gift in each half: hit the empty half, a full half bounces the gift off",()=>{
 let G,car;
 for(let seed=1;seed<20&&!car;seed++){G=toRun(E.createGame(4,1260,720,E.rng(seed)));for(let i=0;i<300;i++)E.step(G,1/60);
  car=E.allCars(G).find(c=>c.cap===2&&!c.pw&&[0,1].every(i=>E.rayHit(G,E.leadAim(G,c,i)).car===c))}
 A.ok(car,'a double wagon in clear view');
 A.equal(car.len,K.carLen(2));A.ok(car.len<2*K.CAR_L&&car.len>K.CAR_L*1.5);
 const at=i=>{G.cur=car.c;G.cool=0;G.cannon.a=E.leadAim(G,car,i);E.fire(G);for(let k=0;k<40;k++)E.step(G,1/60)};
 const s=[0,1].find(i=>E.rayHit(G,E.leadAim(G,car,i)).slot===i);at(s);A.deepEqual(car.slots.map(Boolean),s===0?[true,false]:[false,true]);
 // aim at the far end of the full half: it bounces off with no penalty
 const far=(G2,i)=>{const tr=car.tr,v=tr.state==='run'&&!(G2.freeze>0)?tr.v:0,C=G2.cannon,o=car.s+E.slotMid(car,i)+(i===0?-1:1)*car.len/car.cap*.35;let p=E.pos(tr.T,o);for(let k=0;k<2;k++){p=E.pos(tr.T,o+v*(Math.hypot(p.x-C.x,p.y-C.y)-K.MUZZLE)/K.GIFT_V)}return Math.atan2(p.y-C.y,p.x-C.x)};
 const w=G.wrong;G.cur=car.c;G.cool=0;G.cannon.a=far(G,s);E.fire(G);for(let k=0;k<40;k++)E.step(G,1/60);
 A.equal(car.fill,1,'full half bounced');A.equal(G.wrong,w,'no penalty for hitting the full half');
 // a near miss on the full half, next to the open one, drops in
 const near=(i)=>{const tr=car.tr,C=G.cannon,o=car.s+E.slotMid(car,i)+(i===0?1:-1)*car.len/car.cap*.3;let p=E.pos(tr.T,o);for(let k=0;k<2;k++){p=E.pos(tr.T,o+tr.v*(Math.hypot(p.x-C.x,p.y-C.y)-K.MUZZLE)/K.GIFT_V)}return Math.atan2(p.y-C.y,p.x-C.x)};
 G.cur=car.c;G.cool=0;G.cannon.a=near(s);const r=E.rayHit(G,G.cannon.a);E.fire(G);for(let k=0;k<40;k++)E.step(G,1/60);
 if(r.car===car&&r.slot===s)A.ok(!E.allCars(G).includes(car),'near miss went into the open half: popped');
 else{at(1-s);A.ok(!E.allCars(G).includes(car),'both halves filled: popped')}
});
test('if nobody shoots, the first train reaches its tunnel on time and the level is lost',()=>{
 for(let li=0;li<E.LEVELS.length;li++){const G=E.createGame(li,1260,720,E.rng(li));
  while(G.phase!=='lost'&&G.t<500)E.step(G,1/60);
  A.equal(G.phase,'lost',`level ${li+1}`);const tr=G.loser;A.ok(tr.state==='lost')}
});
test('the second train waits in its shed, then follows the first',()=>{
 const G=E.createGame(3,1260,720,E.rng(1)),[a,b]=G.trains;A.equal(b.state,'wait');
 toRun(G);A.equal(a.state,'run');A.equal(b.state,'wait');
 for(let i=0;i<60*b.def.delay;i++)E.step(G,1/60);A.notEqual(b.state,'wait');
 while(b.state==='intro')E.step(G,1/60);A.equal(b.state,'run');A.ok(Math.abs(b.v-(b.T.L-K.LOCO_L/2-b.runStart)/b.def.time)<1e-9);
});
test('a steady player wins every level on every board shape',()=>{
 const res=[];
 for(let li=0;li<E.LEVELS.length;li++)for(const [W,H] of [[1260,720],[720,1100],[720,720]])for(const seed of [1,2,3]){
  const G=play(li,W,H,1.0,seed);A.equal(G.phase,'won',`level ${li+1} ${W}x${H} seed ${seed}: ${E.carsLeft(G)} left`);res.push([li,W,seed,G.stars,G.left.toFixed(2),G.shots])}
 if(process.env.VERBOSE)console.log(res.map(r=>r.join(' ')).join('\n'));
});
