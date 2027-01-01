import assert from "node:assert/strict";
import test from "node:test";

import { classifyHand, createGestureEngine, IDLE_OUTPUT, measureHands } from "../gesture-engine.mjs";

const FINGER_MCP = [
    [-0.048, -0.088],
    [-0.016, -0.098],
    [0.016, -0.092],
    [0.046, -0.08]
];
const FINGER_LENGTHS = [
    [0.042, 0.028, 0.024],
    [0.046, 0.03, 0.024],
    [0.042, 0.028, 0.024],
    [0.032, 0.02, 0.018]
];

function rotate(x, y, degrees) {
    const rad = (degrees * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return [x * cos - y * sin, x * sin + y * cos];
}

export function buildHand({
    x = 0.5,
    y = 0.6,
    size = 1,
    curls = [18, 18, 18, 18],
    mirror = 1,
    indexZ = 0,
    rotateDeg = 0
} = {}) {
    const points = new Array(21);
    points[0] = [0, 0];

    let thumb = [-0.028, -0.025];
    let dir = [-0.7, -0.7];
    points[1] = thumb;
    for (let joint = 0; joint < 3; joint += 1) {
        dir = rotate(dir[0], dir[1], 8);
        const len = [0.03, 0.025, 0.022][joint];
        thumb = [thumb[0] + dir[0] * len, thumb[1] + dir[1] * len];
        points[2 + joint] = thumb;
    }

    for (let finger = 0; finger < 4; finger += 1) {
        let point = FINGER_MCP[finger];
        const base = 5 + finger * 4;
        points[base] = point;
        let direction = [0, -1];
        for (let joint = 0; joint < 3; joint += 1) {
            direction = rotate(direction[0], direction[1], curls[finger]);
            const len = FINGER_LENGTHS[finger][joint];
            point = [point[0] + direction[0] * len, point[1] + direction[1] * len];
            points[base + 1 + joint] = point;
        }
    }

    return points.map(([px, py], index) => {
        const [rx, ry] = rotate(mirror * px * size, py * size, rotateDeg);
        return {
            x: x + rx,
            y: y + ry,
            z: index === 8 ? indexZ : 0
        };
    });
}

export const POSES = {
    open: [18, 18, 18, 18],
    flat: [2, 2, 2, 2],
    fist: [75, 75, 75, 95],
    point: [5, 75, 75, 95]
};

test("classifies a cupped open hand as open and a flat palm as flat", () => {
    assert.equal(classifyHand(buildHand({ curls: POSES.open })), "open");
    assert.equal(classifyHand(buildHand({ curls: POSES.flat })), "flat");
});

test("classifies a closed hand as fist", () => {
    assert.equal(classifyHand(buildHand({ curls: POSES.fist })), "fist");
});

test("an index only hand is not a fist, so it cannot lock or twist", () => {
    assert.equal(classifyHand(buildHand({ curls: POSES.point })), "other");
});

test("classification survives mirroring and scaling", () => {
    assert.equal(classifyHand(buildHand({ curls: POSES.fist, mirror: -1 })), "fist");
    assert.equal(classifyHand(buildHand({ curls: POSES.open, size: 1.6 })), "open");
    assert.equal(classifyHand(buildHand({ curls: POSES.open, size: 0.6 })), "open");
});

test("measureHands reports distance and midpoint between two hands", () => {
    const left = buildHand({ x: 0.3, y: 0.6 });
    const right = buildHand({ x: 0.7, y: 0.6, mirror: -1 });
    const { distance, midpoint } = measureHands(left, right);
    assert.ok(Math.abs(distance - 0.4) < 0.02, "distance should be about 0.4, got " + distance);
    assert.ok(Math.abs(midpoint.x - 0.5) < 0.02, "midpoint x should be about 0.5, got " + midpoint.x);
    assert.ok(Math.abs(midpoint.y - 0.553) < 0.02, "midpoint y should sit at palm height, got " + midpoint.y);
});

test("measureHands distance grows as hands move apart", () => {
    const near = measureHands(buildHand({ x: 0.4, y: 0.6 }), buildHand({ x: 0.6, y: 0.6, mirror: -1 }));
    const far = measureHands(buildHand({ x: 0.25, y: 0.6 }), buildHand({ x: 0.75, y: 0.6, mirror: -1 }));
    assert.ok(far.distance > near.distance * 1.8, "wider hands should measure a larger distance");
});

function openPair(x1 = 0.35, x2 = 0.65, y = 0.6) {
    return [buildHand({ x: x1, y, curls: POSES.open }), buildHand({ x: x2, y, curls: POSES.open, mirror: -1 })];
}

function fistPair(x1 = 0.35, x2 = 0.65, y = 0.6) {
    return [buildHand({ x: x1, y, curls: POSES.fist }), buildHand({ x: x2, y, curls: POSES.fist, mirror: -1 })];
}

function feed(engine, hands, start, frames = 12, step = 33) {
    let out = null;
    for (let i = 0; i < frames; i += 1) {
        out = engine.update(hands, start + i * step);
    }
    return { out, end: start + (frames - 1) * step };
}

test("two open hands form a hold with scale factor 1", () => {
    const engine = createGestureEngine();
    const { out } = feed(engine, openPair(), 0);
    assert.equal(out.state, "held");
    assert.ok(Math.abs(out.distance - 0.3) < 0.02, "distance should be about 0.3, got " + out.distance);
    assert.ok(Math.abs(out.scaleFactor - 1) < 0.05, "scale should start at 1, got " + out.scaleFactor);
    assert.ok(Math.abs(out.midpoint.x - 0.5) < 0.02);
});

test("widening the hands scales up, narrowing scales down", () => {
    const engine = createGestureEngine();
    const first = feed(engine, openPair(0.35, 0.65), 0);
    const wide = feed(engine, openPair(0.2, 0.8), first.end + 33, 20);
    assert.equal(wide.out.state, "held");
    assert.ok(wide.out.scaleFactor > 1.6, "wide hands should scale up, got " + wide.out.scaleFactor);

    const engine2 = createGestureEngine();
    const first2 = feed(engine2, openPair(0.35, 0.65), 0);
    const narrow = feed(engine2, openPair(0.43, 0.57), first2.end + 33, 20);
    assert.ok(narrow.out.scaleFactor < 0.65, "narrow hands should scale down, got " + narrow.out.scaleFactor);
});

test("carrying the hands moves the midpoint with them", () => {
    const engine = createGestureEngine();
    const first = feed(engine, openPair(0.35, 0.65, 0.6), 0);
    const carried = feed(engine, openPair(0.2, 0.5, 0.35), first.end + 33, 20);
    assert.equal(carried.out.state, "held");
    assert.ok(Math.abs(carried.out.midpoint.x - 0.35) < 0.03, "midpoint x should follow, got " + carried.out.midpoint.x);
    assert.ok(Math.abs(carried.out.midpoint.y - 0.303) < 0.03, "midpoint y should follow, got " + carried.out.midpoint.y);
});

test("double fist held for 300ms locks, and the measurement freezes", () => {
    const engine = createGestureEngine();
    const held = feed(engine, openPair(), 0);
    let out = engine.update(fistPair(), held.end + 33);
    out = engine.update(fistPair(), held.end + 200);
    assert.equal(out.state, "held", "a short fist flash should not lock");
    out = engine.update(fistPair(), held.end + 340);
    assert.equal(out.state, "locked");
    const frozenDistance = out.distance;

    const moved = feed(engine, openPair(0.15, 0.85, 0.3), held.end + 400, 10);
    assert.equal(moved.out.state, "locked");
    assert.equal(moved.out.distance, frozenDistance, "distance should stay frozen while locked");
});

test("a second double fist unlocks, and open hands hold again", () => {
    const engine = createGestureEngine();
    const held = feed(engine, openPair(), 0);
    engine.update(fistPair(), held.end + 33);
    let out = engine.update(fistPair(), held.end + 340);
    assert.equal(out.state, "locked");

    const rearmed = feed(engine, openPair(), held.end + 400, 5);
    assert.equal(rearmed.out.state, "locked");
    engine.update(fistPair(), rearmed.end + 33);
    out = engine.update(fistPair(), rearmed.end + 340);
    assert.equal(out.state, "free");

    const heldAgain = feed(engine, openPair(), rearmed.end + 400, 5);
    assert.equal(heldAgain.out.state, "held");
});

test("one open hand alone never forms a hold", () => {
    const engine = createGestureEngine();
    const { out } = feed(engine, [buildHand({ curls: POSES.open })], 0, 20);
    assert.equal(out.state, "free");
    assert.equal(out.distance, null);
});

test("a hand leaving the frame keeps the hold through the grace period, then releases", () => {
    const engine = createGestureEngine();
    const held = feed(engine, openPair(), 0);
    const oneHand = [buildHand({ x: 0.35, y: 0.6, curls: POSES.open })];
    let out = engine.update(oneHand, held.end + 100);
    assert.equal(out.state, "held", "hold should survive a brief hand loss");
    out = engine.update(oneHand, held.end + 800);
    assert.equal(out.state, "free", "hold should release after the grace period");
    assert.equal(out.distance, null);
});

test("hands crossing in small steps keep the hold and a smooth midpoint", () => {
    const engine = createGestureEngine();
    let now = 0;
    let out = null;
    let lastMidX = null;
    let maxStep = 0;
    for (let i = 0; i <= 20; i += 1) {
        const t = i / 20;
        const x1 = 0.3 + 0.4 * t;
        const x2 = 0.7 - 0.4 * t;
        out = engine.update(openPair(x1, x2), now);
        now += 33;
        if (lastMidX !== null) {
            maxStep = Math.max(maxStep, Math.abs(out.midpoint.x - lastMidX));
        }
        lastMidX = out.midpoint.x;
    }
    assert.equal(out.state, "held");
    assert.ok(maxStep < 0.05, "midpoint should never jump while hands cross, max step " + maxStep);
    assert.ok(Math.abs(out.midpoint.x - 0.5) < 0.03, "midpoint should stay centered, got " + out.midpoint.x);
});

test("twisting a single fist reports a smoothed rotation delta", () => {
    const engine = createGestureEngine();
    let total = 0;
    let now = 0;
    for (const deg of [0, 10, 20, 30, 40, 40, 40, 40, 40, 40]) {
        const out = engine.update([buildHand({ curls: POSES.fist, rotateDeg: deg })], now);
        now += 33;
        assert.equal(out.state, "free");
        total += out.twistDelta;
    }
    const expected = (40 * Math.PI) / 180;
    assert.ok(Math.abs(total - expected) < 0.1, "twist should accumulate about 40 degrees, got " + total);
});

test("no twist is reported for two hands or an open hand", () => {
    const engine = createGestureEngine();
    const held = feed(engine, openPair(), 0);
    assert.equal(held.out.twistDelta, 0);
    const open = engine.update([buildHand({ curls: POSES.open, rotateDeg: 25 })], held.end + 33);
    assert.equal(open.twistDelta, 0);
});

test("toggleLock locks a live hold and unlocks it again", () => {
    const engine = createGestureEngine();
    const held = feed(engine, openPair(), 0);
    assert.equal(held.out.state, "held");
    engine.toggleLock();
    const locked = engine.update(openPair(0.15, 0.85), held.end + 33);
    assert.equal(locked.state, "locked");
    assert.equal(locked.distance, held.out.distance);
    engine.toggleLock();
    const freed = engine.update(openPair(), held.end + 66);
    assert.equal(freed.state, "held");
});

test("toggleLock does nothing before any hold exists", () => {
    const engine = createGestureEngine();
    engine.toggleLock();
    const out = engine.update([], 0);
    assert.equal(out.state, "free");
});

test("a double fist with no hold placed does not lock", () => {
    const engine = createGestureEngine();
    const { out } = feed(engine, fistPair(), 0, 20);
    assert.equal(out.state, "free");
});

test("two flat palms do not form a hold, only cupped hands do", () => {
    const flatPair = [
        buildHand({ curls: POSES.flat }),
        buildHand({ x: 0.7, curls: POSES.flat, mirror: -1 })
    ];
    const engine = createGestureEngine();
    const { out } = feed(engine, flatPair, 0, 15);
    assert.equal(out.state, "free");
    assert.equal(classifyHand(buildHand({ curls: POSES.flat })), "flat");
    assert.equal(classifyHand(buildHand({ curls: POSES.open })), "open");
});

test("twisting one fist while the other hand holds keeps the hold and rotates", () => {
    const engine = createGestureEngine();
    const formed = feed(engine, openPair(0.35, 0.65), 0, 15);
    let now = formed.end;
    let total = 0;
    for (let i = 1; i <= 10; i += 1) {
        now += 33;
        const out = engine.update([
            buildHand({ x: 0.35, y: 0.6, curls: POSES.open }),
            buildHand({ x: 0.65, y: 0.6, curls: POSES.fist, mirror: -1, rotateDeg: i * 8 })
        ], now);
        assert.equal(out.state, "held", "the hold should survive one hand fisting");
        assert.ok(Math.abs(out.midpoint.x - 0.5) < 0.01, "the carry should stay frozen while twisting");
        assert.ok(Math.abs(out.scaleFactor - 1) < 0.01, "the scale should stay frozen while twisting");
        total += out.twistDelta;
    }
    assert.ok(total > 0.9, "twist should accumulate most of the 80 degree turn, got " + total.toFixed(2));
});

test("a carry jump is tracked within six frames", () => {
    const engine = createGestureEngine();
    const formed = feed(engine, openPair(0.35, 0.65), 0, 15);
    let now = formed.end;
    let out = null;
    for (let i = 0; i < 6; i += 1) {
        now += 33;
        out = engine.update(openPair(0.55, 0.85), now);
    }
    assert.ok(
        Math.abs(out.midpoint.x - 0.7) < 0.05,
        "midpoint should nearly reach the carried position, got " + out.midpoint.x.toFixed(3)
    );
});

test("hand jitter is filtered out of the held distance", () => {
    const engine = createGestureEngine();
    const formed = feed(engine, openPair(0.35, 0.65), 0, 15);
    let now = formed.end;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 60; i += 1) {
        now += 33;
        const offset = i % 2 === 0 ? 0.006 : -0.006;
        const out = engine.update(openPair(0.35 - offset, 0.65 + offset), now);
        assert.equal(out.state, "held");
        if (i >= 30) {
            min = Math.min(min, out.distance);
            max = Math.max(max, out.distance);
        }
    }
    assert.ok(
        max - min < 0.004,
        "distance jitter should stay under 0.004, got " + (max - min).toFixed(4)
    );
});

