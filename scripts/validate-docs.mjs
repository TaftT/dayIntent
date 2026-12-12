#!/usr/bin/env node
// Validates the docs protocol (docs/protocol.md): frontmatter on protocol docs and docs/files.json.
// No dependencies. Usage: node scripts/validate-docs.mjs [--strict] [--root <dir>]
// Exit code 1 on errors (or on warnings with --strict).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { expectedFor, parseFrontmatter } from "./lib/protocol.mjs";

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const rootIdx = args.indexOf("--root");
const root = resolve(rootIdx >= 0 ? args[rootIdx + 1] : ".");

const errors = [];
const warnings = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FEATURE_STATUS = ["idea", "planned", "in-progress", "done"];
const STATUSES = {
  project: ["active", "archived"],
  architecture: ["draft", "current", "outdated"],
  feature: FEATURE_STATUS,
  plan: FEATURE_STATUS,
  handoff: ["draft", "final"],
  decision: ["proposed", "accepted", "superseded", "deprecated"],
  debt: ["open", "resolved"],
};
const KNOWN_FIELDS = new Set([
  "id", "type", "title", "status", "depends_on", "files",
  "feature", "date", "commit", "supersedes",
]);

// ---------- helpers ----------

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const rel = (p) => relative(root, p).split("\\").join("/");

