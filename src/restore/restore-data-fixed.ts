// scripts/restore-data-fixed.ts
import { PrismaClient } from "@prisma/client";
import fs from "fs";

const prisma = new PrismaClient();

// CORRECT RESTORE ORDER BASED ON FOREIGN KEY DEPENDENCIES
const RESTORE_ORDER = [
  "user", // Independent
  "course", // Independent
  "module", // Depends on course
  "video", // Depends on module
  "videoResource", // Depends on video
  "learningData", // Depends on course
  "resource", // Independent
  "included", // Depends on resource
  "enrollment", // Depends on user and course
  "resourceEnrollment", // Depends on user and resource
  "payment", // Depends on user and course
  "resoursePayment", // Depends on user and resource
  "review", // Depends on user and course
  "progress", // Depends on user, video, and enrollment
  "refund", // Depends on enrollment
  "contact", // Independent
  "subscription", // Independent
  "file", // Independent
  "myResume", // Independent
];

async function restoreData() {
  try {
    console.log("Starting data restoration with proper order...");

    if (!fs.existsSync("backup_data.json")) {
      console.log("❌ No backup file found. Run backup first.");
      return;
    }

    const backup = JSON.parse(fs.readFileSync("backup_data.json", "utf8"));

    // Validate critical tables
    if (!backup.course || !Array.isArray(backup.course)) {
      console.log(
        "❌ CRITICAL ERROR: 'course' table missing or invalid in backup. Cannot proceed with restoration."
      );
      return;
    }

    // Log backup contents
    console.log("\n📊 Backup contents:");
    for (const model of RESTORE_ORDER) {
      if (backup[model] && Array.isArray(backup[model])) {
        console.log(`   ${model.padEnd(20)}: ${backup[model].length} records`);
      } else {
        console.log(`   ${model.padEnd(20)}: Not found in backup`);
      }
    }

    // Restore tables in correct order
    for (const model of RESTORE_ORDER) {
      if (
        backup[model] &&
        Array.isArray(backup[model]) &&
        backup[model].length > 0
      ) {
        console.log(
          `\n🔧 Restoring ${backup[model].length} records to ${model}...`
        );

        try {
          // Clean data to match current schema
          const cleanData = backup[model].map((record: any) => {
            const cleanRecord = { ...record };

            // Handle refundStatus enum
            if (model === "refund" && cleanRecord.refundStatus) {
              // Map string to enum value
              const status = cleanRecord.refundStatus.toUpperCase();
              if (["PENDING", "APPROVED", "REJECTED"].includes(status)) {
                cleanRecord.refundStatus = status;
              } else {
                console.log(
                  `⚠️ Invalid refundStatus value '${cleanRecord.refundStatus}' in refund record. Setting to PENDING.`
                );
                cleanRecord.refundStatus = "PENDING";
              }
            }

            // Remove isAgreed from subscription
            if (model === "subscription") {
              delete cleanRecord.isAgreed;
            }

            // Ensure DateTime fields are properly formatted
            const dateFields = [
              "createdAt",
              "updatedAt",
              "enrolledAt",
              "completedAt",
              "lastWatched",
              "paymentDate",
              "releaseDate",
              "expiresAt",
            ];
            dateFields.forEach((field) => {
              if (
                cleanRecord[field] &&
                typeof cleanRecord[field] === "string"
              ) {
                const date = new Date(cleanRecord[field]);
                cleanRecord[field] = isNaN(date.getTime()) ? new Date() : date;
              }
            });

            return cleanRecord;
          });

          // @ts-ignore
          const result = await prisma[model].createMany({
            data: cleanData,
            skipDuplicates: true,
          });

          console.log(
            `✅ Successfully restored ${result.count} records to ${model}`
          );
        } catch (error) {
          console.log(
            `⚠️ Error with createMany for ${model}: ${(error as Error).message}`
          );
          console.log(`Trying individual creates...`);

          let successCount = 0;
          for (const record of backup[model] as any[]) {
            try {
              const cleanRecord = { ...record };

              // Handle refundStatus enum
              if (model === "refund" && cleanRecord.refundStatus) {
                const status = cleanRecord.refundStatus.toUpperCase();
                if (["PENDING", "APPROVED", "REJECTED"].includes(status)) {
                  cleanRecord.refundStatus = status;
                } else {
                  console.log(
                    `⚠️ Invalid refundStatus value '${cleanRecord.refundStatus}' in refund record. Setting to PENDING.`
                  );
                  cleanRecord.refundStatus = "PENDING";
                }
              }

              // Remove isAgreed from subscription
              if (model === "subscription") {
                delete cleanRecord.isAgreed;
              }

              // Fix date fields
              const dateFields = [
                "createdAt",
                "updatedAt",
                "enrolledAt",
                "completedAt",
                "lastWatched",
                "paymentDate",
                "releaseDate",
                "expiresAt",
              ];
              dateFields.forEach((field) => {
                if (
                  cleanRecord[field] &&
                  typeof cleanRecord[field] === "string"
                ) {
                  const date = new Date(cleanRecord[field]);
                  cleanRecord[field] = isNaN(date.getTime())
                    ? new Date()
                    : date;
                }
              });

              // @ts-ignore
              await prisma[model].create({ data: cleanRecord });
              successCount++;
            } catch (individualError) {
              if ((individualError as any).code === "P2002") {
                // Duplicate record, skip it
                successCount++;
              } else {
                console.log(
                  `❌ Failed to create record in ${model}: ${
                    (individualError as Error).message
                  }`
                );
              }
            }
          }

          console.log(
            `⏩ Partially restored ${successCount}/${backup[model].length} records to ${model}`
          );
        }
      } else {
        console.log(`📭 No records to restore for ${model}`);
      }
    }

    console.log(
      "\n🎉 Data restoration completed! Check above for any partial restorations."
    );
  } catch (error) {
    console.error("❌ Restoration error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

// Verification function
async function verifyRestoration() {
  try {
    console.log("\n🔍 Verifying restoration...");

    const counts: { [key: string]: number } = {};

    for (const model of RESTORE_ORDER) {
      try {
        // @ts-ignore
        const count = await prisma[model].count();
        counts[model] = count;
      } catch (error) {
        counts[model] = -1;
      }
    }

    console.log("\n📊 Restoration Verification:");
    console.log("==========================");
    for (const [model, count] of Object.entries(counts)) {
      if (count === -1) {
        console.log(`❌ ${model.padEnd(20)}: Error accessing table`);
      } else {
        console.log(`✅ ${model.padEnd(20)}: ${count} records`);
      }
    }
  } catch (error) {
    console.error("Verification error:", error);
  }
}

// Run restoration and verification
restoreData().then(verifyRestoration);
