import { z } from "zod";
import { orderStatuses } from "../../constants/enums.js";

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const optionalText = (maxLength) => z.string().trim().max(maxLength).optional();
const paymentMethodSchema = z.enum(["Bank Transfer", "Payment Gateway", "Store Pickup", "Cash"]);
const storefrontPaymentMethodSchema = z.enum(["Bank Transfer", "Payment Gateway", "Store Pickup"]);
const guestPaymentMethodSchema = z.enum(["Bank Transfer", "Store Pickup"]);

const checkoutBodySchema = z.object({
  items: z.array(z.object({ product: objectIdSchema, variantId: objectIdSchema.optional(), quantity: z.number().int().min(1).max(100) }).strict()).min(1).max(60),
  fulfillmentMethod: z.enum(["Delivery", "Store Pickup"]),
  delivery: z.object({
    address: optionalText(500),
    notes: optionalText(500),
    city: optionalText(120),
    area: optionalText(120),
    preferredSlot: optionalText(120),
    etaText: optionalText(160),
    deliveryFee: z.number().min(0).optional()
  }).strict().optional(),
  pickup: z.object({
    personName: optionalText(120),
    phone: optionalText(32),
    preferredAt: optionalText(80),
    instructions: optionalText(500)
  }).strict().optional(),
  paymentMethod: paymentMethodSchema.default("Bank Transfer"),
  couponCode: optionalText(80),
  customerNotes: optionalText(1000),
  loyaltyPointsRedeemed: z.number().int().min(0).optional(),
  branch: objectIdSchema.optional(),
  prescriptionRequest: objectIdSchema.optional()
}).strict();

export const checkoutSchema = z.object({
  body: checkoutBodySchema.extend({
    paymentMethod: storefrontPaymentMethodSchema.default("Bank Transfer")
  })
});

export const guestCheckoutSchema = z.object({
  body: checkoutBodySchema.extend({
    paymentMethod: guestPaymentMethodSchema.default("Bank Transfer"),
    customerName: z.string().trim().min(2).max(120),
    customerEmail: z.string().trim().email().max(254),
    customerPhone: z.string().trim().min(5).max(32)
  })
});

export const manualOrderSchema = z.object({
  body: checkoutBodySchema.extend({
    customer: objectIdSchema.optional(),
    customerName: optionalText(120),
    customerEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
    customerPhone: optionalText(32),
    prescriptionRequest: objectIdSchema.optional(),
    status: z.enum(["Pending", "Under Review", "Confirmed"]).optional()
  })
});

export const cancelOrderSchema = z.object({
  body: z.object({
    note: optionalText(500)
  }).strict()
});

export const requestOrderEditSchema = z.object({
  body: z.object({
    message: z.string().trim().min(5).max(1000),
    requestedFields: z.array(z.string().trim().min(1).max(120)).max(20).optional()
  }).strict()
});

export const updateOrderStatusSchema = z.object({
  body: z.object({
    status: z.enum(orderStatuses).optional(),
    assignedTo: objectIdSchema.optional(),
    adminNote: optionalText(1500),
    note: optionalText(500)
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one order update")
});

export const submitPaymentReceiptSchema = z.object({
  body: z.object({
    publicId: z.string().trim().min(1).max(300),
    fileType: optionalText(120)
  }).strict()
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    status: z.enum(["Approved", "Rejected"]),
    notes: optionalText(1000)
  }).strict()
});

export const pharmacistOverrideSchema = z.object({
  body: z.object({
    overriddenRule: z.enum(["QuantityLimitExceeded", "PrescriptionValidationBypass", "ControlledSubstanceOverride"]),
    overrideReason: z.string().trim().min(5).max(1000),
    productId: objectIdSchema
  }).strict()
});

export const resolveOrderEditRequestSchema = z.object({
  body: z.object({
    status: z.enum(["Reviewed", "Rejected"]),
    adminNote: optionalText(1000)
  }).strict()
});
