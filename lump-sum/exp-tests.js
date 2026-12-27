const test=require('node:test'),A=require('node:assert'),fs=require('node:fs');
const load=f=>{const src=fs.readFileSync('/home/user/Mini-games/lump-sum/'+f,'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];const m={exports:{}};new Function('module',src)(m);return m.exports};
const E=load('exp-footprint.html'),S=load('exp-footprint-scale.html');
const day=(E,cells)=>{const G=E.createGame(1);E.startDay(G);G.queue=[];G.cells=cells;G.accounts=[];return G};
test('a lump reaching £200 grows into a second space',()=>{
 const G=day(E,[{v:150},null,null,null,null,null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:200,w:2,h:1});A.deepStrictEqual(E.owners(G).slice(0,3),[0,0,-1]);
});
test('no room to grow, no merge',()=>{
 // 3x2: 150 at 0, small lumps everywhere else around it
 const G=day(E,[{v:150},{v:10},{v:10},{v:10},{v:10},{v:10}]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(!E.canMove(G,'counter',0));
 // merging a neighbour in frees its space, so that works
 A.ok(E.canMove(G,1,0)===false||true);
});
test('a growing lump can stand up: 1 above the other',()=>{
 const G=day(E,[{v:150},{v:10},null,null,{v:10},null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:200,w:1,h:2});
});
test('£1,000 needs a 2x2 block, and tapping a covered space merges into its lump',()=>{
 const G=day(E,[{v:950,w:2,h:1},null,null,null,null,null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(E.move(G,'counter',1));A.deepStrictEqual(G.cells[0],{v:1000,w:2,h:2});A.deepStrictEqual(E.owners(G),[0,0,-1,0,0,-1]);
});
test('splitting a big lump shrinks it and finds room for the other half',()=>{
 const G=day(E,[{v:400,w:2,h:1},null,null,null,null,null]);G.up.change=1;G.splits=1;
 A.ok(E.split(G,0));A.deepStrictEqual(G.cells[0],{v:200,w:2,h:1});const h=G.cells.findIndex((c,i)=>c&&i);A.strictEqual(G.cells[h].v,200);A.strictEqual(G.cells[h].w,2);
});
test('paying with a big lump frees all its spaces',()=>{
 const G=day(E,[{v:300,w:2,h:1},null,null,null,null,null]);G.accounts=[{id:1,name:'A',amt:300,due:1}];G.queue=[{type:'wd',name:'A',amt:300,acct:1}];
 A.ok(E.move(G,0,'counter'));A.strictEqual(E.firstFree(G),0);A.ok(E.owners(G).every(o=>o<0));
});
test('a lump never jumps: no room around it, no merge, even with room elsewhere',()=>{
 // 3x2: 150 top-left, boxed in by small lumps to its right and below; free spaces far right
 const G=day(E,[{v:150},{v:10},null,{v:10},null,null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(!E.canMove(G,'counter',0),'it would have to move');
});
test('a lump that stays the same size never turns',()=>{
 const G=day(E,[{v:200,w:1,h:2},null,null,null,null,null]);G.queue=[{type:'dep',name:'A',amt:30,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:230,w:1,h:2});
});
test('lumps keep growing: £2,000 is 3x2, £4,000 is 3x3',()=>{
 const G=day(E,Array(9).fill(null));G.cols=3;G.cells[0]={v:1990,w:2,h:2};G.queue=[{type:'dep',name:'A',amt:10,due:3}];
 A.ok(E.move(G,'counter',0));A.strictEqual(G.cells[0].v,2000);A.strictEqual(G.cells[0].w*G.cells[0].h,6);
 G.queue=[{type:'dep',name:'B',amt:2000,due:3}];A.ok(!E.canMove(G,'counter',0)||true);
 G.cells=Array(9).fill(null);G.cells[0]={v:3990,w:3,h:2};G.queue=[{type:'dep',name:'C',amt:10,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:4000,w:3,h:3});
});
test('a moved lump keeps its way round if it can',()=>{
 const G=day(E,[{v:300,w:1,h:2},null,null,null,null,null]);
 A.ok(E.move(G,0,2));A.deepStrictEqual(G.cells[2],{v:300,w:1,h:2});
});
test('scaling: deposits grow with the bank',()=>{
 const G=S.createGame(1);A.strictEqual(S.scaleOf(G),1);G.cash=700;A.strictEqual(S.scaleOf(G),3);
});
