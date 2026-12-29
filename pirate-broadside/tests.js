// Checks the rules in the "engine" script of index.html. Run with: node --test pirate-broadside/tests.js
const {test}=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E=new Function(src+';return{newGame,moves,orders,resolve,shot,cone,think,legal,len,dist,isRock,safeR,cells,planTeam,team,HULL,RANGE}')();
const ship=(q,r,d,o)=>({q,r,d,hp:10,cd:[0,0],powder:false,still:false,...o});
const sea=(a,b,o)=>({R:4,n:1,turn:1,rng:1,rocks:[],crate:null,over:false,winner:null,ships:[a,b],...o});
const hold={m:'stay',g:0};
const rng=n=>()=>{n=(n*1103515245+12345)&0x7fffffff;return n/0x7fffffff};

test('maps are fair: islands mirror each other and leave the starts and the middle clear',()=>{
  for(let i=0;i<500;i++){const s=E.newGame(i*7919);
    assert.equal(s.rocks.length,6);
    for(const [q,r] of s.rocks){assert(E.isRock(s,-q,-r));assert(E.len(q,r)>1);assert(s.ships.every(p=>E.len(p.q-q,p.r-r)>1))}}
});
test('shot() and cone() agree on what a broadside can reach',()=>{
  for(let d=0;d<6;d++)for(const side of[-1,1]){const p=ship(0,0,d),c=new Set(E.cone(p,side).map(h=>h.q+','+h.r));
    assert.equal(c.size,9);
    for(const [q,r] of E.cells(4))if(q||r)assert.equal(!!E.shot(sea(p,p),p,ship(q,r,0),side),c.has(q+','+r),`${d} ${side} ${q},${r}`)}
});
test('odds fall with distance, raking and powder add cannonballs, islands block',()=>{
  const p=ship(0,0,0); // starboard covers headings 1 and 2
  const is=(h,balls,odds)=>assert.deepEqual([h.balls,h.odds],[balls,odds]);
  is(E.shot(sea(p,p),p,ship(0,1,0),1),3,.85);
  is(E.shot(sea(p,p),p,ship(0,2,0),1),3,.6);
  is(E.shot(sea(p,p),p,ship(0,3,0),1),3,.35);
  is(E.shot(sea(p,p),p,ship(0,2,1),1),4,.6);
  assert.equal(E.shot(sea(p,p),p,ship(0,2,0),-1),null);
  assert.equal(E.shot(sea(p,p,{rocks:[[0,1]]}),p,ship(0,2,0),1),null);
  is(E.shot(sea(p,p),ship(0,0,0,{powder:true}),ship(0,2,0),1),5,.6);
});
test('each cannonball that hits does 1 damage, about as often as the odds say',()=>{
  for(const [n,odds] of [[1,.85],[2,.6],[3,.35]]){let hits=0;
    for(let i=0;i<4000;i++){const {s,ev}=E.resolve(sea(ship(0,0,0),ship(0,n,0),{rng:i*7919}),[{m:'stay',g:1},hold]);
      assert.equal(10-s.ships[1].hp,ev.shots[0].dmg);hits+=ev.shots[0].dmg}
    assert(Math.abs(hits/12000-odds)<.02,`${n}: ${hits/12000}`)}
});
test('the computer plans on averages, so the dice to come make no difference to it',()=>{
  const at=n=>sea(ship(0,0,0),ship(0,2,0),{rng:n}),o=[{m:'stay',g:1},hold];
  for(let i=0;i<50;i++){assert.deepEqual(E.resolve(at(i),o,true).s.ships,E.resolve(at(0),o,true).s.ships);assert.deepEqual(E.think(at(i),0,2,rng(5)),E.think(at(0),0,2,rng(5)))}
});
test('a side that fires is empty for exactly one turn',()=>{
  let s=sea(ship(-3,0,0),ship(3,0,0));
  s=E.resolve(s,[{m:'stay',g:1},hold]).s;
  assert(!E.legal(s,0,{m:'ahead',g:1}));assert(E.legal(s,0,{m:'ahead',g:-1}));
  s=E.resolve(s,[{m:'ahead',g:0},{m:'left',g:0}]).s;
  assert(E.legal(s,0,{m:'ahead',g:1}));
});
test('rams stop both ships and hurt the one sitting still more',()=>{
  const a=E.resolve(sea(ship(0,0,0),ship(1,0,2)),[{m:'full',g:0},hold]);
  assert.deepEqual(a.s.ships.map(p=>[p.q,p.r,p.hp]),[[0,0,9],[1,0,8]]);
  const b=E.resolve(sea(ship(0,0,0),ship(1,0,3)),[{m:'ahead',g:0},{m:'ahead',g:0}]);
  assert.deepEqual(b.s.ships.map(p=>[p.q,p.r,p.hp]),[[0,0,8],[1,0,8]]);
});
test('crates mend the hull or load extra powder',()=>{
  const run=(kind,hp)=>E.resolve(sea(ship(0,0,0,{hp}),ship(-3,0,0),{crate:{q:1,r:0,kind}}),[{m:'full',g:0},hold]).s;
  assert.equal(run('planks',5).ships[0].hp,7);assert.equal(run('planks',9).ships[0].hp,10);assert(run('powder',5).ships[0].powder);
});
test('sunk is sunk: if both ships go down on one turn nobody wins',()=>{
  const seen=new Set();
  for(let i=0;i<300;i++){const s=E.resolve(sea(ship(0,0,0,{hp:2}),ship(0,1,3,{hp:1}),{rng:i*7919}),[{m:'stay',g:1},{m:'stay',g:1}]).s,[a,b]=s.ships.map(p=>p.hp);
    assert.equal(s.over,!a||!b);assert.equal(s.winner,s.over&&(a||b)?(a?0:1):null);seen.add(!a&&!b)}
  assert(seen.has(true));
});
test('random games: always a legal move, never two ships on one hex or on an island, always finishes',()=>{
  const r=rng(42);
  for(let g=0;g<400;g++){let s=E.newGame(g),n=0;
    while(!s.over){
      const o=[0,1].map(i=>{const l=E.orders(s,i);assert(l.length);const x=l[Math.floor(r()*l.length)];assert(E.legal(s,i,x));return x});
      const before=JSON.stringify(s),a=E.resolve(s,o).s;
      assert.equal(JSON.stringify(s),before);assert.deepEqual(E.resolve(JSON.parse(before),o).s,a);s=a;
      assert(E.dist(s.ships[0],s.ships[1])>0);
      for(const p of s.ships){assert(E.len(p.q,p.r)<=s.R);assert(!E.isRock(s,p.q,p.r))}
      assert(++n<40)}}
});
test('better captains win more often',()=>{
  const r=rng(7);let w=0,l=0;
  for(let g=0;g<160;g++){let s=E.newGame(g);const me=g%2;
    while(!s.over)s=E.resolve(s,[0,1].map(i=>E.think(s,i,i===me?1:0,r))).s;
    if(s.winner===me)w++;else if(s.winner!==null)l++}
  assert(w>l*1.5,`${w} to ${l}`);
});

