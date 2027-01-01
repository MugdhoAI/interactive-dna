const FINGERS = [
    { tip: 8, pip: 6, mcp: 5 },
    { tip: 12, pip: 10, mcp: 9 },
    { tip: 16, pip: 14, mcp: 13 },
    { tip: 20, pip: 18, mcp: 17 }
];

function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

export function fingerStates(landmarks) {
    const wrist = landmarks[0];
    return FINGERS.map(({ tip, mcp }) => {
        const tipDist = dist(landmarks[tip], wrist);
        const mcpDist = dist(landmarks[mcp], wrist);
        if (tipDist < mcpDist) return "folded";
        if (tipDist > mcpDist * 1.15) return "extended";
        return "curved";
    });
}

function bendDegrees(landmarks, { mcp, pip, tip }) {
    const a = landmarks[mcp];
    const joint = landmarks[pip];
    const b = landmarks[tip];
    const ax = a.x - joint.x;
    const ay = a.y - joint.y;
    const bx = b.x - joint.x;
    const by = b.y - joint.y;
    const mag = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (mag === 0) return 180;
    const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by) / mag));
    return (Math.acos(cos) * 180) / Math.PI;
}

export function classifyHand(landmarks) {
    const states = fingerStates(landmarks);
    const folded = states.filter((s) => s === "folded").length;
    const [index, middle, ring, pinky] = states;
    if (index !== "folded" && middle === "folded" && ring === "folded" && pinky === "folded") {
        return "other";
    }
    if (folded >= 3) return "fist";
    if (folded === 0) {
        const bends = FINGERS.map((finger) => bendDegrees(landmarks, finger));
        const averageBend = bends.reduce((sum, bend) => sum + bend, 0) / bends.length;
        return averageBend <= 165 ? "open" : "flat";
    }
    return "other";
}

export function palmCenter(landmarks) {
    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    return { x: (wrist.x + middleMcp.x) / 2, y: (wrist.y + middleMcp.y) / 2 };
}

export function measureHands(handA, handB) {
    const a = palmCenter(handA);
    const b = palmCenter(handB);
    return {
        distance: dist(a, b),
        midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    };
}

export const IDLE_OUTPUT = Object.freeze({
    state: "free",
    distance: null,
    midpoint: null,
    scaleFactor: 1,
    twistDelta: 0
});

class OneEuroFilter {
    constructor(minCutoff, beta, dCutoff) {
        this.minCutoff = minCutoff;
        this.beta = beta;
        this.dCutoff = dCutoff;
        this.value = null;
        this.derivative = 0;
        this.lastTime = null;
    }

    reset(value) {
        this.value = value;
        this.derivative = 0;
        this.lastTime = null;
    }

    alpha(cutoff, dt) {
        const tau = 1 / (2 * Math.PI * cutoff);
        return 1 / (1 + tau / dt);
    }

    filter(x, now) {
        if (this.value === null) {
            this.reset(x);
            this.lastTime = now;
            return x;
        }
        const dt = Math.max((now - this.lastTime) / 1000, 1 / 240);
        this.lastTime = now;
        const dx = (x - this.value) / dt;
        const dAlpha = this.alpha(this.dCutoff, dt);
        this.derivative += dAlpha * (dx - this.derivative);
        const cutoff = this.minCutoff + this.beta * Math.abs(this.derivative);
        const a = this.alpha(cutoff, dt);
        this.value += a * (x - this.value);
        return this.value;
    }
};

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function validOption(value, fallback, allowZero = false) {
    const valid = typeof value === "number" && Number.isFinite(value)
        && (allowZero ? value >= 0 : value > 0);
    return valid ? value : fallback;
}

