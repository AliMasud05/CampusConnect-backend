// Stripe.routes: Module file for the Stripe.routes functionality.
import express from "express";
import { StripeController } from "./Stripe.controller";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { OrderDataSchema, OrderSchema } from "./Stripe.validation";
const router = express.Router();

// Route to create a new stripe payment
router.post(
  "/stripe",
  auth(),
  validateRequest(OrderSchema),
  StripeController.createStripPayment
);
router.post(
  "/resource-payment",
  auth(),
  // validateRequest(OrderSchema),
  StripeController.createResourceStripPayment
);

// PayPal payment initiation
router.post(
  "/paypal/create",
  auth(),
  // validateRequest({
  //   body: Joi.object({
  //     courseId: Joi.string().required(),
  //   }),
  // }),
  StripeController.createPaypalPayment
);

// PayPal payment completion (success callback)
router.post(
  "/paypal/complete",
  auth(),
  // validateRequest({
  //   body: Joi.object({
  //     paypalOrderId: Joi.string().required(),
  //     paypalPaymentId: Joi.string().optional(),
  //   }),
  // }),
  StripeController.completePaypalPayment
);

// PayPal payment cancellation (failure/cancel callback)
router.post(
  "/paypal/cancel",
  auth(),
  // validateRequest({
  //   body: Joi.object({
  //     paypalOrderId: Joi.string().required(),
  //   }),
  // }),
  StripeController.cancelPaypalPayment
);

// PayPal webhook endpoint (no auth needed - PayPal calls this)
router.post(
  "/paypal/webhook",
  // Note: You might want to add PayPal signature verification middleware here
  StripeController.handlePaypalWebhook
);

// Get payment status (optional)
router.get(
  "/paypal/status/:paypalOrderId",
  auth(),
  StripeController.getPaymentStatus
);
//paypal resource payment
// Resource PayPal payment initiation
router.post(
  "/paypal/resource/create",
  auth(),
  // validateRequest({
  //   body: Joi.object({
  //     resourceId: Joi.string().required(),
  //   }),
  // }),
  StripeController.createResourcePaypalPayment
);

// Resource PayPal payment completion
router.post(
  "/paypal/resource/complete",
  auth(),
  // validateRequest({
  //   body: Joi.object({
  //     paypalOrderId: Joi.string().required(),
  //     paypalPaymentId: Joi.string().optional(),
  //   }),
  // }),
  StripeController.completeResourcePaypalPayment
);

// Resource PayPal payment cancellation
router.post(
  "/paypal/resource/cancel",
  auth(),
  // validateRequest({
  //   body: Joi.object({
  //     paypalOrderId: Joi.string().required(),
  //   }),
  // }),
  StripeController.cancelResourcePaypalPayment
);

// Get resource payment status
router.get(
  "/paypal/resource/status/:paypalOrderId",
  auth(),
  StripeController.getResourcePaymentStatus
);
// payment without amount (for free courses)
router.post(
  "/free-course",
  auth(),
  // validateRequest(OrderDataSchema),
  StripeController.createFreeCoursePayment
);

router.post(
  "/free-resource",
  auth(),
  // validateRequest(OrderDataSchema),
  StripeController.createFreeResourcePayment
);
export const StripePaymentRoutes = router;
