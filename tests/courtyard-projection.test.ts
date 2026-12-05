import { expect, test, vi } from "vitest";
import { Courtyard } from "../src/courtyard/engine";
import { CourtyardRenderer } from "../src/courtyard/render";

test("the Canvas courtyard shows bell-gate progress, hanging movement, and rewind", () => {
  const fillText = vi.fn<(text: string) => void>();
  const strokeRect = vi.fn();
  const noop = () => {};
  const paint = new Proxy(
    { fillText, strokeRect, createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 120 }) },
    { get: (target, key) => Reflect.get(target, key) ?? noop },
  );
  const canvas = { width: 1120, height: 630, getContext: () => paint } as unknown as HTMLCanvasElement;
  const renderer = new CourtyardRenderer(canvas);
  const game = new Courtyard();
  expect(game.restore(JSON.stringify({version: 1, anchor: "court", won: false}))).toBe(true);
  game.world.player.motion = "pole";
  game.world.player.hurt = 0.5;
  game.world.player.strike = 0.1;
  game.world.enemies[0]!.phase = "down";
  game.world.enemies[1]!.phase = "windup";
  game.rewinding = true;
  const camera = { yaw: 0, height: 4.5, overview: true };
  renderer.draw(game, camera, 0.1);
  const labels = () => fillText.mock.calls.map(([label]) => label);
  expect(labels()).toContain("RETRIEVE BOTH SANDS");
  expect(labels().some((label) => label.includes("POLE"))).toBe(true);
  expect(strokeRect).toHaveBeenCalledWith(3, 3, 1114, 624);

  fillText.mockClear();
  strokeRect.mockClear();
  game.rewinding = false;
  game.world.enemies.forEach((enemy) => { enemy.phase = "sand"; });
  game.world.player.motion = "ledge";
  renderer.draw(game, camera, 0.2);
  expect(labels()).toContain("BELL GATE OPEN");
  expect(labels()).not.toContain("RETRIEVE BOTH SANDS");
  expect(labels().some((label) => label.includes("LEDGE"))).toBe(true);
  expect(strokeRect).not.toHaveBeenCalled();

  fillText.mockClear();
  game.world.dead = true;
  renderer.draw(game, camera, 0.3);
  expect(labels()).toContain("BELL GATE OPEN");
});
