/** Operations-specific rule confirmations owned by the Operations dashboard after Studio handoff. */
export const OPERATIONS_RULE_FIELDS = [
  {key:"operationsPeriodConfirmed",label:"Operations measures cover the same reporting period and are not duplicated",choices:["true","false"]},
  {key:"operationsHoursBasisConfirmed",label:"Labor hours refer to the same completed-work period",choices:["true","false"]},
  {key:"operationsCycleTimeBasisConfirmed",label:"Cycle hours are total hours for the completed jobs counted",choices:["true","false"]},
  {key:"operationsErrorsAreDefectiveUnits",label:"Operational errors count distinct defective inspected units (not incidents)",choices:["true","false"]},
];
