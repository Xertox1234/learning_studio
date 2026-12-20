import { createEditorialStage } from "../../../src/studio/engine-c.ts";

/**
 * Python names and lists — Engine C scene.
 *
 *   top:     one wide tile holding the line of Python that just ran
  *   middle:  name tags nums, other, backup (stage nodes) — a tag appears once its name is bound
 *   bottom:  each list object as a strip of keycaps, one per item
 *   threads: one arc per name, from the tag to the list it refers to
 *
 * Colour: cobalt marks a name being bound or a list being made, orange marks a list being changed,
 * and on a change every thread into that list lights up, so you can see who sees the change.
 */

const LOGICAL_W = 1120;
const LOGICAL_H = 640;

const CAMERA_PRESETS = {
  overview: { x: 560, y: 300, zoom: 1.0 },
  names_focus: { x: 560, y: 250, zoom: 1.08 },
  lists_focus: { x: 560, y: 340, zoom: 1.04 },
};

const NAME_X = { nums: 328, other: 508, backup: 688 };
// List 1 sits in the middle until a copy exists, then slides left to make room for list 2.
const LIST_CENTER = { list_1: 380, list_2: 740 };
const LONE_CENTER = 560;
const NODE_W = 104;
const NODE_H = 56;
const ITEM_W = 60;
const ITEM_GAP = 10;

export function mount(canvas, ctx = {}) {
  const stage = createEditorialStage(canvas, {
    width: LOGICAL_W,
    height: LOGICAL_H,
    grid: 16,
    theme: ctx.theme === "dark" ? "dark" : "light",
    cameraPresets: CAMERA_PRESETS,
    initialCamera: "overview",
  });

  function syncScene(sim = {}) {
    const names = sim.names || { nums: null, other: null, backup: null };
    const lists = Array.isArray(sim.lists) ? sim.lists : [];
    const changed = sim.changedList || null;
    const made = sim.newList || null;
    const bound = sim.boundName || null;
    const active = new Set(["code_line"]);

    stage.stageNode("code_line", {
      x: 400,
      y: 64,
      w: 320,
      h: 56,
      shape: "tile",
      value: String(sim.code || "nums = [1, 2]"),
      sublabel: `line ${sim.lineNumber || 1} of ${sim.lineCount || 5}`,
      state: "active",
      accent: changed ? "orange" : "cobalt",
      group: "code",
      visible: true,
    });

    for (const name of ["nums", "other", "backup"]) {
      const id = `name_${name}`;
      active.add(id);
      stage.stageNode(id, {
        x: NAME_X[name],
        y: 196,
        w: NODE_W,
        h: NODE_H,
        shape: "tile",
        value: name,
        sublabel: "name",
        state: bound === name ? "active" : "idle",
        accent: bound === name ? "cobalt" : null,
        group: "names",
        visible: names[name] !== null,
      });
    }

    // Where each list's threads land: the middle of its tray, nudged into a gap between keycaps when the
    // middle falls on one, so a thread never looks as if it points at a single item.
    const landing = {};
    for (const list of lists) {
      active.add(list.id);
      const w = list.items.length * ITEM_W + (list.items.length - 1) * ITEM_GAP;
      const last = list.items.length - 1;
      const x = Math.round((lists.length === 1 ? LONE_CENTER : LIST_CENTER[list.id]) - w / 2);
      const nudge = list.items.length % 2 === 1 ? (ITEM_W + ITEM_GAP) / 2 : 0;
      landing[list.id] = [x + w / 2 + nudge, 404];
      stage.strip(list.id, {
        x,
        y: 404,
        eyebrow: list.label,
        items: list.items.map((value, i) => {
          const isNew = made === list.id;
          const isAppended = changed === list.id && i === last;
          return {
            id: `${list.id}_${i}`,
            key: String(value),
            occupied: true,
            active: isNew || isAppended,
            accent: isAppended ? "orange" : isNew ? "cobalt" : null,
          };
        }),
        itemW: ITEM_W,
        itemH: 46,
        gap: ITEM_GAP,
        group: "lists",
        visible: true,
      });
    }

    for (const name of ["nums", "other", "backup"]) {
      const target = names[name];
      if (!target) continue;
      const id = `ref_${name}`;
      active.add(id);
      const lit = bound === name || changed === target;
      stage.arcLink(id, {
        from: `name_${name}`,
        to: landing[target] || target,
        active: lit,
        pulse: lit,
        accent: lit ? (changed === target ? "orange" : "cobalt") : null,
        pulseSpeed: 0.58,
        group: "refs",
        visible: true,
      });
    }

    stage.removeMissing(active);
  }

  return {
    engineKind: "C",
    getRegisteredIds() {
      return stage.getRegisteredIds();
    },
    getCameraPresets() {
      return stage.getCameraPresets();
    },
    setFocus(ids, accents) {
      stage.setFocus(ids, accents);
    },
    setReveal(ids) {
      stage.setReveal(ids);
    },
    setCamera(preset, zoom) {
      stage.setCamera(preset || "overview", zoom);
    },
    resetCamera() {
      stage.resetCamera();
    },
    setTheme(theme) {
      stage.setTheme(theme === "dark" ? "dark" : "light");
    },
    resize() {
      stage.resize();
    },
    getCalloutPos(targetId) {
      return stage.projectAnchor(targetId);
    },
    update(dt, sim = {}) {
      const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0.016;
      syncScene(sim);
      stage.render(safeDt);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
