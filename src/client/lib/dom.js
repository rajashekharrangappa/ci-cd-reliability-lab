'use strict';

var escapeHtml = require('../vendor/escape-html');

/**
 * h('div', { className: 'panel', onclick: fn }, [child, 'text'])
 * Strings are inserted as text nodes; arrays are flattened; null is skipped.
 */
function h(tag, attrs, children) {
  var el = document.createElement(tag);
  if (attrs) {
    Object.keys(attrs).forEach(function (key) {
      var value = attrs[key];
      if (value === undefined || value === null || value === false) return;
      if (key === 'className') el.className = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key.slice(0, 2) === 'on' && typeof value === 'function') el.addEventListener(key.slice(2), value);
      else if (key === 'html') el.innerHTML = value;
      else el.setAttribute(key, value === true ? '' : value);
    });
  }
  append(el, children);
  return el;
}

function append(el, children) {
  if (children === undefined || children === null || children === false) return el;
  if (!Array.isArray(children)) children = [children];
  children.forEach(function (child) {
    if (Array.isArray(child)) append(el, child);
    else if (child === null || child === undefined || child === false) return;
    else if (typeof child === 'string' || typeof child === 'number') el.appendChild(document.createTextNode(String(child)));
    else el.appendChild(child);
  });
  return el;
}

function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

function svg(markup) {
  var wrapper = document.createElement('span');
  wrapper.innerHTML = markup;
  return wrapper.firstChild;
}

function html(strings) {
  var values = Array.prototype.slice.call(arguments, 1);
  return strings.reduce(function (out, str, i) {
    return out + str + (i < values.length ? escapeHtml(values[i]) : '');
  }, '');
}

module.exports = { h: h, append: append, clear: clear, svg: svg, html: html, escapeHtml: escapeHtml };
