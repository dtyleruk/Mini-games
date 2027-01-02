// Checks the rules in the "engine" script of index.html and the word list. Run with: node --test spelling-bees/tests.js
const {test}=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const E=new Function(read('index.html').match(/<script id="engine">([\s\S]*?)<\/script>/)[1]+
  ';return{newGame,play,swap,think,place,reach,why,count,parseWords,GRIDS,LEVELS,LETTER,EMPTY}')();
Object.assign(E,E.GRIDS[2]); // the two-hive board, unless a test says otherwise
const W=E.parseWords(new Function(read('words.js')+';return SB_WORDS')());
const rng=n=>()=>{n=(n*1103515245+12345)&0x7fffffff;return n/0x7fffffff};
// A bare board: rows of [column, y, what], where what is 0, 1 or a letter.
const board=(tiles,o)=>{const s=E.newGame(1);s.own.fill(E.EMPTY);s.let.fill('');s.queen=[null,null];
  for(const [c,y,w] of tiles){const i=E.at(c,y);assert(i>=0);s.own[i]=typeof w==='string'?E.LETTER:w;if(typeof w==='string')s.let[i]=w}return Object.assign(s,o)};
const ids=(...p)=>p.map(x=>E.at(...x));
const sorted=a=>[...a].sort((x,y)=>x-y);

