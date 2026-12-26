import {playerChartScale} from './analytics/playerChart'
import {outcome,type GameValue,type LineSpec} from './analytics/sportsbookMarkets'
import {teamFor} from './analytics/teamDirectory'
import type {ScriptSport} from './analytics/scriptSports'

const pretty=(n:number)=>String(Math.round(n*100)/100)
const date=(v:string)=>new Date(v).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'})
export default function PlayerStatChart({values,spec,label,sport}:{values:GameValue[];spec:LineSpec|null;label:string;sport:ScriptSport}){
 const rows=[...values].reverse(),scale=playerChartScale(rows,spec),zero=scale.position(0)
 return <div className="pd-chart-scroll" tabIndex={0} aria-label="Scroll chart horizontally to see all game results">
  <div className="pd-chart" style={{minWidth:Math.max(260,rows.length*(rows.length<=10?28:39)+32)}} role="img" aria-label={label+' by game, oldest to newest. '+(spec?'Reference line '+spec.line+'. ':'')+rows.map(r=>date(r.date)+' '+(r.opponent??'')+': '+pretty(r.value)).join('; ')}>
   <div className="pd-axis">{scale.ticks.map(t=><span key={t} style={{bottom:scale.position(t)+'%'}}>{pretty(t)}</span>)}</div>
   <div className="pd-plot">
    {scale.ticks.map(t=><span key={t} className={'pd-gridline '+(t===0?'pd-zero':'')} style={{bottom:scale.position(t)+'%'}}/>)}
    {spec&&<span className="pd-reference" style={{bottom:scale.position(spec.line)+'%'}}/>}
    <div className="pd-columns">{rows.map(r=>{
     const position=scale.position(r.value),status=spec?outcome(r.value,spec):'neutral'
     return <div className="pd-column" key={r.gameId} title={date(r.date)+' · '+(r.opponent??'Opponent unavailable')+' · '+pretty(r.value)+(spec?' · '+status:'')}>
      <span className={'pd-bar '+status} style={{bottom:Math.min(zero,position)+'%',height:Math.max(.7,Math.abs(position-zero))+'%'}}/>
      <span className={'pd-value '+(r.value<0?'negative':'')} style={{bottom:position+'%'}}>{pretty(r.value)}</span>
      <span className="pd-xlabel"><b>{r.opponent&& (sport==='NBA'||sport==='NFL')?teamFor(sport,r.opponent)?.code??r.opponent:r.opponent??'—'}</b><small>{date(r.date)}</small></span>
     </div>
    })}</div>
   </div>
  </div>
 </div>
}
