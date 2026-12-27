// Howzat! rules tests. Run from the repo root with Node 18+:  node --test howzat/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const seeded=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const ball=o=>({kind:'pace',len:3,line:0,T:1.3,turn:0,swing:0,h:.3,...o});
const nobody={men:[]},man=(a,d)=>({men:[E.at(a,d)]}),never=()=>.99,LV=Object.keys(E.LEVELS);

test('every ball starts at the bowler, pitches once and reaches the bat on time',()=>{
  const r=seeded(1);for(const lv of LV)for(const k in E.BOWLERS)for(let i=0;i<60;i++){const b=E.bowl(lv,k,r);
    A.ok(Math.abs(E.ballAt(b,0).y-19)<1e-9);const p=E.ballAt(b,b.T);A.ok(Math.abs(p.y-1)<1e-9);A.ok(Math.abs(p.x-b.line)<1e-9);A.ok(p.bounced);
    for(let t=0;t<=b.T;t+=.02)A.ok(E.ballAt(b,t).z>-1e-9)}
});
test('missing a straight ball is bowled; wide or short ones are safe to leave',()=>{
  A.equal(E.leave(ball()).type,'bowled');A.equal(E.leave(ball({line:.4})).type,'beaten');A.equal(E.leave(ball({len:9,h:1.3})).type,'beaten');
  const r=E.play(ball(),-.4,0,false,nobody,'easy',never);A.equal(r.type,'bowled');A.equal(r.grade,'Too early');
});
test('a well timed shot into open space goes for four, and a big hit for six',()=>{
  A.equal(E.play(ball(),0,0,false,nobody,'medium',never).type,'four');
  const s=E.play(ball(),0,18,true,nobody,'medium',never);A.equal(s.type,'six');A.equal(s.runs,6);A.equal(s.grade,'Perfect');
});
test('a fielder in the way stops the ball along the ground and catches it in the air',()=>{
  const g=E.play(ball(),0,0,false,man(0,30),'hard',()=>.5);A.equal(g.type,'field');A.equal(g.who,0);A.equal(g.wicket,false);
  const men=[E.at(0,50)],shot={loft:true,angle:0,carry:50,hang:3};
  A.equal(E.fieldBall(shot,men,'hard',never).type,'caught');const d=E.fieldBall(shot,men,'hard',()=>0);A.equal(d.dropped,true);A.equal(d.wicket,false);
});
test('a drop only happens to a fielder who got to the ball, and never goes on to the rope',()=>{
  const r=seeded(9);let n=0;for(let i=0;i<3000;i++){const f=E.setField(r),d=E.play(E.bowl('easy','pace',r),(r()-.5)*.2,r()*360-180,true,f,'easy',r);if(!d.dropped)continue;n++;
    const m=f.men[d.who];A.ok(Math.hypot(d.at.x-m.x,d.at.y-m.y)<=1+E.LEVELS.easy.chase*d.t);A.ok(d.path(d.t).air);A.ok(d.runs<4);A.ok(!E.outside(d.loose))}
  A.ok(n>20);
});
test('early swings drag the ball to the leg side and late ones to the off side',()=>{
  const a=e=>E.play(ball(),e,0,false,nobody,'easy',()=>.5).shot.angle;A.ok(a(-.12)<-5);A.ok(Math.abs(a(0))<1);A.ok(a(.07)>5);
});
test('a shot that suits the ball goes further than one that does not',()=>{
  const b=ball({len:9,line:.5,h:1.2}),v=a=>E.play(b,0,a,false,nobody,'easy',()=>.5).shot.v;A.ok(v(88)>v(0));A.ok(v(0)>v(-90));
});
test('a tap is never hit in the air',()=>{A.equal(E.play(ball(),0,null,true,nobody,'easy',never).shot.loft,false)});
const deep=f=>f.men.filter(m=>!m.keeper&&!m.bowler&&E.isDeep(m)).length;
test('every field has eleven players, four on the rope or five when spread, and changes each time',()=>{
  const r=seeded(3);for(const spread of [false,true]){let f=null;for(let i=0;i<60;i++){const n=E.setField(r,f&&f.k,spread);if(f)A.notEqual(n.k,f.k);f=n;
    A.equal(f.men.length,11);f.men.forEach(m=>A.ok(!E.outside(m)));A.equal(deep(f),spread?5:4)}}
});
test('after a boundary one fielder covers that part of the rope, with never more than five back',()=>{
  const r=seeded(5);for(let i=0;i<40;i++){const f=E.setField(r,null,i%2>0);for(let k=0;k<8;k++){const a=r()*360-180,was=f.men.slice(),j=E.plug(f,a),m=f.men[j];
    A.ok(!was[j].keeper&&!was[j].bowler);A.equal(f.men.filter((x,n)=>x!==was[n]).length,1);A.ok(E.isDeep(m)&&!E.outside(m));A.ok(deep(f)>=4&&deep(f)<=5);
    A.ok(f.men.some(x=>E.isDeep(x)&&Math.abs(E.wrap(Math.atan2(x.x,x.y)*180/Math.PI-a))<12))}}
});
const run=n=>({type:'field',runs:n}),out={type:'bowled',runs:0,wicket:true},bat=(g,list)=>{list.forEach(x=>E.score(g,x));return g.done},many=(n,x)=>Array(n).fill(x);
test('chases end on the target, the last ball, a tie or the last wicket',()=>{
  A.equal(E.chaseTarget('easy',2),40);const chase=t=>E.innings('chase','easy',t);
  let g=chase(6);A.equal(bat(g,[{type:'six',runs:6}]),'won');E.score(g,run(1));A.equal(g.runs,6);
  g=chase(30);A.equal(bat(g,many(4,out)),null);A.equal(bat(g,[out]),'lost');
  g=chase(30);A.equal(bat(g,many(29,run(1))),null);A.equal(bat(g,[run(0)]),'tied');A.equal(g.balls,30);
  A.equal(bat(chase(30),many(30,run(0))),'lost');
});
test('a T20 innings lasts 20 overs or 10 wickets, batting first or chasing',()=>{
  let g=E.innings('t20','medium',0);A.equal(bat(g,many(119,run(1))),null);A.equal(bat(g,[run(1)]),'closed');A.equal(g.balls,120);
  g=E.innings('t20','medium',0);A.equal(bat(g,many(9,out)),null);A.equal(bat(g,[out]),'closed');
  A.equal(bat(E.innings('t20','medium',100),many(100,run(1))),'won');A.equal(bat(E.innings('t20','medium',121),many(120,run(1))),'tied');A.equal(bat(E.innings('t20','medium',150),many(120,run(1))),'lost');
});
test('the other side bats a legal innings, scores more on harder levels and stops when it wins',()=>{
  const r=seeded(4),avg={};
  for(const lv of LV){let sum=0;for(let i=0;i<300;i++){const t=E.theirInnings(lv,r);sum+=t.runs;A.ok(t.balls<=120&&t.wkts<=10&&t.balls===t.list.length);A.ok(t.balls===120||t.wkts===10);A.equal(t.runs,t.list.reduce((a,b)=>a+(b==='W'?0:b),0))}avg[lv]=sum/300}
  A.ok(avg.easy>95&&avg.easy<avg.medium-12&&avg.medium<avg.hard-12&&avg.hard<215,JSON.stringify(avg));
  for(let i=0;i<100;i++){const t=E.theirInnings('hard',r,120);A.ok(t.runs<=125);if(t.runs>=120)A.ok(t.runs-t.list.at(-1)<120)}
  A.deepEqual([99,100,101].map(n=>E.result({runs:100},{runs:n})),['won','tied','lost']);
});
test('batters keep their own scores, and swap ends on odd runs and at the end of an over',()=>{
  const g=E.innings('t20','easy',0);bat(g,[run(1)]);A.equal(g.on,1);bat(g,[run(2)]);A.equal(g.on,1);
  bat(g,[out]);A.equal(g.bats[1].out,'bowled');A.equal(g.on,2);A.equal(g.off,0);
  bat(g,[{type:'four',runs:4},run(0)]);A.equal(g.on,2);bat(g,[run(0)]);A.equal(g.on,0);   // over: ends swap
  bat(g,many(5,run(0)));bat(g,[run(1)]);A.equal(g.on,0);                                 // a single off the last ball keeps the strike
  A.deepEqual(g.bats.map(b=>[b.r,b.b]),[[2,7],[2,2],[4,3]]);A.equal(g.bats[2].f,1);
});
test('the scorecard always adds up to the total, with two in until the last wicket',()=>{
  const r=seeded(8);for(const mode of ['chase','t20'])for(let i=0;i<60;i++){const g=E.innings(mode,'hard',mode==='chase'?60:0);
    while(!g.done){const q=r();E.score(g,q<.1?out:q<.2?{type:'four',runs:4}:q<.25?{type:'six',runs:6}:run(Math.floor(r()*4)));
      const sum=k=>g.bats.reduce((a,b)=>a+b[k],0);A.equal(sum('r'),g.runs);A.equal(sum('b'),g.balls);A.equal(sum('f'),g.fours);A.equal(sum('s'),g.sixes);
      A.equal(g.bats.filter(b=>b.out).length,g.wkts);A.ok(g.bats.length<=11);
      if(!g.done){A.notEqual(g.on,g.off);A.ok(!g.bats[g.on].out&&!g.bats[g.off].out);A.equal(g.bats.length,g.wkts+2)}}}
});
