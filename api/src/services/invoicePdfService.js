import PDFDocument from "pdfkit";
import { buildVerifiedInvoice } from "./invoiceService.js";

/**
 * Generates a premium PDF invoice and pipes it directly to the response.
 * @param {Object} order - Mongoose Order document
 * @param {Object} res - Express response stream
 */
export async function generateInvoicePdf(order, res) {
  const data = await buildVerifiedInvoice(order);

  // Set response headers for direct PDF download
  res.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename=Invoice-${data.orderNumber}.pdf`
  });

  const doc = new PDFDocument({ size: "A4", margin: 40 });
  doc.pipe(res);

  // Colors
  const darkBlue = "#0E192B";
  const gold = "#D7AA1D";
  const textMuted = "#4B5563";
  const lightGray = "#F3F4F6";
  const borderGray = "#E5E7EB";

  // --- Header section ---
  // Brand Logo/Name
  doc.fillColor(gold).font("Helvetica-Bold").fontSize(20).text("+ ", { continued: true });
  doc.fillColor(darkBlue).text(data.pharmacy.storeName);
  
  doc.font("Helvetica").fontSize(9).fillColor(textMuted);
  doc.text(`${data.pharmacy.storeName}, ${data.pharmacy.branchName}`);
  if (data.pharmacy.address) doc.text(data.pharmacy.address);
  const contactLine = [data.pharmacy.phone, data.pharmacy.email].filter(Boolean).join(" | ");
  if (contactLine) doc.text(contactLine);

  // Title & Order No (Right aligned, y = 40)
  doc.fillColor(darkBlue).font("Helvetica-Bold").fontSize(18).text("INVOICE / RECEIPT", 350, 40, { align: "right" });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(gold).text(`No: ${data.orderNumber}`, { align: "right" });
  
  const formattedDate = new Date(data.orderDate).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  doc.font("Helvetica").fontSize(9).fillColor(textMuted).text(`Date: ${formattedDate}`, { align: "right" });
  doc.text(`Payment Status: `, { align: "right", continued: true });
  doc.fillColor("#10B981").font("Helvetica-Bold").text("PAID / VERIFIED", { align: "right" });

  // Divider
  doc.moveTo(40, 105).lineTo(555, 105).strokeColor(gold).lineWidth(1.5).stroke();

  // --- Customer & Fulfillment details (y = 120) ---
  const billingY = 120;
  
  // Left: Customer details
  doc.fillColor(darkBlue).font("Helvetica-Bold").fontSize(10).text("BILL TO (CUSTOMER):", 40, billingY);
  doc.font("Helvetica").fontSize(9).fillColor(textMuted);
  doc.text(`Name: ${data.customer?.name || "N/A"}`);
  doc.text(`Phone: ${data.customer?.phone || "N/A"}`);
  doc.text(`Email: ${data.customer?.email || "N/A"}`);

  // Right: Fulfillment details
  doc.fillColor(darkBlue).font("Helvetica-Bold").fontSize(10).text("FULFILLMENT & PAYMENT:", 300, billingY);
  doc.font("Helvetica").fontSize(9).fillColor(textMuted);
  doc.text(`Method: ${data.fulfillmentMethod}`);
  doc.text(`Payment Method: ${data.payment?.method || "N/A"}`);
  
  if (data.fulfillmentMethod === "Delivery") {
    const deliveryArea = data.delivery?.area ? `${data.delivery.area}, ` : "";
    const deliveryCity = data.delivery?.city ? data.delivery.city : "";
    doc.text(`Delivery Area: ${deliveryArea}${deliveryCity}`);
    doc.text(`Address: ${data.delivery?.address || "N/A"}`);
  } else {
    const pickupName = data.pickup?.personName ? `${data.pickup.personName}` : "N/A";
    const pickupTime = data.pickup?.preferredAt
      ? new Date(data.pickup.preferredAt).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        })
      : "As soon as ready";
    doc.text(`Pickup Person: ${pickupName}`);
    doc.text(`Preferred Time: ${pickupTime}`);
  }

  // Divider
  doc.moveTo(40, 185).lineTo(555, 185).strokeColor(borderGray).lineWidth(1).stroke();

  // --- Items Table (y = 200) ---
  let itemY = 200;

  // Table Header
  doc.rect(40, itemY, 515, 20).fill(lightGray);
  doc.fillColor(darkBlue).font("Helvetica-Bold").fontSize(8.5);
  doc.text("ITEM DESCRIPTION", 45, itemY + 6, { width: 250 });
  doc.text("UNIT PRICE", 300, itemY + 6, { width: 80, align: "right" });
  doc.text("QTY", 390, itemY + 6, { width: 50, align: "center" });
  doc.text("TOTAL (Rs.)", 450, itemY + 6, { width: 100, align: "right" });

  itemY += 20;

  // Table Rows
  doc.font("Helvetica").fontSize(9).fillColor(textMuted);
  
  data.items.forEach((item, index) => {
    // Draw row bottom border
    doc.moveTo(40, itemY + 22).lineTo(555, itemY + 22).strokeColor(borderGray).lineWidth(0.5).stroke();

    doc.fillColor(darkBlue).font("Helvetica-Bold").text(item.name, 45, itemY + 6, { width: 250 });
    doc.font("Helvetica").fillColor(textMuted);
    
    doc.text(`Rs. ${Number(item.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 300, itemY + 6, { width: 80, align: "right" });
    doc.text(String(item.quantity), 390, itemY + 6, { width: 50, align: "center" });
    
    const rowTotal = item.price * item.quantity;
    doc.text(`Rs. ${rowTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 450, itemY + 6, { width: 100, align: "right" });
    
    itemY += 22;
  });

  // --- Summary & QR Code ---
  itemY += 15;

  // Embed QR Code
  if (data.qrDataUrl) {
    try {
      const qrImageBuffer = Buffer.from(data.qrDataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
      doc.image(qrImageBuffer, 40, itemY, { width: 90 });
      doc.fontSize(7.5).fillColor(textMuted).font("Helvetica-Oblique");
      doc.text("Scan QR code to verify", 40, itemY + 95, { width: 100, align: "left" });
      doc.text("this invoice online.", 40, itemY + 104, { width: 100, align: "left" });
    } catch (err) {
      console.error("[Invoice PDF] Failed to embed QR code in PDF:", err.message);
    }
  }

  // Right Side Summary Details (aligned to 300)
  const summaryX = 300;
  const valX = 450;
  let summaryY = itemY;

  const drawSummaryRow = (label, value, isBold = false, isHighlight = false) => {
    doc.font(isBold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
    doc.fillColor(isHighlight ? gold : darkBlue);
    doc.text(label, summaryX, summaryY, { width: 140, align: "right" });
    doc.text(value, valX, summaryY, { width: 100, align: "right" });
    summaryY += 16;
  };

  drawSummaryRow("Subtotal:", `Rs. ${Number(data.subtotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  
  if (data.discountTotal > 0) {
    drawSummaryRow("Coupon Discount:", `- Rs. ${Number(data.discountTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }

  if (order.loyaltyPointsDiscount > 0) {
    drawSummaryRow("Loyalty Discount:", `- Rs. ${Number(order.loyaltyPointsDiscount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }

  drawSummaryRow("Delivery Fee:", `Rs. ${Number(data.deliveryFee).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  
  doc.moveTo(350, summaryY + 2).lineTo(555, summaryY + 2).strokeColor(borderGray).lineWidth(1).stroke();
  summaryY += 8;

  drawSummaryRow(
    "Grand Total:",
    `Rs. ${Number(data.total).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    true,
    true
  );

  // Loyalty rewards section (if earned)
  if (order.loyaltyPointsEarned > 0) {
    summaryY += 4;
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#10B981");
    doc.text(`Loyalty Points Earned: +${order.loyaltyPointsEarned} pts`, summaryX, summaryY, { width: 250, align: "right" });
  }

  // --- Page Footer ---
  const footerText = "Thank you for choosing Premium Pharmacy. For medical queries, consult a pharmacist/admin review queue. No automatic medical advice is given.";
  doc.fontSize(8).fillColor(textMuted).font("Helvetica-Oblique");
  doc.text(footerText, 40, 750, { width: 515, align: "center" });

  doc.end();
}
