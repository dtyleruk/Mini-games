// Potting Shed engine tests. Run from the repo root with Node 18+:  node --test potting-shed/tests.js
const test=require('node:test'),A=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const Y=16,GR=17,BR=18,BLUE=19,PINK=20,BLACK=21;
// A frame with only the balls given, {id:[x,y]}. Colours not named sit on their spots unless gone.
function set(balls,o={}){
  const G=E.newFrame(6);G.hand=false;for(let i=0;i<16;i++)G.balls[i].on=false;
  for(const c of o.gone||[])G.balls[c].on=false;
  for(const i in balls)G.balls[i]={x:balls[i][0],y:balls[i][1],on:true};
  return Object.assign(G,o.g);
}
// What the rules make of a shot, given what it hit first and what went in.
function rule(G,first,potted,nom=null){const b=E.copy(G).balls;for(const i of potted)b[i].on=false;return E.judge(G,{nom},{b,first,potted})}
const on=(G,i)=>G.balls[i].on;

test('a red then a colour then a red, and the colour comes back',()=>{
  let G=set({0:[60,20],1:[160,20],2:[170,80]});
  G=rule(G,1,[1]);A.deepEqual(G.score,[1,0]);A.equal(G.phase,'colour');A.equal(G.turn,0);A.ok(!on(G,1));
  G=rule(G,BLACK,[BLACK],BLACK);A.deepEqual(G.score,[8,0]);A.equal(G.phase,'red');A.ok(on(G,BLACK));A.equal(G.brk,8);
  G=rule(G,2,[]);A.equal(G.turn,1);A.equal(G.brk,0);A.deepEqual(G.hi,[8,0]);
});
test('the colour after the last red comes back, then the colours go in order',()=>{
  let G=rule(set({0:[60,20],1:[160,20]}),1,[1]);G=rule(G,PINK,[PINK],PINK);A.equal(G.phase,'clear');A.ok(on(G,PINK));
  let n=7;for(const c of [Y,GR,BR,BLUE,PINK,BLACK]){A.equal(E.lowest(G),c);G=rule(G,c,[c]);n+=E.val(c);A.equal(G.score[0],n);A.ok(!on(G,c))}
  A.equal(G.winner,0);
});
test('fouls give the higher of 4 and the ball involved, and end the turn',()=>{
  const G=set({0:[60,20],1:[160,20]});
  for(const [first,pot,pts] of [[null,[],4],[BLUE,[],5],[Y,[],4],[1,[BLACK],7],[1,[0],4],[1,[1,PINK],6]]){
    const a=rule(G,first,pot);A.ok(a.last.foul);A.deepEqual(a.score,[0,pts]);A.equal(a.turn,1);
    for(const c of E.COLS)A.ok(on(a,c));A.equal(a.hand,pot.includes(0));
  }
  const c=Object.assign(E.copy(G),{phase:'colour'});
  A.deepEqual(rule(c,Y,[],BLACK).score,[0,7]);A.deepEqual(rule(c,Y,[1],Y).score,[0,4]);A.deepEqual(rule(c,1,[],PINK).score,[0,6]);
  const r=rule(c,BLUE,[1,BLUE],BLUE);A.ok(r.last.foul);A.ok(!on(r,1),'a red potted on a foul stays down');
});
test('only a colour can be the ball you choose, never a red',()=>{
  const G=set({0:[60,20],1:[160,20]},{g:{phase:'colour'}});A.ok(!E.needsNom(G,1));A.ok(E.needsNom(G,BLACK));
  const F=set({0:[60,20],1:[160,20]},{g:{free:true}});A.ok(!E.needsNom(F,1));A.ok(E.needsNom(F,BLUE));
});
test('two reds at once count, and a colour returns to the highest free spot',()=>{
  let G=set({0:[60,20],1:[160,20],2:[170,80],3:[181.8,50]},{gone:[BLACK],g:{phase:'red'}});
  G=rule(G,1,[1,2]);A.equal(G.score[0],2);
  G.balls[BLUE]={x:150,y:80,on:true};G.balls[PINK]={x:120,y:80,on:true};G.balls[BLACK]={x:30,y:20,on:true};
  G=rule(G,BLACK,[BLACK],BLACK);A.deepEqual([G.balls[BLACK].x,G.balls[BLACK].y],E.SPOT[PINK]);
});
test('snookered after a foul means a free ball, worth a red, that comes back',()=>{
  let G=set({0:[60,50],1:[140,50]});G.balls[BLUE]={x:70,y:50,on:true};A.ok(E.snookered(G));
  G=rule(G,null,[]);A.ok(G.free);A.ok(E.ballsOn(G).includes(BLUE));
  const p=rule(G,BLUE,[BLUE],BLUE);A.equal(p.score[1],5);A.ok(on(p,BLUE));A.equal(p.phase,'colour');A.ok(!p.free);
  A.ok(rule(G,PINK,[],BLUE).last.foul);A.ok(rule(G,BLUE,[],BLUE).last.foul,'left behind the free ball');
  const q=set({0:[60,50],1:[160,50]},{gone:[BLUE,PINK]});A.ok(!E.snookered(q));
});
test('a free ball on the colours scores the ball on, which stays if it was not potted',()=>{
  const G=set({0:[60,20]},{g:{phase:'clear',free:true},gone:[Y]});const a=rule(G,BLACK,[BLACK],BLACK);
  A.equal(a.score[0],3);A.ok(on(a,BLACK)&&on(a,GR));A.equal(a.phase,'clear');
});
test('the frame ends on the last black, and a tie puts it back',()=>{
  const g=(s,x)=>set({0:[60,20]},{gone:[Y,GR,BR,BLUE,PINK],g:Object.assign({phase:'clear',score:s},x)});
  A.equal(rule(g([10,30]),BLACK,[BLACK]).winner,1);A.equal(rule(g([30,10]),null,[]).winner,0);
  const t=rule(g([10,17]),BLACK,[BLACK]);A.equal(t.winner,null);A.ok(t.decider&&t.hand&&on(t,BLACK));
  A.equal(rule(Object.assign(t,{turn:0}),BLACK,[BLACK]).winner,0);
});
test('after a foul the other player can be put back in, without a free ball',()=>{
  let G=set({0:[60,50],1:[140,50]});G.balls[BLUE]={x:70,y:50,on:true};G=rule(G,null,[]);A.ok(G.putIn&&G.free);A.equal(G.turn,1);
  const b=E.putBack(G);A.equal(b.turn,0);A.ok(!b.free&&!b.putIn);A.deepEqual(b.score,G.score);A.deepEqual(b.balls,G.balls);A.equal(b.phase,'red');
  const in1=rule(set({0:[60,20],1:[160,20]}),1,[0]);A.ok(E.putBack(in1).hand,'still in hand after an in-off');
  A.ok(!rule(G,1,[]).putIn,'gone once they play');
  A.ok(!rule(set({0:[60,20],1:[160,20]}),1,[]).putIn,'only after a foul');
  A.ok(!rule(set({0:[60,20],1:[160,20]},{g:{solo:true}}),null,[]).putIn);
  A.ok(!rule(set({0:[60,20]},{gone:[Y,GR,BR,BLUE,PINK],g:{phase:'clear',score:[30,10]}}),null,[]).putIn,'not when the frame is over');
});
test('the computer puts you back in only when it has nothing on, and weaker ones never do',()=>{
  const easy=set({0:[150,50],1:[185,15]},{g:{putIn:true}}),hard=set({0:[20,3],1:[100,97.5]},{g:{putIn:true}});
  A.ok(!E.wantsBack(easy,4));A.ok(E.wantsBack(hard,4));A.ok(!E.wantsBack(hard,1.4));
  A.ok(!E.wantsBack(Object.assign(hard,{free:true}),4));
});
test('the match stats add up',()=>{
  let G=set({0:[20,85],1:[160,20],2:[170,80]});
  G=rule(G,1,[1,2]);G=rule(G,BLUE,[BLUE],BLUE);G=rule(G,Y,[]);
  A.deepEqual(G.tally[0],{shots:3,good:2,balls:3,fouls:0,given:0,snooks:0});A.deepEqual(G.tally[1].shots,0);
  G=rule(G,PINK,[]);A.equal(G.tally[1].fouls,1);A.equal(G.tally[1].given,6);A.equal(E.putBack(G).tally[1].shots,1);
  const s=set({0:[60,50],1:[140,50]});s.balls[BLUE]={x:70,y:50,on:true};A.equal(rule(s,1,[]).tally[0].snooks,1);
  delete s.tally;A.equal(rule(s,1,[]).tally[0].shots,1,'a frame saved before stats were kept');
  const r=rng(8);let F=E.newFrame(6);while(F.winner===null&&F.n<400)F=E.play(F,E.choose(F,3,r)).after;
  A.equal(F.tally[0].shots+F.tally[1].shots,F.n);A.ok(F.score[0]>=F.tally[1].given&&F.score[1]>=F.tally[0].given);
});
test('no ball ever leaves the table, overlaps another or fails to stop',()=>{
  const r=rng(5);let G=E.newFrame(15);
  for(let i=0;i<250;i++){
    const S=E.Sim(G.balls,{a:r()*2*Math.PI,v:20+r()*310,sx:r()*2-1,sy:r()*2-1}).run();A.ok(S.t<20,'took '+S.t);
    const b=S.b.filter(o=>o.on);for(const o of b)A.ok(o.x>-1&&o.y>-1&&o.x<E.W+1&&o.y<E.H+1);
    for(let j=0;j<b.length;j++)for(let k=0;k<j;k++)A.ok(Math.hypot(b[j].x-b[k].x,b[j].y-b[k].y)>2*E.R-.02);
    G=i%12===11?E.newFrame(15):Object.assign(G,{balls:S.b.map((o,j)=>j?{x:o.x,y:o.y,on:o.on}:o.on?{x:o.x,y:o.y,on:true}:G.balls[0])});
    if(!E.canPlace(G,G.balls[0].x,G.balls[0].y)&&G.balls.some((o,j)=>j&&o.on&&Math.hypot(o.x-G.balls[0].x,o.y-G.balls[0].y)<2*E.R-.02))G=E.newFrame(15);
  }
});
test('the aim line tells the truth: the first ball hit goes where it says',()=>{
  const r=rng(9),G=E.newFrame(6);let n=0;
  for(let i=0;i<300;i++){
    const a=r()*2*Math.PI,g=E.trace(G.balls,a);if(g.hit===null||g.full<.1)continue;n++;
    const S=E.Sim(G.balls,{a,v:150,sx:0,sy:0});while(S.first===null&&S.step());A.equal(S.first,g.hit);
    const o=S.b[g.hit];if(S.hits.length===1)A.ok(Math.abs(Math.atan2(o.vy,o.vx)-Math.atan2(g.oy,g.ox))<1e-3);
  }
  A.ok(n>15);
});
test('spin: top runs on, bottom comes back',()=>{
  const end=sy=>{const G=set({0:[60,30],1:[85,30]},{gone:E.COLS}),S=E.Sim(G.balls,{a:0,v:150,sx:0,sy});while(S.step()&&!(S.first&&S.b[0].x>0&&!S.b[0].m));return S.b[0].x};
  A.ok(end(-.9)<75);A.ok(end(.9)>90);
});
test('every computer level finishes frames, and better ones win',()=>{
  const wins=[0,0],r=rng(3);
  for(const [a,b,k] of [[0,2,4],[2,4,4]])for(let s=0;s<k;s++){
    let G=E.newFrame(6,s%2);while(G.winner===null&&G.n<500)G=E.play(G,E.choose(G,G.turn?b:a,r)).after;
    A.ok(G.winner!==null);wins[G.winner]++;
  }
  A.ok(wins[1]>=6,wins.join());
});
test('the guide agrees with the shot about where the cue ball goes',()=>{
  const G=set({0:[60,30],1:[90,31]},{gone:E.COLS});let n=0;
  for(let v=20;v<330;v+=10)for(const sy of [-.5,0,.5]){
    const shot={a:0,v,sx:0,sy},g=E.reach(G.balls,shot),S=E.Sim(G.balls,shot).run(),o=g.short||g.cue;
    A.equal(!!g.short,S.first===null);if(g.short||o.free){n++;A.ok(Math.hypot(o.x-S.b[0].x,o.y-S.b[0].y)<.01)}
  }
  A.ok(n>10);
});
test('the spin guide follows the cue ball, and side swings it the way the page says',()=>{
  const G=set({0:[60,30],1:[90,32]},{gone:E.COLS}),at=sy=>E.reach(G.balls,{a:0,v:130,sx:0,sy}).path.at(-1)[0];
  A.ok(at(.6)>at(0)&&at(0)>at(-.9));A.ok(at(-.9)<at(0)-40);
  const S=E.Sim(G.balls,{a:0,v:130,sx:0,sy:.6}),g=E.reach(G.balls,{a:0,v:130,sx:0,sy:.6});let near=0;
  while(S.step())if(S.first)near=Math.max(near,Math.min(...g.path.map(q=>Math.hypot(q[0]-S.b[0].x,q[1]-S.b[0].y))));A.ok(near<1.2);
  // Straight up the table into the top cushion (y grows to the right): right side comes off to the right.
  const T=set({0:[120,30]},{gone:E.COLS}),y=sx=>E.reach(T.balls,{a:0,v:130,sx,sy:0}).path.at(-1)[1];
  A.ok(y(.8)>31&&y(-.8)<29);
});
test('bottom spin brings the cue ball back, even with the starter cue, and a soft shot still gets there',()=>{
  const back=(v,sy)=>{const a=-.5,x=163.7,y=20.4,G=set({0:[x-Math.cos(a)*54.4,y-Math.sin(a)*54.4],1:[x,y]},{gone:E.COLS}),r=E.reach(G.balls,{a,v,sx:0,sy});
    return r.short?null:(r.cue.x-x)*Math.cos(a)+(r.cue.y-y)*Math.sin(a)+4.4};
  A.ok(back(127,-.55)<-15);A.ok(back(193,-.55)<-60);A.ok(back(127,-.27)>-15);A.ok(back(70,-.55)!==null);
});
test('a level between two others aims somewhere between them',()=>{
  const off=lv=>{const r=rng(4);let s=0;for(let i=0;i<400;i++)s+=Math.abs(E.wobble({a:0,v:100},lv,r).a);return s};
  let last=Infinity;for(let i=0;i<15;i++){const o=off(i*4/14);A.ok(o<last);last=o}
});

