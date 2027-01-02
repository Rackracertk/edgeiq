import test from 'node:test'
import assert from 'node:assert/strict'
import {buildNFLTopProps,mergeNFLRows,nflPositionAllowance} from '../src/analytics/nflTopProps.ts'
import {mainLineForPlayer} from '../src/analytics/topProps.ts'
import {nflTopHistoryPublication} from '../scripts/nfl-top-history.mjs'
const now=Date.parse('2026-12-19T15:00:00Z')
const game={id:'next',date:new Date(now+3600000).toISOString(),state:'pre',participants:[{id:'0',name:'Team 0',short:'T0'},{id:'11',name:'Team 11',short:'T11'}]}
const roster=Array.from({length:12},(_,i)=>({id:'p'+i,name:'Player '+i,teamId:String(i),team:'Team '+i,position:'WR'}))
function fixture(){
 const rows=[]
 for(let t=0;t<12;t++)for(let d=0;d<12;d++){
  const opp=(t+d+1)%12,player=roster[t], date=new Date(now-(12-d)*7*86400000).toISOString()
  const yards=20+opp*3+(t===0?(d>=5?55:15):0)
  rows.push({playerId:player.id,player:player.name,gameId:'g'+t+'-'+d,date,team:player.team,opponent:'Team '+opp,position:'WR',stats:{'Receiving Yards':yards,'Receiving Targets':6}})
 }
 return rows
}
test('NFL merges stat groups, excludes future games, never invents missing stats, and guards inferred historical position',()=>{
 const row={...fixture()[0],position:''}
 const inputs=[row,{...row,stats:{Receptions:4}},{...row,gameId:'future',date:new Date(now+1).toISOString()},{...row,gameId:'old',team:'Different Team',position:''}]
 const merged=mergeNFLRows(inputs,roster,now)
 assert.equal(merged.length,2)
 const current=merged.find(r=>r.gameId===row.gameId)
 assert.equal(current.position,'WR');assert.equal(current.stats.Receptions,4);assert.equal(current.stats.Sacks,undefined)
 assert.equal(merged.find(r=>r.gameId==='old').position,'')
})
test('NFL position allowance uses distinct completed games and specific stat',()=>{
 const rows=mergeNFLRows(fixture(),roster,now)
 const rank=nflPositionAllowance(rows,'Receiving Yards','WR')
 assert.equal(rank.length,12);assert.equal(rank.at(-1).team,'Team 11')
 assert.equal(nflPositionAllowance(rows,'Receiving Yards','RB').length,0)
})
test('NFL board ranks supported normal-sized player props, does not force injured/live picks or duplicate athletes',()=>{
 const board=buildNFLTopProps([game,{...game,id:'live',state:'in'}],[...roster,roster[0]],fixture(),null,now)
 const candidates=[...board.picks,...board.watchlist]
 assert.equal(board.games,1);assert.equal(board.players,2)
 const pick=candidates.find(p=>p.player.id==='p0')
 assert.ok(pick);assert.equal(pick.category,'Receiving Yards');assert.equal(pick.market,null)
 assert.ok(pick.line>=pick.last20.average*.8);assert.ok(pick.grade.value>pick.leagueAllowed);assert.equal(candidates.filter(p=>p.player.id==='p0').length,1)
 const injured=roster.map(p=>p.id==='p0'?{...p,injury:{status:'Questionable'}}:p)
 assert.ok(buildNFLTopProps([game],injured,fixture(),null,now).unqualified.some(p=>p.player.id==='p0'&&p.reason.includes('Questionable')))
 assert.equal(buildNFLTopProps([{...game,state:'post'}],roster,fixture(),null,now).picks.length,0)
})
test('NFL history seed merges completed cache groups with team/opponent metadata',()=>{
 const r=fixture()[0],cache={version:1,nfl:{[r.gameId]:{date:r.date,rows:[r,{...r,stats:{Receptions:5}}]}}}
 const p=nflTopHistoryPublication(cache,new Date(now).toISOString())
 assert.equal(p.rows.length,1);assert.equal(p.rows[0].opponent,r.opponent);assert.equal(p.rows[0].stats.Receptions,5)
})
test('standard NFL quotes use exact allowlisted keys, not alternate or period lines',()=>{
 const p=roster[0],definitions={player_reception_yds:['Receiving Yards',19.5]}
 const make=(key,line,stamp=new Date(now).toISOString())=>({game,player:p.name,market:key,line,book:'Example',over:{odds:-110,observedAt:stamp},under:{odds:-110,observedAt:stamp}})
 assert.equal(mainLineForPlayer([make('player_reception_yds_alternate',20.5),make('player_reception_yds_q1',25.5),make('player_reception_yds',49.5,new Date(now-17*60000).toISOString()),make('player_reception_yds',59.5)],p,game,now,definitions)[0].line,59.5)
})
