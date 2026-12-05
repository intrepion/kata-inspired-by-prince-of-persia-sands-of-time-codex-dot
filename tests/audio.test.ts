import { afterEach, expect, test, vi } from "vitest";
import { Audio } from "../src/audio";

afterEach(() => vi.unstubAllGlobals());

test("sound starts muted, resumes once, plays cue notes, and mutes without rebuilding the context", async () => {
  const frequencies: number[] = [];
  const resume = vi.fn();
  const create = vi.fn();
  vi.stubGlobal("AudioContext", class {
    state = "suspended";
    currentTime = 1;
    destination = {};
    constructor() { create(); }
    async resume() { resume(); this.state = "running"; }
    createOscillator() {
      return {
        frequency: { setValueAtTime: (hz: number) => frequencies.push(hz) },
        connect() {}, start() {}, stop() {},
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
  });

  const audio = new Audio();
  audio.cue("attack");
  expect(create).not.toHaveBeenCalled();
  expect(frequencies).toEqual([]);
  expect(await audio.toggle()).toBe(true);
  expect(resume).toHaveBeenCalledOnce();
  audio.cue("attack");
  audio.cue("hurt");
  audio.cue("anchor");
  audio.cue("win");
  expect(frequencies).toEqual([180, 85, 392, 588, 261.63, 329.63, 392, 523.25]);

  frequencies.length = 0;
  audio.update(0, 0, false);
  audio.update(99, 0, true);
  audio.update(100, 0, true);
  expect(frequencies).toEqual([130.81, 261.62, 98, 392]);
  expect(await audio.toggle()).toBe(false);
  frequencies.length = 0;
  audio.cue("jump");
  expect(frequencies).toEqual([]);
  expect(await audio.toggle()).toBe(true);
  expect(create).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledOnce();
});
