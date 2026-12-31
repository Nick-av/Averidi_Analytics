/** Stable Sales calculation entry point; implementations remain owned by the Sales engine. */
export {
 salesDiscountRate,salesRefundRate,salesReturnRate,salesPerRepresentative,
 salesTargetAttainment,salesBudgetVariance,salesPerSellingDay,salesRevenuePerTransaction,
 salesConversionRate,salesPipelineCoverage,salesWinRate,salesAverageCycleDays,
 salesPriceVolumeDecomposition,salesProductMixEffect,salesVolatility,
 salesGrowthContribution,salesForecastErrors,salesSeasonalNaiveForecast,
 salesCohortRevenuePerActiveCustomer
} from '../sales/custom-measures';
export type {SalesResult,SalesProductPeriod} from '../sales/custom-measures';
