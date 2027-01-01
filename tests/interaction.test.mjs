import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dotPositions, dotScales, loadApp, pointerEvent } from "./helpers.mjs";

test("wheel zoom repaints immediately when animation is not running", () => {
    const { system, viewport } = loadApp();
    const beforeScales = dotScales(system);

    viewport.dispatch("wheel", { deltaY: -100, preventDefault() {} });

    const afterScales = dotScales(system);
    assert.equal(afterScales.length, beforeScales.length);
    assert.ok(
        afterScales.some((scale, index) => scale > beforeScales[index]),
        "wheel zoom in should increase a nucleotide scale without waiting for an animation frame"
    );
});

test("keyboard zoom changes scale and clamps at the zoom limits", () => {
    const { system, doc } = loadApp();
    const beforeScales = dotScales(system);

    doc.dispatch("keydown", { key: "+" });
    const zoomedIn = dotScales(system);
    assert.ok(
        zoomedIn.some((scale, index) => scale > beforeScales[index]),
        "pressing + should increase a nucleotide scale"
    );

    doc.dispatch("keydown", { key: "-" });
    const zoomedBack = dotScales(system);
    assert.deepEqual(
        zoomedBack.map((scale) => scale.toFixed(6)),
        beforeScales.map((scale) => scale.toFixed(6)),
        "pressing - once after + once should return to the starting zoom"
    );

    const zoomOut = () => {
        const { system: nextSystem, doc: nextDoc } = loadApp();
        for (let i = 0; i < 40; i += 1) {
            nextDoc.dispatch("keydown", { key: "-" });
        }
        return dotScales(nextSystem);
    };
    const minScales = zoomOut();
    const minScalesAgain = zoomOut();
    assert.deepEqual(
        minScalesAgain.map((scale) => scale.toFixed(6)),
        minScales.map((scale) => scale.toFixed(6)),
        "repeated - presses should stop at the minimum zoom"
    );
    assert.ok(
        minScales.some((scale, index) => scale < beforeScales[index]),
        "repeated - presses should zoom out below the starting zoom"
    );

    const zoomIn = () => {
        const { system: nextSystem, doc: nextDoc } = loadApp();
        for (let i = 0; i < 40; i += 1) {
            nextDoc.dispatch("keydown", { key: "+" });
        }
        return dotScales(nextSystem);
    };
    const maxScales = zoomIn();
    const maxScalesAgain = zoomIn();
    assert.deepEqual(
        maxScalesAgain.map((scale) => scale.toFixed(6)),
        maxScales.map((scale) => scale.toFixed(6)),
        "repeated + presses should stop at the maximum zoom"
    );
    assert.ok(
        maxScales.some((scale, index) => scale > beforeScales[index]),
        "repeated + presses should zoom in above the starting zoom"
    );
});

test("Reset view button restores the starting camera", () => {
    const { system, viewport, resetBtn } = loadApp();
    const before = dotPositions(system);

    viewport.dispatch("pointerdown", pointerEvent(viewport, 1, 100, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 160, 80));
    viewport.dispatch("wheel", { deltaY: -100, preventDefault() {} });
    const moved = dotPositions(system);
    assert.ok(
        moved.some((pos, index) =>
            Math.hypot(pos.x - before[index].x, pos.y - before[index].y) > 3
        ),
        "dragging and zooming should move the dots first"
    );

    resetBtn.dispatch("click", {});

    const after = dotPositions(system);
    assert.deepEqual(
        after.map((pos) => [pos.x.toFixed(6), pos.y.toFixed(6)]),
        before.map((pos) => [pos.x.toFixed(6), pos.y.toFixed(6)]),
        "Reset view should restore the starting dot positions"
    );
});

