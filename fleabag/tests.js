// Fleabag engine tests. Run from the repo root with Node 18+:  node --test fleabag/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const total=G=>G.hands.flat().length+G.back.filter(c=>c!==null).length;
function play(recalls,seed,check){
  const r=rng(seed),G=E.newGame(recalls.map((_,i)=>i),r,seed%recalls.length),M=recalls.map(E.newMemory);
  while(G.winner===null&&G.turns<2000){
    A.ok(E.place(G,E.choose(G,M[G.turn],recalls[G.turn],r)));
    const res=E.turnTail(G);recalls.forEach((q,i)=>E.watch(M[i],res,q,r));if(check)check(G,res);
  }
  return G;
}
test('no flea is ever lost, and the winner has none left',()=>{
  for(let s=0;s<300;s++){const n=2+s%3,G=play(Array(n).fill([0,.55,1][s%3]),s,(G)=>A.equal(total(G),n*E.each(n)));A.ok(G.winner!==null);A.equal(G.hands[G.winner].length,0)}
});
test('each click always twitches the same spots, and every spot twitches',()=>{
  const seen={};play([0,0],5,(G,r)=>{const k=r.kicked.join();seen[r.click]??=k;A.equal(seen[r.click],k);A.ok(r.kicked.length>=2)});
  const G=E.newGame([0,1],rng(9));A.equal(new Set(G.wire).size,E.CLICKS);
});
test('whoever turns the tail takes every flea that jumps, whatever the colour',()=>{
  const G=E.newGame([0,1],()=>0),hot=G.wire.flatMap((c,s)=>c===G.click?[s]:[]);
  G.back[hot[0]]=1;G.hands[1].pop();E.place(G,hot[1]);const r=E.turnTail(G);
  A.equal(r.jumped.length,2);A.deepEqual([...G.hands[0]].sort(),[0,0,0,0,0,1]);A.equal(G.turn,1);
});
test('a last flea that jumps is not a win',()=>{
  const G=E.newGame([0,1],()=>0);G.hands[0]=[0];E.place(G,G.wire.indexOf(G.click));E.turnTail(G);A.equal(G.winner,null);A.equal(G.hands[0].length,1);
});
test('a placed flea can be moved until the tail is turned, never onto another',()=>{
  const G=E.newGame([0,1],rng(1));A.equal(E.turnTail(G),null);A.ok(E.place(G,3));A.ok(!E.place(G,3));A.ok(E.place(G,4));A.equal(G.back[3],null);A.equal(G.hands[0].length,4);
});
test('games are a sensible length and paying attention pays off',()=>{
  for(const n of [2,3,4])for(const q of [0,.55,1]){
    const t=Array.from({length:600},(_,s)=>play(Array(n).fill(q),s).turns).sort((a,b)=>a-b);
    console.log(`${n} players, recall ${q}: median ${t[300]} turns, longest 10% over ${t[540]}`);
    A.ok(t[300]>=n*4&&t[300]<=n*20);A.ok(t[540]<=n*22);
  }
  for(const q of [.55,1]){let w=0;for(let s=0;s<1000;s++)if(play([q,0],s).winner===0)w++;console.log(`recall ${q} beats random ${w/10}%`);A.ok(w>550)}
});
