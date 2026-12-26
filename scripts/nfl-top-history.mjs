// Publish full NFL positional history from existing completed box scores.
// Do not fill missing categories with zero or infer historical team membership.
export function nflTopHistoryPublication(cache,generatedAt){
 if(cache?.version!==1||!cache.nfl||!Number.isFinite(Date.parse(generatedAt)))return null
 const before=Date.parse(generatedAt),rows=[]
 for(const [gameId,game] of Object.entries(cache.nfl)){
  if(!Number.isFinite(Date.parse(game.date))||Date.parse(game.date)>=before||!Array.isArray(game.rows))continue
  const merged=new Map()
  for(const row of game.rows){
   if(String(row.gameId)!==gameId||!row.playerId||!row.team||!row.opponent||!row.stats||Date.parse(row.date)!==Date.parse(game.date))continue
   const stats=Object.fromEntries(Object.entries(row.stats).filter(([k,v])=>k&&typeof v==='number'&&Number.isFinite(v)))
   if(!Object.keys(stats).length)continue
   const id=String(row.playerId),old=merged.get(id)??{gameId,date:row.date,playerId:id,player:row.player,team:row.team,opponent:row.opponent,position:row.position??'',stats:{}}
   if(old.team!==row.team||old.opponent!==row.opponent)continue
   for(const [k,v] of Object.entries(stats))if(!(k in old.stats))old.stats[k]=v
   if(!old.position&&row.position)old.position=row.position
   merged.set(id,old)
  }
  rows.push(...merged.values())
 }
 return rows.length?{schemaVersion:1,generatedAt,source:'ESPN completed NFL box scores, cached by EDGEIQ',rows}:null
}
