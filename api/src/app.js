import compression from "compression";
import express from "express";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { env } from "./config/env.js";
import { authRoutes } from "./routes/authRoutes.js";
import { publicRoutes } from "./routes/publicRoutes.js";
import { orderRoutes } from "./routes/orderRoutes.js";
import { prescriptionRoutes } from "./routes/prescriptionRoutes.js";
import { chatRoutes } from "./routes/chatRoutes.js";
import { uploadRoutes } from "./routes/uploadRoutes.js";
import { adminRoutes } from "./routes/adminRoutes.js";
import { customerRoutes } from "./routes/customerRoutes.js";
import { corsMiddleware, helmetMiddleware, publicRateLimiter, sanitizeMiddleware, stateChangingOriginGuard } from "./middleware/security.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { rewritePrivateAssetLinks } from "./services/privateAssetAccessService.js";

export const app = express();

app.set("trust proxy", env.NODE_ENV === "test" ? false : 1);
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(compression());
app.use(publicRateLimiter);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser(env.COOKIE_SECRET));
app.use((_req, res, next) => {
  const json = res.json.bind(res);
  res.json = (payload) => json(rewritePrivateAssetLinks(payload));
  next();
});
app.use(sanitizeMiddleware);
app.use(stateChangingOriginGuard);
if (env.NODE_ENV !== "test") app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/", (_req, res) => {
  res.json({ success: true, service: "Premium Pharmacy API", docs: "/api/health" });
});

app.use("/api", publicRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/prescriptions", prescriptionRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFound);
app.use(errorHandler);
