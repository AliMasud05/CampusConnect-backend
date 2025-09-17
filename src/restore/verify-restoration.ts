// scripts/verify-restoration.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function verifyRestoration() {
  try {
    console.log("🔍 Verifying database restoration...");

    const models = [
      "user",
      "course",
      "module",
      "video",
      "videoResource",
      "learningData",
      "resource",
      "included",
      "enrollment",
      "resourceEnrollment",
      "payment",
      "resoursePayment",
      "review",
      "progress",
      "refund",
      "contact",
      "subscription",
      "file",
      "myResume",
    ];

    const results: { [key: string]: { count: number; status: string } } = {};

    for (const model of models) {
      try {
        // @ts-ignore
        const count = await prisma[model].count();
        results[model] = { count, status: "✅ OK" };
      } catch (error: any) {
        results[model] = { count: -1, status: `❌ Error: ${error.message}` };
      }
    }

    console.log("\n📊 RESTORATION VERIFICATION REPORT:");
    console.log("==================================");

    for (const [model, data] of Object.entries(results)) {
      console.log(
        `${model.padEnd(20)}: ${data.status} ${
          data.count >= 0 ? `(${data.count} records)` : ""
        }`
      );
    }
  } catch (error) {
    console.error("Verification error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

verifyRestoration();
