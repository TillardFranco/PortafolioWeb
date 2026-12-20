import React, { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, RotateCcw, Users } from "lucide-react";
import GridLines from "@/components/GridLines";
import Build from "@/components/agents/Build";
import DropLetters from "@/components/hero/DropLetters";
import PixelWord from "@/components/hero/PixelWord";
import SelectionFrame from "@/components/hero/SelectionFrame";
import { CollaboratorCursor, VisitorTag } from "@/components/hero/CanvasCursors";
import { useCanvasLayout } from "@/components/hero/useCanvasLayout";
import { profile } from "@/data/profile";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

const wordClass =
  "text-[clamp(3.25rem,11.5vw,10rem)] font-semibold uppercase leading-none tracking-[-0.04em]";

const chipClass =
  "inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium transition-colors";

// Dragging needs a mouse; on touch screens it would block page scrolling.
const canDrag = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

/**
 * An item on the canvas: drag it anywhere inside the hero and it stays where it
 * is dropped (see useCanvasLayout). Selectable items show the selection frame.
 * A drag never counts as a click, so links and buttons only fire on real clicks.
 * The content (and its selection frame) is an agent-built layer unless `build` is false;
 * the layer sits inside the draggable box so its wireframe follows a moved item.
 */
const CanvasItem = ({
  position,
  itemRef,
  constraintsRef,
  onDragEnd,
  selected,
  onSelect,
  label,
  build = {},
  className,
  children,
  ...motionProps
}) => {
  const content = (
    <>
      {children}
      {selected && <SelectionFrame label={label} />}
    </>
  );

  const [draggable] = useState(canDrag);
  const dragged = useRef(false);

  return (
    <motion.div
      ref={itemRef}
      drag={draggable}
      dragMomentum={false}
      dragElastic={0.06}
      dragConstraints={constraintsRef}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={onDragEnd}
      onClickCapture={(event) => {
        if (!dragged.current) return;
        event.preventDefault();
        event.stopPropagation();
        dragged.current = false;
      }}
      onPointerDown={() => {
        dragged.current = false;
        onSelect?.();
      }}
      whileDrag={{ scale: 1.02, zIndex: 20 }}
      style={{ x: position.x, y: position.y }}
      className={cn(
        "relative inline-block select-none",
        draggable && "cursor-grab touch-none active:cursor-grabbing",
        className
      )}
      {...motionProps}
    >
      {build ? (
        <Build as="span" kind={build.kind} label={build.label} className="relative block">
          {content}
        </Build>
      ) : (
        content
      )}
    </motion.div>
  );
};

