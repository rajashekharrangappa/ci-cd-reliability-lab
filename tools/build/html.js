'use strict';

function renderHtml(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (!(key in values)) throw new Error(`index.html template: no value for {{${key}}}`);
    return values[key];
  });
}

function preloadTags(files, publicPath) {
  return files.map((file) => `  <link rel="preload" as="script" href="${publicPath}${file}">`).join('\n');
}

module.exports = { renderHtml, preloadTags };
