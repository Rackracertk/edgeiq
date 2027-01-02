import {useEffect,useMemo,useRef,useState} from 'react'
import {leagues,normalizeEvents,sportLabel,clean,type Fixture,type ScriptSport} from './analytics/scriptSports'
import {marketsFor,hardRockOffers,kalshiOffers,kalshiProviderOffers,marketLineText,priceText,outcome,summarize,type MarketOffer,type Platform,type Market,type GameValue,type LineSpec,type BetSide,type MajorSnapshot,type KalshiSnapshot} from './analytics/sportsbookMarkets'
import {getNBAGamePropValue,type NBAPlayerGame} from './analytics/nbaData'
import {parseNFLBoxscore,type NFLHistoryRow} from './analytics/nflBoxscore'
import {eligibleHistory,type Observation} from './analytics/publicGameEvidence'
import {parseOtherMarketBox,otherRecords} from './analytics/marketEvidence'
import {type RosterPlayer,normalizedName} from './analytics/propBoard'
import {usePlayerInjury} from './usePlayerInjury'
import {buildDefenseRankings} from './analytics/defensiveMatchups'
import {matchupGrade} from './analytics/gameResearch'
import {nflPosition,nflPositionAllowance,mergeNFLRows,NFL_TOP_PROP_CATEGORIES} from './analytics/nflTopProps'
import {teamFor,teamName} from './analytics/teamDirectory'
import {usingLicensedFeed,getVerifiedFeed} from './verifiedFeed'
import './MarketBoard.css'
import './PlayerDetail.css'
import PlayerStatChart from './PlayerStatChart'
import {chartWindow,headToHead,uniqueQuotedLine} from './analytics/playerChart'
import {loadInjuryReport,type InjuryData} from './analytics/injuryCenter'
import {findInjury,shouldExcludeInjury} from './analytics/injuryStatus'
import {rankResearchLines,rankReferenceLines,benchmarkSpecs,type LineCandidate,type LineView,type ResearchTarget,type ReferenceCandidate,type MatchupEvidence} from './analytics/researchLines'
import ResearchLines from './ResearchLines'
import {recentRosterFallback,type ResearchRosterPlayer} from './analytics/researchRoster'

