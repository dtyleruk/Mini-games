// Slipstream 500: every tuning number lives here. sim.js reads it; index.html only draws.
// Units: metres, seconds, metres per second. Lanes are numbered 0 (inside) to LANES-1 (outside).
const SLIP_CFG={
  race:{
    laps:3,               // a lap takes about 37 s, so 3 laps is just under 2 minutes
    lapLength:3200,       // m
    cars:12,
    lastLapAggro:1.6,     // multiplies AI aggression once the leader starts the last lap
    timeLimit:400         // s, a safety stop for headless runs
  },
  // Championship: the season lengths on the menu, the range a custom season can be, and the points for 1st, 2nd, 3rd... (ties go to more wins,
  // then more seconds, and so on).
  champ:{lengths:[3,5,8],minRaces:2,maxRaces:20,points:[20,16,14,12,10,8,6,5,4,3,2,1]},   // lengths: the menu's presets; Custom allows min to max
  track:{
    lanes:4,
    laneWidth:4.2,        // m, used for drawing
    carLength:5.2,        // m, bumper to bumper
    carWidth:.55          // in lanes: cars closer than this sideways are touching
  },
  car:{
    topSpeed:84,          // m/s in clean air with nobody pushing (about 188 mph)
    topSpeedSpread:.003,  // each AI car is up to this fraction faster or slower; you are exactly topSpeed
    tauUp:4,              // s, how quickly a car gains speed towards its target
    tauDown:7,            // s, how quickly it loses speed (momentum carries you)
    laneChangeTime:.55    // s, to move one lane across
  },
  draft:{
    range:60,             // m of gap behind a car where its draft still helps
    curve:.35,            // >1 makes the draft fall off faster as the gap opens
    chainGap:14,          // m: cars closer than this count as one line
    lineGain:[0,.025,.04,.05,.056,.06], // extra speed for a line of 1, 2, 3... cars (longer lines run faster)
    closeGain:.045,       // extra a car in the draft gets on top, so it can catch the line ahead...
    closeFade:3,          // ...fading to nothing over the last this many m, so leaning on a bumper gives nothing extra
    pushRange:12,         // m: a car this close behind takes the turbulence off your tail
    pushCurve:.6,         // <1 keeps the push strong until the gap is nearly at pushRange
    packRange:900,        // m: cut off from the pack but within this of it, a car is pulled back...
    packJoin:12,          // m: ...until it's this close to the car ahead (then the draft takes over)
    packPull:.065,        // ...aiming this much above that car's speed, so it slowly rejoins the pack
    chargeTau:1.6,        // s for the draft meter to fill while you stay tucked in
    chargeHold:2,         // s it holds its charge after you lose the draft...
    chargeDrain:4         // ...then s to empty steadily from full
  },
  sling:{
    kick:.045,            // fraction of top speed added in a quick burst on pulling into clean air with a full meter...
    kickTime:.5,          // ...spread over this many s, so you feel it
    kickWorth:2.5,        // how the AI rates the burst against the lingering part when weighing a pull-out
    gain:.06,             // then this much extra target speed lingers...
    tau:3,                // ...fading away over this many s
    minCharge:.25         // below this the pull-out gives nothing
  },
  // Contact. Nose to tail: a gentle bump pushes both cars on; a harder one makes the car ahead loose and may
  // spin it. Side to side: changing lane into a car bounces you back and costs you both speed, and the more
  // you overlap it the likelier you spin. A spinning car slows hard in its lane, then recovers.
  contact:{
    bumpMin:.4,           // m/s of closing speed below which a touch is just leaning
    bumpSafe:2.7,         // m/s: up to here a bump is clean...
    bumpWreck:6,          // ...from here the car you hit spins for sure (in between: it goes loose, and may spin)
    bumpGain:.05,         // extra target speed for both cars after a clean bump...
    bumpTau:1.4,          // ...fading over this many s
    bumpCool:.8,          // s before the same car can earn another bump
    looseLoss:1.5,        // m/s a loose car loses while it gathers itself
    sideLoss:2,           // m/s lost in a side rub (the car you hit loses half that)
    sideGlance:.2,        // overlap below this is just clipping a bumper (handled as nose-to-tail)
    sideSafe:.45,         // overlap up to this never spins you...
    sideSpinMax:.75,      // ...chance of spinning when you drive into a car right alongside
    spinTime:2.4,         // s a spin lasts
    spinDecel:16,         // m/s each second while spinning
    spinFloor:45,         // m/s a spinning car slows to at most
    hazardRange:80,       // m: AI react to a spinning or crawling car this far ahead in their lane
    playerLiftTau:1.4,    // s: your automatic throttle lifts behind a spinning car, but slower than you can steer
    liftRange:15,         // m: closing on the car ahead within this, your throttle holds you to...
    liftClosing:2,        // ...this many m/s faster than it (a clean bump)...
    liftTau:.5            // ...reacting over this many s
  },
  // Squeezing in: steer into a lane where the only cars in the way are level with you or behind,
  // and they ease off to make room. Your move happens once there's space.
  squeeze:{
    lead:.5,              // m: a car can be at most this far ahead of you and still be asked to let you in
    wait:2.5,             // s you'll wait for the room before giving up ("Blocked")
    lift:4                // m/s slower than you the yielding car drops to
  },
  start:{
    lanes:[1,2],          // the grid lines up two by two in these lanes (the middle two)
    rowGap:9,             // m between rows
    stagger:2,            // m the outside car sits behind the inside one
    speed:82              // m/s, a rolling start
  },
  // AI temperaments. gap: m they like to keep to the car ahead. switchBias: how much better a lane must look
  // before they move. patience: s stuck in a line before they look for a way past. block: how keen they are
  // to move across on a car closing from behind. noise: randomness in judgement. rest: s they wait after a
  // lane change before making another, so every move has a reason behind it. yield: chance they let you squeeze in. risk: how
  // hard they force their way across on the last lap. think: s between decisions.
  ai:{
    think:[.25,.55],
    passWeight:.025,
    breakaway:2,          // stuck this many times their patience, they pull out to start a new line regardless
    followWeight:.03,     // pull to follow a car from their line that has just pulled out (builds new lines)
    followTime:3,         // s that pull lasts after the car moved
    followCars:2,         // how far up the line that car can be, in car spacings
    midAggro:1.4,         // aggression builds to this by the start of the last lap
    followEdge:.0075,     // the small edge the AI expects from tucking in behind a car (it catches up, then matches it)
    passCars:2,           // most cars in its own line ahead an AI will try to pass in clean air
    slingTrust:.21,       // how much of a slingshot the AI counts on when weighing a pull-out (it fades, so not much)
    gapGain:.35,          // m/s of closing speed per m of extra gap when an AI holds station behind a car
    liftTau:.6,           // s: how quickly an AI can feather the throttle to hold that gap
    commit:10,            // s an AI waits after a move before the next (each temperament's rest overrides this)
    blockRange:28,
    safeGap:1.6,          // m of clear space they want, front and back, before changing lanes
    riskGap:3,            // m: on the last lap a driver with risk 1 cuts in this much closer than safeGap (overlapping)
    temperaments:{
      steady: {gap:1.4,switchBias:.02, patience:9,  block:.2,noise:.001, rest:14,yield:.9,risk:0},
      charger:{gap:.3, switchBias:.01, patience:3.5,block:.1,noise:.0015,rest:7,yield:.4,risk:.8},
      blocker:{gap:1,  switchBias:.016,patience:7,  block:1, noise:.001, rest:10,yield:.1,risk:.3},
      rookie: {gap:1.2,switchBias:.012,patience:5,  block:.3,noise:.002, rest:9,yield:.9,risk:.6}
    },
    // the 11 rivals, front of the grid first
    field:['steady','blocker','charger','steady','rookie','charger','blocker','steady','rookie','charger','steady']
  }
};
if(typeof module!=='undefined')module.exports=SLIP_CFG;
