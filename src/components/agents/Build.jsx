import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { useBuildStore } from "@/components/agents/AgentBuildProvider";

const BuildContext = createContext(null);
const noopSubscribe = () => () => {};
const alwaysBuilt = () => true;

/** Whether the layer with this id is built. True outside the provider. */
export const useLayerBuilt = (id) => {
  const store = useBuildStore();
  const subscribe = useCallback(
    (fn) => (store ? store.subscribeLayer(id, fn) : noopSubscribe()),
    [store, id]
  );
  const getSnapshot = useCallback(() => (store ? store.isBuilt(id) : true), [store, id]);
  return useSyncExternalStore(subscribe, store ? getSnapshot : alwaysBuilt);
};

/**
 * Whether the nearest enclosing <Build> is built (true when there is none).
 * Lets an entrance animation inside a layer wait until the layer appears.
 */
export const useBuildState = () => useContext(BuildContext)?.built ?? true;

/**
 * One layer of the page that agents build. Renders `as` (a div by default) with
 * its children always in the DOM; until built it is only hidden visually through
 * CSS (opacity + blur, see index.css), so search engines and screen readers keep
 * the content. Nested layers wait for their parent. Focusing an unbuilt layer
 * builds it at once so keyboard users never land on invisible content.
 *
 * kind: "text" (placeholder lines), "media" (crossed box) or "block" (plain box).
 * label: optional short tag shown in the wireframe chip, e.g. "h2", "img".
 * layerId: stable id, only needed when code outside the layer reads its state
 * with useLayerBuilt(); `id` stays a plain DOM attribute.
 */
const Build = forwardRef(function Build(
  { as: Tag = "div", layerId, kind = "block", label = "", children, ...rest },
  forwardedRef
) {
  const store = useBuildStore();
  const autoId = useId();
  const id = layerId ?? autoId;
  const parent = useContext(BuildContext);
  const parentId = parent?.id ?? null;
  const nodeRef = useRef(null);
  const built = useLayerBuilt(id);
  // Only a layer that was hidden plays the reveal; one that starts built (reduced
  // motion, or mounted after the build finished) just appears.
  const wasHidden = useRef(!built);
  if (!built) wasHidden.current = true;
  const state = built ? (wasHidden.current ? "reveal" : "true") : "false";

  const setRef = useCallback(
    (node) => {
      nodeRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef]
  );

  // Kind and label are read once; layers do not change type while mounted.
  useLayoutEffect(() => {
    if (!store || !nodeRef.current) return undefined;
    return store.register(id, { el: nodeRef.current, kind, label, parentId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, id, parentId]);

  const context = useMemo(() => ({ id, built }), [id, built]);

  return (
    <BuildContext.Provider value={context}>
      <Tag
        ref={setRef}
        data-build=""
        data-built={state}
        onFocusCapture={built || !store ? undefined : () => store.build(id)}
        {...rest}
      >
        {children}
      </Tag>
    </BuildContext.Provider>
  );
});

export default Build;
