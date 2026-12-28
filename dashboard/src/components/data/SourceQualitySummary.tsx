import type {SourceQualityAssessment} from '../../features/data-model/source-quality';
export default function SourceQualitySummary({assessment,label='Data check summary'}:{assessment:SourceQualityAssessment|undefined;label?:string}){
 if(!assessment)return null;
 const status=assessment.status==='PASS'?'Pass':assessment.status==='WARNING'?'Warning':assessment.status==='FAIL'?'Fail':'Not checked';
 return <section aria-label={label} style={{border:'1px solid #b8c6d4',borderRadius:8,padding:12,margin:'12px 0',overflowWrap:'anywhere'}}><p role="status"><strong>{label}: {status}</strong></p><p>{assessment.scope==='GOVERNED'?'Checks on your current data.':'Basic data checks; column meanings and calculation rules may still need review.'} {assessment.rows!==null?`${assessment.rows} rows checked.`:''}</p>
  {assessment.status===null?<p>We need a complete, consistent data check before showing a passing result.</p>:null}
  {assessment.errors.length?<ul>{assessment.errors.map(error=><li key={error.code}>{error.code==='DUPLICATE_ROWS'?error.count===undefined?'Repeated rows need review.':`${error.count} identical repeated rows need review.`:error.code==='INGESTION_FAILED'?'We couldn’t prepare this data. Review the result and upload or refresh the source.':'The data checks did not pass. Review the findings and correct the data or confirmed rules.'}</li>)}</ul>:null}
  {assessment.warnings.length?<><p>Missing cells may be intentional, but should be reviewed. Individual metrics retain their existing confirmation and validity safeguards.</p><ul>{assessment.warnings.map(warning=><li key={warning.field??'summary'}>{warning.field!==undefined&&warning.count!==undefined?`${warning.field}: ${warning.count} missing ${warning.count===1?'cell':'cells'}`:'Some data is missing and needs review. Ask a workspace member with data access to inspect the source.'}</li>)}</ul></>:null}
  <p>These results describe the data we checked. A pass does not guarantee that an external source supplied every expected record.</p>
 </section>;
}
