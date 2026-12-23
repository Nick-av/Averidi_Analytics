"use client";

import {useEffect,useRef,useState} from "react";
import styles from "./ecommerce-dashboard-showcase.module.css";

type MonthlySeries={labels:string[];data:number[]};
type CategoryRow={label:string;revenue:number;share:number;margin:number};
type ChannelRow={label:string;revenue:number;share:number};
type Props={period:string;revenue:string;orders:string;customers:string;averageOrderValue:string;grossMargin:string;monthly:MonthlySeries;categories:CategoryRow[];channels:ChannelRow[]};
type ProductMetric="revenue"|"share"|"margin";

const slideTitles=["Executive Dashboard","Product Details","Geographic Performance","Pareto Analysis"] as const;
const emptyCategory:CategoryRow={label:"—",revenue:0,share:0,margin:0};

function moneyK(value:number){return "$"+value.toLocaleString()+"K"}
function pct(value:number){return value.toFixed(1)+"%"}
function clamp(value:number,min:number,max:number){return Math.min(max,Math.max(min,value))}

function ScopeBar({period}:{period:string}){
  const items=[["Date",period],["Market","United States"],["Category","All categories"],["Channel","All channels"]];
  return <div className={styles.scopeBar} aria-label="Dashboard reporting scope">{items.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong><span aria-hidden="true">⌄</span></div>)}</div>;
}

function ReportHeader({eyebrow,title,subtitle}:{eyebrow:string;title:string;subtitle:string}){
  return <div className={styles.reportHeader}><div><span>{eyebrow}</span><h3>{title}</h3><p>{subtitle}</p></div><b>Averidi</b></div>;
}

function Kpi({label,value,detail}:{label:string;value:string;detail?:string}){
  return <div className={styles.kpi}><small>{label}</small><strong>{value}</strong>{detail&&<span>{detail}</span>}</div>;
}

