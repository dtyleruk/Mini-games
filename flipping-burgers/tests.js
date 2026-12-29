// Flipping Burgers engine tests. Run from the repo root with Node 18+:  node --test flipping-burgers/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const run=(G,secs)=>{for(let t=0;t<secs-1e-9;t+=.05)E.tick(G,.05)};
const OK={ok:true,veg:false},MEH={ok:false,veg:false};
// A player who makes one tap every `pace` seconds and always does the most useful thing.
function move(G){
  const cust=G.slots.map((c,i)=>({c,i})).filter(x=>x.c).sort((a,b)=>a.c.left-b.c.left);
  for(const {c,i} of cust)if(E.boardFor(G,c)>=0)return E.serve(G,i);
  const ripe=G.grill.map((m,i)=>({m,i})).filter(x=>x.m&&(E.burnt(G,x.m)||x.m.s[x.m.down]>=E.cookT(G,x.m))).sort((a,b)=>b.m.s[b.m.down]-a.m.s[a.m.down]);
  for(const {m,i} of ripe)if(E.tapDoes(G,m)!=='take')return E.tapGrill(G,i);
  // Finish the most urgent order that some board could still become.
  for(const {c} of cust){
    const hot=ripe.filter(x=>x.m.veg===c.o.v),b=G.boards.findIndex(b=>!b.bun&&b.p.length<=c.o.p&&(b.p.length||hot.length)&&b.p.every(x=>x.veg===c.o.v)&&b.t.every(t=>c.o.t.includes(t)));if(b<0)continue;
    if(G.sel!==b)return E.select(G,b);
    if(G.boards[b].p.length<c.o.p){if(hot.length)return E.tapGrill(G,hot[0].i);continue}
    if(b>=0&&c.o.t.every(t=>G.boards[b].t.includes(t)))return E.bunUp(G);
    return E.topping(G,c.o.t.find(t=>!G.boards[b].t.includes(t)));
  }
  for(const veg of [false,true]){
    const need=cust.reduce((s,x)=>s+(x.c.o.v===veg?x.c.o.p:0),0),have=[...G.grill,...G.boards.flatMap(b=>b.p)].filter(m=>m&&m.veg===veg).length;
    if(need>have&&G.grill.includes(null))return E.addPatty(G,-1,veg);
  }
}
function play(day,seed,pace){const G=E.newGame(day,rng(seed));let t=0;while(!G.over&&G.time<3000){E.tick(G,.05);if((t+=.05)>=pace){t=0;move(G)}G.ev.length=0}return G}

