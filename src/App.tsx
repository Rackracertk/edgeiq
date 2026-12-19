import AutoPropBoard from './AutoPropBoard'
import GameLineupBrowser from './GameLineupBrowser'
import TopProps from './TopProps'
import type {TopProp} from './analytics/topProps'
import type {NFLTopProp} from './analytics/nflTopProps'
import {recentBefore,type ResearchPlayer} from './analytics/gameResearch'
import PlayerBrowser from './PlayerBrowser'
import ProductIcon from './ProductIcon'
import PlayerResearchCard from './PlayerResearchCard'
import {usePlayerInjury} from './usePlayerInjury'
import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import './ResearchShell.css'
import NFLResearch from './NFLResearch'
import InjuryCenter from './InjuryCenter'
import HalftimeEdge from './HalftimeEdge'
import MatchupResearch from './MatchupResearch'
import {MembershipNotice,membershipRequired,useMembership} from './Membership'

import Home from './Home'
import type { Fixture } from './analytics/scriptSports'
import AccountCenter from './AccountCenter'
import ProInsights from './ProInsights'
import { getVerifiedFeed, usingLicensedFeed } from './verifiedFeed'
import NBAOpponentExplorer from './NBAOpponentExplorer'
import type { ScriptSport } from './analytics/scriptSports'
import { type Direction } from './analytics/hitRates'
import { getPlayerPropValues, getNBAGamePropValue, NBA_PROP_CATEGORIES, isNBABinaryProp, defaultNBALine, type NBAPlayerGame } from './analytics/nbaData'
import { getNBABoxScore, extractNBAPlayerStats, getRecentNBAGames, buildNBAPlayerHistory } from './analytics/espnData'
import { getCachedData, setCachedData } from './analytics/cache'
type NBAResearchPublication = {
  schemaVersion: number
  generatedAt: string
  players: ReturnType<typeof extractNBAPlayerStats>
  history: ReturnType<typeof buildNBAPlayerHistory>
  nextOpponents: Record<string, string>
  teamAbbreviations: Record<string, string>
}
const props = NBA_PROP_CATEGORIES
const sports = [
  { id: 'NBA', name: 'NBA', label: 'Basketball', active: true },
  { id: 'NFL', name: 'NFL', label: 'Football', active: true },
  { id: 'MLB', name: 'MLB', label: 'Baseball', active: true },
  { id: 'NHL', name: 'NHL', label: 'Hockey', active: true },
  { id: 'NCAAF', name: 'NCAAF', label: 'College football', active: true },
  { id: 'NCAAB', name: 'NCAAB', label: 'College basketball', active: true },
  { id: 'SOCCER', name: 'Soccer', label: 'Soccer', active: true },
  { id: 'WNBA', name: 'WNBA', label: 'Basketball', active: true },
  { id: 'TENNIS', name: 'Tennis', label: 'Tennis', active: true },
  { id: 'MMA', name: 'UFC / MMA', label: 'Mixed martial arts', active: true },
] as const

