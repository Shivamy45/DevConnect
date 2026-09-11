# DevConnect Design System

> Version: 1.0
> Last Updated: July 2026

---

# 1. Philosophy

## Purpose

The DevConnect Design System establishes a consistent visual language and interaction model for the entire application. It acts as the single source of truth for designers and developers, ensuring every interface feels cohesive regardless of who builds it.

The primary goals are:

- Consistency
- Accessibility
- Scalability
- Maintainability
- Performance
- Developer Experience

Rather than designing every page independently, every screen should be assembled from reusable components built using this design system.

---

## Design Philosophy

DevConnect follows **Material Design principles** for hierarchy, typography, spacing, elevation, accessibility, and motion while maintaining its own unique visual identity.

The objective is **not** to replicate Material Design visually, but to adopt its proven design principles.

The visual direction of DevConnect can be described as:

- Modern
- Professional
- Minimal
- Developer-focused
- High contrast
- Dark-first
- Motion-driven
- Content-first

---

## Core Principles

### 1. Consistency

Every interaction should behave predictably.

Users should never have to relearn interface behavior on different pages.

---

### 2. Clarity

The interface should communicate information before decoration.

Visual effects should never reduce readability.

---

### 3. Reusability

Every UI element should become a reusable component.

Avoid page-specific implementations whenever possible.

---

### 4. Accessibility

Accessibility is a requirement rather than an enhancement.

Every component must satisfy accessibility standards before being considered complete.

---

### 5. Performance

Animations and effects should never negatively impact usability.

Visual quality should complement performance instead of competing with it.

---

# 2. Brand Identity

## Personality

DevConnect represents collaboration between developers.

The brand should feel:

- Modern
- Technical
- Professional
- Friendly
- Reliable
- Innovative

Avoid making the interface appear overly playful or futuristic.

---

## Visual Style

The interface emphasizes:

- Dark surfaces
- High-quality typography
- Spacious layouts
- Subtle animations
- Minimal gradients
- Soft elevation
- Clean geometry

Instead of attracting attention through excessive color, emphasis is created through spacing, typography, hierarchy, and motion.

---

# 3. Design Principles

## Dark-First Design

DevConnect is designed for dark mode first.

Every component should be designed for dark mode before considering light mode support.

Dark mode should not simply invert colors.

Instead, it should use carefully designed surfaces and luminance hierarchy.

---

## Surface Hierarchy

Visual depth is created through progressively lighter surfaces rather than stronger shadows.

```
Surface 0
Application Background

↓

Surface 1
Navigation

↓

Surface 2
Cards & Inputs

↓

Surface 3
Dropdowns & Menus

↓

Surface 4
Dialogs & Modals
```

Every new component must belong to one of these surface levels.

---

## Content Hierarchy

Every screen should naturally guide the user's attention using:

- Typography
- Spacing
- Color
- Motion

Never rely on color alone.

---

## Motion Philosophy

Motion should improve understanding.

Animations should:

- explain movement
- communicate state changes
- improve continuity

Animations should never exist solely for decoration.

---

## Component Philosophy

Every reusable component must:

- support all interaction states
- remain accessible
- be responsive
- support keyboard navigation
- support dark mode
- follow design tokens

---

# 4. Color System

## Philosophy

Color exists to communicate hierarchy, interaction, and feedback.

The majority of the interface should use neutral colors.

Brand colors should be reserved for interactive elements and key actions.

---

## Neutral Palette

| Token | Hex | Usage |
|--------|------|---------------------------|
| Background | `#121212` | Application background |
| Surface | `#1E1E1E` | Cards & Panels |
| Surface Elevated | `#252525` | Dropdowns |
| Surface Overlay | `#2D2D2D` | Dialogs |
| Border | `#444444` | Borders |
| Text Primary | `#E0E0E0` | Primary text |
| Text Secondary | `#B0B0B0` | Secondary text |
| Text Muted | `#808080` | Muted text |

---

## Brand Palette

| Token | Hex | Usage |
|--------|------|--------------------|
| Primary | `#8B5CF6` | Primary actions |
| Secondary | `#F97316` | Highlights |
| Accent | `#A855F7` | Accent elements |

---

## Semantic Colors

| Token | Hex | Usage |
|--------|------|----------------|
| Success | `#22C55E` | Success states |
| Warning | `#FACC15` | Warning |
| Error | `#EF4444` | Error |
| Info | `#3B82F6` | Informational |

---

## Color Usage Rules

### Primary

Used for:

- Primary Buttons
- Active Navigation
- Links
- Focus States
- Interactive Highlights

---

### Secondary

Used for:

- Badges
- Tags
- Highlights
- Statistics
- Callouts