test("Pause button pauses rotation and Resume restarts it", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.ok(
        html.includes('id="pause-btn"'),
        "index.html should contain a pause button in the HUD"
    );

    const { pauseBtn, doc, frameCalls } = loadApp({ reducedMotion: false });
    assert.equal(frameCalls.requested, 1, "the animation should start on load");

    pauseBtn.dispatch("click", {});
    assert.equal(
        frameCalls.cancelled,
        1,
        "clicking Pause should cancel the animation frame"
    );
    assert.equal(
        pauseBtn.textContent,
        "Resume",
        "the button label should switch to Resume while paused"
    );

    doc.dispatch("visibilitychange", {});
    assert.equal(
        frameCalls.requested,
        1,
        "becoming visible again should not restart a manually paused rotation"
    );

    pauseBtn.dispatch("click", {});
    assert.equal(
        frameCalls.requested,
        2,
        "clicking Resume should request a new animation frame"
    );
    assert.equal(
        pauseBtn.textContent,
        "Pause",
        "the button label should switch back to Pause while running"
    );

    pauseBtn.dispatch("click", {});
    assert.equal(
        frameCalls.cancelled,
        2,
        "clicking Pause again should cancel the animation frame again"
    );
    assert.equal(pauseBtn.textContent, "Resume");
});

test("wheel zoom keeps the point under the cursor in place", () => {
    // Cursor at (700, 300) in an 800x600 viewport, so 300px right of center.
    // Zooming in from 0.8 to 0.9 scales every dot about that cursor point.
    const { system, viewport } = loadApp();
    const before = dotPositions(system);

    viewport.dispatch("wheel", { clientX: 700, clientY: 300, deltaY: -100, preventDefault() {} });

    const after = dotPositions(system);
    const ratio = 0.9 / 0.8;
    for (let i = 0; i < before.length; i += 1) {
        const expectedX = ratio * (before[i].x - 300) + 300;
        const expectedY = ratio * before[i].y;
        assert.ok(
            Math.abs(after[i].x - expectedX) < 0.01 && Math.abs(after[i].y - expectedY) < 0.01,
            "dot " + i + " should scale about the cursor, expected (" +
            expectedX.toFixed(2) + ", " + expectedY.toFixed(2) + "), got (" +
            after[i].x.toFixed(2) + ", " + after[i].y.toFixed(2) + ")"
        );
    }
});

test("wheel zoom at the viewport center does not pan", () => {
    const { system, viewport } = loadApp();
    const before = dotPositions(system);

    viewport.dispatch("wheel", { clientX: 400, clientY: 300, deltaY: -100, preventDefault() {} });

    const after = dotPositions(system);
    const ratio = 0.9 / 0.8;
    for (let i = 0; i < before.length; i += 1) {
        assert.ok(
            Math.abs(after[i].x - ratio * before[i].x) < 0.01 &&
            Math.abs(after[i].y - ratio * before[i].y) < 0.01,
            "dot " + i + " should scale about the center with no pan"
        );
    }
});

test("info panel shows the rung number for a base and a bond", () => {
    const { system, modal, modalStats } = loadApp();

    const dot = system.children.find(
        (child) => child.className === "nucleotide" && child.dataset.layer === "4"
    );
    assert.ok(dot, "a nucleotide from rung 5 should exist");
    system.dispatch("click", { target: dot });

    assert.ok(modal.classList.contains("active"), "clicking a base should open the panel");
    assert.ok(
        modalStats.textContent.includes("Rung 5 of 35"),
        "base stats should name its rung, got " + modalStats.textContent
    );
    assert.ok(
        modalStats.textContent.startsWith("Class: "),
        "base stats should keep the class first, got " + modalStats.textContent
    );

    const bond = system.children.find(
        (child) => child.className === "connector" && child.dataset.layer === "9"
    );
    assert.ok(bond, "a connector from rung 10 should exist");
    system.dispatch("click", { target: bond });

    assert.ok(
        modalStats.textContent.includes("Rung 10 of 35"),
        "bond stats should name its rung, got " + modalStats.textContent
    );
    assert.ok(
        modalStats.textContent.startsWith("Hydrogen bonds: "),
        "bond stats should keep the bond count first, got " + modalStats.textContent
    );
});

