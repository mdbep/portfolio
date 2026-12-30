"use client"

import { useTranslations } from "next-intl"
import { useTheme } from "next-themes"
import dynamic from "next/dynamic"
import Image from "next/image"
import { useCallback, useMemo, useRef, useState } from "react"

import { profile } from "@/lib/profile"

const BadgeScene = dynamic(
  () => import("./badge-scene").then((mod) => mod.BadgeScene),
  { ssr: false }
)

const site = "mdbep.dev"
const photoSrc = "/me.1.webp"

/** The owner's conference badge, hanging from the header. */
export function HeroBadge() {
  const frameRef = useRef<HTMLDivElement>(null)
  const [unsupported, setUnsupported] = useState(false)
  const showPhoto = useCallback(() => setUnsupported(true), [])
  const { resolvedTheme } = useTheme()
  const t = useTranslations("hero")
  const role = t("role")
  const sinceLabel = t("specs.since")
  const focusLabel = t("specs.focus")

  const content = useMemo(
    () => ({
      photoSrc,
      name: profile.shortName,
      role,
      meta: profile.location,
      site,
      since: profile.since,
      sinceLabel,
      focus: profile.focus,
      focusLabel,
    }),
    [role, sinceLabel, focusLabel]
  )

  return (
    <div ref={frameRef} className="relative h-115 w-full select-none sm:h-130">
      <span
        aria-hidden
        className="absolute -top-2 -left-2 inline-block size-2 bg-foreground"
      />
      <span
        aria-hidden
        className="absolute -right-2 -bottom-2 inline-block size-2 bg-foreground"
      />
      {unsupported ? (
        <Image
          src={photoSrc}
          alt={profile.shortName}
          fill
          sizes="(min-width: 64rem) 28rem, 100vw"
          className="object-cover grayscale"
        />
      ) : (
        <>
          <p
            aria-hidden
            className="absolute -bottom-2 left-0 font-mono text-[10px] tracking-widest text-muted-foreground uppercase"
          >
            {t("badge.hint")}
          </p>
          <BadgeScene
            content={content}
            dark={resolvedTheme === "dark"}
            label={t("badge.label", { name: profile.shortName })}
            frameRef={frameRef}
            onUnsupported={showPhoto}
            className="-inset-x-4 -top-10 -bottom-44 mask-[linear-gradient(to_bottom,transparent,black_3.5rem)] sm:-inset-x-8 sm:-bottom-52 lg:-top-16 lg:-right-[min(22rem,2rem+max(0px,50vw-36rem))] lg:-left-96 lg:mask-none"
          />
        </>
      )}
    </div>
  )
}
