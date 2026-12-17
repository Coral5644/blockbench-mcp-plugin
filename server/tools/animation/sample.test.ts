import { beforeAll, beforeEach, expect, test } from "bun:test";
import { useGlobals } from "@/tests/helpers/globals";
import { loadToolDefinitions, type IToolFixture } from "@/tests/helpers/tool-fixture";

let tools: IToolFixture;
let failAt = Number.NaN;
const log: string[] = [];
const timeline = { time: 0.25, setTime(time: number) { this.time = time; } };
const mode = (name: string) => ({ select() { log.push(`mode:${name}`); modes.selected = modes.options[name]; } });
const modes: { selected: unknown; options: Record<string, { select(): void }> } = { selected: undefined, options: {} };
modes.options = { animate: mode("animate"), edit: mode("edit") };

/** Stands in for a bone's scene object: its x position and x rotation follow the playhead. */
const sceneObject = {
  updateWorldMatrix() {},
  getWorldPosition: () => ({ x: timeline.time * 10, y: 1, z: 2 }),
  getWorldQuaternion: () => timeline.time,
};
const arm = { name: "arm", uuid: "arm-id", mesh: sceneObject };
const still = { name: "still", uuid: "still-id", mesh: sceneObject };

class TestAnimation {
  static all: TestAnimation[] = [];
  static selected: TestAnimation | null = null;
  uuid = crypto.randomUUID();
  animators: Record<string, { keyframes: unknown[] }> = {};
  constructor(readonly name: string, readonly length: number, bones: string[]) {
    for (const bone of bones) this.animators[bone] = { keyframes: [{}] };
    this.animators["still-id"] ??= { keyframes: [] };
    TestAnimation.all.push(this);
  }
  select() { log.push(`select:${this.name}`); TestAnimation.selected = this; }
}

beforeAll(async () => {
  tools = await loadToolDefinitions({ entries: ["server/tools/animation.ts"], register: ["registerAnimationTools"] });
});
beforeEach(() => {
  TestAnimation.all = [];
  TestAnimation.selected = null;
  timeline.time = 0.25;
  modes.selected = modes.options.edit;
  failAt = Number.NaN;
  log.length = 0;
});
useGlobals(() => ({
  Animation: TestAnimation,
  Animator: { preview() { if (timeline.time === failAt) throw new Error("preview failed"); } },
  Group: { all: [arm, still] },
  Modes: modes,
  THREE: {
    Vector3: class {},
    Quaternion: class {},
    Euler: class { x = 0; y = 0; z = 0; setFromQuaternion(angle: number) { this.x = angle * Math.PI; return this; } },
  },
  Timeline: timeline,
}));

const sample = async (input: object) => JSON.parse(String(await tools.call("sample_animation", input)));

test("samples the animated bones over the whole clip and includes its end", async () => {
  new TestAnimation("run", 0.25, ["arm-id"]).select();
  const result = await sample({ fps: 10 });
  expect(result.times).toEqual([0, 0.1, 0.2, 0.25]);
  expect(Object.keys(result.bones)).toEqual(["arm"]);
  expect(result.bones.arm.position).toEqual([[0, 1, 2], [1, 1, 2], [2, 1, 2], [2.5, 1, 2]]);
  expect(result.bones.arm.rotation[3]).toEqual([45, 0, 0]);
});

test("explicit times and bones are used as given", async () => {
  const run = new TestAnimation("run", 1, ["arm-id"]);
  const result = await sample({ animation_id: run.uuid, times: [0.5, 0], bones: ["still"] });
  expect(result.times).toEqual([0.5, 0]);
  expect(result.bones).toEqual({ still: { position: [[5, 1, 2], [0, 1, 2]], rotation: [[90, 0, 0], [0, 0, 0]] } });
});

test("the playhead, selected animation and mode are restored, also after a failure", async () => {
  const run = new TestAnimation("run", 1, ["arm-id"]);
  const walk = new TestAnimation("walk", 1, ["arm-id"]);
  walk.select();
  for (const fail of [Number.NaN, 0.5]) {
    failAt = fail;
    const call = sample({ animation_id: run.name, times: [0.5] });
    if (Number.isNaN(fail)) await call;
    else await expect(call).rejects.toThrow("preview failed");
    expect(timeline.time).toBe(0.25);
    expect(TestAnimation.selected).toBe(walk);
    expect(modes.selected).toBe(modes.options.edit);
  }
});

test("oversized and reversed ranges are rejected before the timeline moves", async () => {
  new TestAnimation("run", 600, ["arm-id"]).select();
  log.length = 0;
  await expect(sample({ fps: 60 })).rejects.toThrow("samples");
  await expect(sample({ start: 2, end: 1 })).rejects.toThrow("before start");
  expect(log).toEqual([]);
});
