// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import markup from "../index.html?raw";

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const click = (id: string) => element<HTMLButtonElement>(id).click();

test("the original adventure retains its own save, draws frames and can restart without touching courtyard progress", async () => {
  document.body.innerHTML = new DOMParser().parseFromString(
    markup,
    "text/html",
  ).body.innerHTML;
  localStorage.clear();
  localStorage.setItem("last-meridian-courtyard-v1", "courtyard-must-remain");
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
  const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    frame = next;
    return 1;
  });
  const tone = vi.fn();
  vi.stubGlobal(
    "AudioContext",
    class {
      readonly state = "suspended";
      readonly currentTime = 1;
      readonly destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator() {
        return {
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: tone,
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    },
  );
  try {
    window.history.replaceState(null, "", "/?legacy=1");
    // @ts-expect-error The entry script intentionally exports nothing.
    await import("../src/main");
    await vi.waitFor(() => expect(element<HTMLButtonElement>("start").onclick).toBeTypeOf("function"));
    const canvas = element<HTMLCanvasElement>("game");
    const key = (code: string, type = "keydown") =>
      canvas.dispatchEvent(
        new KeyboardEvent(type, { code, bubbles: true, cancelable: true }),
      );
    const held = document.querySelector<HTMLButtonElement>(
      '[data-hold="right"]',
    )!;
    const pointer = (type: string) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "pointerId", { value: 3 });
      return held.dispatchEvent(event);
    };
    held.setPointerCapture = vi.fn();
    expect(key("ArrowRight")).toBe(true);
    expect(pointer("pointerdown")).toBe(false);
    expect(held.classList.contains("held")).toBe(false);
    click("start");
    await vi.waitFor(() =>
      expect(element("mute").textContent).toBe("Sound on"),
    );
    expect(element("overlay").hidden).toBe(true);
    expect(canvas).toBe(document.activeElement);
    const first = element("journal").textContent;
    let time = performance.now();
    key("ArrowRight");
    key("Space");
    frame?.((time += 100));
    expect(draw).toHaveBeenCalled();
    expect(tone).toHaveBeenCalled();
    expect(element("journal").textContent).not.toBe(first);
    key("ArrowRight", "keyup");
    key("Space", "keyup");
    expect(pointer("pointerdown")).toBe(false);
    expect(held.setPointerCapture).toHaveBeenCalledWith(3);
    expect(held.classList.contains("held")).toBe(true);
    pointer("lostpointercapture");
    expect(held.classList.contains("held")).toBe(false);

    visibility.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(element("pause-overlay").hidden).toBe(false);
    const paused = element("journal").textContent;
    frame?.((time += 100));
    expect(element("journal").textContent).toBe(paused);
    expect(pointer("pointerdown")).toBe(false);
    expect(held.classList.contains("held")).toBe(false);
    visibility.mockReturnValue(false);
    click("resume");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(element("pause-overlay").hidden).toBe(true);
    expect(key("KeyT")).toBe(true);
    expect(document.activeElement).toBe(canvas);
    expect(element("pause-overlay").hidden).toBe(true);
    key("KeyP");
    click("reset");
    expect(element("confirm-reset").hidden).toBe(false);
    click("cancel-new");
    expect(element("confirm-reset").hidden).toBe(true);
    click("reset");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    click("confirm-new");
    expect(element("save-status").textContent).toContain("Storage unavailable");
    expect(element("pause-overlay").hidden).toBe(true);
    expect(localStorage.getItem("last-meridian-courtyard-v1")).toBe(
      "courtyard-must-remain",
    );
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
