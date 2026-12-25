import {useCallback,useState} from 'react'
import './App.css'
import './ResearchShell.css'
import MarketBoard from './MarketBoard'
import InjuryCenter from './InjuryCenter'
import LiveHalftimeFeed from './LiveHalftimeFeed'
import AccountCenter from './AccountCenter'
import {MembershipNotice,membershipRequired,useMembership} from './Membership'
import {sportLabel,type ScriptSport} from './analytics/scriptSports'
import type {Platform} from './analytics/sportsbookMarkets'
import type {ComponentProps} from 'react'

const sports:ScriptSport[]=['NBA','NFL','MLB','NHL','WNBA','NCAAF','NCAAB','SOCCER','TENNIS','MMA']
type Page='props'|'games'|'injuries'|'live'|'account'|'pricing'
const nav:{id:Page;label:string}[]=[{id:'props',label:'Player props'},{id:'games',label:'Game lines'},{id:'live',label:'Live stats'},{id:'injuries',label:'Injuries'}]
function App(){
 const [page,setPage]=useState<Page>('props')
 const [sport,setSport]=useState<ScriptSport>('NBA')
 const [platform,setPlatform]=useState<Platform>('kalshi')
 const [research,setResearch]=useState<ComponentProps<typeof AccountCenter>['currentResearch']>(null)
 const membership=useMembership(),allowed=!membershipRequired||membership==='active'
 const onSaveResearch=useCallback((r:ComponentProps<typeof AccountCenter>['currentResearch'])=>setResearch(r),[])
 const isMarket=page==='props'||page==='games'
 const open=(p:Page)=>setPage(p)
 return <div className="mb-app">
  <header className="mb-header">
   <div className="mb-header-inner">
    <button className="mb-brand" onClick={()=>open('props')} aria-label="EDGEIQ home"><span className="mb-brand-mark">E<span>↗</span></span><strong>EDGE<span>IQ</span></strong></button>
    <nav className="mb-main-nav" aria-label="Main navigation">{nav.map(n=><button type="button" className={page===n.id?'active':''} aria-current={page===n.id?'page':undefined} onClick={()=>open(n.id)} key={n.id}>{n.label}</button>)}</nav>
    <button className={'mb-account '+(['account','pricing'].includes(page)?'active':'')} onClick={()=>open('account')}>Account</button>
   </div>
  </header>
  {isMarket&&<div className="mb-sport-nav"><div className="mb-sport-inner"><nav aria-label="Choose sport">{sports.map(s=><button type="button" key={s} onClick={()=>{setSport(s);setResearch(null)}} aria-pressed={s===sport} className={s===sport?'active':''}>{sportLabel(s)}</button>)}</nav></div></div>}
  <main className="mb-main">
   {isMarket&&<div className="mb-platform-row"><div className="mb-platform"><span>Market source</span><div className="mb-segment mb-platform-segment"><button aria-pressed={platform==='kalshi'} className={platform==='kalshi'?'chosen':''} onClick={()=>{setPlatform('kalshi');setResearch(null)}}>Kalshi</button><button aria-pressed={platform==='hardrock'} className={platform==='hardrock'?'chosen':''} onClick={()=>{setPlatform('hardrock');setResearch(null)}}>Hard Rock Bet</button></div></div><span className="mb-format">{platform==='kalshi'?'Yes/No · threshold markets':'Over/Under · American odds'}</span></div>}
   {!allowed&&!['account','pricing'].includes(page)?<MembershipNotice status={membership} onAccount={()=>open('pricing')}/>:isMarket?<MarketBoard key={sport+'|'+platform+'|'+page} sport={sport} platform={platform} mode={page==='props'?'props':'games'} onSaveResearch={onSaveResearch}/>:page==='injuries'?<InjuryCenter/>:page==='live'?<><div className="mb-title"><div><h1>Live stats</h1><p>Current NBA and NFL box scores. Prices are not live sportsbook feeds.</p></div></div><LiveHalftimeFeed/></>:<AccountCenter mode={page==='pricing'?'pricing':'account'} currentResearch={research} onResearch={()=>open('props')}/>}
   <footer className="mb-footer"><span>EDGE<span className="gold">IQ</span> © 2026</span><span>Independent sports research · No guaranteed outcomes · Follow local age and eligibility rules</span></footer>
  </main>
 </div>
}
export default App
