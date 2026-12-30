// Run with: node --test mastermind/tests.js
const {test}=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const m={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(m);
const {LEVELS,makeCode,allowed,score,result}=m.exports;
const [easy,classic,hard]=LEVELS;

test('scoring, including repeated colours',()=>{
  const is=(code,guess,hit,near)=>assert.deepEqual(score(code,guess),{hit,near},`${code} / ${guess}`);
  is([0,1,2,3],[0,1,2,3],4,0);
  is([0,1,2,3],[3,2,1,0],0,4);
  is([0,1,2,3],[4,4,5,5],0,0);
  is([0,0,1,1],[0,0,0,1],3,0);   // the third 0 earns nothing
  is([0,0,1,1],[1,1,0,0],0,4);
  is([0,1,2,3],[0,0,0,0],1,0);
  is([0,1,1,2],[1,0,3,1],0,3);
  is([5,1,1,2,7],[1,1,5,5,7],2,2);
});
test('scoring is the same either way round, never adds up to too much, and never gives 3 black 1 white',()=>{
  const all=[];for(let i=0;i<1296;i++)all.push([i%6,(i/6|0)%6,(i/36|0)%6,i/216|0]);
  for(let i=0;i<1296;i+=7)for(const g of all){
    const s=score(all[i],g);
    assert.deepEqual(s,score(g,all[i]));
    assert(s.hit>=0&&s.near>=0&&s.hit+s.near<=4&&!(s.hit===3&&s.near===1));
    assert.equal(s.hit===4,all[i].join()===g.join());
  }
});
test('codes follow the level',()=>{
  for(const L of LEVELS){
    const seen=new Set();let repeats=0;
    for(let i=0;i<3000;i++){const c=makeCode(L);assert(allowed(L,c));c.forEach(x=>seen.add(x));if(new Set(c).size<L.n)repeats++}
    assert.equal(seen.size,L.colours);assert.equal(repeats>0,L.repeats);
  }
  assert(!allowed(easy,[0,0,1,2]));assert(allowed(classic,[0,0,1,2]));
  assert(!allowed(classic,[0,1,2]));assert(!allowed(classic,[0,1,2,6]));assert(allowed(hard,[7,7,7,7,7]));
});
test('winning on the last guess is a win, and running out is a loss',()=>{
  const code=[0,1,2,3],bad=n=>Array(n).fill([4,4,4,4]);
  assert.equal(result(classic,code,[]),null);
  assert.equal(result(classic,code,bad(9)),null);
  assert.equal(result(classic,code,bad(10)),'lost');
  assert.equal(result(classic,code,[...bad(9),code]),'won');
});
