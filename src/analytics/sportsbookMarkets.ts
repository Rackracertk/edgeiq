// Reviewed market TYPES, not a promise that a contract/line is currently listed.
// See docs/KALSHI_HARD_ROCK.md for the source register.
import type {ScriptSport, Fixture} from './scriptSports.ts'
import type {SlipQuote} from './slipResearch.ts'
import {selectMajorOdds} from './majorOdds.ts'

export type Platform = 'kalshi' | 'hardrock'
export type MarketKind = 'number' | 'binary' | 'event'
export type Market = {id:string; label:string; kind:MarketKind; sources:readonly Platform[]; keys:readonly string[]; history?:string}
const both = ['kalshi','hardrock'] as const
const k = ['kalshi'] as const
const h = ['hardrock'] as const
const m = (id:string,label:string,keys:string[],sources:readonly Platform[]=both,kind:MarketKind='number',history=label):Market=>({id,label,keys,sources,kind,history})
const basketball = [
 m('points','Points',['player_points']),m('rebounds','Rebounds',['player_rebounds']),m('assists','Assists',['player_assists']),
 m('threes','3-Pointers Made',['player_threes']),m('pra','PRA',['player_points_rebounds_assists']),
 m('pr','Points + Rebounds',['player_points_rebounds'],h,'number','Points + Rebounds (PR)'),
 m('pa','Points + Assists',['player_points_assists'],h,'number','Points + Assists (PA)'),
 m('steals','Steals',['player_steals']),m('blocks','Blocks',['player_blocks']),
 m('sb','Steals + Blocks',['player_blocks_steals'],h,'number','Steals + Blocks (SB)'),
 m('free-throws','Free Throws Made',['player_frees_made'],k),
 m('double-double','Double-Double',['player_double_double'],both,'binary'),
 m('triple-double','Triple-Double',['player_triple_double'],both,'binary'),
 m('first-basket','First Basket',['player_first_basket'],h,'event'),
]
const football = [
 m('pass-yds','Passing Yards',['player_pass_yds']),m('pass-td','Passing TDs',['player_pass_tds']),
 m('pass-attempts','Passing Attempts',['player_pass_attempts']),
 m('interceptions','Interceptions Thrown',['player_pass_interceptions']),
 m('completions','Passing Completions',['player_pass_completions'],h),
 m('rush-yds','Rushing Yards',['player_rush_yds']),m('rush-attempts','Rushing Attempts',['player_rush_attempts'],h),
 m('rec-yds','Receiving Yards',['player_reception_yds']),m('receptions','Receptions',['player_receptions']),
 m('rush-rec','Rushing + Receiving Yards',['player_rush_reception_yds'],k),
 m('anytime-td','Anytime Touchdown',['player_anytime_td'],both,'binary'),
 m('first-td','First Touchdown',['player_1st_td'],both,'event'),
 m('sacks','Sacks',['player_sacks'],h),
 m('field-goals','Field Goals Made',['player_field_goals'],k),
]
const baseball = [
 m('hits','Hits',['batter_hits']),m('home-runs','Home Runs',['batter_home_runs']),
 m('total-bases','Total Bases',['batter_total_bases']),m('rbis','RBIs',['batter_rbis']),
 m('runs','Runs Scored',['batter_runs_scored'],h),m('hrr','Hits + Runs + RBIs',['batter_hits_runs_rbis'],k),
 m('singles','Singles',['batter_singles'],h),m('doubles','Doubles',['batter_doubles'],h),m('triples','Triples',['batter_triples'],h),
 m('steals-bases','Stolen Bases',['batter_stolen_bases']),m('batter-so','Batter Strikeouts',['batter_strikeouts']),
 m('pitcher-so','Pitcher Strikeouts',['pitcher_strikeouts']),m('pitcher-outs','Pitcher Outs',['pitcher_outs']),
 m('pitcher-hits','Pitcher Hits Allowed',['pitcher_hits_allowed']),m('pitcher-walks','Pitcher Walks',['pitcher_walks']),
 m('pitcher-er','Pitcher Earned Runs',['pitcher_earned_runs']),
]
const hockey = [
 m('goals','Goals',['player_goals'],k),m('points','Points (Goal + Assist)',['player_points']),
 m('assists','Assists',['player_assists']),m('anytime-goal','Anytime Goal',['player_goal_scorer_anytime'],both,'binary'),
 m('first-goal','First Goal',['player_goal_scorer_first'],h,'event'),
 m('shots','Shots on Goal',['player_shots_on_goal'],h),m('power-play','Power Play Points',['player_power_play_points'],h),
 m('saves','Goalie Saves',['player_total_saves'],h),m('goals-allowed','Goals Allowed',['player_goals_allowed'],h),
]
const soccer = [
 m('anytime-goal','Anytime Goal',['player_goal_scorer_anytime'],both,'binary'),
 m('first-goal','First Goal',['player_first_goal_scorer'],h,'event'),
 m('goals','Goals',['player_goals'],both),m('assists','Assists',['player_assists']),
 m('goal-assist','Goal or Assist',['player_goal_or_assist'],k,'binary'),
 m('shots','Shots',['player_shots'],h),m('shots-on-target','Shots on Target',['player_shots_on_target'],h),
 m('fouls','Fouls Committed',['player_fouls_committed'],h),
]
const tennis = [m('aces','Aces',['player_aces'],k)]
const mma = [
 m('ko','Win by KO/TKO',['fighter_ko'],both,'event'),m('submission','Win by Submission',['fighter_submission'],both,'event'),
 m('decision','Win by Decision',['fighter_decision'],both,'event'),m('win-round','Winning Round',['fighter_win_round'],both,'event'),
]
const catalog:Record<ScriptSport,Market[]> = {NBA:basketball,NFL:football,MLB:baseball,NHL:hockey,
 WNBA:basketball.filter(x=>['points','rebounds','assists','threes','pra','steals','blocks'].includes(x.id)),
 NCAAB:basketball.filter(x=>['points','rebounds','assists','threes','pra','pr','pa','steals','blocks','double-double','triple-double'].includes(x.id)),
 NCAAF:football.filter(x=>['pass-yds','pass-td','interceptions','rush-yds','rec-yds','receptions','anytime-td'].includes(x.id)),
 SOCCER:soccer,TENNIS:tennis,MMA:mma}
