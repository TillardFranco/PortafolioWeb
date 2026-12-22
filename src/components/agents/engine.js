import { gsap } from "@/lib/gsap";

const MOVE_EASE = "power2.inOut";
const DRAW_EASE = "power3.inOut";
const MAX_BARS = 4;

const rand = (min, max) => min + Math.random() * (max - min);
// Offset from a cursor's origin (its tip) to the middle of its 16px icon.
const CURSOR_CENTER = 5;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Collects the parts of one wireframe element rendered by AgentSwarm. */
const readFrame = (root) => {
  const part = (name) => root.querySelector(`[data-part="${name}"]`);
  return {
    root,
    fill: part("fill"),
    top: part("top"),
    right: part("right"),
    bottom: part("bottom"),
    left: part("left"),
    handleTR: part("h-tr"),
    handleBL: part("h-bl"),
    handleBR: part("h-br"),
    chip: part("chip"),
    cross: part("cross"),
    bars: [...root.querySelectorAll('[data-part="bar"]')],
    label: "",
    barsUsed: 0,
  };
};

/**
 * Drives the agent cursors and their wireframes imperatively with GSAP: no React
 * state per frame. Agents and frames live in a layer positioned in document
 * coordinates; one transform per scroll keeps that layer aligned with the page,
 * so a wireframe drawn over a block scrolls with it.
 *
 * Every timeline is tracked so the speed multiplier and tab-visibility pause
 * apply to all of them at once.
 */
export class AgentEngine {
  constructor({ store, layer, mark }) {
    this.store = store;
    this.layer = layer;
    this.mark = mark;
    this.onIntroDone = null;
    this.speed = 1;
    this.paused = typeof document !== "undefined" && document.hidden;
    this.running = false;
    this.active = new Set();
    this.wakeQueued = false;

    this.agents = [...layer.querySelectorAll("[data-agent]")].map((cursor) => {
      const index = cursor.dataset.agent;
      return {
        cursor,
        frames: [...layer.querySelectorAll(`[data-agent-frame="${index}"]`)].map(readFrame),
        flip: 0,
        idle: null,
        task: null,
      };
    });

    this.syncScroll = this.syncScroll.bind(this);
    this.onVisibility = this.onVisibility.bind(this);
    this.unsubscribeWork = store.onWork(() => this.requestWake());
    window.addEventListener("scroll", this.syncScroll, { passive: true });
    window.addEventListener("resize", this.syncScroll);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.syncScroll();
  }

  destroy() {
    this.running = false;
    this.killAll();
    this.unsubscribeWork();
    window.removeEventListener("scroll", this.syncScroll);
    window.removeEventListener("resize", this.syncScroll);
    document.removeEventListener("visibilitychange", this.onVisibility);
    gsap.killTweensOf(this.allTargets());
  }

  // ---------------------------------------------------------------- plumbing

  syncScroll() {
    this.layer.style.transform = `translate3d(${-window.scrollX}px, ${-window.scrollY}px, 0)`;
  }

  onVisibility() {
    if (document.hidden) this.pause();
    else this.resume();
  }

  pause() {
    this.paused = true;
    this.active.forEach((anim) => anim.pause());
  }

  resume() {
    this.paused = false;
    this.active.forEach((anim) => anim.resume());
    this.requestWake();
  }

  setSpeed(speed) {
    this.speed = speed;
    this.active.forEach((anim) => anim.timeScale(speed));
  }

  /** A tracked timeline: scaled by the current speed, paused while the tab is hidden. */
  timeline(onDone) {
    const tl = gsap.timeline({
      paused: this.paused,
      onComplete: () => {
        this.active.delete(tl);
        onDone?.();
      },
    });
    tl.timeScale(this.speed);
    this.active.add(tl);
    return tl;
  }

  kill(anim) {
    if (!anim) return;
    anim.kill();
    this.active.delete(anim);
  }

  killAll() {
    this.active.forEach((anim) => anim.kill());
    this.active.clear();
    this.agents.forEach((agent) => {
      agent.idle = null;
      agent.task = null;
      agent.parked = false;
    });
  }

  allTargets() {
    return [
      this.mark,
      ...this.agents.flatMap((agent) => [
        agent.cursor,
        ...agent.frames.flatMap((frame) => [frame.root, frame.cross, ...frame.bars]),
      ]),
    ];
  }

  /** Agent position in viewport coordinates (the store measures in the viewport). */
  viewportPosition(agent) {
    return {
      x: gsap.getProperty(agent.cursor, "x") - window.scrollX,
      y: gsap.getProperty(agent.cursor, "y") - window.scrollY,
    };
  }

  // ---------------------------------------------------------------- lifecycle

