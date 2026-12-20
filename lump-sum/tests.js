// Lump Sum engine tests. Run from the repo root with Node 18+:  node --test lump-sum/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports,K=E.K;

// Smallest-total set of lumps worth at least amt (cells holds the vault).
function bestPay(cells,amt){
 const idx=cells.map((c,i)=>c?i:-1).filter(i=>i>=0);let best=null,bs=Infinity;
 for(let m=1;m<1<<idx.length;m++){let s=0;for(let b=0;b<idx.length;b++)if(m>>b&1)s+=cells[idx[b]].v;if(s>=amt&&s<bs){bs=s;best=m}}
 return best==null?null:idx.filter((_,b)=>best>>b&1);
}
// A bot that serves instantly. mergeAt: how many lumps it lets the vault hold before merging the two smallest.
function play(seed,mergeAt){
 const G=E.createGame(seed);
 while(G.phase!=='done'&&G.phase!=='over'){
  if(G.phase==='idle'||G.phase==='closed')E.startDay(G);
  E.step(G);if(G.phase==='open'&&!G.queue.length)E.closeDay(G);
  let f;
  while(G.phase==='open'&&(f=E.front(G))){
   if(f.type==='wd'){const p=bestPay(G.cells,f.amt);if(!p)break;for(const i of p)if(E.front(G)===f)E.move(G,i,'counter')}
   else{
    const empty=G.cells.indexOf(null),n=G.cells.filter(Boolean).length;
    if(empty>=0&&n<mergeAt)E.move(G,'counter',empty);
    else{const s=G.cells.map((c,i)=>c?i:-1).filter(i=>i>=0).sort((a,b)=>G.cells[a].v-G.cells[b].v);E.move(G,'counter',s[0])}
   }
   A.strictEqual(E.vaultSum(G)-E.owed(G)-E.startCap()+G.queue.filter(c=>c.type==='int').reduce((s,c)=>s+c.amt,0),E.profit(G));
  }
 }
 return G;
}

test('rates step up with lump size',()=>{
 A.strictEqual(E.rate(40),0);A.strictEqual(E.rate(50),2);A.strictEqual(E.rate(199),5);A.strictEqual(E.rate(500),15);A.strictEqual(E.rate(5000),20);
});
test('a deposit can merge into a lump, and creates an account',()=>{
 const G=E.createGame(3);G.phase='open';G.today={over:0,served:0,complaints:0,lost:0};
 G.queue=[{type:'dep',name:'X',face:'',amt:30,due:3,pat:9,patMax:9}];
 A.ok(E.move(G,'counter',0));
 A.strictEqual(G.cells[0].v,50);A.strictEqual(G.accounts.length,1);A.strictEqual(E.profit(G),0);
});
test('overpaying loses the difference, take back restores lumps',()=>{
 const G=E.createGame(3);G.phase='open';G.today={over:0,served:0,complaints:0,lost:0};
 G.accounts=[{id:9,name:'X',amt:15,due:1}];G.cells[1].v=25; // vault 20,25,10,10
 G.queue=[{type:'wd',name:'X',amt:15,acct:9,pat:9,patMax:9}];
 E.move(G,2,'counter');A.strictEqual(G.tray.length,1);E.takeBack(G);A.strictEqual(G.cells[2].v,10);
 E.move(G,0,'counter');
 A.strictEqual(G.queue.length,0);A.strictEqual(G.today.over,5);A.strictEqual(G.accounts.length,0);
});
test('handing over is refused during a deposit, and the counter only takes deposits into the vault',()=>{
 const G=E.createGame(3);G.phase='open';G.queue=[{type:'dep',amt:10,due:2,pat:9,patMax:9}];
 A.ok(!E.canMove(G,0,'counter'));A.ok(!E.canMove(G,'counter','counter'));
});
test('a bot plays a whole game without breaking the books',()=>{
 for(const m of [16,12]){
  const out=[];
  for(let s=1;s<=10;s++){const G=play(s,m);out.push(G.phase==='done'?E.profit(G)+G.pendingInterest:'X'+G.day)}
  console.log('merge when more than',m,'lumps:',out.join(' '));
 }
});
test('turning a depositor away costs a star, five and the bank is shut; a clean day wins one back',()=>{
 const G=E.createGame(5);E.startDay(G);
 while(E.front(G)&&E.front(G).type!=='dep')G.queue.shift();
 const n=G.queue.length;A.ok(E.reject(G));A.strictEqual(G.rep,K.REP-1);A.strictEqual(G.queue.length,n-1);A.strictEqual(G.accounts.length,0);
 G.queue=[];E.closeDay(G);A.strictEqual(G.rep,K.REP-1); // turned someone away today: no star back
 E.startDay(G);G.queue=[];E.closeDay(G);A.strictEqual(G.rep,K.REP);
 E.startDay(G);G.queue=Array.from({length:5},()=>({type:'dep',name:'X',amt:10,due:9}));
 for(let i=0;i<5;i++)E.reject(G);A.strictEqual(G.phase,'over');A.strictEqual(G.over,'rep');
 G.phase='open';G.queue=[{type:'int',amt:5}];A.ok(!E.reject(G),'interest cannot be turned away');
});
test('the end-of-day plan pays tomorrow\'s collectors with the least overpaying',()=>{
 const G=E.createGame(5);E.startDay(G);G.queue=[];
 G.cells=Array(16).fill(null);[[0,50],[1,30],[2,20],[3,100]].forEach(([i,v])=>G.cells[i]={v});
 G.accounts=[{id:1,name:'A',amt:50,due:2},{id:2,name:'B',amt:40,due:2},{id:3,name:'C',amt:100,due:4}];
 let p=E.plan(G);
 A.strictEqual(p.byCell[0].acct.id,1);A.deepStrictEqual(p.who.find(w=>w.acct.id===2).cells.sort(),[1,2]);A.strictEqual(p.over,10);A.ok(!p.byCell[3],'day-4 money is left alone');
 G.cells[1].v=40;G.cells[2]=null;p=E.plan(G);A.strictEqual(p.over,0);
 G.cells=Array(16).fill(null);G.cells[0]={v:60};p=E.plan(G);A.strictEqual(p.short,1);
});
test('the plan prefers one lump to two when both are exact',()=>{
 const G=E.createGame(5);E.startDay(G);G.queue=[];
 G.cells=Array(16).fill(null);[[0,10],[1,10],[2,20]].forEach(([i,v])=>G.cells[i]={v});
 G.accounts=[{id:1,name:'A',amt:20,due:2}];
 A.deepStrictEqual(E.plan(G).who[0].cells,[2]);
});
