import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { SPEEDS, useAgentBuild, useBuildSummary } from "@/components/agents/AgentBuildProvider";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

// Neutral greys, from light to dark, so the stack reads as several agents.
const AVATARS = ["#f4f4f5", "#d4d4d8", "#a1a1aa", "#71717a", "#52525b"];
const swap = {
  initial: { opacity: 0, filter: "blur(2px)" },
  animate: { opacity: 1, filter: "blur(0px)" },
  exit: { opacity: 0, filter: "blur(2px)" },
  transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] },
};

const Divider = ({ className }) => (
  <span aria-hidden="true" className={cn("h-4 w-px shrink-0 bg-white/10", className)} />
);

const Avatars = ({ className }) => (
  <span
    aria-hidden="true"
    data-agent-home="avatars"
    className={cn("items-center -space-x-1", className)}
  >
    {AVATARS.map((tone) => (
      <span
        key={tone}
        className="h-3.5 w-3.5 rounded-full ring-2 ring-[#0d0e11]"
        style={{ background: tone }}
      />
    ))}
  </span>
);

const DockButton = ({ className, children, ...props }) => (
  <button
    type="button"
    className={cn(
      "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 font-medium text-white/80 transition-[color,background-color,transform] duration-150 hover:bg-white/10 hover:text-white active:scale-[0.97] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60",
      className
    )}
    {...props}
  >
    {children}
  </button>
);

/** Small segmented radio group (speed). */
const Segmented = ({ label, options, value, onChange }) => (
  <div
    role="radiogroup"
    aria-label={label}
    className="flex shrink-0 items-center rounded-full bg-white/[0.06] p-0.5"
  >
    {options.map((option) => {
      const checked = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={checked}
          aria-label={option.ariaLabel}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-6 rounded-full px-2 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60",
            checked ? "bg-white text-[#0d0e11]" : "text-white/60 hover:text-white"
          )}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

const Building = () => {
  const { agentCount, speed, setSpeed, skip, replay } = useAgentBuild();
  const { built, total } = useBuildSummary();
  const { t } = useLanguage();
  const ratio = total ? built / total : 0;

  return (
    <>
      <span className="hidden items-center gap-2 pl-2 sm:flex">
        <Avatars className="flex" />
        <span className="whitespace-nowrap">
          <span className="font-medium text-white">{agentCount}</span> {t("agents.agents")}
        </span>
      </span>
      <Divider className="hidden sm:block" />
      <span className="flex shrink-0 flex-col gap-1 pl-2 sm:pl-1">
        <span className="whitespace-nowrap font-mono tabular-nums">
          <span className="text-white">{built}</span> / {total}
          <span className="hidden sm:inline"> {t("agents.layers")}</span>
        </span>
        <span
          role="progressbar"
          aria-label={t("agents.progress")}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={built}
          className="block h-0.5 w-full overflow-hidden rounded-full bg-white/10"
        >
          <span
            className="block h-full origin-left rounded-full bg-[hsl(var(--wire-chip))] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </span>
      </span>
      <Divider />
      <Segmented
        label={t("agents.speed")}
        value={speed}
        onChange={setSpeed}
        options={SPEEDS.map((value) => ({
          value,
          label: `${value}×`,
          ariaLabel: `${t("agents.speed")} ${value}×`,
        }))}
      />
      <DockButton onClick={skip} aria-label={t("agents.skipLabel")}>
        {t("agents.skip")}
      </DockButton>
      <DockButton onClick={replay} aria-label={t("agents.replayLabel")} className="px-2 sm:px-2.5">
        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span className="hidden sm:inline">{t("agents.replay")}</span>
      </DockButton>
    </>
  );
};

const Done = ({ summary }) => {
  const { replay } = useAgentBuild();
  const { t } = useLanguage();

  return (
    <>
      <span className="flex min-w-0 items-center gap-2 pl-2">
        <Avatars className="hidden sm:flex" />
        <span className="truncate whitespace-nowrap">{summary}</span>
      </span>
      <DockButton onClick={replay} aria-label={t("agents.replayLabel")} className="px-2">
        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
      </DockButton>
    </>
  );
};

/**
 * Floating dock at the bottom center: live counters, speed, Skip and Replay while
 * agents build; a one-line summary with Replay once done. With reduced motion
 * nothing is built live, so there is no dock.
 */
const AgentDock = () => {
  const { status, motionOk, agentCount, elapsed } = useAgentBuild();
  const { t, lang } = useLanguage();
  const seconds = (elapsed / 1000).toLocaleString(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const summary = `${t("agents.builtBy")} ${agentCount} ${t("agents.agents")} · ${seconds} s`;
  if (!motionOk) return null;
  const mode = status === "done" ? "done" : "building";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <motion.div
        layout
        role="region"
        data-agent-home="dock"
        aria-label={t("agents.dock")}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          opacity: { duration: 0.3, delay: 0.4 },
          layout: { type: "spring", duration: 0.45, bounce: 0.15 },
        }}
        style={{ borderRadius: 999 }}
        className="pointer-events-auto flex max-w-full items-center border border-white/10 bg-[#0d0e11]/90 p-1 text-[11px] text-white/70 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.65)] backdrop-blur-md"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={mode} {...swap} className="flex min-w-0 items-center gap-1.5">
            {mode === "building" && <Building />}
            {mode === "done" && <Done summary={summary} />}
          </motion.div>
        </AnimatePresence>
        <span className="sr-only" aria-live="polite">
          {mode === "done" ? summary : ""}
        </span>
      </motion.div>
    </div>
  );
};

export default AgentDock;
