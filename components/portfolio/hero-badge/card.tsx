"use client"

import { useEffect, useMemo } from "react"
import * as THREE from "three"

import { CardRing } from "./clasp"
import { CARD, FOIL, SLOT, SLOT_CENTER_Y } from "./dimensions"
import type { BadgeTextures } from "./textures"

function roundedRect<T extends THREE.Path>(
  path: T,
  width: number,
  height: number,
  radius: number,
  centerY = 0
): T {
  const x = width / 2
  const top = centerY + height / 2
  const bottom = centerY - height / 2
  path.moveTo(-x + radius, bottom)
  path.lineTo(x - radius, bottom)
  path.absarc(x - radius, bottom + radius, radius, -Math.PI / 2, 0, false)
  path.lineTo(x, top - radius)
  path.absarc(x - radius, top - radius, radius, 0, Math.PI / 2, false)
  path.lineTo(-x + radius, top)
  path.absarc(-x + radius, top - radius, radius, Math.PI / 2, Math.PI, false)
  path.lineTo(-x, bottom + radius)
  path.absarc(
    -x + radius,
    bottom + radius,
    radius,
    Math.PI,
    Math.PI * 1.5,
    false
  )
  return path
}

const BACK = 0
const EDGE = 1
const FRONT = 2

/** Rounded card with a real slot. Material slots: back, edge and front. */
function createCardGeometry(): THREE.ExtrudeGeometry {
  const { width, height, thickness, bevel, radius } = CARD
  const shape = roundedRect(new THREE.Shape(), width, height, radius)
  shape.holes.push(
    roundedRect(
      new THREE.Path(),
      SLOT.width,
      SLOT.height,
      SLOT.height / 2 - 1e-4,
      SLOT_CENTER_Y
    )
  )
  const depth = thickness - bevel * 2
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 20,
  })
  geometry.translate(0, 0, -depth / 2)

  // Three.js puts both faces in one group: first the back, then the front.
  const [lids, sides] = geometry.groups
  if (lids && sides) {
    const half = lids.count / 2
    geometry.clearGroups()
    geometry.addGroup(lids.start, half, BACK)
    geometry.addGroup(lids.start + half, half, FRONT)
    geometry.addGroup(sides.start, sides.count, EDGE)
  }

  const position = geometry.getAttribute("position")
  const uv = geometry.getAttribute("uv")
  const frontStart = lids ? lids.start + lids.count / 2 : 0
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / width
    uv.setXY(
      i,
      i < frontStart ? 0.5 - x : 0.5 + x,
      position.getY(i) / height + 0.5
    )
  }
  return geometry
}

export function Card({ textures }: { textures: BadgeTextures }) {
  const geometry = useMemo(() => createCardGeometry(), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <>
      <mesh geometry={geometry} castShadow receiveShadow>
        <CardFace slot={BACK} map={textures.back} />
        <meshPhysicalMaterial
          attach={`material-${EDGE}`}
          color="#2a2a2a"
          roughness={0.35}
          clearcoat={0.6}
          clearcoatRoughness={0.25}
        />
        <CardFace slot={FRONT} map={textures.front} />
      </mesh>
      <mesh position={[FOIL.x, FOIL.y, CARD.thickness / 2 + 0.002]}>
        <planeGeometry args={[FOIL.size, FOIL.size]} />
        <meshPhysicalMaterial
          map={textures.foil}
          metalness={1}
          roughness={0.24}
          iridescence={1}
          iridescenceIOR={1.5}
          iridescenceThicknessMap={textures.film}
          iridescenceThicknessRange={[180, 620]}
        />
      </mesh>
      <CardRing />
    </>
  )
}

function CardFace({ slot, map }: { slot: number; map: THREE.Texture }) {
  return (
    <meshPhysicalMaterial
      attach={`material-${slot}`}
      map={map}
      roughness={0.5}
      clearcoat={0.5}
      clearcoatRoughness={0.22}
      envMapIntensity={0.55}
    />
  )
}
