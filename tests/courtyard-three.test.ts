// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { Courtyard } from "../src/courtyard/engine";

interface SceneObject {
  type: string;
  visible: boolean;
  position: { x: number; y: number; z: number };
  rotation: { z: number };
  children: SceneObject[];
  material?: { color: { getHexString(): string } };
}
interface Scene extends SceneObject {
  background: { getHexString(): string };
}
interface Camera {
  aspect: number;
  position: { y: number };
}

const gpu = vi.hoisted(() => ({
  unavailable: false,
  render: vi.fn<(scene: Scene, camera: Camera) => void>(),
  pixelRatio: vi.fn(),
  setSize: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock("../src/vendor/three/three.module.min.js", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  WebGLRenderer: class {
    constructor() { if (gpu.unavailable) throw new Error("No WebGL for this test"); }
    setPixelRatio = gpu.pixelRatio;
    setSize = gpu.setSize;
    render = gpu.render;
    dispose = gpu.dispose;
  },
}));

test("the courtyard projects combat, rewind and the unlocked gate into its Three scene", async () => {
  vi.stubGlobal("devicePixelRatio", 3);
  try {
    const { createCourtyardThree } = await import("../src/courtyard/three-view.js");
    const view = createCourtyardThree(document.createElement("canvas"));
    const game = new Courtyard();
    const close = { overview: false, height: 4, yaw: 0 };
    expect(gpu.pixelRatio).toHaveBeenCalledWith(2);

    game.world.enemies[0]!.phase = "windup";
    game.world.enemies[1]!.phase = "down";
    game.world.player.strike = 0.1;
    game.rewinding = true;
    view.render(game, close, 960, 540);
    const [scene, camera] = gpu.render.mock.calls[0]!;
    const groups = scene.children.filter((object) => object.type === "Group");
    const [blade, gate, courier, firstEnemy, secondEnemy] = groups;
    expect(groups).toHaveLength(5);
    expect(firstEnemy!.children[0]!.material!.color.getHexString()).toBe("ffd36d");
    expect(secondEnemy!.rotation.z).toBe(Math.PI / 2);
    expect(gate!.visible).toBe(true);
    expect(blade!.position.x).toBe(game.bladeX);
    expect(scene.background.getHexString()).toBe("7dbbb5");
    const closeHeight = camera.position.y;
    expect(camera.aspect).toBeCloseTo(16 / 9);

    game.world.enemies.forEach((enemy) => { enemy.phase = "sand"; });
    game.world.dead = true;
    game.world.player.strike = 0;
    game.rewinding = false;
    view.render(game, { ...close, overview: true }, 640, 480);
    expect(gpu.setSize).toHaveBeenLastCalledWith(640, 480, false);
    expect(firstEnemy!.visible).toBe(false);
    expect(secondEnemy!.visible).toBe(false);
    expect(gate!.visible).toBe(false);
    expect(courier!.rotation.z).toBe(Math.PI / 2);
    expect(scene.background.getHexString()).toBe("53696f");
    expect(camera.position.y).toBeGreaterThan(closeHeight);
    expect(camera.aspect).toBeCloseTo(4 / 3);
    view.dispose();
    expect(gpu.dispose).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("the optional courtyard view mounts above the canvas and routes entry frames to Three", async () => {
  document.body.innerHTML='<div id="app"></div>';
  window.history.replaceState(null,"","/?view=three");
  localStorage.clear();
  let frame: FrameRequestCallback|undefined;
  const clearRect=vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({clearRect} as never);
  vi.stubGlobal("requestAnimationFrame",(next:FrameRequestCallback)=>{frame=next;return 1;});
  try {
    await import("../src/courtyard/main");
    await vi.waitFor(()=>expect(document.getElementById("courtyard-three")).not.toBeNull());
    const overlay=document.getElementById("courtyard-three")!;
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlay.nextElementSibling?.id).toBe("courtyard");
    expect(document.getElementById("court-start")!.textContent).toMatch(/Enter the courtyard/);
    const prior=gpu.render.mock.calls.length;
    frame?.(performance.now()+1);
    expect(gpu.render.mock.calls.length).toBe(prior+1);
    expect(clearRect).toHaveBeenCalledWith(0,0,1120,630);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState(null,"","/");
  }
});


test("when WebGL initialization fails, the ordinary courtyard canvas remains playable", async () => {
  vi.resetModules();
  document.body.innerHTML='<div id="app"></div>';
  window.history.replaceState(null,"","/?view=three");
  gpu.unavailable=true;
  const warn=vi.spyOn(console,"warn").mockImplementation(()=>{});
  const draw=vi.fn();
  const paint=new Proxy({createLinearGradient:()=>({addColorStop:vi.fn()}),measureText:()=>({width:24})},{get:(obj,key)=>Reflect.has(obj,key)?Reflect.get(obj,key):draw});
  vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(paint as never);
  let frame: FrameRequestCallback|undefined;
  vi.stubGlobal("requestAnimationFrame",(next:FrameRequestCallback)=>{frame=next;return 1;});
  try {
    await import("../src/courtyard/main");
    await vi.waitFor(()=>expect(warn).toHaveBeenCalledWith(expect.stringMatching(/original view/),expect.any(Error)));
    expect(document.getElementById("courtyard-three")).toBeNull();
    document.getElementById("court-start")!.click();
    expect(document.getElementById("court-overlay")!.hidden).toBe(true);
    frame?.(performance.now()+100);
    expect(draw).toHaveBeenCalled();
  } finally {
    gpu.unavailable=false;
    vi.restoreAllMocks();vi.unstubAllGlobals();
    window.history.replaceState(null,"","/");
  }
});
