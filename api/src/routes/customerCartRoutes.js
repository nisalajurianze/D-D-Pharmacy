import { Router } from "express";
import { addToCart, addToCartSchema, clearCart, getCart, syncCart, syncCartSchema } from "../controllers/cartController.js";
import { validate } from "../middleware/validate.js";

export const customerCartRoutes = Router();

customerCartRoutes.get("/", getCart);
customerCartRoutes.put("/", validate(syncCartSchema), syncCart);
customerCartRoutes.post("/add", validate(addToCartSchema), addToCart);
customerCartRoutes.delete("/", clearCart);