test('the comb has 45 tiles, and being neighbours works both ways',()=>{
  assert.equal(E.POS.length,45);
  E.NEAR.forEach((n,i)=>n.forEach(j=>assert(E.NEAR[j].includes(i))));
  E.HOME.forEach(h=>assert.equal(E.NEAR[h].length,6));
});
test('both hives start the same size, with the same number of letters around them',()=>{
  for(let n=0;n<200;n++){const s=E.newGame(n*7919);
    assert.equal(E.count(s,0),7);assert.equal(E.count(s,1),7);
    s.own.forEach((o,i)=>{const [c,y]=E.POS[i],j=E.at(6-c,6-y),flip={0:1,1:0};assert.equal(s.own[j],flip[o]??o)});
    s.own.forEach((o,i)=>assert.equal(o===E.LETTER,/^[A-Z]$/.test(s.let[i])))}
});
test('letters joined to your colour are won, also through each other; the rest are not',()=>{
  const s=board([[1,0,0],[1,1,'C'],[1,2,'A'],[1,4,'T'],[5,5,1]]);
  const r=E.reach(s,ids([1,2],[1,1],[1,4]));
  assert.deepEqual(sorted(r.got),sorted(ids([1,1],[1,2])));
  const p=E.play(s,ids([1,1],[1,2],[1,4]));
  assert.equal(p.word,'CAT');assert.equal(E.count(s,0),3);
  assert.equal(s.own[E.at(1,4)],E.LETTER);assert.deepEqual(p.fresh,ids([1,4]));
});
test('rival tiles beside the ones you win turn into letters, and the next layer appears',()=>{
  const s=board([[1,0,0],[1,1,'C'],[1,2,'A'],[1,3,'T'],[1,4,1],[1,5,1],[2,4.5,1]]);
  const r=E.play(s,ids([1,1],[1,2],[1,3]));
  assert.deepEqual(r.hit,ids([1,4]));assert.equal(s.own[E.at(1,4)],E.LETTER);assert.equal(E.count(s,1),2);
  for(let i=0;i<45;i++)if(s.own[i]===E.EMPTY)assert(!E.NEAR[i].some(j=>s.own[j]===0||s.own[j]===1));
  assert.equal(s.turn,1);assert.equal(s.winner,null);
});
test('a letter you use but do not win leaves the rival beside it alone',()=>{
  const s=board([[1,0,0],[1,1,'C'],[1,2,'A'],[5,4,'T'],[5,5,1]]);
  assert.deepEqual(E.play(s,ids([1,1],[1,2],[5,4])).hit,[]);assert.equal(E.count(s,1),1);
});
test('knocking out the queen gives one more turn, and she never comes back',()=>{
  const s=board([[1,0,0],[1,1,'C'],[1,2,'A'],[1,3,'T'],[1,4,1],[1,5,1],[1,6,1],[0,.5,'D'],[0,1.5,'O'],[2,1.5,'G']],{queen:[null,E.at(1,4)]});
  const r=E.play(s,ids([1,1],[1,2],[1,3]));
  assert(r.queen&&r.again);assert.equal(s.turn,0);assert.equal(s.queen[1],null);
  const q=E.play(s,ids([0,.5],[0,1.5],[2,1.5]));
  assert(!q.again);assert.equal(s.turn,1);assert.equal(s.queen[1],null);
  E.swap(s);assert.equal(s.turn,0);assert.equal(s.queen[1],null);
});
test('taking the last rival tile wins',()=>{
  const s=board([[1,0,0],[1,1,'C'],[1,2,'A'],[1,3,'T'],[1,4,1]],{queen:[null,E.at(1,4)]});
  E.play(s,ids([1,1],[1,2],[1,3]));assert.equal(s.winner,0);assert.equal(E.why(s,[]),'over');
});
test('bad words are turned down',()=>{
  const s=board([[1,0,0],[1,1,'C'],[1,2,'A'],[1,3,'T'],[5,5,1],[5,4,1]]),cat=ids([1,1],[1,2],[1,3]);
  assert.equal(E.why(s,cat,W.dict),'');
  assert.equal(E.why(s,[...cat].reverse(),new Set(['CAT'])),'word');
  assert.equal(E.why(s,cat.slice(0,2)),'short');
  assert.equal(E.why(s,[cat[0],cat[0],cat[1]]),'tiles');
  for(const bad of [[99,1,2],['a'],null,[E.at(1,0),...cat]])assert.equal(E.why(s,bad),'tiles');
  s.used.push('CAT');assert.equal(E.why(s,cat,W.dict),'used');
});
test('four turns in a row without a word ends the game, and a word resets the count',()=>{
  const s=E.newGame(3);for(let i=0;i<3;i++)E.swap(s);
  assert.equal(s.winner,null);
  E.play(s,E.think(s,E.LEVELS[0],W.list,rng(1)));assert.equal(s.skips,0);
  while(s.winner===null)E.swap(s);
  const d=E.count(s,0)-E.count(s,1);assert.equal(s.winner,Math.sign(d)===0?-1:d>0?0:1);
});
test('the same seed and the same words give the same game, as online play needs',()=>{
  const a=E.newGame(42,1),b=E.newGame(42,1),r=rng(9);
  for(let t=0;t<30&&a.winner===null;t++){const p=E.think(a,E.LEVELS[2],W.list,r);p?(E.play(a,p),E.play(b,JSON.parse(JSON.stringify(p)))):(E.swap(a),E.swap(b));assert.deepEqual(a,b)}
});
test('every board: neighbours work both ways, and every hive starts in an equally good place',()=>{
  for(const n of [2,3,4]){const g=E.GRIDS[n];
    assert.equal(g.HOME.length,n);assert.equal(g.size,{2:45,3:61,4:76}[n]);
    g.NEAR.forEach((l,i)=>l.forEach(j=>assert(g.NEAR[j].includes(i))));
    // how many tiles are 1, 2, 3... steps from each queen, and how far the other queens are
    const view=h=>[sorted(g.DIST[h]).join(),sorted(g.HOME.map(x=>g.DIST[h][x])).join()].join('|');
    g.HOME.forEach(h=>{assert.equal(g.NEAR[h].length,6);assert.equal(view(h),view(g.HOME[0]))});
    const s=E.newGame(5,n-1,n);for(let k=0;k<n;k++)assert.equal(E.count(s,k),7);assert.equal(s.turn,n-1)}
});
// Three hives on their own board: amber has a row down the middle column, and the others are put where a test needs them.
const three=(tiles,o)=>{const g=E.GRIDS[3],s=E.newGame(1,0,3);s.own.fill(E.EMPTY);s.let.fill('');s.queen=[null,null,null];
  for(const [c,y,w] of tiles){const i=g.at(c,y);assert(i>=0);s.own[i]=typeof w==='string'?E.LETTER:w;if(typeof w==='string')s.let[i]=w}return Object.assign(s,o)};
