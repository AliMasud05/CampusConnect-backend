import httpStatus from "http-status";
import ApiError from "../../../errors/ApiErrors";
import prisma from "../../../shared/prisma";
import { Prisma, Subscription } from "@prisma/client";
import { sendEmail } from "../../utils/sendEmail";
import jwt from "jsonwebtoken";

const subscribe = async (email: string): Promise<Subscription> => {
  const existingSubscription = await prisma.subscription.findFirst({
    where: { email },
  });

  if (existingSubscription) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Email already subscribed");
  }

  const confirmationToken = jwt.sign(
    { email },
    process.env.JWT_SECRET || "your-secret-key",
    { expiresIn: "24h" }
  );

  const result = await prisma.subscription.create({
    data: {
      email,
      confirmationToken,
      tokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  const confirmationLink = `https://hk-academy.com/subscription/confirm?token=${confirmationToken}`;
  // const confirmationLink = `http://localhost:3000/subscription/confirm?token=${confirmationToken}`;
  await sendEmail(
    "🎉 Please Confirm Your Subscription to HK Academy",
    email,
    `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
        <p style="margin-bottom:10px">Hello,</p>
        <p>Thank you for subscribing to HK Academy! To complete your subscription, please confirm your email address by clicking the button below:</p>
        <p style="text-align: center;">
          <a href="${confirmationLink}" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Confirm Subscription</a>
        </p>
        <p>This link will expire in 24 hours. If you didn’t request this subscription, please ignore this email.</p>
        <p>If you have any questions, contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
         <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
  <p>Haris Kovacevic<br>Founder, HK Academy</p>
        <p>
          📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
          🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
        </p>
      </div>
    `
  );

  return result;
};

const confirmSubscription = async (token: string): Promise<Subscription> => {
  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "your-secret-key"
    ) as { email: string };

    const subscription = await prisma.subscription.findFirst({
      where: { confirmationToken: token },
    });

    if (!subscription) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        "Invalid or expired confirmation token"
      );
    }

    if (
      subscription.tokenExpiresAt &&
      new Date() > subscription.tokenExpiresAt
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "Confirmation token has expired"
      );
    }

    const result = await prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        isAgreed: true,
        confirmationToken: null,
        tokenExpiresAt: null,
      },
    });

await sendEmail(
  "✅ You’re subscribed to HK Academy",
  subscription.email,
  `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
      <p style="margin-bottom:10px">Hello,</p>
      
      <p>Great news — your subscription to HK Academy is confirmed! 🎉</p>
      <p>You'll now receive occasional emails about:</p>
      <ul>
        <li>New courses and resources</li>
        <li>Practical tips for engineers and students</li>
        <li>Special offers and platform updates</li>
      </ul>
      
      <p>You can unsubscribe at any time using the link at the bottom of any email.</p>
      <p>For details on how we handle your data, read our <a href="https://hk-academy.com/privacy-policy" style="color: #007bff; text-decoration: none;">Privacy Policy</a>.</p>
      
      <p>Thanks for joining our learning community — we're happy you're here! 🚀</p>
      
      <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
      <p>Haris Kovačević<br>Founder, HK Academy</p>
      
      <p>
        📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
        🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
      </p>
    </div>
  `
);
  
    
 

    return result;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "Confirmation token has expired"
      );
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Invalid confirmation token");
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ApiError(httpStatus.NOT_FOUND, "Subscription not found");
    }
    throw error;
  }
};

const getAllSubscriptions = async (): Promise<Subscription[]> => {
  return await prisma.subscription.findMany();
};

const unsubscribe = async (id: string): Promise<Subscription> => {
   try {
     // Attempt to delete the subscription
     const result = await prisma.subscription.delete({
       where: { id },
     });

     // Return the deleted subscription
     return result;
   } catch (error) {
     // Handle the case where the subscription was not found
     if (
       error instanceof Prisma.PrismaClientKnownRequestError &&
       error.code === "P2025"
     ) {
       throw new ApiError(httpStatus.NOT_FOUND, "Subscription not found");
     }

     // Re-throw other unexpected errors
     throw error;
   }
};

//delete a subscription
// const deleteSubscription = async (id: string): Promise<Subscription> => {
//   try {
//     // Attempt to delete the subscription
//     const result = await prisma.subscription.delete({
//       where: { id },
//     });

 

//     // Return the deleted subscription
//     return result;
//   } catch (error) {
//     // Handle the case where the subscription was not found
//     if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
//       throw new ApiError(httpStatus.NOT_FOUND, "Subscription not found");
//     }

//     // Re-throw other unexpected errors
//     throw error;
//   }
// };
const updateSubscription = async (id: string): Promise<Subscription> => {
  try {
    // Always set isAgreed to true
    const result = await prisma.subscription.update({
      where: { id },
      data: { isAgreed: true },
    });

    // Return the updated subscription
    return result;
  } catch (error) {
    // Handle the case where the subscription was not found
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ApiError(httpStatus.NOT_FOUND, "Subscription not found");
    }

    // Re-throw other unexpected errors
    throw error;
  }
};

const getAgreedSubscriptions = async (): Promise<Subscription[]> => {
  return await prisma.subscription.findMany({
    where: { isAgreed: true },
  });
};
const deleteExpiredSubscriptions = async () => {
  try {
    // Get current timestamp
    const now = new Date();
    console.log(`Starting subscription cleanup at: ${now.toISOString()}`);

    // Log subscriptions to be deleted for debugging
    const subscriptionsToDelete = await prisma.subscription.findMany({
      where: {
        isAgreed: false,
        tokenExpiresAt: {
          lte: now,
        },
      },
      select: {
        id: true,
        email: true,
        tokenExpiresAt: true,
      },
    });

    console.log(
      `Found ${subscriptionsToDelete.length} subscriptions to delete:`,
      subscriptionsToDelete.map((sub) => ({
        id: sub.id,
        email: sub.email,
        tokenExpiresAt: sub.tokenExpiresAt?.toISOString(),
      }))
    );

    // Delete subscriptions in batches to avoid overwhelming the database
    const deletedSubscriptions = await prisma.subscription.deleteMany({
      where: {
        isAgreed: false,
        tokenExpiresAt: {
          lte: now,
        },
      },
    });

    console.log(`Deleted ${deletedSubscriptions.count} expired subscriptions.`);
    return deletedSubscriptions.count;
  } catch (error) {
    console.error("Error deleting expired subscriptions:", error);
    throw new Error("Failed to delete expired subscriptions");
  } finally {
    await prisma.$disconnect();
  }
};
export const SubscriptionService = {
  subscribe,
  getAllSubscriptions,
  confirmSubscription,
  unsubscribe,
  updateSubscription,
  getAgreedSubscriptions,
  deleteExpiredSubscriptions
};