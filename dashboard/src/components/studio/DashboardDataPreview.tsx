import type {ReactNode} from 'react';
export type DashboardPreviewColumn={name:string;dataType?:string};
type Props={columns:DashboardPreviewColumn[];rows:Record<string,unknown>[];maxColumns?:number;maxRows?:number;ariaLabel:string;formatCell?:(value:unknown,column:DashboardPreviewColumn)=>ReactNode};
function displayColumnType(type?:string){
 if(!type)return '';
 const labels:Record<string,string>={TEXT:'Text',STRING:'Text',DATE:'Date',DATETIME:'Date and time',NUMBER:'Number',INTEGER:'Number',DECIMAL:'Number',BOOLEAN:'Yes / no'};
 return labels[type.toUpperCase()]??type.toLowerCase().replace(/_/g,' ');
}
function isNumericColumn(type?:string){
 return !!type&&['NUMBER','INTEGER','DECIMAL'].includes(type.toUpperCase());
}
export default function DashboardDataPreview({columns,rows,maxColumns=10,maxRows=5,ariaLabel,formatCell}:Props){
 const visibleColumns=columns.slice(0,maxColumns);
 return <div role="region" aria-label={ariaLabel} tabIndex={0} style={{overflowX:'auto',border:'1px solid #d9e2ea',borderRadius:10,background:'#fff',boxShadow:'0 1px 3px rgba(25,55,80,0.05)',outlineOffset:3}}>
  <table style={{width:'100%',minWidth:520,borderCollapse:'collapse',fontSize:13,lineHeight:1.45}}>
   <thead>
    <tr>{visibleColumns.map(column=>{
     const numeric=isNumericColumn(column.dataType);
     return <th key={column.name} scope="col" style={{padding:'12px 14px',textAlign:numeric?'right':'left',verticalAlign:'bottom',background:'#f2f6f9',color:'#29445a',fontSize:12,fontWeight:700,borderBottom:'1px solid #d9e2ea',whiteSpace:'nowrap'}}>
      <span>{column.name}</span>
      {column.dataType?<span style={{display:'block',marginTop:4,color:'#718395',fontSize:11,fontWeight:500,whiteSpace:'normal'}}>{displayColumnType(column.dataType)}</span>:null}
     </th>;
    })}</tr>
   </thead>
   <tbody>{rows.slice(0,maxRows).map((row,index)=><tr key={index} style={{background:index%2===0?'#fff':'#f8fafc'}}>
    {visibleColumns.map(column=>{
     const numeric=isNumericColumn(column.dataType);
     return <td key={column.name} style={{padding:'11px 14px',textAlign:numeric?'right':'left',verticalAlign:'top',color:'#34495b',borderBottom:index===Math.min(rows.length,maxRows)-1?'0':'1px solid #e8edf2',maxWidth:260,overflowWrap:'anywhere',fontVariantNumeric:numeric?'tabular-nums':undefined,whiteSpace:numeric?'nowrap':'normal'}}>
      {formatCell?formatCell(row[column.name],column):String(row[column.name]??'')}
     </td>;
    })}
   </tr>)}</tbody>
  </table>
 </div>;
}