export function createGestureEngine(options = {}) {
    const lockHoldMs = validOption(options.lockHoldMs, 300, true);
    const graceMs = validOption(options.graceMs, 500, true);
    const merged = { minCutoff: 1.2, beta: 0.5, dCutoff: 1.0, ...(options.oneEuro || {}) };
    const oneEuro = {
        minCutoff: validOption(merged.minCutoff, 1.2),
        beta: validOption(merged.beta, 0.5, true),
        dCutoff: validOption(merged.dCutoff, 1.0)
    };
    const distanceFilter = new OneEuroFilter(oneEuro.minCutoff, oneEuro.beta, oneEuro.dCutoff);
    const midXFilter = new OneEuroFilter(oneEuro.minCutoff, oneEuro.beta, oneEuro.dCutoff);
    const midYFilter = new OneEuroFilter(oneEuro.minCutoff, oneEuro.beta, oneEuro.dCutoff);

    let state = "free";
    let slots = [null, null];
    let smoothed = null;
    let referenceDistance = null;
    let frozen = null;
    let fistSince = null;
    let lockArmed = true;
    let missingSince = null;
    let lastTwistAngle = null;
    let smoothedTwist = 0;

    function matchSlots(frames) {
        const pairs = [];
        for (let s = 0; s < 2; s += 1) {
            if (!slots[s]) continue;
            for (let h = 0; h < frames.length; h += 1) {
                let gap = dist(slots[s].wrist, frames[h].landmarks[0]);
                if (slots[s].handedness && frames[h].handedness && slots[s].handedness !== frames[h].handedness) {
                    gap += 10;
                }
                pairs.push({ slot: s, hand: h, gap });
            }
        }
        pairs.sort((a, b) => a.gap - b.gap);
        const usedSlots = new Set();
        const usedHands = new Set();
        const matched = [null, null];
        for (const pair of pairs) {
            if (usedSlots.has(pair.slot) || usedHands.has(pair.hand)) continue;
            usedSlots.add(pair.slot);
            usedHands.add(pair.hand);
            matched[pair.slot] = frames[pair.hand];
        }
        for (let h = 0; h < frames.length; h += 1) {
            if (usedHands.has(h)) continue;
            const freeSlot = matched[0] === null && !usedSlots.has(0) ? 0 : matched[1] === null && !usedSlots.has(1) ? 1 : null;
            if (freeSlot === null) break;
            usedSlots.add(freeSlot);
            matched[freeSlot] = frames[h];
        }
        return matched;
    }

    function watchFists(bothFists, now, onToggle) {
        if (bothFists) {
            if (!lockArmed) return;
            if (fistSince === null) fistSince = now;
            if (now - fistSince >= lockHoldMs) {
                fistSince = null;
                lockArmed = false;
                onToggle();
            }
        } else {
            fistSince = null;
            lockArmed = true;
        }
    }

    function lockedOutput() {
        return {
            state,
            distance: frozen ? frozen.distance : null,
            midpoint: frozen ? { x: frozen.midpoint.x, y: frozen.midpoint.y } : null,
            scaleFactor: frozen ? frozen.scaleFactor : 1,
            twistDelta: 0
        };
    }

    function update(hands, now) {
        const frames = hands.map((hand) => (Array.isArray(hand) ? { landmarks: hand } : hand));
        const matched = matchSlots(frames);
        for (let s = 0; s < 2; s += 1) {
            if (matched[s]) {
                slots[s] = {
                    landmarks: matched[s].landmarks,
                    wrist: matched[s].landmarks[0],
                    lastSeen: now,
                    handedness: matched[s].handedness || (slots[s] ? slots[s].handedness : null)
                };
            } else if (slots[s] && now - slots[s].lastSeen > graceMs) {
                slots[s] = null;
            }
        }
        const present = matched.map((hand) => hand !== null);
        const bothPresent = present[0] && present[1];
        const poses = slots.map((slot, s) => (present[s] ? classifyHand(slot.landmarks) : null));
        const bothFists = bothPresent && poses[0] === "fist" && poses[1] === "fist";
        const bothOpen = bothPresent && poses[0] === "open" && poses[1] === "open";

        const singleSlot = present[0] && !present[1] ? 0 : present[1] && !present[0] ? 1 : null;

        if (state === "locked") {
            watchFists(bothFists, now, () => {
                state = "free";
                frozen = null;
                referenceDistance = null;
                smoothed = null;
            });
            if (state === "locked") {
                return lockedOutput();
            }
        }

        watchFists(bothFists && smoothed !== null, now, () => {
            state = "locked";
            frozen = freezeFrame();
        });
        if (state === "locked") {
            return lockedOutput();
        }

        if (bothOpen) {
            const measured = measureHands(slots[0].landmarks, slots[1].landmarks);
            if (state !== "held" || referenceDistance === null) {
                referenceDistance = measured.distance;
                distanceFilter.reset(measured.distance);
                midXFilter.reset(measured.midpoint.x);
                midYFilter.reset(measured.midpoint.y);
                smoothed = measured;
            } else {
                smoothed = {
                    distance: distanceFilter.filter(measured.distance, now),
                    midpoint: {
                        x: midXFilter.filter(measured.midpoint.x, now),
                        y: midYFilter.filter(measured.midpoint.y, now)
                    }
                };
            }
            state = "held";
            missingSince = null;
        } else if (state === "held") {
            if (bothPresent) {
                missingSince = null;
            } else {
                if (missingSince === null) missingSince = now;
                if (now - missingSince > graceMs) {
                    state = "free";
                    smoothed = null;
                    referenceDistance = null;
                    missingSince = null;
                }
            }
        }

        let twistDelta = 0;
        let twistSlot = null;
        if (state === "held" && bothPresent) {
            if (poses[0] === "fist" && poses[1] === "open") twistSlot = 0;
            if (poses[1] === "fist" && poses[0] === "open") twistSlot = 1;
        } else if (state === "free" && singleSlot !== null && poses[singleSlot] === "fist") {
            twistSlot = singleSlot;
        }
        if (twistSlot !== null) {
            const landmarks = slots[twistSlot].landmarks;
            const angle = Math.atan2(landmarks[9].y - landmarks[0].y, landmarks[9].x - landmarks[0].x);
            if (lastTwistAngle !== null) {
                let raw = angle - lastTwistAngle;
                while (raw > Math.PI) raw -= 2 * Math.PI;
                while (raw < -Math.PI) raw += 2 * Math.PI;
                smoothedTwist += (raw - smoothedTwist) * 0.5;
                twistDelta = smoothedTwist;
            }
            lastTwistAngle = angle;
        } else {
            lastTwistAngle = null;
            smoothedTwist = 0;
        }

        return {
            state,
            distance: smoothed ? smoothed.distance : null,
            midpoint: smoothed ? smoothed.midpoint : null,
            scaleFactor: smoothed && referenceDistance ? clamp(smoothed.distance / referenceDistance, 0.5, 2) : 1,
            twistDelta
        };
    }

    function freezeFrame() {
        return {
            distance: smoothed.distance,
            midpoint: smoothed.midpoint,
            scaleFactor: referenceDistance > 0 ? clamp(smoothed.distance / referenceDistance, 0.5, 2) : 1
        };
    }

    function toggleLock() {
        if (state === "locked") {
            state = "free";
            frozen = null;
            smoothed = null;
            referenceDistance = null;
            fistSince = null;
            lockArmed = false;
        } else if (smoothed) {
            state = "locked";
            frozen = freezeFrame();
            fistSince = null;
            lockArmed = false;
        }
    }

    return { update, toggleLock };
}
