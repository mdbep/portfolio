"use client"

import { Environment, Lightformer } from "@react-three/drei"
import { useFrame } from "@react-three/fiber"
import { useRef, type RefObject } from "react"
import * as THREE from "three"

import { Card } from "./card"
import { Clasp } from "./clasp"
import { CARD } from "./dimensions"
import type { BadgeSimulation } from "./simulation"
import { Strap } from "./strap"
import { SHADOW_INSET, type BadgeTextures } from "./textures"
import { projectCard, type BadgeView } from "./view"

const SHADOW_Z = -0.45
const SHADOW_SCALE = 1 / (1 - SHADOW_INSET * 2)

type BadgeRigProps = {
  simulation: BadgeSimulation
  textures: BadgeTextures
  viewRef: RefObject<BadgeView | null>
  gripRef: RefObject<HTMLElement | null>
  dark: boolean
  onRest: () => void
}

/** Steps the simulation and copies it onto the meshes, once per frame. */
export function BadgeRig({
  simulation,
  textures,
  viewRef,
  gripRef,
  dark,
  onRest,
}: BadgeRigProps) {
  const card = useRef<THREE.Group>(null)
  const clasp = useRef<THREE.Group>(null)
  const swivel = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)

  useFrame((state, seconds) => {
    const view = viewRef.current
    if (!view) return
    simulation.step(seconds)

    const { camera } = state
    camera.position.set(view.centerX, view.centerY, view.distance)
    camera.rotation.set(0, 0, 0)

    card.current?.position.copy(simulation.card.position)
    card.current?.quaternion.copy(simulation.card.rotation)
    clasp.current?.position.copy(simulation.clasp.position)
    clasp.current?.quaternion.copy(simulation.clasp.rotation)
    if (swivel.current) swivel.current.rotation.y = simulation.swivel
    if (shadow.current) placeShadow(shadow.current, simulation)
    if (gripRef.current)
      gripRef.current.style.transform = projectCard(view, simulation.card)

    if (simulation.isResting) onRest()
  }, -1)

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight
        position={[-2.4, 4.2, 6]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-2.6}
        shadow-camera-right={2.6}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={14}
        shadow-bias={-0.0004}
        shadow-normalBias={0.006}
        shadow-radius={3}
      />
      <group ref={card}>
        <Card textures={textures} />
      </group>
      <group ref={clasp}>
        <Clasp swivelRef={swivel} />
      </group>
      <Strap simulation={simulation} textures={textures} />
      <mesh ref={shadow} renderOrder={-1}>
        <planeGeometry />
        <meshBasicMaterial
          map={textures.shadow}
          transparent
          depthWrite={false}
          opacity={dark ? 0.7 : 0.26}
          toneMapped={false}
        />
      </mesh>
      <StudioLight />
    </>
  )
}

const forward = new THREE.Vector3()
const right = new THREE.Vector3()
const up = new THREE.Vector3()

/** Projects the card's silhouette onto the page behind it. */
function placeShadow(mesh: THREE.Mesh, { card }: BadgeSimulation) {
  right.set(1, 0, 0).applyQuaternion(card.rotation)
  up.set(0, 1, 0).applyQuaternion(card.rotation)
  forward.set(0, 0, 1).applyQuaternion(card.rotation)
  const depth = card.position.z - SHADOW_Z
  mesh.position.set(
    card.position.x + depth * 0.14,
    card.position.y - depth * 0.32,
    SHADOW_Z
  )
  mesh.rotation.z = Math.atan2(-up.x, up.y)
  mesh.scale.set(
    Math.max(0.12, Math.hypot(right.x, right.y)) * CARD.width * SHADOW_SCALE,
    Math.max(0.12, Math.hypot(up.x, up.y)) * CARD.height * SHADOW_SCALE,
    1
  )
}

/** Softboxes that only exist as reflections on metal and lacquer. */
const SOFTBOXES: ReadonlyArray<{
  position: [number, number, number]
  scale: [number, number, number]
  intensity: number
}> = [
  { position: [-5, 4, 4], scale: [4, 6, 1], intensity: 5 },
  { position: [6, 1, 3], scale: [2, 9, 1], intensity: 4 },
  { position: [0, 7, 1], scale: [9, 3, 1], intensity: 3 },
  { position: [1.5, -1, 8], scale: [1.2, 9, 1], intensity: 1.6 },
  { position: [0, -6, 3], scale: [8, 2, 1], intensity: 1.2 },
]

function StudioLight() {
  return (
    <Environment resolution={256} frames={1} background={false}>
      <color attach="background" args={["#4a4a4a"]} />
      {SOFTBOXES.map((box) => (
        <Lightformer
          key={box.position.join()}
          form="rect"
          position={box.position}
          scale={box.scale}
          intensity={box.intensity}
          target={[0, 0, 0]}
        />
      ))}
    </Environment>
  )
}
