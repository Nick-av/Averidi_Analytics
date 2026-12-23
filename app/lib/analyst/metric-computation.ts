import { evaluateDerivedMetric, type DerivedMetric } from "./derived-metrics";
import type { AnalystRow } from "./ingest";

export type MetricAggregation = "sum" | "average" | "count" | "min" | "max";
export type MetricField = { sourceName: string; derivedMetric?: DerivedMetric };
import {numericMetricValue} from "./numeric-value";
export {numericMetricValue} from "./numeric-value";
export function calculateMetric(rows: AnalystRow[], field: string | null, aggregation: MetricAggregation, fields: MetricField[] = []): number {
  const derived = fields.find(item => item.sourceName === field)?.derivedMetric;
  if (derived) return evaluateDerivedMetric(rows, derived);
  if (aggregation === "count") return field ? rows.filter(row => row[field] !== null && row[field] !== undefined).length : rows.length;
  if (!field) throw new Error("A numeric metric field is required.");
  const values = rows.map(row => numericMetricValue(row[field])).filter((value): value is number => value !== null);
  if (!values.length) throw new Error("The selected metric has no numeric values.");
  if (aggregation === "sum") return values.reduce((sum, value) => sum + value, 0);
  if (aggregation === "average") return values.reduce((sum, value) => sum + value, 0) / values.length;
  return aggregation === "min" ? Math.min(...values) : Math.max(...values);
}
