import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8')
test('NBA player props opens Find your edge directly and never mounts the removed hub or accordion',()=>{
 const app=read('App.tsx')
 assert.match(app,/Find your <span className="gold">edge\.<\/span>/)
 assert.match(app,/<GameLineupBrowser /)
 assert.doesNotMatch(app,/<GameResearchHub|<summary>Advanced player analyzer|!advancedResearch/)
 assert.match(app,/if\(!allowed\|\|activeTab!=='research'\|\|sport!=='NBA'\)return/)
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
