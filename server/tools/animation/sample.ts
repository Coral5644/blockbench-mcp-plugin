/// <reference types="three" />
/// <reference types="blockbench-types" />
import type * as Three from "three";
import type { z } from "zod";
import { createTool } from "@/lib/factories";
import { findGroupOrThrow } from "@/lib/util";
import { animationToolDocs } from "./docs";
import { MAX_ANIMATION_SAMPLES, sampleAnimationParameters } from "./schemas";
import { findAnimationOrSelected, getAnimationClass } from "./shared";

declare const THREE: typeof Three;

type SampleInput = z.infer<typeof sampleAnimationParameters>;

/** World-space pivot and rotation of one bone at every sampled time, in the order of `times`. */
interface IBoneSamples {
  position: number[][];
  rotation: number[][];
}

const round = (value: number): number => Math.round(value * 1e3) / 1e3;

/** Times to sample: the explicit list, or an even grid over start…end that always includes the end. */
export function samplingTimes({ times, start, end, fps }: Pick<SampleInput, "times" | "start" | "end" | "fps">, length: number): number[] {
  if (times) return times;
  const last = end ?? length;
  if (last < start) throw new Error(`end (${last}) is before start (${start}).`);
  const steps = Math.floor((last - start) * fps + 1e-6);
  if (steps + 2 > MAX_ANIMATION_SAMPLES) throw new Error(`That is more than ${MAX_ANIMATION_SAMPLES} samples; lower fps or shorten the range.`);
  const grid = Array.from({ length: steps + 1 }, (_, i) => round(start + i / fps));
  return last - (grid.at(-1) ?? start) > 1e-3 ? [...grid, round(last)] : grid;
}

/** Bones to report: the named ones, or every bone the animation has keyframes for. */
function bonesToSample(animation: BBAnimation, names: string[] | undefined): Group[] {
  if (names) return names.map(findGroupOrThrow);
  const animated = new Set(Object.entries(animation.animators).filter(([, animator]) => animator.keyframes.length > 0).map(([uuid]) => uuid));
  return Group.all.filter((group: Group) => animated.has(group.uuid));
}

/** Reads a bone's current world transform from the scene; rotation uses Blockbench's ZYX order, in degrees. */
function readBone(group: Group): { position: number[]; rotation: number[] } {
  const object = (group as unknown as { mesh: Three.Object3D }).mesh;
  object.updateWorldMatrix(true, false);
  const { x, y, z } = object.getWorldPosition(new THREE.Vector3());
  const euler = new THREE.Euler().setFromQuaternion(object.getWorldQuaternion(new THREE.Quaternion()), "ZYX");
  return { position: [x, y, z].map(round), rotation: [euler.x, euler.y, euler.z].map((angle) => round((angle * 180) / Math.PI)) };
}

/**
 * Poses the model at each time and reads the bones, in one synchronous pass.
 *
 * Playing the timeline and polling it misses most frames: Chromium slows the
 * timers of a hidden window. The playhead, selected animation and editor mode
 * are put back afterwards, also when a step fails.
 */
function sampleAnimation(animation: BBAnimation, bones: Group[], times: number[]): Record<string, IBoneSamples> {
  const before = { time: Timeline.time, animation: getAnimationClass().selected, mode: Modes.selected };
  const samples = Object.fromEntries(bones.map((bone): [string, IBoneSamples] => [bone.name, { position: [], rotation: [] }]));
  try {
    Modes.options.animate.select();
    animation.select();
    for (const time of times) {
      Timeline.setTime(time);
      Animator.preview();
      for (const bone of bones) {
        const { position, rotation } = readBone(bone);
        samples[bone.name]?.position.push(position);
        samples[bone.name]?.rotation.push(rotation);
      }
    }
  } finally {
    if (before.animation && before.animation !== animation) before.animation.select();
    Timeline.setTime(before.time);
    Animator.preview();
    if (typeof before.mode === "object" && before.mode !== Modes.options.animate) before.mode.select();
  }
  return samples;
}

/** Registers `sample_animation`. Call only after Blockbench globals exist. */
export function registerSampleAnimationTool(): void {
  createTool(animationToolDocs[9].name, {
    ...animationToolDocs[9],
    parameters: sampleAnimationParameters,
    async execute({ animation_id, bones: names, ...range }) {
      const animation = findAnimationOrSelected(animation_id);
      if (!animation) throw new Error("No animation found or selected.");
      const bones = bonesToSample(animation, names);
      if (bones.length === 0) throw new Error(`"${animation.name}" animates no bones; pass bones to sample others.`);
      const times = samplingTimes(range, animation.length);
      return JSON.stringify({ animation: animation.name, length: animation.length, times, bones: sampleAnimation(animation, bones, times) });
    },
  }, animationToolDocs[9].status);
}
