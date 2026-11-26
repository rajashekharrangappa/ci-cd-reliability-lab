'use strict';

const fsp = require('fs/promises');
const path = require('path');
const { toPosix, comparePaths } = require('./fs-walk');

const REQUIRE_RE = /\brequire\(\s*(['"])([^'"\n]+)\1\s*\)/g;

function resolveSpecifier(spec, fromAbs, srcDir) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) {
    throw new Error(
      `${toPosix(path.relative(srcDir, fromAbs))}: bare specifier "${spec}" is not supported in client code; vendor it under the vendor directory`
    );
  }
  const base = path.resolve(path.dirname(fromAbs), spec);
  return path.extname(base) ? base : `${base}.js`;
}

function parseRequires(source, fromAbs, srcDir) {
  const deps = [];
  const seen = new Set();
  let m;
  REQUIRE_RE.lastIndex = 0;
  while ((m = REQUIRE_RE.exec(source))) {
    const spec = m[2];
    if (seen.has(spec)) continue;
    seen.add(spec);
    deps.push({ spec, abs: resolveSpecifier(spec, fromAbs, srcDir) });
  }
  return deps;
}

/**
 * Builds the client module graph starting from the configured entries.
 *
 * Every module gets a numeric id (used by the runtime registry) and records
 * which entries reach it in `usedBy`, which the chunk splitter uses to
 * decide where the module is emitted.
 *
 * Files are read concurrently, but ids, the order of `modules`/`byId` and
 * the order of each `usedBy` set are assigned only after traversal has
 * finished: ids follow the sorted relative path, and `usedBy` is sorted by
 * entry name. None of them depend on read completion order.
 *
 * `readFile` is injectable for tests.
 */
async function buildGraph({ srcDir, entries, vendorDir, readFile = fsp.readFile }) {
  const modules = new Map();
  const loading = new Map();
  const vendorAbs = vendorDir ? path.resolve(srcDir, vendorDir) + path.sep : null;
  const entryByAbs = new Map(Object.entries(entries).map(([name, rel]) => [path.resolve(srcDir, rel), name]));

  function load(abs, importer) {
    if (!loading.has(abs)) {
      loading.set(
        abs,
        readFile(abs, 'utf8').then(
          (source) => {
            const mod = {
              id: null, // assigned after traversal, see below
              abs,
              rel: toPosix(path.relative(srcDir, abs)),
              source,
              deps: parseRequires(source, abs, srcDir),
              usedBy: new Set(),
              isVendor: !!vendorAbs && abs.startsWith(vendorAbs),
              entryName: entryByAbs.get(abs) || null,
            };
            modules.set(abs, mod);
            return mod;
          },
          (err) => {
            if (err.code === 'ENOENT') {
              const from = importer ? toPosix(path.relative(srcDir, importer)) : 'build.config.js';
              throw new Error(`${from}: cannot resolve module ${toPosix(path.relative(srcDir, abs))}`);
            }
            throw err;
          }
        )
      );
    }
    return loading.get(abs);
  }

  async function visit(abs, entryName, seen, importer) {
    if (seen.has(abs)) return;
    seen.add(abs);
    const mod = await load(abs, importer);
    mod.usedBy.add(entryName);
    await Promise.all(mod.deps.map((dep) => visit(dep.abs, entryName, seen, abs)));
  }

  await Promise.all(
    [...entryByAbs.entries()].map(([abs, name]) => visit(abs, name, new Set(), null))
  );

  for (const [abs, name] of entryByAbs) {
    const mod = modules.get(abs);
    if (mod.usedBy.size > 1) {
      throw new Error(`entry "${name}" (${mod.rel}) is required by another entry; entries cannot depend on each other`);
    }
  }

  // Canonicalise: completion order of the concurrent reads above must not
  // leak into ids, map iteration order or usedBy order.
  const sorted = [...modules.values()].sort((a, b) => comparePaths(a.rel, b.rel));
  sorted.forEach((mod, index) => {
    mod.id = index;
    mod.usedBy = new Set([...mod.usedBy].sort(comparePaths));
  });

  const ordered = new Map(sorted.map((m) => [m.abs, m]));
  const byId = new Map(sorted.map((m) => [m.id, m]));
  return { modules: ordered, byId, entries: entryByAbs };
}

/** Replaces require('./x') specifiers with numeric module ids. */
function rewriteRequires(mod, modules) {
  return mod.source.replace(REQUIRE_RE, (match, quote, spec) => {
    const dep = mod.deps.find((d) => d.spec === spec);
    const target = dep && modules.get(dep.abs);
    if (!target) throw new Error(`${mod.rel}: unresolved require("${spec}")`);
    return `require(${target.id})`;
  });
}

module.exports = { buildGraph, rewriteRequires, parseRequires, resolveSpecifier };