const ids3=(...p)=>p.map(x=>E.GRIDS[3].at(...x));
const cat3=ids3([4,1],[4,2],[4,3]),line=[[4,0,0],[4,1,'C'],[4,2,'A'],[4,3,'T']];
test('with three hives one word can knock back two of them, and turns go round',()=>{
  const s=three([...line,[3,2.5,1],[2,3,1],[5,2.5,2],[6,3,2]],{queen:[null,null,E.GRIDS[3].at(5,2.5)]});
  const p=E.play(s,cat3);assert.equal(p.hit.length,2);assert(p.again);assert.equal(s.turn,0);assert.equal(s.winner,null);
  E.swap(s);assert.equal(s.turn,1);E.swap(s);assert.equal(s.turn,2);E.swap(s);assert.equal(s.turn,0);
});
test('with three hives the game ends when one is wiped out, and the biggest wins, whoever did it',()=>{
  const small=[[3,2.5,1]],big=[[8,2],[8,3],[8,4],[8,5],[8,6]].map(x=>[...x,2]);
  let s=three([...line,...small,...big]);E.play(s,cat3);assert.equal(s.winner,2);
  s=three([...line,...small,...big.slice(0,3)]);E.play(s,cat3);assert.equal(s.winner,0);
  s=three([...line,...small,...big.slice(0,4)]);E.play(s,cat3);assert.equal(s.winner,0,'a tie goes to whoever finished it');
});
test('the computer never hands somebody else the win',()=>{
  const s=three([...line,[3,2.5,1],...[[8,2],[8,3],[8,4],[8,5],[8,6]].map(x=>[...x,2])]);
  assert.equal(E.think(s,E.LEVELS[3],[['CAT',1]]),null);
});
test('whole games of every size at every level: words are allowed, the board stays sound and somebody wins',()=>{
  for(let g=0;g<60;g++){const n=2+g%3,N=E.GRIDS[n],s=E.newGame(g*31+1,g%n,n),L=E.LEVELS[(g/3|0)%4],r=rng(g+1),gone=[];let t=0;
    for(;s.winner===null&&t<900;t++){
      const p=E.think(s,L,W.list,r);if(!p){E.swap(s);continue}
      assert.equal(E.why(s,p,W.dict),'');assert(p.length<=L.len);E.play(s,p);
      if(s.winner===null)s.queen.forEach((q,k)=>{assert(E.count(s,k));if(q===null)gone[k]=1;else{assert(!gone[k]);assert.equal(q,N.HOME[k]);assert.equal(s.own[q],k)}});
      s.own.forEach((o,i)=>{if(o===E.LETTER)assert(/^[A-Z]$/.test(s.let[i]));if(o===E.EMPTY)assert(!N.NEAR[i].some(j=>s.own[j]>=0&&s.own[j]<n))});
    }
    assert(s.winner!==null,'no winner in '+t);
    if(s.winner>=0)for(let k=0;k<n;k++)assert(E.count(s,k)<=E.count(s,s.winner))}
});
test('the word list takes British and American spellings',()=>{
  for(const w of ['COLOUR','COLOR','CENTRE','REALISE','HONEY','QUEEN','BEES','AUNTIE'])assert(W.dict.has(w),w);
  for(const w of ['XQZ','ETC','ABCDE',''])assert(!W.dict.has(w),w);
  assert(W.list.length>30000);
});
