# Vídeos de treinamento do sistema

## 1. Gestor: nova página "Treinamentos" (`/gestor/treinamentos`)
- Novo item no menu do Gestor.
- Enviar vídeo: título, descrição, categoria (ex.: Membros, Produção, Vendas, NF-e, PNAE, App do cooperado), ordem e arquivo de vídeo (MP4/WebM, até 500 MB) ou link do YouTube.
- Barra de progresso durante o envio.
- Lista com prévia do vídeo, editar, publicar/ocultar e excluir.

## 2. Cooperativa: aba "Treinamentos" em Configurações
- Aparece para todos os usuários (não só administradores).
- Vídeos publicados agrupados por categoria, com busca por título.
- Ao clicar, o vídeo abre num player dentro da tela.
- Os mesmos vídeos valem para todas as organizações.

## Detalhes técnicos
- Bucket privado `training-videos` (limite 500 MB). Upload só para gestor do sistema; leitura para usuários autenticados (via URL assinada).
- Tabela `training_videos` (title, description, category, sort_order, storage_path, youtube_url, is_published, duration opcional), com GRANTs e RLS: gestor gerencia tudo; autenticados leem só publicados.
- Policies em `storage.objects` para o bucket: insert/update/delete com `is_system_manager()`, select para autenticados.
- Página `GestorTreinamentos.tsx`; componente `TrainingVideosTab.tsx` em Configurações (`?tab=treinamentos`).
