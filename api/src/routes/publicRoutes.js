import { Router } from "express";
import { z } from "zod";
import { getHomeContent } from "../controllers/contentController.js";
import { chatbot, chatbotSchema } from "../controllers/chatController.js";
import { listProducts, getProduct, productFilters, searchSuggestions } from "../controllers/productController.js";
import { getPublicSettings } from "../controllers/settingsController.js";
import { createGuestCheckoutOrder, guestCheckoutSchema, lookupGuestOrder, paymentWebhook, verifyInvoicePublic, validateCoupon } from "../controllers/orderController.js";
import { createCrudController } from "../controllers/crudController.js";
import { Category } from "../models/Category.js";
import { Faq } from "../models/Faq.js";
import { HealthTip } from "../models/HealthTip.js";
import { AdvertisingPost } from "../models/AdvertisingPost.js";
import { ContentBlock } from "../models/ContentBlock.js";
import { Branch } from "../models/Branch.js";
import { ComplaintReturn } from "../models/ComplaintReturn.js";
import { createNotification } from "../services/notificationService.js";
import { cacheMiddleware } from "../config/cache.js";
import { messageRateLimiter, orderRateLimiter } from "../middleware/security.js";
import { verifyTurnstile } from "../middleware/turnstile.js";
import { validate } from "../middleware/validate.js";
import { env } from "../config/env.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const publicRoutes = Router();

const contactInquiryTypes = [
  "General Inquiry",
  "Prescription Inquiry",
  "Order Status",
  "Product Availability"
];
const contactSupportSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(5).max(32),
    email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
    inquiryType: z.enum(contactInquiryTypes).optional(),
    orderNumber: z.string().trim().max(80).optional(),
    message: z.string().trim().min(5).max(3000),
    turnstileToken: z.string().trim().max(2048).optional()
  }).strict()
});
const contactComplaintTypeByInquiry = {
  "General Inquiry": "Complaint",
  "Prescription Inquiry": "Complaint",
  "Order Status": "Order Issue",
  "Product Availability": "Complaint"
};

const activeCategories = createCrudController(Category, {
  searchFields: ["name", "description", "section"],
  filterFields: ["section"],
  defaultSort: "displayOrder",
  publicFilter: { status: "Active" },
  select: "name slug description image parent section displayOrder seoTitle seoDescription"
});
const activeFaq = createCrudController(Faq, {
  searchFields: ["question", "answer", "category"],
  filterFields: ["category"],
  defaultSort: "displayOrder",
  publicFilter: { status: "Active" },
  select: "question answer category displayOrder"
});
const publishedTips = createCrudController(HealthTip, {
  searchFields: ["title", "excerpt", "body", "tags"],
  filterFields: ["status"],
  defaultSort: "-publishedAt",
  publicFilter: { status: "Published" },
  select: "title slug excerpt body image publishedAt tags safetyDisclaimer"
});
const activeAds = createCrudController(AdvertisingPost, {
  searchFields: ["title", "subtitle"],
  defaultSort: "displayOrder",
  select: "title subtitle image ctaText ctaLink startsAt endsAt displayOrder",
  publicFilter: () => {
    const now = new Date();
    return {
      status: "Active",
      $and: [
        { $or: [{ startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: { $exists: false } }, { endsAt: { $gte: now } }] }
      ]
    };
  }
});
const activeContent = createCrudController(ContentBlock, {
  searchFields: ["title", "subtitle", "body"],
  filterFields: ["type", "key"],
  defaultSort: "displayOrder",
  publicFilter: { status: "Active" },
  select: "key type title subtitle body image images foregroundImage foregroundProduct foregroundLink productImage cta data displayOrder"
});