export function marketsFor(sport:ScriptSport,platform:Platform){return (catalog[sport]??[]).filter(m=>m.sources.includes(platform))}
export function findMarket(sport:ScriptSport,platform:Platform,key:string){return marketsFor(sport,platform).find(m=>m.keys.includes(key.replace(/_alternate$/,'')))}
export function platformBook(book:unknown):Platform|null{
 const key=String(book??'').toLowerCase().replace(/[^a-z0-9]/g,'')
 return ['hardrock','hardrockbet','hardrocksportsbook','hardrockbetsportsbook','hardrockbetfl','hardrockbetaz','hardrockbetoh'].includes(key)?'hardrock':key==='kalshi'?'kalshi':null
}

export type BetSide='over'|'under'|'yes'|'no'
export type LineSpec={platform:Platform; side:BetSide; line:number}
export function outcome(value:number,spec:LineSpec):'hit'|'miss'|'push'{
 if(spec.platform==='kalshi')return (spec.side==='yes'?value>=spec.line:value<spec.line)?'hit':'miss'
 if(spec.side==='yes'||spec.side==='no')return (spec.side==='yes'?value>=spec.line:value<spec.line)?'hit':'miss'
 if(value===spec.line)return 'push'
 return (spec.side==='over'?value>spec.line:value<spec.line)?'hit':'miss'
}
export type GameValue={date:string;gameId:string;value:number;opponent?:string;minutes?:number}
export function summarize(values:GameValue[],n:number,spec:LineSpec|null){
 const rows=values.slice(0,n),hits=spec?rows.filter(v=>outcome(v.value,spec)==='hit').length:null,pushes=spec?rows.filter(v=>outcome(v.value,spec)==='push').length:null
 return {n:rows.length,hits,pushes,rate:hits!==null&&rows.length===n?Math.round(hits/n*100):null,average:rows.length?Math.round(rows.reduce((a,b)=>a+b.value,0)/rows.length*10)/10:null}
}
export const gameMarketKeys=['h2h','h2h_3_way','spreads','totals'] as const
export type MarketOffer={id:string;participant:string;marketId:string;label:string;side:string;line:number|null;price:number;unit:'american'|'cents';book?:string;thresholdFormat?:boolean;observedAt:string;gameId:string}
export type MajorSnapshot=Parameters<typeof selectMajorOdds>[0]
const fresh=(date:string,now:number)=>Number.isFinite(Date.parse(date))&&Date.parse(date)<=now+60000&&Date.parse(date)>=now-15*60000
export function hardRockOffers(snapshot:MajorSnapshot|null,game:Fixture,sport:ScriptSport,now:number,gameLines=false):MarketOffer[]{
 if(!snapshot)return []
 return selectMajorOdds(snapshot,game,sport,now).flatMap((q:SlipQuote)=>{
  if(platformBook(q.book)!=='hardrock'||!Number.isInteger(q.odds)||Math.abs(q.odds??0)<100||!q.participant||!fresh(q.observedAt,now))return []
  const def=findMarket(sport,'hardrock',q.market)
  if(gameLines){
   if(!gameMarketKeys.some(m=>m===q.market))return []
  }else if(!def||(!['over','under','yes','no'].includes(q.side)&&def.kind!=='event'))return []
  if(q.line!==null&&!Number.isFinite(q.line))return []
  if(!gameLines&&def?.kind==='number'&&typeof q.line!=='number')return []
  const label=gameLines?({h2h:'Winner',h2h_3_way:'Winner',spreads:'Spread',totals:'Total'} as Record<string,string>)[q.market]:def!.label
  return [{id:[game.id,q.participant,q.market,q.side,q.line,q.book].join('|'),participant:q.participant,marketId:gameLines?q.market:def!.id,label,side:q.side,line:q.line,price:q.odds!,unit:'american' as const,book:q.book,observedAt:q.observedAt,gameId:game.id}]
 })
}

