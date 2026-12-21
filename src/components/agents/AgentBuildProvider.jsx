import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createBuildStore } from "@/components/agents/buildStore";
import { REDUCED_MOTION } from "@/lib/gsap";

export const SPEEDS = [1, 2, 4];

const DESKTOP_AGENTS = 26;
const COMPACT_AGENTS = 10;

// Visible content with no progress for this long means the build is stuck.
const STALL_MS = 8000;
const STALL_CHECK_MS = 1000;

const AgentBuildContext = createContext(null);
const BuildStoreContext = createContext(null);

const prefersFullMotion = () =>
  typeof window === "undefined" || !window.matchMedia(REDUCED_MOTION).matches;

// Fewer agents on small or touch screens, where 26 cursors would cover the content.
const countAgents = () =>
  window.matchMedia("(min-width: 768px) and (pointer: fine)").matches
    ? DESKTOP_AGENTS
    : COMPACT_AGENTS;

/** Active build time, not counting time spent in a hidden tab. */
const startClock = () => ({
  start: performance.now(),
  hidden: 0,
  hiddenSince: document.hidden ? performance.now() : null,
});

const readClock = (clock) => {
  const now = performance.now();
  const hiddenNow = clock.hiddenSince === null ? 0 : now - clock.hiddenSince;
  return now - clock.start - clock.hidden - hiddenNow;
};

/**
 * State of the "built live by agents" layer: the layer registry (store), the
 * build status (intro → building → done), speed and elapsed time.
 * The swarm attaches its engine here so Skip / Replay / speed reach it directly.
 */
export const AgentBuildProvider = ({ children }) => {
  const [store] = useState(() => createBuildStore(prefersFullMotion() ? "build" : "instant"));
  const [motionOk, setMotionOk] = useState(() => {
    const ok = prefersFullMotion();
    // Set before the first render commits: if a child forces a style calculation
    // in its own layout effect, unbuilt layers must already be hidden (no fade-out flash).
    document.documentElement.dataset.agents = ok ? "on" : "off";
    return ok;
  });
  const [status, setStatus] = useState(() => (prefersFullMotion() ? "intro" : "done"));
  const [speed, setSpeedState] = useState(1);
  const [agentCount] = useState(countAgents);
  const [elapsed, setElapsed] = useState(0);
  const statusRef = useRef(status);
  const speedRef = useRef(1);
  const engineRef = useRef(null);
  const clockRef = useRef(null);
  if (!clockRef.current) clockRef.current = startClock();

  const changeStatus = useCallback((next) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  // Keeps the attribute in sync after later changes (reduced motion).
  useLayoutEffect(() => {
    document.documentElement.dataset.agents = motionOk ? "on" : "off";
  }, [motionOk]);

  // Reduced motion switched on mid-build: show everything and stop the agents.
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION);
    const onChange = () => {
      if (!query.matches) return;
      engineRef.current?.stop();
      store.setMode("instant");
      store.buildAll();
      changeStatus("done");
      setMotionOk(false);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [store, changeStatus]);

  useEffect(() => {
    const onVisibility = () => {
      const clock = clockRef.current;
      if (document.hidden) {
        clock.hiddenSince = performance.now();
      } else if (clock.hiddenSince !== null) {
        clock.hidden += performance.now() - clock.hiddenSince;
        clock.hiddenSince = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const complete = useCallback(() => {
    if (statusRef.current === "done") return;
    engineRef.current?.finish();
    store.setMode("instant");
    setElapsed(readClock(clockRef.current));
    changeStatus("done");
  }, [store, changeStatus]);

  const skip = useCallback(() => {
    store.buildAll();
    complete();
  }, [store, complete]);

  const replay = useCallback(() => {
    engineRef.current?.stop();
    store.setMode("build");
    store.resetAll();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    clockRef.current = startClock();
    changeStatus("intro");
    engineRef.current?.intro();
  }, [store, changeStatus]);

  const setSpeed = useCallback((next) => {
    speedRef.current = next;
    setSpeedState(next);
    engineRef.current?.setSpeed(next);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--agent-speed", String(speed));
  }, [speed]);

  const attachEngine = useCallback(
    (engine) => {
      engineRef.current = engine;
      engine.onIntroDone = () => {
        if (statusRef.current === "intro") changeStatus("building");
      };
      engine.setSpeed(speedRef.current);
      if (statusRef.current === "intro") engine.intro();
      else if (statusRef.current === "building") engine.startBuilding();
      return () => {
        if (engineRef.current === engine) engineRef.current = null;
      };
    },
    [changeStatus]
  );

  // Every registered layer built: the page is done.
  const summary = useSyncExternalStore(store.subscribe, store.getSummary);
  useEffect(() => {
    if (status === "building" && summary.total > 0 && summary.built >= summary.total) complete();
  }, [status, summary, complete]);

  // Fail-safe: if content sits on screen unbuilt with no progress for a while
  // (the agents stalled or never started), show the whole page at once.
  const builtRef = useRef(summary.built);
  const lastProgressRef = useRef(performance.now());
  useEffect(() => {
    if (summary.built !== builtRef.current) {
      builtRef.current = summary.built;
      lastProgressRef.current = performance.now();
    }
  }, [summary.built]);

  useEffect(() => {
    if (status === "done") return undefined;
    lastProgressRef.current = performance.now();
    const onVisibility = () => {
      // Time in a hidden tab is not a stall: the agents are paused by design.
      if (!document.hidden) lastProgressRef.current = performance.now();
    };
    const id = window.setInterval(() => {
      if (document.hidden) return;
      if (performance.now() - lastProgressRef.current < STALL_MS) return;
      if (store.hasVisiblePending()) skip();
      else lastProgressRef.current = performance.now();
    }, STALL_CHECK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [status, store, skip]);

  const value = useMemo(
    () => ({
      status,
      speed,
      setSpeed,
      skip,
      replay,
      agentCount,
      elapsed,
      motionOk,
      attachEngine,
    }),
    [status, speed, setSpeed, skip, replay, agentCount, elapsed, motionOk, attachEngine]
  );

  return (
    <BuildStoreContext.Provider value={store}>
      <AgentBuildContext.Provider value={value}>{children}</AgentBuildContext.Provider>
    </BuildStoreContext.Provider>
  );
};

export const useAgentBuild = () => {
  const context = useContext(AgentBuildContext);
  if (!context) throw new Error("useAgentBuild must be used within an AgentBuildProvider");
  return context;
};

/** The layer registry; null outside the provider (Build then renders plainly). */
export const useBuildStore = () => useContext(BuildStoreContext);

const EMPTY_SUMMARY = { built: 0, total: 0 };
const noopSubscribe = () => () => {};

/** Live { built, total } layer counters. */
export const useBuildSummary = () => {
  const store = useBuildStore();
  return useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.getSummary : () => EMPTY_SUMMARY
  );
};
