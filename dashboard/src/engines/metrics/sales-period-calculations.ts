/** Stable Sales period-calculation entry point; calculations remain owned by Sales revenue. */
export {
 salesCumulativeRevenue,salesPeriodRevenue,salesRollingRevenue,salesMovingDailyAverage,
 salesToDate,salesCagr,salesRankedSegments,salesRevenuePerCustomer,
 salesSegmentShares,salesTopNConcentration,salesUnitsPerOrder
} from '../sales/revenue';
export type {SalesDay,SalesPeriod,SalesWindowResult,SalesSegment} from '../sales/revenue';
