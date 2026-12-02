import { z } from "zod";
import { ComplaintReturn } from "../models/ComplaintReturn.js";
import { Product } from "../models/Product.js";
import { Review } from "../models/Review.js";
import { Supplier } from "../models/Supplier.js";
import { User } from "../models/User.js";
import { createNotification } from "../services/notificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

export const internalNoteSchema = z.object({
  body: z.object({
    note: z.string().trim().min(1).max(2000)
  }).strict()
});

export const reviewPhotoModerationSchema = z.object({
  body: z.object({
    status: z.enum(["Approved", "Hidden"])
  }).strict()
});

export const appendComplaintInternalNote = asyncHandler(async (req, res) => {
  const complaint = await ComplaintReturn.findById(req.params.id);
  if (!complaint) throw new ApiError(404, "Complaint not found");
  complaint.internalNotes.push({ note: req.validated.body.note, createdBy: req.user._id });
  await complaint.save();
  await complaint.populate(["customer", "order", "assignedTo"]);
  res.json({ success: true, data: complaint });
});

export const appendSupplierInternalNote = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new ApiError(404, "Supplier not found");
  supplier.internalNotes.push({ note: req.validated.body.note, createdBy: req.user._id });
  await supplier.save();
  res.json({ success: true, data: supplier });
});

export const moderateReviewPhoto = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id).populate("product customer");
  if (!review) throw new ApiError(404, "Review not found");
  const photo = review.photos.id(req.params.photoId);
  if (!photo) throw new ApiError(404, "Review photo not found");
  photo.status = req.validated.body.status;
  photo.moderatedBy = req.user._id;
  photo.moderatedAt = new Date();
  await review.save();
  res.json({ success: true, data: review });
});

export async function stampProductQuestionAnswer(question, req) {
  if (req.body.answer === undefined) return;
  if (question.answer) {
    question.answeredBy = req.user._id;
    question.answeredAt = new Date();
  } else {
    question.answeredBy = undefined;
    question.answeredAt = undefined;
  }
  await question.save();
  if (question.answer && question.customer) {
    const userDoc = await User.findById(question.customer).select("email").lean();
    await createNotification({
      recipient: question.customer,
      type: "question_answered",
      title: "Product question answered",
      message: `A pharmacist replied to your question: "${String(question.answer).slice(0, 180)}"`,
      relatedModel: "ProductQuestion",
      relatedId: question._id,
      link: "/product-questions",
      email: userDoc?.email
    }).catch(() => {});
  }
}

export async function refreshReviewProductRating(review) {
  const summary = await Review.aggregate([
    { $match: { product: review.product, status: "Approved" } },
    { $group: { _id: "$product", average: { $avg: "$rating" }, count: { $sum: 1 } } }
  ]);
  await Product.updateOne(
    { _id: review.product },
    {
      $set: {
        ratingAverage: summary[0]?.average || 0,
        ratingCount: summary[0]?.count || 0
      }
    }
  );
}

export async function validateActiveStaffRecord(record) {
  const staffId = record.assignedTo || record.staff;
  if (!staffId) return;
  const exists = await User.exists({
    _id: staffId,
    role: { $in: ["Super Admin", "Admin", "Pharmacist / Staff"] },
    status: "Active"
  });
  if (!exists) throw new ApiError(400, "Assign this record to an active pharmacy staff member");
}
