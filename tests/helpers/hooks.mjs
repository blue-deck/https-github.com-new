import { React } from "./loadModule.mjs";

/** Every element a component has returned, also those inside a field. */
export function partsOf(node) {
  if (Array.isArray(node)) return node.flatMap(partsOf);
  if (!node?.props) return [];
  const { children } = node.props;
  return [
    node,
    ...partsOf(typeof children === "function" ? children({}) : children),
  ];
}

const differs = (before, after) =>
  !before || !after || after.some((value, i) => !Object.is(value, before[i]));

/**
 * Runs hooks the way a page on the screen does, without a browser around it.
 * Give `react` to the loaded module in place of React; `show(hook)` is a
 * component that uses this hook until it `leave()`s. `elementOf` makes what
 * stands in the browser for a part with a `ref`.
 */
export function stage() {
  let drawn = null;
  const place = (make) => {
    const index = drawn.next++;
    return (drawn.places[index] ??= make());
  };

  const hooks = {
    useState(initial) {
      const { draw } = drawn;
      const state = place(() => ({
        value: typeof initial === "function" ? initial() : initial,
      }));
      return [
        state.value,
        (next) => {
          state.value = typeof next === "function" ? next(state.value) : next;
          draw();
        },
      ];
    },
    useRef: (initial) => place(() => ({ current: initial })),
    useId: () => `id-${drawn.places.indexOf(place(() => ({})))}`,
    useMemo(make, needs) {
      const memo = place(() => ({}));
      if (differs(memo.needs, needs)) {
        Object.assign(memo, { value: make(), needs });
      }
      return memo.value;
    },
    useCallback: (callback, needs) => hooks.useMemo(() => callback, needs),
    useEffect(effect, needs) {
      const { after } = drawn;
      const running = place(() => ({ isEffect: true }));
      if (!differs(running.needs, needs)) return;
      after.push(() => {
        running.needs = needs;
        running.end?.();
        running.end = effect();
      });
    },
    useLayoutEffect: (effect, needs) => hooks.useEffect(effect, needs),
    useImperativeHandle(ref, make, needs) {
      hooks.useEffect(() => {
        if (ref) ref.current = make();
      }, needs);
    },
    useSyncExternalStore(subscribe, read) {
      const { draw } = drawn;
      hooks.useEffect(() => subscribe(draw), [subscribe]);
      return read();
    },
  };

  return {
    react: { ...React, ...hooks },
    show(hook, elementOf) {
      const part = { places: [], after: [], next: 0, draw };
      let shown;
      let busy = false;
      let again = false;
      let left = false;
      function draw() {
        again = true;
        if (busy || left) return;
        busy = true;
        while (again) {
          again = false;
          part.next = 0;
          drawn = part;
          shown = hook();
          drawn = null;
          for (const { props } of elementOf ? partsOf(shown) : []) {
            if (props.ref) props.ref.current ??= elementOf(props);
          }
          const effects = part.after.splice(0);
          // What changes a state while it is drawn is drawn anew first.
          if (!again) for (const run of effects) run();
        }
        busy = false;
      }
      draw();
      return {
        /** What the hook has returned last. */
        get now() {
          return shown;
        },
        /** Draws it once more, as when what stands around it has changed. */
        again: draw,
        leave() {
          left = true;
          for (const { end } of part.places) end?.();
        },
      };
    },
  };
}
