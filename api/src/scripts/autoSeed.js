import { BranchSetting, DeliverySetting, LoyaltySetting, UploadPolicy } from "../models/Settings.js";
import { User } from "../models/User.js";
import { Product } from "../models/Product.js";
import { Category } from "../models/Category.js";

export async function autoSeedDevData() {
  try {
    const existingCount = await Product.countDocuments();
    if (existingCount > 0) return;

    console.log("[AutoSeed] Initializing dev database with starter categories, products, and admin...");

    await Promise.all([
      BranchSetting.findOneAndUpdate(
        { key: "default" },
        {
          key: "default",
          storeName: "D&D Central Pharmacy",
          email: "support@pharmacy.lk",
          phone: "+94 11 234 5678",
          address: "124 Galle Road, Colombo 03",
          notificationSettings: { emailEnabled: true }
        },
        { upsert: true, setDefaultsOnInsert: true }
      ),
      DeliverySetting.findOneAndUpdate(
        { key: "default" },
        {
          key: "default",
          freeDeliveryAbove: 5000,
          areas: [
            { name: "Colombo 1-15", fee: 250, etaText: "Same Day" },
            { name: "Greater Colombo & Suburbs", fee: 350, etaText: "1-2 Days" },
            { name: "Islandwide Express", fee: 500, etaText: "2-3 Days" }
          ]
        },
        { upsert: true, setDefaultsOnInsert: true }
      ),
      LoyaltySetting.findOneAndUpdate(
        { key: "default" },
        {
          key: "default",
          enabled: true,
          earnPointsPerCurrency: 0.05,
          currencyPerPoint: 1,
          minimumRedeemPoints: 50,
          allowRedeemForDiscount: true
        },
        { upsert: true, setDefaultsOnInsert: true }
      ),
      UploadPolicy.findOneAndUpdate(
        { key: "default" },
        {
          key: "default",
          maxUploadMb: 8,
          allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
          privateUploadPurposes: ["prescription", "payment_receipt"]
        },
        { upsert: true, setDefaultsOnInsert: true }
      )
    ]);

    // Create demo users
    await User.create([
      {
        name: "Demo Super Admin",
        email: "admin@pharmacy.test",
        phone: "+94770000001",
        password: "Admin@12345",
        role: "Super Admin",
        status: "Active",
        emailVerifiedAt: new Date()
      },
      {
        name: "Demo Pharmacist",
        email: "pharmacist@pharmacy.test",
        phone: "+94770000002",
        password: "Staff@12345",
        role: "Pharmacist / Staff",
        status: "Active",
        emailVerifiedAt: new Date()
      },
      {
        name: "Demo Patient",
        email: "customer@pharmacy.test",
        phone: "+94770000003",
        password: "Customer@12345",
        role: "Customer",
        status: "Active",
        emailVerifiedAt: new Date(),
        addresses: [{
          label: "Home",
          recipientName: "Demo Patient",
          phone: "+94770000003",
          line1: "45 Healthcare Lane",
          city: "Colombo",
          area: "Colombo 03",
          isDefault: true
        }]
      }
    ]).catch(() => {});

    // Create starter categories
    const [catVitamins, catPrescription, catFirstAid] = await Promise.all([
      Category.findOneAndUpdate(
        { slug: "vitamins-supplements" },
        { name: "Vitamins & Supplements", slug: "vitamins-supplements", section: "Wellness", displayOrder: 1 },
        { upsert: true, new: true }
      ),
      Category.findOneAndUpdate(
        { slug: "prescription-medicines" },
        { name: "Prescription Medicines", slug: "prescription-medicines", section: "Medicines", displayOrder: 2 },
        { upsert: true, new: true }
      ),
      Category.findOneAndUpdate(
        { slug: "first-aid-care" },
        { name: "First Aid & Personal Care", slug: "first-aid-care", section: "Health", displayOrder: 3 },
        { upsert: true, new: true }
      )
    ]);

    // Create starter products
    await Product.create([
      {
        name: "Panadol ActiFast 500mg Tablets",
        slug: "panadol-actifast-500mg-tablets",
        sku: "PAN-ACT-500",
        category: catFirstAid._id,
        brand: "Panadol",
        price: 320,
        compareAtPrice: 380,
        discountBadge: "Popular",
        stockQuantity: 150,
        stockStatus: "Available",
        lowStockThreshold: 20,
        description: "Fast-acting pain and fever relief. Absorbed twice as fast as standard paracetamol.",
        isPrescriptionRequired: false,
        medicineClassification: "OTC",
        isVisible: true,
        isFeatured: true,
        ratingAverage: 4.8,
        ratingCount: 42,
        images: [{ url: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=600&auto=format&fit=crop&q=80", alt: "Panadol ActiFast" }]
      },
      {
        name: "Vitamin C 1000mg + Zinc Effervescent",
        slug: "vitamin-c-1000mg-zinc-effervescent",
        sku: "VIT-CZ-1000",
        category: catVitamins._id,
        brand: "Berocca / Redoxon",
        price: 1850,
        compareAtPrice: 2200,
        discountBadge: "Immunity Boost",
        stockQuantity: 85,
        stockStatus: "Available",
        lowStockThreshold: 15,
        description: "High-strength daily immune defense effervescent tablets with natural orange flavor.",
        isPrescriptionRequired: false,
        medicineClassification: "OTC",
        isVisible: true,
        isFeatured: true,
        isBestSelling: true,
        ratingAverage: 4.9,
        ratingCount: 65,
        images: [{ url: "https://images.unsplash.com/photo-1577401239170-897942555fb3?w=600&auto=format&fit=crop&q=80", alt: "Vitamin C + Zinc" }]
      },
      {
        name: "Amoxicillin 500mg Capsules",
        slug: "amoxicillin-500mg-capsules",
        sku: "AMX-500-CAP",
        category: catPrescription._id,
        brand: "GlaxoSmithKline",
        price: 650,
        compareAtPrice: 700,
        stockQuantity: 60,
        stockStatus: "Available",
        lowStockThreshold: 10,
        description: "Broad-spectrum penicillin antibiotic used to treat bacterial infections. Requires prescription review.",
        isPrescriptionRequired: true,
        medicineClassification: "Prescription",
        isVisible: true,
        isFeatured: false,
        ratingAverage: 4.7,
        ratingCount: 19,
        images: [{ url: "https://images.unsplash.com/photo-1471864190281-a93a3070b6de?w=600&auto=format&fit=crop&q=80", alt: "Amoxicillin Capsules" }]
      },
      {
        name: "Omeprazole 20mg Delayed-Release Capsules",
        slug: "omeprazole-20mg-capsules",
        sku: "OMP-20-CAP",
        category: catPrescription._id,
        brand: "AstraZeneca",
        price: 480,
        compareAtPrice: 550,
        stockQuantity: 90,
        stockStatus: "Available",
        lowStockThreshold: 15,
        description: "Proton pump inhibitor that decreases the amount of acid produced in the stomach.",
        isPrescriptionRequired: true,
        medicineClassification: "Prescription",
        isVisible: true,
        isFeatured: true,
        ratingAverage: 4.8,
        ratingCount: 31,
        images: [{ url: "https://images.unsplash.com/photo-1550572017-ed242b3ae21f?w=600&auto=format&fit=crop&q=80", alt: "Omeprazole Capsules" }]
      }
    ]);

    console.log("[AutoSeed] Successfully initialized starter dataset with demo users and products.");
  } catch (err) {
    console.warn("[AutoSeed] Starter data generation note:", err.message);
  }
}
