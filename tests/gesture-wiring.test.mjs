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
        pointer: null,
        click: null,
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

test("a gesture click selects the base under the fingertip", () => {
    const { sandbox, system, byId } = loadApp();
    const apply = sandbox.window.DNA_GESTURES.apply;
    const positions = dotPositions(system);
    const target = positions[0];

    apply(output({
        click: { x: target.x / 800 + 0.5, y: target.y / 600 + 0.5 }
    }));

    assert.ok(byId["info-card"].classList.contains("active"), "the info panel should open");
    assert.ok(
        byId["modal-stats"].textContent.includes("Rung 1 of 35"),
        "the panel should name the clicked rung, got " + byId["modal-stats"].textContent
    );
});

test("the pointer output places and hides the hand cursor", () => {
    const { sandbox, byId } = loadApp();
    const apply = sandbox.window.DNA_GESTURES.apply;
    const pointer = byId["hand-pointer"];

    apply(output({ pointer: { x: 0.25, y: 0.5 } }));
    assert.equal(pointer.style.left, "200px");
    assert.equal(pointer.style.top, "300px");
    assert.equal(pointer.style.opacity, "1");

    apply(output({}));
    assert.equal(pointer.style.opacity, "0");
});
