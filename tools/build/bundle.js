'use strict';

/**
 * Renders a chunk file. Modules are emitted as numeric-id factories that the
 * runtime registers via __fb.define().
 *
 * compiled: Map of moduleId -> { code }
 *
 * Factories are emitted in ascending module id order, so the output does not
 * depend on the insertion order of `compiled` (e.g. minifier completion).
 */
function renderChunk(chunk, compiled, { banner = '' } = {}) {
  const ids = [...chunk.ids].sort((a, b) => a - b);
  const factories = ids.map((id) => {
    const result = compiled.get(id);
    if (!result) throw new Error(`chunk "${chunk.name}": no compiled output for module ${id}`);
    return `${id}:function(module,exports,require){${result.code}\n}`;
  });
  const entryArg = chunk.kind === 'entry' ? `,${chunk.entryId}` : '';
  return `${banner ? banner + '\n' : ''}__fb.define(${JSON.stringify(chunk.name)},{${factories.join(',\n')}}${entryArg});\n`;
}

module.exports = { renderChunk };
