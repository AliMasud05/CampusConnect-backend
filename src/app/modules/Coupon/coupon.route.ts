
import express from "express";
import auth from "../../middlewares/auth";
import { UserRole } from "@prisma/client";
import { CouponController } from "./coupon.controller";

const router = express.Router();

// Public routes
router.post("/apply", CouponController.applyCoupon);
router.post(
  "/confirm",
//   auth(UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN),
  CouponController.confirmApplyCoupon
);

// Admin only routes
router.post(
  "/create",
//   auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  CouponController.createCoupon
);
router.get(
  "/",
//   auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  CouponController.getAllCoupons
);
router.put(
  "/:id",
//   auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  CouponController.updateCoupon
);
router.delete(
  "/:id",
//   auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  CouponController.deleteCoupon
);

export const CouponRoutes = router;