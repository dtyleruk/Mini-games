// Slipstream 500 race simulation. No drawing and no page code in here, so tests.js and balance.js can run it in Node.
// Every number comes from the config passed to create() (config.js in the browser).
const SlipSim=(()=>{
  const clamp=(v,a,b)=>v<a?a:v>b?b:v;
  // seeded random numbers; the state lives in S.rs so a race can be copied mid-way (see clone)
  const next=S=>{let t=S.rs=(S.rs+0x6D2B79F5)|0;t=Math.imul(t^(t>>>15),1|t);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
  const smooth=t=>t*t*(3-2*t);

  // A new race. opts: seed, playerBrain (a temperament name if the AI should drive your car, for headless runs)
  function create(cfg,opts={}){
    const S0={rs:opts.seed==null?(Math.random()*2**31)|0:opts.seed},rng=()=>next(S0);
    const R=cfg.race,G=cfg.start,n=R.cars,cars=[];
    for(let k=0;k<n;k++){
      const row=k>>1,side=k&1,lane=G.lanes[side],player=k===n-1;
      const temper=player?(opts.playerBrain||null):cfg.ai.field[k%cfg.ai.field.length];
      cars.push({i:k,player,temper,s:-row*G.rowGap-side*G.stagger,x:lane,lane,from:lane,lt:1,queued:0,
        v:G.speed,vTop:cfg.car.topSpeed*(player?1:1+(rng()*2-1)*cfg.car.topSpeedSpread),
        draft:0,push:0,charge:0,sling:0,kick:0,kickRate:0,exitCharge:0,slingChecked:true,
        ahead:-1,gapA:Infinity,behind:-1,gapB:Infinity,nA:0,nB:0,
        stuck:0,hold:0,yieldT:0,yieldFor:-1,pending:null,spin:0,spinDir:1,spins:0,bump:0,bumpT:0,loose:0,rubT:0,think:rng()*cfg.ai.think[1],blocked:0,finished:false,finishT:0,place:0});
    }
    const S={cfg,rs:S0.rs,t:0,cars,player:n-1,finishDist:R.laps*R.lapLength,
      lastLap:false,done:false,finishers:[],events:[]};
    S.rng=()=>next(S);
    return S;
  }

  // An independent copy of a race that will play on exactly as the original would.
  function clone(S){
    const T={...S,cars:S.cars.map(c=>({...c})),finishers:[...S.finishers],events:[]};
    T.rng=()=>next(T);return T;
  }

  const lapLen=S=>S.cfg.race.lapLength;
  // How much of car b's draft car a gets from sideways position alone (1 directly behind, 0 a lane over).
  const latDraft=(a,b)=>clamp(1-Math.abs(a.x-b.x)/.8,0,1);
  const touching=(S,a,b)=>Math.abs(a.x-b.x)<S.cfg.track.carWidth;
  const lineGain=(S,n)=>{const g=S.cfg.draft.lineGain;return g[Math.min(Math.max(n,1),g.length)-1]};
  const pushAt=(S,gap)=>{const D=S.cfg.draft;return gap>=D.pushRange?0:Math.pow(1-Math.max(0,gap)/D.pushRange,D.pushCurve)};
  const draftAt=(S,gap)=>{const D=S.cfg.draft;return gap>=D.range?0:Math.pow(1-Math.max(0,gap)/D.range,D.curve)};

  // Nearest car ahead and behind for every car, and how long the line is each way.
  function neighbours(S){
    const C=S.cars,L=S.cfg.track.carLength,D=S.cfg.draft;
    for(const a of C){a.ahead=a.behind=-1;a.gapA=a.gapB=Infinity}
    for(const a of C)for(const b of C){
      if(a===b||a.finished||b.finished||b.s<a.s||(b.s===a.s&&b.i>a.i)||latDraft(a,b)<=0)continue; // b is ahead of a
      const g=b.s-a.s-L;
      if(g<a.gapA){a.gapA=g;a.ahead=b.i}
      if(g<b.gapB){b.gapB=g;b.behind=a.i}
    }
    const byS=[...C].sort((p,q)=>q.s-p.s);
    for(const a of byS)a.nA=a.ahead>=0&&a.gapA<D.chainGap?1+C[a.ahead].nA:0;
    for(let k=byS.length-1;k>=0;k--){const a=byS[k];a.nB=a.behind>=0&&a.gapB<D.chainGap?1+C[a.behind].nB:0}
  }

  // Is lane L clear enough for car c to move into? margin: m of daylight wanted front and back.
  function laneClear(S,c,L,margin){return L>=0&&L<S.cfg.track.lanes&&!blockers(S,c,L,margin).length}
  // The cars in the way of car c moving into lane L.
  function blockers(S,c,L,margin){
    const len=S.cfg.track.carLength,out=[];
    for(const o of S.cars){
      if(o===c||o.finished)continue;
      const inL=Math.abs(o.x-L)<S.cfg.track.carWidth+.2||o.lane===L;
      if(inL&&Math.abs(o.s-c.s)<len+margin)out.push(o);
    }
    return out;
  }

  function startChange(S,c,L){
    c.moveFrom=c.lane;c.moveT=S.t;
    c.from=c.lane;c.lane=L;c.lt=0;c.exitCharge=c.charge;c.slingChecked=false;c.stuck=0;c.hold=(S.cfg.ai.temperaments[c.temper]||{}).rest||S.cfg.ai.commit;
  }

  // Your lane change: dir -1 (towards the inside) or +1. Queued if you are already moving across.
  function steer(S,idx,dir){
    const c=S.cars[idx];
    if(c.finished&&S.done||c.spin>0)return false;
    if(c.lt<1){c.queued=dir;return true}
    c.pending=null;
    const L=c.lane+dir;
    if(L<0||L>=S.cfg.track.lanes)return false;
    const Q=S.cfg.squeeze,bl=blockers(S,c,L,.3);
    if(!bl.length){startChange(S,c,L);return true}
    // Squeeze in: if every car in the way is level with you or behind (and is AI), it eases off to let you in,
    // and the move happens as soon as there's room.
    // Whether a driver lets you in depends on temperament (blockers rarely do), decided once per attempt.
    const lets=o=>o.temper&&o.s<=c.s+Q.lead&&S.rng()<((S.cfg.ai.temperaments[o.temper]||{}).yield??1);
    const refused=bl.filter(o=>!lets(o));
    if(!refused.length){
      for(const o of bl){o.yieldFor=idx;o.yieldT=Q.wait}
      c.pending={L,t:Q.wait};S.events.push({type:'squeeze',car:idx});return true;
    }
    // Nobody is letting you in: you go anyway, and side contact decides what happens.
    startChange(S,c,L);return true;
  }

  function spinOut(S,c,why){
    if(c.spin>0||c.finished)return;
    c.spin=S.cfg.contact.spinTime;c.spinDir=S.rng()<.5?-1:1;c.spins++;
    c.kick=0;c.sling=0;c.bump=0;c.charge=0;c.pending=null;c.queued=0;c.yieldT=0;
    S.events.push({type:'spin',car:c.i,why});
  }
  // A car that's spinning or crawling is a hazard to the cars behind it.
  const hazard=(S,o)=>o.spin>0||o.v<S.cfg.car.topSpeed*.8

  // Expected speed gain (fraction of top speed) for car c over the next few seconds if it ran in lane L.
  function laneValue(S,c,L){
    const C=S.cars,D=S.cfg.draft,len=S.cfg.track.carLength,vT=S.cfg.car.topSpeed;
    let ahead=null,gA=Infinity,behind=null,gB=Infinity;
    for(const o of C){
      if(o===c||o.finished||!(o.lane===L||Math.abs(o.x-L)<.5))continue;
      if(o.s>c.s){const g=o.s-c.s-len;if(g<gA){gA=g;ahead=o}}
      else{const g=c.s-o.s-len;if(g<gB){gB=g;behind=o}}
    }
    let val;
    if(ahead&&gA<S.cfg.contact.hazardRange&&hazard(S,ahead))return -.2;   // a wreck up ahead in that lane
    if(ahead&&gA<D.range){
      const size=2+ahead.nA+(c.lane===L?c.nB:0);
      const drafted=draftAt(S,gA)*(lineGain(S,size)+D.closeGain);
      val=Math.min(drafted,(ahead.v-vT)/vT+S.cfg.ai.followEdge);
    }else{
      val=0;
      if(L!==c.lane&&c.charge>S.cfg.sling.minCharge)val+=(S.cfg.sling.gain+S.cfg.sling.kick*S.cfg.sling.kickWorth)*c.charge*S.cfg.ai.slingTrust;
    }
    if(behind&&gB<D.pushRange){
      const size=2+behind.nB+(ahead&&gA<D.chainGap?1+ahead.nA:0);
      val=Math.max(val,pushAt(S,gB)*lineGain(S,size)*.9);
    }
    return val;
  }

  // Is there a car ahead in lane L close enough to draft? (reach: share of the draft range that counts)
  function hasDraft(S,c,L,reach=.8){
    for(const o of S.cars)if(o!==c&&!o.finished&&(o.lane===L||Math.abs(o.x-L)<.5)&&o.s>c.s&&o.s-c.s-S.cfg.track.carLength<S.cfg.draft.range*reach)return true;
    return false;
  }

  // How bold the AI is: builds from 1 at the start to midAggro by the end of the second-last lap, then lastLapAggro.
  function aggroOf(S){
    const R=S.cfg.race;if(S.lastLap)return R.lastLapAggro;
    let lead=0;for(const c of S.cars)lead=Math.max(lead,c.s);
    return 1+(S.cfg.ai.midAggro-1)*clamp(lead/(S.finishDist-R.lapLength),0,1);
  }
  // Did a car just ahead of c in its own line pull out into lane L in the last few seconds?
  function leaderPulledInto(S,c,L){
    const A=S.cfg.ai,reach=S.cfg.draft.chainGap+S.cfg.track.carLength;
    for(const o of S.cars){
      if(o===c||o.finished||o.lane!==L||o.moveFrom!==c.lane||S.t-o.moveT>A.followTime)continue;
      const d=o.s-c.s;if(d>0&&d<reach*A.followCars)return true;
    }
    return false;
  }

  // AI judgement for car c (also used to drive your car in headless runs).
  function decide(S,c){
    const A=S.cfg.ai,T=A.temperaments[c.temper]||A.temperaments.steady,rng=S.rng;
    if(c.lt<1||c.finished||c.hold>0||c.spin>0)return;
    const aggro=aggroOf(S);
    let best=c.lane,bestV=-Infinity;
    for(const L of [c.lane-1,c.lane,c.lane+1]){
      if(L<0||L>=S.cfg.track.lanes)continue;
      // On the last lap the bolder drivers squeeze into gaps that aren't quite there, and sometimes rub.
      if(L!==c.lane&&!laneClear(S,c,L,A.safeGap-(S.lastLap?(T.risk||0)*A.riskGap:0)))continue;
      let v=laneValue(S,c,L);
      if(L===c.lane)v+=T.switchBias/aggro;
      else{
        // only worth pulling out to pass if there's a draft to catch over there, or few enough cars to clear
        const lineAhead=c.gapA<S.cfg.draft.chainGap?c.nA:0;
        // ...or if it's been stuck so long it will start a new line anyway
        const breakaway=c.stuck>T.patience*A.breakaway/aggro;
        if(breakaway||hasDraft(S,c,L)||lineAhead<=A.passCars*Math.min(1,c.charge+.2))v+=A.passWeight*aggro*Math.min(1,c.stuck/T.patience);
        // go with a car from our line that has just pulled out into L, so breakaways become new lines
        if(leaderPulledInto(S,c,L))v+=A.followWeight*aggro;
        // Block: move across on a car closing fast from behind in that lane, if we're not tucked in ourselves.
        if(T.block>0&&c.gapA>S.cfg.draft.chainGap){
          for(const o of S.cars){
            if(o===c||o.finished||Math.abs(o.x-L)>.5)continue;
            const d=c.s-o.s;
            if(d>S.cfg.track.carLength+A.safeGap&&d<A.blockRange&&o.v>c.v+.6){v+=.02*T.block*aggro;break}
          }
        }
      }
      v+=T.noise*(rng()+rng()-1);
      if(v>bestV){bestV=v;best=L}
    }
    if(best!==c.lane)startChange(S,c,best);
  }

  function step(S,dt){
    if(S.done)return S;
    const cfg=S.cfg,C=S.cars,D=cfg.draft,K=cfg.car,len=cfg.track.carLength,vT=K.topSpeed;
    // sideways movement
    for(const c of C){
      if(c.blocked>0)c.blocked-=dt;
      if(c.rubT>0)c.rubT-=dt;if(c.bumpT>0)c.bumpT-=dt;if(c.loose>0)c.loose-=dt;
      if(c.hold>0)c.hold-=dt;
      if(c.yieldT>0)c.yieldT-=dt;
      if(c.pending&&c.lt>=1){
        if(laneClear(S,c,c.pending.L,.3)){const L=c.pending.L;c.pending=null;startChange(S,c,L)}
        else if((c.pending.t-=dt)<=0){const L=c.pending.L;c.pending=null;startChange(S,c,L)} // nobody made room: go anyway
      }
      if(c.lt<1){
        c.lt=Math.min(1,c.lt+dt/K.laneChangeTime);
        c.x=c.from+(c.lane-c.from)*smooth(c.lt);
        if(c.lt>=1){c.x=c.lane;c.from=c.lane;
          if(c.queued){const q=c.queued;c.queued=0;if(c.player&&!c.temper)steer(S,c.i,q)}}
      }
    }
    neighbours(S);
    // Who is adrift? Going from the front, a car is adrift when the nearest car ahead that is still with the
    // pack is out of reach, or when it's spinning. Other adrift cars don't count, so two cars that spin
    // together both head for the pack instead of the second chasing the first.
    {const order=[...C].filter(c=>!c.finished).sort((p,q)=>q.s-p.s),withPack=[];
      for(const c of order){
        c.anchor=-1;let near=null;
        for(let k=withPack.length-1;k>=0;k--){const o=withPack[k];if(o.s>c.s){near=o;break}}
        const g=near?near.s-c.s:Infinity;
        // Once adrift you stay adrift (and pulled) until you're right back on the pack, so the pull can't
        // switch off in the gap where the draft alone only just matches the car ahead.
        if(near&&(c.spin>0||g>(c.adrift?D.packJoin:D.range*.5))){c.adrift=true;if(g<D.packRange)c.anchor=near.i}
        else{c.adrift=false;if(c.spin<=0)withPack.push(c)}
      }}
    // aero, slingshot and speed
    for(const c of C){
      const a=c.ahead>=0?C[c.ahead]:null,b=c.behind>=0?C[c.behind]:null;
      c.draft=a?draftAt(S,c.gapA)*latDraft(c,a):0;
      c.push=b?pushAt(S,c.gapB)*latDraft(b,c):0;
      // slingshot: half-way across, if you've left a draft for clean air, the stored draft fires you forward
      if(!c.slingChecked&&c.lt>=.5){
        c.slingChecked=true;
        if(!hasDraft(S,c,c.lane,1)&&c.exitCharge>cfg.sling.minCharge){
          const power=(c.exitCharge-cfg.sling.minCharge)/(1-cfg.sling.minCharge);
          c.sling=cfg.sling.gain*power;                        // the part that lingers and fades
          c.kick=cfg.sling.kick*c.vTop*power;c.kickRate=c.kick/cfg.sling.kickTime; // the quick burst
          c.charge=0;S.events.push({type:'sling',car:c.i,power,v:c.v});
        }else if(!hasDraft(S,c,c.lane,1)&&c.exitCharge>.05){
          S.events.push({type:'slingLow',car:c.i});             // into clean air, but the meter wasn't full enough
        }
      }
      // the meter fills towards your draft; out of the draft it holds for a moment, then empties steadily
      if(c.draft>=c.charge-.02){c.lostT=0;c.charge+=(c.draft-c.charge)*dt/D.chargeTau}
      else if((c.lostT=(c.lostT||0)+dt)>D.chargeHold)c.charge=Math.max(c.draft,c.charge-dt/D.chargeDrain);
      c.sling*=Math.exp(-dt/cfg.sling.tau);
      // a line's speed comes from its length: the draft pulls you along behind it, the push from behind drives the leader
      const dSize=a?2+a.nA+c.nB:1,pSize=b?2+b.nB+c.nA:1;
      c.line=Math.max(c.draft>0?dSize:1,c.push>0?pSize:1);
      // the extra closing speed fades as you reach the bumper: plain contact gives no free push
      const close=c.draft*D.closeGain*clamp(c.gapA/D.closeFade,0,1);
      c.bump*=Math.exp(-dt/cfg.contact.bumpTau);
      let target=c.vTop*(1+Math.max(c.draft*lineGain(S,dSize),c.push*lineGain(S,pSize))+close+c.sling+c.bump);
      // Adrift (worked out below, before this loop): cut off from the pack. A gentle pull aims you just above
      // the speed of the nearest car ahead that's still with the pack, so you slowly get back on.
      if(c.anchor>=0&&!c.finished)target=Math.max(target,C[c.anchor].v+c.vTop*D.packPull);
      // AI lift off to hold their chosen gap rather than ram the car ahead
      let tau=null;
      if(c.temper&&a&&!c.finished){
        const T=cfg.ai.temperaments[c.temper]||cfg.ai.temperaments.steady;
        const want=T.gap/aggroOf(S);
        const hold=a.v+clamp((c.gapA-want)*cfg.ai.gapGain,-3,3);
        if(hold<target){target=hold;tau=cfg.ai.liftTau}
      }
      if(c.yieldT>0&&c.temper&&!c.finished){                 // letting a car squeeze in
        const y=C[c.yieldFor];target=Math.min(target,y.v-cfg.squeeze.lift);tau=cfg.ai.liftTau;
      }
      if(c.player&&!c.temper&&a&&a.spin>0&&c.gapA<cfg.contact.hazardRange){   // your throttle lifts, a little late
        const h=a.v+c.gapA*.3;if(h<target){target=h;tau=cfg.contact.playerLiftTau}
      }else if(c.player&&!c.temper&&a&&c.gapA<cfg.contact.liftRange&&!c.finished){
        // Your automatic throttle also eases off when you close fast on the car ahead, so a run up to its
        // bumper ends in a bump draft, not a wreck. Cutting across in front of a slower car is still on you.
        const h=a.v+cfg.contact.liftClosing;if(h<target){target=h;tau=cfg.contact.liftTau}
      }
      if(c.finished)target=Math.min(target,vT*.75);
      if(c.spin>0){c.spin-=dt;if(c.v>cfg.contact.spinFloor)c.v=Math.max(cfg.contact.spinFloor,c.v-cfg.contact.spinDecel*dt)}
      else c.v+=(target-c.v)*dt/(tau||(target>c.v?K.tauUp:K.tauDown));
      if(c.kick>0){const dv=Math.min(c.kick,c.kickRate*dt);c.v+=dv;c.kick-=dv}
      // stuck in a line?
      if(a&&c.gapA<D.chainGap&&c.lt>=1)c.stuck+=dt;else c.stuck=Math.max(0,c.stuck-2*dt);
    }
    for(const c of C)c.s+=c.v*dt;
    const X=cfg.contact;
    // Side contact: a car moving across into one that overlaps it. The mover bounces back to its lane,
    // both lose speed, and the more they overlap the likelier the mover spins.
    for(const c of C){
      if(c.lt>=1||c.finished||c.rubT>0||c.spin>0)continue;
      for(const o of C){
        if(o===c||o.finished||Math.abs(c.x-o.x)>=cfg.track.carWidth)continue;
        const overlap=1-Math.abs(c.s-o.s)/len;
        if(overlap<=X.sideGlance)continue;                    // just a bumper: nose-to-tail rules below
        const back=c.from;c.from=c.lane;c.lane=back;c.lt=1-c.lt;c.slingChecked=true;
        const hit=X.sideLoss*(.5+overlap);c.v-=hit;o.v-=hit/2;c.rubT=o.rubT=.6;
        const p=clamp((overlap-X.sideSafe)/(1-X.sideSafe),0,1)*X.sideSpinMax,spun=S.rng()<p;
        S.events.push({type:'rub',car:c.i,other:o.i,overlap,spun});
        if(spun)spinOut(S,c,'side');
        break;
      }
    }
    // Nose to tail: the two cars share speed. A clean bump pushes both on; a hard one upsets the car ahead.
    const byS=[...C].sort((p,q)=>q.s-p.s);
    for(let k=1;k<byS.length;k++){
      const r=byS[k];
      for(let j=k-1;j>=0;j--){
        const f=byS[j];
        if(f.s-r.s>=len)break;
        if(r.finished||f.finished||!touching(S,r,f))continue;
        r.s=f.s-len;
        if(r.v>f.v){
          const dv=r.v-f.v,m=(r.v+f.v)/2;r.v=f.v=m;
          if(dv<X.bumpMin)continue;
          const p=clamp((dv-X.bumpSafe)/(X.bumpWreck-X.bumpSafe),0,1);
          if(f.spin>0){if(S.rng()<p)spinOut(S,r,'wreck');S.events.push({type:'hit',car:r.i,other:f.i,dv});continue}
          if(dv<X.bumpSafe){
            if(r.bumpT<=0){r.bump=f.bump=X.bumpGain;r.bumpT=X.bumpCool;S.events.push({type:'bump',car:r.i,other:f.i,dv})}
          }else if(S.rng()<p){spinOut(S,f,'bumped');if(S.rng()<p*.5)spinOut(S,r,'wreck');S.events.push({type:'hit',car:r.i,other:f.i,dv})}
          else{f.loose=1;f.v-=X.looseLoss;S.events.push({type:'loose',car:f.i,by:r.i,dv})}
        }
      }
    }
    // laps and finish
    let lead=-Infinity;
    for(const c of C){
      lead=Math.max(lead,c.s);
      if(!c.finished&&c.s>=S.finishDist){c.finished=true;c.finishT=S.t;S.finishers.push(c.i);c.place=S.finishers.length;
        S.events.push({type:'finish',car:c.i,place:c.place})}
    }
    S.lastLap=lead>=S.finishDist-lapLen(S);
    // AI thinking
    for(const c of C){
      if(!c.temper||c.finished)continue;
      if(c.ahead>=0&&c.gapA<cfg.contact.hazardRange&&hazard(S,C[c.ahead])&&c.lt>=1){c.hold=0;c.think=Math.min(c.think,.15)}
      c.think-=dt;
      if(c.think<=0){c.think=cfg.ai.think[0]+S.rng()*(cfg.ai.think[1]-cfg.ai.think[0]);if(S.lastLap)c.think*=.7;decide(S,c)}
    }
    S.t+=dt;
    if(S.finishers.length===C.length||S.t>cfg.race.timeLimit)S.done=true;
    return S;
  }

  // Running order: finished cars by place, then everyone else by distance.
  function standings(S){
    return [...S.cars].sort((a,b)=>a.finished&&b.finished?a.place-b.place:a.finished?-1:b.finished?1:b.s-a.s).map(c=>c.i);
  }
  const position=(S,idx)=>standings(S).indexOf(idx)+1;
  const lapOf=(S,c)=>clamp(Math.floor(Math.max(0,c.s)/lapLen(S))+1,1,S.cfg.race.laps);

  // Run a whole race without graphics. policy(S,car) is called every frame for your car.
  function run(cfg,opts={},policy){
    const S=create(cfg,opts),dt=opts.dt||1/60;
    while(!S.done){if(policy)policy(S,S.cars[S.player]);step(S,dt);S.events.length=0}
    return S;
  }

  return {create,clone,step,steer,blockers,spinOut,decide,laneValue,laneClear,standings,position,lapOf,run};
})();
if(typeof module!=='undefined')module.exports=SlipSim;
