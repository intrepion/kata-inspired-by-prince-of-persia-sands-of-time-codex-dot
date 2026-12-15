// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import markup from "../index.html?raw";
import {Engine} from "../src/engine";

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
  localStorage.setItem("last-meridian-save-v1",JSON.stringify({version:1,room:0,anchor:false,won:false}));
  let frame: FrameRequestCallback | undefined;
  let game: Engine | undefined;
  const realStep=Engine.prototype.step;
  vi.spyOn(Engine.prototype,'step').mockImplementation(function(this:Engine,input){game=this;realStep.call(this,input);});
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
    expect(element("start").textContent).toMatch(/Continue the journey/);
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
    click("pause");
    expect(element("pause-overlay").hidden).toBe(true);
    expect(pointer("pointerdown")).toBe(false);
    expect(held.classList.contains("held")).toBe(false);
    click("mute");
    await vi.waitFor(()=>expect(element("mute").textContent).toBe("Sound on"));
    click("start");
    await vi.waitFor(() =>
      expect(element("mute").textContent).toBe("Sound on"),
    );
    expect(element("overlay").hidden).toBe(true);
    expect(canvas).toBe(document.activeElement);
    const first = element("journal").textContent;
    let time = performance.now();
    key("ArrowRight");key("ArrowRight");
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
    key("ArrowRight");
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
    expect(game).toBeDefined();
    const e=game!;
    const advance=(n=1)=>{for(let i=0;i<n;i++)frame?.((time+=100));};
    const tap=(code:string)=>{key(code);advance();key(code,"keyup");};
    const buttonKey=(code:string,type="keydown",repeat=false)=>held.dispatchEvent(new KeyboardEvent(type,{code,repeat,bubbles:true,cancelable:true}));
    expect(buttonKey("Enter")).toBe(false);
    expect(buttonKey("Enter","keydown",true)).toBe(false);
    key("ArrowRight");advance();key("ArrowRight","keyup");
    expect(buttonKey("Enter","keyup")).toBe(false);
    expect(buttonKey("KeyZ")).toBe(true);
    expect(buttonKey("KeyZ","keyup")).toBe(true);
    expect(key("KeyY","keyup")).toBe(true);
    expect(buttonKey("Space")).toBe(false);
    expect(buttonKey("Space","keyup")).toBe(false);
    Object.assign(e.world.player,{x:598,y:360,ground:false,vy:3});
    key("ArrowRight");advance();key("ArrowRight","keyup");
    expect(element("journal").textContent).toMatch(/ledge catch/);
    tap("KeyT");
    key("ArrowLeft");advance();key("ArrowLeft","keyup");
    expect(element("journal").textContent).toMatch(/facing left/);
    tap("KeyX");
    Object.assign(e.world.player,{x:525,y:438,hp:2});tap("KeyE");
    expect(e.world.anchor).toBe(1);advance(10);
    Object.assign(e.world.player,{x:390,y:570,ground:false,vy:8});advance();
    expect(e.world.dead).toBe(true);
    expect(element("health").textContent).toMatch(/◇/);
    key("KeyR");advance();expect(element("rewind-label").textContent).toMatch(/UNWINDING/);key("KeyR","keyup");
    e.reserve=0;advance();expect(element("rewind-label").textContent).toMatch(/EMPTY/);
    tap("KeyT");
    for(const room of [0,1,2]){
      expect(e.world.room).toBe(room);
      if(room===2){
        Object.assign(e.world.player,{x:535,y:288});advance();
        expect(element("objective").textContent).toMatch(/GATE SEALED/);
        tap("KeyE");expect(element("objective").textContent).toMatch(/GATE OPEN/);
      }
      e.world.enemies.forEach(foe=>foe.hp=0);
      Object.assign(e.world.player,{x:935,y:[313,143,438][room],ground:true,vy:0});
      tap("KeyE");expect(e.world.room).toBe(room+1);
    }
    e.world.enemies.forEach(foe=>foe.hp=0);
    Object.assign(e.world.player,{x:920,y:438,ground:true,vy:0});
    tap("KeyE");expect(e.world.won).toBe(true);
    expect(element("objective").textContent).toMatch(/dawn returns/i);
    frame?.((time+=10));

  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
