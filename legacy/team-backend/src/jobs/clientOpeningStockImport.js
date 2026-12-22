import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { PrismaClient, Prisma } from "@prisma/client";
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
  "../../../reports/client-opening-stock-import-report.csv"
);

const companyId = 1;
const actorPrefix = "opening-stock-import:";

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

const queue = new Queue("client-opening-stock-import", {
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

function escapeCsv(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function hasMoreThanThreeDecimals(quantity) {
  return (
    Math.abs(quantity * 1000 - Math.round(quantity * 1000)) >
    1e-7
  );
}

const worker = new Worker(
  "client-opening-stock-import",
  async () => {
    console.log("Starting opening-stock database import...");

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
      "UOM",
      "ALT_UOM",
      "CONV",
      ...sites.map((site) => site.column),
    ];

    const actualHeaders = Object.keys(rows[0] ?? {});

    for (const header of requiredHeaders) {
      if (!actualHeaders.includes(header)) {
        throw new Error(`Missing Excel header: ${header}`);
      }
    }

    // Read existing variants. Do not create Items or ItemVariants here.
    const variantCodes = rows.map(
      (_, index) => `EXCEL-ROW-${index + 2}`
    );

    const variants = await prisma.itemVariant.findMany({
      where: {
        companyId,
        code: { in: variantCodes },
      },
      select: {
        id: true,
        code: true,
      },
    });

    const variantMap = new Map(
      variants.map((variant) => [
        variant.code,
        variant.id,
      ])
    );

    console.log("Existing variants found:", variantMap.size);

    if (variantMap.size !== 6512) {
      throw new Error(
        `Expected 6512 variants but found ${variantMap.size}. Import stopped.`
      );
    }

    // Check previously imported opening-stock movements.
    const existingMovements = await prisma.movement.findMany({
      where: {
        companyId,
        actor: {
          startsWith: actorPrefix,
        },
      },
      select: {
        actor: true,
      },
    });

    const existingActors = new Set(
      existingMovements.map((movement) => movement.actor)
    );

    console.log(
      "Previously imported opening-stock movements:",
      existingActors.size
    );

    const report = [];

    const summary = {
      totalRows: rows.length,
      loaded: 0,
      corrected: 0,
      skipped: 0,
      movementsCreated: 0,
      positiveQuantities: 0,
      zeroQuantities: 0,
      negativeExcluded: 0,
      invalidQuantities: 0,
      missingQuantities: 0,
      precisionReview: 0,
      alreadyImported: 0,
    };

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const excelRow = index + 2;

      const itemName = String(row.ITEM_NAME ?? "").trim();
      const code = `EXCEL-ROW-${excelRow}`;
      const variantId = variantMap.get(code);

      const siteResults = [];
      const reasons = [];

      let rowLoaded = false;
      let rowNeedsReview = false;

      for (const site of sites) {
        const rawQuantity = row[site.column];

        if (
          rawQuantity === null ||
          rawQuantity === undefined ||
          rawQuantity === ""
        ) {
          summary.missingQuantities++;

          siteResults.push({
            quantity: "",
            result: "Missing quantity",
          });

          rowNeedsReview = true;
          reasons.push(`Missing quantity at ${site.siteName}`);
          continue;
        }

        const quantity = Number(rawQuantity);

        if (!Number.isFinite(quantity)) {
          summary.invalidQuantities++;

          siteResults.push({
            quantity: rawQuantity,
            result: "Invalid quantity",
          });

          rowNeedsReview = true;
          reasons.push(`Invalid quantity at ${site.siteName}`);
          continue;
        }

        if (quantity < 0) {
          summary.negativeExcluded++;

          siteResults.push({
            quantity,
            result: "Excluded - negative quantity (R11)",
          });

          reasons.push(`Negative quantity excluded at ${site.siteName}`);
          continue;
        }

        if (quantity === 0) {
          summary.zeroQuantities++;

          siteResults.push({
            quantity,
            result: "Zero - no movement required",
          });

          continue;
        }

        summary.positiveQuantities++;

        if (hasMoreThanThreeDecimals(quantity)) {
          summary.precisionReview++;

          siteResults.push({
            quantity,
            result: "Needs review - more than 3 decimals",
          });

          rowNeedsReview = true;
          reasons.push(
            `Precision review required at ${site.siteName}`
          );
          continue;
        }

        if (!variantId) {
          siteResults.push({
            quantity,
            result: "Skipped - variant not found",
          });

          rowNeedsReview = true;
          reasons.push(`Variant missing for ${site.siteName}`);
          continue;
        }

        const actor =
          `${actorPrefix}excel-row-${excelRow}:site-${site.siteId}`;

        if (existingActors.has(actor)) {
          summary.alreadyImported++;

          siteResults.push({
            quantity,
            result: "Skipped - already imported",
          });

          continue;
        }

        try {
          await prisma.movement.create({
            data: {
              companyId,
              siteId: site.siteId,
              variantId,
              quantity: new Prisma.Decimal(quantity.toString()),
              actor,
            },
          });

          existingActors.add(actor);

          summary.movementsCreated++;
          rowLoaded = true;

          siteResults.push({
            quantity,
            result: "Loaded",
          });
        } catch (error) {
          siteResults.push({
            quantity,
            result: "Skipped - database error",
          });

          rowNeedsReview = true;
          reasons.push(
            `Database error at ${site.siteName}: ${error.message}`
          );
        }
      }

      let rowStatus;

      if (rowLoaded) {
        rowStatus = "loaded";
        summary.loaded++;
      } else if (rowNeedsReview) {
        rowStatus = "needsReview";
        summary.skipped++;
      } else {
        rowStatus = "skipped";
        summary.skipped++;
      }

      if (!itemName) {
        rowStatus = "needsReview";
        reasons.push("Missing item name");
      }

      report.push({
        excelRow,
        itemName,
        code,
        uom: row.UOM,
        altUom: row.ALT_UOM,
        conversion: row.CONV,
        rowStatus,
        reason: reasons.join("; ") || "Processed successfully",
        siteResults,
      });

      if (index > 0 && (index + 1) % 500 === 0) {
        console.log(`Processed ${index + 1} Excel rows...`);
      }
    }

    const headers = [
      "Excel Row",
      "Item Name",
      "Variant Code",
      "UOM",
      "Alternative UOM",
      "Conversion",
      "Status",
      "Reason",
      ...sites.flatMap((site) => [
        `${site.siteName} Quantity`,
        `${site.siteName} Status`,
      ]),
    ];

    const csvHeader = headers.map(escapeCsv).join(",");

    const csvRows = report.map((entry) => {
      const values = [
        entry.excelRow,
        entry.itemName,
        entry.code,
        entry.uom,
        entry.altUom,
        entry.conversion,
        entry.rowStatus,
        entry.reason,
      ];

      for (const result of entry.siteResults) {
        values.push(result.quantity, result.result);
      }

      return values.map(escapeCsv).join(",");
    });

    fs.mkdirSync(path.dirname(reportPath), {
      recursive: true,
    });

    fs.writeFileSync(
      reportPath,
      [csvHeader, ...csvRows].join("\n"),
      "utf8"
    );

    console.log("Opening-stock import summary:", summary);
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
  console.log("Opening-stock import completed!");
  console.log("Result:", result);
  await closeConnections();
});

worker.on("failed", async (job, error) => {
  console.error("Opening-stock import failed:", error.message);
  await closeConnections();
});

async function startJob() {
  await worker.waitUntilReady();

  await queue.add(
    "import-opening-stock",
    {},
    {
      removeOnComplete: true,
      removeOnFail: true,
    }
  );

  console.log("Opening-stock import job added to queue.");
}

startJob().catch(async (error) => {
  console.error("Could not start import:", error.message);
  await closeConnections();
});