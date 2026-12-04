import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

export class FakeClassList {
    constructor() {
        this.values = new Set();
    }

    add(name) {
        this.values.add(name);
    }

    remove(name) {
        this.values.delete(name);
    }

    contains(name) {
        return this.values.has(name);
    }
}

export class FakeElement {
    constructor(tagName = "div") {
        this.tagName = tagName;
        this.children = [];
        this.style = {};
        this.dataset = {};
        this.attributes = {};
        this.listeners = {};
        this.classList = new FakeClassList();
        this.className = "";
        this.textContent = "";
        this.tabIndex = -1;
        this.isFragment = false;
        this.hidden = false;
    }

    append(...items) {
        this.children.push(...items);
    }

    appendChild(item) {
        if (item.isFragment) {
            this.children.push(...item.children);
            item.children = [];
        } else {
            this.children.push(item);
        }
        return item;
    }

    addEventListener(type, handler) {
        if (!this.listeners[type]) {
            this.listeners[type] = [];
        }
        this.listeners[type].push(handler);
    }

    setAttribute(name, value) {
        this.attributes[name] = value;
    }

    setPointerCapture() {}

    getBoundingClientRect() {
        return { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };
    }

    closest(selector) {
        if (selector === "[data-layer]") {
            return this.dataset.layer !== undefined ? this : null;
        }
        return null;
    }

    dispatch(type, event) {
        for (const handler of this.listeners[type] || []) {
            handler(event);
        }
    }
}

export function loadApp(options = {}) {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match, "index.html should contain an inline script");

    const byId = {};
    for (const id of [
        "bg-canvas",
        "dna-system",
        "viewport",
        "info-card",
        "modal-cat",
        "modal-title",
        "modal-desc",
        "modal-stats",
        "close-btn",
        "reset-btn",
        "pause-btn",
        "camera-btn",
        "lock-btn",
        "gesture-status",
        "hand-overlay",
        "camera-feed"
    ]) {
        byId[id] = new FakeElement();
    }

    const docListeners = {};
    const documentStub = {
        body: new FakeElement("body"),
        hidden: false,
        getElementById(id) {
            return byId[id];
        },
        createElement(tagName) {
            return new FakeElement(tagName);
        },
        createDocumentFragment() {
            const fragment = new FakeElement();
            fragment.isFragment = true;
            return fragment;
        },
        addEventListener(type, handler) {
            if (!docListeners[type]) {
                docListeners[type] = [];
            }
            docListeners[type].push(handler);
        },
        dispatch(type, event) {
            for (const handler of docListeners[type] || []) {
                handler(event);
            }
        }
    };

    const frameCalls = { requested: 0, cancelled: 0 };
    let nextFrameId = 1;
    const sandbox = {
        document: documentStub,
        window: {
            matchMedia() {
                return { matches: options.reducedMotion !== false };
            }
        },
        requestAnimationFrame() {
            frameCalls.requested += 1;
            return nextFrameId++;
        },
        cancelAnimationFrame() {
            frameCalls.cancelled += 1;
        },
        setTimeout,
        console
    };

    vm.createContext(sandbox);
    vm.runInContext(match[1], sandbox);

    return {
        byId,
        sandbox,
        system: byId["dna-system"],
        viewport: byId["viewport"],
        doc: documentStub,
        resetBtn: byId["reset-btn"],
        pauseBtn: byId["pause-btn"],
        modal: byId["info-card"],
        modalStats: byId["modal-stats"],
        frameCalls
    };
}

export function dotPositions(system) {
    return system.children
        .filter((child) => child.className === "nucleotide")
        .map((child) => {
            const matched = child.style.transform.match(
                /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/
            );
            assert.ok(matched, "nucleotide should have a projected transform");
            return { x: Number(matched[1]), y: Number(matched[2]) };
        });
}

export function dotScales(system) {
    return system.children
        .filter((child) => child.className === "nucleotide")
        .map((child) => {
            const matched = child.style.transform.match(/scale\((-?[\d.]+)\)/);
            assert.ok(matched, "nucleotide should have a scale");
            return Number(matched[1]);
        });
}

export function pointerEvent(viewport, pointerId, clientX, clientY, button = 0) {
    return {
        pointerId,
        clientX,
        clientY,
        button,
        buttons: 1,
        target: viewport,
        preventDefault() {}
    };
}