function RevenueTrend({monthly}:{monthly:MonthlySeries}){
  const width=760,height=250,left=48,right=18,top=20,bottom=34;
  const values=monthly.data.length?monthly.data:[0];
  const minValue=Math.floor((Math.min(...values)-5)/10)*10;
  const maxValue=Math.ceil((Math.max(...values)+5)/10)*10;
  const range=Math.max(1,maxValue-minValue),plotW=width-left-right,plotH=height-top-bottom;
  const x=(index:number)=>left+index*plotW/Math.max(1,values.length-1);
  const y=(value:number)=>top+(maxValue-value)/range*plotH;
  const points=values.map((value,index)=>`${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const yTicks=[maxValue,Math.round(maxValue-range/3),Math.round(maxValue-range*2/3),minValue];
  const xIndexes=[0,Math.floor((values.length-1)/2),Math.max(0,values.length-1)];
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly revenue trend">
    {yTicks.map(value=><g key={value}><line x1={left} x2={width-right} y1={y(value)} y2={y(value)} className={styles.chartGrid}/><text x={left-9} y={y(value)+4} textAnchor="end" className={styles.axisText}>${value}K</text></g>)}
    <line x1={left} x2={width-right} y1={height-bottom} y2={height-bottom} className={styles.chartAxis}/>
    <polyline points={points} className={styles.revenueLine}/>
    {values.map((value,index)=><circle key={index} cx={x(index)} cy={y(value)} r="2.8" className={styles.revenuePoint}><title>{`${monthly.labels[index]}: ${moneyK(value)}`}</title></circle>)}
    {xIndexes.map(index=><text key={index} x={x(index)} y={height-8} textAnchor={index===0?"start":index===values.length-1?"end":"middle"} className={styles.axisText}>{monthly.labels[index]??""}</text>)}
  </svg>;
}

function RankedBars({rows,mode}:{rows:CategoryRow[];mode:"revenue"|"margin"}){
  const max=Math.max(...rows.map(row=>mode==="revenue"?row.revenue:row.margin),1);
  return <div className={styles.rankedBars}>{rows.map(row=>{const value=mode==="revenue"?row.revenue:row.margin;return <div key={row.label}><div><span>{row.label}</span><b>{mode==="revenue"?moneyK(value):pct(value)}</b></div><i><em style={{width:`${clamp(value/max*100,3,100)}%`}}/></i></div>})}</div>;
}

function ChannelMix({channels}:{channels:ChannelRow[]}){
  return <div className={styles.channelMix}>{channels.map((row,index)=><div key={row.label}><div className={styles.channelDot} data-index={index}/><span>{row.label}</span><strong>{pct(row.share)}</strong><small>{moneyK(row.revenue)}</small></div>)}</div>;
}

function ExecutiveDashboard({props}:{props:Props}){
  const {period,revenue,orders,customers,averageOrderValue,grossMargin,monthly,categories,channels}=props;
  const websiteShare=channels.find(row=>row.label==="Website")?.share??0;
  return <div className={styles.dashboardCanvas}>
    <ReportHeader eyebrow="SALES PERFORMANCE" title="Executive Dashboard" subtitle="Management view of sales, customers, channel mix and profitability."/>
    <ScopeBar period={period}/>
    <div className={styles.kpiStrip}>
      <Kpi label="Revenue" value={revenue} detail="24-month total"/>
      <Kpi label="Orders" value={orders}/>
      <Kpi label="Customers" value={customers}/>
      <Kpi label="Average Order Value" value={averageOrderValue}/>
      <Kpi label="Gross Margin" value={grossMargin}/>
      <Kpi label="Website Revenue Share" value={pct(websiteShare)}/>
    </div>
    <div className={styles.executiveGrid}>
      <section className={`${styles.panel} ${styles.trendPanel}`}><div className={styles.panelHead}><div><b>Revenue Trend</b><span>Monthly revenue, January 2024 to December 2025</span></div><small>USD · $000s</small></div><RevenueTrend monthly={monthly}/></section>
      <section className={`${styles.panel} ${styles.categoryPanel}`}><div className={styles.panelHead}><div><b>Revenue by Category</b><span>Ranked contribution to total revenue</span></div></div><RankedBars rows={categories} mode="revenue"/></section>
      <section className={`${styles.panel} ${styles.channelPanel}`}><div className={styles.panelHead}><div><b>Revenue by Channel</b><span>Share of total revenue</span></div></div><ChannelMix channels={channels}/></section>
      <section className={`${styles.panel} ${styles.marginPanel}`}><div className={styles.panelHead}><div><b>Gross Margin by Category</b><span>Revenue scale and margin are reviewed separately</span></div></div><RankedBars rows={categories} mode="margin"/></section>
      <section className={`${styles.panel} ${styles.summaryPanel}`}><div className={styles.panelHead}><div><b>Performance Summary</b><span>Management review</span></div></div><div className={styles.summaryRows}><div><strong>$119K</strong><span>December 2025 monthly revenue</span></div><div><strong>54.7%</strong><span>Revenue from Electronics and Home combined</span></div><div><strong>38.1%</strong><span>Accessories gross margin, highest by category</span></div></div></section>
    </div>
  </div>;
}

function CategoryScatter({categories}:{categories:CategoryRow[]}){
  const width=560,height=250,left=48,right=24,top=20,bottom=38;
  const maxRevenue=Math.max(...categories.map(row=>row.revenue),1),minMargin=Math.min(...categories.map(row=>row.margin),25)-2,maxMargin=Math.max(...categories.map(row=>row.margin),40)+2;
  const x=(value:number)=>left+value/maxRevenue*(width-left-right),y=(value:number)=>top+(maxMargin-value)/(maxMargin-minMargin)*(height-top-bottom);
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Revenue versus gross margin by category">
    {[0,0.5,1].map(tick=>{const gridY=top+(height-top-bottom)*tick;return <line key={tick} x1={left} x2={width-right} y1={gridY} y2={gridY} className={styles.chartGrid}/>})}
    <line x1={left} x2={left} y1={top} y2={height-bottom} className={styles.chartAxis}/><line x1={left} x2={width-right} y1={height-bottom} y2={height-bottom} className={styles.chartAxis}/>
    <text x={left} y={height-8} className={styles.axisText}>$0K</text><text x={width-right} y={height-8} textAnchor="end" className={styles.axisText}>{moneyK(maxRevenue)}</text><text x="14" y="18" className={styles.axisText}>Margin %</text>
    {categories.map((row,index)=><g key={row.label}><circle cx={x(row.revenue)} cy={y(row.margin)} r="7" className={styles.scatterPoint} data-index={index}><title>{`${row.label}: ${moneyK(row.revenue)}, ${pct(row.margin)} margin`}</title></circle><text x={x(row.revenue)+10} y={y(row.margin)-8} className={styles.scatterLabel}>{row.label}</text></g>)}
  </svg>;
}

function ProductDashboard({props}:{props:Props}){
  const [metric,setMetric]=useState<ProductMetric>("revenue");
  const {period,categories,customers}=props;
  const topRevenue=categories.reduce((a,b)=>b.revenue>a.revenue?b:a,categories[0]??emptyCategory),topMargin=categories.reduce((a,b)=>b.margin>a.margin?b:a,categories[0]??emptyCategory);
  const metricRows=[...categories].sort((a,b)=>{const av=metric==="revenue"?a.revenue:metric==="share"?a.share:a.margin;const bv=metric==="revenue"?b.revenue:metric==="share"?b.share:b.margin;return bv-av});
  const metricMax=Math.max(...metricRows.map(row=>metric==="revenue"?row.revenue:metric==="share"?row.share:row.margin),1);
  return <div className={styles.dashboardCanvas}>
    <ReportHeader eyebrow="PRODUCT PERFORMANCE" title="Product Details" subtitle="Category-level product performance using the published project aggregates."/>
    <ScopeBar period={period}/>
    <div className={styles.kpiStrip}>
      <Kpi label="Categories" value={String(categories.length)}/><Kpi label="Customers" value={customers}/><Kpi label="Top Revenue Category" value={topRevenue.label} detail={moneyK(topRevenue.revenue)}/><Kpi label="Highest Margin" value={topMargin.label} detail={pct(topMargin.margin)}/><Kpi label="Top Revenue Share" value={pct(topRevenue.share)}/>
    </div>
    <div className={styles.metricToolbar}><span>Metric</span>{(["revenue","share","margin"] as ProductMetric[]).map(value=><button type="button" key={value} aria-pressed={metric===value} onClick={()=>setMetric(value)}>{value==="revenue"?"Revenue":value==="share"?"Revenue Share":"Gross Margin"}</button>)}</div>
    <div className={styles.productGrid}>
      <section className={`${styles.panel} ${styles.productRanking}`}><div className={styles.panelHead}><div><b>{metric==="revenue"?"Revenue":metric==="share"?"Revenue Share":"Gross Margin"} by Category</b><span>Ranked category performance</span></div></div><div className={styles.productBars}>{metricRows.map(row=>{const value=metric==="revenue"?row.revenue:metric==="share"?row.share:row.margin;return <div key={row.label}><span>{row.label}</span><i><em style={{width:`${clamp(value/metricMax*100,4,100)}%`}}/></i><strong>{metric==="revenue"?moneyK(value):pct(value)}</strong></div>})}</div></section>
      <section className={`${styles.panel} ${styles.scatterPanel}`}><div className={styles.panelHead}><div><b>Revenue vs Gross Margin</b><span>Scale and profitability by category</span></div></div><CategoryScatter categories={categories}/></section>
      <section className={`${styles.panel} ${styles.detailTablePanel}`}><div className={styles.panelHead}><div><b>Category Performance Detail</b><span>Published project measures</span></div></div><div className={styles.dataTable}><div className={styles.tableHead}><span>Category</span><span>Revenue</span><span>Share</span><span>Margin</span></div>{categories.map(row=><div key={row.label}><strong>{row.label}</strong><span>{moneyK(row.revenue)}</span><span>{pct(row.share)}</span><span>{pct(row.margin)}</span></div>)}</div></section>
    </div>
  </div>;
}

function GeographyDashboard({props}:{props:Props}){
  const {period}=props;
  return <div className={styles.dashboardCanvas}>
    <ReportHeader eyebrow="GEOGRAPHIC PERFORMANCE" title="Geographic Performance" subtitle="Regional reporting structure for the United States market."/>
    <ScopeBar period={period}/>
    <div className={styles.kpiStrip}><Kpi label="Market" value="United States"/><Kpi label="Geographic Field" value="Region"/><Kpi label="Available Measures" value="Revenue · Orders" detail="Average order value also available"/><Kpi label="Reporting Grain" value="Order level"/></div>
    <div className={styles.geoGrid}>
      <section className={`${styles.panel} ${styles.mapPanel}`}><div className={styles.panelHead}><div><b>Regional Reporting View</b><span>United States analysis scope</span></div><small>Map view</small></div><div className={styles.mapWrap}><svg viewBox="0 0 760 430" role="img" aria-label="United States regional reporting map" className={styles.usMap}><path d="M77 118 L131 88 184 98 231 82 281 99 329 92 379 108 431 104 470 124 528 117 568 136 617 133 653 157 626 183 632 216 607 237 596 274 558 289 529 326 496 328 468 303 425 307 394 290 353 297 319 281 286 289 251 268 212 276 181 256 149 261 121 232 91 230 71 201 83 172 63 147 Z"/><line x1="238" y1="92" x2="249" y2="268"/><line x1="384" y1="107" x2="393" y2="289"/><line x1="520" y1="121" x2="526" y2="310"/><line x1="96" y1="202" x2="606" y2="207"/><text x="158" y="168">WEST</text><text x="300" y="170">MIDWEST</text><text x="463" y="170">NORTHEAST</text><text x="350" y="250">SOUTH</text></svg><div className={styles.mapLegend}><span><i/>Reporting coverage</span><span><b/>Region field available</span></div></div></section>
      <aside className={styles.geoSide}><section className={styles.panel}><div className={styles.panelHead}><div><b>Regional Measures</b><span>Measures supported by the source fields</span></div></div><div className={styles.geoMeasureList}><div><span>Revenue by region</span><b>Available from source</b></div><div><span>Orders by region</span><b>Available from source</b></div><div><span>Average order value</span><b>Available from source</b></div><div><span>Category mix by region</span><b>Available from source</b></div></div></section><section className={`${styles.panel} ${styles.dataBoundary}`}><div className={styles.panelHead}><div><b>Published Data Boundary</b><span>Why no regional totals are shown here</span></div></div><p>The project summary includes the region field but does not publish regional aggregate values. This view preserves the geographic report structure without manufacturing numbers.</p></section></aside>
    </div>
  </div>;
}

function ParetoDashboard({props}:{props:Props}){
  const {period,categories}=props,sorted=[...categories].sort((a,b)=>b.revenue-a.revenue),total=sorted.reduce((sum,row)=>sum+row.revenue,0)||1,maxRevenue=Math.max(...sorted.map(row=>row.revenue),1);
  const cumulative=sorted.map((_,index)=>sorted.slice(0,index+1).reduce((sum,row)=>sum+row.revenue,0)/total*100),topTwoShare=(sorted[0]?.share??0)+(sorted[1]?.share??0);
  const width=900,height=380,left=62,right=56,top=28,bottom=62,plotW=width-left-right,plotH=height-top-bottom,barSlot=plotW/Math.max(1,sorted.length),barWidth=Math.min(84,barSlot*.56);
  const revenueY=(value:number)=>top+(1-value/maxRevenue)*plotH,percentY=(value:number)=>top+(100-value)/100*plotH;
  const linePoints=cumulative.map((value,index)=>`${left+barSlot*(index+.5)},${percentY(value)}`).join(" ");
  return <div className={styles.dashboardCanvas}>
    <ReportHeader eyebrow="REVENUE CONCENTRATION" title="Pareto Analysis" subtitle="Rank categories by revenue and track cumulative contribution to total sales."/>
    <ScopeBar period={period}/>
    <div className={styles.kpiStrip}><Kpi label="Total Revenue" value={props.revenue}/><Kpi label="Largest Category" value={sorted[0]?.label??"—"} detail={moneyK(sorted[0]?.revenue??0)}/><Kpi label="Top Two Revenue Share" value={pct(topTwoShare)}/><Kpi label="Categories" value={String(sorted.length)}/></div>
    <div className={styles.paretoGrid}><section className={`${styles.panel} ${styles.paretoPanel}`}><div className={styles.panelHead}><div><b>Revenue Contribution and Cumulative Share</b><span>Bars show revenue · line shows cumulative revenue share</span></div><div className={styles.legend}><span><i/>Revenue</span><span><b/>Cumulative %</span><span><em/>80% reference</span></div></div><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Pareto chart of category revenue and cumulative revenue share">
      {[0,.5,1].map(tick=>{const chartY=top+plotH*tick;const value=Math.round(maxRevenue*(1-tick));return <g key={tick}><line x1={left} x2={width-right} y1={chartY} y2={chartY} className={styles.chartGrid}/><text x={left-10} y={chartY+4} textAnchor="end" className={styles.axisText}>{moneyK(value)}</text></g>})}
      <line x1={left} x2={width-right} y1={height-bottom} y2={height-bottom} className={styles.chartAxis}/><line x1={left} x2={left} y1={top} y2={height-bottom} className={styles.chartAxis}/><line x1={width-right} x2={width-right} y1={top} y2={height-bottom} className={styles.chartAxis}/>
      <line x1={left} x2={width-right} y1={percentY(80)} y2={percentY(80)} className={styles.thresholdLine}/><text x={width-right-4} y={percentY(80)-6} textAnchor="end" className={styles.thresholdText}>80%</text>
      {sorted.map((row,index)=>{const barX=left+barSlot*(index+.5)-barWidth/2;const barY=revenueY(row.revenue);return <g key={row.label}><rect x={barX} y={barY} width={barWidth} height={height-bottom-barY} rx="3" className={styles.paretoBar}/><text x={barX+barWidth/2} y={barY-7} textAnchor="middle" className={styles.barValue}>{moneyK(row.revenue)}</text><text x={barX+barWidth/2} y={height-bottom+22} textAnchor="middle" className={styles.axisText}>{row.label}</text></g>})}
      <polyline points={linePoints} className={styles.cumulativeLine}/>{cumulative.map((value,index)=><g key={index}><circle cx={left+barSlot*(index+.5)} cy={percentY(value)} r="5" className={styles.cumulativePoint}/><text x={left+barSlot*(index+.5)} y={percentY(value)-10} textAnchor="middle" className={styles.cumulativeText}>{pct(value)}</text></g>)}
      <text x={width-6} y={top+4} textAnchor="end" className={styles.axisText}>100%</text><text x={width-6} y={height-bottom+4} textAnchor="end" className={styles.axisText}>0%</text>
    </svg></section><aside className={`${styles.panel} ${styles.paretoInsight}`}><span>CONCENTRATION</span><strong>{pct(topTwoShare)}</strong><p>of total revenue comes from the two largest categories.</p><div><b>{sorted[0]?.label??"—"}</b><small>{pct(sorted[0]?.share??0)} of revenue</small></div><div><b>{sorted[1]?.label??"—"}</b><small>{pct(sorted[1]?.share??0)} of revenue</small></div></aside></div>
  </div>;
}

function MiniPreview({index}:{index:number}){
  if(index===0)return <span className={`${styles.thumbPreview} ${styles.miniExecutive}`}><i/><i/><i/><i/><i/></span>;
  if(index===1)return <span className={`${styles.thumbPreview} ${styles.miniProduct}`}><i/><i/><i/><i/></span>;
  if(index===2)return <span className={`${styles.thumbPreview} ${styles.miniGeo}`}><i/><b/><em/></span>;
  return <span className={`${styles.thumbPreview} ${styles.miniPareto}`}><i/><i/><i/><i/><b/></span>;
}

export default function EcommerceDashboardShowcase(props:Props){
  const [active,setActive]=useState(0),[expanded,setExpanded]=useState(false),touchStart=useRef<number|null>(null);
  const go=(step:number)=>setActive(value=>(value+step+slideTitles.length)%slideTitles.length);
  useEffect(()=>{if(!expanded)return;const previousOverflow=document.body.style.overflow;document.body.style.overflow="hidden";const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setExpanded(false);if(event.key==="ArrowRight")setActive(value=>(value+1)%slideTitles.length);if(event.key==="ArrowLeft")setActive(value=>(value-1+slideTitles.length)%slideTitles.length)};window.addEventListener("keydown",onKey);return()=>{document.body.style.overflow=previousOverflow;window.removeEventListener("keydown",onKey)}},[expanded]);
  const renderSlide=()=>active===0?<ExecutiveDashboard props={props}/>:active===1?<ProductDashboard props={props}/>:active===2?<GeographyDashboard props={props}/>:<ParetoDashboard props={props}/>;
  const onTouchEnd=(event:React.TouchEvent<HTMLDivElement>)=>{if(touchStart.current===null)return;const delta=event.changedTouches[0].clientX-touchStart.current;touchStart.current=null;if(Math.abs(delta)>45)go(delta<0?1:-1)};
  const renderViewer=(modal=false)=><div className={`${styles.viewer} ${modal?styles.viewerModal:""}`}><div className={styles.viewerTop}><div className={styles.tabs} role="tablist" aria-label="Dashboard views">{slideTitles.map((title,index)=><button type="button" role="tab" aria-selected={active===index} aria-controls="dashboard-panel" key={title} onClick={()=>setActive(index)}>{title}</button>)}</div>{!modal&&<button type="button" className={styles.expandButton} onClick={()=>setExpanded(true)} aria-label="Expand dashboard">⛶ <span>Expand</span></button>}</div><div id="dashboard-panel" role="tabpanel" className={styles.stage} onTouchStart={event=>{touchStart.current=event.touches[0]?.clientX??null}} onTouchEnd={onTouchEnd}><button type="button" className={`${styles.arrow} ${styles.left}`} onClick={()=>go(-1)} aria-label="Previous dashboard">‹</button>{renderSlide()}<button type="button" className={`${styles.arrow} ${styles.right}`} onClick={()=>go(1)} aria-label="Next dashboard">›</button></div><div className={styles.thumbnails}>{slideTitles.map((title,index)=><button type="button" key={title} onClick={()=>setActive(index)} aria-current={active===index?"true":undefined}><MiniPreview index={index}/><strong>{title}</strong></button>)}</div></div>;
  return <>{renderViewer()}{expanded&&<div className={styles.modal} role="dialog" aria-modal="true" aria-label={`${slideTitles[active]} expanded view`}><div className={styles.modalInner}><div className={styles.modalBar}><strong>{slideTitles[active]}</strong><button type="button" onClick={()=>setExpanded(false)} aria-label="Close expanded dashboard">×</button></div>{renderViewer(true)}</div></div>}</>;
}
