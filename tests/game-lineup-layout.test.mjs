import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8')
test('player props open the simplified shared market board directly',()=>{
 const app=read('App.tsx'),board=read('MarketBoard.tsx')
 assert.match(app,/<MarketBoard /)
 assert.doesNotMatch(app,/<GameResearchHub|<GameLineupBrowser|<AutoPropBoard/)
 assert.match(board,/All games/)
 assert.match(board,/marketsFor\(sport,platform\)/)
 assert.match(board,/aria-label=\{'Research '\+p.name\}/)
 assert.match(board,/Back to players/)
})
test('lineup player cards are game-specific and expose five starters over six visible backups',()=>{
 const src=read('GameLineupBrowser.tsx'),css=read('GameLineupBrowser.css')
 assert.match(src,/label:'Starting five',players:starters,role:'starters'/)
 assert.match(src,/label:lineup.kind==='unknown'\?'Roster \/ rotation':'Backups',players:showAll\?bench:bench.slice\(0,6\)/)
 assert.match(css,/\.gl-starters\{grid-template-columns:repeat\(5,/)
 assert.match(css,/\.gl-backups,\.gl-unavailable\{grid-template-columns:repeat\(6,/)
 assert.match(src,/onSelect\(p,game\)/)
 assert.match(src,/L5 AVG/)
 assert.match(src,/L10 AVG/)
})
