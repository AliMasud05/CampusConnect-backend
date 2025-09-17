import { Enrollment } from "./../../../../node_modules/.prisma/client/index.d";
//create strip payment service

import prisma from "../../../shared/prisma";
import ApiError from "../../../errors/ApiErrors";
import httpStatus from "http-status";
import { stripe } from "../../utils/stripe";
import { paymentStatusEnum, Resource } from "@prisma/client";
import { capturePayPalOrder, createPayPalOrder, verifyPaypalPayment } from "../../utils/paypal";
import { sendEmail } from "../../utils/sendEmail";
import { sendAdminEmail } from "../../utils/sendAdminEmail";
import { createResourcePaypalOrder, verifyResourcePaypalPayment } from "../../utils/resourcePaypal";

interface EnrollmentPayload {
  userId: string;
  courseId: string;
  paymentMethodId?: string;
  paypalOrderId?: string;
}

const createStripPayment = async (
  userId: string,
  amount: number,
  payload: any
) => {
  console.log(amount, "amount from stripe");

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      email: true,
      name: true,
      street: true,
      city: true,
      postalCode: true,
      houseNumber: true,
      enrollments: {
        select: {
          courseId: true, // Changed to select courseId to check enrollment
          course: {
            select: {
              title: true,
              discount: true,
            },
          },
        },
      },
    },
  });

  console.log(user, "user");

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  // Check if user is already enrolled in this course
  const isAlreadyEnrolled = user.enrollments.some(
    (enrollment) => enrollment.courseId === payload.courseId
  );

  if (isAlreadyEnrolled) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "User already enrolled in this course"
    );
  }

  // Fetch the course
  const course = await prisma.course.findUnique({
    where: { id: payload.courseId },
  });

  if (!course) {
    throw new ApiError(httpStatus.NOT_FOUND, "Course not found");
  }

  const coursePrice = amount.toFixed(2);

  // Start a transaction block
  const transaction = await prisma.$transaction(async (tx) => {
    try {
      // Create Stripe PaymentIntent
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(Number(coursePrice) * 100),
        currency: "eur",
        payment_method: payload.paymentMethodId,
        description: `Payment for course ${course.id}`,
        confirm: true,
        off_session: true,
      });

      console.log(paymentIntent, "paymentIntent");

      // Check if payment was successful
      if (paymentIntent.status !== "succeeded") {
        throw new Error(`Payment failed with status: ${paymentIntent.status}`);
      }

      // Only send emails if payment succeeded
      // Send welcome email to user
      await sendEmail(
        "🎉 You're enrolled! Your course is ready to start",
        user.email,
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; margin-top:10px;">
          <p style="margin-bottom:10px;">Hello ${user.name},</p>
          <p>Great news — you've successfully enrolled in:</p>
          <p><strong>👉 ${course.title}</strong></p>
          <p>You can now access the course anytime through your User Dashboard:</p>
          <p style="text-align: center;">
            <a href="https://hk-academy.com/user-dashboard" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Go to Dashboard</a>
          </p>
          <p><strong>Here's what you can do next:</strong></p>
          <ul>
            <li>Start with the first module and move at your own pace.</li>
            <li>Track your progress as you go through the lessons.</li>
            <li>Revisit completed modules anytime for review.</li>
          </ul>
          <p><strong>💡 Tip:</strong> Once you've completed at least 80% of the course, you'll be able to leave a review to share your experience with other learners.</p>
          <p>If you have any questions or run into issues, don't hesitate to contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
          <p>We're excited to see you progress — let's get started! 🚀</p>
          <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
          <p>Haris Kovacevic<br>Founder, HK Academy</p>
          <p>
            📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
            🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
          </p>
        </div>
        `
      );

      // Send email to admin for new enrollment
      await sendAdminEmail(
        "New Enrollment Notification",
        "contact@hk-academy.com",
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>New Enrollment</h2>
          <p><strong>User:</strong> ${user.name} (${user.email})</p>
          <p><strong>Course:</strong> ${course.title}</p>
          <p><strong>Amount:</strong> ${coursePrice}</p>
        </div>
        `
      );

      // Create payment record
      const payment = await tx.payment.create({
        data: {
          courseId: course.id,
          paymentMethod: "Stripe",
          paymentStatus: paymentStatusEnum.SUCCEEDED,
          paymentAmount: Number(coursePrice),
          transactionId: paymentIntent.id,
          userId: payload.userId,
        },
      });

      // Create enrollment
      const enrollment = await tx.enrollment.create({
        data: {
          userId: payload.userId,
          courseId: payload.courseId,
          Amount: Number(coursePrice),
          discount: course.discount,
          paymentStatus: paymentStatusEnum.SUCCEEDED,
        },
      });

      return {
        payment,
        name: user.name,
        email: user.email,
        street: user.street,
        city: user.city,
        postcode: user.postalCode,
        houseNumber: user.houseNumber,
        courseName: course.title,
        discount: course.discount,
      };
    } catch (stripeError: any) {
      // If Stripe fails, the transaction will automatically roll back
      // No emails will be sent and no database records will be created
      throw new ApiError(
        httpStatus.PAYMENT_REQUIRED,
        `Stripe payment failed: ${stripeError.message}`
      );
    }
  });

  return transaction;
};


