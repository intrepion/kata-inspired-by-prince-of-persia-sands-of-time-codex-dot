import { expect, test, vi } from "vitest";
import { Engine, type World } from "../src/engine";
import { Renderer } from "../src/render";

function fixture(room: number) {
  const engine = new Engine();
  expect(engine.restore(JSON.stringify({ version: 1, room, anchor: false, won: false }))).toBe(true);
  const fillText = vi.fn<(text: string) => void>();
  const strokeRect = vi.fn();
  const fillRect = vi.fn();
  const color = vi.fn();
  const draw = vi.fn();
  const context = new Proxy(
    { fillText, strokeRect, fillRect, createLinearGradient: () => ({ addColorStop: color }) },
    { get: (target, key) => Reflect.has(target, key) ? Reflect.get(target, key) : draw },
  );
  const renderer = new Renderer({ getContext: () => context } as unknown as HTMLCanvasElement);
  return { engine, renderer, fillText, strokeRect, fillRect, color };
}

test("Brass Lung renders vent warnings, the gate timer, and the cleared exit", () => {
  const { engine, renderer, fillText } = fixture(2);
  const labels = () => fillText.mock.calls.map(([text]) => text);
  engine.world.tick = 140;
  engine.world.enemies[0]!.phase = "windup";
  renderer.draw(engine);
  expect(labels()).toEqual(expect.arrayContaining([
    "VENT · SAFE", "VENT · READY", "VENT · FIRE", "SEALED", "DEFEAT SENTINELS", "!",
  ]));
  fillText.mockClear();
  engine.world.gate = 180;
  engine.world.enemies[0]!.phase = "stunned";
  renderer.draw(engine);
  expect(labels()).toEqual(expect.arrayContaining(["3.0s", "OPEN"]));
  expect(labels()).not.toContain("SEALED");
  fillText.mockClear();
  engine.world.enemies[0]!.hp = 0;
  renderer.draw(engine);
  expect(labels()).toContain("E · ENTER");
  expect(labels()).not.toContain("DEFEAT SENTINELS");
});

test("the final chamber distinguishes a fight, a rewind, and the restored dawn", () => {
  const { engine, renderer, fillText, strokeRect, color } = fixture(3);
  const labels = () => fillText.mock.calls.map(([text]) => text);
  const historic: World = structuredClone(engine.world);
  engine.world.enemies[0]!.phase = "strike";
  engine.world.player.ledge = true;
  engine.world.player.invuln = 3;
  renderer.draw(engine);
  expect(labels()).toEqual(expect.arrayContaining(["SPACE · CLIMB", "THE MERIDIAN BELL"]));
  fillText.mockClear();
  engine.world.player.ledge = false;
  engine.world.player.wall = 1;
  engine.world.player.ground = false;
  engine.world.player.swing = 4;
  engine.rewinding = true;
  engine.history.push(historic);
  renderer.draw(engine);
  expect(labels()).toContain("SPACE · WALL KICK");
  expect(strokeRect).toHaveBeenCalledWith(2, 2, 996, 556);
  fillText.mockClear();
  engine.rewinding = false;
  engine.world.enemies[0]!.hp = 0;
  engine.world.won = true;
  renderer.draw(engine);
  expect(labels()).toContain("E · RING THE MERIDIAN");
  expect(color).toHaveBeenCalledWith(0, "#e5b97a44");
});

test("the Hanging Gardens keeps its route hint distinct from the aqueduct", () => {
  const { engine, renderer, fillText } = fixture(1);
  engine.world.player.wall = -1;
  engine.world.player.ground = false;
  engine.world.player.guard = 3;
  renderer.draw(engine);
  const labels = fillText.mock.calls.map(([text]) => text);
  expect(labels).toContain("KICK BETWEEN THE SILVER WALLS");
  expect(labels).toContain("SPACE · WALL KICK");
  expect(labels).not.toContain("WALL KICK / CATCH");
});