// Licensed/authorized, normalized native Kalshi contract snapshot. Do not convert an
// American odds price into exchange cents. Exact game + market match and timestamps required.
export type KalshiRecord={sport:ScriptSport;eventId:string;participant:string;marketId:string;threshold:number|null;yesCents:number|null;noCents:number|null;observedAt:string;status:'open';ticker:string}
export type KalshiSnapshot={schemaVersion:1;source:'Kalshi';generatedAt:string;markets:KalshiRecord[]}
export function kalshiOffers(snapshot:KalshiSnapshot|null,game:Fixture,sport:ScriptSport,now:number,gameLines=false):MarketOffer[]{
 if(snapshot?.schemaVersion!==1||snapshot.source!=='Kalshi'||!Array.isArray(snapshot.markets)||!fresh(snapshot.generatedAt,now)||game.state!=='pre'||Date.parse(game.date)<=now)return []
 return snapshot.markets.flatMap(q=>{
  if(!q||q.sport!==sport||q.eventId!==game.id||q.status!=='open'||!q.participant?.trim()||!q.ticker?.trim()||!fresh(q.observedAt,now))return []
  const def=marketsFor(sport,'kalshi').find(m=>m.id===q.marketId)
  if(gameLines?!['h2h','spreads','totals'].includes(q.marketId):!def)return []
  if(q.threshold!==null&&(!Number.isFinite(q.threshold)||(!gameLines&&q.threshold<0)))return []
  if(def?.kind==='number'&&q.threshold===null)return []
  const label=gameLines?({h2h:'Winner',spreads:'Spread',totals:'Total'} as Record<string,string>)[q.marketId]:def!.label
  return (['yes','no'] as const).flatMap(side=>{
   const price=side==='yes'?q.yesCents:q.noCents
   if(typeof price!=='number'||!Number.isFinite(price)||price<=0||price>=100)return []
   return [{id:q.ticker+'|'+side,participant:q.participant,marketId:q.marketId,label,side,line:q.threshold,price,unit:'cents' as const,observedAt:q.observedAt,gameId:game.id}]
  })
 })
}
// Provider-normalized Kalshi American odds are not native exchange cents.
export function kalshiProviderOffers(snapshot:MajorSnapshot|null,game:Fixture,sport:ScriptSport,now:number,gameLines=false):MarketOffer[]{
 if(!snapshot)return []
 return selectMajorOdds(snapshot,game,sport,now).flatMap(q=>{
  if(platformBook(q.book)!=='kalshi'||!Number.isInteger(q.odds)||Math.abs(q.odds??0)<100||!q.participant||!fresh(q.observedAt,now))return []
  const def=findMarket(sport,'kalshi',q.market)
  if(gameLines){
   if(!gameMarketKeys.some(m=>m===q.market)||q.line!==null&&!Number.isFinite(q.line))return []
   const label=({h2h:'Winner',h2h_3_way:'Winner',spreads:'Spread',totals:'Total'} as Record<string,string>)[q.market]
   return [{id:[game.id,q.book,q.participant,q.market,q.side,q.line].join('|'),participant:q.participant,marketId:q.market,label,side:q.side,line:q.line,price:q.odds!,unit:'american' as const,book:q.book,observedAt:q.observedAt,gameId:game.id}]
  }
  if(!def)return []
  // A half-point line for an integer counting stat is exactly equivalent to
  // a threshold. Whole-number O/U may push, so never recast it as Yes/No.
  const halfLine=typeof q.line==='number'&&Number.isFinite(q.line)&&q.line>=0&&q.line%1===.5
  const side=q.side==='over'?'yes':q.side==='under'?'no':q.side
  if(!['yes','no'].includes(side)||def.kind==='number'&&(!halfLine||!['over','under'].includes(q.side))||def.kind!=='number'&&(q.line!==null||!['yes','no'].includes(q.side)))return []
  return [{id:[game.id,q.book,q.participant,q.market,q.side,q.line].join('|'),participant:q.participant,marketId:def.id,label:def.label,side,line:halfLine?Math.ceil(q.line!):null,price:q.odds!,unit:'american' as const,thresholdFormat:true,book:q.book,observedAt:q.observedAt,gameId:game.id}]
 })
}
export function priceText(offer:MarketOffer){return offer.unit==='cents'?offer.price+'¢':(offer.price>0?'+':'')+offer.price}
export function marketLineText(offer:MarketOffer){
 const side=offer.side.charAt(0).toUpperCase()+offer.side.slice(1)
 return offer.line===null?side:(offer.unit==='cents'||offer.thresholdFormat)?offer.line+'+ · '+side:side+' '+offer.line
}