//paypal payment
const createPaypalPayment = async (
  userId: string,
  amount:number,
  courseId: string
): Promise<{ paypalOrder: any }> => {
  console.log(
    "Starting createPaypalPayment for user:",
    userId,
    amount,
    "course:",
    courseId
  );

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  try {
    // Check if enrollment already exists (outside transaction)
    const existingEnrollment = await prisma.enrollment.findFirst({
      where: {
        userId: userId,

        courseId: courseId,
      },
    });

    if (existingEnrollment) {
      console.error(
        "Enrollment already exists for user:",
        userId,
        "course:",
        courseId
      );
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "You are already enrolled in this course"
      );
    }

    const course = await prisma.course.findFirst({
      where: { id: courseId },
    });

    if (!course) {
      console.error("Course not found:", courseId);
      throw new ApiError(httpStatus.NOT_FOUND, "Course not found");
    }

    const coursePrice = amount.toFixed(2);
    console.log("Calculated course price:", coursePrice);

    // Only create PayPal order - no enrollment yet
    const paypalOrder = await createPayPalOrder(coursePrice, userId);
    console.log("Created PayPal order:", paypalOrder.orderId);

    // Create payment record with PENDING status
    await prisma.payment.create({
      data: {
        courseId: course.id,
        paymentMethod: "PayPal",
        paymentStatus: "PENDING", // Changed to PENDING
        paymentAmount: Number(coursePrice),
        transactionId: paypalOrder.orderId,
        userId: userId,
      },
    });

    console.log("Payment record created with PENDING status");
    return { paypalOrder };
  } catch (error) {
    console.error("Error in createPaypalPayment:", error);

    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "Payment processing failed",
      typeof error === "object" && error !== null && "message" in error
        ? (error as { message?: string }).message
        : undefined
    );
  }
};

