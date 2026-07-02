import mongoose from "mongoose";
import { uploadPurposes } from "../constants/enums.js";

const branchSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    storeName: { type: String, required: true, default: "Premium Pharmacy", trim: true, maxlength: 160 },
    branchName: { type: String, trim: true, maxlength: 160 },
    address: { type: String, trim: true, maxlength: 500 },
    phone: { type: String, trim: true, maxlength: 32 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    mapLink: safeExternalUrlField(),
    status: { type: String, enum: ["Open", "Closed", "Holiday"], default: "Open" },
    logo: {
      url: safeExternalUrlField(),
      publicId: { type: String, trim: true, maxlength: 300 }
    },
    openingHours: {
      type: [{
        day: { type: String, trim: true, maxlength: 40 },
        opensAt: { type: String, trim: true, maxlength: 16 },
        closesAt: { type: String, trim: true, maxlength: 16 },
        closed: { type: Boolean, default: false }
      }],
      validate: { validator: maxItems(14), message: "Opening hours cannot contain more than 14 entries" }
    },
    socialLinks: {
      facebook: safeExternalUrlField(),
      instagram: safeExternalUrlField(),
      tiktok: safeExternalUrlField(),
      youtube: safeExternalUrlField(),
      whatsapp: {
        type: String,
        trim: true,
        maxlength: 1000,
        validate: { validator: isSafeWhatsAppValue, message: "WhatsApp link must use https:// or a phone number" }
      },
      linkedin: safeExternalUrlField()
    },
    footerDescription: {
      type: String,
      maxlength: 1000,
      default: "Image-rich shopping, reviewed prescriptions, verified bills, and human-first pharmacy support."
    },
    footerTagline1: { type: String, default: "Secure prescription upload", maxlength: 120 },
    footerTagline2: { type: String, default: "Pharmacist review", maxlength: 120 },
    footerTagline3: { type: String, default: "Delivery or pickup", maxlength: 120 },
    footerTagline4: { type: String, default: "Fast support", maxlength: 120 },
    footerShopLinks: {
      type: [footerLinkSchema()],
      validate: { validator: maxItems(30), message: "Footer shop links cannot contain more than 30 entries" },
      default: [
        { label: "Products", href: "/shop" },
        { label: "Prescription Upload", href: "/prescription" },
        { label: "Health Tips", href: "/health-tips" }
      ]
    },
    footerSupportLinks: {
      type: [footerLinkSchema()],
      validate: { validator: maxItems(30), message: "Footer support links cannot contain more than 30 entries" },
      default: [
        { label: "Chat Support", href: "/chat" },
        { label: "FAQ", href: "/faq" },
        { label: "Contact", href: "/contact" }
      ]
    },
    footerPolicyLinks: {
      type: [footerLinkSchema()],
      validate: { validator: maxItems(30), message: "Footer policy links cannot contain more than 30 entries" },
      default: [
        { label: "Privacy Policy", href: "/privacy" },
        { label: "Terms", href: "/terms" }
      ]
    },
    autoReply: {
      enabled: { type: Boolean, default: true },
      outsideHoursMessage: {
        type: String,
        maxlength: 2000,
        default: "Thanks for messaging us. A pharmacist/admin will review this and reply when available."
      },
      medicalSafetyMessage: {
        type: String,
        maxlength: 2000,
        default:
          "For medical questions, a pharmacist/admin must review your message. This chat does not provide automatic diagnosis or dosage advice."
      }
    },
    paymentMethods: {
      bankTransferEnabled: { type: Boolean, default: true },
      paymentGatewayEnabled: { type: Boolean, default: false },
      storePickupPaymentEnabled: { type: Boolean, default: true },
      bankDetails: {
        bankName: { type: String, trim: true, maxlength: 120 },
        accountName: { type: String, trim: true, maxlength: 160 },
        accountNumber: { type: String, trim: true, maxlength: 80 },
        branch: { type: String, trim: true, maxlength: 160 },
        instructions: { type: String, trim: true, maxlength: 1000 }
      }
    },
    deliveryMethods: {
      deliveryEnabled: { type: Boolean, default: true },
      storePickupEnabled: { type: Boolean, default: true }
    },
    notificationSettings: {
      emailEnabled: { type: Boolean, default: true },
      inAppEnabled: { type: Boolean, default: true }
    }
  },
  { timestamps: true }
);

const deliverySettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    fixedDeliveryFee: { type: Number, default: 0, min: 0 },
    freeDeliveryAbove: { type: Number, default: 0, min: 0 },
    storePickupAvailable: { type: Boolean, default: true },
    areas: {
      type: [{
        name: { type: String, trim: true, maxlength: 120 },
        city: { type: String, trim: true, maxlength: 120 },
        fee: { type: Number, default: 0, min: 0 },
        active: { type: Boolean, default: true }
      }],
      validate: { validator: maxItems(300), message: "Delivery areas cannot contain more than 300 entries" }
    }
  },
  { timestamps: true }
);

const loyaltySettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    enabled: { type: Boolean, default: false },
    earnPointsPerCurrency: { type: Number, default: 1, min: 0 },
    currencyPerPoint: { type: Number, default: 1, min: 0 },
    allowRedeemForDiscount: { type: Boolean, default: false },
    minimumRedeemPoints: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

const uploadPolicySchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    maxUploadMb: { type: Number, default: 8, min: 1, max: 20 },
    allowedMimeTypes: {
      type: [{ type: String, trim: true, maxlength: 120, match: /^[\w.+-]+\/[\w.+-]+$/ }],
      validate: { validator: maxItems(30), message: "Allowed MIME types cannot contain more than 30 entries" },
      default: ["image/jpeg", "image/png", "image/webp", "application/pdf"]
    },
    privateUploadPurposes: {
      type: [{ type: String, enum: uploadPurposes }],
      validate: { validator: maxItems(30), message: "Private upload purposes cannot contain more than 30 entries" },
      default: ["prescription", "payment_receipt", "complaint_attachment", "chat_attachment", "review_photo"]
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

export const BranchSetting = mongoose.model("BranchSetting", branchSettingSchema);
export const DeliverySetting = mongoose.model("DeliverySetting", deliverySettingSchema);
export const LoyaltySetting = mongoose.model("LoyaltySetting", loyaltySettingSchema);
export const UploadPolicy = mongoose.model("UploadPolicy", uploadPolicySchema);

function safeExternalUrlField() {
  return {
    type: String,
    trim: true,
    maxlength: 1000,
    validate: { validator: isSafeExternalUrl, message: "Link must use https://" }
  };
}

function footerLinkSchema() {
  return new mongoose.Schema(
    {
      label: { type: String, trim: true, maxlength: 80 },
      href: {
        type: String,
        trim: true,
        maxlength: 1000,
        validate: { validator: isSafeNavigationHref, message: "Footer link must use an internal path or https://" }
      }
    },
    { _id: false }
  );
}

function isSafeExternalUrl(value) {
  return !value || value.startsWith("https://");
}

function isSafeNavigationHref(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}

function isSafeWhatsAppValue(value) {
  return !value || value.startsWith("https://") || /^\+?\d{7,18}$/.test(value);
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
