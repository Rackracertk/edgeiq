import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8')
const app=read('App.tsx'),board=read('MarketBoard.tsx')
test('four focused navigation destinations and source selector',()=>{for(const label of ['Player props','Game lines','Live stats','Injuries','Account'])assert.ok(app.includes(label));assert.doesNotMatch(app,/<TheScript|<DailyCheatSheet|<TopProps|<Home /);assert.match(app,/Kalshi/);assert.match(app,/Hard Rock Bet/)})
test('player and game markets share the matchup and source filters',()=>{assert.match(app,/<MarketBoard /);assert.match(board,/setMatch\(g.id\)/);assert.match(board,/hardRockOffers\(/);assert.match(board,/kalshiProviderOffers\(/);assert.match(board,/marketLineText\(/)})
test('membership preview is off by default, with no payment enabled',()=>{assert.match(read('Membership.tsx'),/VITE_MEMBERSHIP_PREVIEW==='true'/);assert.match(app,/!membershipRequired\|\|membership==='active'/);assert.match(read('AccountCenter.tsx'),/<MembershipPlans\/>/)})