test("a deliberate widen is tracked within a dozen frames", () => {
    const engine = createGestureEngine();
    const formed = feed(engine, openPair(0.35, 0.65), 0, 15);
    let now = formed.end;
    let out = null;
    for (let i = 0; i < 12; i += 1) {
        now += 33;
        out = engine.update(openPair(0.2, 0.8), now);
    }
    assert.ok(
        out.scaleFactor > 1.8,
        "scale should nearly reach the doubled width within 12 frames, got " + out.scaleFactor
    );
});

test("invalid timing options fall back to the defaults", () => {
    const engine = createGestureEngine({ lockHoldMs: -100, graceMs: Number.NaN });
    const held = feed(engine, openPair(), 0);
    let out = engine.update(fistPair(), held.end + 33);
    out = engine.update(fistPair(), held.end + 200);
    assert.equal(out.state, "held", "a negative lock hold should not lock instantly");
    out = engine.update(fistPair(), held.end + 340);
    assert.equal(out.state, "locked", "the default 300ms lock hold should apply");
});

test("the idle output cannot be mutated by a consumer", () => {
    assert.ok(Object.isFrozen(IDLE_OUTPUT));
    assert.throws(() => {
        IDLE_OUTPUT.state = "held";
    }, TypeError);
    assert.equal(IDLE_OUTPUT.state, "free");
});

test("mutating a locked midpoint does not corrupt the frozen measurement", () => {
    const engine = createGestureEngine();
    const held = feed(engine, openPair(), 0);
    engine.toggleLock();
    const locked = engine.update(openPair(0.15, 0.85), held.end + 33);
    assert.equal(locked.state, "locked");
    const frozenX = locked.midpoint.x;

    locked.midpoint.x = 99;
    const again = engine.update(openPair(0.15, 0.85), held.end + 66);
    assert.equal(again.state, "locked");
    assert.equal(again.midpoint.x, frozenX, "the frozen midpoint should survive consumer mutation");
});

test("locking a hold formed at zero hand distance keeps a finite scale", () => {
    const engine = createGestureEngine();
    const hand = buildHand({ x: 0.5, y: 0.6, curls: POSES.open });
    const held = engine.update([hand, hand], 0);
    assert.equal(held.state, "held");
    assert.equal(held.distance, 0);

    engine.toggleLock();
    const locked = engine.update([hand, hand], 33);
    assert.equal(locked.state, "locked");
    assert.ok(Number.isFinite(locked.scaleFactor), "scale should stay finite, got " + locked.scaleFactor);
    assert.equal(locked.scaleFactor, 1);
});
