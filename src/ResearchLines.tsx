import {useState} from 'react'
import {marketLineText,priceText,type Platform} from './analytics/sportsbookMarkets'
import type {Fixture} from './analytics/scriptSports'
import type {LineView,RankedLine} from './analytics/researchLines'
import './ResearchLines.css'

type Props={view:LineView;platform:Platform;games:Fixture[];lines:RankedLine[];busy:boolean;historyFresh:boolean;injuriesReady:boolean;quotes:number;onResearch:(line:RankedLine)=>void}
const hits=(s:RankedLine['last5'])=>s.n?s.hits+'/'+s.n:'—'
const stamp=(time:string)=>new Date(time).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET'
export default function ResearchLines({view,platform,games,lines,busy,historyFresh,injuriesReady,quotes,onResearch}:Props){
 const [expanded,setExpanded]=useState<Record<string,boolean>>({})
 const plus=view==='plus'
 const empty=!quotes?'No current quotes for this platform. Only prices observed in the last 15 minutes qualify.':!historyFresh?'Recent completed-game history is unavailable or stale.':!injuriesReady?'Injury report unavailable; player availability cannot be screened.':'No quoted lines meet the form and matchup requirements.'
 return <section className="mb-panel rl-panel" aria-label={plus?'Plus money lines':'Favorable lines'}>
  <div className="mb-panel-head rl-heading"><div><h2>{plus?'+ Money lines':'Favorable lines'}</h2><p>{plus?'Positive American odds (+100 or better), or native Kalshi prices of 50¢ or below.':'Exact quoted lines with at least 4/5 and 7/10 recent hits.'}</p></div><span className="rl-count">{lines.length} qualifying</span></div>
  <div className="rl-guidance"><span>{plus?'Minimum 3/5 · 6/10 hits':'Minimum 4/5 · 7/10 hits'}</span><span>Upcoming games only</span><span>Known injury risks excluded</span></div>
  {busy?<div className="mb-empty" role="status">Checking current prices, recent game history and injury reports…</div>:!lines.length?<div className="mb-empty" role="status"><strong>{!games.length?'No upcoming games in this selection.':empty}</strong><p>Change the date, select another matchup or refresh. No synthetic lines or odds are generated.</p></div>:games.map(g=>{
   const picks=lines.filter(x=>x.gameId===g.id)
   const visible=expanded[g.id]?picks:picks.slice(0,5)
   const matchup=g.participants.map(t=>t.short||t.name).join(' vs ')
   return <article className="rl-game" key={g.id}><div className="rl-game-head"><h3>{matchup}</h3><span>{stamp(g.date)} · {picks.length} qualifying</span></div>
    {visible.length?<div className="rl-lines">{visible.map(p=><button type="button" className="rl-card" key={p.offer.id} onClick={()=>onResearch(p)} aria-label={'Research '+p.playerName+' '+p.offer.label+' '+marketLineText(p.offer)}>
      <div className="rl-card-top"><div><strong>{p.playerName}</strong><small>{[p.team,p.position,'vs '+p.opponent].filter(Boolean).join(' · ')}</small></div><div className={'rl-price '+(plus?'rl-plus':'')}><b>{priceText(p.offer)}</b><small>{p.offer.unit==='cents'?'Kalshi contract':p.offer.book??(platform==='kalshi'?'Kalshi provider':'Hard Rock Bet')}</small></div></div>
      <div className="rl-line"><span>{p.offer.label}</span><b>{marketLineText(p.offer)}</b></div>
      <div className="rl-stats">{[['L5',p.last5],['L10',p.last10],['L20',p.last20],['H2H',p.h2h]].map(([label,s])=><div key={String(label)}><small>{String(label)}</small><b>{hits(s as RankedLine['last5'])}</b></div>)}</div>
      <div className="rl-match">{p.matchup?<span className={p.matchup.support==='supporting'?'rl-support':''}>{p.matchup.label}</span>:<span>Position matchup data unavailable</span>}<span>Observed {stamp(p.offer.observedAt)}</span></div>
      <div className="rl-card-foot"><span>Price break-even: {(p.breakeven*100).toFixed(1)}%{p.offer.unit==='cents'?' before fees':''}</span><span>Research ›</span></div>
     </button>)}</div>:<p className="mb-help">No qualifying lines for this matchup.</p>}
    {picks.length>5&&<button type="button" className="mb-more" onClick={()=>setExpanded(old=>({...old,[g.id]:!old[g.id]}))}>{expanded[g.id]?'Show fewer':'Show '+(picks.length-5)+' more'}</button>}
   </article>
  })}
  <p className="mb-help rl-method">Ranks use observed completed games with the current team at the exact quoted line, not predicted probabilities. L20 and H2H display the available sample. Pushes are not hits. One line per player per game; H2H displays up to 10 observed games. A challenging positional matchup or fewer than half of at least three head-to-head hits is excluded. No assumption is made when matchup data is missing. Prices can change, and absence from the injury report does not confirm a starting lineup.</p>
 </section>
}
