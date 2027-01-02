import test from 'node:test'
import assert from 'node:assert/strict'
import {marketsFor,findMarket,platformBook,hardRockOffers,kalshiOffers,kalshiProviderOffers,outcome,summarize,marketLineText,priceText} from '../src/analytics/sportsbookMarkets.ts'
import {otherMarketValue,otherRecords} from '../src/analytics/marketEvidence.ts'
const now=Date.parse('2026-12-25T18:00:00Z'),stamp=new Date(now).toISOString()
const fixture={id:'g1',eventId:'g1',date:new Date(now+3600000).toISOString(),state:'pre',participants:[{id:'a',name:'Away Team'},{id:'b',name:'Home Team'}]}
const quote=(book,market='player_points',line=19.5,side='over',observedAt=stamp)=>({book,market,participant:'Example Player',category:'untrusted label',line,side,odds:-110,observedAt})
const snapshot=(quotes)=>({schemaVersion:1,games:[{sport:'NBA',home:'Home Team',away:'Away Team',time:fixture.date,quotes}]})
test('market catalog is source-specific and rejects unsupported fantasy and raw boxscore categories',()=>{
 assert.ok(marketsFor('NBA','kalshi').some(m=>m.id==='pra'))
 assert.ok(marketsFor('NBA','hardrock').some(m=>m.id==='sb'))
 assert.equal(findMarket('NBA','kalshi','player_blocks_steals'),undefined)
 for(const s of ['NBA','NFL','MLB','NHL','WNBA','NCAAF','NCAAB','SOCCER','TENNIS','MMA'])for(const p of ['kalshi','hardrock']){
  assert.ok(marketsFor(s,p).every(m=>!/fantasy|minutes|time on ice|targets|field goal attempts/i.test(m.label)))
 }
 assert.equal(findMarket('NBA','hardrock','player_points_alternate').id,'points')
 assert.equal(findMarket('NBA','hardrock','player_fantasy_points'),undefined)
})
test('Hard Rock adapter never shows other books, stale prices, or unsupported types',()=>{
 const rows=hardRockOffers(snapshot([quote('Hard Rock Bet (FL)'),quote('Kalshi'),quote('DraftKings'),quote('Hard Rock Bet','player_fantasy_points'),quote('Hard Rock Bet','player_points',19.5,'under','2026-12-25T16:00:00Z')]),fixture,'NBA',now)
 assert.equal(rows.length,1);assert.equal(rows[0].label,'Points');assert.equal(rows[0].book,'Hard Rock Bet (FL)');assert.equal(rows[0].unit,'american')
 assert.equal(platformBook('Hard Rock Bet (FL)'),'hardrock')
 assert.equal(hardRockOffers(snapshot([quote('Hard Rock Bet')]),{...fixture,state:'post'},'NBA',now).length,0)
})
test('Kalshi provider half-point counting lines map exactly to thresholds without pretending to be cents',()=>{
 const rows=kalshiProviderOffers(snapshot([quote('Kalshi'),quote('Kalshi','player_points',20),quote('Hard Rock Bet'),quote('Kalshi','player_fantasy_points')]),fixture,'NBA',now)
 assert.equal(rows.length,1);assert.equal(rows[0].line,20);assert.equal(rows[0].side,'yes');assert.equal(priceText(rows[0]),'-110');assert.equal(marketLineText(rows[0]),'20+ · Yes')
})
test('native Kalshi prices use open status, exact event and fresh native cents',()=>{
 const row={sport:'NBA',eventId:'g1',participant:'Example Player',marketId:'points',threshold:20,yesCents:62,noCents:40,observedAt:stamp,status:'open',ticker:'MOCK'}
 const data={schemaVersion:1,source:'Kalshi',generatedAt:stamp,markets:[row,{...row,eventId:'other'},{...row,status:'closed'},{...row,marketId:'unsupported'}]}
 const rows=kalshiOffers(data,fixture,'NBA',now)
 assert.equal(rows.length,2);assert.equal(rows[0].unit,'cents');assert.equal(priceText(rows[0]),'62¢')
 assert.equal(kalshiOffers({...data,generatedAt:'2026-12-24T18:00:00Z'},fixture,'NBA',now).length,0)
})
test('Kalshi inclusive contracts and Hard Rock pushes have distinct settlement math',()=>{
 assert.equal(outcome(20,{platform:'kalshi',side:'yes',line:20}),'hit')
 assert.equal(outcome(20,{platform:'kalshi',side:'no',line:20}),'miss')
 assert.equal(outcome(20,{platform:'hardrock',side:'over',line:20}),'push')
 assert.equal(outcome(19,{platform:'hardrock',side:'under',line:20}),'hit')
 const values=[20,19,21,24,16].map((value,i)=>({value,gameId:String(i),date:stamp}))
 assert.equal(summarize(values,5,{platform:'kalshi',side:'yes',line:20}).rate,60)
 assert.equal(summarize(values,10,{platform:'kalshi',side:'yes',line:20}).rate,null)
 assert.equal(summarize(values,5,null).hits,null)
})
test('other sports only map explicitly observed fields and complete combos',()=>{
 const rows=[{id:'p',category:'starters · PTS',value:22,date:stamp,gameId:'g'},{id:'p',category:'starters · REB',value:6,date:stamp,gameId:'g'}]
 const market=marketsFor('NCAAB','hardrock').find(m=>m.id==='pra')
 assert.equal(otherMarketValue('NCAAB',rows,market),null)
 const full=[...rows,{id:'p',category:'starters · AST',value:7,date:stamp,gameId:'g'}]
 assert.equal(otherMarketValue('NCAAB',full,market),35)
 assert.equal(otherRecords(full,'p',market,'NCAAB',now+1).length,1)
 assert.equal(otherRecords(full,'p',market,'NCAAB',now).length,0)
})