---

### Success

Only for:

- Successful actions
- Valid states
- Positive indicators

---

### Warning

Only for:

- Warnings
- Pending states
- Attention-required information

---

### Error

Only for:

- Validation errors
- Destructive actions
- Critical alerts

---

## Text Colors

Never use pure white for normal text.

Preferred text colors:

Primary

`#E0E0E0`

Secondary

`#B0B0B0`

Muted

`#808080`

Disabled

`#666666`

---

## Color Rules

✔ Use brand colors sparingly.

✔ Let neutral surfaces dominate.

✔ Every colored element should have meaning.

✔ Maintain WCAG AA contrast.

✘ Do not color text unnecessarily.

✘ Do not use gradients for body content.

✘ Do not use more than two accent colors within a single component.

---

## Gradients

Gradients should be used only for branding.

Primary Gradient

```
Purple
↓

Orange
```

Allowed Usage

- Landing Hero
- Login Hero
- Register Hero
- Marketing Sections

Not Allowed

- Tables
- Forms
- Cards
- Dashboard Backgrounds
- Paragraph Text

---

## Color Token Philosophy

Components should never use raw hex values directly.

Instead, components should reference design tokens.

Example

```
background.surface

text.primary

border.default

brand.primary

semantic.success
```

This ensures future theme changes can be implemented without modifying individual components.

---

# 5. Typography

## Philosophy

Typography is the primary method of establishing hierarchy in DevConnect.

A well-designed interface should rely on typography and spacing before relying on color.

Typography should feel clean, readable, modern, and consistent across every page.

---

## Font Family

### Primary Font

Plus Jakarta Sans

### Fallback Stack

- Inter
- SF Pro Display
- Segoe UI
- Roboto
- Helvetica
- Arial
- sans-serif

---

## Typography Principles

- Use 16px as the root font size.
- Use semantic typography tokens instead of HTML tags.
- Avoid excessive font weights.
- Maintain consistent line heights.
- Avoid excessive letter spacing.
- Typography should establish hierarchy before color.

---

## Typography Scale

| Token | Size | Weight | Line Height | Letter Spacing |
|---------|---------|---------|---------|---------|
| Display | 56px | 600 | 1.08 | -0.03em |
| Heading XL | 48px | 600 | 1.10 | -0.025em |
| Heading L | 36px | 600 | 1.15 | -0.02em |
| Heading M | 24px | 600 | 1.25 | -0.01em |
| Heading S | 20px | 600 | 1.30 | -0.01em |
| Body Large | 18px | 400 | 1.50 | 0 |
| Body | 16px | 400 | 1.50 | 0 |
| Body Small | 14px | 400 | 1.45 | 0.01em |
| Label | 14px | 500 | 1.40 | 0 |
| Caption | 13px | 500 | 1.40 | 0.01em |

---

## Typography Rules

### Do

- Prefer sentence case.
- Use bold only for emphasis.
- Keep paragraphs short.
- Align text to the left.

### Don't

- Center large blocks of text.
- Use more than three typography levels inside one component.
- Mix multiple font families.
- Use all caps except badges or labels.

---

# 6. Layout System

## Philosophy

Every page should follow a predictable layout structure.

Layouts should prioritize readability over filling available space.

White space is considered an intentional design element.

---

## Content Width

| Token | Value |
|---------|---------|
| Maximum Content Width | 1280px |
| Wide Layout | 1440px |

---

## Page Padding

| Device | Padding |
|---------|---------|
| Mobile | 16px |
| Tablet | 24px |
| Desktop | 32px |

---

## Section Spacing

Between sections

64px

Between component groups

32px

Between related components

24px

Between labels and controls

8px

---

## Grid System

Follow an 8-point grid.

Never use arbitrary spacing values.

Everything should align to the grid whenever possible.

---

# 7. Spacing System

## Philosophy

Spacing creates hierarchy before color.

Proper spacing improves readability, reduces cognitive load, and creates rhythm throughout the interface.

---

## Spacing Scale

| Token | Value |
|---------|---------|
| xs | 4px |
| sm | 8px |
| md | 12px |
| lg | 16px |
| xl | 24px |
| 2xl | 32px |
| 3xl | 40px |
| 4xl | 48px |
| 5xl | 64px |
| 6xl | 96px |

---

## Rules

- Never invent spacing values.
- Use spacing tokens only.
- Components should have generous internal padding.
- Layout spacing should always be larger than component spacing.

---

# 8. Radius System

## Philosophy

Rounded corners create a modern appearance while improving visual grouping.

Corner radii should remain consistent across the application.

---

## Radius Scale

