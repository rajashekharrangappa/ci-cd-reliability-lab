'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function sha256(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/** Short content hash used in published file names. */
function contentHash(input, length = 10) {
  return sha256(input).slice(0, length);
}

function sha256File(abs) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(abs)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

/** "images/logo.svg" + "abc123" -> "images/logo.abc123.svg" */
function hashedName(rel, hash) {
  const ext = path.posix.extname(rel);
  return `${rel.slice(0, rel.length - ext.length)}.${hash}${ext}`;
}

module.exports = { sha256, contentHash, sha256File, hashedName };