// ---- billiards. The player at the table is ball 0; the other cue ball is OTHER.
const OT=E.OTHER;
function bil(o={}){const G=E.newBilliards(50);G.hand=false;G.balls[0]={x:60,y:20,on:true};G.balls[1]={x:120,y:70,on:true};G.balls[OT]={x:90,y:80,on:true};return Object.assign(G,o)}
function stroke(G,touch,potted=[],railOut=false){const b=E.copy(G).balls;for(const i of potted)b[i].on=false;return E.judge(G,{nom:null},{b,first:touch[0]??null,touch,potted,railOut})}
test('billiards: cannons, pots and in-offs score, and add up',()=>{
  for(const [touch,pot,pts] of [[[1,OT],[],2],[[1],[1],3],[[OT],[OT],2],[[1],[0],3],[[OT],[0],2],[[1,OT],[1],5],[[OT,1],[0],4],[[1,OT],[0,1,OT],10]]){
    const a=stroke(bil(),touch,pot);A.equal(a.score[0],pts,touch+'|'+pot);A.equal(a.turn,0);A.equal(a.brk,pts);A.ok(a.balls[1].on);A.equal(a.hand,pot.includes(0));A.ok(a.balls[0].on);
    A.equal(a.balls[OT].on,!pot.includes(OT),'the other ball stays off until its turn');
  }
});
test('billiards: a turn that ends swaps the cue balls, and a potted one comes back in hand',()=>{
  const G=bil(),a=stroke(G,[1]);A.equal(a.turn,1);A.deepEqual(a.balls[0],G.balls[OT]);A.deepEqual(a.balls[OT],G.balls[0]);A.ok(!a.hand&&!a.putIn);
  const b=stroke(stroke(G,[OT],[OT]),[1]);A.equal(b.turn,1);A.ok(b.hand&&b.balls[0].on);
  const c=stroke(E.newBilliards(50),[1]);A.ok(c.hand&&c.balls[0].on&&c.balls[OT].on,'the second player starts in hand');
});
test('billiards: fouls give 2 and the choice of a reset',()=>{
  const a=stroke(bil(),[]);A.deepEqual(a.score,[0,2]);A.ok(a.putIn);A.equal(a.turn,1);
  const z=E.putBack(a);A.equal(z.turn,1);A.ok(z.hand&&!z.putIn);A.deepEqual([z.balls[1].x,z.balls[OT].x],[E.SPOT[21][0],100]);
  const h=bil({hand:true});h.balls[1]={x:20,y:20,on:true};A.ok(stroke(h,[1]).last.foul);A.ok(!stroke(h,[1],[],true).last.foul);A.ok(!stroke(h,[OT,1]).last.foul);
  A.deepEqual(E.ballsOn(h),[OT]);const f=stroke(h,[1],[0]);A.ok(!f.balls[OT].on);A.equal(f.score[0],0);
  const l=bil({haz:15});A.ok(stroke(l,[1],[1]).last.foul);A.equal(stroke(l,[1,OT],[1]).haz,0);
});
test('billiards: the red goes to the middle when potted twice running from its spot, and the target ends it',()=>{
  let G=stroke(bil(),[1],[1]);A.equal(G.balls[1].x,E.SPOT[21][0]);G=stroke(G,[1],[1]);A.equal(G.balls[1].x,100);G=stroke(G,[1],[1]);A.equal(G.balls[1].x,E.SPOT[21][0]);
  A.equal(stroke(bil({score:[48,3]}),[1,OT]).winner,0);A.equal(stroke(bil({score:[48,48]}),[]).winner,1);
  const s=E.newBilliards(50,0,true),m=stroke(Object.assign(s,{hand:false}),[OT],[OT]);A.ok(stroke(m,[1]).balls[OT].on);A.equal(stroke(m,[1]).turn,0);
});
test('billiards: the computer finishes games, and better players win',()=>{
  const r=rng(5);let w=0;for(let s=0;s<2;s++){let G=E.newBilliards(20,s%2);while(G.winner===null&&G.n<400){
    if(G.putIn&&E.wantsBack(G,1,r)){G=E.putBack(G);continue}G=E.play(G,E.choose(G,G.turn?2.5:0,r)).after;A.ok(G.balls[0].on&&G.balls[1].on);A.equal(G.balls.filter((o,i)=>o.on&&![0,1,OT].includes(i)).length,0)}
    A.ok(G.winner!==null);w+=G.winner}A.equal(w,2);
});

