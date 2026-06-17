# LaranjaPay Rebrand — Design

**Data:** 2026-06-17
**Escopo:** Rebrand completo UltraPay → LaranjaPay: paleta laranja, dark mode premium, troca de logos e substituição de nome em todo o codebase.
**Branch:** `frontend-tanstack-migration`

---

## 1. Objetivo

Trocar identidade visual e nome da aplicação de UltraPay (azul/mint) para LaranjaPay (laranja profundo + preto premium). Nenhuma funcionalidade muda — só cores, tokens, assets e texto de marca.

Critério de sucesso:
- Nenhuma referência a "UltraPay" ou às cores azul/mint permanece visível ao usuário.
- Todos os tokens `ultra-*` renomeados para `lp-*` com valores laranja.
- Logos e ícone trocados pelos arquivos fornecidos.
- Dark mode com fundo `#111111` (Premium Preto) e laranja primário mais brilhante para compensar o contraste.

---

## 2. Paleta de cores

### 2.1 Cor primária

| Papel | oklch | Hex | Uso |
|-------|-------|-----|-----|
| Primary (light) | `oklch(0.60 0.21 38)` | `#E25A12` | Botões, links, destaques |
| Primary (dark) | `oklch(0.72 0.21 41)` | `#F97316` | Primary em dark mode (mais brilhante para contraste) |
| Deep | `oklch(0.50 0.20 36)` | `#C2410C` | Hover, gradiente escuro |
| Light | `oklch(0.74 0.18 42)` | `#F97316` | Gradiente claro, ícones |
| Soft | `oklch(0.90 0.08 42)` | `#FED7AA` | Fundo de badges, tags |
| Tint | `oklch(0.97 0.02 42)` | `#FFF7ED` | Fundo de seções suaves |

### 2.2 Tokens CSS (styles.css)

Renomear e recolorir os tokens de marca:

| Token antigo | Token novo | Valor oklch |
|-------------|-----------|-------------|
| `--ultra-blue` | `--lp-orange` | `oklch(0.60 0.21 38)` |
| `--ultra-blue-deep` | `--lp-orange-deep` | `oklch(0.50 0.20 36)` |
| `--ultra-mint` | `--lp-orange-light` | `oklch(0.74 0.18 42)` |
| `--ultra-mint-soft` | `--lp-orange-soft` | `oklch(0.90 0.08 42)` |
| `--ultra-tint` | `--lp-tint` | `oklch(0.97 0.02 42)` |
| `--ultra-surface-deep` | `--lp-surface-deep` | `oklch(0.10 0.01 38)` |
| `--ultra-surface` | `--lp-surface` | `oklch(0.16 0.015 38)` |
| `--ultra-foreground` | `--lp-foreground` | `oklch(0.98 0.005 42)` |
| `--ultra-muted` | `--lp-muted` | `oklch(0.65 0.02 42)` |

Os tokens mapeados no `@theme inline` também são renomeados:
- `--color-ultra-blue` → `--color-lp-orange`, etc.

### 2.3 Light mode (:root)

- `--primary`: `oklch(0.60 0.21 38)` (`#E25A12`)
- `--primary-foreground`: `oklch(0.99 0.01 40)` (branco quente)
- `--secondary`: `oklch(0.96 0.03 42)` (laranja bem pálido)
- `--secondary-foreground`: `oklch(0.35 0.08 38)`
- `--muted`: `oklch(0.965 0.02 42)`
- `--muted-foreground`: `oklch(0.52 0.025 40)`
- `--accent`: `oklch(0.93 0.06 42)`
- `--accent-foreground`: `oklch(0.40 0.12 38)`
- `--ring`: `oklch(0.60 0.21 38)`
- `--border`: `oklch(0.91 0.015 42)`
- `--input`: `oklch(0.91 0.015 42)`
- `--chart-1` a `--chart-5`: escala de laranjas (hue 38–50)
- Sidebar tokens: mesma lógica, laranja no lugar de mint
- Gradientes: `--gradient-brand` usa `lp-orange-deep` → `lp-orange` → `lp-orange-light`
- Shadows: hue 38 no lugar de 164

### 2.4 Dark mode (.dark)

- `--background`: `oklch(0.10 0.01 38)` ≈ `#111111`
- `--card`: `oklch(0.15 0.012 38)` ≈ `#1e1e1e`
- `--primary`: `oklch(0.72 0.21 41)` ≈ `#F97316` (mais brilhante que no light)
- `--primary-foreground`: `oklch(0.10 0.02 38)`
- `--secondary`: `oklch(0.20 0.02 38)`
- `--muted`: `oklch(0.20 0.02 38)`
- `--muted-foreground`: `oklch(0.65 0.02 40)`
- `--border`: `oklch(1 0 0 / 10%)`
- `--ring`: `oklch(0.72 0.21 41)`
- `--lp-tint` (dark): `oklch(0.18 0.025 38)`
- Sidebar dark: mesmos ajustes laranja

---

## 3. Assets

### 3.1 Logos

Os arquivos fornecidos pelo usuário:
- Logo horizontal: `/Users/r.montoya/Downloads/2C13CFF5-9554-438E-B84B-40975CD16860-Photoroom.png`
- Ícone: `/Users/r.montoya/Downloads/F49EEE07-CCA7-4F1B-9E6D-D9C953808563-Photoroom.png`

Destino:
- `src/assets/laranajapay-logo.png` (cópia do logo horizontal)
- `src/assets/laranajapay-icon.png` (cópia do ícone)
- `public/favicon.ico` → gerar do ícone PNG usando `sharp` ou `@squoosh/lib` (ou substituir manualmente)

