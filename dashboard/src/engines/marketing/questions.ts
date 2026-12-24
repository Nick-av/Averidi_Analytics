/** Marketing-specific rule confirmations owned by the Marketing dashboard after Studio handoff. */
export const MARKETING_RULE_FIELDS = [
  {key:"marketingAttribution",label:"Marketing attribution (source-reported only)",choices:["UNCONFIRMED","SOURCE_REPORTED"]},
  {key:"marketingAcquisitionsConfirmed",label:"Acquisition counts are source-attributed unique NEW customers without overlap across rows",choices:["true","false"]},
  {key:"marketingSpendDeduplicated",label:"Marketing spend occurs once per source row (no campaign spend repeated per conversion)",choices:["true","false"]},
];
