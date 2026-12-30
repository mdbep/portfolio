"use client"

import { useEffect, useState } from "react"
import * as THREE from "three"

import { CARD, FOIL, SLOT, STRAP } from "./dimensions"

export type BadgeContent = {
  photoSrc: string
  name: string
  role: string
  meta: string
  site: string
  since: string
  sinceLabel: string
  focus: ReadonlyArray<string>
  focusLabel: string
}

export type BadgeTextures = {
  front: THREE.CanvasTexture
  back: THREE.CanvasTexture
  strap: THREE.CanvasTexture
  weave: THREE.CanvasTexture
  foil: THREE.CanvasTexture
  film: THREE.CanvasTexture
  shadow: THREE.CanvasTexture
}

/** Canvas pixels per world unit. */
const SCALE = 700
const WIDTH = CARD.width * SCALE
const HEIGHT = CARD.height * SCALE
const MARGIN = 92
const RIGHT = WIDTH - MARGIN
const INNER = WIDTH - MARGIN * 2
const PHOTO = { x: MARGIN, y: 214, width: INNER, height: 1120 }

/** World length of one repeat of the strap's print. */
export const STRAP_TILE = 1.24
const STRAP_SCALE = 512

/** `https://mdbep.dev` as a version 2 QR code, error correction M. */
const QR_MODULES = [
  "1111111000010101001111111",
  "1000001001010111001000001",
  "1011101011101100101011101",
  "1011101010011011101011101",
  "1011101011110000101011101",
  "1000001010011001101000001",
  "1111111010101010101111111",
  "0000000010110011100000000",
  "1011111001011001001111100",
  "1110110001110110100100010",
  "1111001000111111011101011",
  "0011000101001101101110001",
  "0110011000011011011010111",
  "1100100101000000100101010",
  "1001101100011001001111011",
  "1001000110010010100110001",
  "1001101010010000111110100",
  "0000000011001111100011000",
  "1111111000000110101010111",
  "1000001010101101100011011",
  "1011101010001011111110101",
  "1011101011100001011011111",
  "1011101010111001000001101",
  "1000001001110010111111001",
  "1111111011110000011111111",
] as const

type Fonts = { sans: string; mono: string }

function readFonts(): Fonts {
  const style = getComputedStyle(document.documentElement)
  const sans = style.getPropertyValue("--font-sans").trim()
  const mono = style.getPropertyValue("--font-mono").trim()
  return {
    sans: sans || "ui-sans-serif, system-ui, sans-serif",
    mono: mono || "ui-monospace, Menlo, monospace",
  }
}

async function loadFonts({ sans, mono }: Fonts): Promise<void> {
  await Promise.allSettled([
    document.fonts.load(`600 100px ${sans}`),
    document.fonts.load(`500 30px ${mono}`),
  ])
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new window.Image()
  image.src = src
  await image.decode()
  return image
}

export function useBadgeTextures(
  content: BadgeContent,
  dark: boolean
): BadgeTextures | null {
  const [textures, setTextures] = useState<BadgeTextures | null>(null)

  useEffect(() => {
    let cancelled = false
    let created: BadgeTextures | null = null

    async function build() {
      const fonts = readFonts()
      const [photo] = await Promise.all([
        loadImage(content.photoSrc).catch(() => null),
        loadFonts(fonts),
      ])
      if (cancelled) return

      created = {
        front: colorTexture(paintFront(content, photo, fonts)),
        back: colorTexture(paintBack(content, fonts)),
        strap: tiled(colorTexture(paintStrap(content.site, fonts, dark))),
        weave: tiled(new THREE.CanvasTexture(paintWeave())),
        foil: colorTexture(paintFoil(content.name, fonts)),
        film: new THREE.CanvasTexture(paintFilm()),
        shadow: new THREE.CanvasTexture(paintShadow()),
      }
      setTextures(created)
    }

    void build()

    return () => {
      cancelled = true
      if (!created) return
      for (const texture of Object.values(created)) texture.dispose()
    }
  }, [content, dark])

  return textures
}

function colorTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 16
  return texture
}

function tiled(texture: THREE.CanvasTexture): THREE.CanvasTexture {
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 16
  return texture
}

function createCanvas(
  width: number,
  height: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const ctx = canvas.getContext("2d", { willReadFrequently: false })
  if (!ctx) throw new Error("2D canvas is not available")
  return [canvas, ctx]
}

function white(alpha: number): string {
  return `rgba(255,255,255,${alpha})`
}

type TextStyle = {
  font: string
  color: string
  spacing?: number
  align?: CanvasTextAlign
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  { font, color, spacing = 0, align = "left" }: TextStyle
) {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = align
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`
  // Tracking is added after the last letter too; keep right edges flush.
  ctx.fillText(value, align === "right" ? x + spacing : x, y)
}

function dashedLine(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save()
  ctx.strokeStyle = white(0.34)
  ctx.lineWidth = 2
  ctx.setLineDash([10, 8])
  ctx.beginPath()
  ctx.moveTo(MARGIN, y)
  ctx.lineTo(RIGHT, y)
  ctx.stroke()
  ctx.restore()
}

function paintBase(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [canvas, ctx] = createCanvas(WIDTH, HEIGHT)
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  gradient.addColorStop(0, "#141414")
  gradient.addColorStop(1, "#0a0a0a")
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  ctx.fillStyle = white(0.055)
  for (let y = 28; y < HEIGHT; y += 28)
    for (let x = 28; x < WIDTH; x += 28) ctx.fillRect(x - 1.5, y - 1.5, 3, 3)

  // Printed outline that reinforces the punched slot.
  const width = SLOT.width * SCALE + 36
  const height = SLOT.height * SCALE + 36
  ctx.strokeStyle = white(0.22)
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.roundRect(
    (WIDTH - width) / 2,
    SLOT.inset * SCALE - height / 2,
    width,
    height,
    height / 2
  )
  ctx.stroke()
  return [canvas, ctx]
}

function paintHeader(
  ctx: CanvasRenderingContext2D,
  left: string,
  right: string,
  { mono }: Fonts
) {
  const style = { font: `500 36px ${mono}`, color: white(0.7), spacing: 1 }
  const y = SLOT.inset * SCALE + 12
  text(ctx, left, MARGIN, y, style)
  text(ctx, right, RIGHT, y, { ...style, align: "right" })
}

function paintFooter(
  ctx: CanvasRenderingContext2D,
  left: string,
  right: string,
  { mono }: Fonts
) {
  const style = { font: `500 38px ${mono}`, color: white(0.62), spacing: 1 }
  dashedLine(ctx, 1756)
  text(ctx, left, MARGIN, 1844, style)
  text(ctx, right, RIGHT, 1844, { ...style, align: "right" })
}

function paintFront(
  content: BadgeContent,
  photo: HTMLImageElement | null,
  fonts: Fonts
): HTMLCanvasElement {
  const [canvas, ctx] = paintBase()
  paintHeader(ctx, "24 / EDITION", "IN PERSON · 2026", fonts)

  ctx.fillStyle = "#1c1c1c"
  ctx.fillRect(PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height)
  if (photo) paintPhoto(ctx, photo)
  paintCornerMarks(ctx)

  text(ctx, "ATTENDEE", MARGIN, 1424, {
    font: `500 38px ${fonts.mono}`,
    color: white(0.6),
    spacing: 4,
  })
  text(ctx, content.name, MARGIN - 6, 1578, {
    font: `600 ${fitName(ctx, content.name, fonts)}px ${fonts.sans}`,
    color: "#ffffff",
    spacing: -4,
  })
  text(ctx, content.role.toUpperCase(), MARGIN, 1672, {
    font: `500 46px ${fonts.mono}`,
    color: white(0.86),
    spacing: 2,
  })
  paintFooter(ctx, content.meta.toUpperCase(), "■", fonts)
  return canvas
}

function fitName(
  ctx: CanvasRenderingContext2D,
  name: string,
  { sans }: Fonts
): number {
  const size = 158
  ctx.font = `600 ${size}px ${sans}`
  const available = INNER - (FOIL.size + 0.06) * SCALE
  return Math.min(size, (size * available) / ctx.measureText(name).width)
}

/** Draws the photo covering its frame, in high-contrast grayscale. */
function paintPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement) {
  const { x, y, width, height } = PHOTO
  const scale = Math.max(
    width / photo.naturalWidth,
    height / photo.naturalHeight
  )
  const sw = width / scale
  const sh = height / scale
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(
    photo,
    (photo.naturalWidth - sw) / 2,
    (photo.naturalHeight - sh) / 2,
    sw,
    sh,
    x,
    y,
    width,
    height
  )

  // By hand rather than with `ctx.filter`, which Safari does not support.
  const image = ctx.getImageData(x, y, width, height)
  const pixels = image.data
  for (let i = 0; i < pixels.length; i += 4) {
    const luma =
      (pixels[i] ?? 0) * 0.2126 +
      (pixels[i + 1] ?? 0) * 0.7152 +
      (pixels[i + 2] ?? 0) * 0.0722
    const value = (luma - 128) * 1.08 + 124
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value
  }
  ctx.putImageData(image, x, y)

  const shade = ctx.createLinearGradient(0, y + height * 0.7, 0, y + height)
  shade.addColorStop(0, "rgba(0,0,0,0)")
  shade.addColorStop(1, "rgba(0,0,0,0.45)")
  ctx.fillStyle = shade
  ctx.fillRect(x, y, width, height)
}

function paintCornerMarks(ctx: CanvasRenderingContext2D) {
  const { x, y, width, height } = PHOTO
  const arm = 54
  ctx.strokeStyle = white(0.9)
  ctx.lineWidth = 5
  ctx.beginPath()
  for (const [cx, sx] of [
    [x, 1],
    [x + width, -1],
  ] as const) {
    for (const [cy, sy] of [
      [y, 1],
      [y + height, -1],
    ] as const) {
      ctx.moveTo(cx + arm * sx, cy)
      ctx.lineTo(cx, cy)
      ctx.lineTo(cx, cy + arm * sy)
    }
  }
  ctx.stroke()
}

function paintBack(content: BadgeContent, fonts: Fonts): HTMLCanvasElement {
  const [canvas, ctx] = paintBase()
  const { mono, sans } = fonts
  paintHeader(
    ctx,
    "PORTFOLIO",
    `${content.sinceLabel} ${content.since}`.toUpperCase(),
    fonts
  )

  const panel = 560
  const quiet = 44
  const top = PHOTO.y
  ctx.fillStyle = "#f4f4f4"
  ctx.fillRect(MARGIN, top, panel, panel)
  const cell = (panel - quiet * 2) / QR_MODULES.length
  ctx.fillStyle = "#0a0a0a"
  QR_MODULES.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column++) {
      if (row[column] !== "1") continue
      ctx.fillRect(
        MARGIN + quiet + column * cell,
        top + quiet + rowIndex * cell,
        cell + 0.5,
        cell + 0.5
      )
    }
  })

  const [first = "", ...rest] = content.name.split(" ")
  const nameStyle = {
    font: `600 124px ${sans}`,
    color: "#ffffff",
    spacing: -3,
  }
  const column = MARGIN + panel + 56
  text(ctx, first, column - 5, top + 96, nameStyle)
  text(ctx, rest.join(" "), column - 5, top + 216, nameStyle)
  text(ctx, content.site.toUpperCase(), column, top + panel - 4, {
    font: `500 35px ${mono}`,
    color: white(0.8),
    spacing: 3,
  })

  let y = top + panel + 128
  text(ctx, content.focusLabel.toUpperCase(), MARGIN, y, {
    font: `500 28px ${mono}`,
    color: white(0.55),
    spacing: 4,
  })
  y += 40
  content.focus.slice(0, 7).forEach((item, index) => {
    dashedLine(ctx, y)
    const row = { font: `500 34px ${mono}`, spacing: 1 }
    text(ctx, String(index + 1).padStart(2, "0"), MARGIN, y + 63, {
      ...row,
      color: white(0.4),
    })
    text(ctx, item, MARGIN + 110, y + 63, { ...row, color: white(0.88) })
    y += 104
  })
  paintFooter(ctx, content.meta.toUpperCase(), "■", fonts)
  return canvas
}

function paintStrap(
  label: string,
  { mono }: Fonts,
  dark: boolean
): HTMLCanvasElement {
  const width = STRAP.width * STRAP_SCALE
  const height = STRAP_TILE * STRAP_SCALE
  const [canvas, ctx] = createCanvas(width, height)
  const base = dark ? "#e9e9e9" : "#111111"
  const ink = dark ? "#111111" : "#f2f2f2"
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  // Woven selvedge along both edges.
  ctx.globalAlpha = 0.16
  ctx.fillStyle = ink
  ctx.fillRect(9, 0, 3, height)
  ctx.fillRect(width - 12, 0, 3, height)
  ctx.globalAlpha = 1

  ctx.translate(width / 2, height)
  ctx.rotate(-Math.PI / 2)
  ctx.textBaseline = "middle"
  // Starts just above the crimp, so the first word is never covered.
  const start = 60
  const size = 62
  text(ctx, label.toUpperCase(), start, 4, {
    font: `600 ${size}px ${mono}`,
    color: ink,
    spacing: 4,
  })
  const end = start + ctx.measureText(label.toUpperCase()).width
  const mark = 26
  ctx.fillRect((end + height) / 2 - mark / 2, -mark / 2, mark, mark)
  return canvas
}

/** Height map of a plain weave: threads alternate over and under. */
function paintWeave(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(192, 640)
  const thread = 4
  for (let y = 0; y < canvas.height; y += thread) {
    for (let x = 0; x < canvas.width; x += thread) {
      const over = (x / thread + y / thread) % 2 === 0
      const level = over ? 190 : 80
      ctx.fillStyle = `rgb(${level},${level},${level})`
      ctx.fillRect(x, y, thread, thread)
    }
  }
  return canvas
}

/** Security seal: the owner's initials stamped on foil. */
function paintFoil(name: string, { sans }: Fonts): HTMLCanvasElement {
  const size = 256
  const [canvas, ctx] = createCanvas(size, size)
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = "#161616"
  ctx.lineWidth = 5
  ctx.strokeRect(16, 16, size - 32, size - 32)
  ctx.textBaseline = "middle"
  const initials = name
    .split(" ")
    .map((word) => word.charAt(0))
    .join("")
  text(ctx, initials, size / 2, size / 2 + 10, {
    font: `600 138px ${sans}`,
    color: "#161616",
    spacing: -4,
    align: "center",
  })
  return canvas
}

/** Thickness of the foil's film. Each thickness reflects its own color. */
function paintFilm(): HTMLCanvasElement {
  const size = 128
  const [canvas, ctx] = createCanvas(size, size)
  const gradient = ctx.createLinearGradient(0, 0, size, size)
  gradient.addColorStop(0, "#000000")
  gradient.addColorStop(1, "#ffffff")
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return canvas
}

/** Blurred silhouette of the card, used as its shadow on the page. */
function paintShadow(): HTMLCanvasElement {
  const size = 512
  const [canvas, ctx] = createCanvas(size, size)
  const inset = size * SHADOW_INSET
  // Drawn off-canvas: only its blurred shadow lands inside.
  ctx.shadowColor = "#000000"
  ctx.shadowBlur = inset * 0.9
  ctx.shadowOffsetX = size * 2
  ctx.fillStyle = "#000000"
  ctx.fillRect(inset - size * 2, inset, size - inset * 2, size - inset * 2)
  return canvas
}

/** Share of the shadow texture taken by the blur on each side. */
export const SHADOW_INSET = 0.16
