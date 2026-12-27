// Howzat! rules tests. Run from the repo root with Node 18+:  node --test howzat/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const seeded=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const ball=o=>({kind:'pace',len:3,line:0,T:1.3,turn:0,swing:0,h:.3,tight:1,...o});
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
test('fields have eleven players inside the rope, and plugging moves just one',()=>{
  const r=seeded(3);let f=null;for(let i=0;i<60;i++){const n=E.setField(r,f&&f.k);if(f)A.notEqual(n.k,f.k);f=n;A.equal(f.men.length,11);f.men.forEach(m=>A.ok(!E.outside(m)));
    const was=f.men.slice(),j=E.plug(f,i*6-180);A.ok(!was[j].keeper&&!was[j].bowler);A.equal(f.men.filter((m,k)=>m!==was[k]).length,1);A.ok(!E.outside(f.men[j]))}
});
test('chases end on the target, the last ball, a tie or the last wicket',()=>{
  const play=(g,list)=>{list.forEach(x=>E.score(g,x));return g.done},run=n=>({type:'field',runs:n}),out={type:'bowled',runs:0,wicket:true};
  let g=E.innings('chase','easy',2);A.equal(g.target,40);g.target=6;A.equal(play(g,[{type:'six',runs:6}]),'won');E.score(g,run(1));A.equal(g.runs,6);
  g=E.innings('chase','easy');A.equal(play(g,[out,out,out,out]),null);A.equal(play(g,[out]),'lost');
  g=E.innings('chase','easy');A.equal(play(g,Array(29).fill(run(1))),null);A.equal(play(g,[run(0)]),'tied');A.equal(g.balls,30);
  A.equal(play(E.innings('chase','easy'),Array(30).fill(run(0))),'lost');
});
test('a long innings ends after five wickets and speeds up over by over',()=>{
  const g=E.innings('long','medium');A.equal(E.speedUp(g),1);g.balls=12;A.ok(E.speedUp(g)<1);g.balls=6000;A.equal(E.speedUp(g),.65);
  const out={type:'caught',runs:0,wicket:true};for(let i=0;i<4;i++)E.score(g,out);A.equal(g.done,null);E.score(g,out);A.equal(g.done,'out');
});