// ---- cricket. Player 0 bowls first here, so player 1 bats.
function cri(o={}){const G=E.newCricket(15,0);G.hand=G.opening=false;G.balls.forEach((b,i)=>{if(i>15)[b.x,b.y]=E.SPOT[i]});G.balls[0]={x:60,y:20,on:true};return Object.assign(G,o)}
const bat=(o={})=>cri({turn:1,phase:'bat',...o});
function ball1(G,first,potted=[],rails=[]){const b=E.copy(G).balls;for(const i of potted)b[i].on=false;return E.judge(G,{nom:null},{b,first,touch:[],potted,rails})}
test('cricket: the rack is a triangle from the pink spot with the colours inside the reds',()=>{
  const b=E.newCricket().balls;A.equal(b.filter(o=>o.on).length,22);A.deepEqual([b[1].x,b[1].y],E.SPOT[20]);
  const d=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);for(let i=1;i<22;i++)for(let j=1;j<i;j++)A.ok(d(b[i],b[j])>2*E.R);
  for(let c=16;c<22;c++)A.equal(b.filter((o,i)=>i&&i!==c&&d(o,b[c])<2*E.R+.2).length,6,'every colour is surrounded');
  for(let c=16;c<22;c++)A.ok(b[c].x>E.SPOT[20][0]+7&&b[c].x<Math.max(...b.slice(1).map(o=>o.x))-3);
});
test('cricket: the bowler pots reds for no points, the batter pots colours, which come back',()=>{
  let a=ball1(cri(),1,[1,2]);A.deepEqual([a.score,a.turn,a.phase,a.balls[1].on],[[0,0],0,'bowl',false]);A.deepEqual(E.ballsOn(a).length,13);
  a=ball1(cri(),1);A.deepEqual([a.turn,a.phase],[1,'bat']);A.deepEqual(E.ballsOn(a),[16,17,18,19,20,21]);
  a=ball1(bat(),21,[21]);A.deepEqual([a.score,a.turn,a.brk,a.balls[21].on],[[0,7],1,7,true]);
  a=ball1(bat(),18);A.deepEqual([a.turn,a.phase,a.take],[0,'bowl',false]);
});
test('cricket: fouls by the bowler give points, fouls by the batter cost a red',()=>{
  for(const [first,pot,pts] of [[null,[],4],[21,[],7],[17,[],4],[1,[20],6],[1,[0],4],[1,[1,0],4]]){const a=ball1(cri(),first,pot);A.deepEqual([a.score,a.turn,a.take,a.hand],[[0,pts],1,false,pot.includes(0)],first+'|'+pot);A.equal(a.balls[1].on,!pot.includes(1))}
  for(const [first,pot] of [[null,[]],[1,[]],[21,[3]],[21,[21,0]]]){const a=ball1(bat(),first,pot);A.deepEqual([a.score,a.turn,a.take],[[0,0],0,true]);A.equal(a.balls[3].on,!pot.includes(3));A.ok(a.balls[21].on);
    A.equal(E.takeRed(a,20),a,'only a red');const z=E.takeRed(a,5);A.deepEqual([z.take,z.turn,z.balls[5].on],[false,0,false])}
  const o=cri({opening:true});A.ok(ball1(o,1,[],[1]).last.foul);A.ok(!ball1(o,1,[],[1,2]).last.foul);A.ok(!ball1(o,1,[4],[2]).last.foul);
});
test('cricket: the innings ends with the last red, they swap, and most points wins',()=>{
  const one=o=>{o.balls.forEach((b,i)=>{if(i>1&&i<16)b.on=false});return o};
  let a=ball1(one(cri({score:[0,30]})),1,[1]);A.deepEqual([a.inns,a.bat,a.turn,a.phase,a.opening,a.hand,a.winner,a.score],[2,0,1,'bowl',true,true,null,[0,30]]);A.equal(E.redsLeft(a),15);
  a=E.takeRed(ball1(one(bat()),null),1);A.deepEqual([a.inns,a.bat,a.turn,a.last.over],[2,0,1,true]);
  const two=s=>one(cri({inns:2,bat:0,turn:1,score:s}));
  A.equal(ball1(two([20,30]),1,[1]).winner,1);A.equal(ball1(two([30,30]),1,[1]).winner,-1);A.equal(ball1(two([28,30]),20).winner,0);
  A.equal(ball1(Object.assign(two([28,30]),{turn:0,phase:'bat'}),17,[17]).winner,0);
});
test('cricket: the computer finishes games and can make the break',()=>{
  const r=rng(9);let f=0;for(let i=0;i<8;i++)if(E.play(E.newCricket(),E.choose(E.newCricket(),3,r)).after.last.foul)f++;A.ok(f<=1);
  let G=E.newCricket(9,1);while(G.winner===null&&G.n<700){G=G.take?E.takeRed(G,E.chooseRed(G,2)):E.play(G,E.choose(G,3,r)).after;A.equal(G.phase,G.turn===G.bat?'bat':'bowl');A.ok(G.balls[0].on&&G.balls.slice(16).every(o=>o.on))}
  A.ok(G.winner!==null);
});
test('cricket: shorter matches take reds from the back, in both innings',()=>{
  const full=E.newCricket().balls;for(const n of [5,9,15]){const G=E.newCricket(n),b=G.balls;A.equal(E.redsLeft(G),n);A.ok(b.slice(16).every(o=>o.on));A.deepEqual([b[1].x,b[1].y],E.SPOT[20]);
    const back=Math.max(...b.filter((o,i)=>i&&i<16&&o.on).map(o=>o.x));A.ok(full.every((o,i)=>!i||i>15||b[i].on||o.x>=back-.01));
    G.balls.forEach((o,i)=>{if(i>1&&i<16)o.on=false});G.opening=false;const a=ball1(G,1,[1]);A.equal(a.inns,2);A.equal(E.redsLeft(a),n)}
  const old=E.newCricket();delete old.reds;old.opening=false;old.balls.forEach((o,i)=>{if(i>1&&i<16)o.on=false});A.equal(E.redsLeft(ball1(old,1,[1])),15,'a match saved before this');
});
test('billiards: the best player is steadier than at snooker, and makes breaks',()=>{
  const r=rng(3);let G=E.newBilliards(1000),v=0;const shot=E.choose(G,4,r);A.ok(E.play(G,shot).after);
  for(let i=0;i<14;i++){G=E.play(G,E.choose(G,4,r)).after;if(G.last.pts&&!G.last.foul)v++}A.ok(v>=9,'scored with '+v+' of 14');
});
test('playing styles show: hard and soft hitters, spin and safety',()=>{
  const at=(z,mk,lv,n)=>{const r=rng(11);let v=0,sp=0;for(let i=0;i<n;i++){let G=mk();for(let k=0;k<3&&G.winner===null;k++){const s=E.choose(G,lv,r,z);v+=s.v;sp+=Math.abs(s.sy);G=E.play(G,s).after;if(G.take)G=E.takeRed(G,E.chooseRed(G,lv))}}return[v/n/3,sp/n/3]};
  for(const mk of [()=>E.newFrame(6),()=>E.newBilliards(50)]){const n=5,hard=at({pace:1},mk,1,n),soft=at({pace:-1},mk,1,n),spin=at({spin:1},mk,2,n),none=at({spin:-1},mk,2,n);
    A.ok(hard[0]>soft[0]*1.2,hard[0]+' '+soft[0]);A.ok(spin[1]>.4&&none[1]<.05,spin[1]+' '+none[1])}
});
test('match stats: pots, long pots and safeties are told apart',()=>{
  const line=(x,y,px,py,cx)=>{const a=Math.atan2(py-y,px-x),gx=x-Math.cos(a)*2*E.R,gy=y-Math.sin(a)*2*E.R;return{gx,gy,a,cy:gy-(gx-cx)*Math.tan(a)}};
  const P=E.POCKETS.find(p=>p.ax>150&&p.ay<20),shot=(cx,off,v,o={})=>{const q=line(170,25,P.ax,P.ay,cx),G=set({0:[cx,q.cy],1:[170,25],2:[60,90]},o);[BLUE,PINK,BLACK,18,17,16].forEach((c,i)=>{G.balls[c]={x:20+i*6,y:95,on:true}});return{G,A:E.play(G,{a:q.a+off,v,sx:0,sy:0,nom:null}).after}};
  let r=shot(140,0,120).A;A.equal(r.last.pts,1);A.deepEqual([r.tally[0].tries,r.tally[0].made,r.tally[0].longs,r.tally[0].safes],[1,1,undefined,undefined]);
  r=shot(140,.0095,120).A;A.equal(r.last.pts,0);A.deepEqual([r.tally[0].tries,r.tally[0].made],[1,undefined],'a near miss is a try');
  r=shot(140,0,35).A;A.equal(r.tally[0].tries,undefined,'too soft to get there');A.equal(r.safe,0);
  const far=set({0:[50,25],1:[160,25],2:[60,90]});A.equal(E.play(far,{a:0,v:150,sx:0,sy:0,nom:null,pot:true}).after.tally[0].longs,1);A.equal(E.play(far,{a:0,v:150,sx:0,sy:0,nom:null,pot:false}).after.safe,0);
});
test('match stats: a safety works if the next shot does not score',()=>{
  const G=E.newFrame(6);G.hand=false;G.safe=1;const miss=E.play(G,{a:Math.PI,v:60,sx:0,sy:0,nom:null,pot:false}).after;A.deepEqual([miss.tally[1].safes,miss.tally[1].safeOk],[1,1]);A.equal(miss.tally[0].safes,1,'a foul is a failed safety');A.equal(miss.tally[0].safeOk,undefined);A.equal(miss.safe,null);
  const r=rng(4);let F=E.newFrame(6);while(F.winner===null&&F.n<300)F=E.play(F,E.choose(F,3,r)).after;
  for(const t of F.tally){const z=k=>t[k]||0;A.equal(z('made'),t.good);A.ok(z('tries')>=z('made')&&z('longs')<=z('tries')&&z('longOk')<=z('longs')&&z('safeOk')<=z('safes'));A.ok(t.shots-z('tries')-z('safes')<=1)}
});
test('matches over several frames: first past half wins, breaks alternate, stats add up',()=>{
  const one=E.newFrame(6);one.winner=0;A.ok(E.matchOver(one));A.deepEqual(E.totals(one).score,one.score);
  let G=Object.assign(E.newFrame(6,1),{match:E.newMatch(5,1)}),pts=[0,0],breaks=[];
  for(const w of [0,1,0]){breaks.push(G.turn);G.score=w?[10,40]:[50,20];G.hi=w?[5,33]:[21,8];G.tally[0].balls=4;G.tally[0].tries=5;pts=pts.map((p,i)=>p+G.score[i]);G.winner=w;A.ok(!E.matchOver(G));const N=E.nextFrame(G);A.equal(N.winner,null);A.equal(E.redsLeft(N),6);G=N}
  A.deepEqual(breaks,[1,0,1]);A.deepEqual([G.match.frame,G.turn,E.framesWon(G),G.match.best],[4,0,[2,1],5]);
  let t=E.totals(G);A.deepEqual([t.score,t.hi,t.tally[0].balls,t.tally[0].tries],[pts,[21,33],12,15]);
  const s=E.play(G,{a:Math.PI,v:60,sx:0,sy:0,nom:null}).after;A.deepEqual(s.match,G.match,'kept through a shot');
  G.winner=0;A.ok(E.matchOver(G));A.deepEqual(E.framesWon(G),[3,1]);
});
