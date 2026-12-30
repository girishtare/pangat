---
name: "Pangat — Celebrations & Shared Ledger"
description: "Warm editorial event management and group expense-splitting design system pairing botanical emerald, saffron gold, and tactile rounded surfaces."
---

## Overview

Pangat is a social events and group expense-splitting platform built for Indian weddings, milestone birthdays, house parties, and college reunions. The interface pairs warm editorial celebration energy with crisp financial clarity so hosts and guests can coordinate itineraries, track RSVPs, split bills, and settle up in seconds.

The visual language blends **Warm Minimalism** with **Tonal Layering**: soft ivory surfaces, deep botanical emerald primary actions, saffron gold celebratory highlights, and generous `20px` rounded cards that feel inviting rather than spreadsheet-like.

## Colors

The palette anchors on **Botanical Emerald** (`#005230` / `#146C43`) for primary actions and positive "owed to you" balances, paired with **Saffron Gold** (`#895100` / `#E08E26`) for celebratory highlights and pending reminders, and **Warm Crimson** (`#BA1A1A`) reserved strictly for "you owe" balances and destructive actions.

- **Primary (Botanical Emerald):** Primary CTAs, active navigation states, and positive net balances.
- **Secondary (Saffron Gold):** Event category tags, milestone highlights, and gentle settle-up nudges.
- **Tertiary (Sindoor Rose):** Secondary celebration accents such as wedding function badges.
- **Surfaces:** Layered soft ivory (`#F8FAF8` to `#FFFFFF`) in light mode so financial tables and event cards separate without heavy borders.

```yaml
colors:
  accent: "#E08E26"
  success: "#146C43"
  warning: "#CD7F14"
  light:
    primary: "#005230"
    on-primary: "#FFFFFF"
    primary-container: "#146C43"
    on-primary-container: "#98EAB7"
    secondary: "#895100"
    on-secondary: "#FFFFFF"
    secondary-container: "#FDA63D"
    on-secondary-container: "#6B3F00"
    tertiary: "#782E35"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#96454B"
    on-tertiary-container: "#FFCCCD"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F8FAF8"
    on-background: "#191C1B"
    surface: "#F8FAF8"
    surface-dim: "#D8DAD9"
    surface-bright: "#F8FAF8"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F4F2"
    surface-container: "#ECEEEC"
    surface-container-high: "#E6E9E7"
    surface-container-highest: "#E1E3E1"
    on-surface: "#191C1B"
    surface-variant: "#DBE5DB"
    on-surface-variant: "#3F4941"
    outline: "#6F7A71"
    outline-variant: "#BFC9BF"
    inverse-surface: "#2E3130"
    inverse-on-surface: "#EFF1EF"
    inverse-primary: "#86D8A5"
  dark:
    primary: "#86D8A5"
    on-primary: "#00391F"
    primary-container: "#146C43"
    on-primary-container: "#98EAB7"
    secondary: "#FFB86C"
    on-secondary: "#492900"
    secondary-container: "#CD7F14"
    on-secondary-container: "#2C1700"
    tertiary: "#FFB3B5"
    on-tertiary: "#5B1820"
    tertiary-container: "#96454B"
    on-tertiary-container: "#FFCCCD"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#111413"
    on-background: "#E1E3E1"
    surface: "#111413"
    surface-dim: "#111413"
    surface-bright: "#363A39"
    surface-container-lowest: "#0B0F0E"
    surface-container-low: "#191C1B"
    surface-container: "#1D201F"
    surface-container-high: "#272B2A"
    surface-container-highest: "#323534"
    on-surface: "#E1E3E1"
    surface-variant: "#3F4941"
    on-surface-variant: "#BFC9BF"
    outline: "#89938A"
    outline-variant: "#3F4941"
    inverse-surface: "#E1E3E1"
    inverse-on-surface: "#2E3130"
    inverse-primary: "#146C43"
```

## Typography

Pangat pairs **Fraunces** for warm, celebratory event titles and net balance displays with **DM Sans** for crisp, legible UI controls and **IBM Plex Mono** for tabular currency amounts and split calculations.

- Always apply `tabular-nums` on currency amounts, percentages, and timestamps.
- Use `-mobile` tokens on mobile viewports (`390px`) for all display and large headline levels.

```yaml
typography:
  display-lg:
    fontFamily: "Fraunces"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 30px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Fraunces"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Fraunces"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Fraunces"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Fraunces"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-lg:
    fontFamily: "DM Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "IBM Plex Mono"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  mono-md:
    fontFamily: "IBM Plex Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop (`1280px`) uses a persistent left navigation rail (`240px`) paired with a comfortable max-width main workspace (`1120px`), 24px gutters, and a 2-column split for event overview and live expense ledger. Mobile (`390px`) collapses to a single-column feed with `16px` horizontal page padding, `16px` vertical card gaps, and a fixed bottom tab bar with a prominent quick-add action.

Spacing follows a strict `4px` base unit (`8px`, `12px`, `16px`, `20px`, `24px`, `32px`), keeping internal card padding (`20px–24px`) distinct from page section gaps (`32px–40px`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Pangat uses **Tonal Layering** without heavy drop shadows or harsh borders. Base canvases sit on `surface` (`#F8FAF8`), grouped list containers on `surface-container-low` (`#F2F4F2`), and primary interactive cards on `surface-container-lowest` (`#FFFFFF`) with subtle `1px` `outline-variant` hairlines only where needed to separate adjacent rows. Floating action buttons and modal sheets use a soft ambient shadow tinted with neutral ink at low opacity.

## Shapes

Tactile, approachable rounding defines the brand: primary cards use `20px` (`rounded-xl`), inputs, buttons, and inner tiles use `12px` (`rounded-md`), and status badges, filter chips, and avatars use `9999px` (`rounded-full`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel crisp and reassuring. Button presses and filter chip toggles respond within `120ms`, while bottom sheets, settle-up confirmations, and modal panels enter over `240ms` with a smooth deceleration curve. Nothing loops or bounces.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Warm, clear, and neighborly—like a thoughtful host who keeps money talk effortless and drama-free ("Meera settled ₹2,400 via UPI", "You're all square for Haldi"). Avoid robotic banking jargon or pushy collection language.
- **Capitalisation:** Sentence case for headings, labels, and buttons ("Add expense", "Settle up via UPI", "Simplified debts").
- **Terminology:** Use *Celebration* or *Event* for gatherings, *Split* for shared bills, and *Settle up* for repayments.
- **Numbers & currency:** Format Indian Rupees (`₹12,450`) and USD (`$180.00`) consistently with `tabular-nums`, and show relative dates ("2h ago", "Dec 28") on activity items.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
