import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const wranglerBin = resolve(projectRoot, "node_modules/wrangler/bin/wrangler.js");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function runWrangler(args) {
  console.log(`\n> wrangler ${args.join(" ")}`);

  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    stdio: "inherit",
  });

  if (result.error) {
    throw new Error(`Command failed to start: wrangler ${args.join(" ")}\n${result.error.message}`);
  }

  if (result.status !== 0) {
    const error = new Error(`wrangler ${args[0]} exited with status ${result.status ?? 1}`);
    error.exitCode = result.status ?? 1;
    throw error;
  }
}

function printUsage() {
  console.log(
    [
      "Usage: node ./scripts/pull-local-d1-from-remote.mjs --config <path> --persist-to <path> [--database <name>] [--env <name>] [--output <path>]",
      "",
      "Refresh a local Wrangler D1 state directory by exporting the configured remote D1 database and importing that SQL into local state.",
    ].join("\n"),
  );
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      help: { type: "boolean", default: false },
      config: { type: "string" },
      "persist-to": { type: "string" },
      database: { type: "string", default: "pensieve-db" },
      env: { type: "string" },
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

if (!values.config) fail("Missing required argument: --config");
if (!values["persist-to"]) fail("Missing required argument: --persist-to");

const configPath = resolve(process.cwd(), values.config);
const persistToPath = resolve(process.cwd(), values["persist-to"]);
const keepOutput = Boolean(values.output);
const outputPath = values.output
  ? resolve(process.cwd(), values.output)
  : resolve(dirname(persistToPath), "tmp", `${values.database}.remote.sql`);

mkdirSync(dirname(outputPath), { recursive: true });

const wranglerFlags = ["--config", configPath];
if (values.env) {
  wranglerFlags.push("--env", values.env);
}

try {
  runWrangler(["whoami"]);
  runWrangler([
    "d1",
    "export",
    values.database,
    "--remote",
    "--output",
    outputPath,
    ...wranglerFlags,
  ]);

  rmSync(persistToPath, { force: true, recursive: true });

  runWrangler([
    "d1",
    "execute",
    values.database,
    "--local",
    "--persist-to",
    persistToPath,
    "--file",
    outputPath,
    ...wranglerFlags,
  ]);
} catch (error) {
  if (!error.exitCode) console.error(error.message);
  process.exitCode = error.exitCode ?? 1;
} finally {
  if (!keepOutput) {
    rmSync(outputPath, { force: true });
  }
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

console.log(
  [
    "",
    `Local D1 refreshed from remote '${values.database}'.`,
    ...(keepOutput ? [`- SQL export: ${outputPath}`] : []),
    `- Local state: ${persistToPath}`,
  ].join("\n"),
);
