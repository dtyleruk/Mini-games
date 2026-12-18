// Vector Grand Prix engine tests.
// In the browser: the page's "Run self-tests" button loads this file.
// With Node 18+: keep this beside index.html and run  node --test tests.js
(function () {
  function suite(E, test, A) {
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const ahead = (c, r, da = 0) => [c.pos[0] + Math.cos(c.hd + da) * r, c.pos[1] + Math.sin(c.hd + da) * r];
    // Put a car on the centreline at index i, facing along the track.
    const place = (c, i, sp) => { c.pos = [...E.C[i]]; c.idx = i; c.hd = E.tang(i); c.sp = sp; };
    const seeded = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const obsFor = (S, c) => E.others(S, c).map(o => o.pos);
    // A race where it is your move and nobody else gets in the way of a hand-placed test.
    const myTurn = opts => { const S = E.newRace(opts); S.queue = [0]; return S; };
    // Race to the end, with you driven by the AI at the given level.
    const autoRace = (S, lv) => { E.advance(S); let n = 0;
      while (!S.over && n++ < 300) { const me = S.cars[0], b = E.value(me, lv, 0, obsFor(S, me)); E.playerMove(S, b.c.p); } return S; };

    test('track is a closed loop of evenly spaced points', () => {
      A.ok(E.C.length === E.N, 'N points');
      const gaps = E.C.map((p, i) => dist(p, E.C[(i + 1) % E.N]));
      A.ok(Math.max(...gaps) / Math.min(...gaps) < 1.05, 'spacing within 5%');
    });

    test('near() finds the centreline and the grass', () => {
      const q = E.near(E.C[100]);
      A.close(q.d, 0, 3, 'distance on centreline (grid is accurate to ~3 units)');
      A.ok(Math.abs(q.i - 100) <= 2, 'index on centreline');
      A.ok(E.near([5, 5]).d > E.HALF, 'corner of the map is grass');
      A.ok(E.near([-50, 300]).d > E.HALF, 'outside the map is grass');
    });

    test('full grid: everyone on the tarmac, nobody touching, you at the back', () => {
      const S = E.newRace({ rivals: E.MAXR });
      A.ok(S.cars.length === E.MAXR + 1, `${E.MAXR + 1} cars`);
      for (const c of S.cars) A.ok(E.near(c.pos).d < E.HALF - E.CAR_R, `${c.name} on tarmac`);
      for (const a of S.cars) for (const b of S.cars) if (a !== b) A.ok(dist(a.pos, b.pos) >= 2 * E.CAR_R, `${a.name}/${b.name} apart`);
      A.ok(S.cars.every(c => c.prog >= S.cars[0].prog), 'you start last');
      A.ok(E.newRace({ rivals: 3, lv: 0 }).cars.length === 1, 'no AI level means a solo run');
    });

    test('you can start on pole, in the middle or at the back', () => {
      const slot = start => E.newRace({ rivals: 5, start }).cars[0].slot;
      A.ok(slot('front') === 0 && slot('middle') === 2 && slot('back') === 5, 'slots 0, 2, 5');
      const S = E.newRace({ rivals: 5, start: 'front' });
      A.ok(S.cars.every(c => c.prog <= S.cars[0].prog), 'pole is furthest forward');
      A.ok(new Set(S.cars.map(c => c.slot)).size === 6, 'every slot used once');
      const log = E.advance(S);
      A.ok(log.moves.length === 0 && S.queue[0] === 0, 'from pole you move first');
    });

    test('a random grid slot repeats with a seeded random source', () => {
      try {
        const slots = [1, 2].map(() => { E.setRng(seeded(7)); return [0, 1, 2, 3, 4].map(() => E.newRace({ rivals: 5, start: 'random' }).cars[0].slot).join(); });
        A.ok(slots[0] === slots[1], 'same slots: ' + slots[0]);
        A.ok(slots[0].split(',').every(k => +k >= 0 && +k <= 5), 'valid slots');
      } finally { E.setRng(null); }
    });

    test('mixed level gives rivals Hard, Medium and Easy in turn, hardest at the front', () => {
      const S = E.newRace({ rivals: 5, lv: 'mixed' }), rivals = S.cars.slice(1);
      A.ok(rivals.map(c => c.lv).join() === '3,2,1,3,2', 'levels by car');
      A.ok(rivals.map(c => c.slot).join() === '0,1,2,3,4', 'in grid order');
      A.ok(E.newRace({ rivals: 3, lv: 3 }).cars.slice(1).every(c => c.lv === 3), 'a single level applies to all');
    });

    test('every track is a closed loop, clear of itself and on the board', () => {
      for (const tr of E.TRACKS) {
        E.newRace({ track: tr.id, lv: 0 });
        const C = E.C, N = E.N, gaps = C.map((p, i) => dist(p, C[(i + 1) % N])), skip = Math.ceil(3.2 * E.HALF / gaps[0]);
        A.ok(Math.max(...gaps) / Math.min(...gaps) < 1.05, `${tr.name}: even spacing`);
        let min = 1e9; for (let i = 0; i < N; i++) for (let j = i + skip; j < N - skip + i && j < N; j++) min = Math.min(min, dist(C[i], C[j]));
        A.ok(min > 2 * E.HALF + 10, `${tr.name}: separate parts of the track ${min.toFixed(0)} apart`);
        A.ok(C.every(p => p[0] - E.HALF > 0 && p[0] + E.HALF < E.W && p[1] - E.HALF > 0 && p[1] + E.HALF < E.H), `${tr.name}: on the board`);
      }
    });

    test('every track fits a full 50-car grid', () => {
      for (const tr of E.TRACKS) {
        const S = E.newRace({ track: tr.id, rivals: E.MAXR });
        A.ok(S.cars.every(c => E.near(c.pos).d <= E.HALF - E.CAR_R), `${tr.name}: all on tarmac`);
        for (const a of S.cars) for (const b of S.cars) if (a.id < b.id) A.ok(dist(a.pos, b.pos) >= 2 * E.CAR_R, `${tr.name}: ${a.name}/${b.name} apart`);
        const progs = S.cars.slice().sort((a, b) => a.slot - b.slot).map(c => c.prog);
        A.ok(progs.every((p, i) => !i || p < progs[i - 1]), `${tr.name}: grid slots run front to back`);
      }
    });

    test('every track: after a spin you can always pull away', () => {
      for (const tr of E.TRACKS) {
        E.newRace({ track: tr.id, lv: 0 });
        for (let i = 0; i < E.N; i += 3) for (const side of [1, -1]) {
          const h = E.tang(i), off = E.HALF - E.CAR_R - 4, c = { pos: [E.C[i][0] - Math.sin(h) * off * side, E.C[i][1] + Math.cos(h) * off * side], hd: h, sp: 0, idx: i };
          const t = E.maxTurn(0), ok = [-1, -0.5, 0, 0.5, 1].some(f => !E.trace(c.pos, i, ahead(c, 20, f * t)).crash);
          A.ok(ok, `${tr.name}: stuck at index ${i}, side ${side}`);
        }
      }
    });

    test('every track: Medium and Hard lap it without spinning', () => {
      for (const tr of E.TRACKS) for (const lv of [2, 3]) {
        const S = E.newRace({ track: tr.id, lv, rivals: 0, watch: true }); E.advance(S);
        const c = S.cars[0];
        A.ok(isFinite(c.fin) && c.spins === 0, `${tr.name} level ${lv}: ${c.spins} spins`);
        A.ok(c.fin < E.N / 14, `${tr.name} level ${lv}: ${c.fin.toFixed(1)} turns`);
      }
    });

    test('fan: wide and short at rest, long and narrow flat out', () => {
      const [a0, a1, at] = E.fan(0), [b0, b1, bt] = E.fan(E.VMAX);
      A.ok(a0 === 0 && a1 === E.ACC, 'rest: 0 to ACC');
      A.close(at * 180 / Math.PI, 70, 1e-9, 'rest: 70 degrees');
      A.ok(b0 === E.VMAX - E.BRK && b1 === E.VMAX, 'flat out: capped at VMAX');
      A.close(bt * 180 / Math.PI, 22, 1e-9, 'flat out: 22 degrees');
    });

    test('inFan accepts straight ahead and rejects behind, too far and too sharp', () => {
      const c = E.newRace({ lv: 0 }).cars[0]; c.sp = 60;
      A.ok(E.inFan(c, ahead(c, 60)).ok, 'coast straight');
      A.ok(E.inFan(c, ahead(c, 85)).ok, 'full throttle');
      A.ok(!E.inFan(c, ahead(c, 95)).ok, 'beyond full throttle');
      A.ok(!E.inFan(c, ahead(c, 15)).ok, 'harder than full braking');
      A.ok(!E.inFan(c, ahead(c, 60, Math.PI)).ok, 'behind');
      A.ok(!E.inFan(c, ahead(c, 60, E.maxTurn(60) + 0.05)).ok, 'too sharp');
      A.ok(E.inFan(c, ahead(c, 60, E.maxTurn(60) - 0.01)).ok, 'just inside the turn limit');
    });

    test('a line down the straight stays on track and makes progress', () => {
      const c = E.newRace({ lv: 0 }).cars[0]; place(c, E.N - 10, 60);
      const r = E.trace(c.pos, c.idx, ahead(c, 80));
      A.ok(!r.crash && !r.hit, 'clean');
      A.close(r.prog, 80 / dist(E.C[0], E.C[1]), 3, 'progress matches distance');
    });

    test('a line into the grass stops at the edge', () => {
      const c = E.newRace({ lv: 0 }).cars[0]; place(c, 0, 0);
      const r = E.trace(c.pos, c.idx, ahead(c, 90, Math.PI / 2));
      A.ok(r.crash, 'crashes');
      A.ok(E.near(r.at).d <= E.HALF && E.near(r.at).d > E.HALF - 4, 'stopped right at the edge');
    });

    test('turn order: the grid goes leader first and waits at your slot', () => {
      const S = E.newRace({ rivals: 3 }), log = E.advance(S);
      A.ok(log.moves.map(m => m.car).join() === '1,2,3', 'the three cars ahead moved, front first');
      A.ok(S.queue[0] === 0 && S.r === 0, 'your move in turn 1');
      const res = E.playerMove(S, ahead(S.cars[0], 20));
      A.ok(res.ok && res.moves[0].car === 0, 'then you');
      A.ok(S.r === 1 && S.queue[0] === 0, 'turn 2 played up to your slot');
      A.ok(res.moves.slice(1).every(m => S.cars[m.car].prog >= S.cars[0].prog), 'only cars ahead of you moved before you');
    });

    test('when you lead, you move first', () => {
      const S = E.newRace({ rivals: 2 }); S.cars[0].prog = 50;
      const log = E.advance(S);
      A.ok(log.moves.length === 0 && S.queue[0] === 0, 'no one moves before you');
      const res = E.playerMove(S, ahead(S.cars[0], 20));
      A.ok(res.moves.map(m => m.car).slice(0, 3).join() === '0,1,2', 'you, then the rest in order');
    });

    test('it is not your move while others ahead have yet to go', () => {
      const S = E.newRace({ rivals: 2 });
      A.ok(E.playerMove(S, ahead(S.cars[0], 20)).reason === 'wait', 'refused before advance');
    });

    test('spin: speed 0, a spin counted, and you sit out a turn while the others move', () => {
      const S = E.newRace({ rivals: 1 }); E.advance(S);
      const me = S.cars[0]; me.sp = 100;
      const t = E.maxTurn(100) * 0.95;
      const p = [ahead(me, 120, t), ahead(me, 120, -t)].find(q => E.trace(me.pos, me.idx, q, { obs: obsFor(S, me) }).crash);
      A.ok(p, 'found a spinning line');
      const res = E.playerMove(S, p);
      A.ok(res.events.some(e => e.car === 0 && e.type === 'crash'), 'reported');
      A.ok(me.sp === 0 && me.spins === 1, 'speed 0, one spin');
      A.ok(res.moves.some(m => m.car === 0 && m.type === 'sitout'), 'you sit out');
      A.ok(S.r === 2, 'two turns pass before your next move');
      A.ok(res.moves.filter(m => m.car === 1 && m.type !== 'sitout').length >= 2, 'the rival kept racing');
    });

    test('bump: driving into a rival stops you short and halves your speed', () => {
      const S = myTurn({ rivals: 1 }), me = S.cars[0], ai = S.cars[1]; place(me, E.N - 30, 60);
      ai.pos = ahead(me, 40); const aiBefore = [...ai.pos], p = ahead(me, 80);
      A.ok(!E.trace(me.pos, me.idx, p).crash, 'line is on track');
      const res = E.apply(S, me, p, E.inFan(me, p));
      A.ok(res.type === 'bump' && res.hit === 1 && me.bumps === 1, 'bumped Blue');
      const gap = dist(me.pos, ai.pos);
      A.ok(gap >= 2 * E.CAR_R - 0.01 && gap < 2 * E.CAR_R + 4, 'stopped at contact');
      A.close(me.sp, Math.round((40 - gap) * 0.5), 1, 'half the distance covered');
      A.ok(dist(ai.pos, aiBefore) === 0, 'rival not moved');
    });

    test('a bump names the nearest car in the way', () => {
      const S = myTurn({ rivals: 2 }), me = S.cars[0]; place(me, E.N - 30, 60);
      S.cars[2].pos = ahead(me, 35); S.cars[1].pos = ahead(me, 70);
      const p = ahead(me, 85), res = E.apply(S, me, p, E.inFan(me, p));
      A.ok(res.type === 'bump' && res.hit === 2, 'hit Orange first');
    });

    test('moving away from a car you are touching is not a bump', () => {
      const c = E.newRace({ lv: 0 }).cars[0]; place(c, E.N - 10, 40);
      const r = E.trace(c.pos, c.idx, ahead(c, 50), { obs: [ahead(c, -15)] });
      A.ok(!r.hit && !r.crash, 'clean getaway');
    });

    test('a car that has finished is no longer in the way', () => {
      const S = myTurn({ rivals: 1 }), me = S.cars[0]; place(me, E.N - 30, 60);
      S.cars[1].pos = ahead(me, 40); S.cars[1].fin = 3.4;
      A.ok(E.others(S, me).length === 0, 'not an obstacle');
      const p = ahead(me, 80), res = E.apply(S, me, p, E.inFan(me, p));
      A.ok(res.type === 'ok' && dist(me.pos, p) < 1e-9, 'drove straight through');
    });

    test('finish time is the number of turns taken', () => {
      const S = myTurn({ lv: 0 }), me = S.cars[0]; place(me, E.N - 10, 60);
      me.prog = E.target(S) - 8;
      const res = E.playerMove(S, ahead(me, 80));
      A.ok(res.ok && S.over, 'race over');
      A.ok(me.fin === 1, 'finished in turn 1: ' + me.fin);
    });

    test('in the same turn, the first car across the line wins, not the one that ends up furthest past it', () => {
      const S = E.newRace({ lv: 2, rivals: 1 }), me = S.cars[0], ai = S.cars[1];
      place(ai, E.N - 12, 40); ai.prog = E.target(S) - 6;          // just short of the line, moving first
      place(me, E.N - 16, 80); me.prog = E.target(S) - 10;         // further back but faster
      S.queue = [1, 0];
      E.advance(S);
      A.ok(ai.fin === 1 && S.queue[0] === 0, 'the rival crossed first');
      E.playerMove(S, ahead(me, 100));
      A.ok(me.fin === 1 && me.prog > ai.prog, 'you crossed in the same turn and ended further past the line');
      A.ok(E.rank(S)[0] === ai && E.classify(S)[0].id === 1, 'but the rival wins');
    });

    test('Medium and Hard rivals lap cleanly in under 25 turns', () => {
      for (const lv of [2, 3]) {
        const S = autoRace(E.newRace({ lv, rivals: 1 }), lv), ai = S.cars[1];
        A.ok(S.over, 'finished');
        A.ok(ai.fin > 10 && ai.fin < 25, `level ${lv}: ${ai.fin.toFixed(1)} turns`);
        A.ok(ai.spins === 0, `level ${lv}: no spins`);
      }
    });

    test('a full grid race finishes and ranks everyone by time', () => {
      const S = autoRace(E.newRace({ lv: 2, rivals: 5 }), 2), ranked = E.rank(S);
      A.ok(S.over, 'over');
      A.ok(S.cars.every(c => c.fin > 0 && isFinite(c.fin)), 'everyone finished');
      A.ok(ranked.every((c, i) => !i || ranked[i - 1].fin <= c.fin), 'ranked by time');
      A.ok(E.playerMove(S, S.cars[0].pos).reason === 'over', 'no more moves');
    });

    test('a mixed grid race finishes, with Hard ahead of Easy', () => {
      try {
        E.setRng(seeded(3));
        const S = autoRace(E.newRace({ lv: 'mixed', rivals: 3 }), 2), [hard, , easy] = S.cars.slice(1);
        A.ok(S.over && S.cars.every(c => isFinite(c.fin)), 'everyone finished');
        A.ok(hard.fin < easy.fin, `Hard ${hard.fin.toFixed(1)} beat Easy ${easy.fin.toFixed(1)}`);
      } finally { E.setRng(null); }
    });

    test('the replay history rebuilds the race from the grid to the finish', () => {
      const S = autoRace(E.newRace({ lv: 2, rivals: 3 }), 2), pos = S.grid.map(g => [...g.pos]);
      A.ok(S.history.length > 0, 'moves recorded');
      A.ok(S.history.every((m, i) => !i || S.history[i - 1].r <= m.r), 'in turn order');
      for (const m of S.history) { A.ok(dist(m.from, pos[m.car]) < 1e-9, 'each move starts where the last ended'); pos[m.car] = [...m.to]; }
      S.cars.forEach((c, i) => A.ok(dist(pos[i], c.pos) < 1e-9, `${c.name} ends where the race ended`));
      S.cars.forEach(c => A.ok(S.history.filter(m => m.car === c.id && m.type !== 'sitout').length === c.trail.length - 1, `${c.name}: one entry per move`));
      const perTurn = {}; for (const m of S.history) { const k = m.r + ':' + m.car; perTurn[k] = (perTurn[k] || 0) + 1; }
      A.ok(Object.values(perTurn).every(n => n === 1), 'each car moves at most once a turn');
      A.ok(S.history.filter(m => m.fin).length >= S.cars.length, 'every finish is marked');
    });

    test('a 50-car grid races to the finish', () => {
      try {
        E.setRng(seeded(11));
        const S = autoRace(E.newRace({ lv: 1, rivals: E.MAXR }), 1);
        A.ok(S.over && S.cars.length === 50, 'over, 50 cars');
        A.ok(S.cars.every(c => isFinite(c.fin)), 'everyone finished');
        A.ok(new Set(S.cars.map(c => c.name)).size === 50, 'every car has its own name');
      } finally { E.setRng(null); }
    });

    test('watch mode: every car is AI driven and the race runs to the end on its own', () => {
      const S = E.newRace({ lv: 'mixed', rivals: 5, watch: true, start: 'front' });
      A.ok(S.cars[0].name === 'Red' && S.cars.every(c => c.lv >= 1), 'car 0 is an AI too');
      A.ok(S.cars.map(c => c.slot).join() === '0,1,2,3,4,5', 'grid in car order');
      E.advance(S);
      A.ok(S.over && S.cars.every(c => isFinite(c.fin)), 'finished without any input');
      A.ok(E.playerMove(S, S.cars[0].pos).reason === 'over', 'no moves to make');
      A.ok(S.history.some(m => m.car === 0), 'car 0 raced');
    });

    test('a watched race can be worked out one turn at a time', () => {
      const S = E.newRace({ lv: 2, rivals: 5, watch: true });
      const log = E.advance(S, undefined, { oneTurn: true });
      A.ok(S.r === 1 && !S.over, 'stopped after turn 1');
      A.ok(log.moves.length === 6 && new Set(log.moves.map(m => m.car)).size === 6, 'every car moved once');
      let n = 1; while (!S.over && n++ < 200) E.advance(S, undefined, { oneTurn: true });
      A.ok(S.over && S.cars.every(c => isFinite(c.fin)), 'reaches the finish');
    });

    test('championship points: 25-18-15-12-10-8-6-4-2-1 for the top ten, nothing after', () => {
      A.ok(E.POINTS.join() === '25,18,15,12,10,8,6,4,2,1', 'F1 points');
      const S = E.newRace({ lv: 1, rivals: 11, watch: true }); E.advance(S);
      const res = E.classify(S);
      A.ok(res.length === 12 && res.map(x => x.place).join() === '1,2,3,4,5,6,7,8,9,10,11,12', 'everyone classified in order');
      A.ok(res.map(x => x.pts).join() === '25,18,15,12,10,8,6,4,2,1,0,0', 'points by place');
      A.ok(res.every((x, i) => !i || res[i - 1].fin <= x.fin), 'by finishing time');
    });

    test('a season covers every track once, from a random grid kept for the whole of race 1', () => {
      try {
        E.setRng(seeded(5));
        const s = E.newSeason({ laps: 1, lv: 2, rivals: 5 });
        A.ok(s.cal.join() === E.TRACKS.slice(0, 6).map(t => t.id).join(), 'a 6-race season is the original six');
        const full = E.newSeason({ races: 11 }).cal;
        A.ok(full.length === E.TRACKS.length && new Set(full).size === full.length && E.TRACKS.every(t => full.includes(t.id)), 'an 11-race season visits every track once');
        A.ok(s.grid0.slice().sort().join() === '0,1,2,3,4,5', 'grid is a shuffle of all six cars');
        A.ok(E.seasonGrid(s).join() === s.grid0.join() && E.seasonGrid(s).join() === s.grid0.join(), 'same grid every time it is asked for');
        const S = E.seasonRace(s);
        A.ok(S.track === s.cal[0] && S.cars.every(c => c.slot === s.grid0.indexOf(c.id)), 'race 1 uses it');
      } finally { E.setRng(null); }
    });

    test('standings: points first, then most wins, most seconds and so on', () => {
      const s = { rivals: 3, grid0: [0, 1, 2, 3], results: [
        [{ id: 0, place: 1, pts: 25 }, { id: 1, place: 2, pts: 18 }, { id: 2, place: 3, pts: 15 }, { id: 3, place: 4, pts: 12 }],
        [{ id: 1, place: 1, pts: 25 }, { id: 0, place: 2, pts: 18 }, { id: 3, place: 3, pts: 15 }, { id: 2, place: 4, pts: 12 }],
        [{ id: 2, place: 1, pts: 25 }, { id: 3, place: 2, pts: 18 }, { id: 0, place: 3, pts: 15 }, { id: 1, place: 4, pts: 12 }]] };
      const tab = E.table(s);
      A.ok(tab.map(r => r.pts).join() === '58,55,52,45', 'totals');
      A.ok(tab.map(r => r.id).join() === '0,1,2,3', 'ordered');
      s.results.push([{ id: 2, place: 1, pts: 6 }, { id: 0, place: 2, pts: 0 }, { id: 1, place: 3, pts: 3 }, { id: 3, place: 4, pts: 0 }]);
      const t2 = E.table(s);   // 0 and 2 now level on 58: 2 has two wins to 0's one
      A.ok(t2[0].pts === t2[1].pts && t2[0].id === 2 && t2[1].id === 0, 'countback on wins');
      A.ok(t2.find(r => r.id === 0).last.place === 2, 'last result kept for the table');
    });

    test('after race 1 the grid is the standings reversed: the leader starts last', () => {
      const s = E.newSeason({ rivals: 3, lv: 1 });
      s.results.push([{ id: 2, place: 1, pts: 25 }, { id: 0, place: 2, pts: 18 }, { id: 3, place: 3, pts: 15 }, { id: 1, place: 4, pts: 12 }]); s.round = 1;
      A.ok(E.seasonGrid(s).join() === '1,3,0,2', 'last on pole, leader at the back');
      const S = E.seasonRace(s);
      A.ok(S.track === s.cal[1] && S.cars[2].slot === 3 && S.cars[1].slot === 0, 'race 2 lines up that way');
    });

    test('a full season runs, scores every race once and crowns a champion', () => {
      try {
        E.setRng(seeded(9));
        const s = E.newSeason({ laps: 1, lv: 1, rivals: 3 });
        while (!E.seasonOver(s)) {
          const S = E.seasonRace(s); autoRace(S, 1);
          A.ok(E.recordRace(s, S), `round ${s.round} recorded`);
          A.ok(!E.recordRace(s, S), 'the same race cannot be scored twice');
        }
        A.ok(s.round === 6 && s.results.length === 6, 'six rounds');
        const tab = E.table(s), total = tab.reduce((n, r) => n + r.pts, 0);
        A.ok(total === 6 * (25 + 18 + 15 + 12), `all points handed out: ${total}`);
        A.ok(tab.every((r, i) => !i || tab[i - 1].pts >= r.pts), 'table in points order');
        A.ok(JSON.parse(JSON.stringify(s)).results.length === 6, 'the season survives being saved as JSON');
      } finally { E.setRng(null); }
    });

    test('an AI championship: every car AI driven, every race run without input, a champion at the end', () => {
      try {
        E.setRng(seeded(21));
        const s = E.newSeason({ laps: 1, lv: 'mixed', rivals: 4, watch: true });
        A.ok(s.watch, 'marked as an AI season');
        while (!E.seasonOver(s)) {
          const S = E.seasonRace(s);
          A.ok(S.watch && S.cars[0].name === 'Red' && S.cars.every(c => c.lv >= 1), 'car 0 is an AI called Red');
          E.advance(S);
          A.ok(S.over, `round ${s.round + 1} finished on its own`);
          A.ok(E.recordRace(s, S), 'scored');
        }
        const tab = E.table(s);
        A.ok(tab.reduce((n, r) => n + r.pts, 0) === 6 * (25 + 18 + 15 + 12 + 10), 'all points handed out');
        A.ok(tab[0].pts >= tab[1].pts, 'a champion');
      } finally { E.setRng(null); }
    });

    test('Easy rivals repeat exactly with a seeded random source', () => {
      try {
        const runs = [1, 2].map(() => { E.setRng(seeded(42)); const S = E.newRace({ lv: 1, rivals: 3 }); E.advance(S);
          for (let i = 0; i < 5; i++) E.playerMove(S, E.value(S.cars[0], 2, 0, obsFor(S, S.cars[0])).c.p);
          return JSON.stringify(S.cars); });
        A.ok(runs[0] === runs[1], 'same moves');
      } finally { E.setRng(null); }
    });

    test('a saved copy of the race plays on identically (undo)', () => {
      const S = E.newRace({ lv: 2, rivals: 3 }); E.advance(S);
      for (let i = 0; i < 3; i++) E.playerMove(S, E.value(S.cars[0], 2, 0, obsFor(S, S.cars[0])).c.p);
      const copy = JSON.parse(JSON.stringify(S)), p = E.value(S.cars[0], 2, 0, obsFor(S, S.cars[0])).c.p;
      E.playerMove(S, p); E.playerMove(copy, p);
      A.ok(JSON.stringify(S) === JSON.stringify(copy), 'same result');
    });

    test('online: the race waits for each person, and each moves only their own car', () => {
      E.setRng(seeded(7));
      const S = E.newRace({ track: 'club', laps: 1, lv: 2, rivals: 3, grid: [3, 2, 1, 0] }); S.humans = [0, 1];
      let n = 0, moved = { 0: 0, 1: 0 };
      E.advance(S);
      while (!S.over && n++ < 400) {
        const id = S.queue[0];
        A.ok(S.humans.includes(id), 'stops only on a person\'s move');
        const other = id === 0 ? 1 : 0;
        A.ok(!E.playerMove(S, S.cars[id].pos, other).ok, 'the other person cannot move now');
        const c = S.cars[id], b = E.value(c, 2, 0, obsFor(S, c));
        A.ok(E.playerMove(S, b.c.p, id).ok, 'the person whose turn it is can');
        moved[id]++;
      }
      A.ok(S.over && moved[0] > 3 && moved[1] > 3, 'both people drove to the finish');
      E.setRng();
    });
  }

  if (typeof window !== 'undefined') { window.vgpSuite = suite; return; }
  // Node: load the engine out of index.html and run with node:test
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
  const mod = { exports: {} }; vm.runInNewContext(src, { module: mod });
  const { test } = require('node:test'), assert = require('node:assert');
  suite(mod.exports, test, {
    ok: (c, m) => assert.ok(c, m),
    close: (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`),
  });
})();
