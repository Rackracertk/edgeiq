import type {GameValue,LineSpec,MarketOffer} from './sportsbookMarkets.ts'
import {teamFor,type TeamSport} from './teamDirectory.ts'

// Retain actual signed values (including negative yards); use a shared domain
// for the bars, zero baseline and reference line, with headroom for labels.
export function playerChartScale(rows:GameValue[],spec:LineSpec|null){
 const values=[0,...rows.map(row=>row.value).filter(Number.isFinite),...(spec&&Number.isFinite(spec.line)?[spec.line]:[])]
 const low=Math.min(...values),high=Math.max(...values),span=Math.max(1,high-low)
 const min=low<0?low-span*.12:0,max=high+span*.16
 const position=(value:number)=>100*(value-min)/(max-min)
 const rawStep=(max-min)/4,magnitude=10**Math.floor(Math.log10(rawStep))
 const step=[1,2,2.5,5,10].map(n=>n*magnitude).find(n=>n>=rawStep)??rawStep
 const ticks:number[]=[]
 for(let n=Math.ceil(min/step)*step;n<=max+step/10000;n+=step)ticks.push(Number(n.toPrecision(10)))
 return {min,max,position,ticks}
}
export function chartWindow(rows:GameValue[],range:number|'all'){
 return range==='all'?rows:rows.slice(0,range)
}

// A single confirmed line can be preselected; alternatives are never ranked
// or averaged to manufacture a sportsbook line.
export function uniqueQuotedLine(offers:MarketOffer[],marketId:string):number|null{
 const lines=[...new Set(offers.filter(o=>o.marketId===marketId&&o.line!==null&&Number.isFinite(o.line)).map(o=>o.line))]
 return lines.length===1?lines[0]:null
}
export function headToHead(rows:GameValue[],sport:TeamSport,opponent:string):GameValue[]{
 const identity=teamFor(sport,opponent)
 if(!identity)return []
 return rows.filter(r=>r.opponent&&teamFor(sport,r.opponent)?.code===identity.code)
}
