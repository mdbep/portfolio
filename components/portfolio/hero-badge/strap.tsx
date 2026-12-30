"use client"

import { useFrame } from "@react-three/fiber"
import { useEffect, useMemo, useRef } from "react"
import * as THREE from "three"

import { CLASP_STRAP_Y, STRAP } from "./dimensions"
import type { BadgeSimulation } from "./simulation"
import { STRAP_TILE, type BadgeTextures } from "./textures"

const ROWS = 56
/** Corners of the webbing's section; each side keeps its own normals. */
const RING = [
  { side: -1, face: 1, normal: "face" },
  { side: 1, face: 1, normal: "face" },
  { side: 1, face: 1, normal: "side" },
  { side: 1, face: -1, normal: "side" },
  { side: 1, face: -1, normal: "face" },
  { side: -1, face: -1, normal: "face" },
  { side: -1, face: -1, normal: "side" },
  { side: -1, face: 1, normal: "side" },
] as const

const WORLD_RIGHT = new THREE.Vector3(1, 0, 0)

function createStrapGeometry(): THREE.BufferGeometry {
  const vertices = (ROWS + 1) * RING.length
  const geometry = new THREE.BufferGeometry()
  for (const [name, size] of [
    ["position", 3],
    ["normal", 3],
    ["uv", 2],
  ] as const) {
    const attribute = new THREE.BufferAttribute(
      new Float32Array(vertices * size),
      size
    )
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
  }

  const index: number[] = []
  for (let row = 0; row < ROWS; row++) {
    for (let edge = 0; edge < RING.length; edge += 2) {
      const a = row * RING.length + edge
      const b = a + 1
      const c = a + RING.length
      const d = c + 1
      index.push(a, c, b, b, c, d)
    }
  }
  geometry.setIndex(index)
  return geometry
}

type StrapProps = {
  simulation: BadgeSimulation
  textures: BadgeTextures
}

export function Strap({ simulation, textures }: StrapProps) {
  const mesh = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => createStrapGeometry(), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  const work = useMemo(
    () => ({
      curve: new THREE.CatmullRomCurve3(
        Array.from(
          { length: simulation.strap.length + 1 },
          () => new THREE.Vector3()
        ),
        false,
        "centripetal"
      ),
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      width: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      claspRight: new THREE.Vector3(),
    }),
    [simulation]
  )

  useFrame(() => {
    const target = mesh.current?.geometry
    if (!target) return
    const { curve, point, tangent, width, normal, claspRight } = work
    const { strap, clasp } = simulation

    strap.forEach((body, index) => curve.points[index]?.copy(body.position))
    curve.points[strap.length]
      ?.set(0, CLASP_STRAP_Y, 0)
      .applyQuaternion(clasp.rotation)
      .add(clasp.position)
    claspRight.copy(WORLD_RIGHT).applyQuaternion(clasp.rotation)

    const positions = target.getAttribute("position")
    const normals = target.getAttribute("normal")
    const uvs = target.getAttribute("uv")
    const length = simulation.strapLength
    let vertex = 0

    for (let row = 0; row <= ROWS; row++) {
      const t = row / ROWS
      curve.getPoint(t, point)
      curve.getTangent(t, tangent)
      // The strap leaves the reel flat and twists only near the clasp.
      width.lerpVectors(WORLD_RIGHT, claspRight, t * t)
      width.addScaledVector(tangent, -width.dot(tangent)).normalize()
      normal.crossVectors(tangent, width)

      const v = ((1 - t) * length) / STRAP_TILE
      for (const corner of RING) {
        const across = (corner.side * STRAP.width) / 2
        const out = (corner.face * STRAP.thickness) / 2
        positions.setXYZ(
          vertex,
          point.x + width.x * across + normal.x * out,
          point.y + width.y * across + normal.y * out,
          point.z + width.z * across + normal.z * out
        )
        const axis = corner.normal === "face" ? normal : width
        const sign = corner.normal === "face" ? corner.face : corner.side
        normals.setXYZ(vertex, axis.x * sign, axis.y * sign, axis.z * sign)
        uvs.setXY(
          vertex,
          corner.normal === "side"
            ? 0.02
            : 0.5 + (corner.side * corner.face) / 2,
          v
        )
        vertex++
      }
    }
    positions.needsUpdate = true
    normals.needsUpdate = true
    uvs.needsUpdate = true
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      frustumCulled={false}
      castShadow
      receiveShadow
    >
      <meshPhysicalMaterial
        map={textures.strap}
        bumpMap={textures.weave}
        bumpScale={0.6}
        roughness={0.82}
        sheen={0.4}
        sheenRoughness={0.6}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}
