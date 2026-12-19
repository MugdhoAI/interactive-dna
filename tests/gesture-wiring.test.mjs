import assert from "node:assert/strict";
import test from "node:test";

import { dotPositions, loadApp } from "./helpers.mjs";

function output(overrides = {}) {
    return {
        state: "free",
        distance: null,
        midpoint: null,
        scaleFactor: 1,
        twistDelta: 0,
        ...overrides
    };
}

test("the page exposes the gesture bridge", () => {
    const { sandbox } = loadApp();
    assert.ok(sandbox.window.DNA_GESTURES, "window.DNA_GESTURES should exist");
    assert.equal(typeof sandbox.window.DNA_GESTURES.apply, "function");
});

test("a held output carries and scales the helix from its anchor", () => {
    const { sandbox, system, byId } = loadApp();
    const apply = sandbox.window.DNA_GESTURES.apply;

    apply(output({ state: "held", midpoint: { x: 0.5, y: 0.55 }, scaleFactor: 1 }));
    const anchored = dotPositions(system);
    const anchoredCentroid = anchored.reduce((sum, p) => sum + p.x, 0) / anchored.length;

    apply(output({ state: "held", midpoint: { x: 0.6, y: 0.55 }, scaleFactor: 1.5 }));
    const moved = dotPositions(system);
    const movedCentroid = moved.reduce((sum, p) => sum + p.x, 0) / moved.length;

    assert.ok(
        Math.abs(movedCentroid - anchoredCentroid - 80) < 15,
        "carrying 0.1 of the frame width should pan about 80px, got " + (movedCentroid - anchoredCentroid)
    );
    assert.ok(
        byId["gesture-status"].textContent.includes("Held"),
        "status should name the held state"
    );
});

test("locked and free outputs never move the helix", () => {
    const { sandbox, system } = loadApp();
    const apply = sandbox.window.DNA_GESTURES.apply;

    apply(output({ state: "held", midpoint: { x: 0.5, y: 0.55 }, scaleFactor: 1 }));
    const before = dotPositions(system);

    apply(output({ state: "locked", midpoint: { x: 0.9, y: 0.1 }, scaleFactor: 2 }));
    apply(output({ state: "free", midpoint: { x: 0.1, y: 0.9 }, scaleFactor: 0.5 }));
    const after = dotPositions(system);

    assert.deepEqual(
        after.map((p) => [p.x.toFixed(6), p.y.toFixed(6)]),
        before.map((p) => [p.x.toFixed(6), p.y.toFixed(6)]),
        "locked and free outputs should leave every dot where it was"
    );
});

test("a twist output rotates the helix", () => {
    const { sandbox, system } = loadApp();
    const apply = sandbox.window.DNA_GESTURES.apply;
    const before = dotPositions(system);

    apply(output({ twistDelta: 0.6 }));
    const after = dotPositions(system);

    assert.ok(
        after.some((p, i) => Math.hypot(p.x - before[i].x, p.y - before[i].y) > 3),
        "twisting should move at least one dot"
    );
});


test("resetting the view clears the gesture anchor", () => {
    const { sandbox, system, resetBtn } = loadApp();
    const apply = sandbox.window.DNA_GESTURES.apply;
    const initial = dotPositions(system);

    apply(output({ state: "held", midpoint: { x: 0.5, y: 0.55 }, scaleFactor: 1 }));
    apply(output({ state: "held", midpoint: { x: 0.6, y: 0.55 }, scaleFactor: 1.5 }));
    const carried = dotPositions(system);
    assert.ok(
        carried.some((pos, index) =>
            Math.hypot(pos.x - initial[index].x, pos.y - initial[index].y) > 3),
        "the held output should carry the helix first"
    );

    resetBtn.dispatch("click", {});
    apply(output({ state: "held", midpoint: { x: 0.6, y: 0.55 }, scaleFactor: 1.5 }));
    const after = dotPositions(system);
    for (let i = 0; i < initial.length; i += 1) {
        assert.ok(
            Math.abs(after[i].x - initial[i].x * 1.5) < 0.01 &&
            Math.abs(after[i].y - initial[i].y * 1.5) < 0.01,
            "dot " + i + " should scale about the reset center with no pan, got (" +
            after[i].x + ", " + after[i].y + ")"
        );
    }
});
