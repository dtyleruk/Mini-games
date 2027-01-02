// Slipstream 500 championship: points, standings and season progress. No drawing here, so it can be
// tested headless. The points table and season lengths are in config.js under champ.
const SlipChamp=(()=>{
  // A new season of `races` races for every car on the grid.
  function create(cfg,races){
    const n=cfg.race.cars;
    return {races,done:0,points:Array(n).fill(0),places:Array.from({length:n},()=>Array(n).fill(0)),results:[]};
  }
  // Score one race. order: car indices from the winner down. Returns the points each car gained.
  function record(C,cfg,order){
    const pts=cfg.champ.points,gained=Array(C.points.length).fill(0);
    order.forEach((i,k)=>{gained[i]=pts[k]||0;C.points[i]+=gained[i];C.places[i][k]++});
    C.results.push(order.slice());C.done++;
    return gained;
  }
  // Championship order: most points, then most wins, then most seconds, and so on.
  function table(C){
    return C.points.map((_,i)=>i).sort((a,b)=>{
      if(C.points[b]!==C.points[a])return C.points[b]-C.points[a];
      for(let k=0;k<C.places[a].length;k++)if(C.places[b][k]!==C.places[a][k])return C.places[b][k]-C.places[a][k];
      return a-b;
    });
  }
  const over=C=>C.done>=C.races;
  const place=(C,i)=>table(C).indexOf(i)+1;
  // A saved season, checked before use (anything malformed is ignored).
  function load(json,cfg){
    try{const C=JSON.parse(json),n=cfg.race.cars;
      if(C&&Number.isInteger(C.races)&&C.races>=cfg.champ.minRaces&&C.races<=cfg.champ.maxRaces&&C.done>=0&&C.done<C.races&&C.points.length===n&&C.places.length===n)return C}catch(e){}
    return null;
  }
  return {create,record,table,over,place,load};
})();
if(typeof module!=='undefined')module.exports=SlipChamp;
