import express from "express";
import auth from "../../middlewares/auth";
import { UserRole } from "@prisma/client";
import { SubscriptionController } from "./subscription.controller";

const router = express.Router();

// Public routes
router.post("/", SubscriptionController.subscribeController);
router.post("/confirm", SubscriptionController.confirmSubscriptionController);

// router.post("/unsubscribe", SubscriptionController.unsubscribe);

// Admin only route
router.get(
  "/",
  auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  SubscriptionController.getAllSubscriptions
);
//unsubscribe
router.delete(
  "/:id",
  // auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  SubscriptionController.unsubscribe
);
//update
router.put(
  "/:id",
  // auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  SubscriptionController.updateSubscription
);
router.get(
  "/agreed",
  // auth(UserRole.ADMIN, UserRole.SUPER_ADMIN),
  SubscriptionController.getAgreedSubscriptions
);

export const SubscriptionRoutes = router;