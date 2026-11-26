'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { minify } = require('terser');

const { collectBuildInfo } = require('./build-info');
const { createBanner } = require('./banner');
const { scanAssets, precacheOrder } = require('./asset-scanner');
const { buildSprite } = require('./sprite');
const { collectStyles, bundleStyles } = require('./css');
const { buildGraph, rewriteRequires } = require('./module-graph');
const { splitChunks } = require('./chunker');
const { minifyInPool } = require('./minify-pool');
const { renderChunk } = require('./bundle');
const { renderHtml, preloadTags } = require('./html');
const { contentHash, hashedName, sha256 } = require('./hash');
const { createBuildLogger, formatBytes } = require('./logger');

const ROOT = path.resolve(__dirname, '../..');
const TEMPLATES = path.join(__dirname, 'templates');

function loadConfig(rootDir, overrides) {
  const configPath = path.join(rootDir, 'build.config.js');
  delete require.cache[require.resolve(configPath)];
  const base = require(configPath);
  const merged = { ...base, ...overrides };
  merged.terser = { ...base.terser, ...(overrides.terser || {}) };
  return merged;
}

/**
 * Builds the web client into `outDir`.
 *
 * options:
 *   rootDir   project root (default: repository root)
 *   outDir    output directory, relative to rootDir (default: config.outDir)
 *   minify    boolean (default: config.minify)
 *   workers   minifier worker count (default: config.workers)
 *   quiet     suppress log output
 *   trace     collect ordering/naming details and return them as `trace`
 */
