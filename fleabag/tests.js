// Fleabag engine tests. Run from the repo root with Node 18+:  node --test fleabag/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const total=G=>G.hands.flat().length+G.back.filter(c=>c!==null).length;
const pickRandom=(G,r)=>E.choose(G,r);
function play(picks,seed,check){
  const r=rng(seed),G=E.newGame(picks.map((_,i)=>i),r,seed%picks.length),seen=[];
  while(G.winner===null&&G.turns<2000){
    A.ok(E.place(G,picks[G.turn](G,r,seen)));const res=E.turnTail(G);seen.push(res);if(check)check(G,res);
  }
  return G;
}
test('no flea is ever lost, and the winner has none left',()=>{
  for(let s=0;s<300;s++){const n=2+s%3,G=play(Array(n).fill(pickRandom),s,G=>A.equal(total(G),n*E.each(n)));A.ok(G.winner!==null);A.equal(G.hands[G.winner].length,0)}
});
test('whoever turns the tail takes every flea that jumps, whatever the colour',()=>{
  let mixed=0;
  for(let s=0;s<200;s++)play([pickRandom,pickRandom],s,(G,r)=>{
    const got=G.hands[r.who].slice(G.hands[r.who].length-r.jumped.length);A.deepEqual(got,r.jumped.map(j=>j.c));
    for(const j of r.jumped)A.equal(G.back[j.s],null);if(new Set(got).size>1)mixed++;
    if(r.jumped.length)A.equal(G.winner,null)});
  A.ok(mixed>0);
});
test('a placed flea can be moved until the tail is turned, never onto another',()=>{
  const G=E.newGame([0,1],rng(1));A.equal(E.turnTail(G),null);A.ok(E.place(G,3));A.ok(!E.place(G,3));A.ok(E.place(G,4));A.equal(G.back[3],null);A.equal(G.hands[0].length,4);
});
test('every spot is equally likely to twitch, whatever twitched last time',()=>{
  const r=rng(7),n=E.SPOTS.length,hits=Array(n).fill(0);let again=0,all=0,N=40000,last=[];const sizes={2:0,3:0,4:0};
  for(let i=0;i<N;i++){const G=E.newGame([0,1],r);E.place(G,0);const k=E.turnTail(G).kicked;A.equal(new Set(k).size,k.length);sizes[k.length]++;all+=k.length;k.forEach(s=>{hits[s]++;if(last.includes(s))again++});last=k}
  const p=3/n;for(const [k,q] of [[2,.15],[3,.7],[4,.15]])A.ok(Math.abs(sizes[k]/N-q)<.01);
  for(const h of hits)A.ok(Math.abs(h/N-p)<.01);A.ok(Math.abs(again/all-p)<.01);
});
test('each twitch goes off at its own point in the twist',()=>{
  const all=[];play([pickRandom,pickRandom,pickRandom],3,(G,r)=>{A.equal(r.at.length,r.kicked.length);A.equal(new Set(r.at).size,r.at.length);all.push(...r.at)});
  for(const a of all)A.ok(a>0&&a<340/360);
});
test('no way of choosing spots beats picking at random',()=>{
  const free=G=>E.SPOTS.map((_,s)=>s).filter(s=>G.back[s]===null);
  const count=seen=>{const c=Array(E.SPOTS.length).fill(0);seen.forEach(r=>r.kicked.forEach(s=>c[s]++));return c};
  const ways={first:G=>free(G)[0],
    quietest:(G,r,seen)=>{const c=count(seen);return free(G).sort((a,b)=>c[a]-c[b])[0]},
    busiest:(G,r,seen)=>{const c=count(seen);return free(G).sort((a,b)=>c[b]-c[a])[0]}};
  for(const [k,f] of Object.entries(ways)){let w=0;const N=6000;for(let s=0;s<N;s++)if(play([f,pickRandom],s).winner===0)w++;console.log(`${k} v random: ${(w/N*100).toFixed(1)}%`);A.ok(Math.abs(w/N-.5)<.03)}
});
test('games are a sensible length',()=>{
  for(const n of [2,3,4]){const t=Array.from({length:2000},(_,s)=>play(Array(n).fill(pickRandom),s).turns).sort((a,b)=>a-b);
    console.log(`${n} players: median ${t[1000]} turns, longest 10% over ${t[1800]}`);A.ok(t[1000]>=n*4&&t[1000]<=n*12);A.ok(t[1800]<=n*24)}
});
