# Hero Badge

Feature: the conference badge that hangs from the header next to the hero text, in 3D and with physics.
User outcome: visitors meet the owner through an object they can touch: drag it, throw it, pull it down, or turn it over to read the back.
Primary route or surface: `/en` and `/es`, inside the hero section (`components/portfolio/hero-badge/`).
Data/contracts: name, location, year, and focus list come from `lib/profile.ts`; role, labels, and the hint come from `messages/<locale>.json` at `hero.role`, `hero.specs`, and `hero.badge`; the photo is `/me.1.webp`. `dimensions.ts` holds every measurement shared by the meshes and the physics, so parts that touch are moved together. The QR code is a fixed matrix for `https://mdbep.dev`: regenerate it with a tool if the address changes, never by hand.
Physics: `simulation.ts` is plain math with no React or DOM. It solves the strap, the clasp, and the card in 3840 substeps per second, which keeps the joints closed and the strap from stretching. The strap hangs from a spring, a held card follows the hand with its face to the viewer, and a released card swings to rest facing the side last chosen.
States: the scene fades in once photo and fonts are ready; light theme uses a black strap and dark theme a white one; the hero keeps its layout while the scene loads; without WebGL the frame shows the plain photo; below `lg` the strap fades in at the top instead of leaving from the header.
Accessibility: a real button follows the card, so it can be focused and turned over with Enter or Space; vertical swipes on touch screens keep scrolling the page; with `prefers-reduced-motion` the badge starts still and does not lean toward the pointer.
Performance: nothing is simulated or drawn while the badge is at rest or out of view; only the three.js classes in use are registered.
Out of scope: opening links from the badge, device tilt, sound, and per-visitor content.
Acceptance checks: the ring passes through the card's slot and the hook at every angle; the card is never cut inside the window while dragged; the page has no horizontal scroll; the QR code decodes from a screenshot of the back; the scene stops drawing within about ten seconds of being released.
Verification: run `pnpm run typecheck`, `pnpm run lint`, and `pnpm run build`; check by hand in both themes, on desktop and at 375 px: entrance, drag, throw, pull down, click, keyboard, and scrolling over the card.
