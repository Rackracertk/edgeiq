import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8')
test('player browser renders available players without required search',()=>{const c=read('PlayerBrowser.tsx');assert.match(c,/useState\(''\)/);assert.match(c,/!query\|\|/);assert.match(c,/filtered\.slice\(0,limit\)\.map/);assert.match(c,/onSelect\(p\)/);assert.match(c,/All \{teamLabel/);assert.match(c,/Show more players/)})
test('the unified board exposes players without requiring search, while legacy research browsers remain intact',()=>{for(const p of ['NBAResearch.tsx','NFLResearch.tsx','PublicGameEvidence.tsx'])assert.match(read(p),/<PlayerBrowser /);assert.match(read('App.tsx'),/<MarketBoard /);assert.match(read('MarketBoard.tsx'),/!query\|\|/);assert.match(read('MarketBoard.tsx'),/filtered\.slice\(0,limit\)\.map/);assert.match(read('MarketBoard.tsx'),/All games/)})
