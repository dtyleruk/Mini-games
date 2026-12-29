// The online lobby every online game shares, on top of net.js: the online menu (your name, host, join with a code),
// the waiting room that lists who's in, ids for each player, people leaving, and "play again" once everyone is ready.
// The game keeps only its own rules and messages. Load net.js first, then this.
//
//   const lob = MGLobby.create({
//     game: 'cs', max: 4, nameKey: 'cs-name', defName: 'Player',
//     show(html)            put a lobby screen on the page (the game decides where and in what card)
//     onSession(s)          the session, or null when it ends. Keep it (the games call it O) to read s.role, s.me,
//                           s.players [{id, name, gone, ...}], s.ready, s.inGame. Ids are 'h0' (the host) to 'h<max-1>'.
//     onStart()             host: start the game. Call lob.begin() first, then send your own start message.
//     onAgain()             host: everyone still here is ready to go again (or the host chose Start now).
//     onMessage(m, id)      a game message: on the host, from player id; on a guest, from the host ('h0').
//     onLeave(id)           a player left mid-game (host and guests).
//     onReady()             who is ready changed: redraw your ready line (lob.readyHtml or lob.readyInfo).
//     onEnd(reason)         the online game ended ('left', 'lost' or 'alone'): stop timers. A card saying why follows.
//     onBack()              back to the game's own menu, after leaving or from the online menu.
//     hello()               extra fields about you for everyone, such as a colour or a car: {col:'#f00'}.
//     admit(p, hi, players) host: check a joining player's hello fields and put the ones to keep on p.
//     extra()               HTML for the game's own options in the online menu (handle their clicks yourself and
//                           call lob.menu() to redraw). note(n): HTML under the waiting room's list, for n people.
//     dot(p, i)             a colour for player p in the list. auto: start as soon as the room is full (for 1v1).
//     cap()                 how many players this room takes, when the host's options decide it (up to max).
//     room()                HTML for everyone in the waiting room, host and guests, such as the teams. Call lob.update()
//                           on the host after changing anything on a player, so that everyone's copy is redrawn.
//     auto and keepGoing can also be functions, for games where they depend on the host's options.
//     keepGoing: true       when everyone else leaves mid-game, keep playing (for games where the AI takes over).
//     text: {title, intro, host, join, back, thing, start(n), share}   the words to use ('Host a race', 'race'...)
//     cls: {h, p, btn, ghost, field, code, big, err, row, who, join, joinBtn}             the game's own CSS classes for each part
//   })
//   lob.menu(err)  lob.view()  lob.leave()  lob.begin()  lob.again(now)  lob.send(m, id)  lob.each(fn(id))
//   lob.rtt(id)  lob.update()  lob.here() (ids still in)  lob.player(id)  lob.readyInfo()  lob.readyHtml(label)  lob.invited
//   lob.field() and lob.joinBox(): the name box and the code box, for a game that lays out its own menu.
//
// Messages whose t starts with "_" are the lobby's own; games use any other t.
(function(){
  const esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  let styled=false;
  const style=()=>{
    if(styled)return;styled=true;
    const s=document.createElement('style');
    s.textContent='.mgl-who{list-style:none;margin:12px 0;padding:0;display:flex;flex-direction:column;gap:7px}'+
      '.mgl-who li{display:flex;align-items:center;gap:9px}.mgl-dot{width:12px;height:12px;border-radius:50%;flex:none}'+
      '.mgl-join{display:flex;gap:8px;align-items:center}.mgl-join input{flex:1;min-width:0}.mgl-join button{flex:none}'+
      '#lobName{margin-bottom:12px}.mgl-join{margin-bottom:12px}.mgl-code{font-size:46px;font-weight:800;letter-spacing:.28em;margin:4px 0 8px;padding-left:.28em}';
    document.head.appendChild(s);
  };

  function create(cfg){
    style();
    const max=cfg.max||2,def=cfg.defName||'Player',val=k=>typeof cfg[k]==='function'?cfg[k]():cfg[k];
    const cap=()=>Math.min(max,cfg.cap?cfg.cap():max),two=()=>cap()===2;
    const T=Object.assign({title:'Play friends online',host:'Host a game',join:"Or join a friend's game:",back:'Back',thing:'game',
      start:()=>'Start',share:'Play with me.',intro:''},cfg.text);
    const C=Object.assign({h:'h2',p:'',btn:'',ghost:'',field:'',code:'',big:'mgl-code',err:'err',row:'',who:'',join:'',joinBtn:null},cfg.cls);
    const ids=Array.from({length:max},(_,i)=>'h'+i);
    let name='',code=MGNet.codeFromURL()||'',s=null;
    try{name=localStorage.getItem(cfg.nameKey)||''}catch(e){}
    const set=v=>{s=v;cfg.onSession&&cfg.onSession(v)};
    const call=(k,...a)=>cfg[k]&&cfg[k](...a);

    const H=t=>`<${C.h}>${t}</${C.h}>`,P=h=>`<p${C.p?` class="${C.p}"`:''}>${h}</p>`;
    const B=(k,l,ghost)=>`<button class="${ghost?C.ghost:C.btn}" data-lob="${k}">${l}</button>`;
    const row=h=>`<div class="${C.row}">${h}</div>`;
    const field=()=>`<input class="${C.field}" id="lobName" maxlength="14" placeholder="Your name" value="${esc(name)}" autocomplete="nickname">`;
    const joinBox=()=>`<div class="mgl-join ${C.join}"><input class="${C.code}" id="lobCode" maxlength="4" placeholder="CODE" value="${esc(code)}" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="${C.joinBtn??C.btn}" data-lob="join">Join</button></div>`;
    const player=id=>s&&s.players.find(p=>p.id===id);
    const here=()=>s?s.players.filter(p=>!p.gone).map(p=>p.id):[];
    const nameOf=id=>{const p=player(id);return p?p.name:''};
    const who=()=>`<ul class="mgl-who ${C.who}">`+s.players.map((p,i)=>`<li>${cfg.dot?`<span class="mgl-dot" style="background:${cfg.dot(p,i)}"></span>`:''}<span>${esc(p.name)}${p.id===s.me?' (you)':''}${p.id==='h0'?' · host':''}${p.gone?' (left)':''}</span></li>`).join('')+'</ul>';

    function menu(err){
      cfg.show(H(T.title)+(T.intro?P(T.intro):'')+field()+(cfg.extra?cfg.extra():'')+(err?`<p class="${C.err}">${esc(err)}</p>`:'')+
        row(B('host',T.host))+P(T.join)+joinBox()+(T.back?row(B('back',T.back,1)):''));
    }
    // The waiting room, for the host and for guests.
    function view(){
      if(!s)return;
      if(s.role==='guest'){
        const h=player('h0');
        return cfg.show(H(h?esc(h.name)+'’s '+T.thing:'Joined')+P('You’re in. Waiting for the host to start…')+who()+(val('room')||'')+row(B('leave','Leave',1)));
      }
      if(!s.code)return cfg.show(H('Hosting')+P('Getting a code…')+row(B('leave','Cancel',1)));
      const n=s.players.length,go=n>1&&!val('auto');
      cfg.show(H('Your code')+`<div class="${C.big}">${s.code}</div>`+
        P((two()?'Your friend picks ':'Friends pick ')+T.title+' and '+(two()?'joins':'join')+' with this code, or '+(two()?'opens':'open')+' the invite link.'+(two()?'':' Up to '+cap()+' players.'))+
        row(B('share','Share invite link',1))+`<p${C.p?` class="${C.p}"`:''} id="lobMsg" style="margin:0"></p>`+(two()?'':who())+(val('room')||'')+(cfg.note?cfg.note(n):'')+
        (go?'':P(two()?'Waiting for your friend…':'Waiting for friends to join…'))+row((go?B('start',T.start(n)):'')+B('leave',n>1?'Leave':'Cancel',1)));
    }
    function go(role){
      const nm=(name.trim()||def).slice(0,14),c=MGNet.clean(code);
      if(role==='guest'&&c.length!==4)return menu('Type the four-letter code your friend sees.');
      try{localStorage.setItem(cfg.nameKey,name)}catch(e){}
      MGNet.clearURL();
      const me={role,name:nm,me:role==='host'?'h0':null,players:[],pid:new Map(),room:null,ready:{},inGame:false,code:null,link:null};
      if(role==='host')me.players.push(Object.assign({},call('hello'),{id:'h0',name:nm}));
      set(me);
      const h={onMessage:(m,from)=>s===me&&recv(m,from),onClose:r=>s===me&&gone(r)};
      if(role==='host'){
        h.max=cap();h.onCode=(c,link)=>{if(s!==me)return;me.code=c;me.link=link;view()};h.onLeave=pid=>s===me&&drop(pid);view();
      }else{
        cfg.show(H('Joining')+P('Connecting to '+T.thing+' '+c+'…')+row(B('leave','Cancel',1)));
        h.onOpen=r=>{if(s===me){me.room=r;r.send(Object.assign({},call('hello'),{t:'_hi',name:nm}))}};
      }
      (role==='host'?MGNet.host(cfg.game,h):MGNet.join(cfg.game,c,h)).then(r=>{if(s===me)me.room=r;else r.close()},e=>{if(s===me){set(null);menu(e.message)}});
    }
    const pidOf=id=>{for(const [p,h] of s.pid)if(h===id)return p};
    function send(m,id){if(!s||!s.room)return;if(s.role==='host'&&id!==undefined){const p=pidOf(id);if(p!==undefined)s.room.send(m,p)}else s.room.send(m)}
    const sendLobby=()=>send({t:'_lobby',players:s.players,inGame:s.inGame});
    function recv(m,from){
      if(!m||typeof m.t!=='string')return;
      if(s.role==='host'){
        if(m.t==='_hi'){
          if(s.inGame||s.pid.has(from))return;
          const used=s.players.map(p=>p.id),id=ids.find(x=>!used.includes(x));if(!id)return;
          const p={id,name:String(m.name||def).slice(0,14)};call('admit',p,m,s.players);
          s.pid.set(from,id);s.players.push(p);send({t:'_you',me:id},id);sendLobby();view();
          if(val('auto')&&s.players.length>=cap())call('onStart');
          return;
        }
        const id=s.pid.get(from);if(!id)return;
        if(m.t==='_again')return again(id);
        if(m.t[0]!=='_')call('onMessage',m,id);
        return;
      }
      if(m.t==='_you'){s.me=m.me;return}
      if(m.t==='_lobby'){s.players=m.players;if(m.inGame)s.ready={};s.inGame=!!m.inGame;if(!s.inGame)view();return}
      if(m.t==='_left'){const p=player(m.id);if(p)p.gone=true;delete s.ready[m.id];return call('onLeave',m.id)}
      if(m.t==='_ready'){s.ready=Object.fromEntries(m.ids.map(i=>[i,1]));return call('onReady')}
      if(m.t[0]!=='_')call('onMessage',m,'h0');
    }
    function drop(pid){
      const id=s.pid.get(pid);if(!id)return;s.pid.delete(pid);delete s.ready[id];
      if(!s.inGame){s.players=s.players.filter(p=>p.id!==id);sendLobby();return view()}
      const p=player(id);if(p)p.gone=true;
      send({t:'_left',id});
      if(!val('keepGoing')&&here().length<2)return gone('alone',p&&p.name);
      call('onLeave',id);
      if(Object.keys(s.ready).length&&here().every(i=>s.ready[i]))call('onAgain');
    }
    function gone(r,who){
      const h=player('h0'),room=s.room,s2=two();set(null);if(room)room.close();
      call('onEnd',r);
      const why=r==='alone'?(s2&&who?esc(who)+' left.':'Everyone else left the '+T.thing+'.'):r==='lost'?'The connection dropped.':
        esc(h?h.name:'The host')+' left, so the '+T.thing+' has ended.';
      cfg.show(H(T.thing[0].toUpperCase()+T.thing.slice(1)+' over')+P(why)+row(B('back','Back')));
    }
    function leave(){if(s){const r=s.room;set(null);r&&r.close()}call('onBack')}
    // Host: the game starts. Anyone who left is dropped from the list and no one else can join until the next lobby.
    function begin(){s.players=s.players.filter(p=>!p.gone);s.ready={};s.inGame=true;s.room.lock(true);sendLobby()}
    function again(id,now){
      s.ready[id]=1;
      if(s.role==='guest'){if(id===s.me)send({t:'_again'});return call('onReady')}
      send({t:'_ready',ids:Object.keys(s.ready)});
      if(now||here().every(i=>s.ready[i]))return call('onAgain');
      call('onReady');
    }
    function readyInfo(){
      const h=here(),wait=h.filter(i=>!s.ready[i]),mine=!!s.ready[s.me];
      return {mine,waiting:wait.map(nameOf),ready:h.filter(i=>s.ready[i]).map(nameOf),alone:h.length<2,force:s.role==='host'&&mine&&wait.length>0};
    }
    function readyHtml(label){
      const r=readyInfo();
      if(!r.mine)return B('again',label,0)+(r.ready.length?P('Ready: '+r.ready.map(esc).join(', ')):'');
      return P(r.alone?'Everyone else has left.':'Waiting for '+r.waiting.map(esc).join(', ')+'…')+(r.force?B('now','Start now',1):'');
    }

    document.addEventListener('click',e=>{
      const b=e.target.closest&&e.target.closest('[data-lob]');if(!b)return;
      const k=b.dataset.lob;
      if(k==='host')return go('host');
      if(k==='join')return go('guest');
      if(k==='back'||k==='leave')return leave();
      if(k==='start')return s&&s.role==='host'&&!s.inGame&&s.players.length>1&&call('onStart');
      if(k==='again')return s&&again(s.me);
      if(k==='now')return s&&again(s.me,true);
      if(k==='share'&&s&&s.link)return MGNet.share(s.link,T.share+' Code: '+s.code).then(r=>{const m=document.getElementById('lobMsg');if(m&&r==='copied')m.textContent='Link copied.'});
    });
    document.addEventListener('input',e=>{
      if(e.target.id==='lobName')name=e.target.value;
      if(e.target.id==='lobCode')code=e.target.value=MGNet.clean(e.target.value).slice(0,4);
    });
    document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='lobCode')go('guest')});

    return {menu,view,leave,begin,send,update:()=>{if(s&&s.role==='host'&&!s.inGame){sendLobby();view()}},player,here,readyInfo,readyHtml,field,joinBox,esc,
      again:now=>s&&again(s.me,now),
      each:fn=>{if(s)for(const id of [...s.pid.values()])fn(id)},
      rtt:id=>s&&s.room?(s.role==='host'?s.room.rttOf(pidOf(id)):s.room.rtt):150,
      invited:!!code,
      get session(){return s}};
  }
  window.MGLobby={create};
})();
