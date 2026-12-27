
const { isDeepStrictEqual } = require("node:util");

// Sentinel uses its own implementation.
// It does not import Atlas's calculation functions.

function independentlyCalculateInventory(rows) {
  let totalUnitsSold = 0;
  let totalRevenue = 0;
  let lowStockItems = 0;

  const products = [];

  for (const row of rows) {
    totalUnitsSold += row.unitsSold;
    totalRevenue += row.unitsSold * row.unitPrice;

    const dailyDemand = row.unitsSold / 30;
    const safetyStock = dailyDemand * row.leadTimeDays * 1.5;
    const targetStock = Math.ceil(
      dailyDemand * (row.leadTimeDays + 7)
    );

    const reorderRequired = row.currentStock < safetyStock;

    if (reorderRequired) {
      lowStockItems += 1;
    }

    products.push({
      sku: row.sku,
      name: row.name,
      unitsSold: row.unitsSold,
      currentStock: row.currentStock,
      averageDailyDemand: Number(dailyDemand.toFixed(2)),
      needsReorder: reorderRequired,
      reorderQuantity: reorderRequired
        ? Math.max(0, targetStock - row.currentStock)
        : 0
    });
  }

  return {
    totalSkus: rows.length,
    totalUnitsSold,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    lowStockItems,
    products
  };
}

function independentlyCreateRecommendations(metrics) {
  const recommendations = [];

  for (const product of metrics.products) {
    if (!product.needsReorder) continue;

    recommendations.push({
      sku: product.sku,
      product: product.name,
      action: "REORDER",
      quantity: product.reorderQuantity,
      reason:
        "Current inventory is below the calculated safety threshold."
    });
  }

  return { recommendations };
}

function verifyInventoryWork(rows, submittedAnalysis, submittedRecommendations) {
  const expectedAnalysis = independentlyCalculateInventory(rows);

  const expectedRecommendations =
    independentlyCreateRecommendations(expectedAnalysis);

  const analysisPassed = isDeepStrictEqual(
    submittedAnalysis,
    expectedAnalysis
  );

  const strategyPassed = isDeepStrictEqual(
    submittedRecommendations,
    expectedRecommendations
  );

  return {
    analysisPassed,
    strategyPassed,
    verificationPassed: analysisPassed && strategyPassed,
    expectedAnalysis,
    expectedRecommendations,
    checks: [
      {
        check: "Independent inventory calculations",
        result: analysisPassed ? "passed" : "failed"
      },
      {
        check: "Independent inventory recommendations",
        result: strategyPassed ? "passed" : "failed"
      }
    ]
  };
}

module.exports = {
  verifyInventoryWork
};
