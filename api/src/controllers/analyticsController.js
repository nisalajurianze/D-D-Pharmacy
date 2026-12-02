import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { ChatConversation } from "../models/ChatConversation.js";
import { ComplaintReturn } from "../models/ComplaintReturn.js";
import { Coupon } from "../models/Coupon.js";
import { AuditLog } from "../models/AuditLog.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

export const dashboardOverview = asyncHandler(async (_req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [
    totalProducts,
    totalOrders,
    ordersToday,
    pendingPrescriptions,
    lowStockProducts,
    expiryAlerts,
    newMessages,
    pendingReceipts,
    newCustomers,
    activeComplaints,
    revenue,
    revenueSeries,
    pendingOrders,
    activityFeed
  ] = await Promise.all([
    Product.countDocuments(),
    Order.countDocuments(),
    Order.countDocuments({ createdAt: { $gte: startOfToday } }),
    PrescriptionRequest.countDocuments({ status: { $in: ["Prescription Received", "Under Review", "Need More Info"] } }),
    Product.countDocuments({ $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } }),
    Product.countDocuments({ expiryDate: { $lte: new Date(Date.now() + 1000 * 60 * 60 * 24 * 45) } }),
    ChatConversation.countDocuments({ status: { $in: ["Sent", "Seen"] } }),
    Order.countDocuments({ "payment.status": { $in: ["Payment Submitted", "Payment Under Review"] } }),
    User.countDocuments({ role: "Customer", createdAt: { $gte: startOfMonth } }),
    ComplaintReturn.countDocuments({ status: { $in: ["Submitted", "Reviewing", "Need More Info"] } }),
    revenueSummary(),
    Order.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo }, status: { $ne: "Cancelled" }, "payment.status": "Paid" } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          value: { $sum: "$total" }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    Order.find({ status: { $in: ["Pending", "Under Review"] } })
      .select("orderNumber total status fulfillmentMethod customerSnapshot createdAt customerEditRequests")
      .sort("-createdAt")
      .limit(6)
      .lean(),
    AuditLog.find({})
      .populate("actor", "name role")
      .select("actor actionType targetType targetRecord createdAt")
      .sort("-createdAt")
      .limit(8)
      .lean()
  ]);
  const monthlyTargetValue = 1_000_000;
  const urgentAlerts = [
    { label: "Pending prescriptions", value: pendingPrescriptions, tone: "warn", link: "/admin/prescriptions" },
    { label: "Payment receipts awaiting review", value: pendingReceipts, tone: "warn", link: "/admin/receipts" },
    { label: "Active complaints", value: activeComplaints, tone: "danger", link: "/admin/complaints" },
    { label: "Low stock products", value: lowStockProducts, tone: "danger", link: "/admin/inventory" },
    { label: "Expiry alerts", value: expiryAlerts, tone: "warn", link: "/admin/inventory" },
    { label: "Unread support messages", value: newMessages, tone: "info", link: "/admin/chat" }
  ].filter((alert) => alert.value > 0);

  res.json({
    success: true,
    data: {
      totalProducts,
      totalOrders,
      ordersToday,
      pendingPrescriptions,
      lowStockProducts,
      expiryAlerts,
      newMessages,
      pendingReceipts,
      revenueToday: revenue.today,
      revenueMonth: revenue.month,
      newCustomers,
      activeComplaints,
      urgentAlerts,
      pendingOrders,
      activityFeed,
      monthlyTarget: {
        value: monthlyTargetValue,
        achieved: revenue.month,
        progress: Math.min(Math.round((revenue.month / monthlyTargetValue) * 100), 100)
      },
      revenueSeries
    }
  });
});

export const salesAnalytics = asyncHandler(async (req, res) => {
  const match = dateMatch(req.query);
  const [statusCounts, bestProducts, orderSeries, averageOrder] = await Promise.all([
    Order.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { ...match, status: { $ne: "Cancelled" } } },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", name: { $first: "$items.name" }, sold: { $sum: "$items.quantity" } } },
      { $sort: { sold: -1 } },
      { $limit: 10 }
    ]),
    seriesAggregation(match, "orders"),
    Order.aggregate([{ $match: { ...match, status: { $ne: "Cancelled" } } }, { $group: { _id: null, average: { $avg: "$total" } } }])
  ]);

  res.json({ success: true, data: { statusCounts, bestProducts, orderSeries, averageOrderValue: averageOrder[0]?.average || 0 } });
});

