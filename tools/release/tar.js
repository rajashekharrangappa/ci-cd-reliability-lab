'use strict';

/**
 * Minimal POSIX ustar writer. We only need regular files, so this avoids
 * pulling a tar implementation into the toolchain.
 */

const BLOCK = 512;

function writeString(buf, offset, length, value) {
  buf.write(value.slice(0, length), offset, length, 'utf8');
}

function writeOctal(buf, offset, length, value, field) {
  const max = 8 ** (length - 1) - 1;
  if (!Number.isInteger(value) || value < 0 || value > max) {
    // Never truncate or coerce: a silently mangled header field is exactly
    // the kind of difference that is invisible until checksums disagree.
    throw new Error(`tar: ${field} must be an integer in [0, ${max}], got ${value}`);
  }
  buf.write(value.toString(8).padStart(length - 1, '0') + '\0', offset, length, 'ascii');
}

function splitName(name) {
  if (Buffer.byteLength(name) <= 100) return { name, prefix: '' };
  const idx = name.lastIndexOf('/', name.length - 2);
  if (idx <= 0 || idx > 155 || Buffer.byteLength(name.slice(idx + 1)) > 100) {
    throw new Error(`tar: path too long for ustar: ${name}`);
  }
  return { name: name.slice(idx + 1), prefix: name.slice(0, idx) };
}

function header(entry) {
  const buf = Buffer.alloc(BLOCK, 0);
  const { name, prefix } = splitName(entry.name);
  writeString(buf, 0, 100, name);
  writeOctal(buf, 100, 8, (entry.mode === undefined ? 0o644 : entry.mode) & 0o7777, 'mode');
  writeOctal(buf, 108, 8, entry.uid || 0, 'uid');
  writeOctal(buf, 116, 8, entry.gid || 0, 'gid');
  writeOctal(buf, 124, 12, entry.size, 'size');
  writeOctal(buf, 136, 12, entry.mtime, 'mtime');
  buf.fill(' ', 148, 156); // checksum placeholder
  buf.write('0', 156, 1, 'ascii'); // regular file
  writeString(buf, 257, 6, 'ustar\0');
  writeString(buf, 263, 2, '00');
  writeString(buf, 265, 32, entry.uname || '');
  writeString(buf, 297, 32, entry.gname || '');
  writeString(buf, 345, 155, prefix);

  let sum = 0;
  for (let i = 0; i < BLOCK; i += 1) sum += buf[i];
  buf.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  return buf;
}

/**
 * entries: [{ name, content: Buffer, mode, uid, gid, uname, gname, mtime (seconds) }]
 *
 * The writer is a pure function of its input: entries are written in the
 * order given and every header field comes from the entry (uid/gid default
 * to 0, uname/gname to empty, mode to 0644; mtime is required). Callers that
 * need reproducible archives decide order and metadata; see the policy in
 * package.js.
 */
function createTar(entries) {
  const parts = [];
  for (const entry of entries) {
    const content = entry.content;
    parts.push(header({ ...entry, size: content.length }));
    parts.push(content);
    const pad = (BLOCK - (content.length % BLOCK)) % BLOCK;
    if (pad) parts.push(Buffer.alloc(pad, 0));
  }
  parts.push(Buffer.alloc(BLOCK * 2, 0));
  return Buffer.concat(parts);
}

/** Parses a ustar archive back into entries (used by tests and tooling). */
function readTar(buf) {
  const entries = [];
  let offset = 0;
  while (offset + BLOCK <= buf.length) {
    const block = buf.subarray(offset, offset + BLOCK);
    if (block.every((b) => b === 0)) break;
    const str = (start, len) => block.toString('utf8', start, start + len).replace(/\0.*$/s, '');
    const num = (start, len) => parseInt(str(start, len).trim() || '0', 8);
    const name = str(0, 100);
    const prefix = str(345, 155);
    const size = num(124, 12);
    entries.push({
      name: prefix ? `${prefix}/${name}` : name,
      mode: num(100, 8),
      uid: num(108, 8),
      gid: num(116, 8),
      size,
      mtime: num(136, 12),
      uname: str(265, 32),
      gname: str(297, 32),
      content: buf.subarray(offset + BLOCK, offset + BLOCK + size),
    });
    offset += BLOCK + Math.ceil(size / BLOCK) * BLOCK;
  }
  return entries;
}

module.exports = { createTar, readTar, header };
