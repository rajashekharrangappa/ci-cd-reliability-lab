/*!
 * query-string-lite 0.4.1 (vendored)
 * Subset of query-string: flat objects only, arrays as repeated keys.
 */
'use strict';

function stringify(params) {
  if (!params) return '';
  var parts = [];
  Object.keys(params).forEach(function (key) {
    var value = params[key];
    if (value === undefined || value === null || value === '') return;
    var values = Array.isArray(value) ? value : [value];
    values.forEach(function (v) {
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
    });
  });
  return parts.join('&');
}

function parse(input) {
  var out = {};
  var str = String(input || '').replace(/^[?#]/, '');
  if (!str) return out;
  str.split('&').forEach(function (pair) {
    if (!pair) return;
    var idx = pair.indexOf('=');
    var key = decodeURIComponent((idx === -1 ? pair : pair.slice(0, idx)).replace(/\+/g, ' '));
    var value = idx === -1 ? '' : decodeURIComponent(pair.slice(idx + 1).replace(/\+/g, ' '));
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      out[key] = [].concat(out[key], value);
    } else {
      out[key] = value;
    }
  });
  return out;
}

module.exports = { stringify: stringify, parse: parse };
