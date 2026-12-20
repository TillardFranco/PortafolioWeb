import React, { useEffect, useRef } from "react";
import { MousePointer2 } from "lucide-react";
import LogoMark from "@/components/LogoMark";
import { useAgentBuild, useBuildStore } from "@/components/agents/AgentBuildProvider";
import { AgentEngine } from "@/components/agents/engine";

const BARS = [0, 1, 2, 3];
const FRAMES = [0, 1];

/** Static markup for one wireframe; the engine positions and animates its parts. */
const Frame = ({ agent }) => (
  <div className="agent-frame" data-agent-frame={agent}>
    <i data-part="fill" />
    <svg data-part="cross" className="agent-cross" preserveAspectRatio="none" viewBox="0 0 100 100">
      <line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" />
      <line x1="100" y1="0" x2="0" y2="100" vectorEffect="non-scaling-stroke" />
    </svg>
    {BARS.map((bar) => (
      <i key={bar} data-part="bar" />
    ))}
    <i data-part="top" />
    <i data-part="right" />
    <i data-part="bottom" />
    <i data-part="left" />
    <i data-part="h-tl" />
    <i data-part="h-tr" />
    <i data-part="h-bl" />
    <i data-part="h-br" />
    <span data-part="chip" className="font-sans" />
  </div>
);

const Swarm = () => {
  const { agentCount, attachEngine } = useAgentBuild();
  const store = useBuildStore();
  const layerRef = useRef(null);
  const markRef = useRef(null);
  const agents = Array.from({ length: agentCount }, (_, i) => i);

  useEffect(() => {
    const engine = new AgentEngine({ store, layer: layerRef.current, mark: markRef.current });
    const detach = attachEngine(engine);
    return () => {
      detach();
      engine.destroy();
    };
  }, [store, attachEngine]);

  return (
    <div className="agent-overlay" aria-hidden="true">
      <div ref={markRef} className="agent-mark">
        <LogoMark className="h-10 w-10" />
      </div>
      <div ref={layerRef} className="agent-layer">
        {agents.map((i) =>
          FRAMES.map((frame) => <Frame key={`${i}-${frame}`} agent={i} />)
        )}
        {agents.map((i) => (
          <div key={i} data-agent={i} className="agent-cursor">
            <MousePointer2 className="agent-icon" fill="#fff" strokeWidth={1.5} />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Fixed, non-interactive overlay with the agent cursors and their wireframes.
 * Not rendered at all with reduced motion.
 */
const AgentSwarm = () => {
  const { motionOk } = useAgentBuild();
  return motionOk ? <Swarm /> : null;
};

export default AgentSwarm;
