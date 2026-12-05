// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { Courtyard, SAVE_KEY } from "../src/courtyard/engine";

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const press = (code: string, type = "keydown", repeat = false) =>
  element("courtyard").dispatchEvent(
    new KeyboardEvent(type, { code, repeat, bubbles: true, cancelable: true }),
  );
const click = (id: string) => element<HTMLButtonElement>(id).click();

test("courtyard controls release on blur, resume cleanly, and never replace the other adventure save", async () => {
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.clear();
  localStorage.setItem(SAVE_KEY, new Courtyard().readSave());
  localStorage.setItem("other-adventure", "retained");
  let frame: FrameRequestCallback | undefined;
  const draw = vi.fn();
  const paint = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      measureText: () => ({ width: 30 }),
    } as Record<string, unknown>,
    {
      get: (target, key) =>
        Reflect.has(target, key) ? Reflect.get(target, key) : draw,
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => paint as never,
  );
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    frame = next;
    return 1;
  });
  try {
    await import("../src/courtyard/main");
    expect(element("court-start").textContent).toContain(
      "Continue from fountain",
    );
    const canvas = element<HTMLCanvasElement>("courtyard");
    canvas.setPointerCapture = vi.fn();
    click("court-start");
    expect(element("court-overlay").hidden).toBe(true);
    expect(document.activeElement).toBe(canvas);
    let time = performance.now();
    const advance = (count: number) => {
      for (let i = 0; i < count; i++) frame?.((time += 100));
    };
    const status = () => element("court-status").textContent;
    const before = status();
    expect(press("KeyW")).toBe(false);
    advance(4);
    expect(status()).not.toBe(before);
    expect(draw).toHaveBeenCalled();
    window.dispatchEvent(new Event("blur"));
    expect(element("court-modal").hidden).toBe(false);
    expect(element("court-pause").textContent).toBe("Resume");
    const paused = status();
    advance(4);
    expect(status()).toBe(paused);
    click("court-resume");
    advance(3);
    const stationary = status();
    advance(3);
    expect(status()).toBe(stationary);
    press("KeyW", "keyup");
    press("KeyW");
    advance(3);
    expect(status()).not.toBe(stationary);
    press("KeyW", "keyup");
    press("KeyQ");
    expect(element("court-view").getAttribute("aria-pressed")).toBe("true");
    press("ArrowLeft");
    advance(1);
    press("ArrowLeft", "keyup");
    press("KeyF");
    press("KeyP");
    click("court-new");
    expect(element("court-confirm").hidden).toBe(false);
    click("court-cancel-new");
    expect(element("court-confirm").hidden).toBe(true);
    click("court-new");
    click("court-confirm-new");
    expect(element("court-modal").hidden).toBe(true);
    expect(localStorage.getItem("other-adventure")).toBe("retained");
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).anchor).toBe(
      "departure",
    );
    const touch = document.querySelector<HTMLButtonElement>(
      '[data-action="right"]',
    )!;
    touch.setPointerCapture = vi.fn();
    const pointer = (type: string) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "pointerId", { value: 2 });
      touch.dispatchEvent(event);
    };
    pointer("pointerdown");
    expect(touch.classList.contains("court-held")).toBe(true);
    pointer("pointercancel");
    expect(touch.classList.contains("court-held")).toBe(false);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
