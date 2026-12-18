import {useEffect,useMemo,useState} from 'react'
import {buildTopProps,TOP_PROP_CATEGORIES,type TopProp} from './analytics/topProps'
import {normalizeEvents,clean,type Fixture} from './analytics/scriptSports'
import {selectMajorOdds} from './analytics/majorOdds'
import {easternDate,loadInjuryReport,type InjuryData} from './analytics/injuryCenter'
import {findInjury} from './analytics/injuryStatus'
import {normalizedName} from './analytics/propBoard'
import type {ResearchHistory,ResearchPlayer} from './analytics/gameResearch'
import './TopProps.css'

type Snapshot=Parameters<typeof selectMajorOdds>[0]
type RosterPublication={schemaVersion:number;generatedAt:string;NBA:Record<string,{name:string;teamId:string;teamName:string;team:string;position:string}>}
type Data={games:Fixture[];roster:ResearchPlayer[];snapshot:Snapshot|null;injuries:InjuryData|null;errors:string[];checkedAt:number}
const endpoint='https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
const positionName=(p:string|null)=>({G:'guards',F:'forwards',C:'centers'}[p??'']??p??'position')
const easternTime=(time:string|number)=>new Date(time).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET'
const hitLabel=(s:TopProp['last5'])=>s.n?(s.over??0)+'/'+s.n:'—'
const pct=(s:TopProp['last5'])=>s.n?Math.round((s.over??0)/s.n*100)+'%':'—'
const fmtOdds=(n:number)=>n>0?'+'+n:String(n)
async function get<T>(url:string,signal:AbortSignal):Promise<T>{const r=await fetch(url,{signal,cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
function timeout<T>(promise:Promise<T>,ms:number):Promise<T>{return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Timed out')),ms);promise.then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)})})}
function PickCard({pick:p,open,onToggle,onResearch}:{pick:TopProp;open:boolean;onToggle:()=>void;onResearch:()=>void}){
 const team=p.game.participants.find(t=>t.id===p.player.teamId)
 return <article className={'tp-card '+(p.market?'quoted':'benchmark')+(p.strength==='watch'?' watch':'')}>
  <div className="tp-card-top"><div className="tp-player"><img src={'https://a.espncdn.com/i/headshots/nba/players/full/'+encodeURIComponent(p.player.id)+'.png'} loading="lazy" alt="" onError={e=>{e.currentTarget.style.visibility='hidden'}}/><div><strong>{p.player.name}</strong><small>{team?.short} · {p.player.position} · {team?.homeAway==='away'?'@':'vs'} {p.opponent.short}</small></div></div><div className="tp-score" title="Research evidence score, not a probability"><strong>{p.score}</strong><small>EDGE SCORE</small></div></div>
  <div className="tp-line"><span>Over <b>{p.line}</b></span><strong>{p.category}</strong></div>
  <div className="tp-quote">{p.strength==='watch'&&<span className="tp-watch-tag">Watchlist · weaker form</span>}{p.market?<><span className="tp-verified">Standard market</span><span>{fmtOdds(p.market.odds)} at {p.market.book} · {p.market.books.length} book{p.market.books.length===1?'':'s'} · {easternTime(p.market.observedAt)}</span></>:<><span className="tp-reference">Research benchmark</span><span>Not a live book line</span></>}</div>
  <div className="tp-stats">{[['Last 5',p.last5],['Last 10',p.last10],['Last 20',p.last20]].map(([label,s])=><div key={String(label)}><small>{String(label)}</small><b>{pct(s as TopProp['last5'])}</b><span>{hitLabel(s as TopProp['last5'])} hits</span></div>)}</div>
  <div className="tp-match"><span className={'tp-grade grade-'+p.grade.grade}>{p.grade.grade}</span><div><b>{p.opponent.short} vs {positionName(p.grade.position)} · {p.category}</b><small>#{p.grade.rank}/{p.grade.total} · {p.grade.value} allowed per qualifying appearance</small><small>League average {p.leagueAllowed} · {p.grade.appearances} appearances</small></div></div>
  <div className="tp-results" aria-label="Recent game results, newest first">{p.last10.results.map((v,i)=><span key={i} title={p.last10.games[i]?.date.slice(0,10)+' · '+(v??'No result')} className={v===null||v===p.line?'neutral':v>p.line?'hit':'miss'}>{v??'—'}</span>)}</div>
  <div className="tp-meta"><span>Role: top {Math.max(1,100-p.rolePercentile)}% at position</span><span>{p.minutes} L5 MIN</span>{p.player.injury&&<span>{p.player.injury.status}</span>}</div>
  <button type="button" className="tp-expand" aria-expanded={open} onClick={onToggle}>{open?'Hide breakdown':'Why this prop?'} <span>{open?'−':'+'}</span></button>
  {open&&<div className="tp-detail"><p><b>{p.strength==='watch'?'Why it is on the watchlist:':'Why it stands out:'}</b> {p.player.name} has cleared this exact threshold in {hitLabel(p.last10)} recent appearances, with above-average production among comparable {positionName(p.grade.position)}. {p.opponent.name} ranks #{p.grade.rank} in this category (higher = more allowed).</p><div className="tp-detail-grid"><div>Recent average<b>{p.last10.average??'—'}</b></div><div>Current-team history<b>{hitLabel(p.season)}</b></div><div>Minutes vs recent baseline<b>{p.minutesChange>0?'+':''}{p.minutesChange}</b></div>{p.volume&&<div>{p.volume.label}<b>{p.volume.value}</b></div>}</div><div className="tp-components">{Object.entries(p.components).map(([k,v])=><div key={k}><span>{k}</span><b>{v}/{({form:45,matchup:25,role:15,stability:15})[k as keyof TopProp['components']]}</b></div>)}</div><p className="tp-note">{p.strength==='watch'?'Recent hit rates fall short of the strong-prop requirements. ':''}{p.market?'Fresh two-sided standard sportsbook offer; prices may change.':'Benchmark is fixed near recent median/mean, not lowered to manufacture hits. Confirm a real standard line independently.'} Historical results and matchup score do not predict a guaranteed outcome.</p><button className="tp-analyze" onClick={onResearch}>Open player analyzer <span>›</span></button></div>}
 </article>
}
export default function TopProps({history,historyLoading,historySource,historyError,onResearch}:{history:ResearchHistory;historyLoading:boolean;historySource:string;historyError:string;onResearch:(pick:TopProp)=>void}){
 const [day,setDay]=useState(easternDate(new Date())),[data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(true),[revision,setRevision]=useState(0),[search,setSearch]=useState(''),[category,setCategory]=useState('all'),[mode,setMode]=useState('all'),[expanded,setExpanded]=useState<Record<string,boolean>>({}),[limit,setLimit]=useState(30),[showUnqualified,setShowUnqualified]=useState(false),[watchLimit,setWatchLimit]=useState(18),[showWatch,setShowWatch]=useState(false)
 useEffect(()=>{
  let active=true;let controller:AbortController|undefined
  async function load(){
   controller?.abort();const c=new AbortController();controller=c
   const timer=setTimeout(()=>c.abort(),18000);setBusy(true)
   const result=await Promise.allSettled([
    get<unknown>(endpoint+'/scoreboard?dates='+day.replaceAll('-','')+'&limit=100',c.signal),
    get<RosterPublication>('/edgeiq-current-rosters.json',c.signal),
    get<Snapshot>('/edgeiq-major-odds.json',c.signal),
    timeout(loadInjuryReport('NBA'),16000)
   ]);clearTimeout(timer);if(!active||controller!==c)return
   const [schedule,rosterData,marketData,injuryData]=result,errors:string[]=[]
   const checkedAt=Date.now(),report=injuryData.status==='fulfilled'?injuryData.value:null
   const games=schedule.status==='fulfilled'?normalizeEvents(schedule.value,'NBA','basketball/nba'):[]
   if(schedule.status==='rejected')errors.push('Schedule feed unavailable.')
   if(!report?.available)errors.push('Injury feed unavailable; availability is unconfirmed.')
   const raw=rosterData.status==='fulfilled'?rosterData.value:null
   const valid=raw?.schemaVersion===1&&raw.NBA&&Number.isFinite(Date.parse(raw.generatedAt))&&Date.parse(raw.generatedAt)>checkedAt-18*3600000&&Date.parse(raw.generatedAt)<=checkedAt+60000
   const roster:ResearchPlayer[]=valid?Object.entries(raw!.NBA).flatMap(([id,p])=>id&&p.name&&p.teamId?[{id,name:p.name,teamId:String(p.teamId),team:p.teamName??p.team,position:p.position}]:[]):[]
   if(report?.available)for(const p of roster){p.injury=findInjury(report.injuries,p.id,p.name,p.team,p.teamId)??(roster.filter(x=>normalizedName(x.name)===normalizedName(p.name)).length===1?report.injuries.find(x=>!x.playerId&&!x.teamId&&!x.team&&normalizedName(x.player)===normalizedName(p.name)):undefined)}
   if(!roster.length)errors.push('Current roster unavailable or stale. No players ranked until verified.')
   const snapshot=marketData.status==='fulfilled'&&marketData.value?.schemaVersion===1?marketData.value:null
   setData({games,roster,snapshot,injuries:report,errors,checkedAt});setBusy(false)
  }
  setData(null);setLimit(30);setExpanded({});void load();const timer=setInterval(()=>void load(),60000)
  return()=>{active=false;controller?.abort();clearInterval(timer)}
 },[day,revision])
 const board=useMemo(()=>data&&!historyLoading?buildTopProps(data.games,data.roster,history,data.snapshot,data.checkedAt):null,[data,history,historyLoading])
 const query=clean(search)
 const matches=(p:ResearchPlayer,g:Fixture)=>!query||[p.name,p.team,p.position,...g.participants.flatMap(t=>[t.name,t.short])].some(s=>clean(s).includes(query))
 const filtered=board?.picks.filter(p=>matches(p.player,p.game)&&(category==='all'||p.category===category)&&(mode==='all'||!!p.market))??[]
 const watch=board?.watchlist.filter(p=>matches(p.player,p.game)&&(category==='all'||p.category===category)&&(mode==='all'||!!p.market))??[]
 const missing=board?.unqualified.filter(p=>matches(p.player,p.game))??[]
 const displayWatch=showWatch||!!search.trim()
 return <div className="tp-page">
  <header className="tp-hero"><div><div className="eyebrow gold">EDGEIQ PLAYER INTELLIGENCE</div><h1>Top <span className="gold">props.</span></h1><p>One strongest supported angle per player. Standard full-game overs, strong form and favorable positional matchups.</p></div><button className="tp-refresh" onClick={()=>setRevision(v=>v+1)} disabled={busy}>{busy?'Refreshing…':'Refresh research'}</button></header>
  <div className="tp-controls panel"><label>Slate date (ET)<input type="date" min={easternDate(new Date())} value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);setLimit(30)}}/></label><label>Find player or team<input placeholder="Search tonight’s slate…" value={search} onChange={e=>{setSearch(e.target.value);setLimit(30)}}/></label><label>Best prop category<select value={category} onChange={e=>{setCategory(e.target.value);setLimit(30)}}><option value="all">All categories</option>{TOP_PROP_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Line source<select value={mode} onChange={e=>{setMode(e.target.value);setLimit(30)}}><option value="all">All research</option><option value="verified">Verified standard lines only</option></select></label></div>
  {data&&<div className="tp-status"><span>{data.injuries?.available?'Injury report checked '+easternTime(data.injuries.checkedAt):'Injuries unconfirmed'}</span><span>{historySource||'Completed-game history'}</span><span>Updated {easternTime(data.checkedAt)}</span></div>}
  {historyError&&<p className="tp-alert">{historyError}</p>}
  {data?.errors.map(e=><p className="tp-alert" key={e}>{e}</p>)}
  {board&&<><div className="tp-summary"><div><small>Upcoming games</small><b>{board.games}</b></div><div><small>Players screened</small><b>{board.players}</b></div><div><small>Qualified / watchlist</small><b>{board.picks.length} / {board.watchlist.length}</b></div><div><small>Verified standard lines</small><b>{board.verified}</b></div></div>
  {board.games>0&&board.verified===0&&<p className="tp-alert"><b>No qualifying fresh sportsbook lines.</b> Research benchmarks are calculated near each player's usual production and are not sportsbook offers. Alternate lines are never used.</p>}</>}
  <details className="tp-method"><summary>How EDGEIQ ranks props</summary><p>Only future scheduled games and current rosters. Minimum 10 current-team appearances, stable recent minutes, a category at or above the positional peer median, and a favorable A/B defense matchup for that specific stat. Strong angles require at least 3/5 and 6/10 overs, and 55% over the latest 10–20 valid appearances. The watchlist has the same role and matchup gates but weaker form (at least 2/5, 5/10 and 45% over the latest 10–20); these are not strong picks. The 100-point evidence score weighs recent results (45), positional defense (25), role (15) and minutes/sample stability (15). A higher allowance rank is more favorable for an over; based on guards, forwards or centers playing 18+ minutes. Out, doubtful and questionable players are excluded when listed. Standard market quotes must have fresh, balanced over and under offers from the same book; no alternate or period markets. Unquoted lines are independently fixed near the recent median/mean, not optimized for the highest hit rate. Scores are not probabilities.</p></details>
  {(!board||historyLoading)&&<p className="tp-empty" role="status">Loading verified player history, schedule and matchups…</p>}
  {board&&<><div className="tp-list-head"><h2>{mode==='verified'?'Verified standard-line props':'Strongest player props'}</h2><span>{filtered.length} matching angles · one per player</span></div>
  {filtered.length>0?<><div className="tp-grid">{filtered.slice(0,limit).map(p=><PickCard key={p.player.id} pick={p} open={!!expanded[p.player.id]} onToggle={()=>setExpanded(old=>({...old,[p.player.id]:!old[p.player.id]}))} onResearch={()=>onResearch(p)}/>)}</div>{filtered.length>limit&&<button className="tp-more" onClick={()=>setLimit(v=>v+30)}>Show {Math.min(30,filtered.length-limit)} more players</button>}</>:<p className="tp-empty">{!board.games?'No upcoming NBA games for this date.':mode==='verified'?'No qualified, fresh standard sportsbook offers match this filter.':'No qualifying props match the selected filters. EDGEIQ will not force a pick.'}</p>}
  {watch.length>0&&<section className="tp-watchlist"><button type="button" className="tp-expand" aria-expanded={displayWatch} onClick={()=>setShowWatch(v=>!v)}>{watch.length} additional player angles · research watchlist <span>{displayWatch?'−':'+'}</span></button><p className="tp-note">Favorable positional matchups, but recent consistency is weaker. Not ranked as top props.</p>{displayWatch&&<><div className="tp-grid">{watch.slice(0,watchLimit).map(p=><PickCard key={p.player.id} pick={p} open={!!expanded[p.player.id]} onToggle={()=>setExpanded(old=>({...old,[p.player.id]:!old[p.player.id]}))} onResearch={()=>onResearch(p)}/>)}</div>{watch.length>watchLimit&&<button className="tp-more" onClick={()=>setWatchLimit(v=>v+18)}>Show more watchlist players</button>}</>}</section>}
  {missing.length>0&&<section className="tp-unqualified"><button type="button" className="tp-expand" aria-expanded={showUnqualified} onClick={()=>setShowUnqualified(v=>!v)}>{missing.length} players without a qualifying angle <span>{showUnqualified?'−':'+'}</span></button>{showUnqualified&&<div className="tp-missing-grid">{missing.map(x=><div key={x.player.id}><strong>{x.player.name}</strong><small>{x.player.team} · {x.reason}</small></div>)}</div>}</section>}</>}
  <p className="tp-footer">Sources: ESPN scheduled games, current rosters, injury reports and completed box scores; authorized EDGEIQ sportsbook snapshots when available. Markets and player availability may change. Historical evidence is not an estimated win probability or guarantee.</p>
 </div>
}