// New function to handle successful payment completion
const completePaypalPayment = async (
  paypalOrderId: string
): Promise<{ enrollment: any }> => {
  console.log("hit complete paypal payment");
  console.log("Completing PayPal payment for order:", paypalOrderId);

  try {
    const transaction = await prisma.$transaction(

      
      
      async (prisma) => {
        //verify paypal payment
        const paypalOrder = await verifyPaypalPayment(paypalOrderId);
          if (
            !paypalOrder ||
            (paypalOrder.status !== "APPROVED" &&
              paypalOrder.status !== "CREATED")
          ) {
            throw new ApiError(
              httpStatus.BAD_REQUEST,
              "PayPal order is not ready for capture"
            );
          }
          console.log("PayPal order is ready for capture", paypalOrder);
          //capture paypal order
const { captureId, fullResponse } = await capturePayPalOrder(paypalOrderId);
if (!fullResponse || fullResponse.status !== "COMPLETED") {
  throw new ApiError(
    httpStatus.BAD_REQUEST,
    "PayPal payment was not completed"
  );
}
        // Find the pending payment
        const payment = await prisma.payment.findFirst({
          where: {
            transactionId: paypalOrderId,
            paymentStatus: "PENDING",
          },
          include: {
            course: true,
            user: true,
          },
        });

        if (!payment) {
          throw new ApiError(
            httpStatus.NOT_FOUND,
            "Payment not found or already processed"
          );
        }

        // Double-check enrollment doesn't exist
        const existingEnrollment = await prisma.enrollment.findFirst({
          where: {
            userId: payment.userId,
            courseId: payment.courseId,
          },
        });

        if (existingEnrollment) {
          throw new ApiError(
            httpStatus.BAD_REQUEST,
            "User is already enrolled in this course"
          );
        }

        // Update payment status to SUCCEEDED
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            paymentStatus: "SUCCEEDED",
            ...(paypalOrderId && { transactionId: paypalOrderId }),
          },
        });

        // Create enrollment only after successful payment
        const enrollment = await prisma.enrollment.create({
          data: {
            userId: payment.userId,
            courseId: payment.courseId,
            Amount: payment.paymentAmount,
            paymentStatus: "SUCCEEDED",
          },
        });

        console.log("Created enrollment:", enrollment.id);

        // Send welcome email to user
        await sendEmail(
          "🎉 You’re enrolled! Your course is ready to start",
          payment.user.email,
          `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
  <p style="margin-bottom:10px;">Hello ${payment.user.name},</p>
  <p>Great news — you’ve successfully enrolled in:</p>
  <p><strong>👉 ${payment.course.title}</strong></p>
  <p>You can now access the course anytime through your User Dashboard:</p>
  <p style="text-align: center;">
    <a href="https://hk-academy.com/user-dashboard" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Go to Dashboard</a>
  </p>
  <p><strong>Here’s what you can do next:</strong></p>
  <ul>
    <li>Start with the first module and move at your own pace.</li>
    <li>Track your progress as you go through the lessons.</li>
    <li>Revisit completed modules anytime for review.</li>
  </ul>
  <p><strong>💡 Tip:</strong> Once you’ve completed at least 80% of the course, you’ll be able to leave a review to share your experience with other learners.</p>
  <p>If you have any questions or run into issues, don’t hesitate to contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
  <p>We’re excited to see you progress — let’s get started! 🚀</p>
  <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
  <p>Haris Kovacevic<br>Founder, HK Academy</p>
  <p>
    📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
    🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
  </p>
</div>
        `
        );
        console.log("Welcome email sent");

        // Send email to admin for new enrollment
        await sendAdminEmail(
          "New Enrollment Notification",
          "contact@hk-academy.com",
          `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>New Enrollment</h2>
          <p><strong>User:</strong> ${payment.user.name} (${payment.user.email})</p>
          <p><strong>Course:</strong> ${payment.course.title}</p>
          <p><strong>Amount:</strong> ${payment.paymentAmount}</p>
        </div>
        `
        );
        console.log("Admin notification email sent");

        return { enrollment,captureId };
      },
      {
        timeout: 30000, // Increase timeout to 30 seconds
        maxWait: 35000, // Maximum time to wait for a transaction to start
      }
    );

    console.log("Payment completion transaction successful");
    return transaction;
  } catch (error) {
    console.error("Error in completePaypalPayment:", error);

    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "Payment completion failed",
      typeof error === "object" && error !== null && "message" in error
        ? (error as { message?: string }).message
        : undefined
    );
  }
};



