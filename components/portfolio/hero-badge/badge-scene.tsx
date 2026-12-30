"use client"

import {
  createRoot,
  extend,
  type RootState,
  type Size,
} from "@react-three/fiber"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react"
import * as THREE from "three"

import { cn } from "@/lib/utils"

import { BadgeRig } from "./badge-rig"
import { CARD } from "./dimensions"
import { BadgeSimulation, GRAB_LIFT } from "./simulation"
import { useBadgeTextures, type BadgeContent } from "./textures"
import {
  FIELD_OF_VIEW,
  keepInSight,
  measureView,
  pointAtDepth,
  pointOnCard,
  type BadgeView,
} from "./view"

const DRAG_THRESHOLD = 6
const LEAN_RANGE = 460
const LEAN_YAW = 0.42
const LEAN_PITCH = 0.16

type BadgeSceneProps = {
  content: BadgeContent
  dark: boolean
  label: string
  /** Element whose height sets the scale and whose center holds the badge. */
  frameRef: RefObject<HTMLDivElement | null>
  /** Called when the browser cannot draw in 3D. Must be stable. */
  onUnsupported: () => void
  className?: string
}

// Only what the scene and its studio light use, so the rest of three.js is
// left out of the bundle.
extend({
  AmbientLight: THREE.AmbientLight,
  Color: THREE.Color,
  CubeCamera: THREE.CubeCamera,
  DirectionalLight: THREE.DirectionalLight,
  Group: THREE.Group,
  Mesh: THREE.Mesh,
  MeshBasicMaterial: THREE.MeshBasicMaterial,
  MeshPhysicalMaterial: THREE.MeshPhysicalMaterial,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  PlaneGeometry: THREE.PlaneGeometry,
})

