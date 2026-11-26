/*!
 * escape-html-lite 1.0.3 (vendored)
 */
'use strict';

var MATCH = /["'&<>]/;
var MAP = { '"': '&quot;', '&': '&amp;', "'": '&#39;', '<': '&lt;', '>': '&gt;' };

module.exports = function escapeHtml(value) {
  var str = value == null ? '' : String(value);
  if (!MATCH.test(str)) return str;
  return str.replace(/["'&<>]/g, function (ch) {
    return MAP[ch];
  });
};
