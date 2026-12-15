// Adds a slim "All games" link to the top of a game page. Each game loads it with <script src="../back.js" defer>.
(function(){
  var a=document.createElement('a');
  a.href='../';a.className='mg-back';a.textContent='← All games';
  var s=document.createElement('style');
  s.textContent='.mg-back{display:block;flex:0 0 100%;width:100%;box-sizing:border-box;padding:6px 14px;'+
    'font:600 14px/20px system-ui,-apple-system,sans-serif;color:#fff;background:#111c;text-decoration:none;position:relative;z-index:1000}'+
    '.mg-back:hover,.mg-back:focus-visible{background:#000;text-decoration:underline}';
  document.head.appendChild(s);
  if(getComputedStyle(document.body).display.indexOf('flex')>=0)document.body.style.flexWrap='wrap';
  document.body.insertBefore(a,document.body.firstChild);
})();