| Token | Value | Usage |
|---------|---------|---------|
| Small | 6px | Badges |
| Medium | 8px | Inputs |
| Large | 12px | Buttons |
| XL | 16px | Cards |
| 2XL | 24px | Dialogs |

---

## Rules

- Maintain concentric radii.
- Inner elements should never exceed the parent's radius.
- Avoid mixing multiple radii inside one component.

---

# 9. Elevation

## Philosophy

Dark mode uses luminance instead of heavy shadows.

Objects closer to the user should appear slightly lighter.

---

## Surface Levels

| Level | Usage |
|---------|---------|
| Surface 0 | Application Background |
| Surface 1 | Navigation |
| Surface 2 | Cards |
| Surface 3 | Dropdowns |
| Surface 4 | Dialogs |

---

## Shadows

### Shadow SM

Used for

- Buttons
- Small Popovers

---

### Shadow MD

Used for

- Cards
- Dropdowns
- Menus

---

### Shadow LG

Used for

- Dialogs
- Drawers

---

## Rules

- Keep shadows subtle.
- Never stack shadows.
- Use borders together with shadows.
- Prefer lighter surfaces over darker shadows.

---

# 10. Borders

## Philosophy

Borders define surfaces in dark mode.

They should remain subtle.

---

## Border Rules

- 1px borders only.
- Use approximately 8% white opacity.
- Hover states may increase to approximately 12%.
- Focus states should use the primary color.
- Avoid thick borders.

---

# 11. Motion

## Philosophy

Motion communicates change.

Animations should improve usability instead of attracting attention.

---

## Principles

Motion should

- Explain movement
- Guide attention
- Reinforce hierarchy
- Improve continuity

Motion should never

- Distract users
- Delay interaction
- Reduce readability

---

## Duration Tokens

| Token | Duration |
|---------|---------|
| Fast | 150ms |
| Normal | 250ms |
| Slow | 350ms |

---

## Preferred Properties

Animate

- opacity
- transform
- scale
- rotate

Avoid

- width
- height
- top
- left
- margin

---

## Hover Animations

Duration

150ms

Properties

- Scale
- Opacity
- Shadow

---

## Page Transitions

Duration

250–300ms

Use

- Fade
- Slight translate
- Scale

Never use

- Large slides
- Rotations
- Bounce animations

---

## Modal Animations

Use

- Fade
- Scale

Duration

250ms

---

## List Animations

Prefer staggered animations.

Maximum delay

60ms between items.

---

## Skeleton Loading

Every asynchronous page should have a matching skeleton layout.

Rules

- Match the final layout.
- Use subtle pulse animation.
- Avoid aggressive shimmer.
- Fade into loaded content.

---

## Reduced Motion

Respect

prefers-reduced-motion

Disable

- Decorative animations
- Continuous looping
- Excessive transitions

Keep

- Essential feedback
- Focus animations
- State transitions

---

## Motion Rules

✓ Animate a maximum of two properties simultaneously.

✓ Every animation should have a purpose.

✓ Motion should feel responsive.

✗ Never animate for decoration alone.

✗ Never delay user interaction because of animation.

---

# 12. Accessibility

## Philosophy

Accessibility is a fundamental requirement of DevConnect.

Every feature should be usable regardless of a user's abilities or preferred input methods.

Accessibility should never be treated as a post-development enhancement.

---

## Contrast

- Maintain WCAG AA contrast at minimum.
- Prefer AAA where practical.
- Never sacrifice readability for aesthetics.
- Verify text contrast against every surface level.

---

## Keyboard Navigation

Every interactive component must support keyboard navigation.

Users should be able to:

- Navigate using Tab
- Navigate backwards using Shift + Tab
- Activate controls using Enter or Space
- Close overlays using Escape
- Navigate menus using arrow keys when applicable

---

## Focus States

Every focusable element must have a visible focus indicator.

Rules

- Never remove the browser focus outline without replacing it.
- Focus indicators should use the primary brand color.
- Focus rings should remain visible against every surface.

---

## Touch Targets

Minimum touch target

44 × 44px

Maintain adequate spacing between adjacent interactive elements.

---

## Forms

Every input should include

- Label
- Placeholder (optional)
- Helper Text (optional)
- Error Message
- Disabled State

Never rely solely on placeholder text as a label.

---

## Icons

Icons should never communicate important information alone.

Always pair important icons with text or accessible labels.

---

## Reduced Motion

Respect

prefers-reduced-motion

Disable

- Decorative animations
- Continuous particle effects
- Large page transitions

Retain

- Focus transitions
- Essential state changes

---

# 13. Responsive Design

## Philosophy

Design mobile first.

Enhance layouts progressively for larger screens.

