#!/usr/bin/env node
// build-public-site.mjs — assembles the public documentation site by filtering internal-only content.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const configPath = path.join(root, "zensical.toml");
const configText = fs.readFileSync(configPath, "utf8");
const docsDirMatch = configText.match(/^\s*docs_dir\s*=\s*"([^"]+)"\s*$/m);
const docsDir = docsDirMatch?.[1] ?? "docs";
const docsRoot = path.join(root, docsDir);

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "smith-public-docs-"));

try {
  if (!fs.existsSync(docsRoot)) {
    throw new Error(`Configured docs_dir does not exist: ${docsDir}`);
  }

  const tempDocs = path.join(tempRoot, docsDir);
  fs.cpSync(docsRoot, tempDocs, { recursive: true });
  fs.copyFileSync(configPath, path.join(tempRoot, "zensical.toml"));

  execFileSync(path.join(root, "scripts", "docs", "docs-container.sh"), [tempRoot, "build"], {
    cwd: root,
    stdio: "inherit",
  });

  const siteDir = path.join(tempRoot, "site");
  const targetSite = path.join(root, "site");
  fs.rmSync(targetSite, { recursive: true, force: true });
  fs.cpSync(siteDir, targetSite, { recursive: true });
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

console.log("Public docs site build completed.");
