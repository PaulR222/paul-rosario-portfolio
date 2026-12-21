// Loaded only by ?debug=performance. Samples and event logs are bounded.
import { createBenchmark } from './benchmark.mjs';

const CAPACITY = 8192;
const round = value => Number.isFinite(value) ? Number(value.toFixed(3)) : null;

function ring() {
  const data = new Float64Array(CAPACITY);
  let count = 0;
  return {
    push(value) { data[count++ % CAPACITY] = value; },
    reset() { count = 0; },
    values(limit = CAPACITY) {
      const start = Math.max(0, count - Math.min(CAPACITY, limit));
      return Array.from({ length: count - start }, (_, i) => data[(start + i) % CAPACITY]);
    },
  };
}

function stats(values, includeSlowTail = false) {
  if (!values.length) return { count: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = p => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const summary = {
    count: values.length, current: round(values.at(-1)), mean: round(mean),
    min: round(sorted[0]), max: round(sorted.at(-1)), median: round(percentile(.5)),
    p95: round(percentile(.95)), p99: round(percentile(.99)),
  };
  if (includeSlowTail) {
    const size = Math.ceil(sorted.length / 100);
    const slowMean = sorted.slice(-size).reduce((total, value) => total + value, 0) / size;
    summary.low1PercentFps = round(1000 / slowMean);
  }
  return summary;
}

export function createMonitor({ renderer, canvas, options, state }) {
  const gl = renderer.getContext();
  let ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuQueue = [];
  const frames = ring(), cpu = ring(), gpu = ring(), physicsSteps = ring(), physicsTime = ring();
  const timeline = [], warnings = [], growth = [];
  const systems = new Map(), stack = [];
  const counters = { longTasks: 0, contextLost: 0, contextRestored: 0, errors: 0, rejections: 0, physicsFallbacks: 0 };
  let recentGraphicsTime;
  let lastFrame, lastUpdate = -Infinity, pendingGpu, details = options.get('profile') === '1';
  let stepsThisFrame = 0, physicsThisFrame = 0, playable = false, disposed = false;
  const listeners = new AbortController();
  const listen = (target, name, fn) => target.addEventListener(name, fn, { signal: listeners.signal });
  const remember = (items, value) => {
    if (items.length === 128) items.shift();
    items.push(value);
  };
  function failure(type, message) {
    counters[type]++;
    remember(warnings, { at: round(performance.now()), type, message: String(message).slice(0, 500) });
  }
  listen(canvas, 'webglcontextlost', () => {
    gpuQueue.length = 0;
    pendingGpu = null;
    recentGraphicsTime=undefined;
    failure('contextLost', 'WebGL context lost');
  });
  listen(canvas, 'webglcontextrestored', () => {
    ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    failure('contextRestored', 'WebGL context restored');
  });
  listen(window, 'error', event => failure('errors', event.message || event.target?.src || 'Resource error'));
  listen(window, 'unhandledrejection', event => failure('rejections', event.reason));
  listen(document, 'visibilitychange', () => { lastFrame = undefined; });
  let observer;
  if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        counters.longTasks++;
        remember(warnings, { type: 'longTask', at: round(entry.startTime), duration: round(entry.duration) });
      }
    });
    observer.observe({ type: 'longtask', buffered: true });
  }

  const root = document.createElement('details');
  root.className = 'performance-dashboard';
  root.open = true;
  root.innerHTML = `<summary>Performance</summary>
    <div class="performance-content">
      <label><input type="checkbox" data-detail> Detailed profiling</label>
      <button type="button" data-reset>Reset samples</button>
      <canvas width="280" height="64" aria-label="Recent frame times"></canvas>
      <pre aria-label="Performance metrics"></pre>
      <div data-benchmark></div>
      <details><summary>Loading timeline</summary><pre data-loading></pre></details>
    </div>`;
  const style = document.createElement('style');
  style.textContent = `
    .performance-dashboard{position:fixed;bottom:8px;left:8px;z-index:55;width:min(340px,calc(100vw - 16px));box-sizing:border-box;background:#10231a;color:#f4edda;border:1px solid #6d8a78;border-radius:8px;padding:8px;font:12px/1.4 system-ui}
    .performance-dashboard:not([open]){width:auto}.performance-dashboard summary{cursor:pointer;font-weight:700}
    .performance-content{max-height:min(55vh,520px);overflow:auto;display:grid;gap:7px;padding-top:7px}
    .performance-content pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px}
    .performance-content canvas{width:100%;height:64px;background:#0c1712}.performance-content button,.performance-content select{padding:4px 6px;font-size:11px}
    .performance-content [data-benchmark]{display:grid;gap:5px}.performance-content input{max-width:100%}`;
  document.head.append(style);
  document.body.append(root);
  if(options.get('hardware')==='1'){
    const controls=root.querySelector('[data-benchmark]');
    controls.parentElement.prepend(controls);
  }
  const graph = root.querySelector('canvas');
  const ctx = graph.getContext('2d');
  const readout = root.querySelector('pre');
  const check = root.querySelector('[data-detail]');
  check.checked = details;
  listen(check, 'change', () => { details = check.checked; systems.clear(); });

  function reset() {
    for (const buffer of [frames, cpu, gpu, physicsSteps, physicsTime]) buffer.reset();
    systems.clear();
    lastFrame = undefined;
    for (const query of gpuQueue.splice(0)) gl.deleteQuery(query);
  }
  listen(root.querySelector('[data-reset]'), 'click', reset);

  function begin(name) {
    if (!details) return;
    stack.push({ name, start: performance.now(), children: 0 });
  }
  function end() {
    if (!details || !stack.length) return;
    const item = stack.pop();
    const elapsed = performance.now() - item.start;
    if (stack.length) stack.at(-1).children += elapsed;
    const entry = systems.get(item.name) ?? { count: 0, inclusiveMs: 0, exclusiveMs: 0 };
    entry.count++;
    entry.inclusiveMs += elapsed;
    entry.exclusiveMs += Math.max(0, elapsed - item.children);
    systems.set(item.name, entry);
  }
  function measure(name, fn) {
    if (!details) return fn();
    begin(name);
    try { return fn(); } finally { end(); }
  }
  function mark(name, start = performance.now(), end = performance.now()) {
    remember(timeline, { name, startMs: round(start), durationMs: round(end - start) });
  }
  function beginFrame(now) {
    if (playable && !document.hidden && lastFrame !== undefined && now > lastFrame) frames.push(now - lastFrame);
    lastFrame = now;
    stepsThisFrame = 0;
    physicsThisFrame = 0;
    begin('Main frame');
  }
  function physics(fn, count=true) {
    const start = performance.now();
    if(count)stepsThisFrame++;
    try { return fn(); } finally { physicsThisFrame += performance.now() - start; }
  }
  function render(fn) {
    if (ext && !gl.isContextLost()) {
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (gpuQueue.length && (disjoint || gl.getQueryParameter(gpuQueue[0], gl.QUERY_RESULT_AVAILABLE))) {
        const query = gpuQueue.shift();
        if (!disjoint){
          recentGraphicsTime=gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
          gpu.push(recentGraphicsTime);
        }
        gl.deleteQuery(query);
      }
      if (gpuQueue.length < 12 && !disjoint) {
        pendingGpu = gl.createQuery();
        if (pendingGpu) gl.beginQuery(ext.TIME_ELAPSED_EXT, pendingGpu);
      }
    }
    const start = performance.now();
    try { return fn(); } finally {
      cpu.push(performance.now() - start);
      if (pendingGpu) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        gpuQueue.push(pendingGpu);
        pendingGpu = null;
      }
    }
  }
  const device = {
    browser: navigator.userAgent, platform: navigator.userAgentData?.platform || navigator.platform,
    webgl: gl.getParameter(gl.VERSION), gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE), maxSamples: gl.getParameter(gl.MAX_SAMPLES),
    maxVertexAttributes: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
    maxTextureImageUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
    gpuTimerQuery: Boolean(ext), hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    deviceMemoryGB: navigator.deviceMemory ?? null,
  };
  function resources() {
    return { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      programs: renderer.info.programs?.length ?? null, heapBytes: performance.memory?.usedJSHeapSize ?? null };
  }
  function snapshot(includeNetwork = true) {
    const values = frames.values();
    const frame = stats(values, true);
    const fps = ms => ms > 0 ? round(1000 / ms) : null;
    const rendering = renderer.info.render;
    return {
      timestamp: new Date().toISOString(), version: 'phase2-local-v1', device, game: state(),
      viewport: [innerWidth, innerHeight], frame,
      fps: { current: fps(frame.current), average: fps(frame.mean), min: fps(frame.max), max: fps(frame.min),
      low1Percent: frame.low1PercentFps ?? null,
      estimatedRefreshHz:values.length>=30&&frame.p95<=33.34?fps(frame.median):null },
      framesOverBudget: Object.fromEntries([16.67, 33.33, 50].map(ms => [ms, values.filter(value => value > ms).length])),
      rendering: { drawCalls: rendering.calls, triangles: rendering.triangles, submittedVerticesEstimate: rendering.triangles * 3,
        renderResolution: [canvas.width, canvas.height], cssResolution: [canvas.clientWidth, canvas.clientHeight],
        devicePixelRatio, effectivePixelRatio: renderer.getPixelRatio(), cpuSubmissionMs: stats(cpu.values()),
        gpuMs: ext ? stats(gpu.values()) : null, estimatedGpuBytes: null, ...resources() },
      physics: { stepsPerFrame: stats(physicsSteps.values()), calculationMs: stats(physicsTime.values()) },
      systems: [...systems].map(([name, entry]) => ({ name, ...entry })).sort((a, b) => b.exclusiveMs - a.exclusiveMs),
      detailed: details, counters: { ...counters, longTasks: observer ? counters.longTasks : null },
      warnings: [...warnings], growth: [...growth], timeline: [...timeline],
      ...(includeNetwork?{
        navigation: performance.getEntriesByType('navigation')[0]?.toJSON(),
        network: performance.getEntriesByType('resource').filter(entry => /\.(mjs|js|webp|bin|json|wav)(\?|$)/.test(entry.name))
          .slice(-128).map(entry => entry.toJSON()),
      }:{}),
    };
  }
  function endFrame(now) {
    end();
    physicsSteps.push(stepsThisFrame);
    physicsTime.push(physicsThisFrame);
    if (!playable) { playable = true; mark('First rendered frame submitted', 0); }
    if (now-lastUpdate < 333) return;
    lastUpdate = now;
    remember(growth, { at: round(now), ...resources() });
    if (!root.open) return;
    const report = snapshot(false);
    const { fps, frame, rendering, physics, counters, game } = report;
    const fmt = value => value ?? 'N/A';
    const metric = (label, value) => label+' '+fmt(value);
    readout.textContent = [
      `FPS ${fmt(fps.current)} · avg ${fmt(fps.average)} · min/max ${fmt(fps.min)}/${fmt(fps.max)} · 1% low ${fmt(fps.low1Percent)}`,
      `Frame ms now/avg/median ${fmt(frame.current)}/${fmt(frame.mean)}/${fmt(frame.median)} · p95/p99 ${fmt(frame.p95)}/${fmt(frame.p99)}`,
      `Budget misses 16.67/33.33/50 ms ${Object.values(report.framesOverBudget).join('/')} · long tasks ${fmt(counters.longTasks)}`,
      `Draws ${rendering.drawCalls} · triangles ${rendering.triangles} · vertex references ≈${rendering.submittedVerticesEstimate}`,
      `CPU submit ${fmt(rendering.cpuSubmissionMs.mean)} ms · GPU ${fmt(rendering.gpuMs?.mean)} ms`,
      `Render ${rendering.renderResolution.join('×')} · CSS ${rendering.cssResolution.join('×')} · DPR ${devicePixelRatio}/${rendering.effectivePixelRatio} · display estimate ${fmt(fps.estimatedRefreshHz)} Hz`,
      `Geometries/textures/programs ${rendering.geometries}/${rendering.textures}/${fmt(rendering.programs)} · JS heap ${fmt(rendering.heapBytes)} bytes · GPU memory N/A`,
      `Physics ms avg/peak ${fmt(physics.calculationMs.mean)}/${fmt(physics.calculationMs.max)} · steps/frame ${fmt(physics.stepsPerFrame.mean)}`,
      `Errors/rejections ${counters.errors}/${counters.rejections} · context loss/restore ${counters.contextLost}/${counters.contextRestored} · fallbacks ${counters.physicsFallbacks}`,
      ...(game.graphics?[
        `Quality ${game.graphics.selected} → ${game.graphics.effective} · ${game.graphics.status} · ${game.graphics.target} FPS · ${rendering.renderResolution[0]*rendering.renderResolution[1]} px`,
        `Grass ${Math.round(game.graphics.grassDensity*100)}% · ${game.graphics.limitation} · ${game.graphics.adjustments} changes`,
        ...game.graphics.history.slice(-3).map(event=>`${event.reason} · ${event.effective} at ${event.scale}× scale`),
      ]:[]),
      Object.entries(game).filter(([key])=>key!=='graphics').map(([key,value])=>metric(key,Array.isArray(value)?value.join('×'):value&&typeof value==='object'?JSON.stringify(value):value)).join(' · '),
      [device.browser,device.gpu,device.webgl,`Max texture ${device.maxTextureSize} · CPUs ${fmt(device.hardwareConcurrency)} · RAM ${fmt(device.deviceMemoryGB)} GB`].map(fmt).join('\n'),
      ...report.systems.slice(0, 12).map(item=>`${item.name}: ${round(item.exclusiveMs)} ms self, ${round(item.inclusiveMs)} ms incl. / ${item.count}`),
    ].join('\n');
    root.querySelector('[data-loading]').textContent = timeline.map(item=>`${item.startMs} ms · ${item.name} · ${item.durationMs} ms`).join('\n');
    const samples = frames.values(graph.width);
    ctx.clearRect(0,0,graph.width,graph.height);
    ctx.fillStyle='#6d8a78';
    ctx.fillRect(0,graph.height-16.67,graph.width,1);
    ctx.fillRect(0,graph.height-33.33,graph.width,1);
    ctx.strokeStyle='#d9efac';
    ctx.beginPath();
    samples.forEach((ms,i)=>ctx[i?'lineTo':'moveTo'](i,graph.height-Math.min(graph.height,ms)));
    ctx.stroke();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    observer?.disconnect();
    for(const query of gpuQueue)gl.deleteQuery(query);
    root.remove();
    style.remove();
  }
  listen(window,'pagehide',event=>{if(!event.persisted)dispose();});
  const monitor = {recentGraphicsTime:()=>recentGraphicsTime, begin, end, measure, mark, beginFrame, endFrame, physics, countStep:()=>{stepsThisFrame++;}, render, reset, snapshot, failure, dispose };
  if (options.get('benchmark') === '1') {
    monitor.configureBenchmark = hooks => createBenchmark(root.querySelector('[data-benchmark]'), monitor, hooks);
  }
  return monitor;
}
