import { BranchSetting, DeliverySetting, LoyaltySetting, UploadPolicy } from "../models/Settings.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { cache } from "../config/cache.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { assertAdminCanManageUser } from "../utils/adminUserAccess.js";

const defaultAllowedUploadMimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export const getPublicSettings = asyncHandler(async (_req, res) => {
  const [branch, delivery, loyalty, uploadPolicy] = await Promise.all([
    BranchSetting.findOne({ key: "default" }),
    DeliverySetting.findOne({ key: "default" }),
    LoyaltySetting.findOne({ key: "default" }),
    UploadPolicy.findOne({ key: "default" })
  ]);

  res.json({
    success: true,
    data: {
      branch,
      delivery,
      loyalty: loyalty
        ? {
            enabled: loyalty.enabled,
            allowRedeemForDiscount: loyalty.allowRedeemForDiscount,
            currencyPerPoint: loyalty.currencyPerPoint,
            minimumRedeemPoints: loyalty.minimumRedeemPoints,
            earnPointsPerCurrency: loyalty.earnPointsPerCurrency
          }
        : null,
      uploadPolicy: {
        maxUploadMb: uploadPolicy?.maxUploadMb || env.MAX_UPLOAD_MB,
        allowedMimeTypes: uploadPolicy?.allowedMimeTypes?.length ? uploadPolicy.allowedMimeTypes : defaultAllowedUploadMimeTypes
      }
    }
  });
});

export const getBranchSettings = asyncHandler(async (_req, res) => {
  const branch = await BranchSetting.findOne({ key: "default" });
  res.json({ success: true, data: branch });
});

export const getDeliverySettings = asyncHandler(async (_req, res) => {
  const delivery = await DeliverySetting.findOne({ key: "default" });
  res.json({ success: true, data: delivery });
});

export const getLoyaltySettings = asyncHandler(async (_req, res) => {
  const loyalty = await LoyaltySetting.findOne({ key: "default" });
  res.json({ success: true, data: loyalty });
});

export const getUploadPolicySettings = asyncHandler(async (_req, res) => {
  const uploadPolicy = await UploadPolicy.findOne({ key: "default" });
  res.json({ success: true, data: uploadPolicy });
});

export const updateSettings = (Model) =>
  asyncHandler(async (req, res) => {
    // Strip fields that should never be modified through settings update
    const safeBody = sanitizeSettingsBody(Model, req.body);
    if (Model === UploadPolicy) safeBody.updatedBy = req.user._id;
    const doc = await Model.findOneAndUpdate(
      { key: "default" },
      { ...safeBody, key: "default" },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    await Promise.all([
      cache.invalidatePattern("/settings"),
      cache.invalidatePattern("/home")
    ]);
    res.json({ success: true, data: doc });
  });

export const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const status = req.validated?.body?.status ?? req.body?.status;

  // Validate status value
  const allowedStatuses = ["Active", "Suspended", "Deactivated", "Pending Verification"];
  if (!status || !allowedStatuses.includes(status)) {
    res.status(400).json({ success: false, message: `Status must be one of: ${allowedStatuses.join(", ")}` });
    return;
  }

  const target = await User.findById(id);
  if (!target) {
    res.status(404).json({ success: false, message: "User not found" });
    return;
  }
  await assertAdminCanManageUser(req.user, target, { status });

  const updateOp = status !== "Active"
    ? { $set: { status, activeSessions: [] }, $unset: { refreshTokenHash: 1 } }
    : { $set: { status } };

  const user = await User.findByIdAndUpdate(id, updateOp, { new: true, runValidators: true })
    .select("name email phone role status loyaltyPoints permissions permissionProfile customerTags internalNotes avatar createdAt")
    .populate("permissionProfile", "name permissions status");
  if (!user) {
    res.status(404).json({ success: false, message: "User not found" });
    return;
  }

  res.json({ success: true, data: user });
});

export const settingsModels = {
  branch: BranchSetting,
  delivery: DeliverySetting,
  loyalty: LoyaltySetting,
  uploadPolicy: UploadPolicy
};

function sanitizeSettingsBody(Model, body) {
  const { _id, __v, createdAt, updatedAt, key, ...safeBody } = body;
  if (Model !== BranchSetting) return safeBody;

  if (safeBody.mapLink !== undefined) safeBody.mapLink = safeExternalUrl(safeBody.mapLink, "Map link");
  if (safeBody.socialLinks) {
    safeBody.socialLinks = Object.fromEntries(
      Object.entries(safeBody.socialLinks).map(([name, value]) => [
        name,
        name === "whatsapp" ? safeWhatsAppValue(value) : safeExternalUrl(value, `${name} link`)
      ])
    );
  }
  for (const field of ["footerShopLinks", "footerSupportLinks", "footerPolicyLinks"]) {
    if (!safeBody[field]) continue;
    safeBody[field] = safeBody[field].map((link) => ({
      label: String(link.label || "").trim().slice(0, 80),
      href: safeNavigationHref(link.href)
    }));
  }
  return safeBody;
}

function safeExternalUrl(value, label) {
  const url = String(value || "").trim();
  if (!url || url.startsWith("https://")) return url;
  throw new ApiError(400, `${label} must use https://`);
}

function safeWhatsAppValue(value) {
  const target = String(value || "").trim();
  if (!target || target.startsWith("https://") || /^\+?\d{7,18}$/.test(target)) return target;
  throw new ApiError(400, "WhatsApp link must use https:// or a phone number");
}

function safeNavigationHref(value) {
  const href = String(value || "").trim();
  if (href.startsWith("/") || href.startsWith("https://")) return href;
  throw new ApiError(400, "Footer links must use an internal path or https://");
}
