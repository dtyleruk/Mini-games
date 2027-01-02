// Headless balance check: races the pack with different strategies driving your car and reports how they finish.
// Run from the repo root with Node 18+:  node slipstream-500/balance.js [races per strategy]
const cfg=require('./config.js'),Sim=require('./sim.js');
const N=+process.argv[2]||300;

// Strategies for your car. Each is called every frame with the race and your car.
const strategies={
  // never touches the wheel: stays in the starting lane all race
  stay:null,
  // changes lane at random every 1 to 4 seconds
  random:(()=>{let next=0;return (S,c)=>{if(S.t<.02)next=1+S.rng()*3;if(S.t>=next){Sim.steer(S,c.i,S.rng()<.5?-1:1);next=S.t+1+S.rng()*3}}})(),
  // the AI's own judgement, as a calm and as a pushy driver
  steadyAI:'steady',
  chargerAI:'charger',
  // a skilled player: every half second, tries staying, moving left and moving right a few seconds ahead
  // (with the race copied, so it sees how the AI reacts) and does whichever leaves it furthest up the order
  lookahead:(S,c)=>{
    if(c.lt<1||c.finished||S.t<(c.nextLook||0))return;
    c.nextLook=S.t+.5;
    const toGo=(S.finishDist-c.s)/c.v,H=toGo<14?toGo+1:6,score=T=>{const me=T.cars[T.player];let ahead=0,gap=Infinity;
      for(const o of T.cars)if(o!==me){if(o.s>me.s||o.finished){ahead++;gap=Math.min(gap,o.s-me.s)}}
      if(me.finished)return -me.place;return -ahead-Math.min(gap,60)/120+me.v/400};
    let best=0,bestV=-Infinity;
    for(const d of [0,-1,1]){
      const T=Sim.clone(S);if(d&&!Sim.steer(T,T.player,d))continue;
      for(let t=0;t<H&&!T.done&&!T.cars[T.player].finished;t+=1/30)Sim.step(T,1/30);
      const v=score(T)+(d?-.05:0);
      if(v>bestV){bestV=v;best=d}
    }
    if(best)Sim.steer(S,c.i,best);
  }
};

const pct=x=>(100*x).toFixed(0).padStart(3)+'%';
console.log(`${N} races per strategy, ${cfg.race.laps} laps, ${cfg.race.cars} cars, you start last\n`);
console.log('strategy     win  top3  avg   worst  lane changes  race time');
for(const [name,st] of Object.entries(strategies)){
  let wins=0,top3=0,sum=0,worst=0,changes=0,time=0;
  for(let k=0;k<N;k++){
    const brain=typeof st==='string'?st:null,policy=typeof st==='function'?st:null;
    const S=Sim.create(cfg,{seed:1000+k,playerBrain:brain}),me=S.cars[S.player];
    let lane=me.lane;
    while(!S.done){if(policy)policy(S,me);Sim.step(S,1/60);S.events.length=0;if(me.lane!==lane){changes++;lane=me.lane}}
    const p=me.place||Sim.position(S,S.player);
    wins+=p===1;top3+=p<=3;sum+=p;worst=Math.max(worst,p);time+=me.finishT;
  }
  console.log(`${name.padEnd(11)} ${pct(wins/N)} ${pct(top3/N)}  ${(sum/N).toFixed(1).padStart(4)}   ${String(worst).padStart(3)}   ${(changes/N).toFixed(1).padStart(8)}     ${(time/N).toFixed(0)} s`);
}

// How each AI temperament does, from where it starts (with you staying put).
const byT={};
for(let k=0;k<N;k++){
  const S=Sim.run(cfg,{seed:5000+k});
  for(const c of S.cars){if(c.player)continue;const g=c.i+1,r=(byT[c.temper]??={n:0,gain:0,wins:0});r.n++;r.gain+=g-c.place;r.wins+=c.place===1}
}
console.log('\nAI temperament   places gained (avg)   wins');
for(const [t,r] of Object.entries(byT))console.log(`${t.padEnd(16)} ${(r.gain/r.n).toFixed(2).padStart(8)}          ${pct(r.wins/N)}`);