publicRoutes.get("/health", (_req, res) => res.json({ success: true, status: "ok", service: "premium-pharmacy-api" }));
publicRoutes.get("/mobile/turnstile/config", (_req, res) => res.json({ success: true, data: { enabled: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY) } }));
publicRoutes.get("/mobile/turnstile", (_req, res) => {
  if (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY) {
    return res.status(503).type("text").send("Mobile security challenge is not configured");
  }
  res.set("Content-Security-Policy", "default-src 'self'; script-src 'self' https://challenges.cloudflare.com 'unsafe-inline'; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; style-src 'unsafe-inline'");
  return res.type("html").send(`<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{display:grid;min-height:100vh;margin:0;place-items:center;background:#070d17;color:#f8fbff;font-family:system-ui,sans-serif}main{padding:24px;text-align:center}p{color:#aab6c8;font-size:14px}</style>
    <script>
      function renderChallenge() {
        turnstile.render("#challenge", {
          sitekey: ${JSON.stringify(env.TURNSTILE_SITE_KEY)},
          callback: function (token) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ token: token }));
          },
          "error-callback": function () {
            window.ReactNativeWebView.postMessage(JSON.stringify({ error: "Security challenge failed. Try again." }));
          }
        });
      }
    </script>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=renderChallenge&render=explicit" defer></script>
  </head>
  <body><main><h2>Security check</h2><p>Complete this quick check to continue securely.</p><div id="challenge"></div></main></body>
</html>`);
});
publicRoutes.get("/home", cacheMiddleware(120_000), getHomeContent);
publicRoutes.get("/settings", cacheMiddleware(300_000), getPublicSettings);
publicRoutes.get("/products", cacheMiddleware(30_000), listProducts);
publicRoutes.get("/products/filters", cacheMiddleware(120_000), productFilters);
publicRoutes.get("/products/:idOrSlug", cacheMiddleware(60_000), getProduct);
publicRoutes.get("/search", cacheMiddleware(30_000), searchSuggestions);
publicRoutes.get("/categories", activeCategories.list);
publicRoutes.get("/branches", async (_req, res, next) => {
  try {
    const branches = await Branch.find({ status: "Active" }).select("code name address phone mapLink deliveryZones isDefault").sort("-isDefault name");
    res.json({ success: true, data: branches });
  } catch (error) {
    next(error);
  }
});
publicRoutes.get("/faqs", activeFaq.list);
publicRoutes.get("/health-tips", publishedTips.list);
publicRoutes.get("/health-tips/:id", publishedTips.getById);
publicRoutes.get("/ads", activeAds.list);
publicRoutes.get("/content", activeContent.list);
publicRoutes.get("/invoices/verify/:orderNumber", verifyInvoicePublic);
publicRoutes.get("/orders/lookup", orderRateLimiter, lookupGuestOrder);
publicRoutes.get("/orders/coupons/validate/:code", validateCoupon);
publicRoutes.post("/orders/guest-checkout", verifyTurnstile, orderRateLimiter, validate(guestCheckoutSchema), createGuestCheckoutOrder);
publicRoutes.post("/webhooks/payment", paymentWebhook);
publicRoutes.post("/chatbot", messageRateLimiter, verifyTurnstile, validate(chatbotSchema), chatbot);
publicRoutes.post(
  "/contact",
  messageRateLimiter,
  verifyTurnstile,
  validate(contactSupportSchema),
  asyncHandler(async (req, res) => {
    const {
      name,
      phone,
      email = "",
      inquiryType = "General Inquiry",
      orderNumber = "",
      message
    } = req.validated.body;
    const contactLines = [`Contact name: ${name}`, `Phone: ${phone}`];
    if (email) contactLines.push(`Email: ${email}`);
    if (orderNumber) contactLines.push(`Order/reference: ${orderNumber}`);
    const contactMessage = [...contactLines, "", message].join("\n").trim();

    const supportTicket = await ComplaintReturn.create({
      type: contactComplaintTypeByInquiry[inquiryType] || "Complaint",
      reason: `Contact Inquiry: ${inquiryType}`,
      message: contactMessage
    });

    await createNotification({
      audience: "Admin",
      type: "contact_support",
      title: "New support ticket",
      message: `${name} submitted a ${inquiryType.toLowerCase()} from the contact page.`,
      link: `/admin/complaints/${supportTicket._id}`,
      relatedModel: "ComplaintReturn",
      relatedId: supportTicket._id
    });

    res.status(201).json({
      success: true,
      data: {
        id: supportTicket._id,
        status: supportTicket.status,
        message: "Support ticket submitted for pharmacy review."
      }
    });
  })
);
