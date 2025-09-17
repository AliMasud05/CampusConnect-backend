import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";
import { CouponService } from "./coupon.service";
import ApiError from "../../../errors/ApiErrors";

const applyCoupon = catchAsync(async (req: Request, res: Response) => {
  const { code,userId } = req.body;
//   if (!userId) {
//     throw new ApiError(httpStatus.UNAUTHORIZED, "User not authenticated");
//   }
  const result = await CouponService.applyCoupon(
    code  ,
    userId 
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Coupon validated successfully",
    data: result,
  });
});

const confirmApplyCoupon = catchAsync(async (req: Request, res: Response) => {
  const { code, amount, orderId, userId } = req.body;

  // Log to debug the incoming values
  console.log("Request body:", { code, userId, amount, orderId });

  // Validate types
  if (typeof userId !== "string") {
    throw new ApiError(httpStatus.BAD_REQUEST, "userId must be a string");
  }
  if (typeof amount !== "number") {
    throw new ApiError(httpStatus.BAD_REQUEST, "amount must be a number");
  }

  const result = await CouponService.confirmApplyCoupon(
    code,
    userId,
    amount,
    orderId
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Coupon applied and usage recorded successfully",
    data: result,
  });
});

const createCoupon = catchAsync(async (req: Request, res: Response) => {
  const couponData = req.body;
  const result = await CouponService.createCoupon(couponData);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Coupon created successfully",
    data: result,
  });
});

const getAllCoupons = catchAsync(async (req: Request, res: Response) => {
  const result = await CouponService.getAllCoupons();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Coupons retrieved successfully",
    data: result,
  });
});

const updateCoupon = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const couponData = req.body;
  const result = await CouponService.updateCoupon(id, couponData);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Coupon updated successfully",
    data: result,
  });
});

const deleteCoupon = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await CouponService.deleteCoupon(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Coupon deleted successfully",
    data: result,
  });
});

export const CouponController = {
  applyCoupon,
  confirmApplyCoupon,
  createCoupon,
  getAllCoupons,
  updateCoupon,
  deleteCoupon,
};
