// Gift Express engine tests. Run from the repo root with Node 18+:  node --test gift-express/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports,K=E.K;
// Boards in game units: wide, landscape, square (rare), portrait phones.
const BOARDS=[[1260,720],[1100,720],[720,720],[720,1100],[720,1152]];

// A simple player: aims (leading the target) at the furthest-along wagon it can hit cleanly with the
// gift in the cannon, swaps if only the next gift has a clean shot, otherwise dumps the gift into empty snow.
function bot(G){
 const want=c=>G.cur===E.RAINBOW||c===G.cur,clean=g=>G.cars.filter(c=>E.visibleS(G,c.s)&&(g===E.RAINBOW||c.c===g)).sort((a,b)=>b.s-a.s)
  .find(c=>{const a=E.leadAim(G,c),r=E.rayHit(G,a);return r.car===c});
 let t=clean(G.cur);
 if(!t&&clean(G.next)){E.swap(G);t=clean(G.cur)}
 if(t){G.cannon.a=E.leadAim(G,t)}
 else{for(let i=0;i<72;i++){const a=i*E.TAU/72;if(E.rayHit(G,a).none){G.cannon.a=a;break}}}
 E.fire(G);
}
function play(li,W,H,every,seed=1){
 const G=E.createGame(li,W,H,E.rng(seed));let next=0;
 while(!G.done&&G.t<400){E.step(G,1/60);if(G.phase==='run'&&G.t>=next){bot(G);next=G.t+every}}
 return G;
}

test('every track fits on every board shape and leaves room to play',()=>{
 for(const L of E.LEVELS)for(const [W,H] of BOARDS){const T=E.buildTrack(L.track,W,H),tag=`${L.name} ${W}x${H}`;
  for(let i=0;i<T.n;i++){A.ok(T.x[i]>20&&T.x[i]<W-20&&T.y[i]>20&&T.y[i]<H-20,tag+' track off the board')}
  const train=K.LOCO_L+L.cars*K.PITCH;A.ok(T.L>train*(W===H?1.3:1.5),`${tag}: track ${T.L|0} vs train ${train}`);
  for(let i=0;i<T.n;i+=2){A.ok(Math.hypot(T.x[i]-T.cannon[0],T.y[i]-T.cannon[1])>75,tag+' track too close to the cannon')}
 }
});
test('the track never runs over itself',()=>{
 for(const id of Object.keys(E.TRACKS))for(const [W,H] of BOARDS){const T=E.buildTrack(id,W,H);
  for(let i=0;i<T.n;i+=3)for(let j=i+60;j<T.n;j+=3){const d=Math.hypot(T.x[i]-T.x[j],T.y[i]-T.y[j]);A.ok(d>K.CAR_W+30,`${id} ${W}x${H}: sections ${i} and ${j} only ${d.toFixed(0)} apart`)}}
});
test('no bend is too tight for a wagon',()=>{
 for(const id of Object.keys(E.TRACKS))for(const [W,H] of BOARDS){const T=E.buildTrack(id,W,H);
  for(let i=10;i<T.n-10;i++){let da=T.a[i+10]-T.a[i-10];da=Math.atan2(Math.sin(da),Math.cos(da));const r=40/Math.abs(da||1e-9);A.ok(r>50,`${id} ${W}x${H}: radius ${r.toFixed(0)} at ${i}`)}}
});
test('the cannon only offers colours still on the train',()=>{
 const G=E.createGame(9,1260,720,E.rng(5));
 for(let k=0;k<500;k++){const c=E.pick(G);A.ok(c===E.RAINBOW||G.cars.some(x=>x.c===c))}
});
test('a matching gift fills a wagon, the wrong one bounces and jolts the train',()=>{
 const G=E.createGame(0,1260,720,E.rng(2));while(G.phase!=='run')E.step(G,1/60);
 const car=G.cars.find(c=>E.rayHit(G,E.leadAim(G,c)).car===c);A.ok(car);
 const wrong=(car.c+1)%G.level.colors;G.cur=wrong;G.cannon.a=E.leadAim(G,car);const h0=G.head,n=G.cars.length;
 E.fire(G);for(let i=0;i<60;i++)E.step(G,1/60);
 A.equal(G.cars.length,n);A.ok(G.head-h0>G.v+K.JOLT-1,'jolted');A.equal(G.wrong,1);
 G.cur=car.c;G.cool=0;G.cannon.a=E.leadAim(G,car);E.fire(G);for(let i=0;i<60;i++)E.step(G,1/60);
 if(car.cap===1)A.equal(G.cars.length,n-1);else A.equal(car.fill,1);
});
test('if nobody shoots, the train reaches the tunnel on time and the level is lost',()=>{
 for(let li=0;li<E.LEVELS.length;li++){const G=E.createGame(li,1260,720,E.rng(li));let runAt=0;
  while(G.phase!=='lost'&&G.t<500){E.step(G,1/60);if(G.phase==='run'&&!runAt)runAt=G.t}
  A.equal(G.phase,'lost');A.ok(Math.abs(G.t-runAt-G.level.time)<.5,`level ${li+1}`)}
});
test('a steady player wins every level on every board shape',()=>{
 const res=[];
 for(let li=0;li<E.LEVELS.length;li++)for(const [W,H] of [[1260,720],[720,1100],[720,720]])for(const seed of [1,2,3]){
  const G=play(li,W,H,1.0,seed);A.equal(G.phase,'won',`level ${li+1} ${W}x${H} seed ${seed}: ${G.cars.length} left`);res.push([li,W,seed,G.stars,G.left.toFixed(2),G.shots])}
 if(process.env.VERBOSE)console.table(res);
});
