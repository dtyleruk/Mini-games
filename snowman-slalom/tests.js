// Snowman Slalom engine tests. Run from the repo root with Node 18+:  node --test snowman-slalom/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports,K=E.K;

// A simple player: every tenth of a second it weighs up a few lines down the hill and steers for the best one.
// `want` is the size it would like to finish at.
function bot(R,want){
 let best=-1e9,bx=0;const look=R.v*1.5;
 for(let x=-210;x<=210;x+=30){
  let s=-Math.abs(x-R.x)*.02;
  for(const o of R.hill.things){if(o.gone||o.z<R.z+R.r*.5||o.z>R.z+look)continue;const d=Math.abs(o.x-x),w=1.4-(o.z-R.z)/look;
   if(o.t==='item'&&d<R.r+15)s+=(R.got[o.k]?1:30)*w;else if(o.t==='pen'&&d<R.r+15)s+=9*w;
   else if(o.t==='ob'&&d<R.r*.8+E.KINDS[o.k].hw+12)s+=E.canSmash(R,o)?2*w:-45*w}
  for(const p of R.hill.patches){if(p.z+p.hl<R.z||p.z-p.hl>R.z+look||Math.abs(p.x-x)>p.hw*.8)continue;const grow=R.r<want*(.5+.5*R.z/K.LEN)?1:-1;s+=p.k==='powder'?14*grow:p.k==='grass'?-14*grow:-3}
  if(s>best){best=s;bx=x}
 }
 return E.clamp((bx-R.x)/40,-1,1);
}
function roll(seed,part,diff,steerer){const R=E.createRun(seed,part,diff);let s=0,n=0;while(!R.done&&R.t<90){if(n++%12===0)s=steerer(R);E.step(R,s,1/120);A.ok(Math.abs(R.x)<=K.HW&&R.r>=K.RMIN&&Number.isFinite(R.r+R.v+R.x))}A.ok(R.done,'reached the bottom');return R}
function build(seed,diff,mk){const m=E.newMan();for(let p=0;p<3;p++)E.addBall(m,roll(seed,p,diff,mk(p,m)));return m}
const good=(p,m)=>R=>bot(R,p?m.r[p-1]*.73:200),idle=()=>()=>0;
const SEEDS=Array.from({length:30},(_,i)=>i*977+5),avg=a=>a.reduce((x,y)=>x+y,0)/a.length;

test('the same seed makes the same hill, and the parts differ',()=>{
 A.deepEqual(E.makeHill(20261225,0),E.makeHill(20261225,0));A.notDeepEqual(E.makeHill(20261225,0),E.makeHill(20261225,1));
});
test('every hill offers each thing to wear, four penguins and room to get past',()=>{
 for(const d of Object.keys(E.DIFF))for(const s of SEEDS)for(let p=0;p<3;p++){const h=E.makeHill(s,p,d);
  for(const k of E.PARTS[p].items)A.equal(h.things.filter(o=>o.k===k).length,E.PARTS[p].copies,k);
  A.equal(h.things.filter(o=>o.t==='pen').length,4);
  for(const o of h.things)A.ok(Math.abs(o.x)<K.HW&&o.z>600&&o.z<K.LEN-200);
  for(const o of h.things.filter(o=>o.t==='ob')){ // a small ball can always find a gap at any point down the hill
   const near=h.things.filter(q=>q.t==='ob'&&Math.abs(q.z-o.z)<50);let gap=false;
   for(let x=-220;x<=220&&!gap;x+=5)gap=near.every(q=>Math.abs(q.x-x)>E.KINDS[q.k].hw+16);A.ok(gap,`blocked at ${o.z|0} on ${s}/${p}`)}
 }
});
test('powder grows the ball, grass shrinks it, ice does neither',()=>{
 for(const [k,f] of [['powder',d=>d>2],['grass',d=>d<-2],['ice',d=>d===0]]){const R=E.createRun(1,0);R.r=30;R.hill.things=[];R.hill.patches=[{k,x:0,z:0,hl:1e4,hw:300}];for(let i=0;i<120;i++)E.step(R,0,1/120);A.ok(f(R.r-30),k+' '+R.r)}
});
test('big balls smash what small balls bounce off',()=>{
 for(const [r,ev] of [[20,'bump'],[60,'smash']]){const R=E.createRun(1,0);R.r=r;R.hill.patches=[];R.hill.things=[{t:'ob',k:'pine',x:0,z:200}];const seen=[];for(let i=0;i<160;i++){E.step(R,0,1/120);seen.push(...R.ev.splice(0).map(e=>e.k))}A.ok(seen.includes(ev),seen.join());A.equal(R.r<r,ev==='bump')}
});
test('a ramp carries the ball over an obstacle',()=>{
 const R=E.createRun(1,0);R.v=380;R.hill.patches=[];R.hill.things=[{t:'ramp',x:0,z:100},{t:'ob',k:'rock',x:0,z:300}];while(R.z<500)E.step(R,0,1/120);A.equal(R.bumps,0);
});
test('a bigger ball on top squashes the one below and scores nothing for balance',()=>{
 const fine={r:[60,44,32],got:{},pens:0,smashed:0},bad={...fine,r:[44,60,32]};
 A.ok(E.height(bad)<E.height(fine));A.equal(E.judge(fine).j1.pts,500);A.equal(E.judge(bad).j1.pts,0);A.ok(E.stack(bad)[0].sq);
});
test('the balance of the game: good play earns stars, doing nothing does not',()=>{
 const res={};
 for(const [n,mk,d] of [['good',good,'normal'],['good easy',good,'easy'],['good hard',good,'hard'],['idle',idle,'normal']]){const M=SEEDS.map(s=>build(s,d,mk)),J=M.map(E.judge);res[n]=J;
  console.log(n.padEnd(10),'radii',[0,1,2].map(i=>avg(M.map(m=>m.r[i])).toFixed(0)).join('/'),'score',avg(J.map(j=>j.score)).toFixed(0),'min',Math.min(...J.map(j=>j.score)),'max',Math.max(...J.map(j=>j.score)),'stars',[0,1,2,3].map(k=>J.filter(j=>j.stars===k).length).join('/'),'secs',roll(5,0,d,mk(0,{r:[]})).t.toFixed(1))}
 A.ok(avg(res.good.map(j=>j.stars))>=2);A.ok(res.good.some(j=>j.stars===3));
 const mean=n=>avg(res[n].map(j=>j.score));A.ok(mean('good easy')>mean('good')&&mean('good')>mean('good hard')+150);A.ok(res['good hard'].some(j=>j.stars===3),'three stars can be won on hard');A.ok(avg(res.idle.map(j=>j.stars))<1.3);
});