// ---------- fleets
const fleet=(...ships)=>({...sea(),n:ships.length/2,ships});
test('fleet maps: every ship starts on its own clear hex, mirrored by an enemy',()=>{
  for(let n=2;n<6;n++)for(let i=0;i<100;i++){const s=E.newGame(i*7919,n);assert.equal(s.ships.length,2*n);
    assert.equal(new Set(s.ships.map(p=>p.q+','+p.r)).size,2*n);
    s.ships.forEach((p,k)=>{assert(E.len(p.q,p.r)<=s.R);assert(!E.isRock(s,p.q,p.r));if(k%2){const m=s.ships[k-1];assert(p.q===-m.q&&p.r===-m.r)}})}
});
test('guns pick the nearest enemy and never a friend',()=>{
  const s=fleet(ship(0,0,0),ship(0,3,0),ship(0,1,0),ship(0,2,0)),o=[{m:'stay',g:1},hold,hold,hold],f=E.resolve(s,o).ev.shots[0];
  assert.equal(f.at,3);
});
test('friends who clash stop without damage; enemies ram',()=>{
  const a=E.resolve(fleet(ship(0,0,0),ship(-3,0,0),ship(2,0,3),ship(-3,2,0)),[{m:'ahead',g:0},hold,{m:'ahead',g:0},hold]).s;
  assert.deepEqual([a.ships[0],a.ships[2]].map(p=>[p.q,p.r,p.hp]),[[0,0,10],[2,0,10]]);
});
test('sunk ships are out of the way, and a team loses only when its last ship goes',()=>{
  const s=fleet(ship(0,0,0),ship(1,0,3,{hp:0}),ship(-3,0,0,{hp:0}),ship(0,1,0,{hp:1}));
  const a=E.resolve(s,[{m:'ahead',g:0},null,null,hold]).s;
  assert.deepEqual([a.ships[0].q,a.ships[0].hp,a.over],[1,10,false]);
  for(let i=0;i<20;i++){const b=E.resolve({...s,rng:i*7919},[{m:'stay',g:1},null,null,hold]).s;if(b.over)assert.equal(b.winner,0)}
});
test('random fleet games: legal, no shared hexes, always finish',()=>{
  const r=rng(9);
  for(let g=0;g<120;g++){let s=E.newGame(g,2+g%4),n=0;
    while(!s.over){
      const o=s.ships.map((p,i)=>{if(!p.hp)return null;const l=E.orders(s,i);return l[Math.floor(r()*l.length)]});
      s=E.resolve(s,o).s;const live=s.ships.filter(p=>p.hp);
      assert.equal(new Set(live.map(p=>p.q+','+p.r)).size,live.length);
      for(const p of live){assert(E.len(p.q,p.r)<=s.R);assert(!E.isRock(s,p.q,p.r))}
      assert(++n<50)}}
});
test('the computer admiral gives every ship afloat a legal order, and better ones win more',()=>{
  const r=rng(3);let w=0,l=0;
  for(let g=0;g<32;g++){let s=E.newGame(g,2+g%4);const me=g%2;
    while(!s.over){const A=E.planTeam(s,0,me?0:2,r),B=E.planTeam(s,1,me?2:0,r),o=s.ships.map((p,i)=>i%2?B[i]:A[i]);
      s.ships.forEach((p,i)=>assert(p.hp?E.legal(s,i,o[i]):o[i]===null));s=E.resolve(s,o).s}
    if(s.winner===me)w++;else if(s.winner!==null)l++}
  assert(w>l*1.5,`${w} to ${l}`);
});
test('a ship deep in the storm heads out of it',()=>{
  const r=rng(5);let better=0;
  for(let i=0;i<60;i++){const s={...fleet(ship(-6,3,0),ship(6,-3,3),ship(-6,5,5),ship(6,-5,2)),R:6,turn:20},o=E.planTeam(s,0,2,r),n=E.resolve(s,[o[0],hold,o[2],hold]).s;
    if(E.len(n.ships[0].q,n.ships[0].r)<6)better++}
  assert(better>50,String(better));
});
