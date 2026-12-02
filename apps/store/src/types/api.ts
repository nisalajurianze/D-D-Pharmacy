export interface UserDTO {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: "Customer" | "Pharmacist" | "Admin";
  loyaltyPoints: number;
  emailVerifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemDTO {
  product: string;
  variantId?: string;
  variantLabel?: string;
  variantSku?: string;
  name: string;
  image?: string;
  quantity: number;
  price: number;
  discount: number;
  requiresPrescription: boolean;
}

export interface OrderDTO {
  _id: string;
  orderNumber: string;
  customer?: string;
  customerSnapshot: {
    name: string;
    email: string;
    phone?: string;
  };
  branch: string;
  fulfillmentMethod: "Delivery" | "Store Pickup";
  delivery?: {
    address: string;
    area: string;
    deliveryFee: number;
    notes?: string;
  };
  pickup?: {
    pickupDate: string;
    pickupTime: string;
  };
  items: OrderItemDTO[];
  status: "Pending" | "Under Review" | "Processing" | "Ready for Pickup" | "Out for Delivery" | "Completed" | "Cancelled";
  paymentMethod: "Bank Transfer" | "Payment Gateway" | "Cash" | "Store Pickup";
  paymentStatus: "Pending" | "Paid" | "Failed" | "Refunded";
  subtotal: number;
  deliveryFee: number;
  discountTotal: number;
  loyaltyPointsRedeemed: number;
  loyaltyPointsDiscount: number;
  total: number;
  prescriptionRequest?: string;
  pharmacistOverrideLogged?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CheckoutPayload {
  fulfillmentMethod: "Delivery" | "Store Pickup";
  branch?: string;
  delivery?: {
    address: string;
    area: string;
    notes?: string;
  };
  pickup?: {
    pickupDate: string;
    pickupTime: string;
  };
  items: Array<{
    product: string;
    variantId?: string;
    quantity: number;
  }>;
  couponCode?: string;
  loyaltyPointsRedeemed?: number;
  paymentMethod: "Bank Transfer" | "Payment Gateway" | "Store Pickup";
  prescriptionRequest?: string;
}

export interface PharmacistOverridePayload {
  overriddenRule: "QuantityLimitExceeded" | "PrescriptionValidationBypass" | "ControlledSubstanceOverride";
  overrideReason: string;
  productId: string;
}

export interface SettingsDTO {
  openingHours?: Array<{
    day: string;
    open: string;
    close: string;
    closed: boolean;
  }>;
  deliveryAreas?: Array<{
    name: string;
    fee: number;
    active: boolean;
  }>;
  uploadPolicy?: {
    maxFileSizeBytes: number;
    allowedMimeTypes: string[];
  };
}
