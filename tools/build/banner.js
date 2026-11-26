'use strict';

/**
 * Identification banner prepended to JS and CSS output. It contains only
 * deterministic provenance (package, version, commit), so it can be part of
 * the content that file-name hashes are computed from.
 */
function createBanner(info) {
  const commit = (info.commit || 'unknown').slice(0, 7);
  return `/*! ${info.name} v${info.version} (${commit}) | (c) Fieldbook contributors */`;
}

module.exports = { createBanner };
