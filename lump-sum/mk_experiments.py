# Run from anywhere: python3 lump-sum/mk_experiments.py
# Builds two experimental copies of Lump Sum from lump-sum/index.html:
#   exp-footprint.html        big lumps take more room (2 spaces from £200, a 2x2 block from £1,000)
#   exp-footprint-scale.html  the same, plus customers' amounts grow with the bank
import sys
ROOT='/home/user/Mini-games/lump-sum/'
base=open(ROOT+'index.html').read()

def build(scale):
    s=base
    def rep(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(a[:100],s.count(a))
        s=s.replace(a,b)

    title='footprint + scaling' if scale else 'footprint'
    rep('<title>Lump Sum</title>','<title>Lump Sum (experiment: '+title+')</title>')
    rep('<header class="top"><div class="wrap"><h1>Lump <b>Sum</b></h1>',
        '<header class="top"><div class="wrap"><h1>Lump <b>Sum</b> <small style="font-size:12px;color:#f4c84a">experiment: '+title+'</small></h1>')
    rep("const store={get(k,d){try{const v=localStorage.getItem('ls-'+k)","const store={get(k,d){try{const v=localStorage.getItem('ls-"+('fps' if scale else 'fp')+"-'+k)")
    rep("set(k,v){try{localStorage.setItem('ls-'+k,","set(k,v){try{localStorage.setItem('ls-"+('fps' if scale else 'fp')+"-'+k,")
    rep("del(k){try{localStorage.removeItem('ls-'+k)","del(k){try{localStorage.removeItem('ls-"+('fps' if scale else 'fp')+"-'+k)")

    # ---------- engine: footprints ----------
    rep("const SIZES=[[3,2],[3,3],[4,3],[4,4],[5,4],[5,5]];","""// EXPERIMENT: big lumps take more room: from £200 a lump fills 2 spaces (side by side or stacked), from
// £1,000 a 2x2 block, from £2,000 3x2, from £4,000 3x3. A lump is stored at the top-left space of its block,
// with its shape (w, h). Lumps never move or turn by themselves: one grows outwards from where it sits,
// and if there's no room there it can't grow.
const FP=v=>v>=4000?[3,3]:v>=2000?[3,2]:v>=1000?[2,2]:v>=200?[2,1]:[1,1];
const fpSize=v=>{const [a,b]=FP(v);return a*b};
function owners(G){ // for each space, the index of the lump covering it, or -1
 const n=G.cells.length,rows=n/G.cols,o=Array(n).fill(-1);
 G.cells.forEach((c,i)=>{if(!c)return;const w=c.w||1,h=c.h||1,r=Math.floor(i/G.cols),cc=i%G.cols;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(r+y<rows&&cc+x<G.cols)o[(r+y)*G.cols+cc+x]=i});
 return o;
}
const firstFree=G=>owners(G).indexOf(-1);
const ownerOf=(G,i)=>{const o=owners(G)[i];return o<0?i:o}; // a space resolves to the lump covering it
// Where a lump worth v would go, treating the lumps in `ignore` as gone. Returns {t,w,h} or null.
//  opt.keep {t,w,h}: the block of a lump that's growing. The same size keeps it exactly; bigger must contain it.
//  otherwise the block must contain space `want` (opt.anywhere: or else the nearest free block, for a split's half).
//  opt.pref [w,h]: the shape to prefer (a lump being moved keeps its way round if it can).
function fitAt(G,v,want,ignore,opt){
 opt=opt||{};const [a,b]=FP(v),rows=G.cells.length/G.cols,o=owners(G),K0=opt.keep;
 if(K0&&(K0.w||1)*(K0.h||1)===a*b)return {t:K0.t,w:K0.w||1,h:K0.h||1};
 const shapes=a===b?[[a,b]]:[[a,b],[b,a]],free=j=>o[j]<0||ignore.includes(o[j]);
 const at=t=>[Math.floor(t/G.cols),t%G.cols];
 const [wr,wc]=at(K0?K0.t:want);let best=null;
 for(const [w,h] of shapes)for(let t=0;t<G.cells.length;t++){
  const [r,c]=at(t);if(r+h>rows||c+w>G.cols)continue;
  let ok=true;for(let y=0;y<h&&ok;y++)for(let x=0;x<w;x++)if(!free((r+y)*G.cols+c+x)){ok=false;break}
  if(!ok)continue;
  let inside;
  if(K0){const kw=K0.w||1,kh=K0.h||1;inside=wr>=r&&wc>=c&&wr+kh<=r+h&&wc+kw<=c+w}
  else inside=wr>=r&&wr<r+h&&wc>=c&&wc<c+w;
  if(!inside&&!opt.anywhere)continue;
  const pref=opt.pref||(K0?[K0.w||1,K0.h||1]:[2,1]),turned=(w>=h)!==(pref[0]>=pref[1])?.5:0;
  const d=(inside?0:1000)+Math.abs(r-wr)+Math.abs(c-wc)+turned;
  if(!best||d<best.d)best={t,w,h,d};
 }
 return best;
}
// What putting src (the counter's lump, or a vault lump) onto space dst would make, or null if it won't fit.
function vaultPlan(G,src,dst){
 dst=ownerOf(G,dst);if(src===dst)return null;
 const f=front(G),v=src==='counter'?f.amt:G.cells[src].v,merged=!!G.cells[dst],nv=merged?G.cells[dst].v+v:v;
 const ignore=[];if(merged)ignore.push(dst);if(typeof src==='number')ignore.push(src);
 const D=G.cells[dst],S=typeof src==='number'?G.cells[src]:null;
 const p=fitAt(G,nv,dst,ignore,merged?{keep:{t:dst,w:D.w||1,h:D.h||1}}:{pref:S?[S.w||1,S.h||1]:null});
 return p&&{t:p.t,w:p.w,h:p.h,nv,merged,dst};
}
function setLump(G,t,v,w,h){G.cells[t]=w*h>1?{v,w,h}:{v}}
const SIZES=[[3,2],[3,3],[4,3],[4,4],[5,4],[5,5]];""")
    rep("const E={K,","const E={K,FP,fpSize,owners,firstFree,ownerOf,fitAt,vaultPlan,")
    # canMove: vault destinations must fit
    rep(" if(src==='counter'){if(!f||paying(f))return false;return typeof dst==='number'||dst==='reserve'&&f.type==='int'}",
        " if(src==='counter'){if(!f||paying(f))return false;return typeof dst==='number'&&!!vaultPlan(G,src,dst)||dst==='reserve'&&f.type==='int'}")
    rep(" if(dst==='counter')return paying(f);\n return typeof dst==='number';",
        " if(dst==='counter')return paying(f);\n return typeof dst==='number'&&!!vaultPlan(G,src,dst);")
    # moveRest vault branch
    rep(""" const v=src==='counter'?f.amt:G.cells[src].v;
 const merged=!!G.cells[dst];
 if(merged)G.cells[dst].v+=v;else G.cells[dst]={v};""",""" const v=src==='counter'?f.amt:G.cells[src].v;
 const P=vaultPlan(G,src,dst);if(!P)return false;
 const merged=P.merged;
 if(typeof src==='number')G.cells[src]=null;if(merged)G.cells[P.dst]=null;
 setLump(G,P.t,P.nv,P.w,P.h);dst=P.t;""")
    rep(" }else{G.cells[src]=null;G.ev.push({k:merged?'merge':'move',dst,merged})}",
        " }else{G.ev.push({k:merged?'merge':'move',dst,merged})}")
    # split: shrink in place, then fit the other half
    rep("function canSplit(G,i){return working(G)&&G.splits>0&&!!G.cells[i]&&G.cells[i].v>=2&&(G.cells.indexOf(null)>=0||paying(front(G)))}",
        """function splitPlan(G,i){ // shrink lump i to its first half, then find room for the second
 const c=G.cells[i],v=c.v,a=Math.ceil(v/2),[w,h]=FP(a),keep=G.cells[i];
 setLump(G,i,a,w,h);const p=fitAt(G,v-a,i,[],{anywhere:true});G.cells[i]=keep;return {a,b:v-a,w,h,p};
}
function canSplit(G,i){return working(G)&&G.splits>0&&!!G.cells[i]&&G.cells[i].v>=2&&(!!splitPlan(G,i).p||paying(front(G)))}""")
    rep(""" const v=G.cells[i].v,a=Math.ceil(v/2),e=nearestEmpty(G,i);
 G.cells[i].v=a;G.splits--;
 if(e>=0){G.cells[e]={v:v-a};G.ev.push({k:'split',dst:e});return true}
 const f=front(G);G.tray.push({v:v-a,from:i});""",""" const S=splitPlan(G,i),v=G.cells[i].v,a=S.a;
 setLump(G,i,a,S.w,S.h);G.splits--;
 if(S.p){setLump(G,S.p.t,S.b,S.p.w,S.p.h);G.ev.push({k:'split',dst:S.p.t});return true}
 const f=front(G);G.tray.push({v:v-a,from:i});""")
    # take back: put lumps back where they fit
    rep("""  if(!G.cells[x.from])G.cells[x.from]={v:x.v};
  else{const e=G.cells.indexOf(null);if(e>=0)G.cells[e]={v:x.v};else G.cells[x.from].v+=x.v}""",
        """  const p=fitAt(G,x.v,x.from,[],{anywhere:true});
  if(p)setLump(G,p.t,x.v,p.w,p.h);
  else{const e=firstFree(G),o=ownerOf(G,x.from);if(e>=0)G.cells[e]={v:x.v};else G.cells[o].v+=x.v} // rare: squeezed""")

    # ---------- engine: scaling (experiment 2) ----------
    if scale:
        rep("const SIZES=[[3,2],","""// EXPERIMENT: customers grow with the bank. Deposits (and so withdrawals) are multiplied as the bank's
// worth (reserve plus vault, less what's owed) passes each step.
const SCALE=[[1500,5],[600,3],[200,2],[-1e9,1]];
const scaleOf=G=>SCALE.find(s=>profit(G)>=s[0])[1];
const SIZES=[[3,2],""")
        rep("  const amt=pick(G.R,amountPool(G.up.space));","  const amt=pick(G.R,amountPool(G.up.space))*scaleOf(G);")
        rep("const E={K,","const E={K,scaleOf,SCALE,")

    # ---------- UI ----------
    rep(".vrow{display:flex;",""".vault{--g:8px}.vault .cell.covered{background:transparent;box-shadow:none}
.cell.big{z-index:2}.cell.big>.lump{position:absolute;top:0;left:0;margin:4%;font-size:clamp(20px,4.6vw,30px)}
.vault{gap:var(--g)!important}@media(max-width:760px){.vault{--g:6px}}
.vrow{display:flex;""")
    rep("  const cell=document.createElement('div');cell.className='cell';cell.dataset.cell=i;",
        "  const cell=document.createElement('div');cell.className='cell';cell.dataset.cell=i;\n  if(own[i]>=0&&own[i]!==i)cell.classList.add('covered'); // part of a bigger lump's block")
    rep(" G.cells.forEach((c,i)=>{\n  const cell=document.createElement('div');"," const own=E.owners(G);\n G.cells.forEach((c,i)=>{\n  const cell=document.createElement('div');")
    rep("cell.appendChild(l);\n   const w=pl&&pl.byCell[i];",
        "cell.appendChild(l);\n   if((c.w||1)*(c.h||1)>1){cell.classList.add('big');const W=c.w||1,H=c.h||1;l.style.width='calc(('+W+' * var(--cs) + '+(W-1)+' * var(--g)) * .92)';l.style.height='calc(('+H+' * var(--cs) + '+(H-1)+' * var(--g)) * .92)'}\n   const w=pl&&pl.byCell[i];")
    rep("""  const e=G.cells.indexOf(null);
  if(e>=0)act('counter',e);""","""  const e=E.firstFree(G);
  if(e>=0&&E.canMove(G,'counter',e))act('counter',e);""")
    rep("(G.cells.indexOf(null)<0?' (vault full: it goes to the collector)':'')","(E.firstFree(G)<0?' (vault full: it goes to the collector)':'')")
    # a move that won't fit says why
    rep("if(d.moved){const t=dstAt(e.clientX,e.clientY);if(t==null||!act(d.src,t)){sel=null;render()}return}",
        "if(d.moved){const t=dstAt(e.clientX,e.clientY);if(t==null||!act(d.src,t)){if(typeof t==='number')noRoom(d.src,t);sel=null;render()}return}")
    rep("function lumpEl(v,opts){","""function noRoom(src,t){ // explain a vault move refused for lack of space
 const f=E.front(G),v=src==='counter'?(f&&f.amt):typeof src==='number'&&G.cells[src]?G.cells[src].v:null;if(v==null)return;
 const o=E.ownerOf(G,t),nv=G.cells[o]&&o!==src?G.cells[o].v+v:v,n=E.fpSize(nv);
 if(n>1)floatAt($('vault'),'No room: a '+money(nv)+' lump needs '+(n===4?'a 2×2 block':'2 spaces side by side'),'#c8323a');
}
function lumpEl(v,opts){""")
    rep("$('vault').addEventListener('click',e=>{\n if(swallowed()||e.target.closest('[data-src]'))return;const c=e.target.closest('[data-cell]');if(!c)return;\n const cur=selectable();if(cur!=null)act(cur,+c.dataset.cell);",
        "$('vault').addEventListener('click',e=>{\n if(swallowed()||e.target.closest('[data-src]'))return;const c=e.target.closest('[data-cell]');if(!c)return;\n const cur=selectable();if(cur!=null&&!act(cur,+c.dataset.cell))noRoom(cur,+c.dataset.cell);")
    # an incoming payment (deposit or interest) at the counter, and a dragged lump, show their real shape
    rep(".vrow{display:flex;",""".counter{--u:76px}@media(max-width:760px){.counter{--u:62px}}
.fpnote{font-size:12px;color:var(--muted);align-self:center}
.vrow{display:flex;""")
    rep("   const l=lumpEl(f.amt,{cls:(f.type==='int'?'int ':'')+(cur==='counter'?'sel':'')});l.dataset.src='counter';",
        "   const l=lumpEl(f.amt,{cls:(f.type==='int'?'int ':'')+(cur==='counter'?'sel ':'')});l.dataset.src='counter';{const [W,H]=E.FP(f.amt);if(W*H>1){l.style.width='calc('+W+' * var(--u) + '+(W-1)*8+'px)';l.style.height='calc('+H+' * var(--u) + '+(H-1)*8+'px)'}}")
    rep("g.classList.remove('sel','pop');g.classList.add('ghost');",
        "g.classList.remove('sel','pop');g.classList.add('ghost');g.style.width=g.style.height='';{const v=drag.src==='counter'?E.front(G).amt:typeof drag.src==='number'&&G.cells[drag.src]?G.cells[drag.src].v:0,[W,H]=E.FP(v);if(W*H>1){g.style.width=(W*60+(W-1)*6)+'px';g.style.height=(H*60+(H-1)*6)+'px'}}")
    # the "No room" message, short enough for a phone
    rep("if(n>1)floatAt($('vault'),'No room: a '+money(nv)+' lump needs '+(n===4?'a 2×2 block':'2 spaces side by side'),'#c8323a');",
        "if(n>1)floatAt($('vault'),'No room: '+money(nv)+' needs '+(n===4?'a 2×2 block':'2 spaces'),'#c8323a');")
    rep(" if(cur!=null&&cur!==d.src&&E.canMove(G,cur,d.src)&&typeof d.src==='number'){act(cur,d.src);return}",
        " if(cur!=null&&cur!==d.src&&typeof d.src==='number'){if(E.canMove(G,cur,d.src)){act(cur,d.src);return}if(cur==='counter'){noRoom(cur,d.src);return}}")
    # rates strip / help
    rep("  <li>Bigger lumps earn more interest each day","  <li><b>Experiment:</b> big lumps take more room. From £200 a lump fills 2 spaces, from £1,000 a 2×2 block, from £2,000 3×2 and from £4,000 3×3. Lumps grow outwards from where they sit and never move by themselves: if there's no room around a lump for it to grow, you can't merge into it."+(" Also, customers grow with your bank: as the bank's worth passes £200, £600 and £1,500, deposits are ×2, ×3 and ×5." if scale else "")+"</li>\n  <li>Bigger lumps earn more interest each day")
    if scale:
        rep("<span>Reputation</span>","<span>Reputation</span>") if "<span>Reputation</span>" in s else None
    return s

open(ROOT+'exp-footprint.html','w').write(build(False))
open(ROOT+'exp-footprint-scale.html','w').write(build(True))
print('ok')
