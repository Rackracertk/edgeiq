import {mainLineForPlayer,standardReference,type MainLine} from './topProps.ts'
import {buildPropBoard,normalizedName} from './propBoard.ts'
import {shouldExcludeInjury} from './injuryStatus.ts'
import {teamName} from './teamDirectory.ts'
import type {ResearchPlayer} from './gameResearch.ts'
import type {NFLHistoryRow} from './nflBoxscore.ts'
import type {Fixture,Participant} from './scriptSports.ts'
import type {selectMajorOdds} from './majorOdds.ts'

type Snapshot=Parameters<typeof selectMajorOdds>[0]
const definitions={
 player_pass_yds:['Passing Yards',125.5],player_pass_completions:['Passing Completions',12.5],player_pass_attempts:['Passing Attempts',19.5],
 player_pass_tds:['Passing TDs',0.5],player_pass_interceptions:['Interceptions Thrown',0.5],player_pass_longest_completion:['Longest Completion',18.5],
 player_rush_yds:['Rushing Yards',14.5],player_rush_attempts:['Rushing Attempts',4.5],player_rush_tds:['Rushing TDs',0.5],player_rush_longest:['Longest Rush',7.5],
 player_reception_yds:['Receiving Yards',19.5],player_receptions:['Receptions',1.5],player_reception_tds:['Receiving TDs',0.5],player_reception_longest:['Longest Reception',9.5],
 player_sacks:['Sacks',0.5],player_tackles_assists:['Tackles',2.5],player_solo_tackles:['Solo Tackles',1.5],player_assists:['Assisted Tackles',0.5],
 player_defensive_interceptions:['Defensive Interceptions',0.5],player_field_goals:['Field Goals Made',0.5],player_pats:['Extra Points Made',0.5],player_kicking_points:['Kicking Points',3.5],
} as const
const extra=[['Receiving Targets',2.5],['Forced Fumbles',0.5],['Longest Field Goal',19.5]] as const
const categories=[...Object.values(definitions),...extra]
export const NFL_TOP_PROP_CATEGORIES=categories.map(x=>x[0])
type Category=typeof NFL_TOP_PROP_CATEGORIES[number]
type Samples={games:NFLHistoryRow[];results:(number|null)[];n:number;average:number|null;over:number;under:number;push:number}
type Grade={grade:'A'|'B';rank:number;total:number;value:number;appearances:number;games:number;position:string}
export type NFLTopProp={player:ResearchPlayer;game:Fixture;opponent:Participant;category:Category;line:number;market:MainLine|null;score:number;strength:'qualified'|'watch';grade:Grade;leagueAllowed:number;rolePercentile:number;last5:Samples;last10:Samples;last20:Samples;season:Samples;volume:{label:string;value:number};volumeChange:number;components:{form:number;matchup:number;role:number;stability:number}}
type Unqualified={player:ResearchPlayer;game:Fixture;reason:string}
const round=(v:number)=>Math.round(v*10)/10
const mean=(v:number[])=>v.length?v.reduce((a,b)=>a+b,0)/v.length:0
const canonical=(t:string)=>teamName('NFL',t)
export function nflPosition(p:string|undefined){
 const n=(p??'').toUpperCase()
 return ['DE','DT','NT','DL','EDGE'].includes(n)?'DL':['ILB','OLB','LB'].includes(n)?'LB':['DB','CB','S','SS','FS'].includes(n)?'DB':['PK','K'].includes(n)?'K':n==='FB'?'RB':n
}
function volumeFor(c:Category,p:string):{key:string;min:number}|null{
 if(c.startsWith('Passing')||c==='Interceptions Thrown'||c==='Longest Completion')return p==='QB'?{key:'Passing Attempts',min:18}:null
 if(c.startsWith('Rushing')||c==='Longest Rush')return ['QB','RB','WR'].includes(p)?{key:'Rushing Attempts',min:p==='QB'?3:5}:null
 if(c.startsWith('Receiving')||c==='Receptions'||c==='Longest Reception')return ['WR','TE','RB'].includes(p)?{key:'Receiving Targets',min:3}:null
 if(['Sacks','Tackles','Solo Tackles','Assisted Tackles','Defensive Interceptions','Forced Fumbles'].includes(c))return ['DL','LB','DB'].includes(p)?{key:'Tackles',min:2}:null
 return p==='K'?{key:'Kicking Points',min:3}:null
}
const val=(r:NFLHistoryRow,key:string)=>typeof r.stats[key]==='number'&&Number.isFinite(r.stats[key])?r.stats[key]:null
const observed=(rows:NFLHistoryRow[],key:string)=>rows.flatMap(r=>{const v=val(r,key);return v===null?[]:[v]})
const rate=(s:Samples)=>s.n?s.over/s.n:0
function sample(rows:NFLHistoryRow[],category:string,limit:number,line:number):Samples{
 const games=rows.slice(0,limit),results=games.map(r=>val(r,category)),valid=results.filter((v):v is number=>v!==null)
 return {games,results,n:valid.length,average:valid.length?round(mean(valid)):null,over:valid.filter(v=>v>line).length,under:valid.filter(v=>v<line).length,push:valid.filter(v=>v===line).length}
}
// An NFL box score may contain separate passing/rushing/receiving entries.
export function mergeNFLRows(rows:NFLHistoryRow[],roster:ResearchPlayer[],now:number){
 const current=new Map(roster.map(p=>[p.id,p])),merged=new Map<string,NFLHistoryRow>()
 for(const r of rows){
  if(!r.gameId||!r.playerId||!r.team||!r.opponent||!Number.isFinite(Date.parse(r.date))||Date.parse(r.date)>=now||!r.stats)continue
  const p=current.get(r.playerId),position=nflPosition(r.position||(p&&canonical(p.team)===canonical(r.team)?p.position:''))
  const key=r.gameId+'|'+r.playerId,old=merged.get(key)
  if(old&&(canonical(old.team)!==canonical(r.team)||canonical(old.opponent!)!==canonical(r.opponent)))continue
  const item=old??{...r,position,stats:{}}
  for(const [k,v] of Object.entries(r.stats))if(Number.isFinite(v)&&!(k in item.stats))item.stats[k]=v
  if(!item.position&&position)item.position=position
  merged.set(key,item)
 }
 return [...merged.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
// Per-game opponent allowance to the exact position and category. Include
// only games with an observed stat for that position; missing isn't zero.
export function nflPositionAllowance(rows:NFLHistoryRow[],category:Category,position:string){
 const grouped=new Map<string,Map<string,number>>()
 for(const r of rows){
  if(r.position!==position||!r.opponent)continue
  const v=val(r,category);if(v===null)continue
  const team=canonical(r.opponent),games=grouped.get(team)??new Map<string,number>()
  games.set(r.gameId,category.startsWith('Longest ')?Math.max(games.get(r.gameId)??0,v):(games.get(r.gameId)??0)+v);grouped.set(team,games)
 }
 return [...grouped].flatMap(([team,games])=>games.size>=4?[{team,games:games.size,value:mean([...games.values()])}]:[]).sort((a,b)=>a.value-b.value)
}
export function buildNFLTopProps(games:Fixture[],roster:ResearchPlayer[],history:NFLHistoryRow[],snapshot:Snapshot|null,now:number){
 const future=games.filter(g=>g.state==='pre'&&Date.parse(g.date)>now).sort((a,b)=>a.date.localeCompare(b.date))
 const rows=mergeNFLRows(history,roster,now),byPlayer=new Map<string,NFLHistoryRow[]>()
 for(const r of rows){const list=byPlayer.get(r.playerId)??[];list.push(r);byPlayer.set(r.playerId,list)}
 const offers=buildPropBoard(snapshot,future,'NFL',now)
 const peer=new Map<string,number[]>(),defense=new Map<string,ReturnType<typeof nflPositionAllowance>>()
 for(const logs of byPlayer.values()){
  const pos=logs[0]?.position;if(!pos)continue
  const recent=logs.slice(0,12).filter(r=>r.position===pos)
  for(const [category] of categories){const volume=volumeFor(category,pos);if(!volume)continue
   const values=observed(recent,category),usage=observed(recent,volume.key)
   if(values.length<6||usage.length<6||mean(usage)<volume.min)continue
   const key=pos+'|'+category,list=peer.get(key)??[];list.push(mean(values));peer.set(key,list)
  }
 }
 const picks:NFLTopProp[]=[],watchlist:NFLTopProp[]=[],unqualified:Unqualified[]=[],seen=new Set<string>()
 for(const p of roster){
  if(seen.has(p.id))continue
  const game=future.find(g=>g.participants.some(t=>t.id===p.teamId));if(!game)continue
  const pos=nflPosition(p.position)
  if(!categories.some(([c])=>volumeFor(c,pos)))continue
  seen.add(p.id)
  const fail=(reason:string)=>unqualified.push({player:p,game,reason})
  if(shouldExcludeInjury(p.injury)){fail('Availability risk · '+p.injury!.status);continue}
  const opponent=game.participants.find(t=>t.id!==p.teamId)
  if(!opponent){fail('Opponent unverified');continue}
  const logs=(byPlayer.get(p.id)??[]).filter(r=>canonical(r.team)===canonical(p.team)&&r.position===pos),recent=logs.slice(0,12)
  if(logs.length<8){fail('Fewer than 8 completed games with current team');continue}
  const uniqueName=roster.filter(x=>game.participants.some(t=>t.id===x.teamId)&&normalizedName(x.name)===normalizedName(p.name)).length===1
  const main=uniqueName?mainLineForPlayer(offers,p,game,now,definitions):[]
  const candidates:NFLTopProp[]=[]
  for(const [category,floor] of categories){
   const volume=volumeFor(category,pos);if(!volume)continue
   const vals=observed(recent,category),usage=observed(recent,volume.key),latestUsage=observed(recent.slice(0,5),volume.key)
   if(vals.length<8||vals.length/recent.length<.8||usage.length<8||latestUsage.length!==5)continue
   const baseline=mean(usage),recentVolume=mean(latestUsage),avg=mean(vals)
   if(baseline<volume.min||recentVolume<volume.min||recentVolume<baseline*.8)continue
   const market=main.find(m=>m.category===category)??null
   // NFL plays weekly. For 8–9 valid games use the same fixed neutral
   // midpoint as NBA, with an explicit minimum sample rather than a ladder.
   const sorted=[...vals].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2)
   const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
   const center=standardReference(vals)??Math.floor((median+avg)/2)+.5
   const line=market?.line??center
   if(line<floor||line<avg*.8||line>avg*1.35)continue
   const key=pos+'|'+category,group=peer.get(key)??[]
   if(group.length<6)continue
   const role=(group.filter(v=>v<avg).length+group.filter(v=>v===avg).length/2)/group.length
   if(role<.5)continue
   if(!defense.has(key))defense.set(key,nflPositionAllowance(rows,category,pos))
   const allowed=defense.get(key)!,match=allowed.find(r=>r.team===canonical(opponent.name)||r.team===canonical(opponent.short))
   if(!match||allowed.length<10)continue
   const lower=allowed.filter(r=>r.value<match.value).length,tied=allowed.filter(r=>r.value===match.value).length,percentile=(lower+(tied-1)/2)/(allowed.length-1)
   const leagueAllowed=mean(allowed.map(r=>r.value));if(percentile<.6||match.value<=leagueAllowed)continue
   const last5=sample(logs,category,5,line),last10=sample(logs,category,10,line),last20=sample(logs,category,20,line),season=sample(logs,category,logs.length,line)
   if(last5.n!==5||last10.n<8||last20.n<8)continue
   const strong=rate(last5)>=.6&&rate(last10)>=.6&&rate(last20)>=.55
   if(!strong&&(rate(last5)<.4||rate(last10)<.5||rate(last20)<.45))continue
   const form=45*(.25*rate(last5)+.45*rate(last10)+.3*rate(last20)),matchup=25*percentile,roleScore=15*role,stability=15*(.65*Math.min(1,recentVolume/baseline)+.35*Math.min(1,last20.n/12))
   candidates.push({player:p,game,opponent,category,line,market,score:Math.round(form+matchup+roleScore+stability),strength:strong?'qualified':'watch',grade:{grade:percentile>=.8?'A':'B',rank:lower+1,total:allowed.length,value:round(match.value),appearances:match.games,games:match.games,position:pos},leagueAllowed:round(leagueAllowed),rolePercentile:Math.round(role*100),last5,last10,last20,season,volume:{label:volume.key+' / game (L5)',value:round(recentVolume)},volumeChange:round(recentVolume-baseline),components:{form:round(form),matchup:round(matchup),role:round(roleScore),stability:round(stability)}})
  }
  const best=candidates.sort((a,b)=>Number(b.strength==='qualified')-Number(a.strength==='qualified')||Number(!!b.market)-Number(!!a.market)||b.score-a.score||rate(b.last10)-rate(a.last10))[0]
  if(best)(best.strength==='qualified'?picks:watchlist).push(best);else fail('No strong form + favorable positional matchup at a normal-size line')
 }
 const order=(a:NFLTopProp,b:NFLTopProp)=>b.score-a.score||rate(b.last10)-rate(a.last10)||a.player.name.localeCompare(b.player.name)
 return {picks:picks.sort(order),watchlist:watchlist.sort(order),unqualified,players:seen.size,games:future.length,verified:[...picks,...watchlist].filter(p=>p.market).length}
}
