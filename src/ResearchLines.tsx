import {useState} from 'react'
import {marketLineText,priceText,type Platform} from './analytics/sportsbookMarkets'
import type {Fixture} from './analytics/scriptSports'
import type {LineView,RankedLine,RankedReferenceLine,ResearchTarget} from './analytics/researchLines'
import './ResearchLines.css'

type Props={view:LineView;platform:Platform;games:Fixture[];lines:RankedLine[];references:RankedReferenceLine[];busy:boolean;historyFresh:boolean;injuriesReady:boolean;injuryPending:boolean;pricesPending:boolean;quotes:number;snapshotTime?:string;onResearch:(line:ResearchTarget)=>void}
type CardLine=RankedLine|RankedReferenceLine
const hits=(s:RankedLine['last5'])=>s.n?s.hits+'/'+s.n:'—'
const stamp=(time:string)=>new Date(time).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET'
const fullStamp=(time:string)=>new Date(time).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET'
const capital=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1)
const refText=(p:RankedReferenceLine)=>p.spec.platform==='kalshi'?p.spec.line+'+ · '+capital(p.spec.side):capital(p.spec.side)+' '+p.spec.line
const source=(p:Platform)=>p==='kalshi'?'Kalshi':'Hard Rock Bet'
function Card({p,plus,platform,onResearch}:{p:CardLine;plus:boolean;platform:Platform;onResearch:(line:ResearchTarget)=>void}){
 const quoted='offer' in p
 const line=quoted?marketLineText(p.offer):refText(p)
 return <button type="button" className={'rl-card'+(quoted?'':' rl-reference')} onClick={()=>onResearch(p)} aria-label={'Research '+p.playerName+' '+p.market.label+' '+line}>
  <div className="rl-card-top"><div><strong>{p.playerName}</strong><small>{[p.team,p.position,'vs '+p.opponent].filter(Boolean).join(' · ')}</small>{!quoted&&p.rosterUnconfirmed&&<small className="rl-roster-note">Recent team · roster unconfirmed</small>}</div>
   {quoted?<div className={'rl-price '+(plus?'rl-plus':'')}><b>{priceText(p.offer)}</b><small>{p.offer.unit==='cents'?'Kalshi contract':p.offer.book??(platform==='kalshi'?'Kalshi provider':'Hard Rock Bet')}</small></div>:<div className="rl-reference-tag">Reference only<small>No quoted price</small></div>}
  </div>
  <div className="rl-line"><span>{p.market.label}</span><b>{line}</b></div>
  <div className="rl-stats">{([['L5',p.last5],['L10',p.last10],['L20',p.last20],['H2H',p.h2h]] as const).map(([label,s])=><div key={label}><small>{label}</small><b>{hits(s)}</b></div>)}</div>
  <div className="rl-match">{p.matchup?<span className={p.matchup.support==='supporting'?'rl-support':''}>{p.matchup.label}</span>:<span>Position matchup data unavailable</span>}{quoted?<span>Observed {stamp(p.offer.observedAt)}</span>:<span>Baseline: {p.baselineGames} earlier games</span>}</div>
  <div className="rl-card-foot"><span>{quoted?'Price break-even: '+(p.breakeven*100).toFixed(1)+'%'+(p.offer.unit==='cents'?' before fees':''):plus?'Check for '+(platform==='kalshi'?'50¢ or below':'+100 or better')+' on the platform':'Verify the actual line before use'}</span><span>Research ›</span></div>
 </button>
}
export default function ResearchLines({view,platform,games,lines,references,busy,historyFresh,injuriesReady,injuryPending,pricesPending,quotes,snapshotTime,onResearch}:Props){
 const [expanded,setExpanded]=useState<Record<string,boolean>>({})
 const plus=view==='plus'
 // A matchup without qualified quoted lines can still have an explicitly
 // unpriced research shortlist. Do not mix it into the quoted pick count.
 const quotedGames=new Set(lines.map(p=>p.gameId))
 const fallback=references.filter(p=>!quotedGames.has(p.gameId))
 const reason=pricesPending?'Checking current prices.':!quotes?'No current '+source(platform)+' prices.':!injuriesReady?'An injury screening check is not yet available.':'No quoted lines meet the form and matchup requirements.'
 const referenceLabel=plus?'+ Money price-check watchlist':'Historical research benchmarks'
 return <section className="mb-panel rl-panel" aria-label={plus?'Plus money lines':'Favorable lines'}>
  <div className="mb-panel-head rl-heading"><div><h2>{plus?'+ Money lines':'Favorable lines'}</h2><p>{plus?'Actual prices of +100 or better, or native Kalshi prices of 50¢ or below.':'Quoted lines with at least 4/5 and 7/10 recent hits.'}</p></div><div className="rl-counts"><span className="rl-count">{lines.length} quoted</span>{fallback.length>0&&<span className="rl-count rl-reference-count">{fallback.length} research</span>}</div></div>
  <div className="rl-guidance"><span>{plus?'Minimum 3/5 · 6/10 hits':'Minimum 4/5 · 7/10 hits'}</span><span>Upcoming games only</span><span>{injuriesReady?'Known injury risks excluded':injuryPending?'Checking injuries':'Injuries unconfirmed'}</span></div>
  {!busy&&games.length>0&&(!lines.length||fallback.length>0)&&<div className="rl-notice" role="status"><div><strong>{!lines.length?reason:'Some matchups have no qualifying quotes.'} {fallback.length>0?'Showing '+referenceLabel.toLowerCase()+'.':''}</strong><p>{fallback.length>0?(plus?'These thresholds are not confirmed +money offers. Check the exact line and price at '+source(platform)+'.':'Thresholds are calculated from completed game history, not listed sportsbook lines.'):'Only fresh, exact market prices can be labeled as quotes.'}{snapshotTime&&Number.isFinite(Date.parse(snapshotTime))?' Last published odds file: '+fullStamp(snapshotTime)+'.':''}</p></div></div>}
  {busy?<div className="mb-empty" role="status">Loading scheduled games, player history and available prices…</div>:!games.length?<div className="mb-empty" role="status"><strong>No upcoming games in this selection.</strong><p>Choose another slate date or matchup.</p></div>:!historyFresh?<div className="mb-empty" role="status"><strong>Recent completed-game history is unavailable or stale.</strong><p>Refresh research when the next history snapshot is available.</p></div>:games.map(g=>{
   const picks=lines.filter(x=>x.gameId===g.id),refs=fallback.filter(x=>x.gameId===g.id)
   const items:CardLine[]=picks.length?picks:refs
   const visible=expanded[g.id]?items:items.slice(0,5)
   const matchup=g.participants.map(t=>t.short||t.name).join(' vs ')
   return <article className="rl-game" key={g.id}><div className="rl-game-head"><h3>{matchup}</h3><span>{stamp(g.date)} · {picks.length?picks.length+' quoted':refs.length?refs.length+' research references':'No qualifying research'}</span></div>
    {!picks.length&&refs.length>0&&<p className="rl-section-label">{referenceLabel} · price not available</p>}
    {visible.length?<div className="rl-lines">{visible.map(p=><Card p={p} plus={plus} platform={platform} onResearch={onResearch} key={'offer' in p?p.offer.id:p.playerKey+'|'+p.market.id+'|'+p.spec.side}/>)}</div>:<p className="mb-help">Not enough qualifying form or matchup evidence for this matchup.</p>}
    {items.length>5&&<button type="button" className="mb-more" onClick={()=>setExpanded(old=>({...old,[g.id]:!old[g.id]}))}>{expanded[g.id]?'Show fewer':'Show '+(items.length-5)+' more'}</button>}
   </article>
  })}
  <p className="mb-help rl-method">Historical results are not predictions. References use the midpoint of the mean and median of up to 15 earlier appearances, excluding the newest five; the exact threshold is fixed before scoring, never adjusted to maximize hits. Each card uses completed games with the current team, and L20/H2H show the available sample. Known injury risks and conflicting matchup samples are excluded when available; absence from an injury report does not confirm a starting lineup. Reference prices and market availability are unknown. Players marked roster unconfirmed were observed with that team in recent completed games; verify their current roster and availability.</p>
 </section>
}
