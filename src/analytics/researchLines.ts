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