test("opening the info panel pauses rotation, closing it resumes", () => {
    const { system, modal, doc, frameCalls } = loadApp({ reducedMotion: false });
    assert.equal(frameCalls.requested, 1, "the animation should start on load");

    const dot = system.children.find((child) => child.className === "nucleotide");
    assert.ok(dot, "a nucleotide should exist");
    system.dispatch("click", { target: dot });

    assert.ok(modal.classList.contains("active"), "clicking a base should open the panel");
    assert.equal(frameCalls.cancelled, 1, "opening the panel should cancel the animation frame");

    doc.dispatch("keydown", { key: "Escape" });
    assert.ok(!modal.classList.contains("active"), "Escape should close the panel");
    assert.equal(frameCalls.requested, 2, "closing the panel should request a new animation frame");
});

test("helix structure has 35 rungs with two bases and one bond each", () => {
    const { system } = loadApp();

    const dots = system.children.filter((child) => child.className === "nucleotide");
    const bonds = system.children.filter((child) => child.className === "connector");
    assert.equal(dots.length, 70, "the helix should have 70 nucleobases");
    assert.equal(bonds.length, 35, "the helix should have 35 connectors");

    for (let i = 0; i < 35; i += 1) {
        const layer = String(i);
        const rungDots = dots.filter((dot) => dot.dataset.layer === layer);
        assert.equal(rungDots.length, 2, "rung " + layer + " should have two bases");
        assert.deepEqual(
            rungDots.map((dot) => dot.dataset.part).sort(),
            ["dot1", "dot2"],
            "rung " + layer + " should have a dot1 and a dot2"
        );

        const rungBonds = bonds.filter((bond) => bond.dataset.layer === layer);
        assert.equal(rungBonds.length, 1, "rung " + layer + " should have one bond");
        assert.equal(rungBonds[0].dataset.part, "bond");

        for (const dot of rungDots) {
            assert.equal(dot.tabIndex, 0, "bases should be keyboard focusable");
            assert.equal(dot.attributes.role, "button");
            assert.ok(dot.attributes["aria-label"], "bases should name the nucleobase");
        }
        assert.equal(rungBonds[0].tabIndex, 0, "bonds should be keyboard focusable");
        assert.equal(rungBonds[0].attributes.role, "button");
        assert.ok(rungBonds[0].attributes["aria-label"], "bonds should name the base pair");
    }
});

test("nucleotide opacity stays within range after a large X rotation", () => {
    const { system, viewport } = loadApp();

    // Drag up far enough to rotate the helix about 90 degrees on X:
    // bases near the ends then project with a scale well above 1,
    // and their opacity used to reach about 2.38, outside the valid
    // CSS opacity range of 0 to 1.
    viewport.dispatch("pointerdown", pointerEvent(viewport, 1, 100, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 100, 100 - 314));

    const opacities = system.children
        .filter((child) => child.className === "nucleotide")
        .map((child) => Number(child.style.opacity));

    assert.ok(opacities.length > 0);
    for (const opacity of opacities) {
        assert.ok(
            opacity >= 0.2 && opacity <= 1,
            "nucleotide opacity should stay in [0.2, 1], got " + opacity
        );
    }
});

test("moving a pinch sideways carries the helix with it", () => {
    const { system, viewport } = loadApp();

    viewport.dispatch("pointerdown", pointerEvent(viewport, 1, 100, 100));
    viewport.dispatch("pointerdown", pointerEvent(viewport, 2, 200, 100));

    const before = dotPositions(system);
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 140, 120));
    viewport.dispatch("pointermove", pointerEvent(viewport, 2, 240, 120));
    const after = dotPositions(system);

    for (let i = 0; i < before.length; i += 1) {
        assert.ok(
            Math.abs(after[i].x - before[i].x - 40) < 0.01 &&
            Math.abs(after[i].y - before[i].y - 20) < 0.01,
            "dot " + i + " should be carried by the pinch center, got shift (" +
            (after[i].x - before[i].x) + ", " + (after[i].y - before[i].y) + ")"
        );
    }
});