test('a patty cooks, flips, and goes on the board on three taps',()=>{
  const G=E.newGame(0,rng(1)),c=G.d.cook;E.addPatty(G);run(G,c+.1);A.equal(E.tapGrill(G,0),'flip');run(G,c+.1);A.equal(E.tapGrill(G,0),'take');A.deepEqual(G.boards[0].p,[{ok:true,veg:false}]);A.equal(G.grill[0],null);
});
test('flipping too soon only costs time',()=>{
  const G=E.newGame(0,rng(1)),c=G.d.cook;E.addPatty(G);run(G,c/2);E.tapGrill(G,0);run(G,c+.1);A.equal(E.tapGrill(G,0),'flip');run(G,c/2+.1);A.equal(E.tapGrill(G,0),'take');
});
test('a forgotten patty burns, can only be binned, and costs 50p',()=>{
  const G=E.newGame(0,rng(1));G.cash=200;E.addPatty(G);run(G,G.d.burn+.1);A.equal(E.tapGrill(G,0),'bin');A.equal(G.cash,150);A.equal(G.waste,1);
  G.cash=20;G.boards[0].p.push(OK);E.bin(G,0);A.equal(G.cash,0);
});
test('only an exact match can be served',()=>{
  const G=E.newGame(5,rng(2));G.slots[0]={id:0,o:{p:2,t:['cheese']},wait:40,left:20};
  const b=G.boards[0];b.bun=true;b.p=[OK];b.t=['cheese'];A.ok(!E.serve(G,0));b.p=[OK,MEH];b.t=['cheese','lettuce'];A.ok(!E.serve(G,0));
  E.topping(G,'lettuce');A.ok(E.serve(G,0));A.equal(G.cash,550+100+50);A.equal(G.boards[0].p.length,0);A.equal(G.slots[0],null);
});
test('a burger on any board can be served, once it has a bun',()=>{
  const G=E.newGame(0,rng(2));G.slots[1]={id:0,o:{p:1,t:[]},wait:40,left:40};G.boards[2].p=[MEH];A.ok(!E.serve(G,1));A.ok(G.ev.at(-1).bun);E.bunUp(G,2);A.ok(!E.serve(G,1,0));A.ok(E.serve(G,1,2));A.ok(!G.boards[2].bun);A.equal(G.cash,500);
});
test('a full board sends a tapped patty to an empty one, and it stays on the grill if there is none',()=>{
  const G=E.newGame(0,rng(1)),ripe=()=>({s:[6,6],down:0,veg:false});
  for(let b=0;b<3;b++){G.grill[0]=ripe();E.tapGrill(G,0);A.equal(G.boards[b].p.length,1)}
  G.grill[0]=ripe();A.equal(E.tapGrill(G,0),null);A.ok(G.grill[0]);
});
test('a dragged patty comes off the grill only when both sides are cooked, onto the board it is dropped on',()=>{
  const G=E.newGame(0,rng(1));E.addPatty(G,2);A.ok(G.grill[2]);run(G,G.d.cook+.1);A.ok(!E.dragPatty(G,2,1));A.ok(G.grill[2]);
  E.tapGrill(G,2);run(G,G.d.cook+.1);G.boards[0].p=[OK];A.ok(!E.dragPatty(G,2,0));A.ok(E.dragPatty(G,2,1));A.equal(G.boards[1].p.length,1);A.equal(G.grill[2],null);
});
test('a second tap takes a bun or topping off, but a second drag does not',()=>{
  const G=E.newGame(1,rng(1));E.bunUp(G);E.bunUp(G);A.ok(!G.boards[0].bun);E.bunUp(G,1);E.bunUp(G,1);A.ok(G.boards[1].bun);
  E.topping(G,'cheese',2);E.topping(G,'cheese',2);A.deepEqual(G.boards[2].t,['cheese']);E.topping(G,'cheese');A.deepEqual(G.boards[2].t,[]);
});
test('anything can go in the bin, and only patties cost money',()=>{
  const G=E.newGame(1,rng(1));G.cash=300;A.ok(!E.bin(G,0));A.ok(!E.binPatty(G,0));
  E.bunUp(G);E.topping(G,'cheese');A.ok(E.bin(G,0));A.equal(G.cash,300);A.deepEqual(G.boards[0],{p:[],t:[],bun:false});
  E.addPatty(G);A.ok(E.binPatty(G,0));A.equal(G.cash,250);A.equal(G.grill[0],null);G.boards[1].p=[OK,OK];E.bin(G,1);A.equal(G.cash,150);A.equal(G.waste,3);
});
test('veggie patties cook faster, only on veggie days, and never share a bun with beef',()=>{
  const d=E.DAYS.findIndex(d=>d.veg&&d.dbl),G=E.newGame(d,rng(1));A.equal(E.addPatty(E.newGame(0,rng(1)),-1,true),-1);
  E.addPatty(G,0,true);E.addPatty(G,1);run(G,G.d.cook*.8);A.equal(E.tapGrill(G,0),'flip');A.ok(G.ev.every(e=>!e.early));run(G,G.d.cook*.8);E.tapGrill(G,1);run(G,G.d.cook+.1);
  A.ok(E.dragPatty(G,0,0));A.ok(!E.dragPatty(G,1,0));A.equal(G.ev.at(-1).k,'mixed');A.equal(E.tapGrill(G,1),'take');A.equal(G.boards[1].p.length,1);
  G.slots[0]={id:0,o:{p:1,v:true,t:[]},wait:40,left:40};E.bunUp(G,1);A.ok(!E.serve(G,0));E.bunUp(G,0);A.ok(E.serve(G,0));
});
test('no day has more toppings than fit on a phone',()=>{for(const d of E.DAYS)A.ok(d.tops.length<=5)});
test('doing nothing earns nothing and every customer leaves',()=>{
  for(let d=0;d<E.DAYS.length;d++){const G=play(d,d,Infinity);A.ok(G.over);A.equal(G.lost,G.d.n);A.equal(E.stars(G),0)}
  const G=play('rush',1,Infinity);A.ok(G.over);A.equal(G.lost,E.LIVES);
});
test('orders only use what is on sale that day',()=>{
  for(let d=0;d<E.DAYS.length;d++)for(let s=0;s<30;s++){const G=E.newGame(d,rng(s));A.equal(G.orders.length,G.d.n);for(const o of G.orders){A.ok(o.t.every(t=>G.d.tops.includes(t)));A.ok(o.t.length<=G.d.max);A.ok(o.p===1||G.d.dbl);A.ok(!o.v||G.d.veg)}}
});
const avg=(d,pace,N=40)=>{let s=0;for(let i=0;i<N;i++)s+=E.stars(play(d,i*31+d,pace));return s/N};
test('every day can earn three stars at a quick pace, and a slow player still gets through the early ones',()=>{
  const table=E.DAYS.map((d,i)=>[.5,.8,1.2,1.8].map(p=>avg(i,p)));
  if(process.env.SHOW)console.log(table.map((r,i)=>`${i+1} ${r.map(x=>x.toFixed(2)).join('  ')}`).join('\n'),'\nrush',[.5,.8,1.2,1.8].map(p=>{let s=0;for(let i=0;i<20;i++)s+=play('rush',i,p).served;return s/20}));
  table.forEach((r,i)=>A.ok(r[0]>=2.5,`day ${i+1} at a quick pace: ${r[0]}`));
  for(let i=0;i<4;i++)A.ok(table[i][3]>=1,`day ${i+1} at a slow pace: ${table[i][3]}`);
  A.ok(table.at(-1)[3]<table[0][3]);
});
test('the endless rush always ends',()=>{for(let s=0;s<10;s++)A.ok(play('rush',s,.4).over)});
