import {useEffect,useMemo,useState} from 'react'
import {buildDefenseRankings} from './analytics/defensiveMatchups'
import {boxLineups,matchupGrade,recentBefore,sample,splitLineup,type ResearchHistory,type ResearchPlayer} from './analytics/gameResearch'
import {normalizeEvents,clean,type Fixture,type Participant} from './analytics/scriptSports'
import {findInjury} from './analytics/injuryStatus'
import {loadInjuryReport,type InjuryData} from './analytics/injuryCenter'
import type {Direction} from './analytics/hitRates'
import './GameLineupBrowser.css'

const endpoint='https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
type RosterPublication={schemaVersion:number;generatedAt:string;NBA:Record<string,{name:string;teamId:string;teamName:string;team:string;position:string}>}
type Boxes=ReturnType<typeof boxLineups>
type Props={initialGame?:Fixture;history:ResearchHistory;historyLoading:boolean;category:string;line:number;direction:Direction;selectedId:string;selectedGameId?:string;onSelect:(player:ResearchPlayer,game:Fixture)=>void;onDirectory:()=>void}
const et=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
const format=(v:number|null|undefined)=>v==null?'—':String(v)
const time=(v:string)=>new Date(v).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'
const gameStatus=(g:Fixture)=>g.state==='pre'?'Scheduled':g.status
const historical=(g:Fixture)=>g.state!=='pre'||Date.parse(g.date)<=Date.now()
async function json<T>(url:string,signal:AbortSignal):Promise<T>{
 const response=await fetch(url,{signal,cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status)
 return await response.json() as T
}
async function bounded<T>(promise:Promise<T>,ms:number):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined
 try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Request timed out')),ms)})])}finally{clearTimeout(timer)}
}
async function limited<T,R>(items:T[],fn:(item:T)=>Promise<R>):Promise<R[]>{
 const results:R[]=[]
 for(let i=0;i<items.length;i+=5)results.push(...await Promise.all(items.slice(i,i+5).map(fn)))
 return results
}
function rosterRows(p:RosterPublication):ResearchPlayer[]{
 if(p.schemaVersion!==1||!p.NBA||!Number.isFinite(Date.parse(p.generatedAt)))throw Error('Invalid roster publication')
 if(Date.now()-Date.parse(p.generatedAt)>18*3600000||Date.parse(p.generatedAt)>Date.now()+60000)throw Error('Roster publication stale')
 return Object.entries(p.NBA).flatMap(([id,a])=>a.name&&a.teamId?[{id,name:a.name,teamId:String(a.teamId),team:a.teamName??a.team,position:a.position??''}]:[])
}
type TeamLineup={team:Participant;opponent:Participant;lineup:ReturnType<typeof splitLineup>}
function lineupFor(game:Fixture,roster:ResearchPlayer[],history:ResearchHistory,boxes:Boxes,previous:Record<string,string[]>,report:InjuryData|null):TeamLineup[]{
 const past=historical(game)
 const sides=game.participants.slice().sort((a,b)=>Number(a.homeAway==='home')-Number(b.homeAway==='home'))
 return sides.map(team=>{
  const actual=boxes[team.id],current=roster.filter(p=>p.teamId===team.id)
  const source=past?(actual?.players??[]):current
  const players=source.map(p=>({...p,position:p.position||current.find(c=>c.id===p.id)?.position||'',injury:!past&&report?.available?findInjury(report.injuries,p.id,p.name,p.team,p.teamId):undefined}))
  return {team,opponent:sides.find(t=>t.id!==team.id)!,lineup:splitLineup(players,history,game.date,past?(actual?.starters??[]):[],previous[team.id]??[],past)}
 })
}
function LineupCard({p,game,opponent,history,category,line,direction,defense,selected,onSelect}:{p:ResearchPlayer;game:Fixture;opponent:Participant;history:ResearchHistory;category:string;line:number;direction:Direction;defense:ReturnType<typeof buildDefenseRankings>;selected:boolean;onSelect:()=>void}){
 const rows=recentBefore(history[p.id]??[],game.date)
 const l5=sample(rows,category,5,line),l10=sample(rows,category,10,line)
 const ds=defense.byPosition,grade=matchupGrade([...ds.G,...ds.F,...ds.C],opponent.name,p.position)
 const hits=(s:ReturnType<typeof sample>)=>direction==='over'?s.over:s.under
 return <button type="button" className={'gl-card'+(selected?' selected':'')} aria-pressed={selected} onClick={onSelect}>
  <div className="gl-player-head"><img src={'https://a.espncdn.com/i/headshots/nba/players/full/'+encodeURIComponent(p.id)+'.png'} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/><div><strong>{p.name}</strong><small>{p.position||'—'}{p.injury?' · '+p.injury.status:''}</small></div>{grade&&<span className={'gl-grade gl-grade-'+grade.grade} title={grade.position+' allowance rank '+grade.rank+'/'+grade.total+' · '+grade.value+' per appearance · '+grade.appearances+' appearances'} aria-label={'Matchup grade '+grade.grade}>{grade.grade}</span>}</div>
  <div className="gl-averages"><div><small>L5 AVG</small><b>{format(l5.average)}</b><small>{l5.n?format(hits(l5))+'/'+l5.n+' hits':'—'}</small></div><div><small>L10 AVG</small><b>{format(l10.average)}</b><small>{l10.n?format(hits(l10))+'/'+l10.n+' hits':'—'}</small></div></div>
  <div className="gl-trends" aria-label="Recent game results, newest first">{l10.results.length?l10.results.map((v,i)=><span key={i} className={v===null?'neutral':v===line?'push':(direction==='over'?v>line:v<line)?'hit':'miss'} title={l10.games[i]?.date?.slice(0,10)+' · '+format(v)}>{format(v)}</span>):<small>No game history</small>}</div>
  <div className="gl-card-foot">{grade?<small>{grade.rank}/{grade.total} rank · {grade.value} allowed</small>:<small>Grade unavailable</small>}<span>{selected?'Selected':'Research ›'}</span></div>
 </button>
}
export default function GameLineupBrowser({initialGame,history,historyLoading,category,line,direction,selectedId,selectedGameId,onSelect,onDirectory}:Props){
 const [day,setDay]=useState(et(initialGame?new Date(initialGame.date):new Date())),[games,setGames]=useState<Fixture[]>(initialGame?[initialGame]:[]),[gameId,setGameId]=useState(initialGame?.id??''),[query,setQuery]=useState(''),[revision,setRevision]=useState(0),[roster,setRoster]=useState<ResearchPlayer[]>([]),[rosterReady,setRosterReady]=useState(false),[boxes,setBoxes]=useState<Record<string,Boxes>>({}),[previous,setPrevious]=useState<Record<string,string[]>>({}),[report,setReport]=useState<InjuryData|null>(null),[loading,setLoading]=useState(true),[loadingLineup,setLoadingLineup]=useState(false),[issues,setIssues]=useState<string[]>([]),[expandedBench,setExpandedBench]=useState<Record<string,boolean>>({})
 useEffect(()=>{
  let active=true;const c=new AbortController();const timeout=setTimeout(()=>c.abort(),18000)
  setRosterReady(false);setRoster([]);setReport(null);setIssues([])
  const fail=(msg:string)=>{if(active)setIssues(v=>[...v,msg])}
  void Promise.allSettled([
   json<RosterPublication>('/edgeiq-current-rosters.json',c.signal).then(p=>{const rows=rosterRows(p);if(!rows.length)throw Error();if(active)setRoster(rows)}).catch(()=>fail('Published roster unavailable; checking team rosters.')),
   bounded(loadInjuryReport('NBA'),16000).then(p=>{if(active)setReport(p);if(!p.available)fail('Injury feed unavailable; starter projections may be incomplete.')}).catch(()=>fail('Injury feed unavailable.'))
  ]).finally(()=>{clearTimeout(timeout);if(active)setRosterReady(true)})
  return()=>{active=false;c.abort();clearTimeout(timeout)}
 },[revision])
 useEffect(()=>{
  let active=true;const c=new AbortController();const timer=setTimeout(()=>c.abort(),15000)
  setLoading(true);setGames([]);setBoxes({});setPrevious({});setExpandedBench({})
  void json<unknown>(endpoint+'/scoreboard?dates='+day.replaceAll('-','')+'&limit=100',c.signal).then(p=>{if(!active)return;const list=normalizeEvents(p,'NBA','basketball/nba').sort((a,b)=>a.date.localeCompare(b.date));setGames(list);setGameId(id=>id==='all'||list.some(g=>g.id===id)?id:list[0]?.id??'')}).catch(()=>{if(active)setIssues(v=>[...v,'Schedule unavailable. Try refreshing.'])}).finally(()=>{clearTimeout(timer);if(active)setLoading(false)})
  return()=>{active=false;c.abort();clearTimeout(timer)}
 },[day,revision])
 const searching=!!query.trim()
 const slate=useMemo(()=>games.filter(g=>searching||gameId==='all'||g.id===gameId),[games,gameId,searching])
 useEffect(()=>{
  if(!slate.length||!rosterReady)return
  let active=true;const c=new AbortController();const timeout=setTimeout(()=>c.abort(),25000);setLoadingLineup(true)
  const participants=[...new Map(slate.filter(g=>!historical(g)).flatMap(g=>g.participants).map(t=>[t.id,t])).values()]
  const needed=participants.filter(t=>!roster.some(p=>p.teamId===t.id))
  async function load(){
   const [actual,fresh,prior]=await Promise.all([
    limited(slate.filter(historical),async g=>{try{return [g.id,boxLineups(await json(endpoint+'/summary?event='+encodeURIComponent(g.eventId),c.signal))] as const}catch{return [g.id,{}] as const}}),
    limited(needed,async team=>{try{const p=await json<{athletes?:any[]}>(endpoint+'/teams/'+encodeURIComponent(team.id)+'/roster',c.signal)
      const rows=(p.athletes??[]).flatMap(a=>Array.isArray(a.items)?a.items:[a]).flatMap(a=>a.id&&a.displayName?[{id:String(a.id),name:String(a.displayName),teamId:team.id,team:team.name,position:String(a.position?.abbreviation??'')}]:[])
      return rows.length>=5?[team.id,rows] as const:null}catch{return null}}),
    limited(participants,async team=>{const g=slate.find(x=>x.participants.some(t=>t.id===team.id))
      const prev=Object.values(history).flatMap(rows=>recentBefore(rows,g?.date??new Date().toISOString()).filter(r=>r.teamId===team.id||clean(r.team)===clean(team.name))).sort((a,b)=>b.date.localeCompare(a.date))[0]
      if(!prev?.gameId)return [team.id,[]] as const
      try{const b=boxLineups(await json(endpoint+'/summary?event='+encodeURIComponent(prev.gameId),c.signal));return [team.id,b[team.id]?.starters??[]] as const}catch{return [team.id,[]] as const}})
   ])
   if(!active)return
   setBoxes(old=>({...old,...Object.fromEntries(actual)}));setPrevious(old=>({...old,...Object.fromEntries(prior)}))
   if(needed.length){const validated=fresh.filter((x):x is NonNullable<typeof x>=>x!==null);setRoster(old=>[...old.filter(p=>!needed.some(t=>t.id===p.teamId)),...validated.flatMap(x=>x[1])]);if(validated.length<needed.length)setIssues(v=>[...v,'Some roster feeds unavailable.'])}
  }
  void load().finally(()=>{clearTimeout(timeout);if(active)setLoadingLineup(false)})
  return()=>{active=false;c.abort();clearTimeout(timeout)}
 // Fetched roster updates are the result, not a new request trigger.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[slate,rosterReady,history])
 const defense=useMemo(()=>buildDefenseRankings(Object.fromEntries(Object.entries(history).map(([id,rows])=>[id,rows.filter(r=>Number.isFinite(Date.parse(r.date))&&et(new Date(r.date))<day)])),category,line,direction),[history,day,category,line,direction])
 const display=useMemo(()=>slate.map(game=>({game,teams:lineupFor(game,roster,history,boxes[game.id]??{},previous,report)})),[slate,roster,history,boxes,previous,report])
 const playerMatches=(p:ResearchPlayer)=>!query.trim()||clean(p.name+' '+p.team+' '+p.position).includes(clean(query))
 const matching=display.filter(({teams})=>!query.trim()||teams.some(({team,lineup})=>clean(team.name+' '+team.short).includes(clean(query))||[...lineup.starters,...lineup.bench,...lineup.unavailable].some(playerMatches)))
 // Keep the displayed analyzer linked to the active matchup; never override a
 // player who was deliberately picked from its roster (including a player with no logs).
 useEffect(()=>{
  if(query.trim()||gameId==='all'||!display.length||historyLoading)return
  const first=display[0];const players=first.teams.flatMap(t=>[...t.lineup.starters,...t.lineup.bench,...t.lineup.unavailable])
  const selected=players.find(p=>p.id===selectedId)
  if(selected&&selectedGameId===first.game.id)return
  const candidate=selected??first.teams[0]?.lineup.starters[0]??players[0]
  if(candidate)onSelect(candidate,first.game)
 },[display,gameId,historyLoading,onSelect,query,selectedGameId,selectedId])
 const changeGame=(id:string)=>{setGameId(id);setQuery('')}
 return <section className="panel gl-browser" aria-label="Game lineups">
  <div className="gl-heading"><div><h2>Choose a game</h2><p>Select a player to open their advanced research below.</p></div><button type="button" className="gl-text-btn" onClick={onDirectory}>All players directory</button></div>
  <div className="gl-controls"><label>Slate date (ET)<input type="date" value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setGameId('');setQuery('')}}}/></label><label>Find player or team<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search any player on the slate…"/></label><button type="button" onClick={()=>setRevision(v=>v+1)}>Refresh lineups</button></div>
  <nav className="gl-game-strip" aria-label="Choose matchup">{games.map(g=><button type="button" key={g.id} aria-pressed={gameId===g.id&&!query.trim()} onClick={()=>changeGame(g.id)}><div>{g.participants.slice().sort((a,b)=>Number(a.homeAway==='home')-Number(b.homeAway==='home')).map((t,i)=><span key={t.id}>{i===1&&<i>@</i>}{t.logo&&<img src={t.logo} alt=""/>}{t.short||t.name}</span>)}</div><small>{time(g.date)} · {gameStatus(g)}</small></button>)}{games.length>0&&<button type="button" aria-pressed={gameId==='all'&&!query.trim()} onClick={()=>changeGame('all')}><strong>All games</strong><small>{games.length} matchups</small></button>}</nav>
  {(loading||!rosterReady||loadingLineup||historyLoading)&&<p role="status" className="gl-subtle">Loading lineups and completed game history…</p>}
  {issues.length>0&&<p role="status" className="gl-subtle">{[...new Set(issues)].join(' ')}</p>}
  <p className="gl-explanation"><b>{category} · {direction==='over'?'Over':'Under'} {line}</b> shared analysis reference, not a sportsbook quote. Green = hit, red = miss, gray = push. Grade A means higher historical opponent allowance by position; F means lower. Pregame starters are estimates until confirmed.</p>
  {!loading&&!games.length&&<p className="gl-empty">No games found on this date. Choose another date or open the player directory.</p>}
  {matching.map(({game,teams})=><section className="gl-matchup" key={game.id}><header><div>{teams.map(({team},i)=><span key={team.id}>{i===1&&<i>@</i>}{team.logo&&<img src={team.logo} alt=""/>}<strong>{team.short||team.name}</strong>{team.score!==null&&<b>{team.score}</b>}</span>)}</div><small>{time(game.date)} · {gameStatus(game)}</small></header>
   {teams.map(({team,opponent,lineup})=>{
    const teamMatch=query.trim()&&clean(team.name+' '+team.short).includes(clean(query))
    const filter=(p:ResearchPlayer)=>teamMatch||playerMatches(p)
    const starters=lineup.starters.filter(filter),bench=lineup.bench.filter(filter),out=lineup.unavailable.filter(filter)
    const showAll=expandedBench[game.id+team.id]||!!query.trim()
    const rows=[{label:'Starting five',players:starters,role:'starters'},{label:lineup.kind==='unknown'?'Roster / rotation':'Backups',players:showAll?bench:bench.slice(0,6),role:'backups'},{label:'Unavailable',players:out,role:'unavailable'}]
    if(query.trim()&&!starters.length&&!bench.length&&!out.length)return null
    return <section className="gl-team" key={team.id}><div className="gl-team-heading"><div>{team.logo&&<img src={team.logo} alt=""/>}<h3>{team.name}</h3></div><span className="gl-status">{lineup.kind==='confirmed'?'Confirmed lineup':lineup.kind==='projected'?'Projected lineup':lineup.kind==='partial'?'Partial projection':'Starting five unavailable'}</span></div>
    {rows.map(({label,players,role})=>(players.length>0||role==='starters')&&<div className="gl-lineup-group" key={role}><h4>{label} <small>{role==='backups'?bench.length:players.length}</small></h4>{players.length?<div className={'gl-row gl-'+role} data-role={role}>{players.map(p=><LineupCard key={p.id} p={p} game={game} opponent={opponent} history={history} category={category} line={line} direction={direction} defense={defense} selected={p.id===selectedId&&selectedGameId===game.id} onSelect={()=>{onSelect(p,game);requestAnimationFrame(()=>document.getElementById('selected-player-analysis')?.scrollIntoView({behavior:'smooth',block:'start'}))}}/>)}</div>:<p className="gl-subtle">No verified starting five yet.</p>}
    {role==='backups'&&bench.length>6&&!query.trim()&&<button className="gl-text-btn gl-more" onClick={()=>setExpandedBench(s=>({...s,[game.id+team.id]:!showAll}))}>{showAll?'Show fewer backups':'Show '+(bench.length-6)+' more backups'}</button>}</div>)}
    </section>
   })}
  </section>)}
  {!loading&&query.trim()&&!matching.length&&<p className="gl-empty">No players or teams match your search.</p>}
 </section>
}
