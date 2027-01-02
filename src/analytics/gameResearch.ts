import {getNBAGamePropValue,type NBAPlayerGame} from './nbaData.ts'
import {asDefensePosition,type DefenseRow} from './defensiveMatchups.ts'
import type {RosterPlayer} from './propBoard'
import {injuryAvailability,type InjuryReport} from './injuryStatus.ts'
import {teamName} from './teamDirectory.ts'

export type ResearchGame=NBAPlayerGame & {teamId?:string; starter?:boolean}
export type ResearchHistory=Record<string,ResearchGame[]>
export type ResearchPlayer=RosterPlayer & {injury?:InjuryReport; starter?:boolean}
export function recentBefore(rows:ResearchGame[],before:string) {
 const cutoff=Date.parse(before)
 return [...new Map(rows.filter(r=>Number.isFinite(Date.parse(r.date))&&Date.parse(r.date)<cutoff)
 .map(r=>[r.gameId??r.date,r])).values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
export function mean(values:(number|null|undefined)[]) {
 const valid=values.filter((v):v is number=>typeof v==='number'&&Number.isFinite(v))
 return valid.length?Math.round(valid.reduce((s,v)=>s+v,0)/valid.length*10)/10:null
}
export function sample(rows:ResearchGame[],category:string,limit:number,line:number|null) {
 const games=rows.slice(0,limit)
 const results=games.map(g=>getNBAGamePropValue(g,category))
 const valid=results.filter((v):v is number=>v!==null)
 const over=line===null?null:valid.filter(v=>v>line).length
 const under=line===null?null:valid.filter(v=>v<line).length
 return {games,results,n:valid.length,average:mean(valid),over,under,push:line===null?null:valid.filter(v=>v===line).length}
}
export function splitLineup(players:ResearchPlayer[],history:ResearchHistory,before:string,confirmed:string[],priorStarters:string[],historical=false) {
 const minutes=(p:ResearchPlayer)=>mean(recentBefore(history[p.id]??[],before).filter(g=>g.teamId===p.teamId||teamName('NBA',g.team??'')===teamName('NBA',p.team)).slice(0,5).map(g=>g.minutes))
 const ranked=[...players].sort((a,b)=>(minutes(b)??-1)-(minutes(a)??-1)||a.name.localeCompare(b.name))
 const actual=ranked.filter(p=>confirmed.includes(p.id))
 if(confirmed.length===5&&actual.length===5)return {starters:actual,bench:ranked.filter(p=>!confirmed.includes(p.id)),unavailable:[],kind:'confirmed' as const}
 if(historical)return {starters:[],bench:ranked,unavailable:[],kind:'unknown' as const}
 const unavailable=ranked.filter(p=>p.injury&&injuryAvailability(p.injury.status)==='unavailable')
 const available=ranked.filter(p=>!unavailable.includes(p))
 // Last-game starter evidence takes precedence. Fill vacant slots from recent same-team minutes.
 const eligible=available.filter(p=>priorStarters.includes(p.id)||minutes(p)!==null)
 const starters=eligible.sort((a,b)=>Number(priorStarters.includes(b.id))-Number(priorStarters.includes(a.id))||(minutes(b)??-1)-(minutes(a)??-1)).slice(0,5)
 return {starters,bench:available.filter(p=>!starters.includes(p)),unavailable,kind:starters.length===5?'projected' as const:'partial' as const}
}
export function matchupGrade(rows:DefenseRow[],opponent:string,position:string) {
 const pos=asDefensePosition(position)
 const ordered=rows.filter(r=>r.position===pos&&r.allowedPerAppearance!=null).sort((a,b)=>a.allowedPerAppearance!-b.allowedPerAppearance!)
 const row=ordered.find(r=>teamName('NBA',r.team)===teamName('NBA',opponent))
 if(!row||ordered.length<10)return null
 const value=row.allowedPerAppearance!
 const lower=ordered.filter(r=>r.allowedPerAppearance!<value).length
 const tied=ordered.filter(r=>r.allowedPerAppearance===value).length
 const percentile=(lower+(tied-1)/2)/(ordered.length-1)
 const grade=percentile>=.8?'A':percentile>=.6?'B':percentile>=.4?'C':percentile>=.2?'D':'F'
 return {grade,rank:lower+1,total:ordered.length,value,appearances:row.appearances,games:row.distinctGames??row.games,position:pos}
}
export function boxLineups(payload:any) {
 const result:Record<string,{players:ResearchPlayer[];starters:string[]}>= {}
 for(const side of payload?.boxscore?.players??[]) {
  const teamId=String(side.team?.id??'')
  if(!teamId)continue
  const athletes=(side.statistics??[]).flatMap((g:any)=>g.athletes??[])
  const map=new Map<string,ResearchPlayer>()
  const starters=new Set<string>()
  for(const a of athletes) {
   const id=String(a.athlete?.id??''),name=String(a.athlete?.displayName??a.athlete?.fullName??'')
   if(!id||!name)continue
   map.set(id,{id,name,teamId,team:String(side.team?.displayName??''),position:String(a.athlete?.position?.abbreviation??'')})
   if(a.starter===true)starters.add(id)
  }
  result[teamId]={players:[...map.values()],starters:starters.size===5?[...starters]:[]}
 }
 return result
}
