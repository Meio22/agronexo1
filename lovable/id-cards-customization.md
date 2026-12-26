---
name: ID Cards Customization
description: Per-organization ID card customization (layout, colors, logo position). Stored in id_card_settings table. PDF rendered at real card size 85.6×54mm via src/utils/idCardPdf.ts. Settings tab admin-only in Settings page.
type: feature
---
Carteirinhas personalizáveis por cooperativa:

- Tabela `id_card_settings` (1 linha por organization_id, unique). Colunas-chave: layout_variant (`classic|modern|minimal`), logo_position (`top_left|top_right|bottom_left|bottom_right`), 6 cores hex, validity_months, show_barcode, show_signatures.
- RLS: SELECT por membros da org; INSERT/UPDATE/DELETE só admin via `has_org_role(org_id, 'admin')`.
- Hook: `useIdCardSettings(organizationId)` (`src/hooks/useIdCardSettings.ts`) — load + upsert + reset; expõe `DEFAULT_ID_CARD_SETTINGS` como fallback.
- PDF: `src/utils/idCardPdf.ts` gera PDF no formato real de cartão (85,6 × 54 mm) — 1 página por carteirinha + 1 página de verso. Três layouts. Logo posicionável nos 4 cantos. Cores totalmente customizáveis.
- UI admin: aba "Carteirinhas" em `/configuracoes` (`src/components/settings/IdCardSettingsTab.tsx`) com preview ao vivo em `src/components/IdCardPreview.tsx`.
- `MemberDetailsModal.generateIdCards` lê as settings (ou usa default) e delega ao util.
