# UI overhaul

- Dark mode removed everywhere (toggle buttons, `dark:` classes, `.dark` CSS, hook is a no-op). White theme only.
- Sidebar: minimal dark sidebar (slate-900), flat list, collapsible groups, star-on-hover, spring hover motion. Rest of app is white.
- Landing: headline "AI Accounting Software" / "Fast and Accurate Accounting" (both larger),
  dark + white section combination (`.tone-dark`), two infinite moving card rows (pause on hover), dark footer.
- Cards: gentle entrance + hover-lift animation (`card-rise`, `card-move`) on KPI cards, chart cards, landing cards.
- Dashboard: exactly 4 charts (Revenue/Expenses/Profit combo, Cash Flow, Expense Breakdown, Top Products); KPI sparklines removed.
- AI Assistant: minimal chat UI; now sends the Firebase ID token (before, every request was rejected with 401).
- AccuInsights: rebuilt as a chatbot (bubbles, typing indicator, suggestion chips, charts/tables inside replies, copy/PDF).
- Starred pages + graphics mode: no longer wiped on logout/reset. Root cause: `purgeAccufastStorage()` deleted every
  `accufast_*` key. Both keys are now protected (src/lib/storage-cleanup.ts) and favourites live in useFavoritesStore.
- Images: every `<img>` replaced by `<BgImage>` (CSS `background-image: url(src)`); broken `/Favicon_dark2.png`
  logo path replaced by the Logo component.
- Service-account key wired at server/secrets/service-account.json (git-ignored). ROTATE IT: it was pasted in chat.
