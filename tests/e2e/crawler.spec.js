const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");

const API = "http://localhost:5000/api";
const STORE = "http://localhost:5173";
const ADMIN = "http://localhost:5174";

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 }
];

const adminRoutes = [
  "/admin/dashboard", "/admin/orders", "/admin/prescriptions", "/admin/manual-orders",
  "/admin/products", "/admin/categories", "/admin/inventory", "/admin/users", "/admin/roles",
  "/admin/product-questions", "/admin/chat", "/admin/canned-responses", "/admin/complaints",
  "/admin/reviews", "/admin/payments", "/admin/receipts", "/admin/analytics", "/admin/revenue",
  "/admin/customer-analytics", "/admin/content", "/admin/advertising-posts", "/admin/health-tips",
  "/admin/footer", "/admin/notifications", "/admin/notification-templates", "/admin/coupons",
  "/admin/suppliers", "/admin/purchase-orders", "/admin/branch-settings", "/admin/delivery-settings",
  "/admin/loyalty", "/admin/consultations", "/admin/availability", "/admin/tasks", "/admin/staff-shifts",
  "/admin/medicine-subscriptions", "/admin/crm", "/admin/branches", "/admin/branch-inventory",
  "/admin/audit-logs", "/admin/exports", "/admin/advanced-settings", "/admin/upload-policy"
];

const storeRoutes = [
  "/", "/shop", "/cart", "/checkout", "/chat", "/prescription", "/prescription/history",
  "/profile", "/profile/addresses", "/wishlist", "/order-lookup", "/notifications",
  "/product-questions", "/reviews", "/medicine-subscriptions", "/complaints", "/health-tips",
  "/about", "/contact", "/faq", "/login", "/forgot-password", "/reset-password",
  "/verify-email", "/privacy", "/terms", "/definitely-not-a-real-page"
];

function fileName(route, index) {
  const clean = route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-") || "home";
  return `${String(index + 1).padStart(2, "0")}-${clean}.png`;
}

async function responseData(context, route) {
  try {
    const response = await context.request.get(`${API}${route}`);
    const body = await response.json();
    return response.ok() ? body.data : null;
  } catch {
    return null;
  }
}

async function login(context, email, password) {
  const response = await context.request.post(`${API}/auth/login`, {
    data: { email, password }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok() || body?.data?.requiresTwoFactor) {
    throw new Error(`Login failed for ${email}: ${response.status()} ${body?.message || "unknown error"}`);
  }
}

async function hydrateDynamicRoutes(context, kind, routes) {
  if (kind === "store") {
    const products = await responseData(context, "/products?limit=1");
    const product = products?.docs?.[0];
    if (product) routes.splice(2, 0, `/products/${product.slug || product._id}`);

    const orders = await responseData(context, "/orders?limit=1");
    const order = orders?.docs?.[0];
    if (order) routes.splice(routes.indexOf("/order-lookup"), 0, `/orders/${order._id}`);

    const chats = await responseData(context, "/chats?limit=1");
    const chat = chats?.docs?.[0];
    if (chat) routes.splice(routes.indexOf("/prescription"), 0, `/chat/${chat._id}`);
    return;
  }

  const details = [
    ["/admin/chats?limit=1", "/admin/chat/"],
    ["/admin/product-questions?limit=1", "/admin/product-questions/"],
    ["/admin/complaints?limit=1", "/admin/complaints/"],
    ["/admin/reviews?limit=1", "/admin/reviews/"]
  ];
  for (const [endpoint, prefix] of details) {
    const data = await responseData(context, endpoint);
    const item = data?.docs?.[0];
    if (item?._id) routes.push(`${prefix}${item._id}`);
  }
}

async function inspectPage(page) {
  return page.evaluate(() => {
    const visible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0.02 && rect.width > 0 && rect.height > 0;
    };
    const labelFor = (element) => element.labels?.length || element.getAttribute("aria-label") || element.getAttribute("aria-labelledby") || element.getAttribute("title");
    const duplicateIds = [...document.querySelectorAll("[id]")]
      .map((node) => node.id)
      .filter((id, index, ids) => id && ids.indexOf(id) !== index)
      .filter((id, index, ids) => ids.indexOf(id) === index);
    const controls = [...document.querySelectorAll("button, a, input, select, textarea")].filter(visible);
    const tinyControls = controls
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { tag: element.tagName, text: (element.getAttribute("aria-label") || element.innerText || element.getAttribute("name") || "").trim().slice(0, 70), width: Math.round(rect.width), height: Math.round(rect.height) };
      })
      .filter((item) => item.width < 44 || item.height < 44);
    const clippedText = [...document.querySelectorAll("body *")]
      .filter((element) => element.children.length === 0 && visible(element) && (element.textContent || "").trim().length > 3)
      .filter((element) => {
        const style = getComputedStyle(element);
        return (element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2) && ["hidden", "clip"].includes(style.overflow);
      })
      .map((element) => (element.textContent || "").trim().slice(0, 90));
    const unlabeledControls = [...document.querySelectorAll("input, select, textarea")]
      .filter(visible)
      .filter((element) => !labelFor(element))
      .map((element) => element.getAttribute("name") || element.getAttribute("placeholder") || element.type || element.tagName);
    const brokenImages = [...document.images]
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.currentSrc || image.src);
    const missingImageDimensions = [...document.images]
      .filter(visible)
      .filter((image) => !image.getAttribute("width") && !image.getAttribute("height") && getComputedStyle(image).aspectRatio === "auto")
      .map((image) => image.currentSrc || image.src)
      .slice(0, 10);

    return {
      title: document.title,
      heading: document.querySelector("h1")?.innerText?.trim() || "",
      textLength: document.body.innerText.trim().length,
      overlay: Boolean(document.querySelector(".vite-error-overlay, #webpack-dev-server-client-overlay, [data-nextjs-dialog]")),
      overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      brokenImages: [...new Set(brokenImages)],
      missingImageDimensions: [...new Set(missingImageDimensions)],
      unlabeledControls: [...new Set(unlabeledControls)],
      duplicateIds,
      tinyControlCount: tinyControls.length,
      tinyControlSamples: tinyControls.slice(0, 8),
      clippedText: [...new Set(clippedText)].slice(0, 8),
      bodySnippet: document.body.innerText.trim().replace(/\s+/g, " ").slice(0, 180)
    };
  });
}

