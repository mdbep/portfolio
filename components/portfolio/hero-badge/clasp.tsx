"use client"

import { useEffect, useMemo, type RefObject } from "react"
import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"

import { CRIMP, HOOK, HOOK_TOP_Y, RING, RING_CENTER_Y } from "./dimensions"

function useDisposable<T extends Record<string, THREE.BufferGeometry>>(
  create: () => T
): T {
  const geometries = useMemo(() => create(), [create])
  useEffect(
    () => () => {
      for (const geometry of Object.values(geometries)) geometry.dispose()
    },
    [geometries]
  )
  return geometries
}

function PolishedMetal() {
  return <meshStandardMaterial color="#d6d6d6" metalness={1} roughness={0.2} />
}

function BrushedMetal() {
  return <meshStandardMaterial color="#c2c2c2" metalness={1} roughness={0.36} />
}

/** Teardrop outline of the snap hook, seen from the front. */
function hookPath(from = 0, to = 1): THREE.Curve<THREE.Vector3> {
  const { height, halfWidth: w } = HOOK
  const loop = new THREE.CatmullRomCurve3(
    [
      [0, 0],
      [w * 0.62, -height * 0.2],
      [w, -height * 0.55],
      [w * 0.7, -height * 0.88],
      [0, -height],
      [-w * 0.7, -height * 0.88],
      [-w, -height * 0.55],
      [-w * 0.62, -height * 0.2],
    ].map(([x = 0, y = 0]) => new THREE.Vector3(x, y, 0)),
    true,
    "catmullrom",
    0.5
  )
  if (from === 0 && to === 1) return loop
  const steps = 16
  return new THREE.CatmullRomCurve3(
    Array.from({ length: steps + 1 }, (_, index) =>
      loop.getPoint(from + ((to - from) * index) / steps)
    )
  )
}

/** Stretch of the hook that opens, thicker than the rest. */
const GATE = { from: 0.09, to: 0.34 } as const
const GATE_ENDS = [
  hookPath().getPoint(GATE.from),
  hookPath().getPoint(GATE.to),
] as const

function createClaspGeometries() {
  return {
    crimp: new RoundedBoxGeometry(
      CRIMP.width,
      CRIMP.height,
      CRIMP.depth,
      8,
      0.046
    ),
    mark: new RoundedBoxGeometry(0.052, 0.052, 0.02, 2, 0.004),
    collar: new THREE.CylinderGeometry(0.062, 0.05, 0.05, 32),
    pin: new THREE.CylinderGeometry(0.026, 0.026, 0.09, 24),
    bead: new THREE.SphereGeometry(0.046, 32, 20),
    hook: new THREE.TubeGeometry(hookPath(), 96, HOOK.tube, 16, true),
    gate: new THREE.TubeGeometry(
      hookPath(GATE.from, GATE.to),
      32,
      HOOK.tube * 1.28,
      16,
      false
    ),
    hinge: new THREE.SphereGeometry(HOOK.tube * 1.28, 20, 14),
    thumb: new THREE.CapsuleGeometry(0.014, 0.03, 6, 12),
  }
}

/** Crimp, swivel and snap hook. `swivelRef` turns with the card. */
export function Clasp({
  swivelRef,
}: {
  swivelRef: RefObject<THREE.Group | null>
}) {
  const parts = useDisposable(createClaspGeometries)

  return (
    <>
      <mesh geometry={parts.crimp} castShadow receiveShadow>
        <BrushedMetal />
      </mesh>
      {[1, -1].map((side) => (
        <mesh
          key={side}
          geometry={parts.mark}
          position={[0, 0, side * (CRIMP.depth / 2 - 0.006)]}
        >
          <meshStandardMaterial color="#141414" roughness={0.5} />
        </mesh>
      ))}
      <mesh
        geometry={parts.collar}
        position={[0, -CRIMP.height / 2 - 0.02, 0]}
        castShadow
      >
        <PolishedMetal />
      </mesh>
      <group ref={swivelRef}>
        <mesh geometry={parts.pin} position={[0, HOOK_TOP_Y + 0.045, 0]}>
          <BrushedMetal />
        </mesh>
        <mesh
          geometry={parts.bead}
          position={[0, HOOK_TOP_Y + 0.008, 0]}
          castShadow
        >
          <PolishedMetal />
        </mesh>
        <group position={[0, HOOK_TOP_Y, 0]}>
          <mesh geometry={parts.hook} castShadow receiveShadow>
            <PolishedMetal />
          </mesh>
          <mesh geometry={parts.gate} castShadow>
            <BrushedMetal />
          </mesh>
          {GATE_ENDS.map((end) => (
            <mesh key={end.y} geometry={parts.hinge} position={end} castShadow>
              <BrushedMetal />
            </mesh>
          ))}
          <mesh
            geometry={parts.thumb}
            position={[HOOK.halfWidth + 0.026, -HOOK.height * 0.42, 0]}
            rotation={[0, 0, Math.PI / 2 - 0.25]}
            castShadow
          >
            <PolishedMetal />
          </mesh>
        </group>
      </group>
    </>
  )
}

function createRingGeometry() {
  return { ring: new THREE.TorusGeometry(RING.radius, RING.tube, 20, 72) }
}

/** Split ring threaded through the card's slot and held by the hook. */
export function CardRing() {
  const { ring } = useDisposable(createRingGeometry)

  return (
    <mesh
      geometry={ring}
      position={[0, RING_CENTER_Y, 0]}
      rotation={[0, Math.PI / 2 - RING.yaw, 0]}
      castShadow
      receiveShadow
    >
      <PolishedMetal />
    </mesh>
  )
}
