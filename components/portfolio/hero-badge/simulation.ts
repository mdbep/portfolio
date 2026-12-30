import { Quaternion, Vector3 } from "three"

import {
  CARD,
  CARD_JOINT_Y,
  CLASP_JOINT_Y,
  CLASP_REST_Y,
  CLASP_STRAP_Y,
  STRAP,
} from "./dimensions"

/**
 * Extended position-based dynamics for one badge: a strap of particles, a metal
 * clasp and a card. Every link is solved in many tiny substeps, which keeps the
 * strap from stretching and the joints from drifting however hard it is thrown.
 */

const SUBSTEP = 1 / 3840
const MAX_FRAME = 1 / 20
const GRAVITY = -60
const MAX_SPEED = 45

const STRAP_POINTS = 12
const STRAP_POINT_MASS = 0.022
const REEL_MASS = 0.35
const CLASP_MASS = 0.12
const CARD_MASS = 1

/** The strap hangs from a spring, like a badge reel: it gives and springs back. */
const REEL_STIFFNESS = 230
const REEL_DAMPING = 13
const REEL_TRAVEL = STRAP.reserve - 0.1
/** How far the resting weight stretches the reel. Its home is raised by it. */
const REEL_SAG =
  (-GRAVITY *
    (CARD_MASS +
      CLASP_MASS +
      REEL_MASS +
      (STRAP_POINTS - 1) * STRAP_POINT_MASS)) /
  REEL_STIFFNESS
const ENTRANCE_HEIGHT = 4.6
const ENTRANCE_RATE = 5.5

const GRAB_COMPLIANCE = 1 / 620
const GRAB_LEAD = 0.8
/** A held card comes this far out of the page. */
export const GRAB_LIFT = 0.35

const FACE_STIFFNESS = 32
const FACE_DAMPING = 5.6
/** A hand holds the card almost flat instead of letting it spin. */
const HELD_FACE_STIFFNESS = 2600
const HELD_FACE_DAMPING = 95
const TILT_STIFFNESS = 26
const FLIP_KICK = 2.5

const REST_SPEED = 0.02
const REST_TIME = 0.6

export type Body = {
  readonly position: Vector3
  readonly rotation: Quaternion
  readonly velocity: Vector3
  readonly spin: Vector3
  readonly lastPosition: Vector3
  readonly lastRotation: Quaternion
  readonly inverseMass: number
  readonly inverseInertia: Vector3
}

function createBody(mass: number, inertia?: Vector3): Body {
  return {
    position: new Vector3(),
    rotation: new Quaternion(),
    velocity: new Vector3(),
    spin: new Vector3(),
    lastPosition: new Vector3(),
    lastRotation: new Quaternion(),
    inverseMass: 1 / mass,
    inverseInertia: inertia
      ? new Vector3(1 / inertia.x, 1 / inertia.y, 1 / inertia.z)
      : new Vector3(),
  }
}

function boxInertia(mass: number, w: number, h: number, d: number): Vector3 {
  return new Vector3(
    (mass * (h * h + d * d)) / 12,
    (mass * (w * w + d * d)) / 12,
    (mass * (w * w + h * h)) / 12
  )
}

const ORIGIN = new Vector3()
const CLASP_STRAP = new Vector3(0, CLASP_STRAP_Y, 0)
const CLASP_JOINT = new Vector3(0, CLASP_JOINT_Y, 0)
const CARD_JOINT = new Vector3(0, CARD_JOINT_Y, 0)

const armA = new Vector3()
const armB = new Vector3()
const normal = new Vector3()
const angular = new Vector3()
const scratch = new Vector3()
const forward = new Vector3()
const up = new Vector3()
const right = new Vector3()
const lead = new Vector3()
const clamped = new Vector3()
const inverse = new Quaternion()
const delta = new Quaternion()

function rotateBy(body: Body, rotation: Vector3, scale: number) {
  delta.set(rotation.x * scale, rotation.y * scale, rotation.z * scale, 0)
  delta.multiply(body.rotation)
  const q = body.rotation
  q.set(
    q.x + delta.x * 0.5,
    q.y + delta.y * 0.5,
    q.z + delta.z * 0.5,
    q.w + delta.w * 0.5
  ).normalize()
}