async function crawl(browser, kind, viewport, outputDir) {
  const base = kind === "store" ? STORE : ADMIN;
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, reducedMotion: "reduce" });
  await login(
    context,
    kind === "store" ? "customer@pharmacy.test" : "admin@pharmacy.test",
    kind === "store" ? "Customer@12345" : "Admin@12345"
  );

  const routes = [...(kind === "store" ? storeRoutes : adminRoutes)];
  await hydrateDynamicRoutes(context, kind, routes);
  const screenshotDir = path.join(outputDir, kind, viewport.name);
  fs.mkdirSync(screenshotDir, { recursive: true });
  const results = [];

  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index];
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const requestFailures = [];
    const httpErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("requestfailed", (request) => requestFailures.push(`${request.method()} ${request.url()} ${request.failure()?.errorText || "failed"}`));
    page.on("response", (response) => {
      if (response.status() >= 400) httpErrors.push(`${response.status()} ${response.request().method()} ${response.url()}`);
    });

    let navigationStatus = null;
    let navigationError = "";
    try {
      const response = await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
      navigationStatus = response?.status() || null;
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(screenshotDir, fileName(route, index)), fullPage: false });
    } catch (error) {
      navigationError = error.message;
    }

    const metrics = navigationError ? {} : await inspectPage(page);
    results.push({
      app: kind,
      viewport: viewport.name,
      route,
      finalUrl: page.url(),
      navigationStatus,
      navigationError,
      ...metrics,
      consoleErrors: [...new Set(consoleErrors)],
      pageErrors: [...new Set(pageErrors)],
      requestFailures: [...new Set(requestFailures)],
      httpErrors: [...new Set(httpErrors)]
    });
    console.log(`${kind}:${viewport.name} ${index + 1}/${routes.length} ${route}`);
    await page.close();
  }

  await context.close();
  return results;
}

test.describe("144-Case Visual Audit Crawler", () => {
  test.setTimeout(600_000); // 10 minutes timeout for the entire crawl

  test("runs full site audit and expects 0 critical errors", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chromium', "The crawler already visits both viewport sizes");
    const outputDir = testInfo.outputPath("visual-audit");
    fs.mkdirSync(outputDir, { recursive: true });

    const results = [];
    for (const viewport of viewports) {
      results.push(...await crawl(browser, "store", viewport, outputDir));
      results.push(...await crawl(browser, "admin", viewport, outputDir));
    }

    fs.writeFileSync(path.join(outputDir, "results.json"), JSON.stringify(results, null, 2));

    const summary = {
      pages: results.length,
      navigationErrors: results.filter((item) => item.navigationError).length,
      redirectsToLogin: results.filter((item) => item.route !== "/login" && item.finalUrl?.endsWith("/login")).length,
      consoleErrors: results.filter((item) => item.consoleErrors?.length).length,
      pageErrors: results.filter((item) => item.pageErrors?.length).length,
      requestFailures: results.filter((item) => item.requestFailures?.length).length,
      httpErrors: results.filter((item) => item.httpErrors?.length).length,
      overflow: results.filter((item) => item.overflowX > 0).length,
      brokenImages: results.filter((item) => item.brokenImages?.length).length,
      unlabeledControls: results.filter((item) => item.unlabeledControls?.length).length,
      duplicateIds: results.filter((item) => item.duplicateIds?.length).length,
      clippedText: results.filter((item) => item.clippedText?.length).length
    };

    fs.writeFileSync(path.join(outputDir, "summary.json"), JSON.stringify(summary, null, 2));
    console.log("AUDIT_SUMMARY", JSON.stringify(summary, null, 2));

    const criticalErrorCount = summary.navigationErrors + summary.pageErrors + summary.overflow + summary.brokenImages + summary.duplicateIds + summary.redirectsToLogin;
    const brokenImages = results.flatMap(({ app, viewport, route, brokenImages: urls = [] }) =>
      urls.map((url) => `${app}:${viewport} ${route} ${url}`)
    );
    expect(criticalErrorCount, brokenImages.join("\n")).toBe(0);
  });
});
