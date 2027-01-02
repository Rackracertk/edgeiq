import type {RosterPlayer} from './propBoard.ts'
import type {NBAPlayerGame} from './nbaData.ts'
import type {NFLHistoryRow} from './nflBoxscore.ts'
import type {Fixture} from './scriptSports.ts'
import {teamFor,type TeamSport} from './teamDirectory.ts'

export type ResearchRosterPlayer=RosterPlayer&{rosterUnconfirmed?:true}
type ObservedPlayer={id:string;name:string;team:string;position:string;date:string}
// Only for unpriced research when an entire current team roster is absent.
// Never turn a player observed in an old box score into a confirmed roster member.
export function recentRosterFallback(
 sport:TeamSport,current:RosterPlayer[],games:Fixture[],
 nba:Record<string,NBAPlayerGame[]>,nfl:NFLHistoryRow[],now:number
):ResearchRosterPlayer[]{
 const futureTeams=[...new Map(games.filter(g=>g.state==='pre'&&Date.parse(g.date)>now).flatMap(g=>g.participants).map(t=>[t.id,t])).values()]
 const missing=futureTeams.filter(t=>!current.some(p=>p.teamId===t.id))
 if(!missing.length)return current
 const currentIds=new Set(current.map(p=>p.id)),latest=new Map<string,ObservedPlayer>()
 function add(p:ObservedPlayer){
  const at=Date.parse(p.date)
  if(!p.id||!p.name||!p.team||!Number.isFinite(at)||at>=now)return
  const old=latest.get(p.id)
  if(!old||at>Date.parse(old.date))latest.set(p.id,p)
 }
 if(sport==='NBA')for(const [id,rows] of Object.entries(nba))for(const r of rows){
  const row=r as NBAPlayerGame&{name?:string}
  add({id,name:row.name??'',team:r.team??'',position:r.position??'',date:r.date})
 }
 else for(const r of nfl)add({id:r.playerId,name:r.player,team:r.team,position:r.position??'',date:r.date})
 const maxAge=(sport==='NBA'?8:16)*86400000
 const observed:ResearchRosterPlayer[]=[]
 for(const p of latest.values()){
  if(currentIds.has(p.id)||now-Date.parse(p.date)>maxAge)continue
  const code=teamFor(sport,p.team)?.code
  if(!code)continue
  const team=missing.find(t=>teamFor(sport,t.name)?.code===code||teamFor(sport,t.short)?.code===code)
  if(team)observed.push({id:p.id,name:p.name,teamId:team.id,team:team.name,position:p.position,rosterUnconfirmed:true})
 }
 return [...current,...observed]
}