/** World-space inverse inertia applied to `torque`, written to `angular`. */
function applyInverseInertia(body: Body, torque: Vector3) {
  inverse.copy(body.rotation).conjugate()
  return angular
    .copy(torque)
    .applyQuaternion(inverse)
    .multiply(body.inverseInertia)
    .applyQuaternion(body.rotation)
}

function inverseMassAt(body: Body, arm: Vector3): number {
  if (body.inverseInertia.x === 0) return body.inverseMass
  scratch.crossVectors(arm, normal)
  return body.inverseMass + scratch.dot(applyInverseInertia(body, scratch))
}

function push(body: Body, arm: Vector3, amount: number) {
  body.position.addScaledVector(normal, amount * body.inverseMass)
  if (body.inverseInertia.x === 0) return
  scratch.crossVectors(arm, normal)
  rotateBy(body, applyInverseInertia(body, scratch), amount)
}

/** Keeps a point of `a` at `length` from a point of `b` (or of the world). */
function link(
  a: Body,
  localA: Vector3,
  b: Body | null,
  localB: Vector3,
  length: number,
  compliance: number,
  onlyWhenShorter = false
) {
  armA.copy(localA).applyQuaternion(a.rotation)
  if (b) armB.copy(localB).applyQuaternion(b.rotation)
  else armB.copy(localB)

  normal.copy(armA).add(a.position).sub(armB)
  if (b) normal.sub(b.position)
  const distance = normal.length()
  if (distance < 1e-9) return
  const error = distance - length
  if (onlyWhenShorter && error >= 0) return
  normal.divideScalar(distance)

  const weight =
    inverseMassAt(a, armA) +
    (b ? inverseMassAt(b, armB) : 0) +
    compliance / (SUBSTEP * SUBSTEP)
  const amount = error / weight
  push(a, armA, -amount)
  if (b) push(b, armB, amount)
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function yawOf(body: Body): number {
  forward.set(0, 0, 1).applyQuaternion(body.rotation)
  return Math.atan2(forward.x, forward.z)
}

function fade(rate: number): number {
  return Math.exp(-rate * SUBSTEP)
}

export type BadgeSimulationOptions = {
  /** World height of the point where the strap leaves the visible area. */
  top: number
  /** Skip the entrance and start hanging still. */
  still?: boolean
}

export class BadgeSimulation {
  readonly strap: ReadonlyArray<Body>
  readonly clasp = createBody(CLASP_MASS, new Vector3(0.008, 0.005, 0.008))
  readonly card = createBody(
    CARD_MASS,
    boxInertia(CARD_MASS, CARD.width, CARD.height, CARD.thickness)
  )

  private segment = 0
  private anchorY = 0
  private entrance = 0
  private accumulator = 0
  private quietFor = 0
  private facing = 0
  private readonly tilt = { yaw: 0, pitch: 0 }
  private readonly bodies: ReadonlyArray<Body>
  private readonly seen = {
    card: new Vector3(),
    clasp: new Vector3(),
    turn: new Quaternion(),
  }
  private readonly grabLocal = new Vector3()
  private readonly grabTarget = new Vector3()
  private readonly grabPoint = new Vector3()
  private grabbed = false

  constructor({ top, still = false }: BadgeSimulationOptions) {
    this.strap = Array.from({ length: STRAP_POINTS }, (_, index) =>
      createBody(index === 0 ? REEL_MASS : STRAP_POINT_MASS)
    )
    this.bodies = [...this.strap, this.clasp, this.card]
    this.setTop(top)
    this.reset(still)
  }

  /** Total strap length, from the reel to the crimp. */
  get strapLength(): number {
    return this.segment * STRAP_POINTS
  }

  get isGrabbed(): boolean {
    return this.grabbed
  }

  get isResting(): boolean {
    return this.quietFor > REST_TIME
  }

  get isShowingBack(): boolean {
    return Math.cos(this.facing) < 0
  }

  setTop(top: number) {
    this.anchorY = top + STRAP.reserve
    this.segment = (this.anchorY - CLASP_REST_Y - CLASP_STRAP_Y) / STRAP_POINTS
    this.wake()
  }

  reset(still: boolean) {
    this.entrance = still ? 0 : ENTRANCE_HEIGHT
    this.facing = 0
    this.grabbed = false

    this.strap.forEach((point, index) => {
      point.position.set(
        0,
        this.anchorY + this.entrance - this.segment * index,
        0
      )
    })
    this.clasp.position.set(0, CLASP_REST_Y + this.entrance, 0)
    this.card.position.set(0, CARD.restY + this.entrance, 0)
    for (const body of this.bodies) {
      body.rotation.identity()
      body.velocity.set(0, 0, 0)
      body.spin.set(0, 0, 0)
    }
    if (!still) {
      this.card.velocity.set(1.6, 0, 0)
      this.card.spin.set(0, 5, -0.4)
    }
    this.wake()
  }

  wake() {
    this.quietFor = 0
  }

  /** Takes the card by a point given in world space. */
  grab(point: Vector3) {
    inverse.copy(this.card.rotation).conjugate()
    this.grabLocal.copy(point).sub(this.card.position).applyQuaternion(inverse)
    this.grabTarget.copy(point)
    this.grabbed = true
    this.wake()
  }

  /** Moves the hand that holds the card. */
  drag(x: number, y: number) {
    if (!this.grabbed) return
    this.grabTarget.set(x, y, GRAB_LIFT)
    this.wake()
  }

  release() {
    this.grabbed = false
    this.wake()
  }

  flip() {
    const direction = this.isShowingBack ? -1 : 1
    this.facing += direction * Math.PI
    this.card.spin.y += direction * FLIP_KICK
    this.wake()
  }

  /** Leans the card toward the pointer. Angles in radians. */
  lean(yaw: number, pitch: number) {
    if (
      Math.abs(yaw - this.tilt.yaw) < 1e-4 &&
      Math.abs(pitch - this.tilt.pitch) < 1e-4
    ) {
      return
    }
    this.tilt.yaw = yaw
    this.tilt.pitch = pitch
    this.wake()
  }

  /** Advances the simulation by `seconds` of real time. */
  step(seconds: number) {
    this.accumulator += Math.min(seconds, MAX_FRAME)
    while (this.accumulator >= SUBSTEP) {
      this.accumulator -= SUBSTEP
      this.substep()
    }
    this.trackRest(seconds)
  }

  /** Angle between card and clasp around the strap: what the swivel absorbs. */
  get swivel(): number {
    return wrapAngle(yawOf(this.card) - yawOf(this.clasp))
  }

  private substep() {
    this.entrance *= fade(ENTRANCE_RATE)
    if (this.entrance < 1e-3) this.entrance = 0
    this.steerCard()
    this.steerClasp()

    for (const body of this.bodies) {
      body.lastPosition.copy(body.position)
      body.lastRotation.copy(body.rotation)
      body.velocity.y += GRAVITY * SUBSTEP
      body.velocity.clampLength(0, MAX_SPEED)
      body.position.addScaledVector(body.velocity, SUBSTEP)
      if (body.inverseInertia.x > 0) rotateBy(body, body.spin, SUBSTEP)
    }

    this.solve()

    for (const body of this.bodies) {
      body.velocity
        .copy(body.position)
        .sub(body.lastPosition)
        .divideScalar(SUBSTEP)
      if (body.inverseInertia.x === 0) continue
      delta
        .copy(body.rotation)
        .multiply(inverse.copy(body.lastRotation).conjugate())
      const scale = (delta.w < 0 ? -2 : 2) / SUBSTEP
      body.spin.set(delta.x * scale, delta.y * scale, delta.z * scale)
    }

    this.applyDrag()
  }

  private solve() {
    const { strap, clasp, card, segment } = this
    const reel = strap[0]
    const last = strap[strap.length - 1]
    if (!reel || !last) return

    this.solveReel(reel)

    for (let i = 1; i < strap.length; i++) {
      const point = strap[i]
      const above = strap[i - 1]
      if (!point || !above) continue
      link(point, ORIGIN, above, ORIGIN, segment, 0)

      // Webbing resists tight folds: neighbours two apart cannot meet.
      const further = strap[i - 2]
      if (further)
        link(point, ORIGIN, further, ORIGIN, segment * 1.75, 2e-5, true)
    }

    link(clasp, CLASP_STRAP, last, ORIGIN, segment, 0)
    // The crimp clamps the strap, so the last stretch leaves it straight.
    const beforeLast = strap[strap.length - 2]
    if (beforeLast)
      link(clasp, CLASP_STRAP, beforeLast, ORIGIN, segment * 1.9, 2e-5, true)
    clamped.set(0, CLASP_STRAP_Y + segment, 0)
    link(clasp, clamped, last, ORIGIN, 0, 4e-4)

    if (this.grabbed) {
      this.grabPoint
        .copy(this.grabLocal)
        .applyQuaternion(card.rotation)
        .add(card.position)
      lead.copy(this.grabTarget).sub(this.grabPoint)
      lead.clampLength(0, GRAB_LEAD).add(this.grabPoint)
      link(card, this.grabLocal, null, lead, 0, GRAB_COMPLIANCE)
    }

    link(card, CARD_JOINT, clasp, CLASP_JOINT, 0, 0)
  }

  /** Damped spring on the vertical axis; the reel cannot move sideways. */
  private solveReel(reel: Body) {
    const home = this.anchorY + this.entrance + REEL_SAG
    const damping = REEL_DAMPING / (REEL_STIFFNESS * SUBSTEP)
    const moved = reel.position.y - reel.lastPosition.y
    const amount =
      (home - reel.position.y - damping * moved) /
      ((1 + damping) * reel.inverseMass +
        1 / (REEL_STIFFNESS * SUBSTEP * SUBSTEP))
    const y = reel.position.y + amount * reel.inverseMass
    reel.position.set(0, Math.max(y, home - REEL_SAG - REEL_TRAVEL), 0)
  }

  private steerCard() {
    const { card } = this
    up.set(0, 1, 0).applyQuaternion(card.rotation)
    const upright = Math.max(0, up.y)
    const yawError = wrapAngle(this.facing + this.tilt.yaw - yawOf(card))
    const around = card.spin.dot(up)
    const stiffness = this.grabbed ? HELD_FACE_STIFFNESS : FACE_STIFFNESS
    const damping = this.grabbed ? HELD_FACE_DAMPING : FACE_DAMPING
    card.spin.addScaledVector(
      up,
      (yawError * stiffness * upright - around * damping) * SUBSTEP
    )
    if (!this.grabbed)
      card.spin.x += this.tilt.pitch * TILT_STIFFNESS * upright * SUBSTEP
  }

  private steerClasp() {
    const { clasp } = this
    up.set(0, 1, 0).applyQuaternion(clasp.rotation)
    clasp.spin.addScaledVector(
      up,
      (-wrapAngle(yawOf(clasp)) * 90 - clasp.spin.dot(up) * 10) * SUBSTEP
    )
    // Friction at the hook carries a little of the card's turn upward.
    clasp.spin.y += (this.card.spin.y - clasp.spin.y) * 2.5 * SUBSTEP
  }

  private applyDrag() {
    const { card, clasp } = this
    for (const point of this.strap) point.velocity.multiplyScalar(fade(1.6))
    clasp.velocity.multiplyScalar(fade(0.6))
    clasp.spin.multiplyScalar(fade(5))

    card.velocity.multiplyScalar(fade(this.grabbed ? 5 : 1.25))
    card.spin.multiplyScalar(fade(this.grabbed ? 5 : 0.9))
    // A flat card pushes far more air with its face than with its edge.
    forward.set(0, 0, 1).applyQuaternion(card.rotation)
    card.velocity.addScaledVector(
      forward,
      card.velocity.dot(forward) * (fade(1.8) - 1)
    )
    // The hook rubs against the ring: card and clasp stop swinging apart.
    right.copy(card.spin).sub(clasp.spin)
    card.spin.addScaledVector(right, (fade(0.55) - 1) * 0.5)
  }

  /**
   * Measured from frame to frame: the solver leaves a buzz far below a pixel
   * that instant velocities would mistake for movement.
   */
  private trackRest(seconds: number) {
    const { card, clasp, seen } = this
    const turned =
      2 * Math.acos(Math.min(1, Math.abs(seen.turn.dot(card.rotation))))
    const moved = Math.max(
      seen.card.distanceTo(card.position),
      seen.clasp.distanceTo(clasp.position),
      turned
    )
    seen.card.copy(card.position)
    seen.clasp.copy(clasp.position)
    seen.turn.copy(card.rotation)

    const moving =
      this.entrance > 0 || this.grabbed || moved > REST_SPEED * seconds
    this.quietFor = moving ? 0 : this.quietFor + seconds
  }
}