  /** Stops every agent and hides cursors, frames and the intro mark at once. */
  stop() {
    this.running = false;
    this.killAll();
    gsap.killTweensOf(this.allTargets());
    gsap.set(this.mark, { autoAlpha: 0 });
    this.agents.forEach((agent) => {
      gsap.set(agent.cursor, { autoAlpha: 0 });
      agent.frames.forEach((frame) => gsap.set(frame.root, { autoAlpha: 0 }));
    });
  }

  /** The swarm gathers around the logo mark, then disperses to start building. */
  intro() {
    this.stop();
    const { innerWidth: vw, innerHeight: vh, scrollX, scrollY } = window;
    // Measured from the mark itself: innerWidth includes the scrollbar, so half of
    // it is not where CSS centers the mark.
    const mark = this.mark.getBoundingClientRect();
    const cx = scrollX + mark.left + mark.width / 2;
    const cy = scrollY + mark.top + mark.height / 2;
    const reach = Math.hypot(vw, vh) * 0.6;
    const count = this.agents.length;

    const tl = this.timeline(() => {
      this.startBuilding();
      this.onIntroDone?.();
    });
    tl.fromTo(
      this.mark,
      { autoAlpha: 0, scale: 0.92 },
      { autoAlpha: 1, scale: 1, duration: 0.35, ease: "power3.out" },
      0
    );

    // An even ring around the mark, wide enough that cursors do not overlap.
    const radius = Math.max(84, count * 4.6);
    this.agents.forEach((agent, i) => {
      // Start at 12 o'clock and go clockwise, so the ring closes in order.
      const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // Each cursor flies in along its own spoke, from outside the screen.
      gsap.set(agent.cursor, { x: cx + cos * reach, y: cy + sin * reach, autoAlpha: 0 });
      tl.to(
        agent.cursor,
        {
          x: cx + cos * radius - CURSOR_CENTER,
          y: cy + sin * radius - CURSOR_CENTER,
          autoAlpha: 1,
          duration: 0.8,
          ease: "power3.out",
        },
        0.1 + (i / count) * 0.35
      );
    });

    tl.to(this.mark, { autoAlpha: 0, scale: 0.96, duration: 0.25, ease: "power2.out" }, "+=0.45");
  }

  startBuilding() {
    if (this.running) return;
    this.running = true;
    this.agents.forEach((agent) => this.next(agent));
  }

  /** Where agents go home: the dock's avatar stack, or the dock itself on phones. */
  homePoint() {
    const visible = (el) => el && el.getBoundingClientRect().width > 0;
    const avatars = [...document.querySelectorAll('[data-agent-home="avatars"]')].find(visible);
    const dock = document.querySelector('[data-agent-home="dock"]');
    const home = avatars ?? (visible(dock) ? dock : null);
    if (!home) return null;
    const rect = home.getBoundingClientRect();
    return {
      el: home,
      x: rect.left + rect.width / 2 + window.scrollX,
      y: rect.top + rect.height / 2 + window.scrollY,
    };
  }

  /**
   * Building is over: frames fade, and every agent hops, flies back into the
   * dock and shrinks away there. The dock gives a small bump as they land.
   */
  finish() {
    this.running = false;
    this.killAll();
    gsap.to(this.mark, { autoAlpha: 0, duration: 0.2, overwrite: true });
    this.agents.forEach((agent) =>
      agent.frames.forEach((frame) =>
        gsap.to(frame.root, { autoAlpha: 0, duration: 0.2, overwrite: true })
      )
    );

    const home = this.homePoint();
    if (!home) {
      this.agents.forEach((agent) =>
        gsap.to(agent.cursor, { autoAlpha: 0, duration: 0.35, overwrite: true })
      );
      return;
    }
    // The dock swaps to its summary and shrinks right now, so each agent
    // re-reads the landing point when it takes off (function values below).
    const target = (axis) => () => (this.homePoint() ?? home)[axis];
    const SETTLE = 0.45;

    // Closest agents leave first, so the swarm streams into the dock.
    const order = this.agents
      .map((agent) => ({
        agent,
        distance: Math.hypot(
          gsap.getProperty(agent.cursor, "x") - home.x,
          gsap.getProperty(agent.cursor, "y") - home.y
        ),
      }))
      .sort((a, b) => a.distance - b.distance);

    let last = 0;
    order.forEach(({ agent }, i) => {
      const delay = i * 0.035;
      const duration = 0.75;
      last = Math.max(last, SETTLE + delay + duration);
      gsap
        .timeline()
        .to(agent.cursor, {
          scale: 1.25,
          duration: 0.14,
          delay: rand(0, 0.12),
          ease: "power2.out",
          overwrite: true,
        })
        .to(agent.cursor, {
          x: target("x"),
          y: target("y"),
          scale: 0.35,
          duration,
          ease: "power3.in",
        }, SETTLE + delay)
        .to(agent.cursor, { autoAlpha: 0, duration: 0.12, ease: "none" }, "-=0.1")
        .set(agent.cursor, { scale: 1 });
    });

    gsap.delayedCall(last, () => {
      const landed = this.homePoint();
      // Only the avatar stack bumps: the dock's transform belongs to framer-motion.
      if (landed?.el.dataset.agentHome !== "avatars") return;
      gsap
        .timeline()
        .to(landed.el, { scale: 1.18, duration: 0.14, ease: "power2.out" })
        .to(landed.el, { scale: 1, duration: 0.4, ease: "elastic.out(1, 0.5)" });
    });
  }