type NBAHistory=Record<string,NBAPlayerGame[]>
type Player={key:string;name:string;id?:string;team:string;teamId:string;position:string;game:Fixture;offers:MarketOffer[];rosterUnconfirmed?:true}
type SaveResearch={sport:'NBA'|'NFL';playerId:string;playerName:string;statCategory:string;line:number;direction:'over'|'under'}
type Props={sport:ScriptSport;platform:Platform;mode:'props'|'games';onSaveResearch:(r:SaveResearch|null)=>void}
const endpoint='https://site.api.espn.com/apis/site/v2/sports/'
const dayET=(date:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
const shiftDay=(day:string,n:number)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)
const showDate=(v:string)=>new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'})
const clock=(v:string)=>new Date(v).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const stamp=(v:string)=>Number.isFinite(Date.parse(v))?showDate(v)+' · '+clock(v)+' ET':'Unavailable'
const initial=(name:string)=>name.split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase()
const num=(v:number|null)=>v===null?'—':String(Math.round(v*10)/10)
const keyFor=(p:Player)=>p.key
const bookName=(p:Platform)=>p==='kalshi'?'Kalshi':'Hard Rock Bet'
const sourceUrl=(p:Platform)=>p==='kalshi'?'https://kalshi.com/sports':'https://www.hardrock.bet/sportsbook/'
const exactAge=(v:string,age:number)=>Number.isFinite(Date.parse(v))&&Date.parse(v)<=Date.now()+60000&&Date.now()-Date.parse(v)<=age
async function getJSON<T>(url:string,signal:AbortSignal):Promise<T>{
 const res=await fetch(url,{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])})
 if(!res.ok)throw Error('Data unavailable')
 return await res.json()
}
function nflStat(stats:Record<string,number>,m:Market):number|null{
 if(m.id==='rush-rec'){const r=stats['Rushing Yards'],c=stats['Receiving Yards'];return Number.isFinite(r)&&Number.isFinite(c)?r+c:null}
 // A complete touchdown-scoring summary is required, including special teams.
 // Do not infer no score from a missing rushing/receiving field.
 if(m.id==='anytime-td'||m.kind==='event')return null
 const v=stats[m.history??''];return Number.isFinite(v)?v:null
}
function recordsFor(p:Player,market:Market,history:NBAHistory,nfl:NFLHistoryRow[],sport:ScriptSport,now:number):GameValue[]{
 if(!p.id||market.kind==='event')return []
 const cutoff=Math.min(now,Date.parse(p.game.date))
 if(sport==='NBA')return [...new Map((history[p.id]??[]).filter(r=>r.gameId&&Date.parse(r.date)<cutoff).map(r=>[r.gameId!,r])).values()]
  .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).flatMap(r=>{const v=getNBAGamePropValue(r,market.history??market.label);return v===null?[]:[{gameId:r.gameId!,date:r.date,value:v,opponent:r.opponent,minutes:r.minutes}]})
 if(sport==='NFL')return nfl.filter(r=>r.playerId===p.id&&Date.parse(r.date)<cutoff).flatMap(r=>{const v=nflStat(r.stats,market);return v===null?[]:[{gameId:r.gameId,date:r.date,value:v,opponent:r.opponent}]})
 return []
}
function canResearch(p:Player,m:Market,sport:ScriptSport){
 if(!['NFL','NCAAF'].includes(sport)||!p.position)return true
 const pos=nflPosition(p.position)
 if(m.id.startsWith('pass-')||m.id==='interceptions'||m.id==='completions')return pos==='QB'
 if(m.id.startsWith('rush-')&&m.id!=='rush-rec')return ['QB','RB','WR'].includes(pos)
 if(m.id==='rec-yds'||m.id==='receptions')return ['WR','TE','RB'].includes(pos)
 if(m.id==='rush-rec'||m.id.includes('td'))return ['QB','RB','WR','TE'].includes(pos)
 if(m.id==='sacks')return ['DL','LB','DB'].includes(pos)
 if(m.id==='field-goals')return pos==='K'
 return true
}
function normalizeRoster(data:any,team:Fixture['participants'][number]):RosterPlayer[]{
 const list=Array.isArray(data?.athletes)?data.athletes.flatMap((x:any)=>Array.isArray(x.items)?x.items:[x]):[]
 return list.flatMap((a:any)=>{const item=a.athlete??a,id=String(item.id??''),name=String(item.displayName??item.fullName??'');return id&&name?[{id,name,teamId:team.id,team:team.name,position:String(item.position?.abbreviation??'')}]:[]})
}
function publishedGames(data:any,sport:ScriptSport,day:string,league:string,path:string):Fixture[]{
 const board=(data?.boards?.[sport]??[]).find((b:any)=>b.date===day.replaceAll('-',''))
 if(!Array.isArray(board?.games))return []
 return board.games.flatMap((g:any)=>{
  if(!g.id||!Number.isFinite(Date.parse(g.date))||!Array.isArray(g.teams)||g.teams.length!==2)return []
  return [{id:String(g.id),eventId:String(g.id),league,path,date:g.date,state:Date.parse(g.date)>Date.now()?'pre':'unknown',status:'Published schedule',period:null,clock:'',venue:'',neutral:false,segments:[],participants:g.teams.map((t:any)=>({id:String(t.id),name:t.name,short:t.abbreviation,aliases:[],logo:'',score:null,homeAway:t.homeAway}))}]
 })
}
function gamePlayers(games:Fixture[],roster:ResearchRosterPlayer[],offers:MarketOffer[],sport:ScriptSport,now:number):Player[]{
 const rows=new Map<string,Player>()
 for(const g of games){
  const gOffers=offers.filter(o=>o.gameId===g.id)
  const rosterPlayers=roster.filter(p=>g.participants.some(t=>t.id===p.teamId)&&Date.parse(g.date)>now)
  const people=['TENNIS','MMA'].includes(sport)?g.participants.map(t=>({id:t.id,name:t.name,teamId:t.id,team:'',position:''})):rosterPlayers
  for(const p of people){
   const key='person:'+p.id
   if(!rows.has(key))rows.set(key,{key,name:p.name,id:p.id,team:p.team,teamId:p.teamId,position:p.position,game:g,offers:[],rosterUnconfirmed:'rosterUnconfirmed' in p&&p.rosterUnconfirmed===true?true:undefined})
  }
  for(const offer of gOffers){
   const matches=people.filter(p=>normalizedName(p.name)===normalizedName(offer.participant))
   const found=matches.length===1?matches[0]:undefined
   const key=found?'person:'+found.id:'quote:'+g.id+':'+normalizedName(offer.participant)
   const p=rows.get(key)??{key,name:offer.participant,team:'',teamId:'',position:'',game:g,offers:[]}
   p.offers.push(offer);rows.set(key,p)
  }
 }
 return [...rows.values()]
}
function TeamLogo({team}:{team:Fixture['participants'][number]}){return team.logo?<img className="mb-logo" src={team.logo} alt="" loading="lazy"/>:<span className="mb-logo-fallback">{team.short.slice(0,3)||'—'}</span>}
function Matchup({game,selected,onClick}:{game:Fixture;selected:boolean;onClick:()=>void}){
 const teams=[...game.participants].sort((a,b)=>a.homeAway==='away'?-1:b.homeAway==='away'?1:0)
 return <button type="button" className={'mb-match '+(selected?'chosen':'')} aria-pressed={selected} onClick={onClick}><span className="mb-match-time">{game.state==='in'?<span className="mb-live">● Live</span>:game.state==='post'?'Final':clock(game.date)+' ET'}</span>{teams.map(t=><span className="mb-match-team" key={t.id}><TeamLogo team={t}/><strong>{t.short||t.name}</strong>{t.score!==null&&<b>{t.score}</b>}</span>)}</button>
}
function Rate({values,n,spec}:{values:GameValue[];n:number;spec:LineSpec|null}){
 const r=summarize(values,n,spec)
 return <span className="mb-rate"><strong>{r.rate===null?'—':r.hits+'/'+r.n}</strong><small>{r.rate===null?r.n+'/'+n+' games':r.rate+'%'}</small>{r.rate!==null&&<span className="mb-track"><i style={{width:r.rate+'%'}}/></span>}</span>
}
function PlayerPortrait({player,sport,large=false}:{player:Player;sport:ScriptSport;large?:boolean}){
 const [failed,setFailed]=useState(false)
 const photo=player.id&&['NBA','NFL'].includes(sport)&&!failed
 return <span className={'pd-portrait '+(large?'large':'')}><span>{initial(player.name)}</span>{photo&&<img src={'https://a.espncdn.com/i/headshots/'+sport.toLowerCase()+'/players/full/'+encodeURIComponent(player.id!)+'.png'} loading="lazy" alt="" onError={()=>setFailed(true)}/>}</span>
}
// A user's entered price is a private research input, not a feed quote.
function ManualPriceCheck({platform,spec,values}:{platform:Platform;spec:LineSpec;values:GameValue[]}){
 const [entry,setEntry]=useState('')
 const price=Number(entry),native=platform==='kalshi'
 const valid=entry.trim()!==''&&Number.isInteger(price)&&(native?price>=1&&price<=99:Math.abs(price)>=100&&Math.abs(price)<=100000)
 const plus=valid&&(native?price<=50:price>=100)
 const l5=summarize(values,5,spec),l10=summarize(values,10,spec)
 const form=l5.n===5&&l10.n===10&&(l5.hits??0)>=3&&(l10.hits??0)>=6
 return <div className="rl-manual-check"><label className="mb-input">Check the exact price you see on {bookName(platform)}<input type="text" inputMode={native?'numeric':'text'} placeholder={native?'e.g. 45':'e.g. +125'} value={entry} onChange={e=>setEntry(e.target.value)}/></label>
  {entry.trim()&&<p role="status">{!valid?(native?'Enter the actual whole-cent price (1–99).':'Enter exact American odds, e.g. +125 or -115.'):plus?(form?'Entered price meets the + Money and historical form filters.':'Entered price meets + Money, but form falls short of 3/5 and 6/10.'):'Entered price is not + Money.'}</p>}
  <small>Manual price check only · not a verified sportsbook quote. Numbers must match this exact line and side.</small></div>
}
function PlayerDetail({player,market,catalog,spec,values,sport,history,nfl,loading,platform,manual,side,onMarket,onManual,onSide,onOffer,onSaveResearch,onBack,historyStamp,currentTeamOnly,plusPriceCheck}:{player:Player;market:Market;catalog:Market[];spec:LineSpec|null;values:GameValue[];sport:ScriptSport;history:NBAHistory;nfl:NFLHistoryRow[];loading:boolean;platform:Platform;manual:string;side:BetSide;onMarket:(id:string)=>void;onManual:(line:string)=>void;onSide:(side:BetSide)=>void;onOffer:(q:MarketOffer)=>void;onSaveResearch:(r:SaveResearch|null)=>void;onBack:()=>void;historyStamp:string;currentTeamOnly?:boolean;plusPriceCheck?:boolean}){
 const injury=usePlayerInjury(sport==='NFL'?'NFL':'NBA',sport==='NBA'||sport==='NFL'?player.id:undefined,player.name,player.team)
 const other=player.teamId?player.game.participants.find(t=>t.id!==player.teamId):undefined
 const [range,setRange]=useState<number|'all'|'h2h'>(10)
 const opponentSport=sport==='NBA'||sport==='NFL'?sport:null
 const h2hAvailable=!!(opponentSport&&other&&teamFor(opponentSport,other.name))
 const shown=range==='h2h'?opponentSport&&other?headToHead(values,opponentSport,other.name):[]:chartWindow(values,range)
 const avg=summarize(shown,Math.max(1,shown.length),null)
 const hits=spec&&shown.length?shown.filter(r=>outcome(r.value,spec)==='hit').length:null
 const marketOffers=player.offers.filter(o=>o.marketId===market.id)
 const chosen=market.kind!=='event'&&marketOffers.some(o=>o.side===side&&(market.kind==='binary'||o.line===spec?.line))
 const reference=spec?(spec.platform==='kalshi'&&market.kind==='number'?spec.line+'+ · '+spec.side:market.kind==='binary'?spec.side:spec.side+' '+spec.line):'No line selected'
 const grade=useMemo(()=>{
  if(!other||!player.position||!market.history)return null
  const cutoff=Math.min(Date.now(),Date.parse(player.game.date))
  if(sport==='NBA'){const filtered=Object.fromEntries(Object.entries(history).map(([id,rows])=>[id,rows.filter(r=>Date.parse(r.date)<cutoff)]));const ranks=buildDefenseRankings(filtered,market.history,0,'over');const g=matchupGrade(Object.values(ranks.byPosition).flat(),other.name,player.position);return g?{text:g.value+' allowed / appearance',note:g.position+' · '+g.appearances+' appearances'}:null}
  if(sport==='NFL'){const category=NFL_TOP_PROP_CATEGORIES.find(c=>c===market.history);if(!category)return null;const position=nflPosition(player.position),rows=nflPositionAllowance(nfl.filter(r=>Date.parse(r.date)<cutoff),category,position);const g=rows.find(x=>x.team===teamName('NFL',other.name));return g?{text:g.value.toFixed(1)+' allowed / game',note:position+' · '+g.games+' games'}:null}
  return null
 },[other,player.position,player.game.date,market.history,sport,history,nfl])
 useEffect(()=>{
  if((sport==='NBA'||sport==='NFL')&&player.id&&spec&&market.history&&market.kind==='number'&&spec.platform==='hardrock'&&(spec.side==='over'||spec.side==='under'))onSaveResearch({sport,playerId:player.id,playerName:player.name,statCategory:market.history,line:spec.line,direction:spec.side})
  else onSaveResearch(null)
 },[sport,player.id,player.name,spec?.line,spec?.side,spec?.platform,market.history,market.kind,onSaveResearch])

 return <section className="pd-page" aria-label="Player research">
 <button className="pd-back" onClick={onBack}>‹ Back to players</button>
 <div className="pd-header">
  <div className="pd-identity"><PlayerPortrait key={player.key} player={player} sport={sport} large/><div><div className="pd-player-meta">{[sportLabel(sport),player.team,player.position,player.rosterUnconfirmed?'Observed team · roster unconfirmed':''].filter(Boolean).join(' · ')}</div><h1>{player.name}</h1><h2>{market.label}</h2></div></div>
  <div className="pd-matchup"><span>{player.game.state==='pre'?'Upcoming matchup':'Matchup'}</span><div>{player.game.participants.map(t=><span key={t.id}><TeamLogo team={t}/><b>{t.short||t.name}</b></span>)}</div><small>{stamp(player.game.date)}</small></div>
 </div>
 <div className="pd-tabs" aria-label="Player prop categories">{catalog.map(m=><button type="button" key={m.id} aria-pressed={m.id===market.id} className={m.id===market.id?'active':''} onClick={()=>onMarket(m.id)}>{m.label}</button>)}</div>
 <div className="pd-layout">
  <div className="pd-primary">
   <section className="pd-card pd-line-card"><div className="pd-card-title"><h3>{bookName(platform)} line</h3><span className={'pd-status '+(chosen?'quoted':'')}>{chosen?'Matching published price':'Research reference'}</span></div>
    {market.kind!=='event'?<div className="pd-line-controls">
     {market.kind==='number'&&<label className="mb-input">{platform==='kalshi'?'Threshold (e.g. 20+)':'Line (e.g. 19.5)'}<input type="number" min="0" step="any" placeholder="Enter exact line" value={manual} onChange={e=>onManual(e.target.value)}/></label>}
     <div className="mb-input"><span>{platform==='kalshi'||market.kind==='binary'?'Contract side':'Side'}</span><div className="mb-segment">{(platform==='kalshi'||market.kind==='binary'?['yes','no']:['over','under']).map(s=><button key={s} onClick={()=>onSide(s as BetSide)} aria-pressed={side===s} className={side===s?'chosen':''}>{s==='yes'?'Yes':s==='no'?'No':s==='over'?'Over':'Under'}</button>)}</div></div>
     <div className="pd-current-line"><span>Selected line</span><strong>{reference}</strong></div>
    </div>:<p className="mb-help">This market requires event-specific settlement data; no historical outcome is inferred.</p>}
    {plusPriceCheck&&spec&&<ManualPriceCheck key={market.id+'|'+spec.line+'|'+spec.side} platform={platform} spec={spec} values={values}/>} 
    {marketOffers.length>0?<div className="pd-quotes"><span className="pd-small-label">{market.kind==='event'?'Published prices':'Published prices · choose an exact line'}</span><div className="mb-offers">{marketOffers.map(o=><button type="button" key={o.id} disabled={market.kind==='event'} aria-pressed={market.kind!=='event'&&o.side===side&&(market.kind==='binary'||o.line===spec?.line)} onClick={()=>onOffer(o)} className="mb-offer"><span>{marketLineText(o)}</span><strong>{priceText(o)}</strong><small>{o.unit==='cents'?'Native contract':o.book??'Provider odds'}{platform==='kalshi'&&o.unit==='american'?' · provider odds':''} · {stamp(o.observedAt)}</small></button>)}</div></div>:<p className="mb-help">No fresh {bookName(platform)} price published for this player. {market.kind==='number'?'Enter an exact line from the platform to research it.':''}</p>}
   </section>
   <section className="pd-card pd-stat-card"><div className="pd-card-title"><h3>Statistics</h3><div className="pd-range" aria-label="Game history range">{([5,10,20,'all',...(h2hAvailable?['h2h' as const]:[])] as const).map(n=><button type="button" key={n} className={range===n?'active':''} aria-pressed={range===n} onClick={()=>setRange(n)}>{n==='all'?'All':n==='h2h'?'H2H':'L'+n}</button>)}</div></div>
    <div className="pd-metrics"><div><span>L5 hits</span><Rate values={values} n={5} spec={spec}/></div><div><span>L10 hits</span><Rate values={values} n={10} spec={spec}/></div><div><span>{range===10?'L10 average':'Selected average'}</span><strong>{num(avg.average)}</strong><small>{shown.length} recorded games</small></div></div>
    <div className="pd-chart-heading"><div><strong>{market.label} by game</strong><small>{shown.length} completed games{range==='h2h'&&other?' vs '+other.short:''} · oldest to newest</small></div>{hits!==null&&<div className="pd-window-hit"><b>{hits}/{shown.length}</b><small>hits in view</small></div>}</div>
    {shown.length?<><PlayerStatChart values={shown} spec={spec} label={market.label} sport={sport}/><div className="pd-legend">{spec?<><span><i className="hit"/>Hit</span><span><i className="miss"/>Miss</span>{spec.platform==='hardrock'&&(spec.side==='over'||spec.side==='under')&&<span><i className="push"/>Push</span>}<span><i className="line"/>Reference: {num(spec.line)}</span></>:<span><i className="neutral"/>Recorded result · select a line to compare</span>}</div></>:<div className="pd-no-chart">{loading?'Loading historical data…':'No verified completed-game sample for this market.'}</div>}
   </section>
   <section className="pd-card pd-log-card"><div className="pd-card-title"><h3>Game log</h3><small>{shown.length} recorded games</small></div>{shown.length?<div className="table-wrap"><table className="pd-log"><thead><tr><th>Date</th><th>Opponent</th>{sport==='NBA'&&<th>Minutes</th>}<th>{market.label}</th>{spec&&<th>Outcome</th>}</tr></thead><tbody>{shown.map(r=><tr key={r.gameId}><td>{showDate(r.date)}</td><td>{r.opponent??'—'}</td>{sport==='NBA'&&<td>{num(r.minutes??null)}</td>}<td><b>{num(r.value)}</b></td>{spec&&<td><span className={'pd-outcome '+outcome(r.value,spec)}>{outcome(r.value,spec)}</span></td>}</tr>)}</tbody></table></div>:<p className="mb-help">No game results available.</p>}</section>
  </div>
  <aside className="pd-context"><section className="pd-card"><div className="pd-card-title"><h3>Matchup context</h3></div><div className="pd-context-row"><span>Injury status</span><strong>{injury??'Not verified'}</strong></div><div className="pd-context-row"><span>Opponent defense{other?' · '+other.short:''}</span><strong>{grade?.text??'No comparable sample'}</strong>{grade&&<small>{grade.note}</small>}</div>{sport==='NBA'&&<div className="pd-context-row"><span>Recent playing time</span><strong>{values.length&&values.slice(0,5).some(r=>r.minutes!==undefined)?num(values.slice(0,5).reduce((a,r)=>a+(r.minutes??0),0)/values.slice(0,5).filter(r=>r.minutes!==undefined).length)+' min':'—'}</strong><small>Last 5 recorded games, not projected</small></div>}</section>
  <section className="pd-card"><div className="pd-card-title"><h3>Data coverage</h3></div><div className="pd-context-row"><span>Historical sample</span><strong>{values.length} games{currentTeamOnly?' · current team':''}</strong><small>{historyStamp?'Published '+stamp(historyStamp)+(exactAge(historyStamp,36*3600000)?'':' · older snapshot'):'Observed completed-game data when available'}</small></div><div className="pd-context-row"><span>Market source</span><strong>{bookName(platform)}</strong><small>{platform==='kalshi'?'Yes hits at or above the threshold; No below.':'Over/Under uses the exact line; equal values push.'}</small><a className="pd-source" href={sourceUrl(platform)} target="_blank" rel="noreferrer">View platform ↗</a></div></section><p className="mb-help">Historical results are not predictions. Missing data is never counted as a zero.</p></aside>
 </div>
 </section>
}

