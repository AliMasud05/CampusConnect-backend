// Stripe.controller: Module file for the Stripe.controller functionality.

import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";
import { Request, Response } from "express";
import { StripePaymentService } from "./Stripe.service";
import ApiError from "../../../errors/ApiErrors";
import prisma from "../../../shared/prisma";

// Delete a review by ID
const createStripPayment = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user.id;
  const amount = req.body.amount;
  console.log(userId, req.body);
  console.log(req.body);
  const result = await StripePaymentService.createStripPayment(userId, amount, req.body);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payment successful!",
    data: req.body,
  });
});
const createResourceStripPayment = catchAsync(
  async (req: Request, res: Response) => {

    // console.log(req.body);
    const result = await StripePaymentService.createResourceStripPayment(
      req.body
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Resource Payment successful!",
      data: result,
    });
  }
);


// ========================= CONTROLLER =========================
// controllers/paymentController.ts (or wherever your controllers are)

// PayPal payment initiation
const createPaypalPayment = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user.id;
  const { courseId,amount } = req.body;
  console.log(amount, "amount from paypal");
  
  const result = await StripePaymentService.createPaypalPayment(
    userId,
    amount,
    courseId
  );
  
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "PayPal payment initiated successfully!",
    data: result
  });
});

// PayPal payment completion (success callback)
const completePaypalPayment = catchAsync(async (req: Request, res: Response) => {
  const { paypalOrderId} = req.body;
  
  if (!paypalOrderId) {
    throw new ApiError(httpStatus.BAD_REQUEST, "PayPal order ID is required");
  }
  
  const result = await StripePaymentService.completePaypalPayment(
    paypalOrderId,
   
  );
  
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payment completed and enrollment successful!",
    data: result
  });
});

// PayPal payment cancellation (failure/cancel callback)
const cancelPaypalPayment = catchAsync(async (req: Request, res: Response) => {
  const { paypalOrderId } = req.body;
  
  if (!paypalOrderId) {
    throw new ApiError(httpStatus.BAD_REQUEST, "PayPal order ID is required");
  }
  
  await StripePaymentService.cancelPaypalPayment(paypalOrderId);
  
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payment cancelled successfully",
    data: null
  });
});

// PayPal webhook handler (for server-to-server notifications)
const handlePaypalWebhook = catchAsync(async (req: Request, res: Response) => {
  const { event_type, resource } = req.body;
  
  console.log("PayPal webhook received:", event_type);
  
  try {
    switch (event_type) {
      case 'CHECKOUT.ORDER.APPROVED':
      case 'PAYMENT.CAPTURE.COMPLETED':
        // Payment was successful
        const orderId = resource.id || resource.supplementary_data?.related_ids?.order_id;
        const paymentId = resource.id;
        
        if (orderId) {
          await StripePaymentService.completePaypalPayment(orderId);
          console.log("Payment completed via webhook:", orderId);
        }
        break;
        
      case 'CHECKOUT.ORDER.CANCELLED':
      case 'PAYMENT.CAPTURE.DENIED':
      case 'PAYMENT.CAPTURE.FAILED':
        // Payment failed or was cancelled
        const failedOrderId = resource.id || resource.supplementary_data?.related_ids?.order_id;
        
        if (failedOrderId) {
          await StripePaymentService.cancelPaypalPayment(failedOrderId);
          console.log("Payment cancelled via webhook:", failedOrderId);
        }
        break;
        
      default:
        console.log("Unhandled PayPal webhook event:", event_type);
    }
    
    // Always respond with 200 to acknowledge receipt
    res.status(200).json({ message: "Webhook processed" });
  } catch (error) {
    console.error("Error processing PayPal webhook:", error);
    // Still respond with 200 to prevent PayPal from retrying
    res.status(200).json({ message: "Webhook received but processing failed" });
  }
});

// Get payment status (optional - for checking payment status)
const getPaymentStatus = catchAsync(async (req: Request, res: Response) => {
  const { paypalOrderId } = req.params;
  
  const payment = await prisma.payment.findFirst({
    where: {
      transactionId: paypalOrderId,
    },
    include: {
      course: {
        select: {
          id: true,
          title: true,
        }
      }
    }
  });
  
  if (!payment) {
    throw new ApiError(httpStatus.NOT_FOUND, "Payment not found");
  }
  
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payment status retrieved successfully",
    data: payment
  });
});
//start paypal resource payment
const createResourcePaypalPayment = catchAsync(
  async (req: Request, res: Response) => {
    const userId = req.user.id;
    const { resourceId,amount } = req.body;
    console.log(amount, "amount from paypal controller");

    const result = await StripePaymentService.createResourcePaypalPayment(
      userId,
      resourceId,
      amount
    );

    sendResponse(res, {
      statusCode: httpStatus.CREATED,
      message: "Resource PayPal payment initiated successfully!",
      data: result,
    });
  }
);

// Resource PayPal payment completion (success callback)
const completeResourcePaypalPayment = catchAsync(
  async (req: Request, res: Response) => {
    const { paypalOrderId, paypalPaymentId } = req.body;

    if (!paypalOrderId) {
      throw new ApiError(httpStatus.BAD_REQUEST, "PayPal order ID is required");
    }

    const result = await StripePaymentService.completeResourcePaypalPayment(
      paypalOrderId,
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Resource payment completed successfully!",
      data: result,
    });
  }
);

// Resource PayPal payment cancellation
const cancelResourcePaypalPayment = catchAsync(
  async (req: Request, res: Response) => {
    const { paypalOrderId } = req.body;

    if (!paypalOrderId) {
      throw new ApiError(httpStatus.BAD_REQUEST, "PayPal order ID is required");
    }

    await StripePaymentService.cancelResourcePaypalPayment(paypalOrderId);

    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Resource payment cancelled successfully",
      data: null,
    });
  }
);

// Get resource payment status
const getResourcePaymentStatus = catchAsync(
  async (req: Request, res: Response) => {
    const { paypalOrderId } = req.params;

    const payment = await prisma.resoursePayment.findFirst({
      where: {
        transactionId: paypalOrderId,
      },
      include: {
        resource: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!payment) {
      throw new ApiError(httpStatus.NOT_FOUND, "Payment not found");
    }

    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Resource payment status retrieved successfully",
      data: payment,
    });
  }
);


//end paypal resource payment
const createFreeCoursePayment = catchAsync(
  async (req: Request, res: Response) => {
    const userId = req.user.id;
    console.log(userId, req.body);
    const result = await StripePaymentService.createFreeCoursePayment(
      userId,
      req.body
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Payment successful!",
      data: result,
    });
  }
);
const createFreeResourcePayment = catchAsync(
  async (req: Request, res: Response) => {
    const userId = req.user.id;
    console.log(userId, req.body, "createFreeResourcePayment");
    const result = await StripePaymentService.createFreeResourcePayment(
      userId,
      req.body
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Payment successful!",
      data: result,
    });
  }
);


export const StripeController = {
  createStripPayment,
  createPaypalPayment,
  createResourceStripPayment,
  createResourcePaypalPayment,
  completeResourcePaypalPayment,
  cancelResourcePaypalPayment,
  getResourcePaymentStatus,
  createFreeCoursePayment,
  completePaypalPayment,
  cancelPaypalPayment,
  handlePaypalWebhook,
  getPaymentStatus,
  createFreeResourcePayment,
};
