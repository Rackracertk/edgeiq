import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,recentBefore,splitLineup,matchupGrade,boxLineups} from '../src/analytics/gameResearch.ts'
const date='2026-12-19T00:00:00Z'
const row=(i,extra={})=>({gameId:String(i),date:new Date(Date.parse(date)-i*86400000).toISOString(),teamId:'1',team:'Atlanta Hawks',minutes:30-i,position:'G',points:i,rebounds:2,assists:3,threes:1,...extra})
const player=i=>({id:String(i),name:'Player '+i,teamId:'1',team:'Atlanta Hawks',position:'G'})
test('pre-tip L5/L10 are newest-first, unique and exclude later games',()=>{
 const rows=recentBefore([row(4),row(1),row(0),row(1),row(3),row(2),row(5),row(6)],date)
 assert.deepEqual(rows.map(x=>x.gameId),['1','2','3','4','5','6'])
 assert.equal(sample(rows,'Points',5,3).average,3)
 assert.deepEqual([sample(rows,'Points',5,3).over,sample(rows,'Points',5,3).under,sample(rows,'Points',5,3).push],[2,2,1])
 assert.equal(sample(rows,'Points',10,null).n,6)
 assert.equal(sample(rows,'Steals',10,null).average,null)
})
test('actual starter flags outrank minutes, projected starters exclude out and no-historical-role players',()=>{
 const players=Array.from({length:8},(_,i)=>player(i+1))
 const history=Object.fromEntries(players.slice(0,7).map((p,i)=>[p.id,[row(1,{minutes:35-i,teamId:'1'})]]))
 const confirmed=splitLineup(players,history,date,['2','3','4','5','6'],[],true)
 assert.equal(confirmed.kind,'confirmed');assert.equal(confirmed.starters.length,5)
 const projectedPlayers=players.map(p=>p.id==='1'?{...p,injury:{status:'Out'}}:p)
 const proposed=splitLineup(projectedPlayers,history,date,[],['1','3','4','5','6'],false)
 assert.equal(proposed.kind,'projected');assert.equal(proposed.starters.length,5)
 assert.ok(!proposed.starters.some(p=>p.id==='1'||p.id==='8'))
 assert.deepEqual(proposed.unavailable.map(p=>p.id),['1'])
 assert.equal(splitLineup(players,history,date,[],[],true).kind,'unknown')
})
test('position grade follows observed opponent allowance and refuses a tiny sample of defenses',()=>{
 const names=['Atlanta Hawks','Boston Celtics','Brooklyn Nets','Chicago Bulls','Cleveland Cavaliers','Dallas Mavericks','Denver Nuggets','Detroit Pistons','Golden State Warriors','Houston Rockets']
 const rows=names.map((team,i)=>({team,position:'G',allowedPerAppearance:i+10,appearances:20,games:8,allowedPerGame:i+20}))
 assert.equal(matchupGrade(rows,'ATL','PG').grade,'F')
 assert.equal(matchupGrade(rows,'Houston Rockets','SG').grade,'A')
 assert.equal(matchupGrade(rows.slice(0,9),'ATL','G'),null)
 assert.equal(matchupGrade(rows,'ATL','C'),null)
})
test('box scores confirm exactly five explicit starters and keep unique roster identities',()=>{
 const data={boxscore:{players:[{team:{id:'1',displayName:'Atlanta Hawks'},statistics:[{athletes:Array.from({length:7},(_,i)=>({athlete:{id:i+1,displayName:'P'+i,position:{abbreviation:'G'}},starter:i<5}))}]}]}}
 assert.equal(boxLineups(data)['1'].starters.length,5);assert.equal(boxLineups(data)['1'].players.length,7)
 data.boxscore.players[0].statistics[0].athletes[0].starter=false
 assert.deepEqual(boxLineups(data)['1'].starters,[])
})