test("ending a pinch does not make the remaining pointer jump", () => {
    const { system, viewport } = loadApp();

    viewport.dispatch("pointerdown", pointerEvent(viewport, 1, 100, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 115, 100));

    viewport.dispatch("pointerdown", pointerEvent(viewport, 2, 200, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 90, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 2, 210, 100));

    viewport.dispatch("pointerup", pointerEvent(viewport, 2, 210, 100));

    const before = dotPositions(system);
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 91, 100));
    const after = dotPositions(system);

    let maxMove = 0;
    for (let i = 0; i < before.length; i += 1) {
        maxMove = Math.max(
            maxMove,
            Math.hypot(after[i].x - before[i].x, after[i].y - before[i].y)
        );
    }

    assert.ok(
        maxMove < 3,
        "a 1px move after a pinch should move dots by less than 3px, got " + maxMove
    );
});

test("resuming rotation while the info panel is open does not restart it", () => {
    const { system, modal, doc, pauseBtn, frameCalls } = loadApp({ reducedMotion: false });
    const dot = system.children.find((child) => child.className === "nucleotide");
    system.dispatch("click", { target: dot });
    assert.ok(modal.classList.contains("active"));
    assert.equal(frameCalls.cancelled, 1);

    pauseBtn.dispatch("click", {});
    pauseBtn.dispatch("click", {});
    assert.equal(
        frameCalls.requested,
        1,
        "Resume should not restart rotation while the panel is open"
    );

    doc.dispatch("visibilitychange", {});
    assert.equal(
        frameCalls.requested,
        1,
        "becoming visible should not restart rotation while the panel is open"
    );

    doc.dispatch("keydown", { key: "Escape" });
    assert.equal(frameCalls.requested, 2, "closing the panel should resume rotation");
});

test("arrow keys rotate the view and opposite arrows undo each other", () => {
    const { system, doc } = loadApp();
    const before = dotPositions(system);
    let prevented = 0;
    const key = (name) => ({ key: name, preventDefault() { prevented += 1; } });

    doc.dispatch("keydown", key("ArrowRight"));
    doc.dispatch("keydown", key("ArrowUp"));
    const rotated = dotPositions(system);
    assert.ok(
        rotated.some((pos, index) =>
            Math.hypot(pos.x - before[index].x, pos.y - before[index].y) > 3),
        "arrow keys should rotate the helix"
    );
    assert.equal(prevented, 2, "arrow keys should not scroll the page");

    doc.dispatch("keydown", key("ArrowLeft"));
    doc.dispatch("keydown", key("ArrowDown"));
    const restored = dotPositions(system);
    assert.deepEqual(
        restored.map((pos) => [pos.x.toFixed(6), pos.y.toFixed(6)]),
        before.map((pos) => [pos.x.toFixed(6), pos.y.toFixed(6)]),
        "opposite arrows should return to the starting view"
    );
});

test("wheel zoom normalizes line based scrolling", () => {
    const lineApp = loadApp();
    lineApp.viewport.dispatch("wheel", { deltaY: -3, deltaMode: 1, preventDefault() {} });
    const lineScales = dotScales(lineApp.system);

    const pixelApp = loadApp();
    pixelApp.viewport.dispatch("wheel", { deltaY: -48, deltaMode: 0, preventDefault() {} });
    const pixelScales = dotScales(pixelApp.system);

    assert.deepEqual(
        lineScales.map((scale) => scale.toFixed(6)),
        pixelScales.map((scale) => scale.toFixed(6)),
        "3 lines of wheel scroll should zoom like 48 pixels"
    );
});

test("lifting a third pointer does not make the pinch jump", () => {
    const { system, viewport } = loadApp();

    viewport.dispatch("pointerdown", pointerEvent(viewport, 1, 100, 100));
    viewport.dispatch("pointerdown", pointerEvent(viewport, 2, 200, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 50, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 2, 250, 100));

    viewport.dispatch("pointerdown", pointerEvent(viewport, 3, 400, 400));
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 0, 100));
    viewport.dispatch("pointermove", pointerEvent(viewport, 2, 300, 100));
    viewport.dispatch("pointerup", pointerEvent(viewport, 3, 400, 400));

    const before = dotPositions(system);
    viewport.dispatch("pointermove", pointerEvent(viewport, 1, 1, 100));
    const after = dotPositions(system);

    let maxMove = 0;
    for (let i = 0; i < before.length; i += 1) {
        maxMove = Math.max(
            maxMove,
            Math.hypot(after[i].x - before[i].x, after[i].y - before[i].y)
        );
    }
    assert.ok(
        maxMove < 3,
        "a 1px pinch move after a third pointer lifts should stay small, got " + maxMove
    );
});