---

## Breakpoints

| Name | Width |
|-------|---------|
| sm | 640px |
| md | 768px |
| lg | 1024px |
| xl | 1280px |
| 2xl | 1536px |

---

## Layout Rules

Desktop

- Sidebar + Content

Tablet

- Collapsible Sidebar

Mobile

- Drawer Navigation

Avoid horizontal scrolling.

---

## Responsive Principles

Layouts should

- Reflow naturally
- Maintain spacing
- Preserve hierarchy
- Avoid resizing typography aggressively

---

# 14. Iconography

## Icon Library

Lucide Icons

---

## Sizes

| Size | Usage |
|--------|--------|
| 16px | Dense UI |
| 20px | Default |
| 24px | Navigation |
| 32px | Empty States |

---

## Rules

- Use outline icons only.
- Do not mix icon libraries.
- Icons should align with text baselines.
- Decorative icons should use secondary text color.

---

# 15. Three.js Guidelines

## Purpose

Three.js is used to reinforce the technical identity of DevConnect.

It should create atmosphere rather than distraction.

---

## Allowed Pages

- Landing
- Login
- Register
- Dashboard Hero

---

## Style

Allowed

- Abstract Geometry
- Particles
- Networks
- Floating Nodes
- Wireframes
- Soft Lighting

Avoid

- Characters
- Landscapes
- Realistic Models
- Complex GLTF Scenes
- Flashy Effects

---

## Performance

Target

60 FPS

Optimize for

- Mid-range laptops
- Modern mobile devices

Reduce quality on slower hardware.

---

## Interaction

Three.js scenes may respond to

- Cursor movement
- Scroll
- Mouse hover

Never block interaction with UI.

---

# 16. Glassmorphism

## Philosophy

Glass should be treated as a branding accent rather than a primary design language.

---

## Allowed

- Login Card
- Register Card
- Landing Hero
- Floating Dialogs

---

## Not Allowed

- Dashboard Cards
- Buttons
- Tables
- Sidebar
- Navigation
- Forms

---

## Rules

- Blur should remain subtle.
- Never reduce readability.
- Pair glass surfaces with soft borders.

---

# 17. Component States

Every interactive component must support

- Default
- Hover
- Active
- Focus
- Disabled
- Loading

Where applicable

- Selected
- Expanded
- Error
- Success

States should remain visually consistent across the application.

---

# 18. Skeleton Guidelines

Every page that fetches asynchronous data should display a skeleton instead of a spinner.

Skeletons should

- Match the final layout
- Prevent layout shift
- Animate subtly
- Fade into content

Avoid full-page loading indicators unless absolutely necessary.

---

# 19. Component Design Principles

Every reusable component should

- Be composable
- Be responsive
- Support dark mode
- Follow design tokens
- Expose only necessary props
- Remain accessible
- Avoid unnecessary configuration

Components should solve one responsibility only.

---

## Component Hierarchy

Design Tokens

↓

Primitive Components

↓

Shared Components

↓

Feature Components

↓

Pages

Pages should never duplicate component logic.

---

# 20. Development Conventions

## Component Structure

Each reusable component should contain

- Component
- Types
- Variants
- Documentation
- Tests (future)

---

## Naming

Use PascalCase

Examples

Button

ProfileCard

RepositoryList

NotificationDropdown

---

## Styling

- Tailwind CSS
- shadcn/ui
- Class Variance Authority (CVA)
- tailwind-merge
- clsx

Avoid inline styles.

---

## Animations

Use Motion (motion.dev) for

- Page transitions
- Dialogs
- Lists
- Hero animations

Avoid CSS keyframes unless the animation is continuous.

---

# 21. Future Design Guidelines

Future additions to the design system should extend existing foundations rather than introducing new visual languages.

New components should

- Reuse tokens
- Reuse primitives
- Follow spacing rules
- Support accessibility
- Support dark mode
- Match existing motion patterns

Consistency always takes priority over novelty.

---

# Final Principle

When making a design decision, follow this order:

1. Accessibility
2. Usability
3. Consistency
4. Performance
5. Aesthetics

A feature that looks impressive but reduces usability is considered a design failure.

---

# 22. Design Tokens

## Colors

--background
--surface
--surface-elevated
--surface-overlay

--text-primary
--text-secondary
--text-muted

--border

--primary
--secondary
--accent

--success
--warning
--error
--info

## Radius

--radius-sm
--radius-md
--radius-lg
--radius-xl
--radius-2xl

## Shadows

--shadow-sm
--shadow-md
--shadow-lg

## Motion

--duration-fast
--duration-normal
--duration-slow


**End of Design System v1.0**