import {useEffect,useMemo,useState} from 'react'
import {NBA_PROP_CATEGORIES,getNBAGamePropValue} from './analytics/nbaData'
import {buildDefenseRankings} from './analytics/defensiveMatchups'
import {boxLineups,matchupGrade,mean,recentBefore,sample,splitLineup,type ResearchHistory,type ResearchPlayer} from './analytics/gameResearch'
import {normalizeEvents,clean,type Fixture,type Participant} from './analytics/scriptSports'
import {findInjury,injuryAvailability} from './analytics/injuryStatus'
import {loadInjuryReport,type InjuryData} from './analytics/injuryCenter'
import {buildPropBoard,normalizedName,type BoardOffer} from './analytics/propBoard'
import {selectMajorOdds} from './analytics/majorOdds'
import {getVerifiedFeed,usingLicensedFeed} from './verifiedFeed'
import './GameResearchHub.css'

const endpoint='https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
type HistoryPublication={schemaVersion:number;generatedAt:string;history:ResearchHistory}
type RosterPublication={schemaVersion:number;generatedAt:string;NBA:Record<string,{name:string;teamId:string;teamName:string;team:string;position:string}>}
type Snapshot=Parameters<typeof selectMajorOdds>[0]
type Boxes=ReturnType<typeof boxLineups>
const et=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
const format=(v:number|null|undefined)=>v==null?'—':String(v)
const dateLabel=(v:string)=>new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'})
const gameStatus=(g:Fixture)=>g.state==='pre'?'Scheduled':g.status
const gameTime=(v:string)=>new Date(v).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET'
async function json<T>(url:string,signal:AbortSignal):Promise<T>{
 const response=await fetch(url,{signal,cache:'no-store'})
 if(!response.ok)throw Error('HTTP '+response.status)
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
 return Object.entries(p.NBA).flatMap(([id,a])=>a.name&&a.teamId?[{id,name:a.name,teamId:String(a.teamId),team:a.teamName??a.team,position:a.position??''}]:[])
}
function Headshot({p}:{p:ResearchPlayer}){
 return <img className="gr-headshot" src={'https://a.espncdn.com/i/headshots/nba/players/full/'+encodeURIComponent(p.id)+'.png'} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>
}
function Grade({grade}:{grade:ReturnType<typeof matchupGrade>}){
 return grade?<div className="gr-grade"><span className={'gr-grade-chip gr-grade-'+grade.grade}>{grade.grade}</span><small>{grade.rank}/{grade.total} · {grade.value} allowed<br/>{grade.appearances} appearances</small></div>:<span className="gr-muted">No grade</span>
}
function Trend({values,line}:{values:(number|null)[];line:number|null}){
 return <div className="gr-trend">{values.map((v,i)=><span key={i} className={v===null||line===null?'neutral':v>line?'above':v<line?'below':'push'} title={(i===0?'Most recent: ':'')+format(v)}>{format(v)}</span>)}</div>
}
function PlayerRow({player,game,opponent,history,category,defense,offers}:{player:ResearchPlayer;game:Fixture;opponent:Participant;history:ResearchHistory;category:string;defense:ReturnType<typeof buildDefenseRankings>;offers:BoardOffer[]}){
 const [expanded,setExpanded]=useState(false),[manual,setManual]=useState('')
 const rows=recentBefore(history[player.id]??[],game.date)
 const matched=offers.filter(o=>normalizedName(o.player)===normalizedName(player.name)&&o.category===category)
 const [quote,setQuote]=useState('')
 const offer=matched.find(o=>o.key===quote)??matched[0]
 const line=manual.trim()&&Number.isFinite(Number(manual))&&Number(manual)>=0?Number(manual):offer?.line??null
 const l5=sample(rows,category,5,line),l10=sample(rows,category,10,line)
 const grades=defense.byPosition
 const grade=matchupGrade([...grades.G,...grades.F,...grades.C],opponent.name,player.position)
 const opponentRows=rows.filter(r=>clean(r.opponent)===clean(opponent.name)||clean(r.opponent)===clean(opponent.short))
 const homeAway=game.participants.find(t=>t.id===player.teamId)?.homeAway
 const venueRows=rows.filter(r=>r.homeAway===homeAway)
 const stats=['Points','Rebounds','Assists','3-Pointers Made','PRA','Minutes','3-Point Attempts','Field Goal Attempts','Steals','Blocks','Turnovers']
 const count=(s:ReturnType<typeof sample>)=>line!==null&&s.n?<small className="gr-hitcount">{s.over}/{s.n} over · {s.under}/{s.n} under{s.push?' · '+s.push+' push':''}</small>:null
 return <article className={'gr-player '+(expanded?'gr-expanded':'')}>
  <div className="gr-player-main">
   <button className="gr-person" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}><Headshot p={player}/><span><strong>{player.name}</strong><small>{player.position||'Position unknown'}{player.injury?' · '+player.injury.status:''}</small></span><span className="gr-chevron">{expanded?'−':'+'}</span></button>
   <div className="gr-avg"><small>L5 AVG · {l5.n} GP</small><strong>{format(l5.average)}</strong>{count(l5)}</div>
   <div className="gr-avg"><small>L10 AVG · {l10.n} GP</small><strong>{format(l10.average)}</strong>{count(l10)}</div>
   <Grade grade={grade}/>
  </div>
  <div className="gr-player-bottom"><Trend values={l10.results} line={line}/><span className="gr-muted">{rows.length?'Newest → oldest':'No completed logs'}{offer?' · '+offer.book+' '+offer.line:''}{manual.trim()?' · custom line':''}</span></div>
  {expanded&&<div className="gr-player-detail">
   <div className="gr-detail-controls"><label>Custom reference line<input type="number" min="0" step="0.5" placeholder="Optional" value={manual} onChange={e=>setManual(e.target.value)}/></label>{matched.length>0&&<label>Published market line<select value={offer?.key??''} onChange={e=>{setQuote(e.target.value);setManual('')}}>{matched.map(o=><option key={o.key} value={o.key}>{o.book} · {o.line} · {o.over?.odds??'—'}/{o.under?.odds??'—'}</option>)}</select></label>}</div>
   {offer&&<p className="gr-muted">Published quote observed {new Date(offer.over?.observedAt??offer.under?.observedAt??'').toLocaleString()} · displayed as a reference, not a guarantee of availability.</p>}
   {player.injury&&<p className="gr-injury">{player.injury.status} · {player.injury.reason||'No reason supplied'} {player.injury.note}</p>}
   <div className="gr-splits"><div><small>vs {opponent.short||opponent.name}</small><strong>{format(mean(opponentRows.map(g=>getNBAGamePropValue(g,category))))}</strong><small>{opponentRows.length} appearances in snapshot</small></div><div><small>{homeAway==='home'?'Home':'Away'} split</small><strong>{format(mean(venueRows.map(g=>getNBAGamePropValue(g,category))))}</strong><small>{venueRows.length} appearances in snapshot</small></div><div><small>Last 5 minutes</small><strong>{format(mean(rows.slice(0,5).map(g=>g.minutes)))}</strong><small>Playing time trend</small></div></div>
   <div className="gr-stat-grid">{stats.map(stat=><div key={stat}><span>{stat}</span><b>{format(sample(rows,stat,5,null).average)}</b><b>{format(sample(rows,stat,10,null).average)}</b></div>)}</div><p className="gr-muted">Columns: L5 / L10 averages · missing stats are not counted as zero.</p>
   <div className="gr-log"><table><thead><tr><th>Date</th><th>Opp.</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>3PM</th><th>{category}</th></tr></thead><tbody>{rows.slice(0,10).map(g=><tr key={g.gameId??g.date}><td>{dateLabel(g.date)}</td><td>{g.opponent??'—'}</td><td>{format(g.minutes)}</td><td>{g.points}</td><td>{g.rebounds}</td><td>{g.assists}</td><td>{g.threes}</td><td>{format(getNBAGamePropValue(g,category))}</td></tr>)}</tbody></table></div>
  </div>}
 </article>
}
function GameCard({game,roster,history,category,defense,offers,boxes,previous,report,query}:{game:Fixture;roster:ResearchPlayer[];history:ResearchHistory;category:string;defense:ReturnType<typeof buildDefenseRankings>;offers:BoardOffer[];boxes:Boxes;previous:Record<string,string[]>;report:InjuryData|null;query:string}){
 const historical=game.state!=='pre'||Date.parse(game.date)<Date.now()
 const sides=game.participants.slice().sort((a,b)=>Number(a.homeAway==='home')-Number(b.homeAway==='home'))
 const display=sides.map(team=>{
  const actual=boxes[team.id]
  const current=roster.filter(p=>p.teamId===team.id)
  const source=historical?(actual?.players??[]):current
  const players=source.map(p=>({...p,position:p.position||current.find(c=>c.id===p.id)?.position||'',injury:!historical&&report?.available?findInjury(report.injuries,p.id,p.name,p.team,p.teamId):undefined}))
  return {team,opponent:sides.find(t=>t.id!==team.id)!,lineup:splitLineup(players,history,game.date,historical?(actual?.starters??[]):[],previous[team.id]??[],historical)}
 })
 const match=(p:ResearchPlayer)=>!query||clean(p.name+' '+p.team+' '+p.position).includes(clean(query))
 if(query&&!display.some(s=>[...s.lineup.starters,...s.lineup.bench,...s.lineup.unavailable].some(match))&&!sides.some(s=>clean(s.name+' '+s.short).includes(clean(query))))return null
 return <section className="gr-game" id={'game-'+game.id}>
  <header className="gr-game-header"><div className="gr-matchup">{sides.map((t,i)=><div className="gr-team-title" key={t.id}>{i===1&&<span className="gr-at">@</span>}{t.logo&&<img src={t.logo} alt=""/>}<span><strong>{t.short||t.name}</strong><small>{t.homeAway==='home'?'HOME':'AWAY'}</small></span>{t.score!==null&&<b className="gr-score">{t.score}</b>}</div>)}</div><div className="gr-game-time"><strong>{gameStatus(game)}</strong><small>{gameTime(game.date)}{game.venue?' · '+game.venue:''}</small></div></header>
  <div className="gr-game-sides">{display.map(({team,opponent,lineup})=><div className="gr-team-panel" key={team.id}><div className="gr-team-section-head"><strong>{team.name}</strong><span>{lineup.kind==='confirmed'?'Confirmed starters':lineup.kind==='projected'?'Projected starters':lineup.kind==='partial'?'Partial projection':'Starting five unavailable'}</span></div><div className="gr-team-defense">{(()=>{const rank=defense.overall.findIndex(r=>clean(r.team)===clean(opponent.name));const d=defense.overall[rank];return d?<><span>{opponent.short||opponent.name} defense · {category} allowed/game</span><strong>{d.allowedPerGame}</strong><small>Rank {rank+1}/{defense.overall.length} · {d.games} games</small></>:<span>Opponent team defense sample unavailable</span>})()}</div>
   {([['Starting five',lineup.starters],['Bench / rotation',lineup.bench],['Unavailable',lineup.unavailable]] as const).map(([label,players])=>(players.length>0||label==='Starting five')&&<div className="gr-role-group" key={label}><h4>{label} <small>{players.length}</small></h4>{players.filter(p=>!query||match(p)||clean(team.name+' '+team.short).includes(clean(query))).map(p=><PlayerRow key={p.id} player={p} game={game} opponent={opponent} history={history} category={category} defense={defense} offers={offers}/>)}
    {!players.length&&<p className="gr-muted">No verified lineup or sufficient history yet.</p>}</div>)}
  </div>)}</div>
 </section>
}
export default function GameResearchHub({initialGame,onMarket}:{initialGame?:Fixture;onMarket:()=>void}){
 const [day,setDay]=useState(et(initialGame?new Date(initialGame.date):new Date())),[games,setGames]=useState<Fixture[]>(initialGame?[initialGame]:[]),[gameId,setGameId]=useState(initialGame?.id??''),[category,setCategory]=useState('Points'),[query,setQuery]=useState(''),[revision,setRevision]=useState(0),[history,setHistory]=useState<ResearchHistory>({}),[historyAt,setHistoryAt]=useState(''),[roster,setRoster]=useState<ResearchPlayer[]>([]),[rosterAt,setRosterAt]=useState(''),[boxes,setBoxes]=useState<Record<string,Boxes>>({}),[previous,setPrevious]=useState<Record<string,string[]>>({}),[report,setReport]=useState<InjuryData|null>(null),[snapshot,setSnapshot]=useState<Snapshot|null>(null),[loading,setLoading]=useState(true),[loadingData,setLoadingData]=useState(true),[issues,setIssues]=useState<string[]>([]),[now,setNow]=useState(Date.now())
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(timer)},[])
 useEffect(()=>{
  let active=true;const c=new AbortController();const timeout=setTimeout(()=>c.abort(),20000)
  setLoadingData(true);setIssues([]);setHistory({});setHistoryAt('');setRoster([]);setRosterAt('');setReport(null);setSnapshot(null)
  const fail=(msg:string)=>{if(active)setIssues(v=>[...v,msg])}
  void Promise.allSettled([
   (usingLicensedFeed?getVerifiedFeed<{history:ResearchHistory}>('NBA').then(x=>({schemaVersion:1,history:x.data.history,generatedAt:x.refreshedAt})):json<HistoryPublication>('/edgeiq-nba-history.json',c.signal)).then(p=>{if(p.schemaVersion!==1||!p.history||!Object.keys(p.history).length||!Number.isFinite(Date.parse(p.generatedAt)))throw Error();if(active){setHistory(p.history);setHistoryAt(p.generatedAt)}}).catch(()=>fail('Player history unavailable. Refresh to retry.')),
   json<RosterPublication>('/edgeiq-current-rosters.json',c.signal).then(p=>{const rows=rosterRows(p);if(!rows.length)throw Error();if(active){setRoster(Date.now()-Date.parse(p.generatedAt)<=18*3600000&&Date.parse(p.generatedAt)<=Date.now()+60000?rows:[]);setRosterAt(p.generatedAt)}}).catch(()=>fail('Published current roster unavailable; attempting team feeds.')),
   bounded(loadInjuryReport('NBA'),18000).then(p=>{if(active)setReport(p);if(!p.available)fail('Injury feed unavailable; lineup projections may be incomplete.')}).catch(()=>fail('Injury feed unavailable.')),
   json<Snapshot>('/edgeiq-major-odds.json',c.signal).then(p=>{if(active&&p.schemaVersion===1)setSnapshot(p)}).catch(()=>{})
  ]).finally(()=>{clearTimeout(timeout);if(active)setLoadingData(false)})
  return()=>{active=false;c.abort();clearTimeout(timeout)}
 },[revision])
 useEffect(()=>{
  let active=true;const c=new AbortController();const timer=setTimeout(()=>c.abort(),15000)
  setLoading(true);setGames([]);setBoxes({});setPrevious({})
  void json<unknown>(endpoint+'/scoreboard?dates='+day.replaceAll('-','')+'&limit=100',c.signal).then(p=>{if(!active)return;const list=normalizeEvents(p,'NBA','basketball/nba').sort((a,b)=>a.date.localeCompare(b.date));setGames(list);setGameId(id=>list.some(g=>g.id===id)?id:'')}).catch(()=>{if(active)setIssues(v=>[...v,'Schedule unavailable. Try refreshing.'])}).finally(()=>{clearTimeout(timer);if(active)setLoading(false)})
  return()=>{active=false;c.abort();clearTimeout(timer)}
 },[day,revision])
 useEffect(()=>{
  if(!games.length||loadingData)return
  let active=true;const c=new AbortController();const timeout=setTimeout(()=>c.abort(),30000)
  const participants=[...new Map(games.filter(g=>g.state==='pre').flatMap(g=>g.participants).map(t=>[t.id,t])).values()]
  const needed=participants.filter(t=>!roster.some(p=>p.teamId===t.id)||Date.now()-Date.parse(rosterAt)>18*3600000||!rosterAt)
  async function load(){
   const [actual,fresh,prior]=await Promise.all([
    limited(games.filter(g=>g.state!=='pre'||Date.parse(g.date)<=Date.now()),async g=>{try{return [g.id,boxLineups(await json(endpoint+'/summary?event='+encodeURIComponent(g.eventId),c.signal))] as const}catch{return [g.id,{}] as const}}),
    limited(needed,async team=>{try{
     const p=await json<{athletes?:any[]}>(endpoint+'/teams/'+encodeURIComponent(team.id)+'/roster',c.signal)
     const rows=(p.athletes??[]).flatMap(a=>Array.isArray(a.items)?a.items:[a]).flatMap(a=>a.id&&a.displayName?[{id:String(a.id),name:String(a.displayName),teamId:team.id,team:team.name,position:String(a.position?.abbreviation??'')}]:[])
     return rows.length>=5?[team.id,rows] as const:null
    }catch{return null}}),
    limited(participants,async team=>{
     const g=games.find(x=>x.participants.some(t=>t.id===team.id))
     const prev=Object.values(history).flatMap(rows=>recentBefore(rows,g?.date??new Date().toISOString()).filter(r=>r.teamId===team.id||clean(r.team)===clean(team.name))).sort((a,b)=>b.date.localeCompare(a.date))[0]
     if(!prev?.gameId)return [team.id,[]] as const
     try{const b=boxLineups(await json(endpoint+'/summary?event='+encodeURIComponent(prev.gameId),c.signal));return [team.id,b[team.id]?.starters??[]] as const}catch{return [team.id,[]] as const}
    })
   ])
   if(!active)return
   setBoxes(Object.fromEntries(actual));setPrevious(Object.fromEntries(prior))
   if(needed.length){const validated=fresh.filter((x):x is NonNullable<typeof x>=>x!==null);setRoster(old=>[...old.filter(p=>!needed.some(t=>t.id===p.teamId)),...validated.flatMap(x=>x[1])]);if(validated.length<needed.length)setIssues(v=>[...v,'Some current team rosters could not be verified and are omitted.'])}
  }
  void load().finally(()=>clearTimeout(timeout))
  return()=>{active=false;c.abort();clearTimeout(timeout)}
 // Roster changes here are the result of this request, not a new fetch trigger.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[games,history,loadingData])
 const defense=useMemo(()=>buildDefenseRankings(Object.fromEntries(Object.entries(history).map(([id,rows])=>[id,rows.filter(r=>Number.isFinite(Date.parse(r.date))&&et(new Date(r.date))<day)])),category,0.5,'over'),[history,day,category])
 const offers=useMemo(()=>buildPropBoard(snapshot,games,'NBA',now),[snapshot,games,now])
 const slate=games.filter(g=>!gameId||g.id===gameId)
 const stale=historyAt&&(now-Date.parse(historyAt)>36*3600000||Date.parse(historyAt)>now+60000)
 const injuryRisk=roster.filter(p=>games.some(g=>g.participants.some(t=>t.id===p.teamId))&&report?.available&&injuryAvailability(findInjury(report.injuries,p.id,p.name,p.team,p.teamId)?.status??'')==='risk').length
 const summaryCards=[['Games',String(games.length)],['Roster players',String(roster.filter(p=>games.some(g=>g.participants.some(t=>t.id===p.teamId))).length)],['History games',String(defense.validGames)],['Questionable / doubtful',report?.available?String(injuryRisk):'—']]
 return <div className="gr-hub">
  <header className="gr-hero"><div><p className="gr-kicker">NBA RESEARCH CENTER</p><h1>Game research</h1><p>Starting lineups, player form and opponent defense — all in one place.</p></div><button className="gr-market-button" onClick={onMarket}>Sportsbook market board ↗</button></header>
  <div className="gr-kpis">{summaryCards.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
  <div className="gr-toolbar"><label>Slate date (ET)<input type="date" value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setGameId('')}}}/></label><label>Research stat<select value={category} onChange={e=>setCategory(e.target.value)}>{NBA_PROP_CATEGORIES.map(m=><option key={m}>{m}</option>)}</select></label><label>Player or team<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search any player…"/></label><button onClick={()=>setRevision(v=>v+1)}>Refresh data</button></div>
  <div className="gr-status" role="status">{loading||loadingData?'Loading schedule, rosters and game history…':historyAt?(stale?'Older history snapshot · ':'History updated · ')+new Date(historyAt).toLocaleString():'History unavailable'}{report?.available?' · injury feed checked '+new Date(report.checkedAt).toLocaleTimeString():' · injury status unverified'}</div>
  {issues.length>0&&<div className="gr-notice" role="status">{[...new Set(issues)].map(issue=><p key={issue}>{issue}</p>)}</div>}
  {stale&&<div className="gr-notice">Historical numbers may miss recent games. Refresh after the publisher updates.</div>}
  <nav className="gr-slate" aria-label="Select game"><button aria-pressed={!gameId} onClick={()=>setGameId('')}><strong>All games</strong><small>{games.length} matchups</small></button>{games.map(g=><button key={g.id} aria-pressed={gameId===g.id} onClick={()=>setGameId(g.id)}><div>{g.participants.map(t=><span key={t.id}>{t.logo&&<img src={t.logo} alt=""/>}{t.short||t.name}</span>)}</div><small>{gameTime(g.date)} · {gameStatus(g)}</small></button>)}</nav>
  <div className="gr-method"><b>{category} matchup grade</b><span>A = opponent allows more at this position; F = allows less. Rank 1 = lowest allowance. Uses 18+ minute appearances, at least 8 samples and 3 games, among 10+ qualifying defenses. Not a forecast. Projected starters use prior starters and recent same-team minutes; official lineups can change.</span></div>
  {!loading&&!games.length&&<div className="gr-empty">No games returned for this date. Choose another date or refresh.</div>}
  {slate.map(g=><GameCard key={g.id} game={g} roster={roster} history={history} category={category} defense={defense} offers={offers.filter(o=>o.game.id===g.id)} boxes={boxes[g.id]??{}} previous={previous} report={report} query={query}/>)}
  <p className="gr-footer">Sources: ESPN schedule, roster, injury and completed box-score history; EDGEIQ published market snapshots. Historical averages reflect available appearances (not DNPs), newest first, before tipoff. Missing data is not estimated. Grades describe historical opponent allowance, not the probability of a future outcome.</p>
 </div>
}
