'use strict';

var dom = require('../lib/dom');

/** Builds the SVG path data for a series scaled into width x height. */
function sparklinePath(values, width, height) {
  if (!values || !values.length) return { line: '', area: '' };
  var max = Math.max.apply(null, values.concat([1]));
  var step = values.length > 1 ? width / (values.length - 1) : 0;
  var points = values.map(function (v, i) {
    var x = Math.round(i * step * 100) / 100;
    var y = Math.round((height - (v / max) * (height - 2) - 1) * 100) / 100;
    return [x, y];
  });
  var line = points.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
  var area = line + ' L' + points[points.length - 1][0] + ' ' + height + ' L0 ' + height + ' Z';
  return { line: line, area: area };
}

function sparkline(values, options) {
  var opts = options || {};
  var width = opts.width || 120;
  var height = opts.height || 32;
  var d = sparklinePath(values, width, height);
  return dom.svg(
    '<svg class="sparkline" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" role="img" aria-label="' +
      dom.escapeHtml(opts.label || 'trend') + '">' +
      '<path class="area" d="' + d.area + '"></path><path d="' + d.line + '"></path></svg>'
  );
}

module.exports = { sparkline: sparkline, sparklinePath: sparklinePath };
