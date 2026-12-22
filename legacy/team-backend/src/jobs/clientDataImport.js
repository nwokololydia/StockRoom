import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { PrismaClient } from "@prisma/client";
import XLSX from "xlsx";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

const excelPath = path.join(
  process.env.USERPROFILE,
  "Downloads",
  "KBM_ITEMMASTER_17NOV.xlsx"
);

const reportPath = path.resolve(
  __dirname,
  "../../../reports/client-data-import-report.csv"
);

const companyId = 1;
const actor = "client-data-import";

const sites = [
  { column: "QTY_GP", siteId: 1, siteName: "Hyderabad" },
  { column: "QTY_SC", siteId: 2, siteName: "Bangalore" },
  { column: "QTY_SN", siteId: 3, siteName: "Delhi" },
  { column: "QTY_UK", siteId: 4, siteName: "Chennai" },
  { column: "QTY_KP", siteId: 5, siteName: "Guntur" },
];

const connection = new IORedis({
  host: "127.0.0.1",
  port: 6379,
  maxRetriesPerRequest: null,
});

const queue = new Queue("client-data-import", {
  connection,
});

let closing = false;

async function closeConnections() {
  if (closing) return;
  closing = true;

  await worker.close();
  await queue.close();
  await connection.quit();
  await prisma.$disconnect();
}

const worker = new Worker(
  "client-data-import",
  async () => {
    console.log("Starting database import...");

    if (!fs.existsSync(excelPath)) {
      throw new Error(`Excel file not found: ${excelPath}`);
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new Error(`Company ${companyId} not found`);
    }

    for (const site of sites) {
      const found = await prisma.site.findFirst({
        where: {
          id: site.siteId,
          companyId,
        },
      });

      if (!found) {
        throw new Error(
          `Site ${site.siteName} not found for company ${companyId}`
        );
      }
    }

    const workbook = XLSX.readFile(excelPath);
    const sheet = workbook.Sheets["ITEMMASTER"];

    if (!sheet) {
      throw new Error("ITEMMASTER sheet not found");
    }

    const rows = XLSX.utils.sheet_to_json(sheet, {
      defval: null,
    });

    console.log("Total Excel rows:", rows.length);

    if (rows.length !== 6512) {
      throw new Error(
        `Expected 6512 rows but found ${rows.length}`
      );
    }

    const requiredHeaders = [
      "ITEM_NAME",
      "QTY_GP",
      "QTY_SC",
      "QTY_SN",
      "QTY_UK",
      "QTY_KP",
    ];

    const actualHeaders = Object.keys(rows[0] ?? {});

    for (const header of requiredHeaders) {
      if (!actualHeaders.includes(header)) {
        throw new Error(`Missing Excel header: ${header}`);
      }
    }

    const report = [];

    let loaded = 0;
    let skipped = 0;

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const excelRow = index + 2;

      const itemName = String(row.ITEM_NAME ?? "").trim();
      const code = `EXCEL-ROW-${excelRow}`;

      if (!itemName) {
        skipped++;

        report.push({
          excelRow,
          itemName: "",
          code,
          status: "skipped",
          reason: "Missing item name",
        });

        continue;
      }

      try {
        const existingVariant = await prisma.itemVariant.findFirst({
          where: {
            companyId,
            code,
          },
        });

        if (existingVariant) {
          skipped++;

          report.push({
            excelRow,
            itemName,
            code,
            status: "skipped",
            reason: "Variant already imported",
          });

          continue;
        }

        await prisma.$transaction(async (tx) => {
          const item = await tx.item.create({
            data: {
              name: itemName,
              companyId,
            },
          });

          await tx.itemVariant.create({
            data: {
              code,
              name: itemName,
              companyId,
              itemId: item.id,
            },
          });
        });

        loaded++;

        report.push({
          excelRow,
          itemName,
          code,
          status: "loaded",
          reason: "Item and variant created",
        });
      } catch (error) {
        skipped++;

        report.push({
          excelRow,
          itemName,
          code,
          status: "skipped",
          reason: error.message ?? "Database import failed",
        });
      }
    }

    const summary = {
      total: rows.length,
      loaded,
      skipped,
    };

    fs.mkdirSync(path.dirname(reportPath), {
      recursive: true,
    });

    const escapeCsv = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const header = [
      "Excel Row",
      "Item Name",
      "Variant Code",
      "Status",
      "Reason",
    ].map(escapeCsv).join(",");

    const csvRows = report.map((entry) =>
      [
        entry.excelRow,
        entry.itemName,
        entry.code,
        entry.status,
        entry.reason,
      ].map(escapeCsv).join(",")
    );

    fs.writeFileSync(
      reportPath,
      [header, ...csvRows].join("\n"),
      "utf8"
    );

    console.log("Import summary:", summary);
    console.log("CSV report saved:", reportPath);
    console.log("Report data rows:", csvRows.length);

    return summary;
  },
  {
    connection,
    concurrency: 1,
  }
);

worker.on("completed", async (job, result) => {
  console.log("Database import completed!");
  console.log("Result:", result);
  await closeConnections();
});

worker.on("failed", async (job, error) => {
  console.error("Database import failed:", error.message);
  await closeConnections();
});

async function startJob() {
  await worker.waitUntilReady();

  await queue.add(
    "import-client-data",
    {},
    {
      removeOnComplete: true,
      removeOnFail: true,
    }
  );

  console.log("Database import job added to queue.");
}

startJob().catch(async (error) => {
  console.error("Could not start import:", error.message);
  await closeConnections();
});