// Function to handle payment cancellation/failure
const cancelPaypalPayment = async (paypalOrderId: string): Promise<void> => {
  console.log("Cancelling PayPal payment for order:", paypalOrderId);

  try {
    await prisma.payment.updateMany({
      where: {
        transactionId: paypalOrderId,
        paymentStatus: "PENDING",
      },
      data: {
        paymentStatus: "FAILED",
      },
    });

    console.log("Payment marked as FAILED");
  } catch (error) {
    console.error("Error cancelling PayPal payment:", error);
    // Don't throw error here as this is cleanup
  }
};



////



const createResourceStripPayment = async (payload: any) => {
  const user = await prisma.user.findUnique({
    where: {
      id: payload.userId,
    },
    select: {
      email: true,
      name: true,
      street: true,
      city: true,
      postalCode: true,
      houseNumber: true,
      resourceEnrollments: {
        select: {
          resourceId: true,
          resource: {
            select: {
              title: true,
              discount: true,
            },
          },
        },
      },
    },
  });
  console.log(payload, "payload");
  console.log(user, "user");

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  // Check if user is already enrolled in this resource
  const isAlreadyEnrolled = user.resourceEnrollments.some(
    (enrollment) => enrollment.resourceId === payload.resourceId
  );

  if (isAlreadyEnrolled) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "User already enrolled in this resource"
    );
  }

  // Fetch the resource
  const resource = await prisma.resource.findUnique({
    where: { id: payload.resourceId },
  });

  if (!resource) {
    throw new ApiError(httpStatus.NOT_FOUND, "Resource not found");
  }

  const price = Number(payload.amount);

  if (isNaN(price) || price <= 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Resource price must be a positive number"
    );
  }

  // Start a transaction block
  const transaction = await prisma.$transaction(async (tx) => {
    try {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(price * 100),
        currency: "eur",
        payment_method: payload.paymentMethodId,
        description: `Payment for resource ${resource.id}`,
        confirm: true,
        off_session: true,
      });

      console.log(paymentIntent, "paymentIntent");

      // Check if payment was successful
      if (paymentIntent.status !== "succeeded") {
        throw new Error(`Payment failed with status: ${paymentIntent.status}`);
      }

      // Create payment record
      const payment = await tx.resoursePayment.create({
        data: {
          resourceId: resource.id,
          paymentMethod: "Stripe",
          paymentStatus: paymentStatusEnum.SUCCEEDED,
          paymentAmount: price,
          transactionId: paymentIntent.id,
          userId: payload.userId,
        },
      });

      // Create enrollment
      const enrollment = await tx.resourceEnrollment.create({
        data: {
          userId: payload.userId,
          resourceId: payload.resourceId,
          Amount: price,
          paymentStatus: paymentStatusEnum.SUCCEEDED,
        },
      });

      // Only send emails if payment succeeded
      await sendEmail(
        "🎉 You're enrolled! Your resource is ready to start",
        user.email,
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
          <p style="margin-bottom:10px;">Hello ${user.name},</p>
          <p>Great news — you've successfully enrolled in:</p>
          <p><strong>👉 ${resource.title}</strong></p>
          <p>You can now access the resource anytime through your User Dashboard:</p>
          <p style="text-align: center;">
            <a href="https://hk-academy.com/user-dashboard" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Go to Dashboard</a>
          </p>
          <p><strong>Here's what you can do next:</strong></p>
          <ul>
            <li>Start with the first module and move at your own pace.</li>
            <li>Track your progress as you go through the lessons.</li>
            <li>Revisit completed modules anytime for review.</li>
          </ul>
          <p>If you have any questions or run into issues, don't hesitate to contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
          <p>We're excited to see you progress — let's get started! 🚀</p>
          <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
          <p>Haris Kovacevic<br>Founder, HK Academy</p>
          <p>
            📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
            🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
          </p>
        </div>
        `
      );

      // Send email to admin for new enrollment
      await sendEmail(
        "New Resource Enrollment Notification",
        "contact@hk-academy.com",
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>New Enrollment</h2>
          <p><strong>User:</strong> ${user.name} (${user.email})</p>
          <p><strong>Resource:</strong> ${resource.title}</p>
          <p><strong>Amount:</strong> ${price}</p>
        </div>
        `
      );

      return { payment, enrollment };
    } catch (stripeError: any) {
      // If Stripe fails, the transaction will automatically roll back
      // No emails will be sent and no database records will be created
      throw new ApiError(
        httpStatus.PAYMENT_REQUIRED,
        `Stripe payment failed: ${stripeError.message}`
      );
    }
  });

  return transaction;
};


