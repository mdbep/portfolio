/**
 * Badge measurements in world units (the card is 2 units wide). Physics, meshes
 * and textures all read from here, so the parts that touch keep touching.
 */

export const CARD = {
  width: 2,
  height: 2.8,
  thickness: 0.05,
  bevel: 0.012,
  radius: 0.11,
  /** Distance from the card's center to its resting place in the frame. */
  restY: -0.42,
} as const

/** Pill-shaped hole punched through the card, under its top edge. */
export const SLOT = { width: 0.5, height: 0.12, inset: 0.16 } as const
export const SLOT_CENTER_Y = CARD.height / 2 - SLOT.inset
const SLOT_TOP_Y = SLOT_CENTER_Y + SLOT.height / 2

/** Ring threaded through the slot. It rests against the slot's upper edge. */
export const RING = { radius: 0.125, tube: 0.021, yaw: 0.6 } as const
export const RING_CENTER_Y = SLOT_TOP_Y + RING.radius - RING.tube

/** Snap hook hanging from the strap's crimp. Its bottom curve holds the ring. */
export const HOOK = { height: 0.3, halfWidth: 0.105, tube: 0.026 } as const
export const CRIMP = { width: 0.46, height: 0.2, depth: 0.1 } as const
export const HOOK_TOP_Y = -0.2

/** Where hook and ring touch, seen from the card and from the clasp. */
export const CARD_JOINT_Y = RING_CENTER_Y + RING.radius - RING.tube - HOOK.tube
export const CLASP_JOINT_Y = HOOK_TOP_Y - HOOK.height
/** Strap end, hidden inside the crimp. */
export const CLASP_STRAP_Y = 0.05

export const STRAP = {
  width: 0.38,
  thickness: 0.028,
  /** Extra strap kept above the visible area, so it can be pulled down. */
  reserve: 1.3,
} as const

/** Security seal on the front, in card coordinates. */
export const FOIL = { size: 0.2, x: 0.768, y: -0.715 } as const

export const CLASP_REST_Y = CARD.restY + CARD_JOINT_Y - CLASP_JOINT_Y
