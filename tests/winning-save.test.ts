// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import markup from "../index.html?raw";

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const click = (id: string) => element<HTMLButtonElement>(id).click();

function stubCanvas() {
  const methods = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }) },
    { get: (target, key) => Reflect.get(target, key) ?? (() => {}) },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => methods as never,
  );
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

test("a completed original adventure can show the dawn again and start a fresh journey", async () => {
  document.body.innerHTML = new DOMParser().parseFromString(markup, "text/html").body.innerHTML;
  localStorage.setItem("last-meridian-save-v1", JSON.stringify({
    version: 1, room: 3, anchor: true, won: true,
  }));
  stubCanvas();
  vi.stubGlobal("AudioContext", class { state = "suspended"; async resume() { throw new Error("Denied"); } });
  await import("../src/legacy");

  expect(element("start").textContent).toContain("See the dawn");
  expect(element("intro-copy").textContent).toContain("city remembers the dawn");
  click("start");
  expect(element("objective").textContent).toBe("The dawn returns");
  expect(element("resume").hidden).toBe(true);
  expect(element("checkpoint").hidden).toBe(true);
  expect(element("reset").textContent).toBe("Begin another journey");
  await vi.waitFor(() => expect(element("mute").getAttribute("aria-pressed")).toBe("false"));
  click("reset");
  click("confirm-new");
  expect(element("resume").hidden).toBe(false);
  expect(element("chapter").textContent).toContain("The Broken Aqueduct");
});

test("a completed courtyard recalls the victory and resets only its own route", async () => {
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.setItem("last-meridian-courtyard-v1", JSON.stringify({
    version: 1, anchor: "court", won: true,
  }));
  localStorage.setItem("last-meridian-save-v1", "original-save");
  stubCanvas();
  await import("../src/courtyard/main");
  expect(element("court-start").textContent).toContain("See the dawn");
  click("court-start");
  expect(element("court-modal-title").textContent).toBe("The dawn finds Vey.");
  expect(element("court-goal").textContent).toBe("DAWN RETURNED");
  expect(element("court-resume").hidden).toBe(true);
  click("court-pause");
  expect(element("court-modal-title").textContent).toBe("The dawn finds Vey.");
  click("court-new");
  click("court-confirm-new");
  expect(element("court-goal").textContent).toContain("Cross the wall");
  expect(element("court-modal").hidden).toBe(true);
  expect(localStorage.getItem("last-meridian-save-v1")).toBe("original-save");
});