export const customerAnalytics = asyncHandler(async (req, res) => {
  const match = dateMatch(req.query, "createdAt");
  const [totalCustomers, newCustomers, customersWithOrders, repeatCustomers, prescriptionCustomers, topCustomers, growth] = await Promise.all([
    User.countDocuments({ role: "Customer" }),
    User.countDocuments({ role: "Customer", ...match }),
    Order.aggregate([
      { $match: { customer: { $ne: null }, ...match } },
      { $group: { _id: "$customer" } },
      { $count: "count" }
    ]),
    Order.aggregate([
      { $match: { status: { $ne: "Cancelled" }, customer: { $ne: null }, ...match } },
      { $group: { _id: "$customer", count: { $sum: 1 } } },
      { $match: { count: { $gte: 2 } } },
      { $count: "count" }
    ]),
    PrescriptionRequest.aggregate([
      { $match: { customer: { $ne: null }, ...match } },
      { $group: { _id: "$customer" } },
      { $count: "count" }
    ]),
    Order.aggregate([
      { $match: { status: { $ne: "Cancelled" }, customer: { $ne: null }, ...match } },
      { $group: { _id: "$customer", orders: { $sum: 1 }, spent: { $sum: "$total" } } },
      { $sort: { spent: -1 } },
      { $limit: 10 },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "customer" } },
      { $unwind: "$customer" },
      { $project: { orders: 1, spent: 1, "customer.name": 1, "customer.email": 1 } }
    ]),
    User.aggregate([
      { $match: { role: "Customer", ...match } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, customers: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ])
  ]);

  res.json({
    success: true,
    data: {
      totalCustomers,
      newCustomers,
      returningCustomers: repeatCustomers[0]?.count || 0,
      customersWithOrders: customersWithOrders[0]?.count || 0,
      customersWithPrescriptionUploads: prescriptionCustomers[0]?.count || 0,
      topCustomers,
      growth
    }
  });
});

export const revenueAnalytics = asyncHandler(async (req, res) => {
  const match = { ...dateMatch(req.query), status: { $ne: "Cancelled" }, "payment.status": "Paid" };
  const [totals, daily, byProduct, byCategory] = await Promise.all([
    Order.aggregate([{ $match: match }, { $group: { _id: null, revenue: { $sum: "$total" }, orders: { $sum: 1 } } }]),
    seriesAggregation(match, "revenue"),
    Order.aggregate([
      { $match: match },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", name: { $first: "$items.name" }, revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 }
    ]),
    Order.aggregate([
      { $match: match },
      { $unwind: "$items" },
      { $lookup: { from: "products", localField: "items.product", foreignField: "_id", as: "product" } },
      { $unwind: "$product" },
      { $lookup: { from: "categories", localField: "product.category", foreignField: "_id", as: "category" } },
      { $unwind: "$category" },
      { $group: { _id: "$category.name", revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } } } },
      { $sort: { revenue: -1 } }
    ])
  ]);

  res.json({ success: true, data: { totals: totals[0] || { revenue: 0, orders: 0 }, daily, byProduct, byCategory } });
});

export const inventoryAnalytics = asyncHandler(async (_req, res) => {
  const now = new Date();
  const soon = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  const [summary, deadStock, slowMoving, overstock, expiringSoon, turnoverRates] = await Promise.all([
    Product.aggregate([
      {
        $group: {
          _id: null,
          products: { $sum: 1 },
          units: { $sum: "$stockQuantity" },
          value: { $sum: { $multiply: ["$price", "$stockQuantity"] } },
          lowStock: { $sum: { $cond: [{ $lte: ["$stockQuantity", "$lowStockThreshold"] }, 1, 0] } },
          outOfStock: { $sum: { $cond: [{ $lte: ["$stockQuantity", 0] }, 1, 0] } }
        }
      }
    ]),
    Product.find({ stockQuantity: { $gt: 0 }, soldCount: 0 })
      .select("name sku stockQuantity soldCount price stockStatus")
      .sort({ stockQuantity: -1 })
      .limit(10)
      .lean(),
    Product.find({ stockQuantity: { $gt: 0 }, soldCount: { $lte: 2 } })
      .select("name sku stockQuantity soldCount price stockStatus")
      .sort({ soldCount: 1, stockQuantity: -1 })
      .limit(10)
      .lean(),
    Product.find({ $expr: { $gte: ["$stockQuantity", { $multiply: [{ $ifNull: ["$lowStockThreshold", 5] }, 5] }] } })
      .select("name sku stockQuantity lowStockThreshold soldCount price")
      .sort({ stockQuantity: -1 })
      .limit(10)
      .lean(),
    Product.find({ expiryDate: { $gte: now, $lte: soon } })
      .select("name sku stockQuantity expiryDate price")
      .sort({ expiryDate: 1 })
      .limit(10)
      .lean(),
    Product.aggregate([
      {
        $project: {
          name: 1,
          sku: 1,
          stockQuantity: 1,
          soldCount: 1,
          turnoverRate: {
            $cond: [
              { $gt: ["$stockQuantity", 0] },
              { $divide: ["$soldCount", "$stockQuantity"] },
              "$soldCount"
            ]
          }
        }
      },
      { $sort: { turnoverRate: -1, soldCount: -1 } },
      { $limit: 10 }
    ])
  ]);

  res.json({
    success: true,
    data: {
      summary: summary[0] || { products: 0, units: 0, value: 0, lowStock: 0, outOfStock: 0 },
      deadStock,
      slowMoving,
      overstock,
      expiringSoon,
      turnoverRates
    }
  });
});

