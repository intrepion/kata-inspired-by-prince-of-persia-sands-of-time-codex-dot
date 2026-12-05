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
  render: vi.fn<(scene: Scene, camera: Camera) => void>(),
  pixelRatio: vi.fn(),
  setSize: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock("../src/vendor/three/three.module.min.js", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  WebGLRenderer: class {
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
