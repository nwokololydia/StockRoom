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
  "../../../reports/client-opening-stock-dry-run.csv"
);

const siteQuantityColumns = [
  { column: "QTY_GP", siteName: "Hyderabad" },
  { column: "QTY_SC", siteName: "Bangalore" },
  { column: "QTY_SN", siteName: "Delhi" },
  { column: "QTY_UK", siteName: "Chennai" },
  { column: "QTY_KP", siteName: "Guntur" },
];

const extraColumns = [
  { column: "UOM", label: "UOM" },
  { column: "ALT_UOM", label: "Alternative UOM" },
  { column: "CONV", label: "Conversion" },
];

function escapeCsv(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function main() {
  console.log("Starting opening-stock dry run...");
  console.log("No database changes will be made.");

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
      `Expected 6512 rows but found ${rows.length}. Dry-run report not created.`
    );
  }

  const requiredHeaders = [
    "ITEM_NAME",
    "UOM",
    "ALT_UOM",
    "CONV",
    ...siteQuantityColumns.map((site) => site.column),
  ];

  const actualHeaders = Object.keys(rows[0] ?? {});

  for (const header of requiredHeaders) {
    if (!actualHeaders.includes(header)) {
      throw new Error(`Missing Excel header: ${header}`);
    }
  }

  const report = [];

  const summary = {
    totalRows: rows.length,
    positiveQuantities: 0,
    zeroQuantities: 0,
    negativeQuantities: 0,
    invalidQuantities: 0,
    missingQuantities: 0,
    eligibleRows: 0,
    rowsWithNegative: 0,
    rowsWithIssues: 0,
  };

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];

    const excelRow = index + 2;
    const itemName = String(row.ITEM_NAME ?? "").trim();

    const uom = row.UOM;
    const altUom = row.ALT_UOM;
    const conversion = row.CONV;

    const siteResults = [];
    const reasons = [];

    let rowHasPositive = false;
    let rowHasNegative = false;
    let rowHasIssue = false;

    for (const site of siteQuantityColumns) {
      const rawQuantity = row[site.column];

      if (
        rawQuantity === null ||
        rawQuantity === undefined ||
        rawQuantity === ""
      ) {
        summary.missingQuantities++;

        siteResults.push({
          siteName: site.siteName,
          quantity: "",
          result: "Missing quantity",
        });

        rowHasIssue = true;
        reasons.push(`Missing quantity at ${site.siteName}`);
        continue;
      }

      const quantity = Number(rawQuantity);

      if (!Number.isFinite(quantity)) {
        summary.invalidQuantities++;

        siteResults.push({
          siteName: site.siteName,
          quantity: rawQuantity,
          result: "Invalid quantity",
        });

        rowHasIssue = true;
        reasons.push(`Invalid quantity at ${site.siteName}`);
        continue;
      }

      if (quantity < 0) {
        summary.negativeQuantities++;
        rowHasNegative = true;

        siteResults.push({
          siteName: site.siteName,
          quantity,
          result: "Exclude - negative quantity (R11)",
        });

        reasons.push(`Negative quantity at ${site.siteName}`);
        continue;
      }

      if (quantity === 0) {
        summary.zeroQuantities++;

        siteResults.push({
          siteName: site.siteName,
          quantity,
          result: "Zero - no movement needed",
        });

        continue;
      }

      summary.positiveQuantities++;
      rowHasPositive = true;

      if (
        Math.abs(
          quantity * 1000 - Math.round(quantity * 1000)
        ) > 1e-8
      ) {
        siteResults.push({
          siteName: site.siteName,
          quantity,
          result: "Review - more than 3 decimal places",
        });

        rowHasIssue = true;
        reasons.push(
          `More than 3 decimal places at ${site.siteName}`
        );
        continue;
      }

      siteResults.push({
        siteName: site.siteName,
        quantity,
        result: "Eligible positive quantity",
      });
    }

    if (!itemName) {
      rowHasIssue = true;
      reasons.push("Missing item name");
    }

    if (!String(uom ?? "").trim()) {
      rowHasIssue = true;
      reasons.push("Missing primary UOM");
    }

    if (
      conversion !== null &&
      conversion !== "" &&
      (!Number.isFinite(Number(conversion)) ||
        Number(conversion) <= 0)
    ) {
      rowHasIssue = true;
      reasons.push("Invalid conversion value");
    }

    if (rowHasNegative) {
      summary.rowsWithNegative++;
    }

    if (rowHasIssue) {
      summary.rowsWithIssues++;
    }

    if (rowHasPositive && !rowHasIssue) {
      summary.eligibleRows++;
    }

    const originalFields = extraColumns.map(
      (field) => row[field.column]
    );

    report.push({
      excelRow,
      itemName,
      uom,
      altUom,
      conversion,
      originalFields,
      siteResults,
      reason: reasons.length
        ? reasons.join("; ")
        : "Dry-run checks passed",
    });
  }

  const headers = [
    "Excel Row",
    "Item Name",
    ...extraColumns.map((field) => field.label),
    "Reason",
    ...siteQuantityColumns.flatMap((site) => [
      `${site.siteName} Quantity`,
      `${site.siteName} Result`,
    ]),
  ];

  const csvHeader = headers.map(escapeCsv).join(",");

  const csvRows = report.map((entry) => {
    const values = [
      entry.excelRow,
      entry.itemName,
      ...entry.originalFields,
      entry.reason,
    ];

    for (const site of siteQuantityColumns) {
      const result = entry.siteResults.find(
        (item) => item.siteName === site.siteName
      );

      values.push(
        result?.quantity ?? "",
        result?.result ?? "Not processed"
      );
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

  console.log("Dry-run summary:", summary);
  console.log("CSV report saved:", reportPath);
  console.log("Report data rows:", csvRows.length);
  console.log("Dry run completed. No database changes made.");
}

main();