// restore-data.ts
import { PrismaClient } from "@prisma/client";
import fs from "fs";

const prisma = new PrismaClient();

async function restoreData() {
  try {
    console.log("Starting data restoration...");

    if (!fs.existsSync("backup_data.json")) {
      console.log("❌ No backup file found. Run backup first.");
      return;
    }

    const backup = JSON.parse(fs.readFileSync("backup_data.json", "utf8"));

    for (const [model, records] of Object.entries(backup)) {
      if (Array.isArray(records) && records.length > 0) {
        console.log(`Restoring ${records.length} records to ${model}...`);

        try {
          // @ts-ignore
          await prisma[model].createMany({
            data: records,
            skipDuplicates: true,
          });
          console.log(`✓ Restored ${records.length} records to ${model}`);
        } catch (error) {
          console.log(
            `✗ Error with createMany for ${model}, trying individual creates...`
          );

          // Fallback to individual creates
          for (const record of records as any[]) {
            try {
              // @ts-ignore
              await prisma[model].create({ data: record });
            } catch (individualError) {
              console.log(
                `✗ Failed to create record in ${model}:`,
                individualError
              );
            }
          }
        }
      }
    }

    console.log("✅ Data restoration completed!");
  } catch (error) {
    console.error("❌ Restoration error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

restoreData();
