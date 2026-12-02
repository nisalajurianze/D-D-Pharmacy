import { connectDatabase } from "../config/db.js";
import { AdvertisingPost } from "../models/AdvertisingPost.js";
import { BranchSetting, DeliverySetting, LoyaltySetting, UploadPolicy } from "../models/Settings.js";
import { Category } from "../models/Category.js";
import { CannedResponse } from "../models/CannedResponse.js";
import { ContentBlock } from "../models/ContentBlock.js";
import { Coupon } from "../models/Coupon.js";
import { Faq } from "../models/Faq.js";
import { HealthTip } from "../models/HealthTip.js";
import { NotificationTemplate } from "../models/NotificationTemplate.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { Role } from "../models/Role.js";
import { Supplier } from "../models/Supplier.js";
import { User } from "../models/User.js";
import { ROLE_PERMISSIONS } from "../constants/permissions.js";

const image = (_id, alt) => ({
  url: "/placeholder.jpg",
  alt
});

async function seed() {
  await connectDatabase();

  await Promise.all([
    User.deleteMany({ email: /@pharmacy\.test$/ }),
    Category.deleteMany({ slug: /^demo-/ }),
    Supplier.deleteMany({ email: /@supplier\.test$/ }),
    Product.deleteMany({ sku: /^DEMO-/ }),
    ContentBlock.deleteMany({ key: /^demo-/ }),
    AdvertisingPost.deleteMany({ title: /^Demo / }),
    HealthTip.deleteMany({ slug: /^demo-/ }),
    Faq.deleteMany({ category: "Demo" }),
    Coupon.deleteMany({ code: /^DEMO/ }),
    CannedResponse.deleteMany({ title: /^Demo / }),
    Order.deleteMany({ orderNumber: /^RX-DEMO/ }),
    NotificationTemplate.deleteMany({ key: /^demo_/ }),
    Role.deleteMany({ name: { $in: ["Super Admin", "Admin", "Pharmacist / Staff", "Customer"] } })
  ]);

  const [admin, pharmacist, customer] = await User.create([
    { name: "Demo Super Admin", email: "admin@pharmacy.test", phone: "+94770000001", password: "Admin@12345", role: "Super Admin", referralCode: "ADMINDEMO", emailVerifiedAt: new Date() },
    { name: "Demo Pharmacist", email: "pharmacist@pharmacy.test", phone: "+94770000002", password: "Staff@12345", role: "Pharmacist / Staff", emailVerifiedAt: new Date() },
    {
      name: "Demo Customer",
      email: "customer@pharmacy.test",
      phone: "+94770000003",
      password: "Customer@12345",
      role: "Customer",
      referralCode: "CUSTOMERDEMO",
      emailVerifiedAt: new Date(),
      addresses: [
        {
          label: "Home",
          recipientName: "Demo Customer",
          phone: "+94770000003",
          line1: "12 Wellness Road",
          city: "Colombo",
          area: "Nugegoda",
          isDefault: true
        }
      ],
      loyaltyPoints: 120
    }
  ]);

  await Role.create(
    Object.entries(ROLE_PERMISSIONS).map(([name, permissions]) => ({
      name,
      description: `${name} permissions`,
      permissions,
      systemRole: true,
      status: "Active",
      updatedBy: admin._id
    }))
  );

  const categories = await Category.create([
    { name: "Demo Wellness Essentials", slug: "demo-wellness-essentials", section: "Wellness Essentials", status: "Active", displayOrder: 1, image: image("photo-1584308666744-24d5c474f2ae", "Wellness products") },
    { name: "Demo Baby Care", slug: "demo-baby-care", section: "Baby Care", status: "Active", displayOrder: 2, image: image("photo-1515488042361-ee00e0ddd4e4", "Baby care products") },
    { name: "Demo Personal Care", slug: "demo-personal-care", section: "Personal Care", status: "Active", displayOrder: 3, image: image("photo-1556228724-4b3c9173bb6c", "Personal care products") },
    { name: "Demo First Aid", slug: "demo-first-aid", section: "First Aid", status: "Active", displayOrder: 4, image: image("photo-1603398938378-e54eab446dde", "First aid kit") }
  ]);

  const supplier = await Supplier.create({
    name: "Demo MedSupply Lanka",
    contactPerson: "N. Perera",
    phone: "+94112223344",
    email: "demo@supplier.test",
    address: "Colombo",
    status: "Active",
    notes: "Demo supplier used for seed data."
  });

  const products = await Product.create([
    product("Vitamin C 1000mg", "demo-vitamin-c-1000mg", "DEMO-VIT-C", categories[0], supplier, 2450, 2890, "12% OFF", "photo-1584308666744-24d5c474f2ae", true, true),
    product("Digital Thermometer", "demo-digital-thermometer", "DEMO-THERMO", categories[3], supplier, 1650, 1950, "Clinic Pick", "photo-1585435557343-3b092031a831", true, false),
    product("Baby Gentle Wash", "demo-baby-gentle-wash", "DEMO-BABY-WASH", categories[1], supplier, 1850, 2100, "Soft Care", "photo-1515488042361-ee00e0ddd4e4", false, true),
    product("Hydrating Hand Cream", "demo-hydrating-hand-cream", "DEMO-HAND-CREAM", categories[2], supplier, 1320, 1590, "New", "photo-1556228724-4b3c9173bb6c", false, false),
    product("First Aid Dressing Pack", "demo-first-aid-dressing-pack", "DEMO-DRESSING", categories[3], supplier, 980, 1180, "Save", "photo-1603398938378-e54eab446dde", true, true),
    product("Electrolyte Sachets", "demo-electrolyte-sachets", "DEMO-ELECTRO", categories[0], supplier, 750, 900, "Popular", "photo-1576602976047-174e57a47881", true, false)
  ]);
  products[0].frequentlyBoughtTogether = [products[1]._id, products[5]._id];
  products[4].frequentlyBoughtTogether = [products[1]._id];
  await Promise.all([products[0].save(), products[4].save()]);

  await ContentBlock.create([
    {
      key: "demo-home-hero",
      type: "home_hero",
      title: "Premium care, reviewed by pharmacists",
      subtitle: "Shop trusted essentials, upload prescriptions securely, and choose delivery or store pickup.",
      image: image("photo-1576091160550-2173dba999ef", "Pharmacist consultation"),
      foregroundProduct: products[0]._id,
      foregroundImage: products[0].images[0],
      foregroundLink: `/products/${products[0].slug}`,
      cta: { text: "Upload Prescription", link: "/prescription" },
      status: "Active",
      displayOrder: 1,
      updatedBy: admin._id
    },
    {
      key: "demo-announcement",
      type: "announcement",
      title: "Same-day support available",
      subtitle: "Prescription requests are reviewed by the pharmacy team before confirmation.",
      status: "Active",
      displayOrder: 1
    },
    {
      key: "demo-footer",
      type: "footer",
      title: "Premium Pharmacy",
      body: "Secure prescription upload, pharmacist review, fast support, and delivery/store pickup options.",
      data: {
        quickLinks: ["Products", "Prescription Upload", "Health Tips", "Contact"],
        socialLinks: ["Facebook", "Instagram", "WhatsApp", "LinkedIn"]
      },
      status: "Active"
    }
  ]);

  await AdvertisingPost.create([
    {
      title: "Demo Winter Wellness Bundle",
      subtitle: "Curated essentials for daily immune support.",
      image: image("photo-1576602976047-174e57a47881", "Wellness bundle"),
      ctaText: "Shop Offers",
      ctaLink: "/shop?offers=true",
      startsAt: new Date(Date.now() - 86400000),
      endsAt: new Date(Date.now() + 86400000 * 30),
      status: "Active",
      displayOrder: 1,
      createdBy: admin._id
    }
  ]);

  await HealthTip.create([
    {
      title: "How to Prepare for a Prescription Review",
      slug: "demo-prescription-review",
      excerpt: "A simple checklist for sending clear prescription details to your pharmacist.",
      body: "Upload a clear image or PDF and include your preferred delivery or pickup option. A pharmacist/admin will review before confirmation.",
      image: image("photo-1576091160550-2173dba999ef", "Pharmacist reviewing prescription"),
      author: pharmacist._id,
      status: "Published",
      publishedAt: new Date(),
      tags: ["prescription", "pharmacy"]
    }
  ]);

  await Faq.create([
    { question: "Can I upload a prescription?", answer: "Yes. A pharmacist/admin reviews it before any prescription medicine order is confirmed.", category: "Demo", status: "Active", displayOrder: 1 },
    { question: "Do you support store pickup?", answer: "Yes. Checkout supports delivery and store pickup.", category: "Demo", status: "Active", displayOrder: 2 },
    { question: "Can the chatbot give dosage advice?", answer: "No. Medical questions are routed to pharmacist/admin review.", category: "Demo", status: "Active", displayOrder: 3 }
  ]);

  await Coupon.create({
    code: "DEMO10",
    discountType: "percentage",
    discountValue: 10,
    minimumOrderAmount: 2500,
    expiresAt: new Date(Date.now() + 86400000 * 60),
    active: true,
    createdBy: admin._id
  });

  await CannedResponse.create([
    {
      title: "Demo Delivery Details",
      category: "Delivery",
      safetyLevel: "Delivery",
      body: "We support delivery and store pickup. Delivery fees and available slots are shown at checkout before confirmation.",
      status: "Active",
      createdBy: admin._id
    },
    {
      title: "Demo Medical Safety Escalation",
      category: "Medical Safety",
      safetyLevel: "Medical Review Required",
      body: "For safety, we cannot provide diagnosis, dosage, or automatic medicine recommendations in chat. A pharmacist/admin will review your question and respond.",
      status: "Active",
      createdBy: admin._id
    },
    {
      title: "Demo Prescription Upload Help",
      category: "Prescription",
      safetyLevel: "Prescription",
      body: "Please upload a clear prescription image or PDF and include doctor/clinic details if available. Prescription items are confirmed only after pharmacist review.",
      status: "Active",
      createdBy: admin._id
    }
  ]);

  await Order.create({
    orderNumber: "RX-DEMO-1001",
    customer: customer._id,
    customerSnapshot: { name: customer.name, email: customer.email, phone: customer.phone },
    fulfillmentMethod: "Delivery",
    delivery: { address: "12 Wellness Road, Nugegoda", deliveryFee: 350 },
    items: [
      {
        product: products[0]._id,
        name: products[0].name,
        image: products[0].images[0].url,
        quantity: 1,
        price: products[0].price,
        compareAtPrice: products[0].compareAtPrice
      }
    ],
    subtotal: products[0].price,
    deliveryFee: 350,
    discountTotal: 0,
    total: products[0].price + 350,
    status: "Confirmed",
    payment: { method: "Bank Transfer", status: "Paid", paidAt: new Date(), verifiedBy: admin._id },
    verifiedInvoice: { available: true, verifiedAt: new Date() },
    statusTimeline: [{ status: "Confirmed", note: "Demo confirmed order", changedBy: admin._id }]
  });

  await BranchSetting.findOneAndUpdate(
    { key: "default" },
    {
      key: "default",
      storeName: "Premium Pharmacy",
      address: "12 Wellness Road, Colombo",
      phone: "+94 11 222 3344",
      email: "care@premiumpharmacy.test",
      status: "Open",
      socialLinks: { whatsapp: "94771112233", instagram: "https://instagram.com" },
      paymentMethods: {
        bankTransferEnabled: true,
        paymentGatewayEnabled: false,
        storePickupPaymentEnabled: true,
        bankDetails: {
          bankName: "Demo Bank",
          accountName: "Premium Pharmacy",
          accountNumber: "0000000000",
          branch: "Colombo",
          instructions: "Upload your transfer receipt after checkout."
        }
      }
    },
    { upsert: true }
  );

  await DeliverySetting.findOneAndUpdate(
    { key: "default" },
    {
      key: "default",
      fixedDeliveryFee: 350,
      freeDeliveryAbove: 10000,
      storePickupAvailable: true,
      areas: [{ name: "Colombo", city: "Colombo", fee: 350, active: true }]
    },
    { upsert: true }
  );
  await LoyaltySetting.findOneAndUpdate({ key: "default" }, { key: "default", enabled: true, earnPointsPerCurrency: 0.05 }, { upsert: true });
  await UploadPolicy.findOneAndUpdate({ key: "default" }, { key: "default", maxUploadMb: 8 }, { upsert: true });

  await NotificationTemplate.create([
    {
      key: "demo_order_status",
      channel: "both",
      subject: "Order {{orderNumber}} update",
      title: "Order updated",
      body: "Your order {{orderNumber}} is now {{status}}.",
      variables: ["orderNumber", "status"]
    },
    {
      key: "password_reset",
      channel: "email",
      subject: "Password Reset Request",
      title: "Reset Your Password",
      body: "Hi {{name}},\n\nClick the link below to reset your password:\n{{resetUrl}}\n\nThis link expires in 1 hour.\n\nIf you didn't request this, please ignore this email.",
      variables: ["name", "resetUrl"]
    }
  ]);

  console.log("Seed complete");
  process.exit(0);
}

function product(name, slug, sku, category, supplier, price, compareAtPrice, badge, imageId, bestSelling, featured) {
  return {
    name,
    slug,
    sku,
    category: category._id,
    supplier: supplier._id,
    brand: "Premium Care",
    tags: ["demo", category.section.toLowerCase()],
    keywords: [name.toLowerCase(), category.name.toLowerCase(), "pharmacy"],
    description: `${name} selected for a premium pharmacy shopping experience.`,
    images: [image(imageId, name)],
    price,
    compareAtPrice,
    discountBadge: badge,
    stockQuantity: 24,
    stockStatus: "Available",
    lowStockThreshold: 6,
    batchNumber: sku,
    isVisible: true,
    isBestSelling: bestSelling,
    isFeatured: featured,
    isSpecialOffer: Boolean(badge),
    ratingAverage: 4.7,
    ratingCount: 28
  };
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
