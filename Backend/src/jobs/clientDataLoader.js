import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import XLSX from "xlsx";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const excelPath = path.join(
  process.env.USERPROFILE,
  "Downloads",
  "KBM_ITEMMASTER_17NOV.xlsx"
);

const siteQuantityColumns = [
  { column: "QTY_GP", siteName: "Hyderabad" },
  { column: "QTY_SC", siteName: "Bangalore" },
  { column: "QTY_SN", siteName: "Delhi" },
  { column: "QTY_UK", siteName: "Chennai" },
  { column: "QTY_KP", siteName: "Guntur" },
];

const extraColumns = [
  { column: "GRP", label: "Group" },
  { column: "BRAND", label: "Brand" },
  { column: "UOM", label: "UOM" },
  { column: "ALT_UOM", label: "Alternative UOM" },
  { column: "CONV", label: "Conversion" },
  { column: "RATE", label: "Rate" },
  { column: "HSN", label: "HSN" },
  { column: "SUPP", label: "Supplier" },
];

const reportPath = path.resolve(
  __dirname,
  "../../../reports/client-data-load-report.csv"
);

const connection = new IORedis({
  host: "127.0.0.1",
  port: 6379,
  maxRetriesPerRequest: null,
});

const queue = new Queue("client-data-loader", {
  connection,
});

const worker = new Worker(
  "client-data-loader",
  async () => {
    console.log("Starting Excel validation...");

    if (!fs.existsSync(excelPath)) {
      throw new Error(`Excel file not found: ${excelPath}`);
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
        `Expected 6512 rows but found ${rows.length}. Report not created.`
      );
    }

    const report = rows.map((row, index) => {
      const excelRowNumber = index + 2;
      const itemName = String(row.ITEM_NAME ?? "").trim();
      const uom = String(row.UOM ?? "").trim();
      const conversion = row.CONV;

      const issues = [];
      const siteResults = [];

      if (!itemName) {
        issues.push("Missing item name");
      }

      if (!uom) {
        issues.push("Missing UOM");
      }

      if (
        conversion !== null &&
        conversion !== "" &&
        (!Number.isFinite(Number(conversion)) ||
          Number(conversion) <= 0)
      ) {
        issues.push("Invalid conversion value");
      }

      for (const site of siteQuantityColumns) {
        const rawQuantity = row[site.column];

        if (
          rawQuantity === null ||
          rawQuantity === undefined ||
          rawQuantity === ""
        ) {
          siteResults.push({
            site: site.siteName,
            quantity: null,
            status: "missing",
          });
          continue;
        }

        const quantity = Number(rawQuantity);

        if (!Number.isFinite(quantity)) {
          siteResults.push({
            site: site.siteName,
            quantity: null,
            status: "invalid",
          });
          issues.push(`Invalid quantity for ${site.siteName}`);
        } else if (quantity < 0) {
          siteResults.push({
            site: site.siteName,
            quantity,
            status: "negative - exclude",
          });
        } else if (quantity === 0) {
          siteResults.push({
            site: site.siteName,
            quantity,
            status: "zero",
          });
        } else {
          siteResults.push({
            site: site.siteName,
            quantity,
            status: "positive - eligible",
          });
        }
      }

      const negativeSites = siteResults
        .filter((site) => site.status === "negative - exclude")
        .map((site) => site.site);

      const reasons = [...issues];

      if (negativeSites.length > 0) {
        reasons.push(
          `Negative quantities excluded at: ${negativeSites.join(", ")}`
        );
      }

      const originalFields = {};

      for (const field of extraColumns) {
        originalFields[field.column] = row[field.column];
      }

      return {
        row: excelRowNumber,
        itemName,
        status: issues.length > 0 ? "needs review" : "ready",
        reason: reasons.length > 0
          ? reasons.join("; ")
          : "Validation passed",
        originalFields,
        siteResults,
      };
    });

    const summary = {
      total: report.length,
      ready: report.filter((r) => r.status === "ready").length,
      needsReview: report.filter(
        (r) => r.status === "needs review"
      ).length,
      leftOut: report.filter((r) => r.status === "left out").length,
    };

    fs.mkdirSync(path.dirname(reportPath), {
      recursive: true,
    });

    const escapeCsv = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csvHeader = [
      "Excel Row",
      "Item Name",
      "Status",
      "Reason",
      ...extraColumns.map((field) => field.label),
      "Hyderabad Quantity",
      "Hyderabad Status",
      "Bangalore Quantity",
      "Bangalore Status",
      "Delhi Quantity",
      "Delhi Status",
      "Chennai Quantity",
      "Chennai Status",
      "Guntur Quantity",
      "Guntur Status",
    ].map(escapeCsv).join(",");

    const csvRows = report.map((r) => {
      const getSite = (name) =>
        r.siteResults.find((site) => site.site === name);

      const hyderabad = getSite("Hyderabad");
      const bangalore = getSite("Bangalore");
      const delhi = getSite("Delhi");
      const chennai = getSite("Chennai");
      const guntur = getSite("Guntur");

      const extraValues = extraColumns.map(
        (field) => r.originalFields[field.column]
      );

      return [
        r.row,
        r.itemName,
        r.status,
        r.reason,
        ...extraValues,
        hyderabad?.quantity,
        hyderabad?.status,
        bangalore?.quantity,
        bangalore?.status,
        delhi?.quantity,
        delhi?.status,
        chennai?.quantity,
        chennai?.status,
        guntur?.quantity,
        guntur?.status,
      ].map(escapeCsv).join(",");
    });

    fs.writeFileSync(
      reportPath,
      [csvHeader, ...csvRows].join("\n"),
      "utf8"
    );

    console.log("Validation summary:", summary);
    console.log("CSV report saved:", reportPath);
    console.log("Report data rows:", csvRows.length);

    return summary;
  },
  {
    connection,
  }
);

let closing = false;

async function closeConnections() {
  if (closing) return;
  closing = true;

  await worker.close();
  await queue.close();
  await connection.quit();
}

worker.on("completed", async (job, result) => {
  console.log("Validation completed!");
  console.log("Result:", result);
  await closeConnections();
});

worker.on("failed", async (job, error) => {
  console.error("Validation failed:", error.message);
  await closeConnections();
});

async function startJob() {
  await worker.waitUntilReady();
  await queue.add("validate-client-data", {});
  console.log("Validation job added to queue.");
}

startJob().catch(async (error) => {
  console.error("Could not start job:", error.message);
  await closeConnections();
});
