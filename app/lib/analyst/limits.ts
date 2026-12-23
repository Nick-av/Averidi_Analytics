// Shared with the composer; these limits do not change subscription allowances.
export const ANALYST_QUESTION_MAX_LENGTH=1000;
export const ANALYST_QUESTION_HOURLY_LIMIT=20;
export const ANALYST_QUESTION_WINDOW_MS=60*60*1000;
export function analystAllowanceReset(period:string){
 const [year,month]=period.split("-").map(Number);
 return new Date(Date.UTC(year,month,1)).toISOString();
}
