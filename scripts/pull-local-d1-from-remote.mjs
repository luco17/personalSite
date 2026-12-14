import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const cfBin = resolve(projectRoot, "node_modules/.bin/cf");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function runCf(args, { capture = false } = {}) {
  if (!capture) {
    console.log(`\n> cf ${args.join(" ")}`);
  }

  const result = spawnSync(cfBin, args, {
    cwd: projectRoot,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });

  if (result.error) {
    throw new Error(`Command failed to start: cf ${args.join(" ")}\n${result.error.message}`);
  }

  if (result.status !== 0) {
    const error = new Error(`cf ${args[0]} exited with status ${result.status ?? 1}`);
    error.exitCode = result.status ?? 1;
    throw error;
  }

  return result.stdout ?? "";
}

function queryRemote(databaseId, sql) {
  const out = runCf(["-q", "d1", "query", databaseId, "--sql", sql], { capture: true });
  const parsed = JSON.parse(out);
  return parsed[0]?.results ?? [];
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function quoteIdent(name) {
  return `"${String(name).replaceAll('"', '""')}"`;
}

function printUsage() {
  console.log(
    [
      "Usage: node ./scripts/pull-local-d1-from-remote.mjs --database-id <uuid> --persist-to <path> [--output <path>]",
      "",
      "Refresh a local Cloudflare D1 state directory by copying schema and rows from the remote D1 database via cf.",
    ].join("\n"),
  );
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      help: { type: "boolean", default: false },
      "database-id": { type: "string" },
      "persist-to": { type: "string" },
      output: { type: "string" },
    },
    allowPositionals: false,
  }));
} catch (error) {
  fail(error.message);
}

if (values.help) {
  printUsage();
  process.exit(0);
}

const databaseId = values["database-id"];
if (!databaseId) fail("Missing required argument: --database-id");
if (!values["persist-to"]) fail("Missing required argument: --persist-to");

const persistToPath = resolve(process.cwd(), values["persist-to"]);
const outputPath = values.output ? resolve(process.cwd(), values.output) : null;

try {
  runCf(["auth", "whoami"]);

  console.log(`\nFetching schema and rows from remote D1 ${databaseId}...`);
  const objects = queryRemote(
    databaseId,
    `SELECT type, name, sql FROM sqlite_master
     WHERE sql IS NOT NULL
       AND name NOT LIKE 'sqlite_%'
       AND name NOT LIKE '_cf_%'
     ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 WHEN 'trigger' THEN 2 ELSE 3 END, name;`,
  );

  const statements = [];
  const tables = objects.filter((obj) => obj.type === "table");
  const extras = objects.filter((obj) => obj.type !== "table");

  for (const table of tables) {
    statements.push(`${table.sql.trim().replace(/;$/, "")};`);
  }

  for (const table of tables) {
    const rows = queryRemote(databaseId, `SELECT * FROM ${quoteIdent(table.name)};`);
    for (const row of rows) {
      const cols = Object.keys(row);
      const colList = cols.map(quoteIdent).join(", ");
      const valList = cols.map((col) => sqlLiteral(row[col])).join(", ");
      statements.push(`INSERT INTO ${quoteIdent(table.name)} (${colList}) VALUES (${valList});`);
    }
  }

  for (const extra of extras) {
    statements.push(`${extra.sql.trim().replace(/;$/, "")};`);
  }

  const sqlDump = `${statements.join("\n")}\n`;
  if (outputPath) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, sqlDump, "utf8");
  }

  rmSync(persistToPath, { force: true, recursive: true });
  mkdirSync(persistToPath, { recursive: true });

  console.log(`\nImporting ${statements.length} SQL statements into local D1...`);
  runCf(
    ["-q", "d1", "raw", databaseId, "--local", "--persist-to", persistToPath, "--sql", sqlDump],
    { capture: true },
  );
} catch (error) {
  if (!error.exitCode) console.error(error.message);
  process.exitCode = error.exitCode ?? 1;
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

console.log(
  [
    "",
    `Local D1 refreshed from remote '${databaseId}'.`,
    ...(outputPath ? [`- SQL export: ${outputPath}`] : []),
    `- Local state: ${persistToPath}`,
  ].join("\n"),
);
