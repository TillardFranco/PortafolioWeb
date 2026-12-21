/**
 * Registry of buildable layers, kept outside React so agents can claim and
 * finish layers without re-rendering the tree. Each <Build> subscribes only to
 * its own layer; the dock subscribes to the summary (built / total).
 *
 * Modes:
 * - "build":   new layers start hidden and wait for an agent.
 * - "instant": new layers start built (reduced motion, or after the build finished).
 */
export const createBuildStore = (initialMode = "build") => {
  const layers = new Map(); // id -> layer
  const byElement = new Map(); // element -> layer
  const layerListeners = new Map(); // id -> Set<fn>
  const summaryListeners = new Set();
  const workListeners = new Set();

  let mode = initialMode;
  let summary = { built: 0, total: 0 };
  let summaryQueued = false;

  const notifyLayer = (id) => layerListeners.get(id)?.forEach((fn) => fn());

  const flushSummary = () => {
    summaryQueued = false;
    let built = 0;
    layers.forEach((layer) => {
      if (layer.built) built += 1;
    });
    if (built === summary.built && layers.size === summary.total) return;
    summary = { built, total: layers.size };
    summaryListeners.forEach((fn) => fn());
  };

  // Many layers register in the same commit; recount once per microtask.
  const scheduleSummary = () => {
    if (summaryQueued) return;
    summaryQueued = true;
    queueMicrotask(flushSummary);
  };

  const emitWork = () => workListeners.forEach((fn) => fn());

  const build = (id) => {
    const layer = layers.get(id);
    if (!layer || layer.built) return;
    layer.built = true;
    layer.assigned = false;
    notifyLayer(id);
    scheduleSummary();
    // Children of this layer may now be claimable.
    emitWork();
  };

  const onIntersect = (entries) => {
    let work = false;
    entries.forEach((entry) => {
      const layer = byElement.get(entry.target);
      if (!layer) return;
      const { width, height } = entry.boundingClientRect;
      // Hidden at this breakpoint (display: none) or empty: nothing to draw.
      if (!width || !height) {
        build(layer.id);
        return;
      }
      layer.inView = entry.isIntersecting;
      if (layer.inView && !layer.built) work = true;
    });
    if (work) emitWork();
  };

  // Created up front and called directly: a lazy getter with an optional call
  // (getObserver()?.observe) was tree-shaken away by Rollup in production builds.
  // A small inset so a layer counts as visible only once it is really on screen.
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(onIntersect, { rootMargin: "-6% 0px -6% 0px" });

  const isParentBuilt = (layer) => {
    if (!layer.parentId) return true;
    return layers.get(layer.parentId)?.built ?? true;
  };

  return {
    register(id, { el, kind = "block", label = "", parentId = null }) {
      const layer = {
        id,
        el,
        kind,
        label,
        parentId,
        built: mode === "instant",
        inView: false,
        assigned: false,
      };
      layers.set(id, layer);
      byElement.set(el, layer);
      if (observer) observer.observe(el);
      notifyLayer(id);
      scheduleSummary();
      if (!layer.built) emitWork();

      return () => {
        if (observer) observer.unobserve(el);
        if (layers.get(id) === layer) layers.delete(id);
        if (byElement.get(el) === layer) byElement.delete(el);
        scheduleSummary();
      };
    },

    isBuilt(id) {
      return layers.get(id)?.built ?? mode === "instant";
    },

    isPending(id) {
      const layer = layers.get(id);
      return Boolean(layer && !layer.built);
    },

    build,

    buildAll() {
      layers.forEach((layer) => {
        if (layer.built) return;
        layer.built = true;
        layer.assigned = false;
        notifyLayer(layer.id);
      });
      scheduleSummary();
    },

    resetAll() {
      layers.forEach((layer) => {
        layer.assigned = false;
        if (!layer.built) return;
        layer.built = false;
        notifyLayer(layer.id);
      });
      scheduleSummary();
    },

    setMode(next) {
      mode = next;
    },

    /**
     * Hands a free agent the next layer to build: pending, on screen, not taken,
     * and with its parent already built. Picks among the top-most few candidates
     * the one closest to the agent, so work flows top-down but stays local.
     * `from` is the agent position in viewport coordinates.
     */
    claim(from) {
      const candidates = [];
      layers.forEach((layer) => {
        if (layer.built || layer.assigned || !layer.inView || !isParentBuilt(layer)) return;
        candidates.push({ layer, rect: layer.el.getBoundingClientRect() });
      });
      if (!candidates.length) return null;

      candidates.sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
      let best = candidates[0];
      let bestDistance = Infinity;
      candidates.slice(0, 4).forEach((candidate) => {
        const distance = Math.hypot(candidate.rect.left - from.x, candidate.rect.top - from.y);
        if (distance < bestDistance) {
          best = candidate;
          bestDistance = distance;
        }
      });
      best.layer.assigned = true;
      return best;
    },

    /**
     * True when an unbuilt layer is on screen, measured from the layout itself
     * (not from the observer), so the fail-safe still works if observing fails.
     */
    hasVisiblePending() {
      const viewportHeight = window.innerHeight;
      for (const layer of layers.values()) {
        if (layer.built) continue;
        const rect = layer.el.getBoundingClientRect();
        if (rect.width && rect.height && rect.bottom > 0 && rect.top < viewportHeight) return true;
      }
      return false;
    },

    release(id) {
      const layer = layers.get(id);
      if (layer) layer.assigned = false;
    },

    subscribeLayer(id, fn) {
      if (!layerListeners.has(id)) layerListeners.set(id, new Set());
      const set = layerListeners.get(id);
      set.add(fn);
      return () => {
        set.delete(fn);
        if (!set.size) layerListeners.delete(id);
      };
    },

    subscribe(fn) {
      summaryListeners.add(fn);
      return () => summaryListeners.delete(fn);
    },

    getSummary() {
      return summary;
    },

    onWork(fn) {
      workListeners.add(fn);
      return () => workListeners.delete(fn);
    },
  };
};
