// Shared protocol rules (docs/protocol.md): frontmatter parser and path rules.
// Used by scripts/validate-docs.mjs. functions/src/frontmatter.ts and functions/src/docs.ts are
// TypeScript copies (functions deploys without the rest of the repo); a conformance test keeps them in step.

// ---------- frontmatter parser (small YAML subset, see docs/protocol.md) ----------

function stripComment(s) {
  let quote = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) {
      return s.slice(0, i);
    }
  }
  return s;
}

function unquote(s) {
  s = s.trim();
  if (s.length >= 2 && (s[0] === '"' || s[0] === "'") && s.at(-1) === s[0]) return s.slice(1, -1);
  return s;
}

function parseInlineList(s) {
  const inner = s.trim().slice(1, -1).trim();
  return inner === "" ? [] : inner.split(",").map(unquote);
}

/** Returns { data, body } or { error }. */
function parseFrontmatter(text) {
  const m = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { error: "missing frontmatter (the file must start with a --- block)" };
  const data = {};
  const lines = m[1].split(/\r?\n/);
  let listKey = null;
  for (let n = 0; n < lines.length; n++) {
    const raw = stripComment(lines[n]);
    if (raw.trim() === "") continue;
    const item = raw.match(/^\s+-\s+(.*)$/);
    if (item) {
      if (!listKey) return { error: `frontmatter line ${n + 1}: list item without a key` };
      data[listKey].push(unquote(item[1]));
      continue;
    }
    const kv = raw.match(/^([A-Za-z_][\w-]*):(?:\s+(.*))?\s*$/);
    if (!kv) return { error: `frontmatter line ${n + 1}: cannot parse "${lines[n].trim()}"` };
    const [, key, value = ""] = kv;
    if (key in data) return { error: `frontmatter line ${n + 1}: duplicate key "${key}"` };
    listKey = null;
    const v = value.trim();
    if (v === "") {
      data[key] = [];
      listKey = key;
    } else if (v.startsWith("[")) {
      if (!v.endsWith("]")) return { error: `frontmatter line ${n + 1}: unclosed [ list` };
      data[key] = parseInlineList(v);
    } else {
      data[key] = unquote(v);
    }
  }
  return { data, body: text.slice(m[0].length) };
}


/** Expected type and id for a protocol doc, from its path. Null when the path is not a protocol doc. */
function expectedFor(path) {
  if (path === "docs/project.md") return { type: "project", id: "project" };
  let m;
  if ((m = path.match(/^docs\/architecture\/([^/]+)\.md$/))) {
    return { type: "architecture", id: `architecture-${m[1]}` };
  }
  if ((m = path.match(/^docs\/features\/([^/]+)\/(requirements|plan|handoff)\.md$/))) {
    const [, folder, file] = m;
    if (file === "requirements") return { type: "feature", id: folder, feature: folder };
    return { type: file, id: `${folder}-${file}`, feature: folder };
  }
  if ((m = path.match(/^docs\/decisions\/([^/]+)\.md$/))) {
    return { type: "decision", id: m[1].toLowerCase(), decisionName: m[1] };
  }
  if ((m = path.match(/^docs\/technical-debt\/([^/]+)\.md$/))) {
    return { type: "debt", id: m[1] };
  }
  return null;
}


export { parseFrontmatter, expectedFor };