async function build(options = {}) {
  const rootDir = path.resolve(options.rootDir || ROOT);
  const overrides = {};
  for (const key of ['outDir', 'minify', 'workers', 'publicPath']) {
    if (options[key] !== undefined) overrides[key] = options[key];
  }
  const config = loadConfig(rootDir, overrides);
  const log = createBuildLogger({ quiet: options.quiet });
  // Invocation timing is used for logging and returned to the caller only;
  // it is never written into the output directory.
  const started = Date.now();

  const srcDir = path.resolve(rootDir, config.srcDir);
  const outDir = path.resolve(rootDir, config.outDir);
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const publicPath = config.publicPath;
  const trace = { assets: [], styles: [], modules: [], minifyCompletion: [], chunks: [] };

  const info = collectBuildInfo({ rootDir, pkg });
  const banner = config.banner ? createBanner(info) : '';
  log.step(`Building ${pkg.name}@${pkg.version} (${info.commit.slice(0, 7)}) -> ${path.relative(rootDir, outDir) || '.'}`);

  await fsp.rm(outDir, { recursive: true, force: true });
  await fsp.mkdir(outDir, { recursive: true });

  const outputs = [];
  const digests = new Map(); // rel -> sha256 of the exact bytes written
  async function emit(rel, content) {
    const abs = path.join(outDir, rel);
    await fsp.mkdir(path.dirname(abs), { recursive: true });
    await fsp.writeFile(abs, content);
    outputs.push({ file: rel, size: Buffer.byteLength(content) });
    digests.set(rel, sha256(content));
  }
  /** Digest over a set of emitted files, independent of emit order. */
  function digestOf(files) {
    return sha256(files.map((rel) => `${rel}\0${digests.get(rel)}`).sort().join('\n'));
  }

  // 1. Static assets ------------------------------------------------------
  log.step('Scanning assets');
  const assets = await scanAssets(path.join(srcDir, config.assetsDir), { hashLength: config.hashLength });
  const assetMap = {};
  for (const asset of assets) {
    trace.assets.push(asset.rel);
    // Individual icons are only published inside the sprite.
    if (asset.kind !== 'icon') assetMap[asset.rel] = asset.outRel;
    log.debug(`asset ${asset.rel} -> ${asset.outRel}`);
  }
  for (const asset of assets.filter((a) => a.kind !== 'icon')) {
    await emit(asset.outRel, asset.content);
  }

  const icons = assets.filter((a) => a.kind === 'icon');
  const sprite = buildSprite(icons);
  const spriteRel = `assets/${hashedName('icons.svg', contentHash(sprite, config.hashLength))}`;
  assetMap['icons.svg'] = spriteRel;
  await emit(spriteRel, sprite);
  log.info(`${assets.length} assets, ${icons.length} icons in sprite`);

  // 2. Styles -------------------------------------------------------------
  log.step('Bundling styles');
  const styleSources = await collectStyles(path.join(srcDir, config.stylesDir));
  trace.styles = styleSources.map((s) => s.rel);
  const css = (banner ? banner + '\n' : '') + bundleStyles(styleSources, { assetMap, publicPath, minify: config.minify });
  const cssRel = `css/${hashedName('styles.css', contentHash(css, config.hashLength))}`;
  await emit(cssRel, css);
  log.info(`${styleSources.length} stylesheets`);

  // 3. Module graph & chunks ---------------------------------------------
  log.step('Resolving modules');
  const graph = await buildGraph({ srcDir, entries: config.entries, vendorDir: config.vendorDir });
  for (const mod of graph.modules.values()) {
    trace.modules.push({ id: mod.id, rel: mod.rel, usedBy: [...mod.usedBy] });
    log.debug(`module #${mod.id} ${mod.rel} usedBy=${[...mod.usedBy].join(',')}`);
  }
  const chunks = splitChunks(graph, Object.keys(config.entries));
  log.info(`${graph.modules.size} modules in ${chunks.length} chunks`);

  // 4. Transform / minify -------------------------------------------------
  const jobs = [...graph.modules.values()].map((mod) => ({
    id: mod.id,
    label: mod.rel,
    code: rewriteRequires(mod, graph.modules),
  }));

  let compiled;
  if (config.minify) {
    log.step(`Minifying ${jobs.length} modules (${config.workers} workers)`);
    compiled = await minifyInPool(jobs, {
      workers: config.workers,
      terserOptions: config.terser,
      onResult: (id, ms) => {
        trace.minifyCompletion.push(id);
        log.debug(`minified #${id} in ${ms}ms`);
      },
    });
  } else {
    compiled = new Map(jobs.map((job) => [job.id, { code: job.code.trim() }]));
  }

  // 5. Emit chunks --------------------------------------------------------
  log.step('Writing chunks');
  const chunkMap = {};
  const chunkFiles = {};
  for (const chunk of chunks) {
    const code = renderChunk(chunk, compiled, { banner });
    const rel = `js/${hashedName(`${chunk.name}.js`, contentHash(code, config.hashLength))}`;
    await emit(rel, code);
    chunkFiles[chunk.name] = rel;
    trace.chunks.push({ name: chunk.name, kind: chunk.kind, file: rel, modules: chunk.modules.map((m) => m.rel) });
    log.debug(`chunk ${chunk.name} -> ${rel} [${chunk.modules.map((m) => m.id).join(',')}]`);
  }
  for (const chunk of chunks) {
    chunkMap[chunk.name] = chunk.kind === 'entry'
      ? { file: chunkFiles[chunk.name], entry: true, deps: chunk.deps }
      : { file: chunkFiles[chunk.name] };
  }

  // 6. Runtime ------------------------------------------------------------
  let runtime = fs
    .readFileSync(path.join(TEMPLATES, 'runtime.js'), 'utf8')
    .replace('__CHUNK_MAP__', JSON.stringify(chunkMap))
    .replace('__ASSET_MAP__', JSON.stringify(assetMap))
    .replace('__PUBLIC_PATH__', JSON.stringify(publicPath));
  if (config.minify) {
    runtime = (await minify(runtime, { ...config.terser, toplevel: false })).code;
  }
  runtime = `${banner ? banner + '\n' : ''}${runtime}\n`;
  const runtimeRel = `js/${hashedName('runtime.js', contentHash(runtime, config.hashLength))}`;
  await emit(runtimeRel, runtime);

  // Build id: a fingerprint of every content-addressed output (assets, sprite,
  // stylesheet, chunks, runtime). Identical sources and toolchain give an
  // identical id; any change to shipped code or assets gives a new one.
  info.buildId = digestOf(outputs.map((o) => o.file)).slice(0, 24);

  // 7. index.html ---------------------------------------------------------
  const template = fs.readFileSync(path.join(srcDir, config.template), 'utf8');
  const appPreload = [...chunkMap.app.deps.map((dep) => chunkMap[dep].file), chunkMap.app.file];
  const html = renderHtml(template, {
    title: 'Fieldbook',
    favicon: publicPath + assetMap['images/favicon.png'],
    logo: publicPath + assetMap['images/logo.svg'],
    stylesheet: publicPath + cssRel,
    preload: preloadTags(appPreload, publicPath),
    scripts: `  <script src="${publicPath}${runtimeRel}"></script>`,
    buildComment: `${pkg.name} ${pkg.version} (${info.commit.slice(0, 7)}) build ${info.buildId}`,
  });
  await emit('index.html', html);

  // 8. Service worker -----------------------------------------------------
  if (config.serviceWorker) {
    const precache = [
      publicPath,
      publicPath + runtimeRel,
      ...Object.values(chunkFiles).map((f) => publicPath + f),
      publicPath + cssRel,
      publicPath + spriteRel,
      ...precacheOrder(assets).map((a) => publicPath + a.outRel),
    ];
    // Cache version follows the content of everything precached (including
    // index.html for "/"), so it changes exactly when clients need new files.
    const precachedFiles = precache.map((url) => (url === publicPath ? 'index.html' : url.slice(publicPath.length)));
    const cacheVersion = `${pkg.name}-${digestOf(precachedFiles).slice(0, config.hashLength)}`;
    const sw = fs
      .readFileSync(path.join(TEMPLATES, 'sw.js'), 'utf8')
      .replace('__CACHE_VERSION__', JSON.stringify(cacheVersion))
      .replace('__PRECACHE__', JSON.stringify(precache, null, 2));
    await emit('sw.js', sw);
  }

  // 9. Manifests ----------------------------------------------------------
  const manifest = {
    buildId: info.buildId,
    publicPath,
    entrypoints: Object.fromEntries(
      chunks.filter((c) => c.kind === 'entry').map((c) => [c.name, [...c.deps.map((d) => chunkFiles[d]), chunkFiles[c.name]]])
    ),
    files: { ...assetMap, 'styles.css': cssRel, 'runtime.js': runtimeRel, ...Object.fromEntries(Object.entries(chunkFiles).map(([n, f]) => [`${n}.js`, f])) },
  };
  await emit('asset-manifest.json', JSON.stringify(manifest, null, 2) + '\n');

  const buildInfo = {
    ...info,
    outputs: outputs.map((o) => ({ ...o })),
  };
  await emit('build-info.json', JSON.stringify(buildInfo, null, 2) + '\n');

  const durationMs = Date.now() - started;
  log.table(outputs.map((o) => [o.file, formatBytes(o.size)]));
  log.success(`Built ${outputs.length} files in ${durationMs}ms (build ${info.buildId})`);

  // `builtAt`/`durationMs` describe this invocation (logs, --trace files);
  // they are returned to the caller but are not part of any generated file.
  return {
    outDir,
    info: { ...buildInfo, builtAt: new Date(started).toISOString(), durationMs },
    outputs,
    chunks: chunkFiles,
    trace: options.trace ? trace : undefined,
  };
}

module.exports = { build, loadConfig, ROOT };
