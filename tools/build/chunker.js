'use strict';

const { comparePaths } = require('./fs-walk');

/**
 * Splits the module graph into chunks:
 *
 *  - one chunk per entry, holding modules only that entry uses
 *  - `vendor`, holding everything under the vendor directory
 *  - `shared-N` chunks, one per distinct combination of entries that share
 *    a module (#205). Shared chunks keep page navigations cheap without
 *    duplicating code between pages.
 *
 * The result does not depend on the iteration order of `graph.modules`:
 * modules are visited in path order, a shared group's key is its sorted
 * entry set, `shared-N` numbers follow the sorted keys, and every chunk's
 * modules are sorted by path.
 */
function splitChunks(graph, entryNames) {
  const chunks = new Map();
  for (const name of entryNames) {
    chunks.set(name, { name, kind: 'entry', modules: [], entryId: null, deps: [] });
  }
  const vendor = { name: 'vendor', kind: 'vendor', modules: [], usedBy: new Set() };
  const groups = new Map();
  const byPath = (a, b) => comparePaths(a.rel, b.rel);
  const modules = [...graph.modules.values()].sort(byPath);

  for (const mod of modules) {
    if (mod.entryName) {
      const chunk = chunks.get(mod.entryName);
      chunk.entryId = mod.id;
      chunk.modules.push(mod);
    } else if (mod.isVendor) {
      vendor.modules.push(mod);
      mod.usedBy.forEach((e) => vendor.usedBy.add(e));
    } else if (mod.usedBy.size === 1) {
      chunks.get([...mod.usedBy][0]).modules.push(mod);
    } else {
      const usedBy = [...mod.usedBy].sort(comparePaths);
      const key = usedBy.join('~');
      let group = groups.get(key);
      if (!group) {
        group = { name: null, kind: 'shared', key, modules: [], usedBy };
        groups.set(key, group);
      }
      group.modules.push(mod);
    }
  }

  // Number shared chunks by canonical key, not by first appearance.
  const shared = [...groups.values()].sort((a, b) => comparePaths(a.key, b.key));
  shared.forEach((group, index) => {
    group.name = `shared-${index}`;
  });

  const all = [...chunks.values()];
  if (vendor.modules.length) all.push(vendor);
  all.push(...shared);

  for (const entry of chunks.values()) {
    const deps = [];
    if (vendor.usedBy.has(entry.name)) deps.push('vendor');
    for (const group of shared) {
      if (group.usedBy.includes(entry.name)) deps.push(group.name);
    }
    entry.deps = deps;
  }

  for (const chunk of all) {
    chunk.modules.sort(byPath);
    chunk.ids = new Set(chunk.modules.map((m) => m.id));
  }
  return all;
}

module.exports = { splitChunks };
