import test from 'node:test'
import assert from 'node:assert/strict'
import {playerChartScale,chartWindow,headToHead,uniqueQuotedLine} from '../src/analytics/playerChart.ts'
const rows=[{gameId:'2',date:'2026-12-20',value:25,opponent:'Boston Celtics'},{gameId:'1',date:'2026-12-18',value:-4,opponent:'BOS'},{gameId:'0',date:'2026-12-15',value:0,opponent:'Miami Heat'}]
test('chart shares a signed axis for actual results, zero and a reference line outside observed values',()=>{
 const s=playerChartScale(rows,{platform:'kalshi',side:'yes',line:40})
 assert(s.min < -4);assert(s.max > 40);assert(s.position(-4)<s.position(0));assert(s.position(25)<s.position(40))
 assert(s.ticks.includes(0));assert(s.position(40)<100);assert(s.position(-4)>0)
})
test('all-zero and empty chart data have a finite nonzero scale',()=>{
 for(const r of [[],[rows[2]]]){const s=playerChartScale(r,null);assert(s.max>s.min);assert(Number.isFinite(s.position(0)))}
})
test('range and opponent filters preserve chronological source order and omit unknown teams',()=>{
 assert.deepEqual(chartWindow(rows,2),rows.slice(0,2));assert.deepEqual(chartWindow(rows,'all'),rows)
 assert.deepEqual(headToHead(rows,'NBA','BOS'),rows.slice(0,2));assert.deepEqual(headToHead(rows,'NBA','Not a team'),[])
})
test('only an unambiguous exact quoted line is preselected',()=>{
 const a={marketId:'points',line:20},b={marketId:'points',line:25}
 assert.equal(uniqueQuotedLine([a,{...a,side:'no'}],'points'),20)
 assert.equal(uniqueQuotedLine([a,b],'points'),null);assert.equal(uniqueQuotedLine([a],'assists'),null)
})
