import {outcome,type GameValue,type LineSpec,type Market,type MarketOffer,type Platform} from './sportsbookMarkets.ts'

export type LineView='favorable'|'plus'
export type MatchupEvidence={label:string;support:'supporting'|'neutral'|'challenging'}
export type LineCandidate={playerKey:string;playerName:string;team:string;position:string;opponent:string;gameId:string;gameTime:string;offer:MarketOffer;market:Market;values:GameValue[];headToHead:GameValue[];injuryRisk:boolean;matchup?:MatchupEvidence}
type Sample={hits:number;n:number;pushes:number}
export type RankedLine=LineCandidate&{spec:LineSpec;last5:Sample;last10:Sample;last20:Sample;h2h:Sample;breakeven:number}

export function breakEven(offer:MarketOffer):number|null{
 if(offer.unit==='cents')return Number.isFinite(offer.price)&&offer.price>0&&offer.price<100?offer.price/100:null
 return Number.isInteger(offer.price)&&Math.abs(offer.price)>=100?(offer.price>0?100/(100+offer.price):-offer.price/(100-offer.price)):null
}

export function plusMoney(offer:MarketOffer):boolean{
 return breakEven(offer)!==null&&(offer.unit==='cents'?offer.price<=50:offer.price>=100)
}

function verifiedSpec(offer:MarketOffer,market:Market,platform:Platform):LineSpec|null{
 if(offer.marketId!==market.id||market.kind==='event'||!market.sources.includes(platform))return null
 if(market.kind==='binary')return offer.line===null&&(offer.side==='yes'||offer.side==='no')?{platform,side:offer.side,line:1}:null
 if(offer.line===null||!Number.isFinite(offer.line)||offer.line<0)return null
 if(platform==='kalshi')return offer.side==='yes'||offer.side==='no'?{platform,side:offer.side,line:offer.line}:null
 return offer.side==='over'||offer.side==='under'?{platform,side:offer.side,line:offer.line}:null
}
function observations(rows:GameValue[],cutoff:number){
 return [...new Map(rows.filter(r=>r.gameId&&Number.isFinite(r.value)&&Number.isFinite(Date.parse(r.date))&&Date.parse(r.date)<cutoff).map(r=>[r.gameId,r])).values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
}
function sample(rows:GameValue[],n:number,spec:LineSpec):Sample{
 const selected=rows.slice(0,n)
 return {n:selected.length,hits:selected.filter(r=>outcome(r.value,spec)==='hit').length,pushes:selected.filter(r=>outcome(r.value,spec)==='push').length}
}
function support(v:MatchupEvidence|undefined){return v?.support==='supporting'?1:v?.support==='challenging'?-1:0}
function rate(s:Sample){return s.n?s.hits/s.n:0}
export function rankResearchLines(candidates:LineCandidate[],platform:Platform,view:LineView,now:number):RankedLine[]{
 const lines:RankedLine[]=[]
 for(const c of candidates){
  const gameTime=Date.parse(c.gameTime),observed=Date.parse(c.offer.observedAt)
  if(!c.playerKey||!c.team||!c.opponent||c.gameId!==c.offer.gameId||c.injuryRisk||!Number.isFinite(gameTime)||gameTime<=now||!Number.isFinite(observed)||observed<now-15*60000||observed>now+60000)continue
  if(view==='plus'&&!plusMoney(c.offer))continue
  const spec=verifiedSpec(c.offer,c.market,platform),breakeven=breakEven(c.offer)
  if(!spec||breakeven===null||(platform==='hardrock'&&c.offer.unit!=='american'))continue
  const rows=observations(c.values,Math.min(gameTime,now))
  const last5=sample(rows,5,spec),last10=sample(rows,10,spec),last20=sample(rows,20,spec)
  const h2h=sample(observations(c.headToHead,Math.min(gameTime,now)),10,spec)
  if(last5.n!==5||last10.n!==10||last5.hits<(view==='favorable'?4:3)||last10.hits<(view==='favorable'?7:6))continue
  // Avoid a conflicting observed matchup; don't invent a matchup grade for sparse evidence.
  if(h2h.n>=3&&rate(h2h)<.5||c.matchup?.support==='challenging')continue
  lines.push({...c,spec,last5,last10,last20,h2h,breakeven})
 }
 lines.sort((a,b)=>b.last10.hits-a.last10.hits||b.last5.hits-a.last5.hits||support(b.matchup)-support(a.matchup)||(b.h2h.n>=3?rate(b.h2h):0)-(a.h2h.n>=3?rate(a.h2h):0)||rate(b.last20)-rate(a.last20)||a.breakeven-b.breakeven||a.playerName.localeCompare(b.playerName)||a.offer.id.localeCompare(b.offer.id))
 // Keep one strongest exact line per player per game, not several correlated entries.
 const seen=new Set<string>()
 return lines.filter(p=>{const key=p.gameId+'|'+p.playerKey;if(seen.has(key))return false;seen.add(key);return true})
}


// A benchmark is an explicitly unpriced research reference, never a MarketOffer.
// Fix the threshold from earlier observed production before examining recent form.
export type ReferenceCandidate=Omit<LineCandidate,'offer'>&{spec:LineSpec;baselineGames:number;rosterUnconfirmed?:true}
export type RankedReferenceLine=ReferenceCandidate&{last5:Sample;last10:Sample;last20:Sample;h2h:Sample}
export type ResearchTarget=Pick<RankedLine,'playerKey'|'gameId'|'market'|'spec'>
const benchmarkFloors:Record<string,number>={
 points:8.5,rebounds:3.5,assists:2.5,threes:1.5,pra:14.5,pr:11.5,pa:11.5,steals:.5,blocks:.5,sb:1.5,'free-throws':1.5,
 'pass-yds':125.5,'pass-td':.5,'pass-attempts':19.5,interceptions:.5,completions:12.5,
 'rush-yds':14.5,'rush-attempts':4.5,'rec-yds':19.5,receptions:1.5,'rush-rec':19.5,sacks:.5,'field-goals':.5
}
export function benchmarkSpecs(market:Market,platform:Platform,values:GameValue[],now:number):{spec:LineSpec;baselineGames:number}[]{
 if(market.kind!=='number'||!market.history||!market.sources.includes(platform)||!(market.id in benchmarkFloors))return []
 const rows=observations(values,now)
 if(rows.length<10)return []
 // Use up to 15 older appearances, excluding the newest five; never search
 // the alternate-line ladder for a threshold that maximizes the hit count.
 const baseline=rows.slice(5,20).map(r=>r.value)
 if(baseline.length<5)return []
 const sorted=[...baseline].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2)
 const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
 const mean=baseline.reduce((a,b)=>a+b,0)/baseline.length
 const line=Math.floor((median+mean)/2)+.5
 if(line<benchmarkFloors[market.id]!)return []
 if(platform==='kalshi'){
  // The documented Kalshi numeric markets here are integer counting stats.
  return (['yes','no'] as const).map(side=>({spec:{platform,side,line:Math.ceil(line)},baselineGames:baseline.length}))
 }
 return (['over','under'] as const).map(side=>({spec:{platform,side,line},baselineGames:baseline.length}))
}
export function rankReferenceLines(candidates:ReferenceCandidate[],view:LineView,now:number):RankedReferenceLine[]{
 const lines:RankedReferenceLine[]=[]
 for(const c of candidates){
  const gameTime=Date.parse(c.gameTime)
  if(!c.playerKey||!c.team||!c.opponent||c.injuryRisk||!Number.isFinite(gameTime)||gameTime<=now)continue
  const calculated=benchmarkSpecs(c.market,c.spec.platform,c.values,Math.min(gameTime,now)).find(x=>x.spec.line===c.spec.line&&x.spec.side===c.spec.side)
  if(!calculated)continue
  const rows=observations(c.values,Math.min(gameTime,now)),spec=calculated.spec
  const last5=sample(rows,5,spec),last10=sample(rows,10,spec),last20=sample(rows,20,spec)
  const h2h=sample(observations(c.headToHead,Math.min(gameTime,now)),10,spec)
  if(last5.n!==5||last10.n!==10||last5.hits<(view==='favorable'?4:3)||last10.hits<(view==='favorable'?7:6))continue
  if(h2h.n>=3&&rate(h2h)<.5||c.matchup?.support==='challenging')continue
  lines.push({...c,...calculated,last5,last10,last20,h2h})
 }
 lines.sort((a,b)=>b.last10.hits-a.last10.hits||b.last5.hits-a.last5.hits||support(b.matchup)-support(a.matchup)||(b.h2h.n>=3?rate(b.h2h):0)-(a.h2h.n>=3?rate(a.h2h):0)||rate(b.last20)-rate(a.last20)||a.playerName.localeCompare(b.playerName)||a.market.id.localeCompare(b.market.id))
 const seen=new Set<string>()
 return lines.filter(p=>{const key=p.gameId+'|'+p.playerKey;if(seen.has(key))return false;seen.add(key);return true})
}
