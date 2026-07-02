/**
 * Helper to determine stock status enum value based on quantity and threshold.
 * Used to ensure consistency across product creation, updates, and order stock deduction.
 * 
 * @param {number} quantity - The current quantity in stock.
 * @param {number} threshold - The low stock threshold configuration.
 * @returns {string} One of: "Out of Stock", "Low Stock", "Available"
 */
export function getStockStatus(quantity, threshold = 0) {
  if (quantity <= 0) return "Out of Stock";
  if (quantity <= threshold) return "Low Stock";
  return "Available";
}