  // ---------------------------------------------------------------- scheduling

  next(agent) {
    agent.task = null;
    agent.idle = null;
    if (!this.running) return;
    const claim = this.store.claim(this.viewportPosition(agent));
    if (claim) this.work(agent, claim);
    else this.idle(agent);
  }

  /** New work appeared (scroll, a parent finished, a layer mounted): wake idle agents. */
  requestWake() {
    if (this.wakeQueued || !this.running) return;
    this.wakeQueued = true;
    requestAnimationFrame(() => {
      this.wakeQueued = false;
      this.wake();
    });
  }

  wake() {
    if (!this.running || this.paused) return;
    for (const agent of this.agents) {
      if (!agent.idle) continue;
      const claim = this.store.claim(this.viewportPosition(agent));
      if (!claim) break;
      this.kill(agent.idle);
      agent.idle = null;
      this.work(agent, claim);
    }
  }

  /** No work on screen: park in the dock, then look again after a moment. */
  idle(agent) {
    const tl = this.timeline(() => this.next(agent));
    agent.idle = tl;
    const home = this.homePoint();

    // Already parked, or no dock to go to: just wait out of sight and look again.
    if (agent.parked || !home) {
      if (!home) tl.to(agent.cursor, { autoAlpha: 0, duration: 0.3 });
      agent.parked = true;
      tl.to({}, { duration: rand(1, 2) });
      return;
    }

    // No work on screen: fly back into the dock and shrink away there.
    agent.parked = true;
    tl.to(agent.cursor, {
      x: () => (this.homePoint() ?? home).x,
      y: () => (this.homePoint() ?? home).y,
      scale: 0.35,
      duration: 0.7,
      delay: rand(0, 0.25),
      ease: "power3.in",
    })
      .to(agent.cursor, { autoAlpha: 0, duration: 0.12, ease: "none" }, "-=0.1")
      .set(agent.cursor, { scale: 1 })
      .to({}, { duration: rand(1, 2) });
  }

  /** A parked agent comes back out of the dock, wherever the page is scrolled now. */
  unpark(agent) {
    if (!agent.parked) return;
    agent.parked = false;
    const home = this.homePoint();
    gsap.killTweensOf(agent.cursor);
    if (home) gsap.set(agent.cursor, { x: home.x, y: home.y, scale: 0.35, autoAlpha: 0 });
    gsap.to(agent.cursor, { scale: 1, duration: 0.3, ease: "power2.out" });
  }

  /**
   * One layer: fly to its top-left corner, drag the wireframe out to the
   * bottom-right, show placeholders, wait a beat, then mark it built.
   */
  work(agent, { layer, rect }) {
    this.unpark(agent);
    const x = rect.left + window.scrollX;
    const y = rect.top + window.scrollY;
    const startX = gsap.getProperty(agent.cursor, "x");
    const startY = gsap.getProperty(agent.cursor, "y");
    const distance = Math.hypot(x - startX, y - startY);

    const fly = this.timeline(() => {
      // Built meanwhile (focus, skip) or unmounted (tab switch): move on.
      if (!this.store.isPending(layer.id)) {
        this.store.release(layer.id);
        this.next(agent);
        return;
      }
      this.draw(agent, layer);
    });
    agent.task = fly;
    fly.to(agent.cursor, {
      x,
      y,
      autoAlpha: 1,
      duration: 0.35 + Math.min(0.7, distance / 2200),
      ease: MOVE_EASE,
    });
  }

