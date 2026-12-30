import { Plane, Quaternion, Ray, Vector3 } from "three"

import { CARD } from "./dimensions"
import type { Body } from "./simulation"

export const FIELD_OF_VIEW = 24
/** The frame around the badge is always this tall, in world units. */
const FRAME_HEIGHT = 4
/** Room the card and its shadow need around the hand that holds them. */
const CARD_REACH = 2.1
/** How much the limit gives when pulled past. */
const LIMIT_GIVE = 0.6

/**
 * How the stage maps to the world: the origin sits at the center of the frame
 * and the camera looks straight at the center of the (larger) canvas.
 */
export type BadgeView = {
  width: number
  height: number
  pixelsPerUnit: number
  centerX: number
  centerY: number
  distance: number
  /** World height of the canvas' upper edge. */
  top: number
  /** How far a hand can carry the card before the canvas would cut it. */
  minX: number
  maxX: number
}

export function measureView(stage: Element, frame: Element): BadgeView | null {
  const outer = stage.getBoundingClientRect()
  const inner = frame.getBoundingClientRect()
  if (outer.width <= 0 || outer.height <= 0 || inner.height <= 0) return null

  const pixelsPerUnit = inner.height / FRAME_HEIGHT
  const centerX =
    (outer.left + outer.width / 2 - inner.left - inner.width / 2) /
    pixelsPerUnit
  const centerY =
    (inner.top + inner.height / 2 - outer.top - outer.height / 2) /
    pixelsPerUnit
  const halfHeight = outer.height / pixelsPerUnit / 2
  const halfWidth = outer.width / pixelsPerUnit / 2
  // An edge that matches the window's cuts the card where the page ends too.
  const cutsLeft = outer.left > 1
  const cutsRight = outer.right < document.documentElement.clientWidth - 1
  return {
    width: outer.width,
    height: outer.height,
    pixelsPerUnit,
    centerX,
    centerY,
    distance: halfHeight / Math.tan((FIELD_OF_VIEW * Math.PI) / 360),
    top: centerY + halfHeight,
    minX: cutsLeft ? centerX - halfWidth + CARD_REACH : -Infinity,
    maxX: cutsRight ? centerX + halfWidth - CARD_REACH : Infinity,
  }
}

const ray = new Ray()
const plane = new Plane()
const direction = new Vector3()
const inverse = new Quaternion()

function aim(view: BadgeView, x: number, y: number): Ray {
  ray.origin.set(view.centerX, view.centerY, view.distance)
  direction.set(
    (x - view.width / 2) / view.pixelsPerUnit,
    (view.height / 2 - y) / view.pixelsPerUnit,
    -view.distance
  )
  ray.direction.copy(direction).normalize()
  return ray
}

/** Point of the vertical plane at depth `z` under a stage position. */
export function pointAtDepth(
  view: BadgeView,
  x: number,
  y: number,
  z: number,
  out: Vector3
): Vector3 {
  aim(view, x, y)
  return ray.at((z - view.distance) / ray.direction.z, out)
}

/** Holds back a hand that would carry the card out of the canvas. */
export function keepInSight({ minX, maxX }: BadgeView, x: number): number {
  const give = (excess: number) =>
    LIMIT_GIVE * (1 - Math.exp(-excess / LIMIT_GIVE))
  if (x < minX) return minX - give(minX - x)
  if (x > maxX) return maxX + give(x - maxX)
  return x
}

/** Point of the card under a stage position, kept within its edges. */
export function pointOnCard(
  view: BadgeView,
  x: number,
  y: number,
  card: Body,
  out: Vector3
): Vector3 {
  direction.set(0, 0, 1).applyQuaternion(card.rotation)
  plane.setFromNormalAndCoplanarPoint(direction, card.position)
  aim(view, x, y)
  if (!ray.intersectPlane(plane, out))
    pointAtDepth(view, x, y, card.position.z, out)

  out
    .sub(card.position)
    .applyQuaternion(inverse.copy(card.rotation).conjugate())
  out.set(
    Math.min(Math.max(out.x, -CARD.width / 2), CARD.width / 2),
    Math.min(Math.max(out.y, -CARD.height / 2), CARD.height / 2),
    0
  )
  return out.applyQuaternion(card.rotation).add(card.position)
}

const corner = new Vector3()

function project(view: BadgeView, card: Body, x: number, y: number) {
  corner.set(x, y, 0).applyQuaternion(card.rotation).add(card.position)
  const scale =
    (view.pixelsPerUnit * view.distance) / (view.distance - corner.z)
  return {
    x: view.width / 2 + (corner.x - view.centerX) * scale,
    y: view.height / 2 - (corner.y - view.centerY) * scale,
  }
}

/** CSS transform that lays a unit-sized element over the card. */
export function projectCard(view: BadgeView, card: Body): string {
  const center = project(view, card, 0, 0)
  const side = project(view, card, CARD.width / 2, 0)
  const bottom = project(view, card, 0, -CARD.height / 2)
  const width = (CARD.width * view.pixelsPerUnit) / 2
  const height = (CARD.height * view.pixelsPerUnit) / 2
  const values = [
    (side.x - center.x) / width,
    (side.y - center.y) / width,
    (bottom.x - center.x) / height,
    (bottom.y - center.y) / height,
    center.x - width,
    center.y - height,
  ]
  return `matrix(${values.map((value) => value.toFixed(4)).join(",")})`
}
