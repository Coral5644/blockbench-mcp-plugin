/**
 * Penetration depth of rotated boxes.
 *
 * Axis-aligned boxes are a coarse filter only: two rotated parts that merely
 * pass near each other have overlapping axis-aligned boxes. The separating axis
 * theorem decides the real case: two convex boxes are apart exactly when their
 * projections on one of their face normals, or on a cross product of one edge
 * from each, do not overlap.
 *
 * @module
 */

import type { Vec3 } from "../document/schema";

const EPSILON = 1e-9;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Unit vector, or `undefined` for a (nearly) zero one. */
function unit(v: Vec3): Vec3 | undefined {
  const length = Math.hypot(...v);
  return length < EPSILON ? undefined : [v[0] / length, v[1] / length, v[2] / length];
}

/** Face normals of a box given by eight corners in `cubeCorners` order; a flat side's normal comes from the other two. */
function boxAxes(corners: readonly Vec3[]): Vec3[] {
  const [origin, x, y, , z] = corners;
  if (!origin || !x || !y || !z) return [];
  const edges = [unit(sub(x, origin)), unit(sub(y, origin)), unit(sub(z, origin))];
  return edges.flatMap((edge, i) => {
    if (edge) return [edge];
    const [a, b] = [edges[(i + 1) % 3], edges[(i + 2) % 3]];
    const normal = a && b ? unit(cross(a, b)) : undefined;
    return normal ? [normal] : [];
  });
}

/** Overlap of two point sets projected on `axis`; negative values are gaps. */
function overlapOn(axis: Vec3, a: readonly Vec3[], b: readonly Vec3[]): number {
  const pa = a.map((p) => dot(axis, p));
  const pb = b.map((p) => dot(axis, p));
  return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
}

/**
 * How deep two boxes reach into each other: the smallest overlap over all
 * separating-axis candidates. Zero or less means they do not intersect.
 *
 * @param a - Eight world-space corners, in the order `cubeCorners` returns them.
 * @param b - The other box, same order.
 */
export function boxPenetration(a: readonly Vec3[], b: readonly Vec3[]): number {
  const axesA = boxAxes(a);
  const axesB = boxAxes(b);
  const crossed = axesA.flatMap((u) => axesB.map((v) => unit(cross(u, v)))).filter((axis) => axis !== undefined);
  return Math.min(...[...axesA, ...axesB, ...crossed].map((axis) => overlapOn(axis, a, b)));
}
