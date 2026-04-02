#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

function getScriptArgs() {
  if (process.argv.length > 2) {
    return process.argv.slice(2);
  }

  const npmArgvRaw = process.env.npm_config_argv;
  const scriptName = process.env.npm_lifecycle_event || "demo";

  if (!npmArgvRaw) {
    return [];
  }

  try {
    const parsed = JSON.parse(npmArgvRaw);
    const originalArgs = Array.isArray(parsed.original) ? parsed.original : [];
    const scriptIndex = originalArgs.indexOf(scriptName);

    if (scriptIndex === -1) {
      return [];
    }

    return originalArgs.slice(scriptIndex + 1).filter((arg) => arg !== "--");
  } catch {
    return [];
  }
}

const scriptArgs = getScriptArgs();
const demoArg = (scriptArgs[0] || "").trim();

if (!demoArg) {
  console.error("Usage: npm run demo <number>");
  process.exit(1);
}

const rootDir = path.resolve(__dirname, "..");
const demoDir = path.join(rootDir, "demo");

if (!fs.existsSync(demoDir) || !fs.statSync(demoDir).isDirectory()) {
  console.error(`Demo folder not found: ${demoDir}`);
  process.exit(1);
}

const prefixes = new Set([demoArg]);
if (/^\d+$/.test(demoArg)) {
  prefixes.add(demoArg.padStart(2, "0"));
}

const demoFiles = fs
  .readdirSync(demoDir)
  .filter((name) => fs.statSync(path.join(demoDir, name)).isFile());

const matches = demoFiles.filter((name) =>
  [...prefixes].some((prefix) => name.startsWith(prefix))
);

if (matches.length === 0) {
  const available = demoFiles.length ? demoFiles.join(", ") : "none";
  console.error(`No demo starts with "${demoArg}". Available: ${available}`);
  process.exit(1);
}

if (matches.length > 1) {
  console.error(
    `Multiple demos match "${demoArg}": ${matches.join(", ")}. Use a more specific prefix.`
  );
  process.exit(1);
}

const targetFile = path.join(demoDir, matches[0]);
const extraArgs = scriptArgs.slice(1);

const child = spawn(process.execPath, [targetFile, ...extraArgs], {
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