test("Pause button exposes its pressed state", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.ok(
        html.includes('aria-pressed="false"'),
        "the pause button should start unpressed"
    );

    const { pauseBtn } = loadApp();
    pauseBtn.dispatch("click", {});
    assert.equal(pauseBtn.attributes["aria-pressed"], "true");
    pauseBtn.dispatch("click", {});
    assert.equal(pauseBtn.attributes["aria-pressed"], "false");
});

test("the viewport meta tag allows browser pinch zoom", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const viewport = html.match(/<meta name="viewport" content="([^"]*)">/);
    assert.ok(viewport, "index.html should declare a viewport");
    assert.ok(!viewport[1].includes("user-scalable=no"), "pinch zoom should not be disabled");
    assert.ok(!viewport[1].includes("maximum-scale"), "zoom should not be capped at the starting scale");
});

test("base and bond labels name their rung so repeated bases stay distinct", () => {
    const { system } = loadApp();
    const dots = system.children.filter((child) => child.className === "nucleotide");
    const bonds = system.children.filter((child) => child.className === "connector");
    const dotLabels = dots.map((dot) => dot.attributes["aria-label"]);
    const bondLabels = bonds.map((bond) => bond.attributes["aria-label"]);

    assert.ok(dotLabels.every((label) => /, rung \d+ of 35$/.test(label)), "every base label should name its rung");
    assert.ok(bondLabels.every((label) => /, rung \d+ of 35$/.test(label)), "every bond label should name its rung");
    assert.equal(new Set(dotLabels).size, dotLabels.length, "base labels should be unique across rungs");
    assert.equal(new Set(bondLabels).size, bondLabels.length, "bond labels should be unique across rungs");
});

test("modified zoom shortcuts are left to the browser", () => {
    const { system, doc } = loadApp();
    const before = dotScales(system);

    doc.dispatch("keydown", { key: "+", ctrlKey: true });
    doc.dispatch("keydown", { key: "-", metaKey: true });
    doc.dispatch("keydown", { key: "+", altKey: true });
    assert.deepEqual(
        dotScales(system).map((scale) => scale.toFixed(6)),
        before.map((scale) => scale.toFixed(6)),
        "Ctrl, Meta, or Alt zoom shortcuts should not change the helix zoom"
    );

    doc.dispatch("keydown", { key: "+" });
    assert.ok(
        dotScales(system).some((scale, index) => scale > before[index]),
        "a plain + press should still zoom the helix"
    );
});

test("helix shortcuts stay inert while the information panel is open", () => {
    const { system, modal, doc } = loadApp();
    const dot = system.children.find((child) => child.className === "nucleotide");
    system.dispatch("click", { target: dot });
    assert.ok(modal.classList.contains("active"), "clicking a base should open the panel");
    const before = dotPositions(system);

    doc.dispatch("keydown", { key: "+" });
    doc.dispatch("keydown", { key: "ArrowRight", preventDefault() {} });
    doc.dispatch("keydown", { key: "r" });
    assert.deepEqual(
        dotPositions(system).map((pos) => [pos.x.toFixed(6), pos.y.toFixed(6)]),
        before.map((pos) => [pos.x.toFixed(6), pos.y.toFixed(6)]),
        "zoom, arrow, and reset keys should not move the helix behind the open panel"
    );

    doc.dispatch("keydown", { key: "Escape" });
    assert.ok(!modal.classList.contains("active"), "Escape should still close the panel");
    doc.dispatch("keydown", { key: "+" });
    assert.ok(
        dotPositions(system).some((pos, index) =>
            Math.hypot(pos.x - before[index].x, pos.y - before[index].y) > 0.1
        ),
        "shortcuts should work again once the panel closes"
    );
});