function App() {
  const [players, setPlayers] = useState<ReturnType<typeof extractNBAPlayerStats>>([])
  const [history, setHistory] = useState<ReturnType<typeof buildNBAPlayerHistory>>({})
  const [nbaUpcoming, setNbaUpcoming] = useState<Record<string, string>>({})
  const [nflCurrent, setNflCurrent] = useState<{ playerId: string; playerName: string; statCategory: string; line: number; direction: Direction } | null>(null)
  const [nbaTeamLabels, setNbaTeamLabels] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [nbaResearchSource, setNbaResearchSource] = useState('')
  const [error, setError] = useState('')
  const [playerId, setPlayerId] = useState('')
  const [prop, setProp] = useState('Points')
  const [line, setLine] = useState(20)
  const [direction, setDirection] = useState<Direction>('over')
  const [nflTopSelection,setNFLTopSelection]=useState<{playerId:string;playerName:string;statCategory:string;line:number;direction:Direction}|null>(null)
  const [sport, setSport] = useState<string>('NBA')
  const [activeTab, setActiveTab] = useState<'home' | 'research' | 'pricing' | 'account' | 'markets' | 'injuries' | 'halftime' | 'top-props'>('research')
  const [directory,setDirectory]=useState(false)
  const [selectedRoster,setSelectedRoster]=useState<ResearchPlayer|null>(null)
  const [analysisGame,setAnalysisGame]=useState<Fixture|null>(null)
  const [matchup,setMatchup]=useState<Fixture|null>(null)
  const membership=useMembership()
  const allowed=!membershipRequired||membership==='active'
  const openMatchup=(game:Fixture)=>{setMatchup(game);setDirectory(false);setActiveTab('research')}
  const chooseLineupPlayer=useCallback((p:ResearchPlayer,game:Fixture)=>{setPlayerId(p.id);setSelectedRoster(p);setAnalysisGame(game)},[])
  const openTopProp=(pick:TopProp)=>{setSport('NBA');setMatchup(pick.game);setDirectory(false);chooseLineupPlayer(pick.player,pick.game);setProp(pick.category);setLine(pick.line);setDirection('over');setActiveTab('research')}
  const openNFLTopProp=(pick:NFLTopProp)=>{setNFLTopSelection({playerId:pick.player.id,playerName:pick.player.name,statCategory:pick.category,line:pick.line,direction:'over'});setSport('NFL');setActiveTab('research')}
  const needsNBAHistory=allowed&&sport==='NBA'&&(activeTab==='research'||activeTab==='top-props')

  useEffect(() => {
    if(!needsNBAHistory)return
    setLoading(true);setError('')
    let cancelled = false
    async function load() {
      try {
        if (usingLicensedFeed) {
          const feed = await getVerifiedFeed<{
            players: ReturnType<typeof extractNBAPlayerStats>
            history: ReturnType<typeof buildNBAPlayerHistory>
            nextOpponents?: Record<string, string>
            teamAbbreviations?: Record<string, string>
          }>('NBA')
          if (!cancelled) {
            setPlayers(feed.data.players)
            setHistory(feed.data.history)
            setNbaUpcoming(feed.data.nextOpponents ?? {})
            setNbaTeamLabels(feed.data.teamAbbreviations ?? {})
            if (feed.stale) setError('Verified NBA feed is more than an hour old. Last updated ' + new Date(feed.refreshedAt).toLocaleString())
          }
          return
        }
        // The unattended publisher prepares one verified shared history snapshot.
        // Prefer that over making every visitor download hundreds of ESPN boxscores.
        try {
          const response = await fetch('/edgeiq-nba-history.json?rev=' + Date.now(), { cache: 'no-store' })
          if (!response.ok) throw Error('Published NBA research unavailable (' + response.status + ')')
          const published = await response.json() as NBAResearchPublication
          if (published.schemaVersion !== 1 ||
              !Array.isArray(published.players) || !published.players.length ||
              !published.history || !Object.keys(published.history).length ||
              !Number.isFinite(Date.parse(published.generatedAt)) ||
              Date.now() - Date.parse(published.generatedAt) > 36 * 60 * 60 * 1000) {
            throw Error('Published NBA research missing or expired')
          }
          if (!cancelled) {
            setPlayers(published.players)
            setHistory(published.history)
            setNbaUpcoming(published.nextOpponents ?? {})
            setNbaTeamLabels(published.teamAbbreviations ?? {})
            setNbaResearchSource('Unattended daily publisher · ' +
              new Date(published.generatedAt).toLocaleString('en-US',{
                timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',
              }) + ' ET')
          }
          return
        } catch(error) {
          console.warn('Published NBA history unavailable; checking local backup.',error)
        }
        const cacheKey = 'edgeiq-nba-2026-27-v3'
        const cached = getCachedData<{
          players: ReturnType<typeof extractNBAPlayerStats>
          history: ReturnType<typeof buildNBAPlayerHistory>
        }>(cacheKey)

        if (cached) {
          if (!cancelled) {
            setPlayers(cached.players)
            setHistory(cached.history)
            setNbaResearchSource('Cached completed-game history; nightly publication unavailable')
          }
          return
        }

        const recent = await getRecentNBAGames(120)
        const games = recent.games
        const boxScores: any[][] = []
        const failedBoxScores: string[] = []
        for (let i = 0; i < games.length; i += 8) {
          const batch = await Promise.all(games.slice(i, i + 8).map(async (game) => {
            try {
              return await getNBABoxScore(game.id)
            } catch (boxScoreError) {
              failedBoxScores.push(game.id)
              console.warn(`NBA box score unavailable for ${game.id}`, boxScoreError)
              return []
            }
          }))
          boxScores.push(...batch)
        }
        if (cancelled) return
        const unique = new Map<string, ReturnType<typeof extractNBAPlayerStats>[number]>()
        boxScores.forEach((score) => extractNBAPlayerStats(score).forEach((player) => {
          if (player.id && player.name) unique.set(String(player.id), player)
        }))
        const newHistory = buildNBAPlayerHistory(games, boxScores)
        const historyIds = new Set(Object.keys(newHistory))
        const newPlayers = Array.from(unique.values())
          .filter(player => historyIds.has(String(player.id)))
          .sort((a, b) => a.name.localeCompare(b.name))

        const failures = recent.failedDates.length + failedBoxScores.length
        if (failures === 0 && newPlayers.length > 0) setCachedData(cacheKey, { players: newPlayers, history: newHistory })

        if (!cancelled) {
          setHistory(newHistory)
          setPlayers(newPlayers)
          setNbaResearchSource('Browser historical feed; nightly publication unavailable')
          if (failures > 0) {
            setError(`Some ESPN data could not be loaded (${recent.failedDates.length} scoreboard dates, ${failedBoxScores.length} box scores). Only verified completed games are included; refresh to retry.`)
          } else if (newPlayers.length === 0) {
            setError('No verified 2026–27 regular-season player box scores are currently available from ESPN.')
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'NBA data unavailable')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [needsNBAHistory])

  useEffect(()=>{if(!players.length||selectedRoster?.id===playerId||players.some(p=>String(p.id)===playerId))return;const first=players.find(p=>(history[String(p.id)]??[]).some(g=>getNBAGamePropValue(g,prop)!==null))??players[0];setPlayerId(String(first.id))},[players,history,playerId,prop,selectedRoster])
  const selected = selectedRoster?.id===playerId?selectedRoster:players.find((p) => String(p.id) === playerId)
  const selectedOpponent=analysisGame?.participants.find(t=>t.id!==selectedRoster?.teamId)?.name
  const analysisHistory=useMemo(()=>analysisGame?Object.fromEntries(Object.entries(history).map(([id,rows])=>[id,rows.filter(r=>Date.parse(r.date)<Date.parse(analysisGame.date))])):history,[history,analysisGame])
  const matchupOpponents=useMemo(()=>({...nbaUpcoming,...(selected?.team&&selectedOpponent?{[selected.team]:selectedOpponent}:{})}),[nbaUpcoming,selected?.team,selectedOpponent])
  const injury=usePlayerInjury('NBA',selected?String(selected.id):undefined,selected?.name,selected?.team)
  const games: NBAPlayerGame[] = selected ? recentBefore(history[String(selected.id)]??[],analysisGame?.date??new Date().toISOString()) : []
  const eligibleGames = games.filter(game => getNBAGamePropValue(game, prop) !== null)
  const values = getPlayerPropValues(eligibleGames, prop)
  const hits = (value: number) => direction === 'over' ? value > line : value < line
  const lineLabel = isNBABinaryProp(prop) ? (direction === 'over' ? 'Yes' : 'No') : `${direction === 'over' ? 'Over' : 'Under'} ${line}`

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-icon">E</span><span>EDGE<span className="gold">IQ</span><small>SPORTS INTELLIGENCE</small></span></div>
        <div className="side-caption">SPORTS</div>
        <div style={{ display: 'grid', gap: 6, padding: '0 12px 18px' }}>
          {sports.map((item) => <button key={item.id} onClick={() => { setSport(item.id); setNFLTopSelection(null); setMatchup(null); setDirectory(false); setActiveTab('research') }} aria-pressed={sport === item.id} style={{ textAlign: 'left', borderRadius: 9, border: sport === item.id ? '1px solid #ffb612' : '1px solid #31513d', background: sport === item.id ? '#183d2d' : 'transparent', color: '#e6f5e9', padding: '10px 12px', cursor: 'pointer' }}>{item.name} <span style={{ float: 'right', fontSize: 11, color: item.active ? '#64db93' : '#c0c9c1' }}>{item.id === 'NBA' || item.id === 'NFL' ? 'DATA' : 'RESEARCH'}</span></button>)}
        </div>
        <div className="side-caption">EXPLORE</div>
        <button className={activeTab==='home'?'nav active':'nav'} onClick={()=>setActiveTab('home')}><span className="product-icon-box"><ProductIcon name="home"/></span><span className="product-nav-label"><strong>Home</strong><small>Today's games and featured research</small></span></button>
        <button className={activeTab==='markets'?'nav active':'nav'} onClick={()=>setActiveTab('markets')}><span className="product-icon-box"><ProductIcon name="markets"/></span><span className="product-nav-label"><strong>Game Lines</strong><small>Matchups and verified sportsbook odds</small></span></button>
        <button className={activeTab==='research'?'nav active':'nav'} onClick={()=>{setDirectory(false);setActiveTab('research')}}><span className="product-icon-box"><ProductIcon name="props"/></span><span className="product-nav-label"><strong>Player Props</strong><small>Lineups, matchup grades and recent form</small></span></button>
        <button className={activeTab==='top-props'?'nav active':'nav'} onClick={()=>{if(sport!=='NFL')setSport('NBA');setActiveTab('top-props')}}><span className="product-icon-box"><ProductIcon name="markets"/></span><span className="product-nav-label"><strong>Top Props</strong><small>Best standard-line matchup research</small></span></button>
        <button className={activeTab==='halftime'?'nav active':'nav'} onClick={()=>setActiveTab('halftime')}><span className="product-icon-box"><ProductIcon name="live"/></span><span className="product-nav-label"><strong>Live Edge</strong><small>Live games and halftime analysis</small></span></button>
        <button className={activeTab==='injuries'?'nav active':'nav'} onClick={()=>setActiveTab('injuries')}><span className="product-icon-box"><ProductIcon name="injury"/></span><span className="product-nav-label"><strong>Injuries</strong><small>Player availability and lineup changes</small></span></button>
        <div className="side-note"><strong>{membershipRequired?'Membership preview':'Everything is free.'}</strong><p>{membershipRequired?'Sign in to check your membership.':'No subscription or account needed during beta.'} Past results do not guarantee future outcomes.</p></div>
      </aside>
      <main className="main">
        <header className="topbar"><div><span className="eyebrow">EDGEIQ / {activeTab === 'home' ? 'HOME' : activeTab === 'markets' ? 'GAME LINES' : activeTab === 'injuries' ? 'INJURY CENTER' : activeTab === 'halftime' ? 'HALFTIME EDGE' : activeTab === 'research' ? 'PLAYER RESEARCH' : activeTab === 'top-props' ? 'TOP PROPS' : activeTab === 'pricing' ? 'MEMBERSHIP' : 'MY ACCOUNT'}</span></div><span className="free-beta-pill">{membershipRequired?'MEMBERSHIP PREVIEW':'FREE BETA'}</span><button className="nav account-shortcut" onClick={()=>setActiveTab("account")} aria-label="My account"><ProductIcon name="account"/><span>My account</span></button><span className="live-pill"><span className="dot" /> {activeTab === 'markets' ? 'GAME MARKETS' : activeTab === 'injuries' ? 'PLAYER AVAILABILITY' : activeTab === 'halftime' ? 'SECOND-HALF RESEARCH' : sport === 'NBA' ? 'NBA DATA RESEARCH' : sport === 'NFL' ? 'NFL DATA RESEARCH' : `${sport} · MATCHUP RESEARCH`}</span></header>
        {activeTab === 'home' ? <Home sport={sport as ScriptSport} onOpen={openMatchup} onResearch={()=>setActiveTab('research')} onAccount={()=>setActiveTab('pricing')}/> : !allowed&&activeTab!=='pricing'&&activeTab!=='account' ? <MembershipNotice status={membership} onAccount={()=>setActiveTab('pricing')}/> : activeTab === 'top-props' ? <TopProps history={history} key={sport} historyLoading={loading} historySource={nbaResearchSource} historyError={error} onResearch={openTopProp} sport={sport==='NFL'?'NFL':'NBA'} onSportChange={setSport} onNFLResearch={openNFLTopProp}/> : activeTab === 'halftime' ? <HalftimeEdge /> : activeTab === 'injuries' ? <InjuryCenter /> : activeTab === 'markets' ? <MatchupResearch key={'lines-'+sport} sport={sport as ScriptSport} mode="lines" initialGame={matchup??undefined} onPlayers={()=>setActiveTab('research')}/> : activeTab === 'research' ? (sport==='NBA' ? <>
          <section className="hero gl-analyzer-hero"><div className="eyebrow gold">ADVANCED PLAYER ANALYZER</div><h1>Find your <span className="gold">edge.</span></h1><p>Player prop research, recent hit rates, and game-by-game trends in one clear workspace.</p></section>
          <div className="section-head gl-analyzer-heading"><div><h2>Player Prop Analyzer</h2></div><span className="data-count" role="status" aria-live="polite">{loading ? 'Loading verified player history…' : error ? players.length ? 'Data partially unavailable' : 'Data unavailable' : `${players.length} players available`}</span></div>
          {nbaResearchSource && <p className="gl-analyzer-source" role="status">{nbaResearchSource}</p>}
          {error && <div className="error" role="alert" aria-live="assertive">{error}</div>}
          <section className="panel controls gl-reference-controls">
            <div className="field"><label htmlFor="prop">STAT CATEGORY</label><select id="prop" value={prop} onChange={(e) => { const next = e.target.value; setProp(next); setLine(defaultNBALine(next)); setDirection('over') }}>{props.map((p) => <option key={p}>{p}</option>)}</select></div>
            <div className="field"><label htmlFor="line">ANALYSIS LINE</label><input id="line" type="number" min="0" step="0.5" disabled={isNBABinaryProp(prop)} value={line} onChange={(e) => setLine(Number(e.target.value))} /></div>
            <div className="field"><label htmlFor="direction">DIRECTION</label><select id="direction" value={direction} onChange={(e) => setDirection(e.target.value as Direction)}><option value="over">{isNBABinaryProp(prop) ? 'Yes' : 'Over'}</option><option value="under">{isNBABinaryProp(prop) ? 'No' : 'Under'}</option></select></div>
          </section>
          {directory?<><button type="button" className="gl-text-btn gl-directory-back" onClick={()=>setDirectory(false)}>← Back to game lineups</button><PlayerBrowser players={players} selectedId={playerId} onSelect={p=>{setSelectedRoster(null);setAnalysisGame(null);setPlayerId(String(p.id))}} loading={loading}/></>:<GameLineupBrowser key={matchup?.id??'nba-slate'} initialGame={matchup??undefined} history={history} historyLoading={loading} category={prop} line={line} direction={direction} selectedId={playerId} selectedGameId={analysisGame?.id} onSelect={chooseLineupPlayer} onDirectory={()=>setDirectory(true)}/>}
          <div className="gl-selected-analysis" id="selected-player-analysis">
          {selected&&<div className="section-head gl-analyzer-heading"><div><h2>{selected.name}</h2><p className="muted">{selected.team}{selectedOpponent?' · vs '+selectedOpponent:''}</p></div></div>}
          {selected?<PlayerResearchCard name={selected.name} category={prop} rows={eligibleGames.map((g,i)=>({value:values[i],date:g.date,gameId:g.gameId}))} line={line} direction={direction} injury={injury} defense={<a href="#nba-defense-detail" onClick={()=>{const el=document.getElementById("nba-defense-detail");if(el instanceof HTMLDetailsElement)el.open=true}}>View matchup</a>}/>:<section className="panel"><p>Select a player to see their research card.</p></section>}
          <details className="panel pr-advanced" id="nba-defense-detail"><summary>Opponent defense and matchup analysis</summary>
          <NBAOpponentExplorer selected={selected} history={analysisHistory} prop={prop} line={line} direction={direction} nextOpponents={matchupOpponents} teamLabels={nbaTeamLabels} /></details>
          <ProInsights sport="NBA" playerId={selected ? String(selected.id) : null} playerName={selected?.name} prop={prop} line={line} direction={direction} onUpgrade={() => setActiveTab('pricing')} />
          <section className="panel log-panel"><div className="panel-title"><div><span className="eyebrow">HISTORICAL RESULTS</span><h3>Recent game log</h3></div><span className="small-tag">NEWEST FIRST</span></div>
            <div className="table-wrap"><table><thead><tr><th>DATE</th><th>OPPONENT</th><th>VENUE</th><th>PTS</th><th>REB</th><th>AST</th><th>3PM</th><th>STL</th><th>BLK</th><th>PRA</th><th>{prop.toUpperCase()} {lineLabel.toUpperCase()}</th></tr></thead><tbody>{games.slice(0, 20).map((g) => { const val = getPlayerPropValues([g], prop)[0]; return <tr key={g.gameId ?? g.date}><td>{new Date(g.date).toLocaleDateString()}</td><td>{g.opponent ?? '—'}</td><td>{g.homeAway === 'home' ? 'HOME' : g.homeAway === 'away' ? 'AWAY' : '—'}</td><td>{g.points}</td><td>{g.rebounds}</td><td>{g.assists}</td><td>{g.threes}</td><td>{g.steals ?? '—'}</td><td>{g.blocks ?? '—'}</td><td>{g.points + g.rebounds + g.assists}</td><td>{val === undefined ? <span className="footnote">N/A</span> : <span className={val === line ? 'push-chip' : hits(val) ? 'hit-chip' : 'miss-chip'}>{val === line ? 'PUSH' : hits(val) ? 'HIT' : 'MISS'}</span>}</td></tr> })}{games.length === 0 && <tr><td colSpan={11} className="table-empty">{loading ? 'Loading verified game history…' : error ? 'Game history unavailable; see the data error above.' : 'No completed game history available for this player.'}</td></tr>}</tbody></table></div>
          </section>
          </div>
        </> : sport==='NFL' ? <NFLResearch key={nflTopSelection?`${nflTopSelection.playerId}|${nflTopSelection.statCategory}|${nflTopSelection.line}`:"nfl-default"} initialSelection={nflTopSelection} onUpgrade={() => setActiveTab('pricing')} onResearchChange={setNflCurrent} /> : <AutoPropBoard key={sport+'|'+(matchup?.id??'all')} sport={sport as ScriptSport} initialGame={matchup??undefined}/>) : <AccountCenter mode={activeTab === 'pricing' ? 'pricing' : 'account'} onResearch={() => setActiveTab('research')} currentResearch={sport === 'NBA' && selected ? { sport: 'NBA', playerId: String(selected.id), playerName: selected.name, statCategory: prop, line, direction } : sport === 'NFL' && nflCurrent ? { sport: 'NFL', ...nflCurrent } : null} />}
        <footer>EDGEIQ © 2026 · Independent sports research · No guaranteed outcomes · 18+ where applicable</footer>
      </main>
    </div>
  )
}
export default App
