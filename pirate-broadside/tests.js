// Checks the rules in the "engine" script of index.html. Run with: node --test pirate-broadside/tests.js
const {test}=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E=new Function(src+';return{newGame,moves,orders,resolve,shot,cone,think,legal,len,dist,isRock,safeR,mod,CELLS,HULL,RANGE,R}')();
const ship=(q,r,d,o)=>({q,r,d,hp:10,cd:[0,0],powder:false,still:false,...o});
const sea=(a,b,o)=>({turn:1,rng:1,rocks:[],crate:null,over:false,winner:null,ships:[a,b],...o});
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
    for(const [q,r] of E.CELLS)if(q||r)assert.equal(!!E.shot(sea(p,p),p,ship(q,r,0),side),c.has(q+','+r),`${d} ${side} ${q},${r}`)}
});
test('damage falls with distance, raking adds one, islands block',()=>{
  const p=ship(0,0,0); // starboard covers headings 1 and 2
  assert.equal(E.shot(sea(p,p),p,ship(0,1,0),1).dmg,3);
  assert.equal(E.shot(sea(p,p),p,ship(0,2,0),1).dmg,2);
  assert.equal(E.shot(sea(p,p),p,ship(0,3,0),1).dmg,1);
  assert.equal(E.shot(sea(p,p),p,ship(0,2,1),1).dmg,3);
  assert.equal(E.shot(sea(p,p),p,ship(0,2,0),-1),null);
  assert.equal(E.shot(sea(p,p,{rocks:[[0,1]]}),p,ship(0,2,0),1),null);
  assert.equal(E.shot(sea(p,p),ship(0,0,0,{powder:true}),ship(0,2,0),1).dmg,4);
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
test('both ships can go down together, and the storm ends every game',()=>{
  const s=E.resolve(sea(ship(0,0,0,{hp:1}),ship(0,1,0,{hp:1})),[{m:'stay',g:1},{m:'stay',g:-1}]).s;
  assert(s.over);assert.equal(s.winner,null);
});
test('random games: always a legal move, never two ships on one hex or on an island, always finishes',()=>{
  const r=rng(42);
  for(let g=0;g<400;g++){let s=E.newGame(g),n=0;
    while(!s.over){
      const o=[0,1].map(i=>{const l=E.orders(s,i);assert(l.length);const x=l[Math.floor(r()*l.length)];assert(E.legal(s,i,x));return x});
      const before=JSON.stringify(s),a=E.resolve(s,o).s;
      assert.equal(JSON.stringify(s),before);assert.deepEqual(E.resolve(JSON.parse(before),o).s,a);s=a;
      assert(E.dist(s.ships[0],s.ships[1])>0);
      for(const p of s.ships){assert(E.len(p.q,p.r)<=E.R);assert(!E.isRock(s,p.q,p.r))}
      assert(++n<40)}}
});
test('better captains win more often',()=>{
  const r=rng(7);let w=0,l=0;
  for(let g=0;g<40;g++){let s=E.newGame(g);const me=g%2;
    while(!s.over)s=E.resolve(s,[0,1].map(i=>E.think(s,i,i===me?1:0,r))).s;
    if(s.winner===me)w++;else if(s.winner!==null)l++}
  assert(w>l*1.5,`${w} to ${l}`);
});