  draw(agent, layer) {
    // Measured again on arrival in case the layout moved during the flight.
    const rect = layer.el.getBoundingClientRect();
    const x = rect.left + window.scrollX;
    const y = rect.top + window.scrollY;
    const w = rect.width;
    const h = rect.height;
    agent.flip ^= 1;
    const frame = agent.frames[agent.flip];
    this.prepareFrame(frame, layer, w, h);

    const draw = 0.45 + Math.min(0.4, (w + h) / 3000);
    const progress = { p: 0 };
    const tl = this.timeline(() => this.next(agent));
    agent.task = tl;

    tl.set(agent.cursor, { x, y });
    tl.set(frame.root, { x, y, autoAlpha: 1 });
    tl.to(
      progress,
      {
        p: 1,
        duration: draw,
        ease: DRAW_EASE,
        onUpdate: () => this.paintFrame(frame, w, h, progress.p),
      },
      "draw"
    );
    tl.to(agent.cursor, { x: x + w, y: y + h, duration: draw, ease: DRAW_EASE }, "draw");

    if (frame.barsUsed) {
      tl.to(frame.bars.slice(0, frame.barsUsed), {
        scaleX: 1,
        autoAlpha: 1,
        duration: 0.22,
        stagger: 0.05,
        ease: "power2.out",
      });
    }
    if (layer.kind === "media") {
      tl.to(frame.cross, { autoAlpha: 1, duration: 0.2, ease: "power2.out" });
    }

    tl.to({}, { duration: rand(0.15, 0.4) });
    tl.call(() => {
      this.store.build(layer.id);
      this.fadeFrame(frame);
    });
  }

  // ---------------------------------------------------------------- wireframes

  /** Sizes the frame parts for this layer (one layout write per task). */
  prepareFrame(frame, layer, w, h) {
    gsap.killTweensOf([frame.root, frame.cross, ...frame.bars]);
    gsap.set(frame.root, { autoAlpha: 0 });
    frame.label = layer.label ? `${layer.label}  ` : "";

    frame.top.style.width = `${w}px`;
    frame.bottom.style.width = `${w}px`;
    frame.left.style.height = `${h}px`;
    frame.right.style.height = `${h}px`;
    frame.fill.style.width = `${w}px`;
    frame.fill.style.height = `${h}px`;

    if (layer.kind === "media") {
      frame.cross.style.display = "block";
      frame.cross.setAttribute("width", String(w));
      frame.cross.setAttribute("height", String(h));
      gsap.set(frame.cross, { autoAlpha: 0 });
    } else {
      frame.cross.style.display = "none";
    }

    // Grey placeholder lines for text blocks, centered vertically in the frame.
    const barHeight = clamp(Math.round(h * 0.28), 3, 8);
    const step = barHeight + 6;
    const count = layer.kind === "text" ? clamp(Math.floor((h - 6) / step), 1, MAX_BARS) : 0;
    const top = Math.max(0, (h - (count * step - 6)) / 2);
    const pad = Math.min(12, Math.round(w * 0.06));
    const available = Math.max(8, w - pad * 2);
    frame.bars.forEach((bar, i) => {
      if (i >= count) {
        bar.style.display = "none";
        return;
      }
      const last = count > 1 && i === count - 1;
      bar.style.display = "block";
      bar.style.left = `${pad}px`;
      bar.style.top = `${top + i * step}px`;
      bar.style.height = `${barHeight}px`;
      bar.style.width = `${available * (last ? rand(0.35, 0.6) : rand(0.7, 1))}px`;
      gsap.set(bar, { scaleX: 0, autoAlpha: 0 });
    });
    frame.barsUsed = count;

    this.paintFrame(frame, w, h, 0);
  }

  /** Grows the frame from its top-left corner; transforms only. */
  paintFrame(frame, w, h, p) {
    const wp = w * p;
    const hp = h * p;
    frame.top.style.transform = `scaleX(${p})`;
    frame.bottom.style.transform = `translate3d(0, ${hp}px, 0) scaleX(${p})`;
    frame.left.style.transform = `scaleY(${p})`;
    frame.right.style.transform = `translate3d(${wp}px, 0, 0) scaleY(${p})`;
    frame.fill.style.transform = `scale(${p})`;
    frame.handleTR.style.transform = `translate3d(${wp}px, 0, 0)`;
    frame.handleBL.style.transform = `translate3d(0, ${hp}px, 0)`;
    frame.handleBR.style.transform = `translate3d(${wp}px, ${hp}px, 0)`;
    frame.chip.textContent = `${frame.label}${Math.round(wp)} × ${Math.round(hp)}`;
  }

  fadeFrame(frame) {
    const tween = gsap.to(frame.root, {
      autoAlpha: 0,
      duration: 0.25,
      ease: "power2.out",
      onComplete: () => this.active.delete(tween),
    });
    tween.timeScale(this.speed);
    if (this.paused) tween.pause();
    this.active.add(tween);
  }
}
