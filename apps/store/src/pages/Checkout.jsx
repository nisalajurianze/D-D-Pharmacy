import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, uploadFile } from "../lib/api.js";
import { useCart } from "../context/CartContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import PharmacyIcon from "../components/PharmacyIcon.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";
import { getUploadPolicy, uploadValidationError } from "../lib/uploadPolicy.js";
import { formatCurrency } from "../lib/formatters.js";
import { Check, Copy, FileText } from "lucide-react";

function getBranchId(branch) {
  if (!branch) return "";
  return typeof branch === "string" ? branch : branch._id || branch.id || "";
}

export function Checkout() {
  const { items, clearCart, appliedCoupon, setAppliedCoupon } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [fulfillmentMethod, setFulfillmentMethod] = useState("Delivery");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");
  const [coupon, setCoupon] = useState(appliedCoupon ? appliedCoupon.code : "");
  const [couponError, setCouponError] = useState("");
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(null);
  const [settings, setSettings] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [step, setStep] = useState(1); // 1: Shipping, 2: Payment, 3: Confirm
  const [relatedItems, setRelatedItems] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(getBranchId(user?.selectedBranch));

  const [selectedArea, setSelectedArea] = useState("");
  const [customAddress, setCustomAddress] = useState("");
  const [deliverySlot, setDeliverySlot] = useState("Today 4 PM - 8 PM");

  useEffect(() => {
    api("/products?limit=2")
      .then((res) => {
        setRelatedItems(res?.docs || []);
      })
      .catch(() => {});
  }, []);
  const [loyaltyRedeemInput, setLoyaltyRedeemInput] = useState(0);
  const [loyaltyError, setLoyaltyError] = useState("");
  const [copiedField, setCopiedField] = useState("");
  const [prescriptions, setPrescriptions] = useState([]);
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const transferReference = useMemo(() => "PHARM-" + Math.floor(100000 + Math.random() * 900000), []);
  const hasControlledOrRx = useMemo(
    () => items.some((item) => item.isPrescriptionRequired || item.medicineClassification === "Controlled" || item.medicineClassification === "Prescription"),
    [items]
  );

  useEffect(() => {
    if (!user) {
      setPrescriptions([]);
      return;
    }
    api("/prescriptions?limit=50")
      .then((res) => {
        const list = (Array.isArray(res) ? res : res?.docs || []).filter(
          (rx) => !rx.linkedOrder && !["Completed", "Rejected/Closed"].includes(rx.status)
        );
        setPrescriptions(list);
      })
      .catch(() => setPrescriptions([]));
  }, [user]);

  function handleCopy(text, fieldName) {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedField(fieldName);
    showToast(`${fieldName} copied to clipboard`, "success");
    setTimeout(() => setCopiedField(""), 2000);
  }

  const defaultAddress = useMemo(() => {
    return user?.addresses?.find((addr) => addr.isDefault) || user?.addresses?.[0];
  }, [user]);

  const fullDefaultAddress = useMemo(() => {
    if (!defaultAddress) return "";
    return [
      defaultAddress.line1,
      defaultAddress.line2,
      defaultAddress.city,
      defaultAddress.area
    ]
      .filter(Boolean)
      .join(", ");
  }, [defaultAddress]);

  // Sync default address
  useEffect(() => {
    if (defaultAddress) {
      setSelectedArea(defaultAddress.area || "");
      setCustomAddress(fullDefaultAddress);
    }
  }, [defaultAddress, fullDefaultAddress]);

  useEffect(() => {
    api("/settings").then(setSettings).catch(() => setSettings(null));
  }, []);

  useEffect(() => {
    const userBranchId = getBranchId(user?.selectedBranch);
    api("/branches")
      .then((data) => {
        const activeBranches = Array.isArray(data) ? data : [];
        setBranches(activeBranches);
        if (userBranchId) {
          setSelectedBranch(userBranchId);
        } else {
          const preferred = activeBranches.find((branch) => branch.isDefault) || activeBranches[0];
          if (preferred?._id) setSelectedBranch(preferred._id);
        }
      })
      .catch(() => setBranches([]));
  }, [user?.selectedBranch]);

  useEffect(() => {
    const userBranchId = getBranchId(user?.selectedBranch);
    if (userBranchId) setSelectedBranch(userBranchId);
  }, [user?.selectedBranch]);

  async function handleApplyCoupon() {
    if (!coupon.trim()) return;
    setApplying(true);
    setCouponError("");
    try {
      const res = await api(`/orders/coupons/validate/${coupon.trim()}?subtotal=${subtotal}`);
      setAppliedCoupon(res);
    } catch (err) {
      setCouponError(err.message || "Invalid coupon");
      setAppliedCoupon(null);
    } finally {
      setApplying(false);
    }
  }

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items]);

  useEffect(() => {
    if (appliedCoupon && subtotal < (appliedCoupon.minimumOrderAmount || 0)) {
      setAppliedCoupon(null);
      setCouponError(`Coupon removed: subtotal is below ${formatCurrency(appliedCoupon.minimumOrderAmount)}`);
    }
  }, [subtotal, appliedCoupon]);

  const deliveryFee = useMemo(() => {
    if (fulfillmentMethod !== "Delivery" || !settings?.delivery) return 0;
    const sub = subtotal;
    if (settings.delivery.freeDeliveryAbove > 0 && sub >= settings.delivery.freeDeliveryAbove) {
      return 0;
    }
    const matchedArea = settings.delivery.areas?.find(
      (a) => a.name === selectedArea && a.active !== false
    );
    if (matchedArea) {
      return matchedArea.fee;
    }
    return settings.delivery.fixedDeliveryFee || 0;
  }, [fulfillmentMethod, settings, selectedArea, subtotal]);

  const discount = useMemo(() => {
    if (!appliedCoupon) return 0;
    return appliedCoupon.discountType === "percentage"
      ? Math.round(subtotal * (appliedCoupon.discountValue / 100))
      : appliedCoupon.discountValue;
  }, [appliedCoupon, subtotal]);

  const loyaltyDiscount = useMemo(() => {
    if (!settings?.loyalty?.enabled || !settings.loyalty.allowRedeemForDiscount) return 0;
    const rate = settings.loyalty.currencyPerPoint || 1;
    const minPoints = settings.loyalty.minimumRedeemPoints || 0;
    const maxUserPoints = user?.loyaltyPoints || 0;
    const pointsToRedeem = Math.min(loyaltyRedeemInput, maxUserPoints);

    if (pointsToRedeem < minPoints || pointsToRedeem <= 0) return 0;

    const discountVal = pointsToRedeem * rate;
    const remainingTotal = Math.max(subtotal + deliveryFee - discount, 0);
    return Math.min(discountVal, remainingTotal);
  }, [settings, user, loyaltyRedeemInput, subtotal, deliveryFee, discount]);

  const total = Math.max(subtotal + deliveryFee - discount - loyaltyDiscount, 0);
  const uploadPolicy = getUploadPolicy(settings);

  const deliveryEnabled = settings?.branch?.deliveryMethods?.deliveryEnabled !== false;
  const pickupEnabled = settings?.branch?.deliveryMethods?.storePickupEnabled !== false && settings?.delivery?.storePickupAvailable !== false;
  const paymentSettings = settings?.branch?.paymentMethods;
  const enabledPaymentMethods = [];
  if (paymentSettings?.bankTransferEnabled !== false) enabledPaymentMethods.push({ value: "Bank Transfer", label: "Bank Transfer" });
  if (user && paymentSettings?.paymentGatewayEnabled) enabledPaymentMethods.push({ value: "Payment Gateway", label: "Card Payment" });
  if (fulfillmentMethod === "Store Pickup" && paymentSettings?.storePickupPaymentEnabled !== false) {
    enabledPaymentMethods.push({ value: "Store Pickup", label: "Pay at Pickup" });
  }
  const enabledPaymentMethodKey = enabledPaymentMethods.map((method) => method.value).join("|");

  useEffect(() => {
    if (!settings) return;
    if (fulfillmentMethod === "Delivery" && !deliveryEnabled && pickupEnabled) setFulfillmentMethod("Store Pickup");
    if (fulfillmentMethod === "Store Pickup" && !pickupEnabled && deliveryEnabled) setFulfillmentMethod("Delivery");
  }, [settings, fulfillmentMethod, deliveryEnabled, pickupEnabled]);

  useEffect(() => {
    if (!enabledPaymentMethods.some((method) => method.value === paymentMethod)) {
      setPaymentMethod(enabledPaymentMethods[0]?.value || "");
    }
  }, [enabledPaymentMethodKey, paymentMethod]);

  useEffect(() => {
    if (receiptFile) {
      const url = URL.createObjectURL(receiptFile);
      setReceiptPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setReceiptPreview(null);
  }, [receiptFile]);

  async function handleReceiptUpload() {
    if (!receiptFile) return null;
    return await uploadFile(receiptFile, "payment_receipt", "private");
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    let receipt = null;
    if (user && paymentMethod === "Bank Transfer" && receiptFile) {
      const validationError = uploadValidationError(receiptFile, uploadPolicy, "bank receipt file");
      if (validationError) {
        showToast(validationError, "error");
        setSubmitting(false);
        return;
      }
      try {
        receipt = await handleReceiptUpload();
      } catch (err) {
        showToast("Failed to upload receipt file: " + (err.message || err), "error");
        setSubmitting(false);
        return;
      }
    }
    const activeCouponCode = typeof appliedCoupon === "string"
      ? appliedCoupon
      : appliedCoupon?.code || coupon.trim();
    const payload = {
      items: items.map((item) => ({ product: item._id, variantId: item.selectedVariant?._id, quantity: item.quantity })),
      fulfillmentMethod,
      paymentMethod,
      branch: selectedBranch || undefined,
      couponCode: activeCouponCode || undefined,
      customerNotes: message,
      loyaltyPointsRedeemed: Math.max(0, Math.floor(Number(loyaltyRedeemInput) || 0)),
      prescriptionRequest: selectedPrescriptionId || undefined,
      delivery: {
        address: form.get("address"),
        area: selectedArea,
        notes: form.get("deliveryNotes"),
        preferredSlot: deliverySlot,
        etaText: deliverySlot,
        deliveryFee
      },
      pickup: {
        personName: form.get("pickupName"),
        phone: form.get("phone"),
        preferredAt: form.get("pickupAt"),
        instructions: form.get("pickupInstructions")
      },
    };
    try {
      const endpoint = user ? "/orders/checkout" : "/orders/guest-checkout";
      const order = await api(endpoint, {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          ...(user ? {} : { turnstileToken }),
          customerName: form.get("name"),
          customerEmail: form.get("email"),
          customerPhone: form.get("phone")
        })
      });
      let receiptNotice = null;
      if (user && receipt?.publicId) {
        try {
          await api(`/orders/${order._id}/payment-receipt`, {
            method: "PATCH",
            body: JSON.stringify({ publicId: receipt.publicId, fileType: receipt.format })
          });
          receiptNotice = "Bank receipt submitted for pharmacy review.";
        } catch (err) {
          receiptNotice = err.message || "Order created, but the receipt could not be attached. Upload it from the order details page.";
        }
      }
      let paymentSession = null;
      if (user && paymentMethod === "Payment Gateway") {
        try {
          paymentSession = await api(`/orders/${order._id}/payment-session`, { method: "POST" });
        } catch (err) {
          paymentSession = {
            status: "session_failed",
            message: err.message || "Order was created, but hosted checkout could not be started. Pharmacy staff can still review the order."
          };
        }
      } else if (!user && paymentMethod === "Payment Gateway") {
        paymentSession = {
          status: "guest_gateway_pending",
          message: "Guest order created. Store staff will confirm payment details, or create an account to use hosted card checkout."
        };
      }
      setSubmitted({ ...order, paymentSession, receiptNotice });
      clearCart();
      setStep(3); // Move to confirmation step
    } catch (err) {
      if (!user) setTurnstileReset((v) => v + 1);
      showToast(err.message || "Failed to create order", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted && step === 3) {
    return (
      <section className="page section-shell">
        <div className="checkout-steps">
          <div className="step completed">1</div>
          <div className="step completed">2</div>
          <div className="step active">3</div>
        </div>
        <div className="success-panel">
          <span className="eyebrow">Order Created</span>
          <h1>{submitted.orderNumber}</h1>
          <p>Prescription products, bank receipts, and payment verification require admin/pharmacist review before paid bills are available.</p>
          {!user && <p>Save this order number with your email so you can use order lookup later.</p>}
          {submitted.receiptNotice && <div className="safe-note">{submitted.receiptNotice}</div>}
          {submitted.paymentSession && (
            <div className="gateway-session-card">
              <strong>Card payment</strong>
              <span>{submitted.paymentSession.message || "Hosted checkout session prepared."}</span>
              {submitted.paymentSession.checkoutUrl && (
                <a className="button primary" href={submitted.paymentSession.checkoutUrl} target="_blank" rel="noreferrer">
                  Open Hosted Checkout
                </a>
              )}
            </div>
          )}
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}>
            {user ? (
              <Link className="button primary" to={`/orders/${submitted._id}`}>Track Order &amp; Receipt</Link>
            ) : (
              <Link className="button primary" to="/orders/lookup">Track Guest Order</Link>
            )}
            <Link className="button ghost" to="/shop">Continue Shopping</Link>
          </div>
        </div>
      </section>
    );
  }

  if (!items.length) {
    return (
      <section className="page section-shell">
        <div className="page-header"><span className="eyebrow">Checkout</span><h1>Delivery or store pickup</h1></div>
        <EmptyState
          title="Your Pharmacy Cart is Empty"
          description="Add medicines or wellness essentials before checking out."
          buttonText="Browse Shop"
          buttonLink="/shop"
          illustrationType="cart"
        />
      </section>
    );
  }

  return (
    <section className="page section-shell">
      {step < 3 && (
        <div className="checkout-steps">
          <div className={`step ${step >= 1 ? 'completed' : ''}`}>1</div>
          <div className={`step ${step >= 2 ? 'completed' : ''}`}>2</div>
          <div className={`step ${step === 3 ? 'active' : ''}`}>3</div>
          <div className="step-labels">
            <span>Shipping</span>
            <span>Payment</span>
            <span>Confirm</span>
          </div>
        </div>
      )}
      <div className="page-header"><span className="eyebrow">Checkout</span><h1>Delivery or store pickup</h1></div>
      <form className="checkout-layout" onSubmit={submit}>
        <div className="form-card">
          <div className="checkout-step-block">
            <div className="checkout-step-block-header">
              <span className="checkout-badge-num">1</span>
              <div>
                <h3>Fulfillment &amp; Contact Details</h3>
                <p>Choose delivery or pickup and provide your contact information.</p>
              </div>
            </div>

            <div className="segmented">
              {deliveryEnabled && <button type="button" className={fulfillmentMethod === "Delivery" ? "active" : ""} onClick={() => setFulfillmentMethod("Delivery")}><PharmacyIcon name="truck" size={17} /> Delivery</button>}
              {pickupEnabled && <button type="button" className={fulfillmentMethod === "Store Pickup" ? "active" : ""} onClick={() => setFulfillmentMethod("Store Pickup")}><PharmacyIcon name="store" size={17} /> Pickup</button>}
            </div>

            <div className="form-grid">
              <label>Name<input name="name" required placeholder="Customer name" defaultValue={user?.name || ""} /></label>
              {!user && <label>Email<input name="email" required type="email" placeholder="Email for order lookup" /></label>}
              <label>Phone<input name="phone" required placeholder="Phone number" defaultValue={user?.phone || ""} /></label>
              {branches.length > 0 && (
                <label className="wide" style={{ gridColumn: "span 2" }}>
                  Preferred pharmacy branch
                  <select value={selectedBranch} onChange={(event) => setSelectedBranch(event.target.value)} required>
                    {branches.map((branch) => (
                      <option key={branch._id} value={branch._id}>
                        {branch.name}{branch.address ? ` - ${branch.address}` : ""}{branch.isDefault ? " (Default)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {fulfillmentMethod === "Delivery" ? (
                <>
                  {user?.addresses && user.addresses.length > 0 && (
                    <div className="saved-addresses-picker wide" style={{ gridColumn: "span 2", marginBottom: "12px" }}>
                      <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--muted)", display: "block", marginBottom: "8px" }}>Saved Addresses</span>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {user.addresses.map((addr) => {
                          const fullText = [addr.line1, addr.line2, addr.city, addr.area].filter(Boolean).join(", ");
                          return (
                            <button
                              key={addr._id}
                              type="button"
                              className={`chip ${customAddress === fullText ? "" : "outlined"}`}
                              onClick={() => {
                                setCustomAddress(fullText);
                                setSelectedArea(addr.area || "");
                              }}
                            >
                              {addr.label || "Address"} ({addr.city})
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className={`chip ${user.addresses.every(addr => {
                            const fullText = [addr.line1, addr.line2, addr.city, addr.area].filter(Boolean).join(", ");
                            return customAddress !== fullText;
                          }) ? "" : "outlined"}`}
                          onClick={() => {
                            setCustomAddress("");
                            setSelectedArea("");
                          }}
                        >
                          New Address
                        </button>
                      </div>
                    </div>
                  )}
                  <label className="wide" style={{ gridColumn: "span 2" }}>
                    Delivery Area
                    <select
                      value={selectedArea}
                      onChange={(e) => setSelectedArea(e.target.value)}
                      required
                      style={{ marginTop: "4px", width: "100%" }}
                    >
                      <option value="">Select your area...</option>
                      {settings?.delivery?.areas
                        ?.filter((a) => a.active !== false)
                        ?.map((a) => (
                          <option key={a._id || a.name} value={a.name}>
                            {a.name} ({formatCurrency(a.fee)})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="wide" style={{ gridColumn: "span 2" }}>
                    Delivery address
                    <textarea
                      name="address"
                      required
                      placeholder="Street address, building, apartment..."
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                    />
                  </label>
                  <label className="wide" style={{ gridColumn: "span 2" }}>
                    Delivery time slot
                    <select value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)}>
                      <option>Today 4 PM - 8 PM</option>
                      <option>Tomorrow 9 AM - 1 PM</option>
                      <option>Tomorrow 2 PM - 6 PM</option>
                      <option>Store team call me first</option>
                    </select>
                  </label>
                  <label className="wide" style={{ gridColumn: "span 2" }}>
                    Delivery notes
                    <textarea name="deliveryNotes" placeholder="Apartment, gate code, preferred timing notes..." />
                  </label>
                </>
              ) : (
                <>
                  <label>Pickup person<input name="pickupName" placeholder="Pickup person name" defaultValue={user?.name || ""} /></label>
                  <label>Preferred pickup time<input name="pickupAt" type="datetime-local" /></label>
                  <label className="wide">Pickup instructions<textarea name="pickupInstructions" placeholder="Any pickup notes" /></label>
                </>
              )}
            </div>
          </div>

          <div className="checkout-step-block">
            <div className="checkout-step-block-header">
              <span className="checkout-badge-num">2</span>
              <div>
                <h3>Payment Method</h3>
                <p>Select your preferred payment channel.</p>
              </div>
            </div>

            <div className="segmented">
              {enabledPaymentMethods.map((method) => (
                <button key={method.value} type="button" className={paymentMethod === method.value ? "active" : ""} onClick={() => setPaymentMethod(method.value)}>
                  {method.value === "Bank Transfer" && <PharmacyIcon name="upload" size={17} />}
                  {method.value === "Payment Gateway" && <PharmacyIcon name="credit-card" size={17} />}
                  {method.value === "Store Pickup" && <PharmacyIcon name="store" size={17} />}
                  {method.label}
                </button>
              ))}
            </div>

            {enabledPaymentMethods.length === 0 && <div className="safe-note">No checkout payment method is currently available. Contact the pharmacy team for assistance.</div>}
            {paymentMethod === "Bank Transfer" && (
              <div className="bank-transfer-panel">
                {settings?.branch?.paymentMethods?.bankDetails && (
                  <div className="payment-slip">
                    <div className="payment-slip-header">
                      <h3>Bank Transfer Details</h3>
                    </div>
                    <div className="payment-slip-body">
                      <p><strong>Bank Name:</strong> {settings.branch.paymentMethods.bankDetails.bankName}</p>
                      <p><strong>Account Name:</strong> {settings.branch.paymentMethods.bankDetails.accountName}</p>
                      <p className="copyable-line">
                        <strong>Account Number:</strong> {settings.branch.paymentMethods.bankDetails.accountNumber}
                        <button
                          type="button"
                          className="copy-chip-btn"
                          onClick={() => handleCopy(settings.branch.paymentMethods.bankDetails.accountNumber, "Account Number")}
                        >
                          {copiedField === "Account Number" ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedField === "Account Number" ? "Copied" : "Copy"}</span>
                        </button>
                      </p>
                      <p><strong>Branch:</strong> {settings.branch.paymentMethods.bankDetails.branch}</p>
                      <p><strong>Amount to Pay:</strong> {formatCurrency(total)}</p>
                      <p className="copyable-line">
                        <strong>Reference:</strong> {transferReference}
                        <button
                          type="button"
                          className="copy-chip-btn"
                          onClick={() => handleCopy(transferReference, "Reference")}
                        >
                          {copiedField === "Reference" ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedField === "Reference" ? "Copied" : "Copy"}</span>
                        </button>
                      </p>
                    </div>
                  </div>
                )}
                {user ? (
                  <div className="receipt-upload-area">
                    <label className="file-label">
                      <PharmacyIcon name="upload" size={17} /> Upload receipt
                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} />
                    </label>
                    {receiptFile?.type === "application/pdf" ? (
                      <div className="safe-note" style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px" }}>
                        <FileText size={16} /> PDF ready: {receiptFile.name}
                      </div>
                    ) : (
                      receiptPreview && <img src={receiptPreview} alt="Receipt preview" className="receipt-preview" />
                    )}
                  </div>
                ) : (
                  <div className="safe-note">
                    Place your guest order first. The pharmacy team will contact you to verify the bank transfer.
                  </div>
                )}
              </div>
            )}
            {paymentMethod === "Payment Gateway" && <div className="safe-note">Hosted checkout only. Raw card/debit details are never stored in this platform.</div>}
          </div>

          <div className="checkout-step-block">
            <div className="checkout-step-block-header">
              <span className="checkout-badge-num">3</span>
              <div>
                <h3>Special Instructions &amp; Verification</h3>
                <p>Attach a prescription if your order includes Rx or Controlled medicines.</p>
              </div>
            </div>
            {hasControlledOrRx && (
              <div className="form-group" style={{ marginBottom: "14px" }}>
                <label>
                  Link Uploaded Prescription {items.some((i) => i.medicineClassification === "Controlled") ? "(Required for Controlled medicine)" : "(Optional)"}
                  {user ? (
                    <select
                      value={selectedPrescriptionId}
                      onChange={(e) => setSelectedPrescriptionId(e.target.value)}
                      required={items.some((i) => i.medicineClassification === "Controlled")}
                    >
                      <option value="">Select an active prescription request...</option>
                      {prescriptions.map((rx) => (
                        <option key={rx._id} value={rx._id}>
                          {rx.prescriptionReference || rx.customerName || "Prescription"} ({rx.status})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={selectedPrescriptionId}
                      onChange={(e) => setSelectedPrescriptionId(e.target.value)}
                      placeholder="Paste prescription request ID (if required)"
                      required={items.some((i) => i.medicineClassification === "Controlled")}
                    />
                  )}
                </label>
                {user && prescriptions.length === 0 && (
                  <p className="text-muted" style={{ fontSize: "0.82rem", marginTop: "6px" }}>
                    No active prescription requests found. <Link to="/prescription" style={{ color: "var(--accent)", fontWeight: 700 }}>Upload a prescription first ↗</Link>
                  </p>
                )}
              </div>
            )}
            <label className="wide">
              Message for Pharmacy Team
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Allergies, delivery instructions, or notes for pharmacist review..."
              />
            </label>
            {!user && (
              <div style={{ marginTop: "14px" }}>
                <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileReset} compact />
              </div>
            )}
          </div>
        </div>

        <aside className="summary-panel">
          <h2>Order Summary</h2>
          {items.map((item) => (
            <span key={`${item._id}:${item.selectedVariant?._id || "base"}`}>
              {item.name}{item.selectedVariant?.label ? ` (${item.selectedVariant.label})` : ""} x {item.quantity}
              <b>{formatCurrency(item.price * item.quantity)}</b>
            </span>
          ))}
          {relatedItems.length > 0 && (
            <>
              <h3 style={{ marginTop: "12px", fontSize: "0.9rem", color: "var(--muted)" }}>You may also like</h3>
              {relatedItems.slice(0, 2).map((product) => (
                <span key={product._id} style={{ fontSize: "0.85rem" }}>{product.name}<b>{formatCurrency(product.price)}</b></span>
              ))}
            </>
          )}
          <div className="coupon-group" style={{ marginBottom: "12px" }}>
            <label>Coupon
              <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                <input 
                  value={coupon} 
                  onChange={(e) => setCoupon(e.target.value)} 
                  placeholder="Enter coupon code" 
                  style={{ marginTop: 0, flex: 1 }}
                />
                <button 
                  type="button" 
                  className="button ghost" 
                  onClick={handleApplyCoupon}
                  disabled={applying || !coupon.trim()}
                  style={{ padding: "0 16px", height: "44px" }}
                >
                  {applying ? "..." : "Apply"}
                </button>
              </div>
            </label>
            {couponError && <p style={{ color: "var(--red)", fontSize: "0.8rem", margin: "4px 0 0 0" }}>{couponError}</p>}
            {appliedCoupon && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "6px" }}>
                <p style={{ color: "var(--green)", fontSize: "0.8rem", margin: 0 }}>Coupon {appliedCoupon.code || appliedCoupon} applied!</p>
                <button type="button" className="button ghost small" onClick={() => { setAppliedCoupon(null); setCoupon(""); setCouponError(""); }}>Remove</button>
              </div>
            )}
          </div>

          {settings?.loyalty?.enabled && user && (
            <div className="loyalty-group" style={{ marginBottom: "16px", background: "var(--bg-2)", padding: "12px", borderRadius: "8px" }}>
              <h4 style={{ margin: "0 0 8px 0", fontSize: "0.9rem" }}>Loyalty Points</h4>
              <p style={{ margin: "0 0 8px 0", fontSize: "0.85rem", color: "var(--muted)" }}>
                You have <strong>{user.loyaltyPoints || 0}</strong> points.
                {settings.loyalty.minimumRedeemPoints > 0 && ` Min redemption: ${settings.loyalty.minimumRedeemPoints} points.`}
              </p>
              {settings.loyalty.allowRedeemForDiscount && (
                <>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <input
                      type="number"
                      min="0"
                      max={user.loyaltyPoints || 0}
                      value={loyaltyRedeemInput || ""}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        const val = Number.isFinite(raw) ? Math.max(0, raw) : 0;
                        setLoyaltyRedeemInput(Math.min(val, user.loyaltyPoints || 0));
                        if (val > 0 && val < (settings.loyalty.minimumRedeemPoints || 0)) {
                          setLoyaltyError(`Minimum redemption is ${settings.loyalty.minimumRedeemPoints} points.`);
                        } else {
                          setLoyaltyError("");
                        }
                      }}
                      placeholder="Points to redeem"
                      style={{ marginTop: 0, flex: 1, height: "38px" }}
                    />
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => {
                        setLoyaltyRedeemInput(user.loyaltyPoints || 0);
                        if ((user.loyaltyPoints || 0) < (settings.loyalty.minimumRedeemPoints || 0)) {
                          setLoyaltyError(`Minimum redemption is ${settings.loyalty.minimumRedeemPoints} points.`);
                        } else {
                          setLoyaltyError("");
                        }
                      }}
                      style={{ height: "38px" }}
                    >
                      Max
                    </button>
                  </div>
                  {loyaltyError && <p style={{ color: "var(--red)", fontSize: "0.8rem", margin: "4px 0 0 0" }}>{loyaltyError}</p>}
                  {loyaltyDiscount > 0 && <p style={{ color: "var(--green)", fontSize: "0.8rem", margin: "4px 0 0 0" }}>Loyalty discount of {formatCurrency(loyaltyDiscount)} applied!</p>}
                </>
              )}
            </div>
          )}

          <span>Subtotal <b>{formatCurrency(subtotal)}</b></span>
          <span>Discount <b>- {formatCurrency(discount)}</b></span>
          {loyaltyDiscount > 0 && <span>Loyalty Discount <b>- {formatCurrency(loyaltyDiscount)}</b></span>}
          <span>Delivery fee <b>{formatCurrency(deliveryFee)}</b></span>
          <span className="total-line">Total <b>{formatCurrency(total)}</b></span>
          <button className="button primary full" disabled={!items.length || submitting || enabledPaymentMethods.length === 0}>
            {submitting ? "Placing Order..." : "Place Order"}
          </button>
        </aside>
      </form>
    </section>
  );
}
