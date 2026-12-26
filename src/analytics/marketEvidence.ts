import {parseBox,type Observation} from './publicGameEvidence.ts'
import type {Fixture,ScriptSport} from './scriptSports.ts'
import type {GameValue,Market} from './sportsbookMarkets.ts'

// Explicit box-score aliases. No substring matching of ambiguous "points" or
// fabricated zero when a stat is absent. Only complete combinations are derived.
const map:Partial<Record<ScriptSport,Record<string,string[]>>>={
 WNBA:{points:['pts'],rebounds:['reb'],assists:['ast'],steals:['stl'],blocks:['blk']},
 NCAAB:{points:['pts'],rebounds:['reb'],assists:['ast'],steals:['stl'],blocks:['blk']},
 MLB:{hits:['batting · h'], 'home-runs':['batting · hr'],'total-bases':['batting · tb'],rbis:['batting · rbi'],runs:['batting · r'],'steals-bases':['batting · sb'],'batter-so':['batting · so','batting · k'],'pitcher-so':['pitching · so','pitching · k'],'pitcher-outs':['pitching · outs'],'pitcher-hits':['pitching · h'],'pitcher-walks':['pitching · bb'],'pitcher-er':['pitching · er']},
 NHL:{goals:['skaters · g','forwards · g','defensemen · g'],assists:['skaters · a','forwards · a','defensemen · a'],points:['skaters · pts','forwards · pts','defensemen · pts'],shots:['skaters · s','skaters · sog','forwards · s','defensemen · s'], 'power-play':['skaters · ppp','forwards · ppp','defensemen · ppp'],saves:['goalies · sv'],'goals-allowed':['goalies · ga']},
 SOCCER:{goals:['g','goals'],assists:['a','assists'],shots:['sh','shots'],'shots-on-target':['sot','shots on target'],fouls:['fc','fouls committed']},
}
const clean=(s:string)=>s.toLowerCase().trim().replace(/\s+/g,' ')
function pick(rows:Observation[],keys:string[]){
 const matches=rows.filter(r=>keys.includes(clean(r.category)))
 if(!matches.length)return null
 const v=matches[0].value
 return matches.every(r=>r.value===v)?v:null
}
export function otherMarketValue(sport:ScriptSport,rows:Observation[],market:Market):number|null{
 const keys=map[sport]?.[market.id]??[]
 const basketball=sport==='WNBA'||sport==='NCAAB'
 const p=(id:string)=>pick(rows,map[sport]?.[id]??[])
 if(basketball){
  // Basketball provider sections may be "starters · PTS" or "bench · PTS".
  const unprefixed=rows.map(r=>({...r,category:r.category.split(' · ').at(-1)!}))
  const v=(id:string)=>pick(unprefixed,map[sport]?.[id]??[])
  if(market.id==='threes')return pick(unprefixed,['3pm','3ptm'])
  const parts:Record<string,string[]>={pra:['points','rebounds','assists'],pr:['points','rebounds'],pa:['points','assists']}
  if(parts[market.id]){const data=parts[market.id].map(v);return data.every(x=>x!==null)?data.reduce<number>((a,x)=>a+x!,0):null}
  if(['double-double','triple-double'].includes(market.id)){const data=['points','rebounds','assists','steals','blocks'].map(v);return data.every(x=>x!==null)?Number(data.filter(x=>x!>=10).length>=(market.id==='double-double'?2:3)):null}
  return v(market.id)
 }
 if(market.id==='hrr'){const data=['hits','runs','rbis'].map(p);return data.every(x=>x!==null)?data.reduce<number>((a,x)=>a+x!,0):null}
 if(market.id==='anytime-goal'){const value=p('goals');return value===null?null:Number(value>=1)}
 if(market.id==='goal-assist'){const g=p('goals'),a=p('assists');return g!==null&&a!==null?Number(g+a>=1):null}
 if(sport==='SOCCER')return pick(rows.map(r=>({...r,category:r.category.split(' · ').at(-1)!})),keys)
 return pick(rows,keys)
}
export function otherRecords(rows:Observation[],playerId:string,market:Market,sport:ScriptSport,cutoff:number):GameValue[]{
 const byGame=new Map<string,Observation[]>()
 for(const r of rows){if(r.id!==playerId||Date.parse(r.date)>=cutoff)continue;byGame.set(r.gameId,[...(byGame.get(r.gameId)??[]),r])}
 return [...byGame.values()].flatMap(r=>{const value=otherMarketValue(sport,r,market);return value===null?[]:[{gameId:r[0].gameId,date:r[0].date,value}]}).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
export function parseOtherMarketBox(payload:unknown,game:Fixture,ids:Set<string>){return parseBox(payload,game,ids)}
