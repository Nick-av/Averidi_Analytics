export type MonthlyPeriod = {periodStart:Date;periodEnd:Date;periodLabel:string};
export function assessMonthlyHistory(points: MonthlyPeriod[], now = new Date()) {
  const missingMonths: string[] = [];
  const currentMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const keys = points.map(point => /^\d{4}-\d{2}$/.test(point.periodLabel) ? point.periodStart.getUTCFullYear()*12+point.periodStart.getUTCMonth() : null);
  const monthly = keys.every(key => key !== null);
  if (monthly) for (let index=1;index<keys.length;index++) for(let key=keys[index-1]!+1;key<keys[index]!;key++) missingMonths.push(Math.floor(key/12)+"-"+String(key%12+1).padStart(2,"0"));
  const incompletePeriods = points.filter((point,index) => keys[index] !== null && (keys[index]! >= currentMonth || point.periodEnd.getTime() >= now.getTime())).map(point=>point.periodLabel);
  const warnings = [...(!monthly?["Upload snapshots without dated monthly periods cannot be treated as monthly history."]:[]),...(missingMonths.length?["Missing observed months: "+missingMonths.join(", ")+". Missing periods are not assumed to be zero."]:[]),...(incompletePeriods.length?["Open or future periods are excluded from forecasting and anomaly baselines: "+incompletePeriods.join(", ")+"."]:[])];
  return {monthly,missingMonths,incompletePeriods,warnings,completePoints:points.filter(point=>!incompletePeriods.includes(point.periodLabel))};
}