type Press = { pointerId: number; x: number; y: number; moved: boolean }

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function BadgeScene({
  content,
  dark,
  label,
  frameRef,
  onUnsupported,
  className,
}: BadgeSceneProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gripRef = useRef<HTMLButtonElement>(null)
  const viewRef = useRef<BadgeView | null>(null)
  const storeRef = useRef<RootState | null>(null)
  const visibleRef = useRef(false)
  const pressRef = useRef<Press | null>(null)

  const [size, setSize] = useState<Size | null>(null)
  const [simulation] = useState(
    () => new BadgeSimulation({ top: 2.5, still: prefersReducedMotion() })
  )
  const textures = useBadgeTextures(content, dark)

  const run = useCallback((mode: "always" | "demand") => {
    const state = storeRef.current
    const next = visibleRef.current ? mode : "never"
    if (!state || state.get().frameloop === next) return
    state.setFrameloop(next)
    if (next !== "never") state.invalidate()
  }, [])
  const rest = useCallback(() => run("demand"), [run])
  const wake = useCallback(() => {
    simulation.wake()
    run("always")
  }, [run, simulation])

  // Not a layout effect: `frameRef` belongs to the parent, and when both mount
  // together it is only attached after this component's layout effects.
  useEffect(() => {
    const stage = stageRef.current
    const frame = frameRef.current
    if (!stage || !frame) return

    const measure = () => {
      const view = measureView(stage, frame)
      if (!view) return
      viewRef.current = view
      simulation.setTop(view.top)
      setSize({ width: view.width, height: view.height, top: 0, left: 0 })
      const grip = gripRef.current
      if (!grip) return
      grip.style.width = `${CARD.width * view.pixelsPerUnit}px`
      grip.style.height = `${CARD.height * view.pixelsPerUnit}px`
      wake()
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [frameRef, simulation, wake])

  // Nothing is simulated or drawn while the badge is out of sight.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const observer = new IntersectionObserver(([entry]) => {
      visibleRef.current = entry?.isIntersecting ?? false
      wake()
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [wake])

  useEffect(() => {
    if (prefersReducedMotion()) return
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return

    const lean = (event: PointerEvent) => {
      const stage = stageRef.current
      const view = viewRef.current
      if (!stage || !view || !visibleRef.current) return
      const rect = stage.getBoundingClientRect()
      const { card } = simulation
      const x =
        rect.left +
        view.width / 2 +
        (card.position.x - view.centerX) * view.pixelsPerUnit
      const y =
        rect.top +
        view.height / 2 -
        (card.position.y - view.centerY) * view.pixelsPerUnit
      const reach = (offset: number) =>
        Math.max(-1, Math.min(1, offset / LEAN_RANGE))
      simulation.lean(
        reach(event.clientX - x) * LEAN_YAW,
        reach(event.clientY - y) * LEAN_PITCH
      )
      run("always")
    }
    const straighten = () => {
      simulation.lean(0, 0)
      run("always")
    }

    window.addEventListener("pointermove", lean, { passive: true })
    document.documentElement.addEventListener("pointerleave", straighten)
    return () => {
      window.removeEventListener("pointermove", lean)
      document.documentElement.removeEventListener("pointerleave", straighten)
    }
  }, [run, simulation])

  const stagePoint = (event: ReactPointerEvent) => {
    const rect = stageRef.current?.getBoundingClientRect()
    return {
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const view = viewRef.current
    if (!view || event.button !== 0 || simulation.isGrabbed) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const { x, y } = stagePoint(event)
    pressRef.current = { pointerId: event.pointerId, x, y, moved: false }
    simulation.grab(
      pointOnCard(view, x, y, simulation.card, new THREE.Vector3())
    )
    run("always")
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const view = viewRef.current
    const press = pressRef.current
    if (!view || !simulation.isGrabbed) return
    if (press?.pointerId !== event.pointerId) return
    const { x, y } = stagePoint(event)
    if (Math.hypot(x - press.x, y - press.y) > DRAG_THRESHOLD)
      press.moved = true
    const point = pointAtDepth(view, x, y, GRAB_LIFT, new THREE.Vector3())
    simulation.drag(keepInSight(view, point.x), point.y)
    run("always")
  }

  const handleRelease = (event: ReactPointerEvent) => {
    if (pressRef.current?.pointerId !== event.pointerId) return
    simulation.release()
    run("always")
  }

  const handleClick = (event: ReactMouseEvent) => {
    const dragged = pressRef.current?.moved ?? false
    pressRef.current = null
    // Keyboard clicks carry no detail and never follow a drag.
    if (dragged && event.detail > 0) return
    simulation.flip()
    run("always")
  }

  return (
    <div
      ref={stageRef}
      className={cn(
        "pointer-events-none absolute transition-opacity duration-500",
        textures ? "opacity-100" : "opacity-0",
        className
      )}
    >
      <BadgeCanvas
        canvasRef={canvasRef}
        size={size}
        storeRef={storeRef}
        onUnsupported={onUnsupported}
      >
        {textures ? (
          <BadgeRig
            simulation={simulation}
            textures={textures}
            viewRef={viewRef}
            gripRef={gripRef}
            dark={dark}
            onRest={rest}
          />
        ) : null}
      </BadgeCanvas>
      <button
        ref={gripRef}
        type="button"
        aria-label={label}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onLostPointerCapture={handleRelease}
        onClick={handleClick}
        className="pointer-events-auto absolute top-0 left-0 cursor-grab touch-pan-y rounded-2xl outline-offset-4 outline-ring select-none focus-visible:outline-2 active:cursor-grabbing"
      />
    </div>
  )
}

type BadgeCanvasProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  storeRef: RefObject<RootState | null>
  size: Size | null
  onUnsupported: () => void
  children: React.ReactNode
}

type BadgeRoot = ReturnType<typeof createRoot<HTMLCanvasElement>>

/**
 * A React Three Fiber root that survives React's double mount in development:
 * unmounting waits a moment, and is called off if the canvas comes back.
 */
function BadgeCanvas({
  canvasRef,
  storeRef,
  size,
  onUnsupported,
  children,
}: BadgeCanvasProps) {
  const rootRef = useRef<BadgeRoot | null>(null)
  const unmountTimer = useRef<number | null>(null)

  useEffect(() => {
    if (unmountTimer.current !== null) {
      window.clearTimeout(unmountTimer.current)
      unmountTimer.current = null
    }
    return () => {
      unmountTimer.current = window.setTimeout(() => {
        rootRef.current?.unmount()
        rootRef.current = null
        storeRef.current = null
        unmountTimer.current = null
      }, 500)
    }
  }, [storeRef])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size) return
    let cancelled = false

    if (!rootRef.current) {
      rootRef.current = createRoot(canvas)
    }
    void rootRef.current
      .configure({
        camera: { fov: FIELD_OF_VIEW, near: 0.5, far: 40 },
        dpr: [1, 2],
        gl: {
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        },
        shadows: "percentage",
        size,
        frameloop: storeRef.current?.get().frameloop ?? "always",
        onCreated: (state) => {
          state.gl.toneMapping = THREE.NeutralToneMapping
          storeRef.current = state
        },
      })
      .then((root) => {
        if (!cancelled) root.render(children)
      })
      .catch(() => {
        if (!cancelled) onUnsupported()
      })

    return () => {
      cancelled = true
    }
  }, [canvasRef, children, onUnsupported, size, storeRef])

  return <canvas ref={canvasRef} aria-hidden className="block size-full" />
}