const Switch = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="group inline-flex items-center gap-3 rounded-full py-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
  >
    <span
      className={cn(
        "flex h-6 w-10 items-center rounded-full p-1 transition-colors duration-300",
        checked ? "bg-brand" : "bg-foreground/15"
      )}
    >
      <motion.span
        animate={{ x: checked ? 16 : 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        className="h-4 w-4 rounded-full bg-background shadow-sm"
      />
    </span>
    {label}
  </button>
);

const HeroSection = () => {
  const canvasRef = useRef(null);
  const [pixelated, setPixelated] = useState(true);
  const [selected, setSelected] = useState("first");
  const [collab, setCollab] = useState(true);
  const { t, pick } = useLanguage();
  const layout = useCanvasLayout(canvasRef);

  const togglePixels = (value) => {
    setPixelated(value);
    setSelected(value ? "first" : "last");
  };

  /** Props for a movable item; text items are also selectable. */
  const canvasItem = (id, { selectable = false, build } = {}) => ({
    position: layout.position(id),
    itemRef: layout.register(id),
    constraintsRef: canvasRef,
    onDragEnd: layout.persist,
    build,
    ...(selectable && {
      selected: selected === id,
      onSelect: () => setSelected(id),
      label: t("hero.selection"),
    }),
  });

  return (
    <section
      id="hero"
      ref={canvasRef}
      className="relative overflow-hidden"
      aria-labelledby="hero-title"
    >
      <GridLines className="text-foreground/[0.07]" />
      <CollaboratorCursor
        containerRef={canvasRef}
        name={profile.firstName}
        visible={collab}
        messages={t("hero.cursorMessages")}
      />
      <VisitorTag containerRef={canvasRef} label={t("hero.you")} />

      <div className="relative mx-auto flex min-h-[calc(100dvh-4rem)] max-w-[1400px] flex-col px-4 pb-12 pt-6 md:px-6 md:pt-8">
        {/* Controls stay above dropped text so they remain clickable. */}
        <div className="relative z-10 flex flex-wrap items-center gap-3">
          {profile.available && (
            <CanvasItem {...canvasItem("available", { build: { label: "a" } })}>
              <a href="#contact" draggable={false} className={cn(chipClass, "hover:border-foreground/30")}>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
                {t("hero.available")}
              </a>
            </CanvasItem>
          )}
          <CanvasItem
            {...canvasItem("collab", { build: { label: "button" } })}
            className="hidden md:inline-block"
          >
            <button
              type="button"
              onClick={() => setCollab((value) => !value)}
              aria-pressed={collab}
              className={cn(chipClass, "text-muted-foreground hover:text-foreground")}
            >
              <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t(collab ? "hero.collabOn" : "hero.collabOff")}
            </button>
          </CanvasItem>
          <AnimatePresence>
            {layout.moved && (
              <CanvasItem
                key="reset"
                {...canvasItem("reset", { build: false })}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
              >
                <button
                  type="button"
                  onClick={layout.reset}
                  className={cn(chipClass, "text-muted-foreground hover:text-foreground")}
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {t("hero.resetLayout")}
                </button>
              </CanvasItem>
            )}
          </AnimatePresence>
        </div>

        <div className="flex flex-1 flex-col justify-center py-14 md:py-10">
          <h1 id="hero-title" className="sr-only">
            {profile.fullName}, {pick(profile.role)}
          </h1>

          <div className="grid grid-cols-1 items-start gap-y-8 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-10">
            {/* No fade on this wrapper: DropLetters owns the first name's entrance. */}
            <div className="order-1 lg:order-none lg:col-span-7" aria-hidden="true">
              <CanvasItem
                {...canvasItem("first", { selectable: true, build: { kind: "text", label: "h1" } })}
              >
                <span className={wordClass}>
                  <DropLetters text={profile.firstName} delay={0.15} />
                </span>
              </CanvasItem>
            </div>

            <div className="order-3 lg:order-none lg:col-span-4 lg:col-start-9 lg:pt-3">
              <CanvasItem
                {...canvasItem("bio", { selectable: true, build: { kind: "text", label: "p" } })}
              >
                <p className="max-w-[44ch] text-base leading-relaxed text-muted-foreground md:text-lg">
                  {pick(profile.bio)}
                </p>
              </CanvasItem>
            </div>

            <div className="order-2 lg:order-none lg:col-span-9 lg:col-start-4" aria-hidden="true">
              <CanvasItem
                {...canvasItem("last", { selectable: true, build: { kind: "text", label: "h1" } })}
              >
                <span className={cn(wordClass, "block")}>
                  {pixelated ? (
                    <PixelWord text={profile.lastName.toUpperCase()} />
                  ) : (
                    <DropLetters text={profile.lastName} />
                  )}
                </span>
              </CanvasItem>
            </div>

            <div className="relative z-10 order-4 flex flex-wrap items-center gap-x-8 gap-y-4 lg:order-none lg:col-span-6 lg:col-start-4">
              <CanvasItem {...canvasItem("discover", { build: { label: "a" } })}>
                <a
                  href="#projects"
                  draggable={false}
                  className="group inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-medium uppercase tracking-[0.08em] text-background shadow-[0_12px_30px_-14px_rgba(15,20,35,0.55)] transition-transform active:scale-[0.98]"
                >
                  {t("hero.discover")}
                  <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
                </a>
              </CanvasItem>
              <CanvasItem {...canvasItem("pixel", { build: { label: "button" } })}>
                <Switch
                  checked={pixelated}
                  onChange={togglePixels}
                  label={t("hero.pixelMode")}
                />
              </CanvasItem>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
