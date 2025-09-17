// backup-data.ts
import { PrismaClient } from "@prisma/client";
import fs from "fs";

const prisma = new PrismaClient();

async function backupData() {
  try {
    console.log("Starting database backup...");

    const models = [
      "user",
      "course", // Added course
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
      "coupon",
      "couponUsage",
    ];

    const backup: any = {};

    for (const model of models) {
      try {
        // @ts-ignore
        const data = await prisma[model].findMany();
        backup[model] = data;
        console.log(`✓ Backed up ${data.length} records from ${model}`);
      } catch (error) {
        console.log(`✗ Skipping ${model}:`, (error as Error).message);
      }
    }

    fs.writeFileSync("backup_data.json", JSON.stringify(backup, null, 2));
    console.log("✅ Backup completed: backup_data.json");
  } catch (error) {
    console.error("❌ Backup error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

backupData();
