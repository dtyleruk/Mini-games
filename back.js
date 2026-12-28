// Adds a slim "All games" link to the top of a game page. Each game loads it with <script src="../back.js" defer>.
// It also notes when the game was opened, so the home page can sort by recently played.
// And it runs the folding sections: <details class="mg-fold"><summary>How to play</summary>...</details>. Add data-first to
// have one open the first time someone visits the game. After that it starts folded.
(function(){
  var a=document.createElement('a');
  a.href='../';a.className='mg-back';a.textContent='← All games';
  var s=document.createElement('style');
  s.textContent='.mg-back{display:block;flex:0 0 100%;width:100%;box-sizing:border-box;padding:6px 14px;'+
    'font:600 14px/20px system-ui,-apple-system,sans-serif;color:#fff;background:#111c;text-decoration:none;position:relative;z-index:1000}'+
    '.mg-back:hover,.mg-back:focus-visible{background:#000;text-decoration:underline}'+
    '.mg-fold>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;cursor:pointer;list-style:none;font-weight:700;text-align:start}'+
    '.mg-fold>summary::-webkit-details-marker{display:none}.mg-fold>summary>*{margin:0}'+
    '.mg-fold>summary::after{content:"";flex:none;width:9px;height:9px;margin:-5px 5px 0 0;border:solid currentColor;border-width:0 3px 3px 0;transform:rotate(45deg)}'+
    '.mg-fold[open]>summary::after{margin-top:5px;transform:rotate(225deg)}'+
    '.mg-fold>summary:focus-visible{outline:3px solid currentColor;outline-offset:2px;border-radius:6px}';
  document.head.appendChild(s);
  if(getComputedStyle(document.body).display.indexOf('flex')>=0)document.body.style.flexWrap='wrap';
  document.body.insertBefore(a,document.body.firstChild);
  // Games listen for Space and Enter on the window, so keep those keys for the heading while it has the focus, and let go of
  // the focus after a click or tap so the next Space goes to the game.
  var head=function(e){return e.target.closest&&e.target.closest('.mg-fold>summary')};
  document.addEventListener('keydown',function(e){if((e.key===' '||e.key==='Enter')&&head(e))e.stopPropagation()});
  document.addEventListener('click',function(e){var h=head(e);if(h&&e.detail)h.blur()});
  var been=false;
  try{
    var game=location.pathname.replace(/\/(index\.html)?$/,'').split('/').pop(),played=JSON.parse(localStorage.getItem('mg-played'))||{};
    been=!!played[game];played[game]=Date.now();localStorage.setItem('mg-played',JSON.stringify(played));
  }catch(e){}
  if(!been)document.querySelectorAll('.mg-fold[data-first]').forEach(function(d){d.open=true});
})();
