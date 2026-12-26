import {getNBAGamePropValue} from './nbaData.ts'
import {buildDefenseRankings,asDefensePosition} from './defensiveMatchups.ts'
import {matchupGrade,recentBefore,mean,sample,type ResearchHistory,type ResearchPlayer} from './gameResearch.ts'
import {shouldExcludeInjury} from './injuryStatus.ts'
import {buildPropBoard,normalizedName,type BoardOffer} from './propBoard.ts'
import {noVigProbability} from './verifiedMarkets.ts'
import {selectMajorOdds} from './majorOdds.ts'
import type {Fixture,Participant} from './scriptSports.ts'
import {teamName} from './teamDirectory.ts'

type Snapshot=Parameters<typeof selectMajorOdds>[0]
const definitions={
 player_points:['Points',8.5],player_rebounds:['Rebounds',3.5],player_assists:['Assists',2.5],player_threes:['3-Pointers Made',1.5],
 player_points_rebounds_assists:['PRA',14.5],player_points_assists:['Points + Assists (PA)',11.5],player_points_rebounds:['Points + Rebounds (PR)',11.5],
 player_rebounds_assists:['Assists + Rebounds (AR)',5.5],player_steals:['Steals',0.5],player_blocks:['Blocks',0.5],
 player_blocks_steals:['Steals + Blocks (SB)',1.5],player_field_goals:['Field Goals Made',3.5],player_frees_made:['Free Throws Made',1.5],
 player_frees_attempts:['Free Throw Attempts',2.5],
} as const
export const TOP_PROP_CATEGORIES=Object.values(definitions).map(x=>x[0])
type Category=typeof TOP_PROP_CATEGORIES[number]
export type MainLine={category:string;line:number;books:string[];book:string;observedAt:string;odds:number}
type Grade=NonNullable<ReturnType<typeof matchupGrade>>
type Samples=ReturnType<typeof sample>
export type TopProp={player:ResearchPlayer;game:Fixture;opponent:Participant;category:Category;line:number;market:MainLine|null;score:number;strength:'qualified'|'watch';grade:Grade;leagueAllowed:number;rolePercentile:number;minutes:number;minutesChange:number;last5:Samples;last10:Samples;last20:Samples;season:Samples;volume:{label:string;value:number}|null;components:{form:number;matchup:number;role:number;stability:number}}
export type Unqualified={player:ResearchPlayer;game:Fixture;reason:string}
export type TopPropBoard={picks:TopProp[];watchlist:TopProp[];unqualified:Unqualified[];players:number;verified:number;games:number}
const round=(v:number)=>Math.round(v*10)/10
const median=(values:number[])=>{const x=[...values].sort((a,b)=>a-b),mid=Math.floor(x.length/2);return x.length%2?x[mid]:(x[mid-1]+x[mid])/2}
const rate=(s:Samples)=>s.n?(s.over??0)/s.n:0
const pct=(v:number)=>Math.round(v*100)
const sameTeam=(p:ResearchPlayer,r:ResearchHistory[string][number])=>r.teamId===p.teamId||teamName('NBA',r.team??'')===teamName('NBA',p.team)
function values(rows:ResearchHistory[string],category:Category){return rows.flatMap(r=>{const v=getNBAGamePropValue(r,category);return v===null?[]:[v]})}
// Choose a neutral reference before evaluating hits. Never optimize the line to
// maximize hit rate. It is not a book quote and cannot be shown as one.
export function standardReference(vals:number[]):number|null {
 if(vals.length<10)return null
 return Math.floor((median(vals)+vals.reduce((s,v)=>s+v,0)/vals.length)/2)+0.5
}
export function mainLineForPlayer(offers:BoardOffer[],player:ResearchPlayer,game:Fixture,now:number,marketDefinitions:Record<string,readonly [string,number]>=definitions):MainLine[] {
 const groups=new Map<string,Map<string,BoardOffer>>()
 for(const o of offers){
  const def=marketDefinitions[o.market]
  if(!def||o.game.id!==game.id||normalizedName(o.player)!==normalizedName(player.name)||o.binary||!o.over||!o.under||o.line<def[1])continue
  if([o.over,o.under].some(q=>{const t=Date.parse(q.observedAt);return !Number.isFinite(t)||t<now-15*60000||t>now+60000||q.participantId&&q.participantId!==player.id}))continue
  if(Math.abs(Date.parse(o.over.observedAt)-Date.parse(o.under.observedAt))>5*60000)continue
  const p=noVigProbability(o.over.odds??0,o.under.odds??0,'over')
  if(p===null||p<.35||p>.65||Math.abs(o.over.odds??0)>220||Math.abs(o.under.odds??0)>220)continue
  const category=def[0],book=o.book.trim().toLowerCase()
  const byBook=groups.get(category)??new Map<string,BoardOffer>();groups.set(category,byBook)
  // A book contributes only its most balanced full-game line, rather than a ladder.
  const prev=byBook.get(book)
  const balance=(x:BoardOffer)=>Math.abs(noVigProbability(x.over!.odds!,x.under!.odds!,'over')!-.5)
  if(!prev||balance(o)<balance(prev)||balance(o)===balance(prev)&&Date.parse(o.over.observedAt)>Date.parse(prev.over!.observedAt))byBook.set(book,o)
 }
 return [...groups].flatMap(([category,byBook])=>{
  const byLine=new Map<number,BoardOffer[]>()
  for(const o of byBook.values())byLine.set(o.line,[...(byLine.get(o.line)??[]),o])
  const center=median([...byBook.values()].map(o=>o.line))
  const chosen=[...byLine].sort((a,b)=>b[1].length-a[1].length||Math.abs(a[0]-center)-Math.abs(b[0]-center)||b[0]-a[0])[0]
  if(!chosen)return []
  const [line,matched]=chosen
  const best=matched.sort((a,b)=>b.over!.odds!-a.over!.odds!)[0]
  return [{category,line,books:matched.map(o=>o.book).sort(),book:best.book,observedAt:best.over!.observedAt,odds:best.over!.odds!}]
 })
}
export function buildTopProps(games:Fixture[],roster:ResearchPlayer[],history:ResearchHistory,snapshot:Snapshot|null,now:number):TopPropBoard {
 const future=games.filter(g=>g.state==='pre'&&Date.parse(g.date)>now).sort((a,b)=>a.date.localeCompare(b.date))
 const before=new Date(now).toISOString()
 const past=Object.fromEntries(Object.entries(history).map(([id,rows])=>[id,recentBefore(rows,before)]))
 const offers=buildPropBoard(snapshot,future,'NBA',now)
 const defense=new Map(TOP_PROP_CATEGORIES.map(c=>[c,buildDefenseRankings(past,c,0,'over').byPosition]))
 // Peer comparison identifies useful skills instead of choosing whichever tiny
 // threshold happened to clear most often. Compare like-position active players.
 const peer=new Map<string,number[]>()
 for(const rows of Object.values(past)){
  if(rows.length<10)continue
  const recent=rows.slice(0,20),pos=asDefensePosition(recent[0]?.position)
  if(!pos||(mean(recent.map(g=>g.minutes))??0)<12)continue
  for(const c of TOP_PROP_CATEGORIES){
   const vals=values(recent,c);if(vals.length<10)continue
   const key=pos+'|'+c;const list=peer.get(key)??[];list.push(vals.reduce((a,b)=>a+b,0)/vals.length);peer.set(key,list)
  }
 }
 const picks:TopProp[]=[],watchlist:TopProp[]=[],unqualified:Unqualified[]=[]
 const seen=new Set<string>()
 for(const p of roster){
  if(seen.has(p.id))continue
  const game=future.find(g=>g.participants.some(t=>t.id===p.teamId))
  if(!game)continue
  seen.add(p.id)
  const fail=(reason:string)=>unqualified.push({player:p,game,reason})
  if(shouldExcludeInjury(p.injury)){fail('Availability risk · '+p.injury!.status);continue}
  const opponent=game.participants.find(t=>t.id!==p.teamId),position=asDefensePosition(p.position)
  if(!opponent||!position){fail('Position or opponent unverified');continue}
  const rows=(past[p.id]??[]).filter(r=>sameTeam(p,r)),recent=rows.slice(0,20)
  if(rows.length<10){fail('Fewer than 10 completed games with current team');continue}
  const minutes=mean(recent.slice(0,5).map(g=>g.minutes)),baselineMinutes=mean(recent.map(g=>g.minutes))
  if(minutes===null||baselineMinutes===null||minutes<12||minutes<baselineMinutes*.8){fail('Insufficient or declining playing time');continue}
  // Names must resolve uniquely within the matchup before accepting a quote.
  const uniqueName=roster.filter(x=>game.participants.some(t=>t.id===x.teamId)&&normalizedName(x.name)===normalizedName(p.name)).length===1
  const main=uniqueName?mainLineForPlayer(offers,p,game,now):[]
  const candidates:TopProp[]=[]
  for(const [category,floor] of Object.values(definitions)){
   const vals=values(recent,category)
   if(vals.length<10)continue
   const avg=vals.reduce((a,b)=>a+b,0)/vals.length,center=standardReference(vals)
   if(center===null)continue
   const market=main.find(m=>m.category===category)??null
   const line=market?.line??center
   // A low book line for an elite player may be a mislabeled ladder entry.
   // Disallow thresholds materially below typical recent output.
   if(line<floor||line<avg*.8||line>avg*1.35)continue
   const group=peer.get(position+'|'+category)??[]
   if(group.length<10)continue
   const role=(group.filter(v=>v<avg).length+group.filter(v=>v===avg).length/2)/group.length
   if(role<.5)continue
   const volume=category==='3-Pointers Made'?{label:'3PA / game',value:mean(recent.map(r=>r.threePointAttempts))}:category==='Points'||category==='Field Goals Made'?{label:'FGA / game',value:mean(recent.map(r=>r.fieldGoalAttempts))}:null
   if(category==='3-Pointers Made'&&(volume?.value??0)<3)continue
   if((category==='Steals'||category==='Blocks')&&avg<.9)continue
   const defenseRows=defense.get(category)?.[position]??[],grade=matchupGrade(defenseRows,opponent.name,p.position)
   if(!grade||!['A','B'].includes(grade.grade))continue
   const leagueAllowed=mean(defenseRows.map(r=>r.allowedPerAppearance))
   if(leagueAllowed===null||grade.value<=leagueAllowed)continue
   const last5=sample(rows,category,5,line),last10=sample(rows,category,10,line),last20=sample(rows,category,20,line),season=sample(rows,category,rows.length,line)
   if(last5.n!==5||last10.n!==10||last20.n<10)continue
   const strong=rate(last5)>=.6&&rate(last10)>=.6&&rate(last20)>=.55
   // Secondary research only: favorable role/matchup but less convincing form.
   if(!strong&&(rate(last5)<.4||rate(last10)<.5||rate(last20)<.45))continue
   const form=45*(.25*rate(last5)+.45*rate(last10)+.30*rate(last20))
   const matchup=25*(grade.rank-1)/(grade.total-1)
   const roleScore=15*role
   const stability=15*(.65*Math.min(1,minutes/baselineMinutes)+.35*Math.min(1,last20.n/20))
   const score=Math.round(form+matchup+roleScore+stability)
   candidates.push({player:p,game,opponent,category,line,market,score,strength:strong?'qualified':'watch',grade,leagueAllowed,rolePercentile:pct(role),minutes,minutesChange:round(minutes-baselineMinutes),last5,last10,last20,season,volume:volume&&volume.value!==null?{label:volume.label,value:volume.value}:null,components:{form:round(form),matchup:round(matchup),role:round(roleScore),stability:round(stability)}})
  }
  // Favor an actual qualifying standard offer if one exists, otherwise
  // show the highest-supported neutral benchmark, explicitly not a quote.
  const best=candidates.sort((a,b)=>Number(b.strength==='qualified')-Number(a.strength==='qualified')||Number(!!b.market)-Number(!!a.market)||b.score-a.score||rate(b.last10)-rate(a.last10)||b.rolePercentile-a.rolePercentile)[0]
  if(best)(best.strength==='qualified'?picks:watchlist).push(best);else fail('No strong form + favorable positional matchup at a normal-size line')
 }
 const order=(a:TopProp,b:TopProp)=>b.score-a.score||rate(b.last10)-rate(a.last10)||a.player.name.localeCompare(b.player.name)
 picks.sort(order);watchlist.sort(order)
 return {picks,watchlist,unqualified,players:seen.size,verified:[...picks,...watchlist].filter(p=>p.market).length,games:future.length}
}