//start paypal resource payment

const createResourcePaypalPayment = async (
  userId: string,
  resourceId: string,
  amount: number
): Promise<{ paypalOrder: any }> => {
  console.log(
    "Starting createResourcePaypalPayment for user:",
    userId,
    "resource:",
    resourceId,
    "amount:",
    amount
  );

  try {
    // Use a single query to get user and check enrollment
    const [user, existingEnrollment, resource] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
      }),
      prisma.resourceEnrollment.findFirst({
        where: {
          userId: userId,
          resourceId: resourceId,
        },
      }),
      prisma.resource.findFirst({
        where: { id: resourceId },
        select: {
          id: true,
          title: true,
          price: true,
        },
      }),
    ]);

    if (!user) {
      throw new ApiError(httpStatus.NOT_FOUND, "User not found");
    }

    if (existingEnrollment) {
      console.error(
        "Resource enrollment already exists for user:",
        userId,
        "resource:",
        resourceId
      );
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "You already have access to this resource"
      );
    }

    if (!resource) {
      console.error("Resource not found:", resourceId);
      throw new ApiError(httpStatus.NOT_FOUND, "Resource not found");
    }

    const resourcePrice = Number(amount);
    if (isNaN(amount) || amount <= 0) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "Resource price must be a positive number"
      );
    }

    console.log("Resource price:", resourcePrice);

    // Create PayPal order
    const paypalOrder = await createResourcePaypalOrder(
      resourcePrice.toFixed(2),
      userId,
      resource.id
    );
    console.log("Created PayPal order:", paypalOrder.orderId);

    // Create payment record with PENDING status
    await prisma.resoursePayment.create({
      data: {
        resourceId: resource.id,
        paymentMethod: "PayPal",
        paymentStatus: "PENDING",
        paymentAmount: resourcePrice,
        transactionId: paypalOrder.orderId,
        userId: userId,
      },
    });

    console.log("Resource payment record created with PENDING status");
    return { paypalOrder };
  } catch (error) {
    console.error("Error in createResourcePaypalPayment:", error);

    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "Payment processing failed",
      error instanceof Error ? error.message : undefined
    );
  }
};

