import httpStatus from "http-status";
import ApiError from "../../../errors/ApiErrors";
import prisma from "../../../shared/prisma";
import { welcomeHtml } from "../../utils/welcomeMail";

import config from "../../../config";
import { sendEmail } from "../../utils/sendEmail";
import { IUploadFile } from "../../../interfaces/file";
import { html } from '../../utils/emailverification';

// const sendWelcomeEmail = async (userId: string,payload: any) => {
//     const { courseName } =payload;

//   const user = await prisma.user.findUnique({
//     where: {
//       id: userId,
//     },
//   });
//   console.log(user);
//   if (!user) {
//     throw new ApiError(httpStatus.NOT_FOUND, "User not found");
//   }
//   const result = await emailSender(
//     " Welcome to hk-academy – Your Journey Begins!",user.email,
//     welcomeHtml(courseName,user.email,user.name)
//   );
  
//   return result;
// };

const sendWelcomeEmail = async (userId: string, payload: any) => {
  const { courseName } = payload;

  const adminEmail = config.admin_email || "contact@hk-academy.com";
  if (!adminEmail) {
    throw new ApiError(httpStatus.NOT_FOUND, "Admin email not found");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }
  console.log(user, "user from sendWelcomeEmail");

  try {
    // Send welcome email to user
    await sendEmail(
      "Welcome to hk-academy – Your Journey Begins!", // subject
      user.email, // to
      `
      <div style="font-family: Arial, sans-serif; line-height: 1.6;">
        <h2>Welcome to ${courseName}</h2>
        <p><strong>User:</strong> ${user.name} (${user.email})</p>
        <p><strong>Course:</strong> ${courseName}</p>
        <p>We're excited to have you on board!</p>
      </div>
      ` // html
    );

    // Send notification to admin
    await sendEmail(
      "New Course Purchase Notification", // subject
      adminEmail, // to
      `
      <div style="font-family: Arial, sans-serif; line-height: 1.6;">
        <h2>New Course Purchase</h2>
        <p><strong>User:</strong> ${user.name} (${user.email})</p>
        <p><strong>Course:</strong> ${courseName}</p>
        <p>Please verify this purchase in the admin panel.</p>
      </div>
      ` // html
    );

    return { success: true, message: "Emails sent successfully" };
  } catch (error) {
    console.error("Email sending failed:", error);
    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "User enrolled but email notifications failed"
    );
  }
};
const sendBroadcastEmail = async (
  userId: string,
  payload: { subject: string; message: string },
  files?: Express.Multer.File[]
) => {
  // Validate payload
  if (!payload?.subject || !payload?.message) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Subject and message are required"
    );
  }

  // Verify admin user
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  // Get all subscribers first (quick operation)
  const subscribers = await prisma.subscription.findMany({
    where: { isAgreed: true },
  });
  console.log(subscribers, "subscribers");

  if (subscribers.length === 0) {
    throw new ApiError(httpStatus.NOT_FOUND, "No subscribers found");
  }

  console.log(`Starting broadcast to ${subscribers.length} subscribers`);

  // Track failed/successful emails
  const results: {
    email: string;
    success: boolean;
    error?: string;
  }[] = [];

  const DELAY_BETWEEN_EMAILS_MS = 1000;

  for (const [index, subscriber] of subscribers.entries()) {
    try {
      console.log(
        `[${index + 1}/${subscribers.length}] Sending to: ${subscriber.email}`
      );

      const result = await sendEmail(
        payload.subject,
        subscriber.email,
        `
        ${payload.message}
        <p style="margin-top: 30px; color: #6b7280; font-size: 14px;">
          You're receiving this email because you subscribed to our newsletter.
          <br>
          <a href="${config.frontend_url}/contact" style="color: #4f46e5;">Unsubscribe</a>
        </p>
        `,
        files
      );

      results.push({ email: subscriber.email, success: true });
      console.log(`✅ Sent to ${subscriber.email}`);

      if (index < subscribers.length - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, DELAY_BETWEEN_EMAILS_MS)
        );
      }
    } catch (error) {
      console.error(`❌ Failed to send to ${subscriber.email}:`, error);
      results.push({
        email: subscriber.email,
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  const successful = results.filter((r) => r.success).length;
  console.log(
    `📊 Broadcast complete. Success: ${successful}/${subscribers.length}`
  );

  // Optionally save results to DB in a separate transaction
  // await prisma.broadcastLog.create({
  //   data: {
  //     userId,
  //     subject: payload.subject,
  //     totalRecipients: subscribers.length,
  //     successfulCount: successful,
  //     failedCount: subscribers.length - successful,
  //   },
  // });

  return {
    success: true,
    message: `Emails sent (${successful}/${subscribers.length} successful)`,
    details: results,
  };
};
export const EmailService = {
  sendWelcomeEmail,
  sendBroadcastEmail,
};