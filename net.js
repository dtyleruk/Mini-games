// Online play between browsers, peer to peer, with a four-letter room code. Any game can use it.
// A game loads it with <script src="../net.js"></script>. PeerJS (lib/peerjs.min.js) is loaded only when a room opens,
// so solo play costs nothing. The public PeerJS server only introduces the browsers; after that, messages go straight
// between them (or through PeerJS's relay on networks that block direct connections).
//
// One player hosts and the others join. Every guest talks to the host only, so the host's page is the natural referee:
// it decides what happens and tells the guests, who send it their inputs.
//
//   MGNet.host('cs', {max, onCode, onJoin, onLeave, onMessage, onClose})  -> Promise<room>
//     max: players in the room including the host (default 2). onCode(code, link) once a code is ready.
//     onJoin(id) and onLeave(id, reason) as guests come and go. onMessage(msg, id) from a guest.
//   MGNet.join('cs', 'BXQT', {onOpen, onMessage, onClose})  -> Promise<room>
//     onOpen(room) once connected to the host. onMessage(msg) from the host.
//   Both: onClose(reason) once, when this room ends for you: 'left' (the other side closed the game or the connection
//     dropped), 'lost' (no reply for a while), 'full' (no room for another player), 'started' (the game had already
//     started) or 'closed' (you closed it).
//
//   room.send(msg)        guest: to the host. host: to every guest.
//   room.send(msg, id)    host: to one guest.
//   room.peers            host: ids of the guests connected now.
//   room.rtt              round trip in ms: guest to host; for the host, the slowest guest's. room.rttOf(id) for one guest.
//   room.lock(on)         host: stop (or start again) letting new players in, for example while a game is running.
//   room.close()  room.role ('host' | 'guest')  room.code  room.link (an invite link: this page with ?join=CODE)
//
//   MGNet.codeFromURL()   the code in ?join=CODE, if the page was opened from an invite link. MGNet.clearURL() removes it.
//   MGNet.share(link, text)  opens the share sheet, or copies the link; resolves to 'shared', 'copied' or 'failed'.
//
// Messages are plain JSON objects. Keys starting with "__" are used here and must not be used by games.
// To test without the internet, run a PeerJS server locally and set window.MGNET_OPTS (PeerJS options) before this loads.
(function(){
  const ABC='BCDFGHJKLMNPQRSTVWXZ',BASE=(document.currentScript&&document.currentScript.src||location.href).replace(/[^/]*$/,'');
  const PREFIX='mg-minigames-',now=()=>performance.now();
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

  // One data connection, with a heartbeat that measures the round trip and notices a silent drop.
  function wire(c,onMsg,onGone){
    let timer=null,n=0;
    const L={id:c.peer,rtt:150,last:now(),gone:false,
      send(m){if(c.open)try{c.send(m)}catch(e){}},
      drop(r){if(L.gone)return;L.gone=true;clearInterval(timer);if(r==='closed')L.send({__bye:1});setTimeout(()=>{try{c.close()}catch(e){}},80);onGone(r)},
      start(){
        L.last=now();
        timer=setInterval(()=>{if(now()-L.last>9000)return L.drop('lost');L.send({__ping:now()})},1500);
        L.send({__ping:now()});
      }};
    c.on('data',m=>{
      L.last=now();
      if(!m||typeof m!=='object')return;
      if(m.__ping!==undefined)return L.send({__pong:m.__ping});
      if(m.__pong!==undefined){const r=now()-m.__pong;L.rtt=n++?L.rtt*.6+r*.4:r;return}
      if(m.__bye)return L.drop('left');
      if(m.__full)return L.drop(m.__full==='started'?'started':'full');
      onMsg(m);
    });
    c.on('close',()=>L.drop('left'));
    c.on('error',()=>L.drop('left'));
    return L;
  }
  const destroyLater=peer=>setTimeout(()=>{try{peer.destroy()}catch(e){}},300);

  function host(game,h={}){
    const max=Math.max(2,h.max||2);
    return loadLib().then(()=>new Promise((ok,no)=>{
      let tries=0;
      const attempt=()=>{
        const code=newCode(),peer=new Peer(PREFIX+game+'-'+code,peerOpts()),links=new Map();
        let room=null,ended=false;
        const finish=r=>{
          if(ended)return;ended=true;
          const all=[...links.values()];links.clear();all.forEach(L=>L.drop('closed'));
          destroyLater(peer);h.onClose&&h.onClose(r);
        };
        peer.on('open',()=>{
          room={role:'host',code,link:inviteLink(code),locked:false,
            get peers(){return[...links.keys()]},
            get rtt(){let m=0;links.forEach(L=>{m=Math.max(m,L.rtt)});return m||150},
            rttOf:id=>links.has(id)?links.get(id).rtt:150,
            send(m,id){if(id!==undefined){const L=links.get(id);L&&L.send(m)}else links.forEach(L=>L.send(m))},
            lock(on){room.locked=on!==false},
            close(){finish('closed')}};
          addEventListener('pagehide',()=>finish('closed'));
          h.onCode&&h.onCode(code,room.link);
          ok(room);
        });
        peer.on('connection',c=>{
          const no=room&&!room.locked&&!ended&&links.size<max-1?null:room&&room.locked?'started':'full';
          if(no){c.on('open',()=>{c.send({__full:no});setTimeout(()=>c.close(),400)});return}
          const L=wire(c,m=>h.onMessage&&h.onMessage(m,L.id),r=>{if(links.get(L.id)===L){links.delete(L.id);if(!ended)h.onLeave&&h.onLeave(L.id,r)}});
          const opened=()=>{links.set(L.id,L);L.start();h.onJoin&&h.onJoin(L.id)};
          c.open?opened():c.on('open',opened);
        });
        peer.on('disconnected',()=>{try{if(!peer.destroyed&&!ended)peer.reconnect()}catch(e){}});
        peer.on('error',e=>{
          if(e.type==='unavailable-id'&&tries++<5){peer.destroy();return attempt()}
          if(room)return; // players already connected talk directly; the intro server going away does not matter
          no(new Error(msg(e)));
        });
      };
      attempt();
    }));
  }

  function join(game,code,h={}){
    code=clean(code);
    return loadLib().then(()=>new Promise((ok,no)=>{
      const peer=new Peer(peerOpts());let L=null,done=false,ended=false;
      const fail=t=>{if(done)return;done=true;ended=true;try{peer.destroy()}catch(e){}no(new Error(t))};
      const timer=setTimeout(()=>fail('Could not reach that game. Check the code and try again.'),15000);
      const room={role:'guest',code,link:inviteLink(code),get rtt(){return L?L.rtt:150},rttOf:()=>room.rtt,peers:[],lock(){},
        send(m){L&&L.send(m)},close(){L?L.drop('closed'):fail('closed')}};
      peer.on('open',()=>{
        const c=peer.connect(PREFIX+game+'-'+code,{reliable:true});
        L=wire(c,m=>h.onMessage&&h.onMessage(m),r=>{
          if(ended)return;ended=true;destroyLater(peer);
          if(!done){done=true;clearTimeout(timer);return no(new Error(r==='started'?'That game has already started.':r==='full'?'That game is full.':'Could not reach that game. Try again.'))}
          h.onClose&&h.onClose(r);
        });
        c.on('open',()=>{
          L.start();
          // Wait a moment in case the host turns us away as full, so we never show "joined" and then "full".
          setTimeout(()=>{if(ended||done)return;done=true;clearTimeout(timer);ok(room);h.onOpen&&h.onOpen(room)},250);
        });
      });
      peer.on('error',e=>{
        if(done)return;
        clearTimeout(timer);
        fail(e.type==='peer-unavailable'?'No game with that code. Check it and try again.':msg(e));
      });
      addEventListener('pagehide',()=>room.close());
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