export const prescriptionAnalytics = asyncHandler(async (req, res) => {
  const match = dateMatch(req.query);
  const [statusCounts, timeline, doctorStats, averageReviewTime, rejectionReasons] = await Promise.all([
    PrescriptionRequest.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    PrescriptionRequest.aggregate([
      { $match: match },
      { $unwind: "$statusTimeline" },
      { $group: { _id: "$statusTimeline.status", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    PrescriptionRequest.aggregate([
      { $match: { ...match, "doctor.name": { $exists: true, $ne: "" } } },
      { $group: { _id: "$doctor.name", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 }
    ]),
    PrescriptionRequest.aggregate([
      { $match: match },
      {
        $project: {
          createdAt: 1,
          firstReview: {
            $arrayElemAt: [
              {
                $filter: {
                  input: "$statusTimeline",
                  as: "event",
                  cond: { $ne: ["$$event.status", "Prescription Received"] }
                }
              },
              0
            ]
          }
        }
      },
      { $match: { "firstReview.changedAt": { $exists: true } } },
      { $group: { _id: null, averageMs: { $avg: { $subtract: ["$firstReview.changedAt", "$createdAt"] } } } }
    ]),
    PrescriptionRequest.aggregate([
      { $match: match },
      { $unwind: "$statusTimeline" },
      { $match: { "statusTimeline.status": "Rejected/Closed" } },
      {
        $group: {
          _id: {
            $cond: [
              { $eq: [{ $trim: { input: { $ifNull: ["$statusTimeline.note", ""] } } }, ""] },
              "Unspecified",
              "$statusTimeline.note"
            ]
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ])
  ]);

  const total = statusCounts.reduce((sum, row) => sum + row.count, 0);
  const completed = statusCounts.filter((row) => ["Order Created", "Customer Confirmed", "Ready", "Completed"].includes(row._id)).reduce((sum, row) => sum + row.count, 0);
  const rejected = statusCounts.find((row) => row._id === "Rejected/Closed")?.count || 0;

  res.json({
    success: true,
    data: {
      total,
      approvalRate: total ? Math.round((completed / total) * 100) : 0,
      rejectionRate: total ? Math.round((rejected / total) * 100) : 0,
      averageReviewTimeMs: averageReviewTime[0]?.averageMs || 0,
      statusCounts,
      timeline,
      doctorStats,
      rejectionReasons
    }
  });
});

export const couponAnalytics = asyncHandler(async (req, res) => {
  const match = dateMatch(req.query);
  const performanceMatch = couponPerformanceMatch(match);
  const [coupons, performance] = await Promise.all([
    Coupon.find().sort({ usedCount: -1, createdAt: -1 }).limit(20).lean(),
    Order.aggregate([
      { $match: performanceMatch },
      {
        $group: {
          _id: "$coupon.code",
          orders: { $sum: 1 },
          revenue: { $sum: "$total" },
          discount: { $sum: "$discountTotal" },
          averageOrder: { $avg: "$total" }
        }
      },
      { $sort: { revenue: -1 } }
    ])
  ]);

  res.json({
    success: true,
    data: {
      coupons,
      performance,
      totals: {
        orders: performance.reduce((sum, row) => sum + row.orders, 0),
        revenue: performance.reduce((sum, row) => sum + row.revenue, 0),
        discount: performance.reduce((sum, row) => sum + row.discount, 0)
      }
    }
  });
});

export function couponPerformanceMatch(match = {}) {
  return {
    ...match,
    status: { $ne: "Cancelled" },
    "payment.status": "Paid",
    "coupon.code": { $exists: true, $ne: null }
  };
}

async function revenueSummary() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const month = new Date(today.getFullYear(), today.getMonth(), 1);
  const [todayRows, monthRows] = await Promise.all([
    Order.aggregate([{ $match: { createdAt: { $gte: today }, status: { $ne: "Cancelled" }, "payment.status": "Paid" } }, { $group: { _id: null, total: { $sum: "$total" } } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: month }, status: { $ne: "Cancelled" }, "payment.status": "Paid" } }, { $group: { _id: null, total: { $sum: "$total" } } }])
  ]);
  return { today: todayRows[0]?.total || 0, month: monthRows[0]?.total || 0 };
}

function dateMatch(query, field = "createdAt") {
  const match = {};
  if (query.from || query.to) {
    match[field] = {};
    if (query.from) {
      const from = new Date(query.from);
      if (Number.isNaN(from.getTime())) throw new ApiError(400, "Invalid from date");
      match[field].$gte = from;
    }
    if (query.to) {
      const toRaw = String(query.to).trim();
      const to = /^\d{4}-\d{2}-\d{2}$/.test(toRaw) ? new Date(`${toRaw}T23:59:59.999Z`) : new Date(toRaw);
      if (Number.isNaN(to.getTime())) throw new ApiError(400, "Invalid to date");
      match[field].$lte = to;
    }
    if (match[field].$gte && match[field].$lte && match[field].$gte > match[field].$lte) {
      throw new ApiError(400, "from date must be before to date");
    }
  }
  return match;
}

function seriesAggregation(match, metric) {
  return Order.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        value: metric === "revenue" ? { $sum: "$total" } : { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
}