// Complete resource PayPal payment
const completeResourcePaypalPayment = async (
  paypalOrderId: string
): Promise<{ enrollment: any }> => {
  console.log("Completing resource PayPal payment for order:", paypalOrderId);

  try {
    // Verify and capture PayPal payment
    const paypalOrder = await verifyResourcePaypalPayment(paypalOrderId);
    if (
      !paypalOrder ||
      (paypalOrder.status !== "APPROVED" && paypalOrder.status !== "CREATED")
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "PayPal order is not ready for capture"
      );
    }

    const { captureId, fullResponse } = await capturePayPalOrder(paypalOrderId);
    if (!fullResponse || fullResponse.status !== "COMPLETED") {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        "PayPal payment was not completed"
      );
    }

    // Use transaction to ensure data consistency
    const result = await prisma.$transaction(async (tx) => {
      // Find and lock the pending payment
      const payment = await tx.resoursePayment.findFirst({
        where: {
          transactionId: paypalOrderId,
          paymentStatus: "PENDING",
        },
        include: {
          resource: true,
          user: true,
        },
      });

      if (!payment) {
        throw new ApiError(
          httpStatus.NOT_FOUND,
          "Payment not found or already processed"
        );
      }

      // Double-check enrollment doesn't exist
      const existingEnrollment = await tx.resourceEnrollment.findFirst({
        where: {
          userId: payment.userId,
          resourceId: payment.resourceId,
        },
      });

      if (existingEnrollment) {
        throw new ApiError(
          httpStatus.BAD_REQUEST,
          "User already has access to this resource"
        );
      }

      // Update payment status to SUCCEEDED
      await tx.resoursePayment.update({
        where: { id: payment.id },
        data: {
          paymentStatus: "SUCCEEDED",
          transactionId: paypalOrderId,
        },
      });

      // Create resource enrollment only after successful payment
      const enrollment = await tx.resourceEnrollment.create({
        data: {
          userId: payment.userId,
          resourceId: payment.resourceId,
          Amount: payment.paymentAmount,
          paymentStatus: "SUCCEEDED",
        },
      });

      console.log("Created resource enrollment:", enrollment.id);

      return { payment, enrollment };
    });

    // Send emails only after successful transaction
    const emailPromises = [
      sendEmail(
        "🎉 You're enrolled! Your resource is ready to start",
        result.payment.user.email,
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
          <p style="margin-bottom:10px;">Hello ${result.payment.user.name},</p>
          <p>Great news — you've successfully enrolled in:</p>
          <p><strong>👉 ${result.payment.resource.title}</strong></p>
          <p>You can now access the resource anytime through your User Dashboard:</p>
          <p style="text-align: center;">
            <a href="https://hk-academy.com/user-dashboard" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Go to Dashboard</a>
          </p>
          <p><strong>Here's what you can do next:</strong></p>
          <ul>
            <li>Start with the first module and move at your own pace.</li>
            <li>Track your progress as you go through the lessons.</li>
            <li>Revisit completed modules anytime for review.</li>
          </ul>
          <p>If you have any questions or run into issues, don't hesitate to contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
          <p>We're excited to see you progress — let's get started! 🚀</p>
          <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
          <p>Haris Kovacevic<br>Founder, HK Academy</p>
          <p>
            📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
            🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
          </p>
        </div>
        `
      ),
      sendEmail(
        "New Resource Enrollment Notification",
        "contact@hk-academy.com",
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>New Resource Enrollment</h2>
          <p><strong>User:</strong> ${result.payment.user.name} (${result.payment.user.email})</p>
          <p><strong>Resource:</strong> ${result.payment.resource.title}</p>
          <p><strong>Amount:</strong> ${result.payment.paymentAmount}</p>
          <p><strong>Payment Method:</strong> PayPal</p>
          <p><strong>Transaction ID:</strong> ${paypalOrderId}</p>
        </div>
        `
      ),
    ];

    // Send emails asynchronously but don't wait for them
    Promise.all(emailPromises)
      .then(() => {
        console.log("Resource enrollment emails sent successfully");
      })
      .catch((emailError) => {
        console.error("Resource enrollment email sending failed:", emailError);
        // Don't throw error - email failure shouldn't affect the payment completion
      });

    return { enrollment: result.enrollment };
  } catch (error) {
    console.error("Error in completeResourcePaypalPayment:", error);

    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "Resource payment completion failed",
      error instanceof Error ? error.message : undefined
    );
  }
};

// Cancel resource PayPal payment
const cancelResourcePaypalPayment = async (
  paypalOrderId: string
): Promise<void> => {
  console.log("Cancelling resource PayPal payment for order:", paypalOrderId);

  try {
    await prisma.resoursePayment.updateMany({
      where: {
        transactionId: paypalOrderId,
        paymentStatus: "PENDING",
      },
      data: {
        paymentStatus: "FAILED",
      },
    });

    console.log("Resource payment marked as FAILED");
  } catch (error) {
    console.error("Error cancelling resource PayPal payment:", error);
    // Don't throw error here as this is cleanup
  }
};