export default function MarketBoard({sport,platform,mode,onSaveResearch}:Props){
 const catalog=useMemo(()=>marketsFor(sport,platform),[sport,platform])
 const [day,setDay]=useState(dayET(new Date())),[league,setLeague]=useState(leagues[sport][0][0] as string)
 const [games,setGames]=useState<Fixture[]>([]),[gameId,setGameId]=useState(''),[loadState,setLoadState]=useState('Loading schedule…')
 const [major,setMajor]=useState<MajorSnapshot|null>(null),[kalshi,setKalshi]=useState<KalshiSnapshot|null>(null),[oddsLoaded,setOddsLoaded]=useState(false)
 const [roster,setRoster]=useState<RosterPlayer[]>([]),[rosterLoading,setRosterLoading]=useState(false),[history,setHistory]=useState<NBAHistory>({}),[nflRows,setNflRows]=useState<NFLHistoryRow[]>([]),[historyStamp,setHistoryStamp]=useState(''),[historyLoading,setHistoryLoading]=useState(false)
 const [otherRows,setOtherRows]=useState<Observation[]>([]),[collegeRows,setCollegeRows]=useState<NFLHistoryRow[]>([]),[otherLoading,setOtherLoading]=useState(false),[otherGameId,setOtherGameId]=useState('')
 const [marketId,setMarketId]=useState(catalog[0]?.id??''),[query,setQuery]=useState(''),[team,setTeam]=useState(''),[position,setPosition]=useState(''),[selected,setSelected]=useState(''),[limit,setLimit]=useState(24),[sort,setSort]=useState('coverage'),[onlyOffers,setOnlyOffers]=useState(false)
 const [lineView,setLineView]=useState<'all'|LineView>('all'),[rankInjuries,setRankInjuries]=useState<InjuryData|null>(null),[rankInjuriesLoading,setRankInjuriesLoading]=useState(false)
 const supportsRanked=mode==='props'&&(sport==='NBA'||sport==='NFL')
 const showRanked=supportsRanked&&lineView!=='all'
 const boardState=useRef<{marketId:string;manual:string;side:BetSide;scrollY:number}|null>(null)
 const [manual,setManual]=useState(''),[side,setSide]=useState<BetSide>(platform==='kalshi'?'yes':'over'),[refresh,setRefresh]=useState(0),[now,setNow]=useState(Date.now())
 const feed=leagues[sport].find(l=>l[0]===league)??leagues[sport][0]
 const market=catalog.find(x=>x.id===marketId)??catalog[0]
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t)},[])
 useEffect(()=>{
  if(!showRanked||(sport!=='NBA'&&sport!=='NFL'))return
  let active=true;setRankInjuries(null)
  const load=()=>{setRankInjuriesLoading(true);void loadInjuryReport(sport).then(d=>{if(active)setRankInjuries(d)}).catch(()=>{if(active)setRankInjuries(null)}).finally(()=>{if(active)setRankInjuriesLoading(false)})}
  load();const t=setInterval(load,5*60000)
  return()=>{active=false;clearInterval(t)}
 },[showRanked,sport,refresh])
 useEffect(()=>{const c=new AbortController();let active=true;setGames([]);setLoadState('Loading schedule…')
 void (async()=>{try{const data=await getJSON<unknown>(endpoint+feed[1]+'/scoreboard?dates='+day.replaceAll('-','')+'&limit=500',c.signal);if(!active)return
 const g=normalizeEvents(data,feed[0],feed[1]).sort((a,b)=>a.date.localeCompare(b.date));setGames(g);setGameId(id=>g.some(x=>x.id===id)?id:'');setLoadState(g.length?'':'No games on this date.')
 }catch{if(!active)return
 try{const data=await getJSON<any>('/edgeiq-daily.json',c.signal);const g=publishedGames(data,sport,day,feed[0],feed[1]);if(!active)return;setGames(g);setGameId(id=>g.some(x=>x.id===id)?id:'');setLoadState(g.length?'Using published schedule; live schedule unavailable.':'Schedule unavailable. Try refresh or another date.')}catch{if(active)setLoadState('Schedule unavailable. Try refresh.')}
 }})();return()=>{active=false;c.abort()}},[sport,day,feed[0],feed[1],refresh])
 useEffect(()=>{const c=new AbortController();let active=true;setOddsLoaded(false)
 async function load(){try{const data=await getJSON<MajorSnapshot>('/edgeiq-major-odds.json',c.signal);if(active)setMajor(data);if(platform==='kalshi'){try{const native=await getJSON<KalshiSnapshot>('/edgeiq-kalshi-markets.json',c.signal);if(active)setKalshi(native)}catch{if(active)setKalshi(null)}}}catch{if(active){setMajor(null);setKalshi(null)}}finally{if(active)setOddsLoaded(true)}}
 void load();const t=setInterval(load,60000);return()=>{active=false;c.abort();clearInterval(t)}},[platform,refresh])
 useEffect(()=>{if(mode!=='props')return;const c=new AbortController();let active=true;setHistoryLoading(true);setHistoryStamp('');setHistory({});setNflRows([])
 void (async()=>{try{
 if(sport==='NBA'){if(usingLicensedFeed){const d=await getVerifiedFeed<{history:NBAHistory}>('NBA');if(active){setHistory(d.data.history??{});setHistoryStamp(d.refreshedAt)}}else{const d=await getJSON<any>('/edgeiq-nba-history.json',c.signal);if(active&&d.schemaVersion===1&&d.history&&typeof d.history==='object'&&Number.isFinite(Date.parse(d.generatedAt))){setHistory(d.history);setHistoryStamp(d.generatedAt)}}}
 else if(sport==='NFL'){const d=await getJSON<any>('/edgeiq-nfl-top-history.json',c.signal);if(active&&d.schemaVersion===1&&Array.isArray(d.rows)&&Number.isFinite(Date.parse(d.generatedAt))){setNflRows(mergeNFLRows(d.rows,[],Date.now()));setHistoryStamp(d.generatedAt)}}
 }catch{/* no fabricated values */}finally{if(active)setHistoryLoading(false)}})()
 return()=>{active=false;c.abort()}},[sport,mode,refresh])
 const slate=useMemo(()=>games.filter(g=>!gameId||g.id===gameId),[games,gameId])
 const rosterGames=useMemo(()=>slate.filter(g=>g.state==='pre'&&Date.parse(g.date)>now),[slate,now])
 const teamKey=[...new Set(rosterGames.flatMap(g=>g.participants.map(t=>t.id)))].sort().join('|')
 useEffect(()=>{setRoster([]);if(mode!=='props'||!teamKey||['TENNIS','MMA'].includes(sport)){setRosterLoading(false);return;}let active=true;const c=new AbortController();setRosterLoading(true)
 void (async()=>{let entries:RosterPlayer[]=[];const teams=[...new Map(rosterGames.flatMap(g=>g.participants).map(t=>[t.id,t])).values()]
 try{if(sport==='NBA'||sport==='NFL'){const d=await getJSON<any>('/edgeiq-current-rosters.json',c.signal);if(d.schemaVersion===1&&exactAge(d.generatedAt,18*3600000))entries=Object.entries(d[sport]??{}).flatMap(([id,raw])=>{const p=raw as any;return p.name&&p.teamId?[{id,name:p.name,teamId:String(p.teamId),team:p.teamName??p.team??'',position:p.position??''}]:[]})}}catch{}
 const missing=teams.filter(t=>!entries.some(p=>p.teamId===t.id))
 // Limit browser roster fan-out; individual matchup selection offers narrower coverage.
 for(let i=0;i<Math.min(missing.length,30);i+=6){const part=await Promise.allSettled(missing.slice(i,i+6).map(async t=>normalizeRoster(await getJSON<any>(endpoint+feed[1]+'/teams/'+encodeURIComponent(t.id)+'/roster',c.signal),t)));entries.push(...part.flatMap(x=>x.status==='fulfilled'?x.value:[]));if(!active)return}
 if(active){setRoster(entries);setRosterLoading(false)}})()
 return()=>{active=false;c.abort()}},[sport,mode,feed[1],teamKey,refresh])
 const offers=useMemo(()=>slate.flatMap(g=>platform==='hardrock'?hardRockOffers(major,g,sport,now,mode==='games'):(()=>{const native=kalshiOffers(kalshi,g,sport,now,mode==='games');const provider=kalshiProviderOffers(major,g,sport,now,mode==='games');const identity=(o:MarketOffer)=>[normalizedName(o.participant),o.marketId,o.line,o.side].join('|');const used=new Set(native.map(identity));return [...native,...provider.filter(o=>!used.has(identity(o)))]})()),[slate,platform,major,kalshi,sport,now,mode])
 const rankedHistoryFresh=!!historyStamp&&exactAge(historyStamp,36*3600000)
 const researchRoster=useMemo(()=>showRanked&&rankedHistoryFresh&&(sport==='NBA'||sport==='NFL')?recentRosterFallback(sport,roster,slate,history,nflRows,now):roster,[showRanked,rankedHistoryFresh,sport,roster,slate,history,nflRows,now])
 const entries=useMemo(()=>gamePlayers(slate,researchRoster,offers,sport,now),[slate,researchRoster,offers,sport,now])
 const evidenceGame=games.find(g=>g.id===gameId)??entries.find(p=>p.key===selected)?.game
 useEffect(()=>{
  if(mode!=='props'||!evidenceGame||['NBA','NFL','TENNIS','MMA'].includes(sport)){setOtherRows([]);setCollegeRows([]);setOtherLoading(false);setOtherGameId('');return}
  const game=evidenceGame,c=new AbortController();let active=true;setOtherRows([]);setCollegeRows([]);setOtherGameId('');setOtherLoading(true)
  void (async()=>{try{
   const cutoff=Math.min(Date.now(),Date.parse(game.date)),date=(n:number)=>new Date(n).toISOString().slice(0,10).replaceAll('-',''),ids=new Set(game.participants.map(p=>p.id))
   const windows=Array.from({length:5},(_,i)=>[date(cutoff-(i+1)*7*86400000),date(cutoff-i*7*86400000)])
   const results=await Promise.allSettled(windows.map(([start,end])=>getJSON<any>(endpoint+game.path+'/scoreboard?dates='+start+'-'+end+'&limit=1000',c.signal)))
   const past=eligibleHistory(results.flatMap(r=>r.status==='fulfilled'?normalizeEvents(r.value,game.league,game.path):[]),game,Date.now())
   const games=[...new Map(game.participants.flatMap(t=>past.filter(g=>g.participants.some(p=>p.id===t.id)).slice(0,10)).map(g=>[g.id,g])).values()]
   const rows:Observation[]=[],nfl:NFLHistoryRow[]=[]
   for(let i=0;i<games.length;i+=5){const batch=await Promise.allSettled(games.slice(i,i+5).map(async g=>({g,payload:await getJSON<any>(endpoint+g.path+'/summary?event='+encodeURIComponent(g.eventId),c.signal)})));if(!active)return
    for(const result of batch){if(result.status!=='fulfilled')continue;const {g,payload}=result.value;if(sport==='NCAAF')nfl.push(...parseNFLBoxscore(payload,{id:g.id,date:g.date,teams:g.participants.map(t=>({abbreviation:t.short}))}));else rows.push(...parseOtherMarketBox(payload,g,ids))}
   }
   if(active){setOtherRows(rows);setCollegeRows(mergeNFLRows(nfl,[],cutoff));setOtherGameId(game.id)}
  }catch{}finally{if(active)setOtherLoading(false)}})()
  return()=>{active=false;c.abort()}
 },[sport,mode,evidenceGame?.id,evidenceGame?.path,refresh])
 const teams=[...new Map(slate.flatMap(g=>g.participants).map(t=>[t.id,t])).values()]
 const positions=[...new Set(entries.filter(p=>!team||p.teamId===team).map(p=>p.position).filter(Boolean))].sort()
 const spec:LineSpec|null=market?.kind==='binary'?{platform,side:side==='no'?'no':'yes',line:1}:market?.kind==='number'&&manual.trim()&&Number.isFinite(Number(manual))&&Number(manual)>=0?{platform,side,line:Number(manual)}:null
 const evidence=useMemo(()=>market?new Map(entries.map(p=>[p.key,sport==='NBA'||sport==='NFL'?recordsFor(p,market,history,nflRows,sport,now):p.game.id===otherGameId&&p.id?(sport==='NCAAF'?recordsFor(p,market,{},collegeRows,'NFL',now):otherRecords(otherRows,p.id,market,sport,Math.min(now,Date.parse(p.game.date)))):[]])):new Map<string,GameValue[]>(),[entries,market,history,nflRows,sport,now,otherGameId,otherRows,collegeRows])
 const filtered=entries.filter(p=>!!market&&(p.offers.some(o=>o.marketId===market.id)||!onlyOffers&&canResearch(p,market,sport))&&(!query||clean(p.name+' '+p.team+' '+p.position).includes(clean(query)))&&(!team||p.teamId===team)&&(!position||p.position===position))
 .sort((a,b)=>{if(sort==='name')return a.name.localeCompare(b.name);if(sort==='hits'&&spec){const ar=summarize(evidence.get(a.key)??[],10,spec).rate??-1,br=summarize(evidence.get(b.key)??[],10,spec).rate??-1;if(br!==ar)return br-ar}
 const offerCount=(p:Player)=>p.offers.filter(o=>o.marketId===market?.id).length;return Number(offerCount(b)>0)-Number(offerCount(a)>0)||Math.min(10,(evidence.get(b.key)??[]).length)-Math.min(10,(evidence.get(a.key)??[]).length)||a.name.localeCompare(b.name)})
 const injuriesReady=!!rankInjuries?.available&&exactAge(rankInjuries.checkedAt,2*3600000)
 const researchBoard=useMemo(()=>{
  if(!showRanked||(sport!=='NBA'&&sport!=='NFL')||!rankedHistoryFresh)return {quoted:[],references:[]}
  const candidates:LineCandidate[]=[],referenceCandidates:ReferenceCandidate[]=[]
  const nbaRanks=new Map<string,ReturnType<typeof buildDefenseRankings>>(),nflRanks=new Map<string,ReturnType<typeof nflPositionAllowance>>()
  const nbaBefore:NBAHistory=sport==='NBA'?Object.fromEntries(Object.entries(history).map(([id,rows])=>[id,rows.filter(r=>Date.parse(r.date)<now)])):{}
  const nflBefore=sport==='NFL'?mergeNFLRows(nflRows,roster,now):[]
  const nflByPlayer=new Map<string,NFLHistoryRow[]>()
  for(const r of nflBefore){const list=nflByPlayer.get(r.playerId)??[];list.push(r);nflByPlayer.set(r.playerId,list)}
  for(const p of entries){
   if(!p.id||!p.teamId||p.game.state!=='pre'||Date.parse(p.game.date)<=now)continue
   const playerTeam=teamFor(sport,p.team),opponent=p.game.participants.find(t=>t.id!==p.teamId)
   if(!playerTeam||!opponent||!p.game.participants.some(t=>t.id===p.teamId))continue
   const injury=rankInjuries?findInjury(rankInjuries.injuries,p.id,p.name,p.team,p.teamId):undefined
   if(shouldExcludeInjury(injury))continue
   const sameTeam=(name:string|undefined)=>!!name&&teamFor(sport,name)?.code===playerTeam.code
   const ownNBA:NBAHistory={[p.id]:(nbaBefore[p.id]??[]).filter(r=>sameTeam(r.team))}
   const ownNFL=(nflByPlayer.get(p.id)??[]).filter(r=>sameTeam(r.team))
   if(sport==='NBA'&&(ownNBA[p.id]?.length??0)<10||sport==='NFL'&&ownNFL.length<10)continue
   const valuesByMarket=new Map<string,GameValue[]>()
   const getValues=(def:Market)=>{
    let values=valuesByMarket.get(def.id)
    if(!values){values=recordsFor(p,def,ownNBA,ownNFL,sport,now);valuesByMarket.set(def.id,values)}
    return values
   }
   const matchupFor=(def:Market,side:string):MatchupEvidence|undefined=>{
    if(!def.history)return
    const high=side==='over'||side==='yes'
    const direction=(percentile:number):MatchupEvidence['support']=>{
     const relative=high?percentile:1-percentile
     return relative>=.6?'supporting':relative<=.2?'challenging':'neutral'
    }
    if(sport==='NBA'){
     let ranks=nbaRanks.get(def.history)
     if(!ranks){ranks=buildDefenseRankings(nbaBefore,def.history,0,'over');nbaRanks.set(def.history,ranks)}
     const g=matchupGrade(Object.values(ranks.byPosition).flat(),opponent.name,p.position)
     if(g){const percentile={A:.9,B:.7,C:.5,D:.3,F:.1}[g.grade];return {label:opponent.short+' vs '+g.position+': '+g.value+' allowed/appearance',support:direction(percentile??.5)}}
    }else{
     const category=NFL_TOP_PROP_CATEGORIES.find(c=>c===def.history),pos=nflPosition(p.position)
     if(category&&pos){
      const key=category+'|'+pos
      let ranks=nflRanks.get(key)
      if(!ranks){ranks=nflPositionAllowance(nflBefore,category,pos);nflRanks.set(key,ranks)}
      const match=ranks.find(r=>r.team===teamName('NFL',opponent.name))
      if(match&&ranks.length>=10){
       const lower=ranks.filter(r=>r.value<match.value).length,tied=ranks.filter(r=>r.value===match.value).length
       const percentile=(lower+(tied-1)/2)/(ranks.length-1)
       return {label:opponent.short+' vs '+pos+': '+match.value.toFixed(1)+' allowed/game',support:direction(percentile)}
      }
     }
    }
   }
   const base=(def:Market,values:GameValue[],side:string)=>({
    playerKey:p.key,playerName:p.name,team:p.team,position:p.position,opponent:opponent.short||opponent.name,gameId:p.game.id,gameTime:p.game.date,market:def,values,headToHead:headToHead(values,sport,opponent.name),injuryRisk:false,matchup:matchupFor(def,side)
   })
   if(injuriesReady&&!p.rosterUnconfirmed)for(const offer of p.offers){
    const def=catalog.find(m=>m.id===offer.marketId)
    if(!def||def.kind==='event'||!def.history||!canResearch(p,def,sport))continue
    const values=getValues(def)
    if(values.length>=10)candidates.push({...base(def,values,offer.side),offer})
   }
   // The reference is deliberately unpriced and is calculated even when the
   // authorized odds feed is empty. It is never counted as a quoted pick.
   for(const def of catalog){
    if(def.kind!=='number'||!def.history||!canResearch(p,def,sport))continue
    const values=getValues(def)
    if(values.length<10)continue
    if(sport==='NBA'){
     const minutes=values.slice(0,5).map(v=>v.minutes).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v))
     if(minutes.length===5&&minutes.reduce((a,b)=>a+b,0)/5<12)continue
    }
    for(const ref of benchmarkSpecs(def,platform,values,now)){
     referenceCandidates.push({...base(def,values,ref.spec.side),...ref,rosterUnconfirmed:p.rosterUnconfirmed})
    }
   }
  }
  return {quoted:rankResearchLines(candidates,platform,lineView,now),references:rankReferenceLines(referenceCandidates,lineView,now)}
 },[showRanked,lineView,sport,rankedHistoryFresh,injuriesReady,rankInjuries,entries,history,nflRows,catalog,platform,now,roster])
 const current=entries.find(p=>p.key===selected)
 const currentTeamDetail=showRanked&&current?.id&&market&&(sport==='NBA'||sport==='NFL')?(()=>{
  const id=current.id!,identity=teamFor(sport,current.team)
  const sameTeam=(name:string|undefined)=>!!identity&&!!name&&teamFor(sport,name)?.code===identity.code
  return recordsFor(current,market,{[id]:(history[id]??[]).filter(r=>sameTeam(r.team))},nflRows.filter(r=>r.playerId===id&&sameTeam(r.team)),sport,now)
 })():null
 const setMatch=(id:string)=>{setGameId(id);onSaveResearch(null);setSelected('');setTeam('');setPosition('');setLimit(24)}
 const changeMarket=(id:string)=>{setMarketId(id);onSaveResearch(null);setManual('');const m=catalog.find(x=>x.id===id);setSide(platform==='kalshi'||m?.kind==='binary'?'yes':'over');setSelected('');setLimit(24)}
 const openPlayer=(p:Player)=>{boardState.current={marketId,manual,side,scrollY:window.scrollY};if(!manual&&market?.kind==='number'){const line=uniqueQuotedLine(p.offers,market.id);if(line!==null)setManual(String(line))}setSelected(p.key);window.scrollTo({top:0,behavior:'instant'})}
 const openRanked=(line:ResearchTarget)=>{const p=entries.find(x=>x.key===line.playerKey&&x.game.id===line.gameId);if(!p)return;boardState.current={marketId,manual,side,scrollY:window.scrollY};setMarketId(line.market.id);setManual(String(line.spec.line));setSide(line.spec.side);setSelected(p.key);window.scrollTo({top:0,behavior:'instant'})}
 const backToPlayers=()=>{const saved=boardState.current;boardState.current=null;setSelected('');onSaveResearch(null);if(saved){setMarketId(saved.marketId);setManual(saved.manual);setSide(saved.side);requestAnimationFrame(()=>window.scrollTo({top:saved.scrollY,behavior:'instant'}))}else window.scrollTo({top:0,behavior:'instant'})}
 const detailMarket=(id:string)=>{if(id===marketId)return;setMarketId(id);const m=catalog.find(x=>x.id===id),line=m?.kind==='number'&&current?uniqueQuotedLine(current.offers,id):null;setManual(line===null?'':String(line));setSide(platform==='kalshi'||m?.kind==='binary'?'yes':'over');onSaveResearch(null)}
 const useOffer=(q:MarketOffer)=>{if(q.line!==null){setManual(String(q.line));setSide(q.side as BetSide)}else if(q.side==='yes'||q.side==='no')setSide(q.side)}
 const refreshAll=()=>{setNow(Date.now());setRefresh(n=>n+1)}
 const matchCount=mode==='games'||showRanked?offers.length:offers.filter(o=>o.marketId===market?.id).length
 if(mode==='props'&&current&&market)return <PlayerDetail key={current.key} player={current} market={market} catalog={catalog.filter(m=>m.id===market.id||current.offers.some(o=>o.marketId===m.id)||canResearch(current,m,sport))} spec={spec} values={currentTeamDetail??evidence.get(current.key)??[]} sport={sport} history={history} nfl={nflRows} loading={historyLoading||otherLoading} platform={platform} manual={manual} side={side} onMarket={detailMarket} onManual={setManual} onSide={setSide} onOffer={useOffer} onBack={backToPlayers} onSaveResearch={onSaveResearch} historyStamp={historyStamp} currentTeamOnly={showRanked} plusPriceCheck={showRanked&&lineView==='plus'}/>
 return <div className="mb-workspace">
 <div className="mb-title"><div><h1>{sportLabel(sport)} {mode==='props'?'player props':'game lines'}</h1><p>{mode==='props'?'Find a player, select a market and review their recent results.':'Choose a matchup to see available winner, spread and total quotes.'}</p></div><button className="mb-secondary" onClick={refreshAll}>↻ Refresh</button></div>
 <section className="mb-panel mb-games"><div className="mb-panel-head"><h2>Games</h2><div className="mb-date"><button aria-label="Previous day" onClick={()=>{setDay(shiftDay(day,-1));setMatch('')}}>‹</button><input type="date" aria-label="Schedule date (Eastern Time)" value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setMatch('')}}}/><button aria-label="Next day" onClick={()=>{setDay(shiftDay(day,1));setMatch('')}}>›</button></div></div>
 {leagues[sport].length>1&&<label className="mb-league">League<select value={league} onChange={e=>{setLeague(e.target.value);setMatch('')}}>{leagues[sport].map(l=><option key={l[0]}>{l[0]}</option>)}</select></label>}
 <div className="mb-slate"><button type="button" className={'mb-match mb-all '+(!gameId?'chosen':'')} aria-pressed={!gameId} onClick={()=>setMatch('')}><strong>All games</strong><small>{games.length} matchups</small></button>{games.map(g=><Matchup key={g.id} game={g} selected={gameId===g.id} onClick={()=>setMatch(g.id)}/>)}</div>{loadState&&<p className="mb-help" role="status">{loadState}</p>}</section>
 <div className="mb-feed"><span className={'mb-dot '+(matchCount?'active':'')}/><span><strong>{!oddsLoaded?'Checking prices':matchCount?matchCount+' current prices':'No current prices'}</strong> · {bookName(platform)}{platform==='kalshi'?' Yes/No contracts':' sportsbook odds'}</span><a href={sourceUrl(platform)} target="_blank" rel="noreferrer">View {bookName(platform)} ↗</a></div>
 {mode==='games'?<section className="mb-panel mb-game-lines"><h2>Game markets</h2>{slate.length?slate.map(g=><article key={g.id} className="mb-game-line"><h3>{g.participants.map(t=>t.name).join(' vs ')}</h3><small>{clock(g.date)} ET · {g.status}</small>{offers.some(o=>o.gameId===g.id)?<div className="mb-offers">{offers.filter(o=>o.gameId===g.id).map(o=><div className="mb-offer" key={o.id}><span>{o.participant} · {o.label} · {marketLineText(o)}</span><strong>{priceText(o)}</strong><small>{o.unit==='cents'?'Native contract':o.book??'Provider odds'}{platform==='kalshi'&&o.unit==='american'?' · provider odds':''} · {stamp(o.observedAt)}</small></div>)}</div>:<p className="mb-help">No fresh {bookName(platform)} game prices published.</p>}</article>):<div className="mb-empty">Select a date with scheduled games.</div>}<p className="mb-help">Only actual, matched prices are displayed. Prices can change; confirm availability on the platform.</p></section>:<>
 {supportsRanked&&<div className="rl-view-switch" role="group" aria-label="Player prop research view">{([['all','All props'],['favorable','Favorable lines'],['plus','+ Money']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={lineView===id} onClick={()=>setLineView(id)}>{label}</button>)}</div>}
 {showRanked?<ResearchLines key={lineView} view={lineView} platform={platform} games={slate.filter(g=>g.state==='pre'&&Date.parse(g.date)>now)} lines={researchBoard.quoted} references={researchBoard.references} busy={historyLoading||loadState.startsWith('Loading')||(!rankedHistoryFresh&&rosterLoading)} injuryPending={rankInjuriesLoading} pricesPending={!oddsLoaded} historyFresh={rankedHistoryFresh} injuriesReady={injuriesReady} quotes={offers.length} snapshotTime={platform==='kalshi'&&kalshi?.generatedAt?kalshi.generatedAt:major?.generatedAt} onResearch={openRanked}/>:<>
 <section className="mb-panel mb-filters"><div className="mb-panel-head"><h2>Market</h2><small>{bookName(platform)} market types</small></div>
 {catalog.length?<><div className="mb-categories" aria-label="Prop category">{catalog.map(m=><button key={m.id} aria-pressed={m.id===market?.id} onClick={()=>changeMarket(m.id)} className={m.id===market?.id?'chosen':''}>{m.label}</button>)}</div>
 <div className="mb-research-controls">
 <label className="mb-input mb-search">Search player<input placeholder="Player name or team" value={query} onChange={e=>{setQuery(e.target.value);setLimit(24)}}/></label>
 <label className="mb-input">Team<select value={team} onChange={e=>{setTeam(e.target.value);setPosition('');setLimit(24)}}><option value="">All teams</option>{teams.map(t=><option value={t.id} key={t.id}>{t.short||t.name}</option>)}</select></label>
 <label className="mb-input">Position<select value={position} onChange={e=>{setPosition(e.target.value);setLimit(24)}}><option value="">All positions</option>{positions.map(p=><option key={p}>{p}</option>)}</select></label>
 {market?.kind==='number'&&<label className="mb-input">{platform==='kalshi'?'Threshold (e.g. 20+)':'Line (e.g. 19.5)'}<input type="number" min="0" step="any" placeholder="Enter exact line" value={manual} onChange={e=>setManual(e.target.value)}/></label>}
 {market?.kind!=='event'&&<div className="mb-input"><span>{platform==='kalshi'||market?.kind==='binary'?'Contract side':'Side'}</span><div className="mb-segment">{(platform==='kalshi'||market?.kind==='binary'?['yes','no']:['over','under']).map(s=><button className={side===s?'chosen':''} aria-pressed={side===s} key={s} onClick={()=>setSide(s as BetSide)}>{s==='yes'?'Yes':s==='no'?'No':s==='over'?'Over':'Under'}</button>)}</div></div>}
 </div><p className="mb-help">{market?.kind==='event'?'Historical outcome research is not connected for this event market.':platform==='kalshi'?'A Yes contract hits at or above the entered threshold; No hits below it.':'Over/Under uses the exact entered line; equal values are pushes.'} {market?.kind==='number'?'An entered line is a research reference, not a quoted offer.':''}</p></>:<div className="mb-empty">No documented player markets for this selection.</div>}</section>
 <section className="mb-panel mb-player-panel"><div className="mb-panel-head mb-player-head"><div><h2>Players <span>{filtered.length}</span></h2><small>{historyLoading||otherLoading?'Loading game history…':historyStamp?'Completed-game history · '+stamp(historyStamp)+(exactAge(historyStamp,36*3600000)?'':' · older snapshot'):otherGameId?'Observed matchup history · ESPN':'Select a matchup or player to research available history'}</small></div><div className="mb-table-tools"><label className="mb-check"><input type="checkbox" checked={onlyOffers} onChange={e=>{setOnlyOffers(e.target.checked);setLimit(24)}}/>Quoted only</label><select aria-label="Sort players" value={sort} onChange={e=>setSort(e.target.value)}><option value="coverage">Available data</option><option value="name">Name A–Z</option><option value="hits" disabled={!spec}>L10 hit rate</option></select></div></div>
 <div className="mb-player-table"><div className="mb-table-heading"><span>Player</span><span>{bookName(platform)} line</span><span>Last 5</span><span>Last 10</span><span>L10 avg</span><span/></div>
 {filtered.slice(0,limit).map(p=>{const rows=evidence.get(p.key)??[],off=p.offers.filter(o=>o.marketId===market?.id),avg=summarize(rows,10,null);return <div className="mb-player-wrap" key={keyFor(p)}><button type="button" className={'mb-player-row '+(current?.key===p.key?'open':'')} aria-label={'Research '+p.name} onClick={()=>openPlayer(p)}>
 <span className="mb-player-name"><PlayerPortrait key={p.key} player={p} sport={sport}/><span><strong>{p.name}</strong><small>{[p.team,p.position].filter(Boolean).join(' · ')||p.game.participants.map(t=>t.short||t.name).join(' vs ')}</small><small className="mb-mobile-quote">{off.length?off.length+' prices':'No published line'}</small></span></span>
 <span className="mb-player-quote">{off.length?<><strong>{off.length} price{off.length===1?'':'s'}</strong><small>View exact lines</small></>:<span className="mb-muted">Not published</span>}</span>
 <Rate values={rows} n={5} spec={spec}/><Rate values={rows} n={10} spec={spec}/><span className="mb-average">{num(avg.average)}</span><span className="mb-chevron">›</span></button>
</div>})}
 {!filtered.length&&<div className="mb-empty"><strong>{rosterLoading||loadState.startsWith('Loading')?'Loading available players…':onlyOffers?'No current quotes match your filters.':games.length?'No players match this market or available roster.':'No games available.'}</strong><p>{onlyOffers?'Turn off Quoted only to explore historical research.':games.length?'Try changing the game, market or filters.':'Choose a different date or refresh the schedule.'}</p></div>}
 </div>{filtered.length>limit&&<button className="mb-more" type="button" onClick={()=>setLimit(n=>n+24)}>Show more players ({filtered.length-limit} remaining)</button>}
 <p className="mb-help mb-table-foot">A dash means there is no complete sample or line. Players without prices are historical research only; roster inclusion is not a confirmed lineup.</p></section>
 </>}
 </>}
 <div className="mb-disclosure">Market categories are documented by {bookName(platform)}, but offerings vary by event, league, location and time. EDGEIQ does not accept wagers. Historical results do not guarantee future outcomes.</div>
 </div>
}

