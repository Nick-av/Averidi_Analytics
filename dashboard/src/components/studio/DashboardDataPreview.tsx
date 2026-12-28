import type {ReactNode} from 'react';
export type DashboardPreviewColumn={name:string;dataType?:string};
type Props={columns:DashboardPreviewColumn[];rows:Record<string,unknown>[];maxColumns?:number;maxRows?:number;ariaLabel:string;formatCell?:(value:unknown,column:DashboardPreviewColumn)=>ReactNode};
function displayColumnType(type?:string){
 if(!type)return '';
 const labels:Record<string,string>={TEXT:'Text',STRING:'Text',DATE:'Date',DATETIME:'Date and time',NUMBER:'Number',INTEGER:'Number',DECIMAL:'Number',BOOLEAN:'Yes / no'};
 return labels[type.toUpperCase()]??type.toLowerCase().replace(/_/g,' ');
}
export default function DashboardDataPreview({columns,rows,maxColumns=10,maxRows=5,ariaLabel,formatCell}:Props){
 const visibleColumns=columns.slice(0,maxColumns);
 return <div role="region" aria-label={ariaLabel} tabIndex={0} style={{overflowX:'auto'}}>
  <table><thead><tr>{visibleColumns.map(column=><th key={column.name} style={{textAlign:'left',padding:6}}>{column.name}{column.dataType?<small> ({displayColumnType(column.dataType)})</small>:null}</th>)}</tr></thead>
   <tbody>{rows.slice(0,maxRows).map((row,index)=><tr key={index}>{visibleColumns.map(column=><td key={column.name} style={{padding:6}}>{formatCell?formatCell(row[column.name],column):String(row[column.name]??'')}</td>)}</tr>)}</tbody>
  </table>
 </div>;
}
