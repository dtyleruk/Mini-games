// Snake Tron rules tests. Run from the repo root with Node 18+:  node --test snake-tron/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const seeded=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const U=0,R=1,D=2,L=3;
// A board with no apples and the snakes placed by hand, head first.
const board=(a,da,b,db)=>{const g=E.create(12,12,seeded(1));g.food=[];[[a,da],[b,db]].forEach(([c,d],i)=>{g.s[i].b=c;g.s[i].d=d});return g};
const far=[[10,10],[9,10],[8,10]];

test('both boards start fair: mirrored snakes and three apples',()=>{
  for(const [w,h] of [[32,20],[20,25]]){const g=E.create(w,h,seeded(2));
    g.s[0].b.forEach(([x,y],k)=>A.deepEqual(g.s[1].b[k],[w-1-x,h-1-y]));A.equal(g.food.length,E.FOOD)}
});
test('an apple adds length over the next few moves and is replaced',()=>{
  const g=board([[3,3],[2,3],[1,3]],R,far,U);g.food=[[4,3]];
  for(let i=0;i<=E.GROW;i++)E.step(g);
  A.equal(g.s[0].b.length,3+E.GROW);A.equal(g.food.length,1);
});
test('you cannot reverse, and quick double turns are both kept',()=>{
  const g=board([[5,5],[4,5],[3,5]],R,far,U);
  A.equal(E.turn(g,0,L),false);E.turn(g,0,U);E.turn(g,0,L);E.step(g);E.step(g);A.deepEqual(g.s[0].b[0],[4,4]);
});
test('wall, own tail and rival tail each lose the round',()=>{
  let g=E.step(board([[11,3],[10,3],[9,3]],R,[[5,8],[5,9],[5,10]],U));A.equal(g.winner,1);A.equal(g.s[0].why,'wall');
  g=E.step(board([[4,4],[4,5],[5,5],[5,4],[5,3],[4,3]],R,far,U));A.equal(g.winner,1);A.equal(g.s[0].why,'self');
  g=E.step(board([[4,5],[3,5],[2,5]],R,[[5,3],[5,4],[5,5],[5,6]],U));A.equal(g.winner,1);A.equal(g.s[0].why,'trap');
});
test('moving into a square a tail is just leaving is safe',()=>{
  const g=E.step(board([[4,5],[3,5],[2,5]],R,[[5,3],[5,4],[5,5]],U));A.equal(g.over,false);
});
test('head-on crashes are draws, with or without a gap',()=>{
  for(const x of [6,5]){const g=E.step(board([[4,5],[3,5],[2,5]],R,[[x,5],[x+1,5],[x+2,5]],L));A.equal(g.over,true);A.equal(g.winner,null);A.equal(g.s[0].why,'head')}
});
test('after TRON moves the tails stop retracting',()=>{
  const g=board([[3,3],[2,3],[1,3]],R,far,U);g.moves=E.TRON;E.step(g);E.step(g);
  A.equal(g.tron,true);A.deepEqual(g.s.map(s=>s.b.length),[5,5]);
});
test('two careful computer players always finish a round',()=>{
  for(let k=0;k<12;k++){const g=E.create(32,20,seeded(k));
    while(!g.over&&g.moves<E.TRON+g.w*g.h)for(let i=0;i<3;i++){if(i===2){E.step(g);break}const d=E.think(g,i,true);g.s[i].q=[];E.turn(g,i,d)}
    A.ok(g.over)}
});
test('hard computer beats easy computer most of the time, and rounds finish',()=>{
  let hard=0,easy=0,moves=0;const n=60;
  for(let k=0;k<n;k++){const g=k%2?E.create(32,20,seeded(k)):E.create(20,25,seeded(k)),h=k>>1&1;let m=0;
    while(!g.over&&m++<3000){for(let i=0;i<2;i++){const d=E.think(g,i,i===h);g.s[i].q=[];E.turn(g,i,d)}E.step(g)}
    A.ok(g.over,'round finished');moves+=m;if(g.winner===h)hard++;else if(g.winner!==null)easy++}
  console.log(`hard ${hard}, easy ${easy}, average ${Math.round(moves/n)} moves`);A.ok(hard>easy*2);
});
test('the easy computer holds its line instead of zigzagging',()=>{
  let moves=0,turns=0,back=0;
  for(let k=0;k<20;k++){const g=E.create(32,20,seeded(100+k));let prev=false,dir=g.s[0].d;
    while(!g.over&&g.moves<1500){for(let i=0;i<2;i++){const d=E.think(g,i,false);g.s[i].q=[];E.turn(g,i,d)}E.step(g);
      if(g.over)break;moves++;const t=g.s[0].d!==dir;if(t){turns++;if(prev)back++}prev=t;dir=g.s[0].d}}
  A.ok(turns/moves<.25,'turns on fewer than a quarter of its moves');A.ok(back<turns*.15,'rarely turns twice in a row');
});
test('the easy computer does not circle an apple without eating it',()=>{
  for(let k=0;k<40;k++){const g=E.create(k%2?32:20,k%2?20:25,seeded(300+k));let near=0;
    while(!g.over&&g.moves<1500){for(let i=0;i<2;i++){const d=E.think(g,i,i===1);g.s[i].q=[];E.turn(g,i,d)}E.step(g);if(g.over)break;
      const h=g.s[0].b[0];near=g.ate.includes(0)?0:g.food.some(f=>Math.max(Math.abs(f[0]-h[0]),Math.abs(f[1]-h[1]))<=2)?near+1:0;
      A.ok(near<30,'circled an apple for 30 moves')}}
});
test('Tron rules: no apples, and every move leaves a wall from the start',()=>{
  const g=E.create(32,20,seeded(5),'tron');A.equal(g.food.length,0);
  for(let i=0;i<3;i++)E.step(g);A.deepEqual(g.s.map(s=>s.b.length),[E.START+3,E.START+3]);
});
test('Snake rules: one snake on its own, and its tail always follows',()=>{
  const g=E.create(32,20,seeded(6),'snake');A.equal(g.s.length,1);A.equal(g.food.length,E.FOOD);
  g.food=[];g.moves=E.TRON+10;E.step(g);A.equal(g.tron,false);A.equal(g.s[0].b.length,E.START);
  while(!g.over)E.step(g);A.equal(g.s[0].why,'wall');A.equal(g.winner,null);
});
test('rounds finish under every rule set with the computer playing',()=>{
  for(const rules of ['both','snake','tron'])for(let k=0;k<8;k++){const g=E.create(k%2?32:20,k%2?20:25,seeded(500+k),rules);
    while(!g.over&&g.moves<3000){for(let i=0;i<g.s.length;i++){const d=E.think(g,i,i===0);g.s[i].q=[];E.turn(g,i,d)}E.step(g)}
    A.ok(g.over,rules+' round finished')}
});