Todos os `import ultrapayLogo from "@/assets/ultrapay-logo.png"` → `import laranjaPayLogo from "@/assets/laranajapay-logo.png"` e equivalente para o ícone.

`src/assets/ultrapay-loader.webm` — mantém sem alteração (animação sem texto de marca).

### 3.2 Favicon

Substituir `public/favicon.ico` pelo ícone LaranjaPay. Gerar com:
```bash
npx sharp-cli input=src/assets/laranajapay-icon.png output=public/favicon.ico --format ico --width 32 --height 32
```
Se `sharp-cli` não disponível, copiar o PNG como `.ico` (navegadores modernos aceitam PNG com extensão .ico).

---

## 4. Substituição de texto

### 4.1 Nome da marca

Substituição global (case-sensitive + variantes):

| De | Para |
|----|------|
| `UltraPay` | `LaranjaPay` |
| `Ultrapay` | `Laranajapay` |
| `ultrapay` | `laranajapay` (só em strings literais visíveis, não em imports de arquivo) |
| `Ultra Pay` | `Laranja Pay` |

Arquivos com ocorrências:
- `src/routes/__root.tsx` — meta title, og:title, twitter:title
- `src/components/auth/AuthCard.tsx` — alt do logo
- `src/components/app/AppShell.tsx`
- `src/components/landing/LandingPage.tsx`
- `src/components/terms/TermsContent.tsx`, `PrivacyContent.tsx`, `TermsPlain.tsx`, `TermsAcceptDialog.tsx`
- `src/lib/terms-data.ts`, `src/lib/privacy-data.ts`
- `src/lib/comprovante-pdf.ts`, `src/lib/admin/dossie-pdf.ts`
- `src/lib/session.ts`
- `src/routes/app.ajuda.tsx`
- `src/domain/username.ts` (lista de usernames reservados — adicionar `laranajapay`)

### 4.2 Classes TSX

Substituição de classes Tailwind custom nos arquivos `.tsx`:
- `ultra-blue` → `lp-orange`
- `ultra-mint` → `lp-orange-light`
- `ultra-surface` → `lp-surface`
- `ultra-foreground` → `lp-foreground`
- `ultra-muted` → `lp-muted`
- `ultra-tint` → `lp-tint`
- `gradient-brand`, `gradient-hero`, `shadow-glow-mint` — nomes ficam (são `@utility`, não tokens visíveis), mas os valores mudam para laranja via tokens

### 4.3 Comentário no styles.css

```css
/* Antes */
/* UltraPay design system. Light, professional, spacious. Trust blue + PIX mint accent. */

/* Depois */
/* LaranjaPay design system. Laranja profundo + Premium Preto. */
```

---

## 5. Arquivos a modificar

| Arquivo | O que muda |
|---------|-----------|
| `src/styles.css` | Todos os tokens, valores, comentários |
| `src/routes/__root.tsx` | Meta title/og/twitter |
| `src/components/auth/AuthCard.tsx` | Import logo + alt |
| `src/components/app/AppShell.tsx` | Nome + logo |
| `src/components/landing/LandingPage.tsx` | Nome + tokens |
| `src/components/landing/PaymentPhoneMockup.tsx` | Tokens `ultra-*` |
| `src/components/ui/feature-sections.tsx` | Tokens |
| `src/components/ui/glass-card.tsx` | Tokens |
| `src/components/app/TransferModals.tsx` | Nome + tokens |
| `src/components/app/ManagerDialog.tsx` | Nome + tokens |
| `src/components/app/TransactionRow.tsx` | Tokens |
| `src/components/app/LinkEditor.tsx` | Tokens |
| `src/components/terms/*.tsx` | Nome "UltraPay" |
| `src/components/admin/AdminShell.tsx` | Nome + tokens |
| `src/lib/terms-data.ts` | Nome |
| `src/lib/privacy-data.ts` | Nome |
| `src/lib/comprovante-pdf.ts` | Nome |
| `src/lib/admin/dossie-pdf.ts` | Nome |
| `src/lib/session.ts` | Nome |
| `src/lib/mock-data.ts` | Nome |
| `src/domain/username.ts` | Reservar `laranajapay` |
| `src/routes/app.ajuda.tsx` | Nome |
| `src/routes/app.index.tsx` | Tokens |
| `src/routes/onboarding.*.tsx` | Tokens |
| `src/routes/admin.*.tsx` | Tokens |
| `src/routes/termos.tsx`, `privacidade.tsx` | Nome |
| `src/routes/pay.$slug.tsx` | Nome |
| `src/routes/auth.tsx` | Nome |
| `src/assets/` | Novos arquivos logo + icon |
| `public/favicon.ico` | Novo favicon |

---

## 6. Fora de escopo

- Fontes (Sora + Inter — mantidas)
- Layout, estrutura e componentes — só visual muda
- Nomes de animações CSS (`ultra-float`, `ultra-ripple`) — são internos, não visíveis ao usuário
- Nome do repositório e variáveis de ambiente
- Loader (`ultrapay-loader.webm`) — mantido

---

## 7. Testes / verificação

- `npx tsc --noEmit` → sem erros (tokens renomeados consistentemente)
- `npx vite build` → build limpo
- Visual: abrir app em light + dark, checar botões, sidebar, landing, auth, comprovante PDF
- Grep final: `grep -r "UltraPay\|ultra-blue\|ultra-mint" src/ --include="*.tsx" --include="*.ts" --include="*.css"` → zero resultados
