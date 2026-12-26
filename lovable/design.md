# Agronexo design
Brand: Agronexo — "Inteligência que conecta a Agricultura Familiar", uma iniciativa do Instituto Meio.
Palette: petróleo #134F57 (primary, header band), fundo escuro #0B2A2F (dark-mode bg), band-2 #0F434A (active nav, sidebar cards), violeta #A5027D, linha escura #1F5259, amarelo #F6AA42 (CTA buttons, active nav), laranja #EF5D30 (alerts/destructive), verde #1E8568 (success), verde-água #16B283 (accent), limão #C7F167, ocre #AC6F14, creme #FCEFD2, cinza-claro #F2F0EC (page bg), linha clara #E3DED5, cinza-texto #3C3C3B, muted #6B6A66.
Font: Urbanist 400/700 everywhere; Sora only for the brand tagline. Logo: src/assets/agronexo-logo(.svg|-dark.svg) via <BrandLogo>; x mark green #8FD06E over amber #F0B54A.
Dark petroleum sidebars; default buttons amber with dark text (token --cta).
Layout rule (Manual da Marca Instituto Meio 2026): petroleum "L" (sidebar + top bar + page title band) = 30%, light grey/white content = 60%, amber only as highlight = 10%.
Page title band: first header block of each page inside `.app-main` is styled as the petroleum band with the amber curve (CSS in index.css); `PageBand` component exists for new pages.
Status badges: Badge variants ok / warn / bad / brand / neutral (pill with dot). Tabs: amber 3px underline. Cards: white, radius 10px, no shadow.
Sidebar items are grouped for display by `src/components/layout/navGroups.ts` (presentation only).
