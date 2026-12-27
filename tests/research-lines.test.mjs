import test from 'node:test'
import assert from 'node:assert/strict'
import {rankResearchLines,plusMoney,breakEven} from '../src/analytics/researchLines.ts'
import {marketsFor} from '../src/analytics/sportsbookMarkets.ts'
const now=Date.parse('2026-12-27T12:00:00Z')
const iso=t=>new Date(t).toISOString()
const values=(vals)=>vals.map((value,i)=>({value,gameId:'past-'+i,date:iso(now-(i+1)*86400000)}))
const candidate=(opts={})=>{
 const platform=opts.platform??'hardrock',market=marketsFor(opts.sport??'NBA',platform).find(x=>x.id===(opts.marketId??'points'))
 const offer={id:'offer',participant:'Example',marketId:market.id,label:market.label,side:platform==='kalshi'?'yes':'over',line:platform==='kalshi'?20:19.5,price:120,unit:'american',book:platform==='kalshi'?'Kalshi':'Hard Rock Bet',observedAt:iso(now-1000),gameId:'game',...opts.offer}
 return {playerKey:'player',playerName:'Example',team:'Boston Celtics',position:'G',opponent:'NY',gameId:'game',gameTime:iso(now+86400000),market,offer,values:values([21,21,21,21,17,21,21,21,17,17]),headToHead:[],injuryRisk:false,...opts.candidate}
}
test('favorable requires 4/5 and 7/10 supported hits at the exact line',()=>{
 const ranked=rankResearchLines([candidate()], 'hardrock','favorable',now)
 assert.equal(ranked.length,1);assert.deepEqual(ranked[0].last5,{hits:4,n:5,pushes:0});assert.equal(ranked[0].last10.hits,7)
 assert.equal(rankResearchLines([candidate({offer:{line:21}})],'hardrock','favorable',now).length,0)
})
test('plus money has a separate form gate and only positive or even-or-better prices',()=>{
 const p=candidate({candidate:{values:values([21,21,21,17,17,21,21,21,17,17])}})
 assert.equal(rankResearchLines([p],'hardrock','favorable',now).length,0)
 assert.equal(rankResearchLines([p],'hardrock','plus',now).length,1)
 assert.equal(rankResearchLines([{...p,offer:{...p.offer,price:-120}}],'hardrock','plus',now).length,0)
 assert.equal(plusMoney({...p.offer,price:100}),true)
 assert.equal(plusMoney({...p.offer,price:99}),false)
 assert.equal(breakEven({...p.offer,price:-120}),120/220)
})
test('native Kalshi cents retain threshold settlement and price units',()=>{
 const p=candidate({platform:'kalshi',offer:{unit:'cents',price:45},candidate:{values:values([20,20,20,20,20,20,20,20,20,20])}})
 const ranked=rankResearchLines([p],'kalshi','plus',now)
 assert.equal(ranked[0].last10.hits,10);assert.equal(ranked[0].breakeven,.45)
 assert.equal(plusMoney({...p.offer,price:50}),true);assert.equal(plusMoney({...p.offer,price:51}),false)
 assert.equal(rankResearchLines([{...p,offer:{...p.offer,side:'no'}}],'kalshi','plus',now).length,0)
})
test('NFL exact under lines count pushes as non-hits and never count future records',()=>{
 const p=candidate({sport:'NFL',marketId:'pass-yds',offer:{side:'under',line:200},candidate:{values:values([170,170,170,170,200,170,170,170,250,250])}})
 const result=rankResearchLines([p],'hardrock','favorable',now)[0]
 assert.equal(result.last10.hits,7);assert.equal(result.last10.pushes,1)
 const short={...p,values:[...p.values.slice(0,9),{value:100,gameId:'future',date:iso(now+1)}]}
 assert.equal(rankResearchLines([short],'hardrock','favorable',now).length,0)
})
test('exclude stale/invalid offers, started games, unverified player identity, injury and adverse matchup',()=>{
 const p=candidate()
 for(const bad of [
  {...p,offer:{...p.offer,observedAt:iso(now-16*60000)}},
  {...p,offer:{...p.offer,gameId:'wrong'}},
  {...p,offer:{...p.offer,unit:'cents',price:45}},
  {...p,gameTime:iso(now-1)}, {...p,playerKey:''},{...p,injuryRisk:true},
  {...p,matchup:{label:'Opponent defense',support:'challenging'}},
  {...p,headToHead:values([10,10,30])},
  {...p,values:Array(10).fill(p.values[0])}
 ]) assert.equal(rankResearchLines([bad],'hardrock','favorable',now).length,0)
})
test('one strongest supported line per player per game, strongest form first',()=>{
 const p=candidate(),stronger={...p,offer:{...p.offer,id:'second',line:16.5},values:values(Array(10).fill(21))}
 const ranked=rankResearchLines([p,stronger],'hardrock','plus',now)
 assert.equal(ranked.length,1);assert.equal(ranked[0].offer.id,'second')
})
