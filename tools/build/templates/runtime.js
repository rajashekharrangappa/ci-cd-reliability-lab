(function (global) {
  'use strict';

  var chunks = __CHUNK_MAP__;
  var assets = __ASSET_MAP__;
  var publicPath = __PUBLIC_PATH__;
  var factories = {};
  var cache = {};
  var entries = {};
  var scripts = {};

  function require(id) {
    var cached = cache[id];
    if (cached) return cached.exports;
    var factory = factories[id];
    if (!factory) throw new Error('fieldbook runtime: module ' + id + ' has not been loaded');
    var module = (cache[id] = { id: id, exports: {} });
    factory.call(module.exports, module, module.exports, require);
    return module.exports;
  }

  function define(name, defs, entryId) {
    for (var id in defs) {
      if (Object.prototype.hasOwnProperty.call(defs, id) && !factories[id]) factories[id] = defs[id];
    }
    if (entryId !== undefined) entries[name] = entryId;
  }

  function loadScript(file) {
    if (!scripts[file]) {
      scripts[file] = new Promise(function (resolve, reject) {
        var el = document.createElement('script');
        el.src = publicPath + file;
        el.async = true;
        el.onload = function () { resolve(); };
        el.onerror = function () {
          delete scripts[file];
          reject(new Error('fieldbook runtime: failed to load ' + file));
        };
        document.head.appendChild(el);
      });
    }
    return scripts[file];
  }

  function load(name) {
    var chunk = chunks[name];
    if (!chunk || !chunk.entry) return Promise.reject(new Error('fieldbook runtime: unknown entry "' + name + '"'));
    return Promise.all(chunk.deps.map(function (dep) { return loadScript(chunks[dep].file); }))
      .then(function () { return loadScript(chunk.file); })
      .then(function () { return require(entries[name]); });
  }

  global.__fb = { define: define, load: load, require: require, chunks: chunks, assets: assets, publicPath: publicPath };

  load('app')['catch'](function (err) {
    if (global.console) global.console.error(err);
  });
})(typeof window !== 'undefined' ? window : this);
