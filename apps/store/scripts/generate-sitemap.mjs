import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../public");
const siteUrl = (process.env.VITE_SITE_URL || process.env.SITE_URL || "https://your-store.vercel.app").replace(/\/+$/, "");
const today = new Date().toISOString().slice(0, 10);

const publicRoutes = [
  "/",
  "/shop",
  "/prescription",
  "/health-tips",
  "/about",
  "/contact",
  "/faq",
  "/privacy",
  "/terms"
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${publicRoutes
  .map((route) => `  <url>
    <loc>${siteUrl}${route === "/" ? "" : route}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${route === "/" || route === "/shop" ? "daily" : "weekly"}</changefreq>
    <priority>${route === "/" ? "1.0" : route === "/shop" ? "0.9" : "0.7"}</priority>
  </url>`)
  .join("\n")}
</urlset>
`;

const robots = `User-agent: *
Allow: /
Disallow: /cart
Disallow: /checkout
Disallow: /profile
Disallow: /orders
Disallow: /notifications
Disallow: /wishlist
Disallow: /chat
Disallow: /admin

Sitemap: ${siteUrl}/sitemap.xml
`;

fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, "sitemap.xml"), sitemap, "utf8");
fs.writeFileSync(path.join(publicDir, "robots.txt"), robots, "utf8");
