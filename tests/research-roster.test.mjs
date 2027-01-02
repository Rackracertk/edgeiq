import test from 'node:test'
import assert from 'node:assert/strict'
import {recentRosterFallback} from '../src/analytics/researchRoster.ts'
const now=Date.parse('2026-12-27T16:00:00Z')
const game={id:'g',state:'pre',date:new Date(now+3600000).toISOString(),participants:[{id:'17',name:'New England Patriots',short:'NE'},{id:'20',name:'New York Jets',short:'NYJ'}]}
const row=(playerId,team,day)=>({playerId,player:'Player '+playerId,team,date:new Date(now-day*86400000).toISOString(),gameId:'game-'+day,stats:{'Passing Yards':200}})
test('only latest recent appearances for teams lacking current roster data are research identities',()=>{
 const current=[{id:'current',name:'Current',teamId:'20',team:'New York Jets',position:'QB'}]
 const r=recentRosterFallback('NFL',current,[game],{},[row('1','NE',5),row('2','NE',20),row('3','NE',5),row('3','NYJ',2),row('current','NE',3),row('4','NYJ',3),row('future','NE',-1)],now)
 assert.deepEqual(r.map(x=>({id:x.id,unconfirmed:x.rosterUnconfirmed??false})),[{id:'current',unconfirmed:false},{id:'1',unconfirmed:true}])
 assert.equal(r[1].teamId,'17')
})
test('current roster cannot be replaced by an old box score and completed games are excluded',()=>{
 const current=[{id:'verified',name:'Verified',teamId:'17',team:'New England Patriots',position:'QB'}]
 assert.deepEqual(recentRosterFallback('NFL',current,[{...game,state:'post'}],{},[row('1','NE',2)],now),current)
 assert.deepEqual(recentRosterFallback('NFL',current,[game],{},[row('1','NE',2)],now),current)
})
