// scripts/view-backup.ts
import fs from "fs";

interface BackupData {
  [key: string]: any[];
}

function viewBackup() {
  try {
    // Check if backup file exists
    if (!fs.existsSync("backup_data.json")) {
      console.log('❌ No backup file found. Run "npm run backup" first.');
      return;
    }

    const backup: BackupData = JSON.parse(
      fs.readFileSync("backup_data.json", "utf8")
    );

    console.log("📊 BACKUP SUMMARY:");
    console.log("==================");

    // Show summary of all tables
    let totalRecords = 0;
    for (const [table, records] of Object.entries(backup)) {
      console.log(`📋 ${table}: ${records.length} records`);
      totalRecords += records.length;
    }

    console.log("\n📦 TOTAL RECORDS:", totalRecords);
    console.log("\n🔍 First record from each table:");
    console.log("===============================");

    // Show sample data from each table
    for (const [table, records] of Object.entries(backup)) {
      if (records.length > 0) {
        console.log(`\n${table.toUpperCase()}:`);
        console.log(JSON.stringify(records[0], null, 2));
        if (records.length > 1) {
          console.log(`... and ${records.length - 1} more records`);
        }
      }
    }
  } catch (error) {
    console.error("❌ Error reading backup:", error);
  }
}

viewBackup();
