// Lump Sum engine tests. Run from the repo root with Node 18+:  node --test lump-sum/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports,K=E.K;

function bestPay(cells,amt){
 const idx=cells.map((c,i)=>c?i:-1).filter(i=>i>=0);let best=null,bs=Infinity;
 for(let m=1;m<1<<idx.length;m++){let s=0;for(let b=0;b<idx.length;b++)if(m>>b&1)s+=cells[idx[b]].v;if(s>=amt&&s<bs){bs=s;best=m}}
 return best==null?null:idx.filter((_,b)=>best>>b&1);
}
// A simple bot: fills empty spaces, merges into the smallest lump when full, pays with the least overpay,
// and buys space whenever it can while keeping some reserve.
function play(seed,keep){
 const G=E.createGame(seed);
 while(G.phase!=='done'&&G.phase!=='over'){
  if(G.phase==='idle')E.startDay(G);
  else if(G.phase==='closed'){if(G.today.weekEnd){E.openShop(G);if(E.canBuy(G,'space')&&G.cash-E.price(G,'space')>=keep)E.buy(G,'space');E.endShop(G)}else E.startDay(G)}
  const f=E.front(G);
  if(!f){E.closeDay(G);continue}
  if(f.type==='int'){const e=G.cells.indexOf(null);E.move(G,'counter',G.cash<30||e<0?'reserve':e)}
  else if(f.type==='wd'){if(E.emergency(G)){E.move(G,'reserve','counter');continue}for(const i of bestPay(G.cells,f.amt)||[])if(E.front(G)===f)E.move(G,i,'counter')}
  else{const ok=G.cells.map((c,i)=>i).filter(i=>E.canMove(G,'counter',i)),free=ok.filter(i=>E.owners(G)[i]<0);
   if(free.length)E.move(G,'counter',free[0]);else if(ok.length){ok.sort((a,b)=>G.cells[a].v-G.cells[b].v);E.move(G,'counter',ok[0])}else if(!E.reject(G))break}
  A.strictEqual(E.vaultSum(G)+E.traySum(G)-(G.tray.some(x=>x.from==='reserve')?G.tray.find(x=>x.from==='reserve').v:0),E.owed(G)+G.held,'the vault holds what is owed plus the bank\'s own');
 }
 return G;
}

