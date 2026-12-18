// Online play for two browsers, peer to peer, with a short room code. Any game can use it.
// A game loads it with <script src="../net.js"></script>. PeerJS (lib/peerjs.min.js) is loaded only when a room opens,
// so solo play costs nothing. The public PeerJS server only introduces the two browsers; after that, messages go
// straight between them (or through PeerJS's relay on networks that block direct connections).
//
//   MGNet.host('cs', {onOpen, onMessage, onClose, onCode})  -> Promise<room>   onCode(code, link) fires once a code is ready
//   MGNet.join('cs', 'BXQT', {onOpen, onMessage, onClose})  -> Promise<room>
//   room.send(obj)  room.close()  room.rtt (ms, round trip)  room.role ('host' | 'guest')  room.code  room.link
//   MGNet.codeFromURL()  the code in ?join=CODE, if the page was opened from an invite link
//   MGNet.share(link, text)  opens the share sheet, or copies the link; resolves to 'shared', 'copied' or 'failed'
//
// onOpen(room) runs when the other player connects. onClose(reason) runs once, with 'left' (they closed the game or the
// connection dropped), 'lost' (no reply for a while), 'full' (the room already has two players) or 'closed' (you closed it).
// Messages are plain JSON objects. Keys starting with "__" are used here for the clock and must not be used by games.
(function(){
  const ABC='BCDFGHJKLMNPQRSTVWXZ',BASE=(document.currentScript&&document.currentScript.src||location.href).replace(/[^/]*$/,'');
  const PREFIX='mg-minigames-';
  let lib=null;
  const loadLib=()=>lib||(lib=new Promise((ok,no)=>{
    if(window.Peer)return ok();
    const s=document.createElement('script');s.src=BASE+'lib/peerjs.min.js';s.onload=()=>ok();s.onerror=()=>{lib=null;no(new Error('Could not load the online library.'))};
    document.head.appendChild(s);
  }));
  const newCode=()=>Array.from({length:4},()=>ABC[Math.floor(Math.random()*ABC.length)]).join('');
  const clean=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const peerOpts=()=>Object.assign({debug:0},window.MGNET_OPTS||{});
  const inviteLink=code=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('join',code);return u.toString()};

  function makeRoom(role,code,peer,h){
    let conn=null,ended=false,ping=null,lastHeard=0,samples=0;
    const room={role,code,link:inviteLink(code),rtt:150,connected:false,
      send(m){if(conn&&conn.open)try{conn.send(m)}catch(e){}},
      close(){finish('closed')}};
    function finish(reason){
      if(ended)return;ended=true;room.connected=false;clearInterval(ping);
      try{conn&&conn.close()}catch(e){}
      setTimeout(()=>{try{peer.destroy()}catch(e){}},200);
      h.onClose&&h.onClose(reason);
    }
    function attach(c){
      conn=c;
      c.on('data',m=>{
        lastHeard=performance.now();
        if(!m||typeof m!=='object')return;
        if(m.__ping!==undefined)return room.send({__pong:m.__ping});
        if(m.__pong!==undefined){const r=performance.now()-m.__pong;room.rtt=samples++?room.rtt*.6+r*.4:r;return}
        if(m.__full)return finish('full');
        h.onMessage&&h.onMessage(m);
      });
      c.on('close',()=>finish('left'));
      c.on('error',()=>finish('left'));
      const opened=()=>{
        room.connected=true;lastHeard=performance.now();
        ping=setInterval(()=>{
          if(performance.now()-lastHeard>9000)return finish('lost');
          room.send({__ping:performance.now()});
        },1500);
        room.send({__ping:performance.now()});
        h.onOpen&&h.onOpen(room);
      };
      c.open?opened():c.on('open',opened);
    }
    room._attach=attach;room._finish=finish;room._busy=()=>!!conn;
    // If the tab closes, tell the other side straight away rather than waiting for the timeout.
    addEventListener('pagehide',()=>finish('closed'));
    return room;
  }

  function host(game,h={}){
    return loadLib().then(()=>new Promise((ok,no)=>{
      let tries=0;
      const attempt=()=>{
        const code=newCode(),peer=new Peer(PREFIX+game+'-'+code,peerOpts());
        let room=null;
        peer.on('open',()=>{
          room=makeRoom('host',code,peer,h);
          h.onCode&&h.onCode(code,room.link);
          ok(room);
        });
        peer.on('connection',c=>{
          if(!room||room._busy()){c.on('open',()=>{c.send({__full:1});setTimeout(()=>c.close(),300)});return}
          room._attach(c);
        });
        peer.on('disconnected',()=>{try{if(!peer.destroyed)peer.reconnect()}catch(e){}});
        peer.on('error',e=>{
          if(e.type==='unavailable-id'&&tries++<5){peer.destroy();return attempt()}
          if(room&&room.connected)return; // the game connection is direct; the intro server going away does not matter
          if(room)return room._finish('left');
          no(new Error(msg(e)));
        });
      };
      attempt();
    }));
  }

  function join(game,code,h={}){
    code=clean(code);
    return loadLib().then(()=>new Promise((ok,no)=>{
      const peer=new Peer(peerOpts());let room=null,done=false;
      const fail=t=>{if(done)return;done=true;try{peer.destroy()}catch(e){}no(new Error(t))};
      const timer=setTimeout(()=>fail('Could not reach that game. Check the code and try again.'),15000);
      peer.on('open',()=>{
        room=makeRoom('guest',code,peer,Object.assign({},h,{onOpen(r){done=true;clearTimeout(timer);ok(r);h.onOpen&&h.onOpen(r)}}));
        room._attach(peer.connect(PREFIX+game+'-'+code,{reliable:true}));
      });
      peer.on('error',e=>{
        if(room&&room.connected)return;
        clearTimeout(timer);
        fail(e.type==='peer-unavailable'?'No game with that code. Check it and try again.':msg(e));
      });
    }));
  }

  const msg=e=>e&&(e.type==='network'||e.type==='server-error'||e.type==='socket-error')?'Could not reach the online server. Check your connection.':
    e&&e.type==='browser-incompatible'?'This browser cannot play online.':'Something went wrong going online. Try again.';

  function share(link,text){
    if(navigator.share)return navigator.share({title:document.title,text,url:link}).then(()=>'shared',()=>'failed');
    if(navigator.clipboard)return navigator.clipboard.writeText(link).then(()=>'copied',()=>'failed');
    return Promise.resolve('failed');
  }
  const codeFromURL=()=>{const c=clean(new URLSearchParams(location.search).get('join'));return c.length===4?c:null};
  const clearURL=()=>{if(location.search)history.replaceState(null,'',location.pathname+location.hash)};

  window.MGNet={host,join,share,codeFromURL,clearURL,clean};
})();
