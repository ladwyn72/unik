import test from "node:test";
import assert from "node:assert/strict";
import { bindMobileViewport } from "../src/mobile-viewport.js";
import { readFile } from "node:fs/promises";

test("mobile view follows keyboard and does not interfere with intentional zoom", () => {
  const props = new Map();
  const listeners = new Map();
  const visualViewport = {
    height: 800, offsetTop: 0, scale: 1,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
  };
  const messageList = {scrollHeight: 1000, clientHeight: 500, scrollTop: 500};
  const win = {
    visualViewport,
    document: {documentElement: {style: {
      setProperty: (name, value) => props.set(name, value),
      removeProperty: name => props.delete(name),
    }}},
    matchMedia: () => ({matches: true}),
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame(fn) { fn(); return 1; }, cancelAnimationFrame() {},
  };
  const unbind = bindMobileViewport(() => messageList, win);
  assert.equal(props.get("--app-viewport-height"), "800px");
  visualViewport.height = 440;
  visualViewport.offsetTop = 12;
  listeners.get("resize")();
  assert.equal(props.get("--app-viewport-height"), "440px");
  assert.equal(props.get("--app-viewport-top"), "12px");
  visualViewport.scale = 2;
  visualViewport.height = 220;
  listeners.get("resize")();
  assert.equal(props.get("--app-viewport-height"), "440px");
  unbind();
  assert.equal(props.size, 0);
});

test("mobile inputs use at least 16px and the shell uses the available viewport", async () => {
  const css = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /input, textarea, select\s*\{\s*font-size: 16px/);
  assert.match(css, /height: var\(--app-viewport-height, 100dvh\)/);
});
