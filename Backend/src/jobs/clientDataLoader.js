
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

      if (!itemName) {
        return {
          row: excelRowNumber,
          itemName,
          status: "left out",
          reason: "Missing item name",
        };
      }

      if (!uom) {
        return {
          row: excelRowNumber,
          itemName,
          status: "left out",
          reason: "Missing UOM",
        };
      }

      return {
        row: excelRowNumber,
        itemName,
        status: "ready",
        reason: "Valid row; not loaded into database yet",
      };
    });

    const summary = {
      total: report.length,
      ready: report.filter((r) => r.status === "ready").length,
      leftOut: report.filter((r) => r.status === "left out").length,
    };

    fs.mkdirSync(path.dirname(reportPath), {
      recursive: true,
    });

    const csvHeader = "Excel Row,Item Name,Status,Reason\n";

    const csvRows = report.map((r) =>
      [r.row, r.itemName, r.status, r.reason]
        .map((value) =>
          `"${String(value).replace(/"/g, '""')}"`
        )
        .join(",")
    );

    fs.writeFileSync(
      reportPath,
      csvHeader + csvRows.join("\n"),
      "utf8"
    );

    console.log("Validation summary:", summary);
    console.log("CSV report saved:", reportPath);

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