import httpStatus from "http-status";
import ApiError from "../../../errors/ApiErrors";
import prisma from "../../../shared/prisma";
import { Coupon, DiscountType, OrderType, Prisma } from "@prisma/client";

const applyCoupon = async (
  code: string,
  userId: string
): Promise<{
  discountType: DiscountType;
  discountValue: number;
  couponId: string;
  code: string;
}> => {
  console.log("Applying coupon:", code, "for user:", userId);

  // Fetch the coupon by code and ensure it is active
  const coupon = await prisma.coupon.findUnique({
    where: { code, isActive: true },
  });

  if (!coupon) {
    throw new ApiError(httpStatus.NOT_FOUND, "Invalid or inactive coupon");
  }

  // Check if the coupon has expired
  if (coupon.expiryDate < new Date()) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Coupon has expired");
  }

  // Check if the coupon has reached its usage limit
  if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Coupon usage limit reached");
  }

  // Check if the user has already used this coupon
  const allusers = await prisma.couponUsage.findMany({});
  console.log(allusers, "allusers");

  const existingUsage = await prisma.couponUsage.findFirst({
    where: { couponId: coupon.id, userId },
  });
  console.log(existingUsage, "existingUsage", coupon.id, userId);

  // Block reapplication if the user has already used this coupon
  if (existingUsage) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "This coupon has already been used by this user"
    );
  }

  return {
    discountType: coupon.discountType as DiscountType,
    discountValue: coupon.discountValue,
    couponId: coupon.id,
    code: coupon.code,
  };
};
const confirmApplyCoupon = async (
  code: string,
  userId: string,
  amount: number,
  orderId: string
): Promise<{ discountedAmount: number; discountApplied: number }> => {
  // Validate inputs
  if (typeof userId !== "string") {
    throw new ApiError(httpStatus.BAD_REQUEST, "userId must be a string");
  }
  if (typeof amount !== "number") {
    throw new ApiError(httpStatus.BAD_REQUEST, "amount must be a number");
  }

  const coupon = await prisma.coupon.findUnique({
    where: { code, isActive: true },
  });
  if (!coupon) {
    throw new ApiError(httpStatus.NOT_FOUND, "Invalid or inactive coupon");
  }

  if (coupon.expiryDate < new Date()) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Coupon has expired");
  }

  if (coupon.minPurchase && amount < coupon.minPurchase) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Minimum purchase amount is ${coupon.minPurchase}`
    );
  }

  if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Coupon usage limit reached");
  }

  if (coupon.isSingleUse) {
    const existingUsage = await prisma.couponUsage.findFirst({
      where: { couponId: coupon.id, userId },
    });
    if (existingUsage) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "This coupon can only be used once per user"
      );
    }
  }

  let discountApplied = 0;
  let discountedAmount = amount;

  if (coupon.discountType === DiscountType.PERCENTAGE) {
    discountApplied = (amount * coupon.discountValue) / 100;
    if (coupon.maxDiscount && discountApplied > coupon.maxDiscount) {
      discountApplied = coupon.maxDiscount;
    }
  } else if (coupon.discountType === DiscountType.FIXED_AMOUNT) {
    discountApplied = coupon.discountValue;
  }

  discountedAmount = Math.max(0, amount - discountApplied);

  // Increment usage count and create usage record within a transaction
  await prisma.$transaction([
    prisma.coupon.update({
      where: { id: coupon.id },
      data: { usageCount: { increment: 1 } },
    }),
    prisma.couponUsage.create({
      data: {
        userId,
        couponId: coupon.id,
        orderId,
      },
    }),
  ]);

  return {
    discountedAmount,
    discountApplied,
  };
};

const createCoupon = async (couponData: Partial<Coupon>): Promise<Coupon> => {
  const result = await prisma.coupon.create({
    data: {
      code: couponData.code!,
      description: couponData.description,
      discountType: couponData.discountType || DiscountType.PERCENTAGE,
      discountValue: couponData.discountValue!,
      minPurchase: couponData.minPurchase,
      maxDiscount: couponData.maxDiscount,
      startDate: couponData.startDate!,
      expiryDate: couponData.expiryDate!,
      usageLimit: couponData.usageLimit,
      isSingleUse: couponData.isSingleUse || false,
      isActive: couponData.isActive || true,
    },
  });
  return result;
};

const getAllCoupons = async (): Promise<Coupon[]> => {
  return await prisma.coupon.findMany();
};

const updateCoupon = async (
  id: string,
  couponData: Partial<Coupon>
): Promise<Coupon> => {
  try {
    const result = await prisma.coupon.update({
      where: { id },
      data: couponData,
    });
    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ApiError(httpStatus.NOT_FOUND, "Coupon not found");
    }
    throw error;
  }
};

const deleteCoupon = async (id: string): Promise<Coupon> => {
  try {
    const result = await prisma.coupon.delete({
      where: { id },
    });
    return result;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ApiError(httpStatus.NOT_FOUND, "Coupon not found");
    }
    throw error;
  }
};

export const CouponService = {
  applyCoupon,
  confirmApplyCoupon,
  createCoupon,
  getAllCoupons,
  updateCoupon,
  deleteCoupon,
};
