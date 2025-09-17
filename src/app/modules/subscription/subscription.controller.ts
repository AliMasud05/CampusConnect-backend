import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";
import { SubscriptionService } from "./subscription.service";
import ApiError from "../../../errors/ApiErrors";
const subscribeController = catchAsync(async (req: Request, res: Response) => {
  const { email } = req.body;
  const result = await SubscriptionService.subscribe(email);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Subscribed successfully. Please check your email to confirm.",
    data: result,
  });
});

const confirmSubscriptionController = catchAsync(
  async (req: Request, res: Response) => {
    const { token } = req.body;
    if (typeof token !== "string") {
      throw new ApiError(httpStatus.BAD_REQUEST, "Invalid token");
    }
    const result = await SubscriptionService.confirmSubscription(token);
    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Subscription confirmed successfully",
      data: result,
    });
  }
);
const getAllSubscriptions = catchAsync(async (req: Request, res: Response) => {
  const result = await SubscriptionService.getAllSubscriptions();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Subscriptions retrieved successfully",
    data: result,
  });
});

const unsubscribe = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await SubscriptionService.unsubscribe(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Unsubscribed successfully",
    data: result,
  });
});

const updateSubscription = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  // No need to extract isAgreed from req.body since it will always be true
  const result = await SubscriptionService.updateSubscription(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Subscription updated successfully",
    data: result,
  });
});

const getAgreedSubscriptions = catchAsync(
  async (req: Request, res: Response) => {
    const result = await SubscriptionService.getAgreedSubscriptions();
    sendResponse(res, {
      statusCode: httpStatus.OK,
      message: "Agreed subscriptions retrieved successfully",
      data: result,
    });
  }
);

export const SubscriptionController = {
  subscribeController,
  confirmSubscriptionController,
  getAllSubscriptions,
  unsubscribe,
  updateSubscription,
  getAgreedSubscriptions,
};