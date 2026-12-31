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
 return <div className="studio-preview" role="region" aria-label={ariaLabel} tabIndex={0}>
  <table>
   <thead>
    <tr>{visibleColumns.map(column=>{
     const numeric=isNumericColumn(column.dataType);
     return <th key={column.name} scope="col" data-numeric={numeric||undefined}>
      <span>{column.name}</span>
      {column.dataType?<span>{displayColumnType(column.dataType)}</span>:null}
     </th>;
    })}</tr>
   </thead>
   <tbody>{rows.slice(0,maxRows).map((row,index)=><tr key={index}>
    {visibleColumns.map(column=>{
     const numeric=isNumericColumn(column.dataType);
     return <td key={column.name} data-numeric={numeric||undefined} data-last={index===Math.min(rows.length,maxRows)-1||undefined}>
      {formatCell?formatCell(row[column.name],column):String(row[column.name]??'')}
     </td>;
    })}
   </tr>)}</tbody>
  </table>
 </div>;
}