function blobSha(path) {
  try {
    return execFileSync("git", ["hash-object", "--", path], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function gitFiles() {
  try {
    // Tracked files plus new files not yet added, so unregistered new source files are caught before commit.
    return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return null;
  }
}

// ---------- validate docs ----------

const docFiles = walk(join(root, "docs"))
  .map(rel)
  .filter((p) => p.endsWith(".md"))
  .filter((p) => expectedFor(p) !== null || /^docs\/(architecture|features|decisions|technical-debt)\//.test(p));

const docs = []; // { path, data, exp }
const idOwner = new Map();

for (const path of docFiles) {
  const exp = expectedFor(path);
  if (!exp) {
    err(path, "unexpected location. Allowed: docs/project.md, docs/architecture/<topic>.md, docs/features/<id>/{requirements,plan,handoff}.md, docs/decisions/ADR-NNN-<slug>.md, docs/technical-debt/<id>.md");
    continue;
  }
  const parsed = parseFrontmatter(readFileSync(join(root, path), "utf8"));
  if (parsed.error) {
    err(path, parsed.error);
    continue;
  }
  const { data } = parsed;
  docs.push({ path, data, exp });

  for (const key of ["id", "type", "title", "status"]) {
    if (!data[key] || Array.isArray(data[key])) err(path, `"${key}" is required and must be a single value`);
  }
  for (const key of Object.keys(data)) {
    if (!KNOWN_FIELDS.has(key)) warn(path, `unknown field "${key}" (see docs/protocol.md)`);
  }
  if (typeof data.id === "string") {
    if (!ID_RE.test(data.id)) err(path, `id "${data.id}" must be kebab-case (a-z, 0-9, -)`);
    if (data.id !== exp.id) err(path, `id should be "${exp.id}" for this location, found "${data.id}"`);
    if (idOwner.has(data.id)) err(path, `duplicate id "${data.id}" (also in ${idOwner.get(data.id)})`);
    else idOwner.set(data.id, path);
  }
  if (data.type && data.type !== exp.type) err(path, `type should be "${exp.type}" for this location, found "${data.type}"`);
  const allowed = STATUSES[exp.type];
  if (data.status && allowed && !allowed.includes(data.status)) {
    err(path, `status "${data.status}" is not valid for type ${exp.type}. Allowed: ${allowed.join(", ")}`);
  }
  if (exp.type === "decision" && !/^ADR-\d{3,}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(exp.decisionName)) {
    err(path, "decision file names must look like ADR-001-short-title.md");
  }
  if (exp.type === "handoff" || exp.type === "decision") {
    if (!data.date) err(path, '"date" is required (YYYY-MM-DD)');
  }
  if (data.date && !DATE_RE.test(data.date)) err(path, `date "${data.date}" must be YYYY-MM-DD`);
  for (const key of ["depends_on", "files"]) {
    if (key in data && !Array.isArray(data[key])) err(path, `"${key}" must be a list`);
  }
  if ((exp.type === "plan" || exp.type === "handoff") && data.feature !== exp.feature) {
    err(path, `"feature" must be "${exp.feature}" for this location, found "${data.feature ?? ""}"`);
  }
}

const featureIds = new Set(docs.filter((d) => d.exp.type === "feature").map((d) => d.data.id));
const decisionIds = new Set(docs.filter((d) => d.exp.type === "decision").map((d) => d.data.id));

for (const { path, data, exp } of docs) {
  if (exp.type === "plan" || exp.type === "handoff") {
    if (!featureIds.has(exp.feature)) err(path, `no docs/features/${exp.feature}/requirements.md to go with this file`);
  }
  if (exp.type === "debt" && data.feature && !featureIds.has(data.feature)) {
    err(path, `feature "${data.feature}" does not exist`);
  }
  for (const dep of Array.isArray(data.depends_on) ? data.depends_on : []) {
    if (!featureIds.has(dep)) err(path, `depends_on "${dep}" is not a feature id`);
  }
  for (const f of Array.isArray(data.files) ? data.files : []) {
    if (!existsSync(join(root, f))) err(path, `files: "${f}" does not exist`);
  }
  if (data.supersedes && !decisionIds.has(data.supersedes)) {
    err(path, `supersedes "${data.supersedes}" is not a decision id`);
  }
}

if (!existsSync(join(root, "docs/project.md"))) err("docs/project.md", "missing");

// ---------- validate docs/files.json ----------

const registryPath = "docs/files.json";
let registry = null;
if (!existsSync(join(root, registryPath))) {
  err(registryPath, "missing");
} else {
  try {
    registry = JSON.parse(readFileSync(join(root, registryPath), "utf8"));
  } catch (e) {
    err(registryPath, `not valid JSON: ${e.message}`);
  }
}

if (registry) {
  if (registry.version !== 1) err(registryPath, `"version" must be 1`);
  if (!registry.files || typeof registry.files !== "object" || Array.isArray(registry.files)) {
    err(registryPath, `"files" must be an object keyed by repo path`);
  } else {
    for (const [path, entry] of Object.entries(registry.files)) {
      const where = `${registryPath} [${path}]`;
      if (path.includes("\\") || path.startsWith("/")) err(where, "key must be a repo-relative path with forward slashes");
      const exists = existsSync(join(root, path));
      if (!exists) err(where, "file does not exist");
      if (typeof entry.summary !== "string" || entry.summary.trim() === "") err(where, `"summary" is required`);
      if (!Array.isArray(entry.responsibilities) || entry.responsibilities.length === 0 || entry.responsibilities.length > 5 ||
          !entry.responsibilities.every((r) => typeof r === "string" && r.trim() !== "")) {
        err(where, `"responsibilities" must be a list of 1 to 5 non-empty strings`);
      }
      if (typeof entry.module !== "string" || entry.module.trim() === "") err(where, `"module" is required`);
      if (!Array.isArray(entry.features)) err(where, `"features" must be a list (use [] for none)`);
      else for (const f of entry.features) if (!featureIds.has(f)) err(where, `feature "${f}" does not exist`);
      if (typeof entry.blobSha !== "string" || !/^[0-9a-f]{40}$/.test(entry.blobSha)) {
        warn(where, `"blobSha" missing or not a 40-character SHA`);
      } else if (exists) {
        const current = blobSha(path);
        if (current && current !== entry.blobSha) {
          warn(where, "summary is stale: the file changed since blobSha. Re-read it, update the summary, then set blobSha to `git hash-object` output");
        }
      }
    }

    const tracked = gitFiles();
    if (tracked) {
      const isSource = (p) =>
        /\.(ts|tsx|js|mjs)$/.test(p) && !/\.d\.ts$/.test(p) && !/\.test\.[tj]sx?$/.test(p) &&
        /(^|\/)(src|app|lib)\//.test(p) && !p.startsWith("docs/");
      for (const p of tracked) {
        if ((isSource(p) || p === "firestore.rules") && !(p in registry.files)) {
          warn(registryPath, `no entry for source file ${p}`);
        }
      }
    }
  }
}

// ---------- report ----------

for (const w of warnings) console.warn(`warning  ${w}`);
for (const e of errors) console.error(`error    ${e}`);
const summary = `${docs.length} docs checked, ${registry?.files ? Object.keys(registry.files).length : 0} registry entries, ${errors.length} errors, ${warnings.length} warnings`;
if (errors.length || (strict && warnings.length)) {
  console.error(`\nFAILED: ${summary}`);
  process.exit(1);
}
console.log(`OK: ${summary}`);