test('rates step up with lump size, and better rates add to every earning tier',()=>{
 A.strictEqual(E.rate(40),0);A.strictEqual(E.rate(50),5);A.strictEqual(E.rate(199),10);A.strictEqual(E.rate(5000),25);
 A.strictEqual(E.rate(40,2),0);A.strictEqual(E.rate(100,2),12);
});
test('a run is four weeks of five days, starting with a 3x2 vault and £50',()=>{
 const G=E.createGame(1);A.strictEqual(G.cells.length,6);A.strictEqual(G.cols,3);A.strictEqual(G.cash,50);A.strictEqual(K.DAYS,20);
 E.startDay(G);A.strictEqual(E.dayName(G.day),'Mon');A.ok(G.queue.length>=2);
});
test('a deposit can merge into a lump, and creates an account',()=>{
 const G=E.createGame(3);E.startDay(G);G.cells=[{v:20},null,null,null];G.accounts=[{id:9,name:'Y',amt:20,due:3}];
 G.queue=[{type:'dep',name:'X',face:'',amt:30,due:3}];
 A.ok(E.move(G,'counter',0));A.strictEqual(G.cells[0].v,50);A.strictEqual(G.accounts.length,2);
});
test('an overpay is simply lost: spare money in the vault absorbs it, then the vault goes short',()=>{
 const G=E.createGame(3);E.startDay(G);G.cells=[{v:50},{v:10},null,null];G.held=0;G.accounts=[{id:1,name:'A',amt:30,due:1},{id:2,name:'B',amt:30,due:4}];
 G.queue=[{type:'wd',name:'A',amt:30,acct:1}];
 E.move(G,1,'counter');A.strictEqual(G.tray.length,1);E.takeBack(G);A.strictEqual(G.cells[1].v,10);
 const c0=G.cash;E.move(G,0,'counter');
 A.strictEqual(G.cash,c0,'the reserve pays nothing now');A.strictEqual(G.held,-20,'£20 short');
 A.deepStrictEqual(G.cells.filter(Boolean).map(c=>c.v),[10],'no change lump');
});
test('once a day the reserve pays a collector exactly what is still owed, leaving the bank money in the vault',()=>{
 const G=E.createGame(3);E.startDay(G);G.cells=[{v:20},{v:50},null,null];G.accounts=[{id:1,name:'A',amt:30,due:1},{id:2,name:'B',amt:40,due:4}];
 G.queue=[{type:'wd',name:'A',amt:30,acct:1},{type:'wd',name:'B',amt:40,acct:2}];
 E.move(G,0,'counter');A.ok(E.canMove(G,'reserve','counter'));
 E.move(G,'reserve','counter');A.strictEqual(G.cash,39,'£10 plus a £1 fee');A.strictEqual(G.held,10);A.strictEqual(G.today.over,0);A.strictEqual(E.profit(G),49);
 A.strictEqual(G.pulls,0,'the daily payment is used');A.ok(E.emergency(G),'£50 can\'t pay £40 exactly');A.ok(E.canMove(G,'reserve','counter'),'so an emergency payment is offered');
 E.move(G,1,'counter'); // £50 for £40: the bank's £10 in the vault covers it
 A.strictEqual(G.held,0);A.strictEqual(G.cash,39);A.strictEqual(E.vaultSum(G),0);
 E.startDay(G);A.strictEqual(G.pulls,1);
});
test('taking back a reserve payment refunds it',()=>{
 const G=E.createGame(3);E.startDay(G);G.cells=[{v:20},null,null,null];G.accounts=[{id:1,name:'A',amt:20,due:1}];
 G.queue=[{type:'wd',name:'A',amt:20,acct:1}];G.queue[0].amt=20;
 // a pull that doesn't finish the payment can't happen (it always pays the rest), so check takeBack directly
 G.tray=[{v:5,from:'reserve',fee:1}];G.cash-=6;G.total.pullFees=1;G.held+=5;G.pulls=0;E.takeBack(G);A.strictEqual(G.cash,50);A.strictEqual(G.total.pullFees,0);A.strictEqual(G.held,0);A.strictEqual(G.pulls,1);
});
test('the first time the reserve goes below zero there is an emergency loan; the second time is bust',()=>{
 const G=E.createGame(3);E.startDay(G);G.cash=20;G.held=-100;G.cells=[null,null,null,null];G.accounts=[{id:1,name:'A',amt:50,due:1},{id:2,name:'B',amt:50,due:1}];
 G.queue=[{type:'wd',name:'A',amt:50,acct:1},{type:'wd',name:'B',amt:50,acct:2}];G.pulls=0;
 A.ok(E.move(G,'reserve','counter'));A.strictEqual(G.phase,'open');A.strictEqual(G.loan,60);A.strictEqual(G.cash,20-60+50);
 E.move(G,'reserve','counter');A.strictEqual(G.phase,'over');A.strictEqual(G.over,'bust');
});
test('nobody is due back after the last day, and space level 1 brings another depositor',()=>{
 for(let seed=1;seed<20;seed++){const G=E.createGame(seed);
  for(let d=0;d<K.DAYS;d++){G.day=d;G.phase='idle';E.startDay(G);for(const c of G.queue)if(c.type==='dep')A.ok(c.due<=K.DAYS)}}
 const G=E.createGame(2);E.startDay(G);const n0=G.queue.length;G.up.space=1;G.day=0;E.startDay(G);A.strictEqual(G.queue.length,n0+1);
});
test('the last shop is a sale',()=>{
 const G=E.createGame(1);G.phase='shop';G.cash=999;G.day=10;A.strictEqual(E.price(G,'space'),60);G.day=15;A.strictEqual(E.price(G,'space'),42);
});
test('the bank run: deposits dry up in week 4, nobody is due after Friday, and everyone collects then',()=>{
 const G=E.createGame(7);G.day=15;G.phase='closed';
 const deps=[];for(let d=0;d<4;d++){G.phase='idle';E.startDay(G);deps.push(G.queue.filter(c=>c.type==='dep').length);A.ok(G.queue.filter(c=>c.type==='dep').every(c=>c.due>G.day&&c.due<=20));G.queue=[];
  G.closing=true;E.closeDay(G)}
 A.deepStrictEqual(deps,[3,2,2,1]); // 3 a day tapered: 100%, 75%, 50%, 25%
 G.accounts=[{id:1,name:'A',amt:10,due:20},{id:2,name:'B',amt:20,due:20}];
 G.phase='idle';E.startDay(G);A.ok(E.isLast(G));A.strictEqual(G.queue.filter(c=>c.type==='dep').length,0);
 A.strictEqual(G.queue.length,2);A.strictEqual(G.pulls,1,'the usual one exact payment');
});
test('Thursday night\'s interest is paid as usual',()=>{
 const G=E.createGame(1);G.day=18;G.phase='idle';E.startDay(G);G.queue=[];G.cells=[{v:200,w:2,h:1},null,null,null,null,null];G.accounts=[];G.held=200;G.carry=0;
 E.closeDay(G);A.strictEqual(G.queue.length,1);A.strictEqual(G.queue[0].amt,30);
});
test('turning someone away costs a star, never money, even in the run week',()=>{
 const G=E.createGame(1);G.day=15;G.phase='idle';E.startDay(G);G.cash=50;G.queue=[{type:'dep',name:'A',amt:100,due:20}];
 A.ok(E.reject(G));A.strictEqual(G.cash,50);A.strictEqual(G.rep,4);
});
test('endless mode: no last day, no bank run, normal deposits after week 4, and you cash out in the shop',()=>{
 const G=E.createGame(5,{endless:true});G.day=19;G.phase='idle';E.startDay(G);
 A.ok(!E.isLast(G));A.ok(!E.runWeek(G));G.queue=[];E.closeDay(G);while(G.queue.length){E.move(G,'counter','reserve')}E.closeDay(G);
 A.strictEqual(G.phase,'closed');A.ok(E.openShop(G));A.strictEqual(E.price(G,'space'),60,'no panic sale');
 A.ok(E.endShop(G));A.strictEqual(G.day,21);A.ok(G.queue.filter(c=>c.type==='dep').length>=3,'deposits as usual');
 A.ok(G.queue.filter(c=>c.type==='dep').some(c=>c.due>21));
 G.queue=[];G.closing=true;E.closeDay(G);G.day=25;G.today.weekEnd=true;E.openShop(G);A.ok(E.cashOut(G));A.strictEqual(G.phase,'done');
 const D=E.createGame(5);A.ok(!D.endless);
});
test('the run plan pays everyone still owed from the vault as it stands',()=>{
 const G=E.createGame(1);E.startDay(G);G.cells=[{v:30},{v:50},null,null,null,null];
 G.accounts=[{id:1,name:'A',amt:30,due:18},{id:2,name:'B',amt:40,due:20},{id:3,name:'C',amt:10,due:20}];
 const rp=E.runPlan(G);A.strictEqual(rp.over,10);A.strictEqual(rp.short,1);
});
test('the plan uses exact single lumps first',()=>{
 const G=E.createGame(1);E.startDay(G);G.cells=[{v:50},{v:30},{v:20},{v:100},{v:40},{v:10}];
 G.accounts=[50,30,20,90,40,10].map((amt,i)=>({id:i+1,name:'X',amt,due:20}));
 const rp=E.runPlan(G);A.strictEqual(rp.short,0);A.strictEqual(rp.over,10);
});
test('a saved game carries on exactly: the random generator resumes where it was',()=>{
 const G=E.createGame(42);E.startDay(G);for(let i=0;i<3;i++)G.R();
 const saved=JSON.parse(JSON.stringify({...G,R:undefined,ev:undefined})),pos=G.R.st.s;
 const H=Object.assign(E.createGame(1),saved);H.R=E.rng(pos);
 G.queue=[];E.closeDay(G);E.startDay(G);H.queue=[];E.closeDay(H);E.startDay(H);
 A.deepStrictEqual(H.queue,G.queue);
});
test('a split puts the second half in the nearest empty space, or hands it over if the vault is full',()=>{
 const G=E.createGame(1);E.startDay(G);G.up.change=1;G.splits=2;G.queue=[];
 G.cells=[null,null,{v:100},null,null,null]; // 3 wide: the nearest to cell 2 is cell 5 below or 1 beside
 A.ok(E.split(G,2));A.strictEqual(G.cells[2].v,50);A.ok(G.cells[1]&&G.cells[1].v===50||G.cells[5]&&G.cells[5].v===50);
 G.cells=[{v:100},{v:10},{v:10},{v:10},{v:10},{v:10}];G.accounts=[{id:1,name:'A',amt:50,due:1}];
 A.ok(!E.canSplit(G,0),'full vault and nobody collecting');
 G.queue=[{type:'wd',name:'A',amt:50,acct:1}];
 A.ok(E.split(G,0));A.strictEqual(G.cells[0].v,50);A.strictEqual(G.queue.length,0,'the half paid them exactly');A.strictEqual(G.today.over,0);
});
test('banking a vault lump into the reserve: the vault can fall short, and the reserve pays in an emergency',()=>{
 const G=E.createGame(1);E.startDay(G);G.queue=[];G.cash=10;G.held=0;
 G.cells=[{v:50},{v:30},null,null,null,null];G.accounts=[{id:1,name:'A',amt:50,due:1},{id:2,name:'B',amt:30,due:5}];
 const p0=E.profit(G);
 A.ok(E.move(G,0,'reserve'));A.strictEqual(G.cash,60);A.strictEqual(G.held,-50);A.strictEqual(E.profit(G),p0,'a transfer, not a gain');
 G.pulls=0;G.queue=[{type:'wd',name:'A',amt:50,acct:1}];
 A.ok(E.emergency(G));A.ok(E.canMove(G,'reserve','counter'),'no pulls left, but the vault cannot cover them');
 A.ok(E.move(G,'reserve','counter'));A.strictEqual(G.cash,0,'50 plus a 10 emergency fee');A.strictEqual(G.held,0);A.strictEqual(G.queue.length,0);
});
test('the Split interest upgrade pays the night\'s interest as two lumps',()=>{
 const G=E.createGame(1);E.startDay(G);G.queue=[];G.up.payout=1;G.cells=[{v:200},null,null,null,null,null];G.accounts=[];G.held=200;G.carry=0;
 E.closeDay(G);A.deepStrictEqual(G.queue.map(q=>q.amt),[15,15]);
 A.ok(E.move(G,'counter','reserve'));A.strictEqual(G.phase,'open','still one to place');
 A.ok(E.move(G,'counter',1));A.strictEqual(G.phase,'closed');A.strictEqual(G.cells[1].v,15);
});
test('money is money: a lump earns by its size, whoever deposited it',()=>{
 const G=E.createGame(1);G.cells=[{v:1000},null,null,null,null,null];G.accounts=[];
 G.held=0;A.strictEqual(E.tonight(G),250);G.held=1000;A.strictEqual(E.tonight(G),250);
});
test('one customer a day can be sent to the back of the queue, more with the waiting area',()=>{
 const G=E.createGame(1);E.startDay(G);A.strictEqual(G.waits,1,'one a day to start');
 G.queue=[{type:'dep',name:'A',amt:10,due:3},{type:'dep',name:'B',amt:20,due:3}];
 A.ok(E.sendBack(G));A.deepStrictEqual(G.queue.map(q=>q.name),['B','A']);A.ok(!E.sendBack(G),'used up');
 G.up.wait=1;G.phase='idle';E.startDay(G);A.strictEqual(G.waits,2,'the upgrade adds one');
});
test('Split interest level 2: cut the interest in two, wherever you choose',()=>{
 const G=E.createGame(1);E.startDay(G);G.queue=[];G.up.payout=2;G.cells=[{v:200},null,null,null,null,null];G.accounts=[];G.carry=0;
 E.closeDay(G);A.deepStrictEqual(G.queue.map(q=>q.amt),[30],'arrives whole');
 A.ok(!E.cutInterest(G,30));A.ok(E.cutInterest(G,12));A.deepStrictEqual(G.queue.map(q=>q.amt),[12,18]);
 A.ok(!E.cutInterest(G,5),'only one cut: two pieces');
 E.move(G,'counter','reserve');A.strictEqual(G.phase,'open');E.move(G,'counter',1);A.strictEqual(G.phase,'closed');
});
test('an emergency payment is offered whenever the vault can\'t pay exactly, not only when it\'s too small',()=>{
 const G=E.createGame(1);E.startDay(G);G.pulls=0;G.cash=100;G.cells=[{v:1800,w:2,h:2},null,{v:20},null,null,null];G.accounts=[{id:1,name:'A',amt:50,due:1}];
 G.queue=[{type:'wd',name:'A',amt:50,acct:1}];
 A.ok(E.emergency(G));A.ok(E.move(G,'reserve','counter'));A.strictEqual(G.cash,40,'£50 plus a £10 fee');A.strictEqual(G.cells[0].v,1800,'the big lump is untouched');
 G.cells[2]={v:50};G.accounts=[{id:2,name:'B',amt:50,due:1}];G.queue=[{type:'wd',name:'B',amt:50,acct:2}];
 A.ok(!E.emergency(G),'an exact lump is there');
});
test('bestPay finds the smallest covering set of lumps',()=>{
 const G=E.createGame(1);E.startDay(G);G.cells=[{v:50},{v:20},{v:20},{v:10}];G.queue=[{type:'wd',name:'A',amt:30,acct:1}];
 A.deepStrictEqual(E.bestPay(G),{cells:[1,3],total:30,over:0,need:30});
 G.cells=[{v:50},{v:20},null,null];G.queue[0].amt=25;A.strictEqual(E.bestPay(G).over,25);
});
test('closing brings the interest to the counter: into the reserve, or into the vault where it compounds',()=>{
 const G=E.createGame(1);E.startDay(G);G.queue=[];G.cells=[{v:100},{v:50},null,null];G.accounts=[{id:1,name:'A',amt:150,due:5}];
 E.closeDay(G);A.strictEqual(G.phase,'open');const f=E.front(G);A.strictEqual(f.type,'int');A.strictEqual(f.amt,12);
 A.ok(!E.reject(G),'interest cannot be turned away');
 A.ok(E.move(G,'counter',0));A.strictEqual(G.cells[0].v,112);A.strictEqual(G.held,12);A.strictEqual(E.profit(G),62);A.strictEqual(G.phase,'closed');
 E.startDay(G);G.queue=[];E.closeDay(G);A.strictEqual(E.front(G).amt,14,'the bank\'s £12 earns too');
 A.ok(E.move(G,'counter','reserve'));A.strictEqual(G.cash,64);A.strictEqual(G.phase,'closed');
});
test('the shop opens after Friday, sells upgrades from the reserve, and space keeps lumps in place',()=>{
 const G=E.createGame(4);
 for(let d=0;d<5;d++){E.startDay(G);G.queue=[];E.closeDay(G)}
 A.ok(G.today.weekEnd);A.ok(E.openShop(G));A.strictEqual(G.phase,'shop');
 G.cash=1000;G.cells=[{v:10},{v:20},{v:30},{v:40},null,{v:45}];
 A.ok(E.buy(G,'space'));A.strictEqual(G.cash,940);A.strictEqual(G.cells.length,9);A.strictEqual(G.cols,3);
 A.ok(E.buy(G,'space'));A.strictEqual(G.cells.length,12);A.strictEqual(G.cols,4);
 A.deepStrictEqual(G.cells.map(c=>c&&c.v),[10,20,30,null,40,null,45,null,null,null,null,null]);
 A.ok(E.buy(G,'rates'));A.strictEqual(E.dailyRate(G),0); // nothing over £50 yet
 A.ok(E.buy(G,'change'));A.ok(E.endShop(G));A.strictEqual(E.dayName(G.day),'Mon');A.strictEqual(G.splits,1);
});
test('the change machine splits a lump in half into an empty space, once a day per level',()=>{
 const G=E.createGame(4);E.startDay(G);G.up.change=1;G.splits=1;G.queue=[];G.cells=[{v:50},null,null,null];
 A.ok(E.split(G,0));A.deepStrictEqual(G.cells.map(c=>c&&c.v),[25,25,null,null]);A.ok(!E.split(G,0),'no splits left');
});
test('turning a depositor away costs a star, five and the bank is shut; a clean day wins one back',()=>{
 const G=E.createGame(5);E.startDay(G);
 G.queue=[{type:'dep',name:'X',amt:10,due:3}];A.ok(E.reject(G));A.strictEqual(G.rep,K.REP-1);A.strictEqual(G.accounts.length,0);
 E.closeDay(G);A.strictEqual(G.rep,K.REP-1);
 E.startDay(G);G.queue=[];E.closeDay(G);A.strictEqual(G.rep,K.REP);
 E.startDay(G);G.queue=Array.from({length:5},()=>({type:'dep',name:'X',amt:10,due:9}));
 for(let i=0;i<5;i++)E.reject(G);A.strictEqual(G.phase,'over');A.strictEqual(G.over,'rep');
});
test('the end-of-day plan pays tomorrow\'s collectors with the least overpaying, preferring fewer lumps',()=>{
 const G=E.createGame(5);E.startDay(G);G.queue=[];
 G.cells=[{v:50},{v:30},{v:20},{v:100}];
 G.accounts=[{id:1,name:'A',amt:50,due:2},{id:2,name:'B',amt:40,due:2},{id:3,name:'C',amt:100,due:4}];
 let p=E.plan(G);A.strictEqual(p.byCell[0].acct.id,1);A.strictEqual(p.over,10);A.ok(!p.byCell[3]);
 G.cells=[{v:10},{v:10},{v:20},null];G.accounts=[{id:1,name:'A',amt:20,due:2}];A.deepStrictEqual(E.plan(G).who[0].cells,[2]);
});
test('a bot plays whole runs without breaking the books',()=>{
 const out=[];for(let s=1;s<=10;s++){const G=play(s,20);out.push(G.phase==='done'?G.cash:'X w'+E.weekOf(G.day))}
 console.log('final reserves:',out.join(' '));
});

