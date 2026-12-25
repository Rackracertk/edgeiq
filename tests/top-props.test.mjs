import test from 'node:test'
import assert from 'node:assert/strict'
import {standardReference,mainLineForPlayer,buildTopProps} from '../src/analytics/topProps.ts'
import {readFileSync} from 'node:fs'
const now=Date.parse('2026-12-18T21:00:00Z'),time=new Date(now+3*3600000).toISOString()
const p={id:'p0',name:'Player Zero',teamId:'0',team:'Team 0',position:'G'}
const game={id:'next',eventId:'next',date:time,state:'pre',participants:[{id:'0',name:'Team 0',short:'T0'},{id:'11',name:'Team 11',short:'T11'}]}
const quote=(key='player_points',line=24.5,book='Example',over=-110,under=-110,stamp=new Date(now).toISOString())=>({key:book+key+line,game,player:p.name,category:'Points',market:key,line,book,over:{book,market:key,participant:p.name,participantId:'',side:'over',line,odds:over,observedAt:stamp},under:{book,market:key,participant:p.name,participantId:'',side:'under',line,odds:under,observedAt:stamp}})
test('neutral reference fixed before hit-rate calculation; no easy alternate threshold',()=>{
 assert.equal(standardReference(Array(10).fill(25)),25.5)
 assert.equal(standardReference([11,12,13,14,15,16,17,18,19,20]),15.5)
 assert.equal(standardReference([22,23]),null)
})
test('standard line selection rejects alternate, period, stale, one-sided and unbalanced markets',()=>{
 const old=new Date(now-16*60000).toISOString()
 const rows=[quote('player_points_alternate',10.5),quote('player_points_q1',8.5),quote('player_points',24.5,'Stale',-110,-110,old),{...quote('player_points',24.5,'One-sided'),under:null},quote('player_points',12.5,'Heavy',-300,230),quote(),quote('player_points',24.5,'Book 2'),quote('player_points',25.5,'Book 3')]
 const lines=mainLineForPlayer(rows,p,game,now)
 assert.equal(lines.length,1);assert.equal(lines[0].line,24.5);assert.deepEqual(lines[0].books,['Book 2','Example'])
 assert.equal(mainLineForPlayer([quote('player_points',2.5)],p,game,now).length,0)
})
function synthetic(){
 const h={},players=[]
 for(let t=0;t<12;t++)for(let j=0;j<5;j++){const id='p'+(t*5+j);players.push({id,name:id==='p0'?'Player Zero':'Player '+id,teamId:String(t),team:'Team '+t,position:['G','G','F','F','C'][j]});h[id]=[]}
 const ring=Array.from({length:12},(_,i)=>i)
 for(let d=0;d<22;d++){
  const date=new Date(now-(22-d)*86400000).toISOString()
  for(let i=0;i<6;i++)for(const [team,opp] of [[ring[i],ring[11-i]],[ring[11-i],ring[i]]]){
   for(let j=0;j<5;j++){
    const player=players[team*5+j],gameId='hist'+d+'-'+i
    h[player.id].push({date,gameId,team:player.team,teamId:player.teamId,position:player.position,opponent:'Team '+opp,minutes:32,points:10+opp+(j===0?2:0)+(player.id==='p0'?(d>=12?20:5):0),rebounds:4,assists:3,threes:1,threePointAttempts:3,steals:1,blocks:0})
   }
  }
  ring.splice(1,0,ring.pop())
 }
 return {h,players}
}
test('best angle uses specific positional allowance, current-team form, unique player identity and excludes injury/live',()=>{
 const {h,players}=synthetic()
 // Give the player consistent high production; the low reference is not taken from an alternate.
 const target=players[0],injured={...players[1],injury:{status:'Questionable'}}
 const board=buildTopProps([game,{...game,id:'live',state:'in'}],[target,target,injured],h,null,now)
 const all=[...board.picks,...board.watchlist]
 assert.equal(board.players,2);assert.equal(board.games,1);assert.ok(all.length>=1)
 assert.equal(all.filter(x=>x.player.id===target.id).length,1)
 const pick=all.find(x=>x.player.id===target.id)
 assert.ok(['A','B'].includes(pick.grade.grade));assert.equal(pick.opponent.id,'11');assert.equal(pick.grade.position,'G');assert.equal(pick.market,null)
 assert.ok(pick.line>=pick.last20.average*.8);assert.ok(pick.grade.value>pick.leagueAllowed);assert.ok(pick.last10.n===10)
 assert.equal(board.unqualified.find(x=>x.player.id===injured.id).reason,'Availability risk · Questionable')
 assert.equal(buildTopProps([{...game,state:'post'}],[target],h,null,now).picks.length,0)
})
test('hit-rate sorting is now in the source-scoped board; reference labels stay explicit',()=>{
 const board=readFileSync(new URL('../src/MarketBoard.tsx',import.meta.url),'utf8'),ui=readFileSync(new URL('../src/TopProps.tsx',import.meta.url),'utf8')
 assert.match(board,/L10 hit rate/);assert.match(board,/An entered line is a research reference, not a quoted offer/);assert.match(board,/Quoted only/)
 assert.match(ui,/Verified standard lines only/);assert.match(ui,/Not a live book line/);assert.match(ui,/without a qualifying angle/);assert.match(ui,/research watchlist/)
})
