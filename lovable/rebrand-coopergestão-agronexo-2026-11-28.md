# Rebrand: CooperGestão → Agronexo

Apply the name, color palette and logo from the Agronexo prototype to the whole app (internal system and PNAE Hub), without changing any logic.

## What changes for the user
- Name "CooperGestão" replaced by **Agronexo** everywhere (login screen, sidebar, page title, PDFs/reports headers, e-mails/WhatsApp texts that show the system name).
- Tagline: "Inteligência que conecta a Agricultura Familiar"; footer credit "uma iniciativa do Instituto Meio" where a footer exists.
- New look matching the prototype: dark petroleum sidebar, petroleum header band with an amber curved line, amber primary buttons, light warm-grey page background, white cards, green/amber/orange status pills.
- Agronexo wordmark (white "Agronexo" with the green/amber "x") in the sidebar and login screen; a dark-text version for light backgrounds; new favicon from the "x" mark.

## Palette (from the prototype)
| Token | Hex | Use |
|---|---|---|
| petróleo | #134F57 | header band, links, sidebar accents |
| fundo escuro | #0B2A2F | sidebar background |
| linha escura | #1F5259 | borders on dark |
| amarelo | #F6AA42 | primary buttons, active item, badges |
| laranja | #EF5D30 | warnings / "atrasada" |
| verde | #1E8568 | success / "ativa" |
| verde-água | #16B283 | secondary accent, charts |
| limão | #C7F167 | highlight accent |
| ocre | #AC6F14 | text on amber backgrounds |
| creme | #FCEFD2 | amber pill background |
| cinza-claro | #F2F0EC | page background |
| linha clara | #E3DED5 | borders on light |
| cinza-texto | #3C3C3B | body text |
| muted | #6B6A66 | secondary text |

## Steps
1. Theme: rewrite the color variables in `src/index.css` (light + dark) to the palette above in HSL; sidebar variables to the dark petroleum scheme; gradient vars → petroleum→amber. Add font similar to prototype (rounded geometric sans, e.g. "Outfit" via Google Fonts) in `index.html` + `tailwind.config.ts`.
2. Logo: save the wordmark SVG extracted from the prototype as `src/assets/agronexo-logo.svg` (white) and `agronexo-logo-dark.svg`; create a shared `<BrandLogo variant>` component; replace current logo/name in sidebar (`Layout`), `PnaeLayout`, `/auth`, PNAE login, and PDF generators that print the brand.
3. Favicon: `public/favicon.svg` from the "x" mark, update `index.html` (title, meta description, og tags), remove `favicon.ico`.
4. Name: replace every "CooperGestão" string in `src/`, `index.html` and edge-function user-facing texts (no identifiers or table names).
5. Header band: optional petroleum page-header style with the amber curve used on main pages' title area (presentation only).
6. Update memory: branding rule "System name: Agronexo" (replaces CooperGestão in Core and `style/branding-coopergestao`), plus a design memory with the palette; add `.lovable/design.md` with the palette.
7. Verify in the browser: /auth, a dashboard page and /pnae at 1280px.

## Technical details
- Only CSS variables, assets, layout components and text strings change; no DB, RLS, or edge logic changes.
- Hardcoded green Tailwind classes (e.g. `bg-green-600`) in key screens will be mapped to semantic tokens where they represent the brand color; status colors remain semantic (success/warning/destructive).