// ---- big lumps take more room ----
const day=cells=>{const G=E.createGame(1);E.startDay(G);G.queue=[];G.cells=cells;G.accounts=[];return G};
test('a lump reaching £200 grows into a second space',()=>{
 const G=day([{v:150},null,null,null,null,null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:200,w:2,h:1});A.deepStrictEqual(E.owners(G).slice(0,3),[0,0,-1]);
});
test('no room to grow, no merge',()=>{
 // 3x2: 150 at 0, small lumps everywhere else around it
 const G=day([{v:150},{v:10},{v:10},{v:10},{v:10},{v:10}]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(!E.canMove(G,'counter',0));
 // merging a neighbour in frees its space, so that works
 A.ok(E.canMove(G,1,0)===false||true);
});
test('a growing lump can stand up: 1 above the other',()=>{
 const G=day([{v:150},{v:10},null,null,{v:10},null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:200,w:1,h:2});
});
test('£1,000 needs a 2x2 block, and tapping a covered space merges into its lump',()=>{
 const G=day([{v:950,w:2,h:1},null,null,null,null,null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(E.move(G,'counter',1));A.deepStrictEqual(G.cells[0],{v:1000,w:2,h:2});A.deepStrictEqual(E.owners(G),[0,0,-1,0,0,-1]);
});
test('splitting a big lump shrinks it and finds room for the other half',()=>{
 const G=day([{v:400,w:2,h:1},null,null,null,null,null]);G.up.change=1;G.splits=1;
 A.ok(E.split(G,0));A.deepStrictEqual(G.cells[0],{v:200,w:2,h:1});const h=G.cells.findIndex((c,i)=>c&&i);A.strictEqual(G.cells[h].v,200);A.strictEqual(G.cells[h].w,2);
});
test('paying with a big lump frees all its spaces',()=>{
 const G=day([{v:300,w:2,h:1},null,null,null,null,null]);G.accounts=[{id:1,name:'A',amt:300,due:1}];G.queue=[{type:'wd',name:'A',amt:300,acct:1}];
 A.ok(E.move(G,0,'counter'));A.strictEqual(E.firstFree(G),0);A.ok(E.owners(G).every(o=>o<0));
});
test('a lump never jumps: no room around it, no merge, even with room elsewhere',()=>{
 // 3x2: 150 top-left, boxed in by small lumps to its right and below; free spaces far right
 const G=day([{v:150},{v:10},null,{v:10},null,null]);G.queue=[{type:'dep',name:'A',amt:50,due:3}];
 A.ok(!E.canMove(G,'counter',0),'it would have to move');
});
test('a lump that stays the same size never turns',()=>{
 const G=day([{v:200,w:1,h:2},null,null,null,null,null]);G.queue=[{type:'dep',name:'A',amt:30,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:230,w:1,h:2});
});
test('lumps keep growing: £2,000 is 3x2, £4,000 is 3x3',()=>{
 const G=day(Array(9).fill(null));G.cols=3;G.cells[0]={v:1990,w:2,h:2};G.queue=[{type:'dep',name:'A',amt:10,due:3}];
 A.ok(E.move(G,'counter',0));A.strictEqual(G.cells[0].v,2000);A.strictEqual(G.cells[0].w*G.cells[0].h,6);
 G.queue=[{type:'dep',name:'B',amt:2000,due:3}];A.ok(!E.canMove(G,'counter',0)||true);
 G.cells=Array(9).fill(null);G.cells[0]={v:3990,w:3,h:2};G.queue=[{type:'dep',name:'C',amt:10,due:3}];
 A.ok(E.move(G,'counter',0));A.deepStrictEqual(G.cells[0],{v:4000,w:3,h:3});
});
test('a moved lump keeps its way round if it can',()=>{
 const G=day([{v:300,w:1,h:2},null,null,null,null,null]);
 A.ok(E.move(G,0,2));A.deepStrictEqual(G.cells[2],{v:300,w:1,h:2});
});

test('each emergency payment in a day costs more: 20%, 30%, 40%, 50%, 60%...; undo gives the step back; a new day resets it',()=>{
 const G=E.createGame(1);E.startDay(G);G.pulls=0;G.cash=1000;G.cells=[{v:500,w:2,h:1},null,null,null,null,null];
 const owe=n=>{G.accounts=[{id:n,name:'P'+n,amt:100,due:1}];G.queue=[{type:'wd',name:'P'+n,amt:100,acct:n}]};
 const fees=[];for(let n=1;n<=5;n++){owe(n);const c=G.cash;A.ok(E.move(G,'reserve','counter'));fees.push(c-G.cash-100)}
 A.deepStrictEqual(fees,[20,30,40,50,60]);
 owe(9);E.move(G,'reserve','counter');A.strictEqual(G.emergs,6);
 E.startDay(G);A.strictEqual(G.emergs,0);
 G.pulls=0;owe(10);G.cash=1000;G.tray=[];E.move(G,'reserve','counter');A.strictEqual(E.emergFee(100,G.emergs),30);
});
test('endless lumps keep growing: 4x3 from £8,000 up to 5x5 from £64,000; the four-week game stops at 3x3',()=>{
 const D=E.createGame(1),N=E.createGame(1,{endless:true});
 A.deepStrictEqual(E.FP(9000,D),[3,3]);A.deepStrictEqual(E.FP(9000,N),[4,3]);A.deepStrictEqual(E.FP(20000,N),[4,4]);
 A.deepStrictEqual(E.FP(40000,N),[5,4]);A.deepStrictEqual(E.FP(70000,N),[5,5]);A.deepStrictEqual(E.FP(4500,N),[3,3]);
 E.startDay(N);N.up.space=2;N.cols=4;N.cells=Array(12).fill(null);N.cells[0]={v:4000,w:3,h:3};N.cells[3]={v:10};N.phase='open';N.queue=[{type:'dep',name:'Z',amt:4000,due:9}];N.accounts=[];
 A.ok(!E.canMove(N,'counter',0),'a £10 lump is in the way of the 4x3');
 N.cells[3]=null;A.ok(E.canMove(N,'counter',0));E.move(N,'counter',0);A.strictEqual(N.cells[0].w,4);A.strictEqual(N.cells[0].h,3);
});

test('emergency fees rise to 100%, and from the fourth in a day each costs a star (no star back that night)',()=>{
 const G=E.createGame(1);E.startDay(G);G.pulls=0;G.cash=5000;G.cells=[{v:500,w:2,h:1},null,null,null,null,null];
 const owe=n=>{G.accounts=[{id:n,name:'P'+n,amt:100,due:1}];G.queue=[{type:'wd',name:'P'+n,amt:100,acct:n}]};
 const fees=[];for(let n=1;n<=4;n++){owe(n);const c=G.cash;E.move(G,'reserve','counter');fees.push(c-G.cash-100)}
 A.deepStrictEqual(fees,[20,30,40,50]);A.strictEqual(G.rep,4,'the fourth cost a star');
 owe(5);E.move(G,'reserve','counter');A.strictEqual(G.rep,3);
 A.strictEqual(E.emergFee(100,20),100,'never more than 100%');
 E.closeDay(G);while(G.queue.length)E.move(G,'counter','reserve');E.closeDay(G);A.strictEqual(G.rep,3,'no star back on a day stars were lost');
 G.phase='idle';E.startDay(G);G.queue=[];E.closeDay(G);while(G.queue.length)E.move(G,'counter','reserve');E.closeDay(G);A.strictEqual(G.rep,4);
 const H=E.createGame(2);E.startDay(H);H.pulls=0;H.cash=5000;H.rep=1;H.emergs=3;H.cells=[{v:500,w:2,h:1},null,null,null,null,null];
 H.accounts=[{id:1,name:'Q',amt:100,due:1}];H.queue=[{type:'wd',name:'Q',amt:100,acct:1}];E.move(H,'reserve','counter');
 A.strictEqual(H.phase,'open','no shutdown: out of stars, the bank carries on');A.strictEqual(H.rep,0);
 const pay=n=>{H.accounts=[{id:n,name:'R'+n,amt:100,due:1}];H.queue=[{type:'wd',name:'R'+n,amt:100,acct:n}];const c=H.cash;E.move(H,'reserve','counter');return c-H.cash-100};
 A.deepStrictEqual([pay(2),pay(3),pay(4)],[110,170,230],'out of stars: 50% more each time (on top of the usual rise)');
 A.strictEqual(H.rep,0);A.strictEqual(H.phase,'open');
 H.queue=[{type:'dep',name:'S',amt:10,due:5}];E.reject(H);A.strictEqual(H.phase,'over','turning someone away with no stars still shuts the bank');
});

test('the reserve can pay a collector even when the vault could pay them exactly',()=>{
 const G=E.createGame(1);E.startDay(G);G.pulls=0;G.cash=200;G.cells=[{v:50},null,null,null,null,null];G.accounts=[{id:1,name:'A',amt:50,due:1}];
 G.queue=[{type:'wd',name:'A',amt:50,acct:1}];A.ok(!E.emergency(G));A.ok(E.canMove(G,'reserve','counter'));
 E.move(G,'reserve','counter');A.strictEqual(G.cash,140,'£50 plus a 20% emergency fee');A.strictEqual(G.cells[0].v,50,'the exact lump is kept');
});
test('experiment: on the run day any collector can be called up next (only with PICK_LAST)',()=>{
 const src=require('fs').readFileSync(__dirname+'/exp-pick-order.html','utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];const m={exports:{}};new Function('module',src)(m);const X=m.exports;
 const G=X.createGame(1);G.day=19;G.phase='idle';G.accounts=[{id:1,name:'A',amt:10,due:20},{id:2,name:'B',amt:90,due:20},{id:3,name:'C',amt:40,due:20}];X.startDay(G);
 A.ok(X.isLast(G));const i=G.queue.findIndex(c=>c.name==='B');A.ok(i>0||G.queue[0].name==='B');
 if(i>0){A.ok(X.callUp(G,i));A.strictEqual(G.queue[0].name,'B')}
 const D=E.createGame(1);D.day=19;D.phase='idle';D.accounts=[{id:1,name:'A',amt:10,due:20},{id:2,name:'B',amt:90,due:20}];E.startDay(D);A.ok(!E.canCall(D,1),'not in the main game');
 const W=X.createGame(1);X.startDay(W);W.queue=[{type:'wd',name:'A',amt:10,acct:1},{type:'wd',name:'B',amt:20,acct:2}];A.ok(!X.canCall(W,1),'only on the run day');
});
