import { AdvertisingPost } from "../models/AdvertisingPost.js";
import { Category } from "../models/Category.js";
import { ContentBlock } from "../models/ContentBlock.js";
import { Faq } from "../models/Faq.js";
import { HealthTip } from "../models/HealthTip.js";
import { Product } from "../models/Product.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const getHomeContent = asyncHandler(async (_req, res) => {
  const now = new Date();
  const [blocks, ads, productFacets, categories, healthTips, faq] = await Promise.all([
    ContentBlock.find({ status: "Active" })
      .select("key type title subtitle body image images foregroundImage foregroundProduct foregroundLink productImage cta data status displayOrder")
      .sort("displayOrder")
      .populate({ path: "foregroundProduct", select: "name slug images price compareAtPrice stockStatus" }),
    AdvertisingPost.find({
      status: "Active",
      $and: [
        { $or: [{ startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: { $exists: false } }, { endsAt: { $gte: now } }] }
      ]
    }).select("title subtitle image ctaText ctaLink status startsAt endsAt displayOrder").sort("displayOrder").limit(6),
    Product.aggregate([
      { $match: { isVisible: true } },
      {
        $lookup: {
          from: "categories",
          localField: "category",
          foreignField: "_id",
          as: "categoryDoc"
        }
      },
      {
        $addFields: {
          categoryName: { $arrayElemAt: ["$categoryDoc.name", 0] },
          categorySection: { $arrayElemAt: ["$categoryDoc.section", 0] }
        }
      },
      {
        $facet: {
          bestSelling: [
            { $match: { isBestSelling: true } },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ],
          featured: [
            { $match: { isFeatured: true } },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ],
          offers: [
            { $match: { isSpecialOffer: true } },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ],
          wellness: [
            {
              $match: {
                $or: [
                  { categorySection: "Wellness Essentials" },
                  { categoryName: /wellness/i }
                ]
              }
            },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ],
          babyCare: [
            {
              $match: {
                $or: [
                  { categorySection: "Baby Care" },
                  { categoryName: /baby/i }
                ]
              }
            },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ],
          personalCare: [
            {
              $match: {
                $or: [
                  { categorySection: "Personal Care" },
                  { categoryName: /personal/i }
                ]
              }
            },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ],
          firstAid: [
            {
              $match: {
                $or: [
                  { categorySection: "First Aid" },
                  { categoryName: /first aid/i }
                ]
              }
            },
            { $limit: 12 },
            { $project: { name: 1, slug: 1, images: 1, price: 1, compareAtPrice: 1, discountBadge: 1, stockStatus: 1, ratingAverage: 1, category: { _id: "$category", name: "$categoryName", section: "$categorySection" } } }
          ]
        }
      }
    ]),
    Category.find({ status: "Active" }).select("name slug description image parent section displayOrder seoTitle seoDescription").sort("displayOrder").limit(16),
    HealthTip.find({ status: "Published" }).select("title slug excerpt body image publishedAt tags safetyDisclaimer").sort("-publishedAt").limit(3),
    Faq.find({ status: "Active" }).select("question answer category displayOrder").sort("displayOrder").limit(6)
  ]);

  const {
    bestSelling = [],
    featured = [],
    offers = [],
    wellness = [],
    babyCare = [],
    personalCare = [],
    firstAid = []
  } = productFacets[0] || {};

  res.json({
    success: true,
    data: {
      blocks,
      ads,
      sections: {
        bestSelling,
        featured,
        offers,
        wellness,
        babyCare,
        personalCare,
        firstAid,
        categories,
        healthTips,
        faq
      }
    }
  });
});