//end resource paypal payment
// 
const createFreeCoursePayment = async (userId: string, payload: any) => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  // Start a transaction block to handle database operations
  const transaction = await prisma.$transaction(async (prisma) => {
    // Fetch the cart for the given user ID and include the related cart items and their products
    const course = await prisma.course.findFirst({
      where: { id: payload.courseId },
    });

    if (!course) {
      throw new ApiError(httpStatus.NOT_FOUND, "Course not found");
    }
    const uniqueEnrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: userId,
          courseId: payload.courseId,
        },
      },
    });
    if (uniqueEnrollment) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Course already enrolled");
    }

    // Create the order data
    const EnrollmentData = {
      userId: userId,
      courseId: payload.courseId,
      Amount: 0,
    };

    // Create the enrollment
    const enrollment = await prisma.enrollment.create({
      data: EnrollmentData,
    });

    // Now create the Stripe PaymentIntent (this is the step that interacts with Stripe)
    try {
      

      // Only create the payment record in the database after the Stripe payment is successful
      const payment = await prisma.payment.create({
        data: {
          courseId: course.id,
          paymentMethod: "Stripe",
          paymentStatus: paymentStatusEnum.SUCCEEDED,
          paymentAmount: 0,
          transactionId: "free course",
          userId: userId,
        },
      });

      // Update the enrollment status to "Paid" after successful payment
      await prisma.enrollment.update({
        where: { id: enrollment.id },
        data: { paymentStatus: paymentStatusEnum.SUCCEEDED },
      });
      //send welcome email to user
      await sendEmail(
        "🎉 You’re enrolled! Your course is ready to start", // subject
        user.email, // to
        `
              <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
  <p style="margin-bottom:10px;">Hello ${user.name},</p>
  <p>Great news — you’ve successfully enrolled in:</p>
  <p><strong>👉 ${course.title}</strong></p>
  <p>You can now access the course anytime through your User Dashboard:</p>
  <p style="text-align: center;">
    <a href="https://hk-academy.com/user-dashboard" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Go to Dashboard</a>
  </p>
  <p><strong>Here’s what you can do next:</strong></p>
  <ul>
    <li>Start with the first module and move at your own pace.</li>
    <li>Track your progress as you go through the lessons.</li>
    <li>Revisit completed modules anytime for review.</li>
  </ul>
  <p><strong>💡 Tip:</strong> Once you’ve completed at least 80% of the course, you’ll be able to leave a review to share your experience with other learners.</p>
  <p>If you have any questions or run into issues, don’t hesitate to contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
  <p>We’re excited to see you progress — let’s get started! 🚀</p>
    <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
  <p>Haris Kovacevic<br>Founder, HK Academy</p>
  <p>
    📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
    🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
  </p>
</div>
        ` // html
      );
        // Send email to admin for new enrollment
      await sendEmail(
        "New Enrollment Notification", // subject
        "contact@hk-academy.com", // to
        // "morshedalimasud28@gmail.com", // to
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>New Enrollment</h2>
          <p><strong>User:</strong> ${user.name} (${user.email})</p>
          <p><strong>Course:</strong> ${course.title}</p>
          <p><strong>Amount:</strong> Free</p>
        </div>
        ` // html
      );
 
      return {
        payment,
        name: user.name,
        email: user.email,
        street: user.street,
        city: user.city,
        postcode: user.postalCode,
        houseNumber: user.houseNumber,
        courseName: course.title,
      };
    } catch (stripeError: any) {
      // If Stripe fails, rollback everything, including the order and order items
      throw new Error(`Stripe payment failed: ${stripeError.message}`);
    }
  });

  return transaction;
};

const createFreeResourcePayment = async (userId: string, payload: any) => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  // Start a transaction block to handle database operations
  const transaction = await prisma.$transaction(async (prisma) => {
    // Fetch the resource
    const resource = await prisma.resource.findUnique({
      where: { id: payload.resourceId },
    });

    if (!resource) {
      throw new ApiError(httpStatus.NOT_FOUND, "Resource not found");
    }

    // Check if user is already enrolled in this resource using findFirst
    const existingEnrollment = await prisma.resourceEnrollment.findFirst({
      where: {
        userId: userId,
        resourceId: payload.resourceId,
      },
    });

    if (existingEnrollment) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Resource already enrolled");
    }

    // Create the enrollment data
    const EnrollmentData = {
      userId: userId,
      resourceId: payload.resourceId,
      Amount: 0,
      paymentStatus: paymentStatusEnum.SUCCEEDED, // Set payment status directly
    };

    // Create the enrollment
    const enrollment = await prisma.resourceEnrollment.create({
      data: EnrollmentData,
    });

    try {
      // Create the payment record in the database
      const payment = await prisma.resoursePayment.create({
        data: {
          resourceId: resource.id,
          paymentMethod: "Free",
          paymentStatus: paymentStatusEnum.SUCCEEDED,
          paymentAmount: 0,
          transactionId: "free-resource-" + Date.now(), // Add timestamp for uniqueness
          userId: userId,
        },
      });

      // No need to update enrollment status since we set it directly during creation

      // Send welcome email to user
      await sendEmail(
        "🎉 You're enrolled! Your resource is ready to start",
        user.email,
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px;">
          <p style="margin-bottom:10px;">Hello ${user.name},</p>
          <p>Great news — you've successfully enrolled in:</p>
          <p><strong>👉 ${resource.title}</strong></p>
          <p>You can now access the resource anytime through your User Dashboard:</p>
          <p style="text-align: center;">
            <a href="https://hk-academy.com/user-dashboard" style="background-color: #007bff; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">🔗 Go to Dashboard</a>
          </p>
          <p><strong>Here's what you can do next:</strong></p>
          <ul>
            <li>Start with the resource and move at your own pace.</li>
            <li>Revisit the resource anytime for review.</li>
          </ul>
          <p>If you have any questions or run into issues, don't hesitate to contact us at <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a>.</p>
          <p>We're excited to see you progress — let's get started! 🚀</p>
          <p style="margin-top:10px; margin-bottom:10px;">Kind regards,</p>
          <p>Haris Kovacevic<br>Founder, HK Academy</p>
          <p>
            📧 <a href="mailto:contact@hk-academy.com" style="color: #007bff; text-decoration: none;">contact@hk-academy.com</a><br>
            🌐 <a href="https://hk-academy.com" style="color: #007bff; text-decoration: none;">https://hk-academy.com</a>
          </p>
        </div>
        `
      );

      // Send email to admin for new enrollment
      await sendEmail(
        "New Resource Enrollment Notification",
        "contact@hk-academy.com",
        `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>New Free Resource Enrollment</h2>
          <p><strong>User:</strong> ${user.name} (${user.email})</p>
          <p><strong>Resource:</strong> ${resource.title}</p>
          <p><strong>Amount:</strong> Free</p>
        </div>
        `
      );

      return {
        payment,
        name: user.name,
        email: user.email,
        street: user.street,
        city: user.city,
        postcode: user.postalCode,
        houseNumber: user.houseNumber,
        resourceName: resource.title,
      };
    } catch (error: any) {
      // If anything fails, the transaction will automatically roll back
      throw new Error(`Free resource enrollment failed: ${error.message}`);
    }
  });

  return transaction;
};

export const StripePaymentService = {
  createStripPayment,
  createPaypalPayment,
  createResourceStripPayment,
  createResourcePaypalPayment,
  completeResourcePaypalPayment,
  cancelResourcePaypalPayment,
  createFreeCoursePayment,
  completePaypalPayment,
  cancelPaypalPayment,
  createFreeResourcePayment,
};
