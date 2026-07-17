# Stories LaranjaPay (Remotion) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vídeo publicitário vertical (1080×1920, 30fps, ~48s, mudo) para Stories do Instagram mostrando saque automático e chave PIX temporária da LaranjaPay, renderizado com Remotion.

**Architecture:** Projeto Remotion novo e independente em `motion-stories/`. Telas do produto recriadas como componentes React **puros controlados por props** (zero estado interno — cada cena dirige o estado via `useCurrentFrame()`). Timeline master usa `TransitionSeries` com `Overlay` (light sweep) nos cortes — overlays não encurtam a timeline, então a tabela de frames do storyboard vale literalmente. Todos os marcos de frame centralizados em `lib/timings.ts`.

**Tech Stack:** Remotion 4.x, TailwindCSS v4 (`@remotion/tailwind-v4`), `@remotion/transitions`, `@remotion/google-fonts` (Geist + Geist Mono), `lucide-react`, vitest (helpers puros).

**Spec:** `docs/superpowers/specs/2026-07-17-stories-laranjapay-storyboard.md` — o storyboard é a fonte de verdade para timing, textos e conteúdo de cada cena. Leia a cena correspondente antes de cada task de cena.

## Global Constraints

- Resolução 1080×1920 (9:16), 30 fps, duração total 1440 frames (~48s). Sem áudio.
- Paleta: fundo `#050505`, laranja `#FF6A00`, acento `#FF8A3D`, aviso `#FFB566`, sucesso emerald `#34d399`. Nada de azul/verde como cor de marca.
- Fontes: Geist (sans) e Geist Mono via `@remotion/google-fonts`. Labels/eyebrows sempre mono uppercase `tracking-[0.14em]`.
- **PROIBIDO**: CSS transitions/animations, classes Tailwind `animate-*`/`transition-*` — toda animação via `useCurrentFrame()` + `interpolate()`/`spring()`.
- Fidelidade visual: portar classes Tailwind literalmente das telas de referência em `siteclonaddo/src/pages/SaqueAutomaticoPage.tsx`, `siteclonaddo/src/pages/ReceberPage.tsx` e `siteclonaddo/src/components/painel/PainelShell.tsx` (removendo `transition-*`/`hover:`).
- Dados fictícios apenas: saldo `R$ 12.847,32`, chave `ruan@laranja.site`, chave temporária `a3f9c2e1-7b4d-4e88-9f21-c0d5a6b83e47`.
- Easing padrão de entrada: `Easing.bezier(0.16, 1, 0.3, 1)`. Springs UI: `{ damping: 14, stiffness: 160 }` (pop) e `{ damping: 200 }` (suave, sem overshoot).
- Commits frequentes, um por task no mínimo, no repo `ultrapay` (raiz).

## File Structure

```
motion-stories/
├── remotion.config.ts            # enableTailwind
├── package.json / tsconfig.json
├── public/
│   ├── laranjapay-icon.png       # copiado de public/laranjapay-icon.png (raiz ultrapay)
│   ├── saque-banner.png          # copiado de siteclonaddo/public/images/
│   └── receber-banner.png
├── src/
│   ├── index.ts                  # registerRoot
│   ├── Root.tsx                  # <Composition id="StoriesLaranjaPay">
│   ├── Video.tsx                 # TransitionSeries master
│   ├── style.css                 # tailwind v4 + tokens (base: siteclonaddo/src/index.css)
│   ├── lib/
│   │   ├── theme.ts              # cores, fontes (loadFont), sombras
│   │   ├── timings.ts            # TODOS os marcos de frame (tabela do storyboard)
│   │   ├── anim.ts               # easings nomeados, springs nomeados, typewriter()
│   │   └── format.ts             # formatBRL, formatClock (20:00)
│   ├── components/
│   │   ├── Background.tsx        # #050505 + grain + feixes de luz laranja
│   │   ├── LightSweep.tsx        # overlay de transição (feixe diagonal)
│   │   ├── KineticText.tsx       # palavra por palavra (y+fade+blur, stagger)
│   │   ├── Camera.tsx            # wrapper zoom/pan/tilt 3D
│   │   ├── Cursor.tsx            # seta macOS + click ripple laranja
│   │   ├── DesktopWindow.tsx     # frame flutuante (3 dots, sombra, tilt)
│   │   ├── Toast.tsx             # notificação PIX
│   │   ├── RollingNumber.tsx     # dígitos rolando (tabular)
│   │   └── Caret.tsx             # cursor de texto piscando
│   ├── ui/                       # telas recriadas — puras, controladas por props
│   │   ├── PainelSidebar.tsx     # sidebar (port de PainelShell)
│   │   ├── DashboardUI.tsx       # saldo + stats + extrato fictício
│   │   ├── SaqueAutomaticoUI.tsx # props: toggleOn, gatilhoText, chaveText, saved, focusField
│   │   ├── TempKeyUI.tsx         # props: state, keyText, countdownSecs, copied
│   │   ├── CountdownRing.tsx     # anel SVG regressivo
│   │   └── WhatsAppUI.tsx        # props: visibleCount, typing
│   └── scenes/
│       ├── S01Intro.tsx  S02PainelZoom.tsx  S03SaqueConfig.tsx
│       ├── S04Interstitial.tsx  S05Notificacoes.tsx  S06Interstitial.tsx
│       ├── S07TempKey.tsx  S08WhatsApp.tsx  S09TextoFinal.tsx  S10Outro.tsx
```

---

### Task 1: Scaffold do projeto + Tailwind v4 + fontes + assets

**Files:**
- Create: `motion-stories/` (scaffold), `motion-stories/src/style.css`, `motion-stories/remotion.config.ts`
- Copy: `public/laranjapay-icon.png`, `siteclonaddo/public/images/saque-banner.png`, `siteclonaddo/public/images/receber-banner.png` → `motion-stories/public/`

**Interfaces:**
- Produces: projeto rodando com `npx remotion studio`; Tailwind funcional; fontes Geist carregadas.

- [ ] **Step 1: Scaffold**

```bash
cd /Users/r.montoya/projetos/ultrapay
npx create-video@latest --yes --blank --no-tailwind motion-stories
cd motion-stories
npx remotion add tailwind-v4
npx remotion add @remotion/transitions
npm i @remotion/google-fonts lucide-react
npm i -D vitest
```

Se `npx remotion add tailwind-v4` não existir na versão instalada, seguir https://www.remotion.dev/docs/tailwind (WebFetch) manualmente: `npm i @remotion/tailwind-v4 tailwindcss @tailwindcss/postcss`, criar `postcss.config.mjs`, `enableTailwind` no `remotion.config.ts`.

- [ ] **Step 2: Copiar assets**

```bash
cp ../public/laranjapay-icon.png public/
cp ../siteclonaddo/public/images/saque-banner.png public/ 2>/dev/null || true
cp ../siteclonaddo/public/images/receber-banner.png public/
ls public/
```

Se `saque-banner.png` não existir na origem, usar `receber-banner.png` também para o saque (mesma linguagem visual) e registrar no commit.

- [ ] **Step 3: style.css com tokens da marca**

Criar `src/style.css` (importar no `Root.tsx`). Base: `siteclonaddo/src/index.css`, sem transitions:

```css
@import 'tailwindcss';

@theme {
  --font-sans: 'Geist', sans-serif;
  --font-mono: 'Geist Mono', monospace;
}

body { background: #050505; color: #fff; -webkit-font-smoothing: antialiased; }

.btn-brand {
  background: linear-gradient(180deg, #ff8a3d 0%, #ff6a00 55%, #e85d00 100%);
  box-shadow: 0 0 24px rgba(255, 106, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
```

- [ ] **Step 4: Composition no Root.tsx**

```tsx
import './style.css';
import { Composition } from 'remotion';
import { Video, TOTAL_FRAMES } from './Video';

export const RemotionRoot = () => (
  <Composition
    id="StoriesLaranjaPay"
    component={Video}
    durationInFrames={TOTAL_FRAMES}
    fps={30}
    width={1080}
    height={1920}
  />
);
```

`Video.tsx` provisório: `export const TOTAL_FRAMES = 1440; export const Video = () => <AbsoluteFill style={{ background: '#050505' }} />;`

- [ ] **Step 5: Verificar**

```bash
npx remotion still StoriesLaranjaPay --frame=0 --scale=0.25 out/check-t1.png
```

Expected: PNG preto 270×480 gerado sem erro.

- [ ] **Step 6: Commit**

```bash
cd /Users/r.montoya/projetos/ultrapay
git add motion-stories && git commit -m "feat(motion-stories): scaffold Remotion 1080x1920 + tailwind v4 + assets"
```

---

### Task 2: lib — timings, theme, anim, format (com testes vitest)

**Files:**
- Create: `motion-stories/src/lib/timings.ts`, `src/lib/theme.ts`, `src/lib/anim.ts`, `src/lib/format.ts`
- Test: `motion-stories/src/lib/__tests__/lib.test.ts`

**Interfaces:**
- Produces:
  - `timings.ts`: `export const T = { s01: {start:0, dur:90}, s02: {start:90, dur:120}, s03: {start:210, dur:270}, s04: {start:480, dur:75}, s05: {start:555, dur:165}, s06: {start:720, dur:75}, s07: {start:795, dur:240}, s08: {start:1035, dur:240}, s09: {start:1275, dur:90}, s10: {start:1365, dur:75} }` + `export const TOTAL_FRAMES = 1440`. Marcos internos de cada cena como sub-objetos (ex.: `T.s03.toggleClick = 30` — relativos ao início da cena).
  - `theme.ts`: `export const C = { bg:'#050505', brand:'#ff6a00', accent:'#ff8a3d', warn:'#ffb566', ok:'#34d399' }`; carrega fontes: `import { loadFont as loadGeist } from '@remotion/google-fonts/Geist'; import { loadFont as loadGeistMono } from '@remotion/google-fonts/GeistMono';` exporta `fontSans`/`fontMono` (`.fontFamily`).
  - `anim.ts`: `export const EASE_OUT = Easing.bezier(0.16,1,0.3,1)`, `EASE_INOUT = Easing.bezier(0.45,0,0.55,1)`, `SPRING_POP = {damping:14, stiffness:160}`, `SPRING_SOFT = {damping:200}`, `typewriter(text: string, frame: number, startFrame: number, framesPerChar: number): string` (substring determinística; jitter humano: chars em índice múltiplo de 4 custam +1 frame), `enter(frame, start, dur)` → progress 0-1 clamped com EASE_OUT.
  - `format.ts`: `formatBRL(n: number): string` (`R$ 12.847,32`, Intl pt-BR), `formatClock(secs: number): string` (`1200 → "20:00"`).

- [ ] **Step 1: Testes primeiro**

```ts
// src/lib/__tests__/lib.test.ts
import { describe, it, expect } from 'vitest';
import { formatBRL, formatClock } from '../format';
import { typewriter } from '../anim';
import { T, TOTAL_FRAMES } from '../timings';

describe('format', () => {
  it('formatBRL', () => expect(formatBRL(12847.32)).toMatch(/R\$\s?12\.847,32/));
  it('formatClock', () => {
    expect(formatClock(1200)).toBe('20:00');
    expect(formatClock(59)).toBe('00:59');
    expect(formatClock(0)).toBe('00:00');
  });
});

describe('typewriter', () => {
  it('vazio antes do início', () => expect(typewriter('abc', 0, 10, 3)).toBe(''));
  it('completo bem depois do fim', () => expect(typewriter('abc', 100, 10, 3)).toBe('abc'));
  it('parcial no meio', () => {
    const mid = typewriter('abcdef', 16, 10, 3);
    expect(mid.length).toBeGreaterThan(0);
    expect(mid.length).toBeLessThan(6);
    expect('abcdef'.startsWith(mid)).toBe(true);
  });
});

describe('timings', () => {
  it('cenas contíguas e total fecha', () => {
    const scenes = [T.s01, T.s02, T.s03, T.s04, T.s05, T.s06, T.s07, T.s08, T.s09, T.s10];
    for (let i = 1; i < scenes.length; i++)
      expect(scenes[i].start).toBe(scenes[i - 1].start + scenes[i - 1].dur);
    expect(T.s10.start + T.s10.dur).toBe(TOTAL_FRAMES);
  });
});
```

- [ ] **Step 2: Rodar — deve falhar** — `npx vitest run` → FAIL (módulos não existem).

- [ ] **Step 3: Implementar os 4 módulos** conforme Interfaces acima. `timings.ts` copia a tabela do storyboard §Timeline geral; adicionar marcos internos por cena conforme as seções "Cena N" do storyboard (relativos: `marco_absoluto - start_da_cena`).

- [ ] **Step 4: Rodar — deve passar** — `npx vitest run` → PASS.

- [ ] **Step 5: Commit** — `git add motion-stories/src/lib && git commit -m "feat(motion-stories): timings, theme, anim e format com testes"`

---

### Task 3: Componentes base — Background, LightSweep, KineticText, Camera, Caret

**Files:**
- Create: `src/components/Background.tsx`, `LightSweep.tsx`, `KineticText.tsx`, `Camera.tsx`, `Caret.tsx`

**Interfaces:**
- Consumes: `C`, `fontSans`, `fontMono` (theme), `EASE_OUT`, `SPRING_SOFT` (anim).
- Produces:
  - `<Background beams?: number>` — AbsoluteFill #050505, grain SVG (feTurbulence em data-URI, opacity 0.05), 1-2 feixes radial-gradient laranja difusos que respiram devagar (`Math.sin(frame/45)` na opacity 0.25-0.45).
  - `<LightSweep />` — overlay de transição: div com `background: linear-gradient(105deg, transparent 30%, rgba(255,138,61,0.85) 50%, transparent 70%)`, blur 40px, translateX de -120% → 120% ao longo da duração do overlay (usa `useCurrentFrame`/`useVideoConfig` locais — dentro de `TransitionSeries.Overlay` o frame é relativo).
  - `<KineticText words: {text: string; brand?: boolean}[]; startFrame: number; fontSize?: number; staggerFrames?: number>` — cada palavra: `translateY 20→0`, `opacity 0→1`, `filter blur(8px)→blur(0)` com EASE_OUT em 18 frames, delay `i * (staggerFrames ?? 4)` a partir de `startFrame`. Palavra `brand` em `C.brand`. Layout flex-wrap centrado, `fontFamily: fontSans`, `fontWeight 500`, `letterSpacing '-0.02em'`.
  - `<Camera zoom: number; x?: number; y?: number; tilt?: number; children>` — wrapper com `transform: perspective(1600px) rotateX(tilt) scale(zoom) translate(x,y)`, `transformOrigin: 'center'`. **Recebe valores já animados** — a cena calcula zoom/x/y por frame e passa como prop (mantém Camera burra e reutilizável).
  - `<Caret visible: boolean>` — barra `2×[1em]` branca; pisca via `Math.floor(frame/15) % 2 === 0`.

- [ ] **Step 1: Implementar os 5 componentes** com as specs acima (código completo, inline styles ou Tailwind).

- [ ] **Step 2: Composition de teste temporária** — adicionar em `Root.tsx` uma `<Composition id="DevKinetic">` de 120 frames renderizando `<Background/>` + `<KineticText words={[{text:'LaranjaPay'},{text:'faz'},{text:'o'},{text:'que'},{text:'você'},{text:'precisa.',brand:true}]} startFrame={10} fontSize={72}/>`.

- [ ] **Step 3: Verificar visualmente**

```bash
npx remotion still DevKinetic --frame=15 --scale=0.25 out/check-t3a.png
npx remotion still DevKinetic --frame=60 --scale=0.25 out/check-t3b.png
```

Ler os PNGs: frame 15 = palavras iniciais entrando (blur visível), frame 60 = frase completa nítida, "precisa." laranja, fundo com feixe.

- [ ] **Step 4: Commit** — `git commit -am "feat(motion-stories): componentes base de animação"`

---

### Task 4: Cursor + DesktopWindow + Toast + RollingNumber

**Files:**
- Create: `src/components/Cursor.tsx`, `DesktopWindow.tsx`, `Toast.tsx`, `RollingNumber.tsx`

**Interfaces:**
- Consumes: theme, anim.
- Produces:
  - `<Cursor path: {x: number; y: number; frame: number}[]; clickFrames?: number[]>` — posição interpolada entre waypoints com EASE_INOUT (interpolate multi-stop: inputRange = frames dos waypoints, outputRange = coords). Seta macOS como SVG inline branco com stroke escuro + drop-shadow. Em cada frame de `clickFrames`: scale 1→0.85→1 (6 frames) + anel ripple laranja expandindo (border 2px `C.brand`, scale 0.3→2.2, opacity 0.8→0, 14 frames).
  - `<DesktopWindow width?: number; children>` — janela `rounded-2xl` fundo `#0a0705`, barra de título 44px com 3 dots (`#ff5f57 #febc2e #28c840`) + título mono `app.laranja.site`, sombra `0 40px 120px -30px rgba(0,0,0,0.85)`, borda `white/[0.08]`. Sem animação própria (a cena anima via Camera).
  - `<Toast title: string; value: string; icon: 'pix' | 'zap'; progress: number; highlight?: boolean>` — card escuro `rounded-2xl border bg-[#0d0906]/95`; `pix` = ArrowDownLeft verde, `zap` = Zap laranja; `highlight` = borda `C.brand` + glow. `progress` 0-1 dirige entrada: `translateX 80→0` + `scale 0.92→1` + `opacity 0→1`.
  - `<RollingNumber value: number>` — recebe o valor JÁ interpolado pela cena por frame; renderiza `formatBRL(value)` com `fontVariantNumeric: 'tabular-nums'`. Dígito que muda desliza: implementação simples = coluna de dígitos 0-9 com translateY proporcional ao dígito fracionário. Se complexidade estourar, fallback aceito: apenas `formatBRL` tabular (o interpolate já dá sensação de contagem).

- [ ] **Step 1: Implementar os 4 componentes.**

- [ ] **Step 2: Composition `DevWindow`** (90 frames): `<Background/>` + `<DesktopWindow>` com filho placeholder + `<Cursor path={[{x:200,y:400,frame:0},{x:540,y:900,frame:40}]} clickFrames={[44]}/>` + um `<Toast title="PIX recebido" value="R$ 89,90 · Maria S." icon="pix" progress={1}/>`.

- [ ] **Step 3: Stills** — frames 20 (cursor no meio do caminho) e 46 (ripple do click visível). Verificar sombra da janela, dots, toast.

- [ ] **Step 4: Commit** — `git commit -am "feat(motion-stories): cursor, janela desktop, toast, rolling number"`

---

### Task 5: UI do produto — PainelSidebar + DashboardUI

**Files:**
- Create: `src/ui/PainelSidebar.tsx`, `src/ui/DashboardUI.tsx`
- Referência (ler antes): `siteclonaddo/src/components/painel/PainelShell.tsx`, `siteclonaddo/src/lib/painel-mock.ts`

**Interfaces:**
- Consumes: theme, format.
- Produces:
  - `<PainelSidebar active: 'dashboard' | 'saque' | 'receber'; hoverSaque?: boolean>` — sidebar escura ~240px: logo LaranjaPay no topo, itens de menu com ícone lucide + label (Dashboard, Receber, Saque Automático com ícone Zap, Extrato, Configurações). Item `active` com bg `white/[0.06]` e texto branco; `hoverSaque` acende o item Saque Automático. Portar classes visuais do PainelShell real.
  - `<DashboardUI saldo: number; toasts?: ReactNode>` — header "Visão geral", card grande de saldo (`formatBRL(saldo)` via RollingNumber, eyebrow mono `SALDO DISPONÍVEL`), 3 stat-cards (Hoje / Pendentes / Taxa média — copiar estilo dos cards de `ReceberPage.tsx:94-118`), lista de extrato com 4 linhas fictícias. Slot `toasts` renderizado absoluto no canto superior direito.
  - Ambos compostos: `<DesktopWindow><div className="flex"><PainelSidebar/><DashboardUI/></div></DesktopWindow>` — a composição fica nas cenas, não aqui.

- [ ] **Step 1: Ler os arquivos de referência** e implementar os 2 componentes (layout desktop ~1600×1000 lógico dentro da janela; a Camera compensa escala).

- [ ] **Step 2: Composition `DevPainel`** (60 frames) com janela + sidebar + dashboard, saldo fixo 12847.32.

- [ ] **Step 3: Still frame 30, escala 0.25.** Verificar: sidebar legível, saldo tabular, cards com borda `white/[0.08]`, nada azul.

- [ ] **Step 4: Commit** — `git commit -am "feat(motion-stories): sidebar e dashboard do painel"`

---

### Task 6: UI do produto — SaqueAutomaticoUI

**Files:**
- Create: `src/ui/SaqueAutomaticoUI.tsx`
- Referência (ler antes): `siteclonaddo/src/pages/SaqueAutomaticoPage.tsx` (portar JSX inteiro)

**Interfaces:**
- Consumes: theme, format, `<Caret>`.
- Produces: `<SaqueAutomaticoUI toggleOn: boolean; toggleProgress: number; gatilhoText: string; chaveText: string; focusField: 'none' | 'gatilho' | 'chave'; saved: boolean; savedProgress: number>`
  - Port fiel da página real: header (eyebrow `Configuração` + h2 `Saque automático` + badge Ativo/Inativo), banner com `saque-banner.png` + gradiente, card "Regra de saque" (toggle + Valor gatilho + aviso âmbar), card "Conta de destino" (Nome, Tipo de chave, CPF/CNPJ, Chave PIX), footer com botão `Salvar configuração`.
  - `toggleProgress` 0-1 dirige o knob: `left` interpolado de 2px → 22px, trilha `white/[0.12]` → `C.brand` (interpolateColors). Badge muda com `toggleOn` + scale pop via `toggleProgress`.
  - Campos: `gatilhoText`/`chaveText` renderizados como texto + `<Caret visible={focusField === ...}/>`; campo focado com borda `#ff6a00`/50.
  - `saved`: botão troca para `✓ Salvo!`; `savedProgress` 0-1 dá scale pop no check.
  - Remover do port: `useState`, handlers, `transition-*`, `hover:`, `focus:` (estados viram props).

- [ ] **Step 1: Portar o JSX** para componente puro com as props acima.

- [ ] **Step 2: Composition `DevSaque`** (90 frames) exercitando: frames 0-30 toggle off, 30+ on (`toggleProgress` via spring local na dev comp), gatilho `500,00`, chave `ruan@laranja.site`, focusField `chave`, saved a partir do frame 60.

- [ ] **Step 3: Stills** frames 10, 40, 75. Verificar toggle off→on, caret no campo, botão "Salvo!".

- [ ] **Step 4: Commit** — `git commit -am "feat(motion-stories): tela saque automático como componente puro"`

---

### Task 7: UI do produto — CountdownRing + TempKeyUI

**Files:**
- Create: `src/ui/CountdownRing.tsx`, `src/ui/TempKeyUI.tsx`
- Referência (ler antes): `src/routes/app.receber.tsx` (repo ultrapay raiz) — seções `CountdownRing` (linha ~338) e painel chave temporária (~408-560)

**Interfaces:**
- Consumes: theme, format (`formatClock`).
- Produces:
  - `<CountdownRing secondsLeft: number; totalSeconds: number; size?: number>` — SVG: círculo trilha `white/[0.08]` + arco de progresso `strokeDasharray/Dashoffset` proporcional a `secondsLeft/totalSeconds`, `strokeLinecap round`, cor `C.brand` (âmbar `C.warn` se `secondsLeft <= 60`, vermelho `#f87171` se 0 — mesma lógica da tela real). Centro: `formatClock(secondsLeft)` grande tabular + label mono `EXPIRA EM` embaixo.
  - `<TempKeyUI state: 'empty' | 'loading' | 'active'; keyText: string; keyRevealProgress: number; secondsLeft: number; copied: boolean; copiedProgress: number>`
    - `empty`: card central com ícone KeyRound, título `Nenhuma chave temporária ativa`, descrição `Gere uma chave Pix aleatória, válida por 20 minutos...`, botão brand `Gerar chave temporária`. Painel lateral explicativo (`Gera uma chave Pix aleatória (EVP), válida por 20 minutos.`).
    - `loading`: spinner (rotate via frame — a cena passa o ângulo? Não: spinner interno usa `useCurrentFrame` só para rotação, aceitável por ser puramente decorativo).
    - `active`: chave em mono num card copiável (`keyRevealProgress` 0-1 revela chars da chave, estilo typewriter rápido), botão `Copiar` → `✓ Copiado!` (via `copied`/`copiedProgress` pop), `<CountdownRing>` ao lado.
  - Layout dentro do shell da página Receber (header `Receber via PIX / Cobrar um cliente` — portar de `ReceberPage.tsx`, com aba/segmento "Chave temporária" marcado ativo).

- [ ] **Step 1: Ler `app.receber.tsx` real** (grep pelas seções citadas), implementar os 2 componentes.

- [ ] **Step 2: Composition `DevTempKey`** (150 frames): empty até 30, loading 30-45, active com `secondsLeft` interpolando 1200→1197 e copied no frame 120.

- [ ] **Step 3: Stills** frames 20, 60, 130. Verificar anel laranja, `20:00` tabular, chave mono revelada, "Copiado!" verde.

- [ ] **Step 4: Commit** — `git commit -am "feat(motion-stories): chave temporária + countdown ring"`

---

### Task 8: UI — WhatsAppUI

**Files:**
- Create: `src/ui/WhatsAppUI.tsx`

**Interfaces:**
- Consumes: theme, anim.
- Produces: `<WhatsAppUI step: number; typingProgress: number>` — mock dark do WhatsApp num frame de celular (~78% largura, rounded-[48px], notch simples):
  - Fundo chat `#0b141a` com pattern sutil; header `#202c33` com avatar (círculo com inicial), nome `Cliente`, status `online`; bolhas: recebidas `#202c33` esquerda, enviadas `#005c4b` direita, `rounded-lg` com cauda, timestamp 11px + ✓✓ `#53bdeb` nas enviadas.
  - Mensagens fixas internas (array): `[{side:'left', text:'me passa a chave pix?'}, {side:'right', text:'a3f9c2e1-7b4d-4e88-9f21-c0d5a6b83e47', mono:true}, {side:'left', text:'opa, agora ficou fácil 🙌'}, {side:'left', receipt:true}, {side:'right', text:'recebido! 🍊'}]`. `receipt` renderiza card interno: ícone check verde, `Comprovante de transferência`, `R$ 350,00`, `✓ concluído`.
  - `step` = quantas mensagens visíveis (0-5). Mensagem `i === step-1` entra com pop (scale 0.9→1 + translateY 12→0 — progress derivado de `typingProgress` que a cena passa). `typingProgress > 0 && step < 5` mostra bolha "digitando..." com 3 dots pulsando (frame-based).

- [ ] **Step 1: Implementar.**

- [ ] **Step 2: Composition `DevZap`** (150 frames): step avança a cada 30 frames.

- [ ] **Step 3: Stills** frames 40, 100, 140. Verificar bolhas, chave mono quebrando linha ok, comprovante.

- [ ] **Step 4: Commit** — `git commit -am "feat(motion-stories): mock conversa whatsapp"`

---

### Task 9: Cenas de texto — S01, S04, S06, S09, S10

**Files:**
- Create: `src/scenes/S01Intro.tsx`, `S04Interstitial.tsx`, `S06Interstitial.tsx`, `S09TextoFinal.tsx`, `S10Outro.tsx`

**Interfaces:**
- Consumes: `Background`, `KineticText`, theme, anim, timings (`T.s01.dur` etc. — cada cena usa frames RELATIVOS, começa em 0).
- Produces: 5 componentes de cena sem props, duração conforme timings.
- Conteúdo (storyboard §Cenas 1/4/6/9/10):
  - **S01** (90f): logo `<Img src={staticFile('laranjapay-icon.png')}/>` entra com `spring` POP frames 0-20 + glow laranja (`drop-shadow` interpolado pulsante); eyebrow mono `GATEWAY PIX` fade frame 18; `KineticText` 72px startFrame 24: `LaranjaPay faz o que você precisa.` ("precisa." brand).
  - **S04** (75f): eyebrow `SAQUE AUTOMÁTICO ATIVO` com dot verde pulsando (scale sin); KineticText 64px `Agora é só vender.` ("vender." brand).
  - **S06** (75f): eyebrow `CHAVE PIX TEMPORÁRIA`; KineticText 64px `E pra cobrar no privado?`.
  - **S09** (90f): KineticText 60px `Chave PIX temporária. Não só QR code.` ("temporária." brand); sub mono frame 50: `VÁLIDA POR 20 MINUTOS · GERADA EM 1 CLIQUE`.
  - **S10** (75f): logo centro spring + glow respirando (`sin(frame/20)`); tagline mono `GATEWAY DE PAGAMENTOS PIX` fade frame 20; frames 60-75 fade-to-black global (`opacity` de um overlay preto 0→1).

- [ ] **Step 1: Implementar as 5 cenas.**
- [ ] **Step 2: Compositions dev** para cada uma (ou uma `DevTextos` com `<Series>`); stills em 2 frames por cena (meio da animação + estado final). Verificar word-by-word e cores.
- [ ] **Step 3: Commit** — `git commit -am "feat(motion-stories): cenas de texto kinetic (1,4,6,9,10)"`

---

### Task 10: Cena S02 — Painel + zoom no menu

**Files:**
- Create: `src/scenes/S02PainelZoom.tsx`

**Interfaces:**
- Consumes: `Background`, `Camera`, `DesktopWindow`, `PainelSidebar`, `DashboardUI`, `Cursor`, timings (`T.s02`, 120 frames relativos).
- Produces: `<S02PainelZoom />`.
- Roteiro (frames relativos, storyboard §Cena 2): 0-40 janela entra de baixo (`translateY 300→0` spring SOFT) com tilt 4°→0; 40-75 cursor desliza do centro até o item "Saque Automático" na sidebar (`hoverSaque` true a partir do frame 70); 75-90 click (ripple) + Camera zoom 1.0→2.2 com x/y mirando o item de menu (EASE_INOUT); 90-120 zoom continua 2.2→3.5 + fade branco-alaranjado sutil no final (prepara corte pra S03).
- Coordenadas do cursor: determinar empiricamente via still (item fica ~x:180,y:560 na janela em zoom 1 — ajustar após primeiro still).

- [ ] **Step 1: Implementar** com marcos em `T.s02.*`.
- [ ] **Step 2: Stills** frames 30, 72, 85, 110. Ajustar coordenadas de cursor/zoom-target até o click cair no item e o zoom centrar nele.
- [ ] **Step 3: Commit** — `git commit -am "feat(motion-stories): cena 2 painel + zoom menu saque"`

---

### Task 11: Cena S03 — Configurando saque automático

**Files:**
- Create: `src/scenes/S03SaqueConfig.tsx`

**Interfaces:**
- Consumes: `Camera`, `DesktopWindow`, `PainelSidebar` (active='saque'), `SaqueAutomaticoUI`, `Cursor`, `typewriter`, timings (`T.s03`, 270 frames relativos).
- Produces: `<S03SaqueConfig />`.
- Roteiro (storyboard §Cena 3, relativo = absoluto − 210): 0-30 página assenta, Camera 1.6x no card "Regra de saque"; 30-60 cursor → toggle, click no 34, `toggleProgress` = spring POP a partir do 34, badge vira Ativo; 60-120 cursor → campo gatilho, click, `focusField='gatilho'`, `gatilhoText = typewriter('500,00', frame, 72, 3)`; 120-180 Camera pan pro card "Conta de destino", `focusField='chave'`, `chaveText = typewriter('ruan@laranja.site', frame, 128, 2)`; 180-230 Camera zoom out 1.2x, cursor → "Salvar configuração", click no 224; 230-270 `saved=true`, `savedProgress` spring, hold.
- Câmera: derivar de UM progress por movimento (padrão "composing interpolations" — timing separado de mapping).

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Stills** frames 20, 45, 100, 150, 226, 250. Checar: toggle animando, texto digitando com caret, pan suave, "Salvo!".
- [ ] **Step 3: Commit** — `git commit -am "feat(motion-stories): cena 3 configuração saque automático"`

---

### Task 12: Cena S05 — Notificações PIX

**Files:**
- Create: `src/scenes/S05Notificacoes.tsx`

**Interfaces:**
- Consumes: `Camera`, `DesktopWindow`, `PainelSidebar`, `DashboardUI`, `Toast`, timings (`T.s05`, 165 frames relativos).
- Produces: `<S05Notificacoes />`.
- Roteiro (storyboard §Cena 5, relativo = absoluto − 555): Camera fixa 1.1x tilt 2°. Toasts entram nos frames 10, 35, 60 (`progress` = spring POP individual): `Maria S. R$ 89,90`, `Pedro L. R$ 247,00`, `Ana C. R$ 150,00`; empilham (translateY por índice, os antigos descem). Saldo: interpolar 12847.32→12937.22 (frames 10-30), →13184.22 (35-55), →13334.22 (60-80) com EASE_OUT, passado ao `RollingNumber`. Frames 105-165: toast `highlight` maior com Zap: título `Saque automático executado`, valor `R$ 13.334,22 → sua chave PIX`; saldo rola →0.00 (110-140); Camera zoom 1.1→1.4 mirando o toast (115-150).

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Stills** frames 40, 90, 130, 160. Checar empilhamento, saldo rolando, toast destaque com glow laranja.
- [ ] **Step 3: Commit** — `git commit -am "feat(motion-stories): cena 5 notificações pix + saque executado"`

---

### Task 13: Cena S07 — Chave temporária

**Files:**
- Create: `src/scenes/S07TempKey.tsx`

**Interfaces:**
- Consumes: `Camera`, `DesktopWindow`, `PainelSidebar` (active='receber'), `TempKeyUI`, `CountdownRing` (via TempKeyUI), `Cursor`, timings (`T.s07`, 240 frames relativos).
- Produces: `<S07TempKey />`.
- Roteiro (storyboard §Cena 7, relativo = absoluto − 795): 0-45 janela entra (mesmo movimento da S02), estado `empty`, Camera 1.3x; 45-90 cursor → botão "Gerar chave temporária", click no 84; 90-135 `loading` 12 frames → `active`, `keyRevealProgress` 0→1 (frames 102-126, EASE_OUT); 135-210 Camera zoom 1.8x no CountdownRing, `secondsLeft` = 1200 − floor((frame−135)/15) (cai ~2/s estilizado: 20:00→19:55); 210-240 zoom out leve, cursor click "Copiar" no 222, `copied` pop.

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Stills** frames 30, 86, 120, 170, 230. Checar anel, clock caindo, chave revelando, Copiado!.
- [ ] **Step 3: Commit** — `git commit -am "feat(motion-stories): cena 7 chave pix temporária"`

---

### Task 14: Cena S08 — WhatsApp

**Files:**
- Create: `src/scenes/S08WhatsApp.tsx`

**Interfaces:**
- Consumes: `Background`, `WhatsAppUI`, anim, timings (`T.s08`, 240 frames relativos).
- Produces: `<S08WhatsApp />`.
- Roteiro (storyboard §Cena 8, relativo = absoluto − 1035): 0-45 celular entra de baixo com spring SOFT, `step=1` (pergunta do cliente já visível); 45-60 typing do usuário (`typingProgress` sobe); 60 `step=2` (chave enviada, pop); 105 `step=3` (`opa, agora ficou fácil 🙌`); 150 `step=4` (comprovante — pop mais forte, micro zoom da Camera 1.0→1.08 no card); 210 `step=5` (`recebido! 🍊`); hold até 240.
- `typingProgress` antes de cada mensagem `left`: dots pulsando 12 frames antes do step avançar.

- [ ] **Step 1: Implementar.**
- [ ] **Step 2: Stills** frames 30, 70, 160, 225. Checar ordem das bolhas, comprovante, emoji renderizando.
- [ ] **Step 3: Commit** — `git commit -am "feat(motion-stories): cena 8 conversa whatsapp"`

---

### Task 15: Video.tsx master — TransitionSeries + LightSweep + render final

**Files:**
- Modify: `src/Video.tsx`, `src/Root.tsx` (remover compositions Dev*)

**Interfaces:**
- Consumes: todas as 10 cenas, `LightSweep`, timings.
- Produces: composição final `StoriesLaranjaPay` com 1440 frames exatos.

- [ ] **Step 1: Montar a série**

```tsx
import { TransitionSeries } from '@remotion/transitions';
import { T, TOTAL_FRAMES } from './lib/timings';
import { LightSweep } from './components/LightSweep';
// + imports das 10 cenas

export { TOTAL_FRAMES };

const SWEEP = 12; // frames de overlay — NÃO encurta a timeline

export const Video = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={T.s01.dur}><S01Intro /></TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}><LightSweep /></TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s02.dur}><S02PainelZoom /></TransitionSeries.Sequence>
    {/* S02→S03: corte seco (zoom-through já embutido no fim da S02) */}
    <TransitionSeries.Sequence durationInFrames={T.s03.dur}><S03SaqueConfig /></TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}><LightSweep /></TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s04.dur}><S04Interstitial /></TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={T.s05.dur}><S05Notificacoes /></TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}><LightSweep /></TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s06.dur}><S06Interstitial /></TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={T.s07.dur}><S07TempKey /></TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}><LightSweep /></TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s08.dur}><S08WhatsApp /></TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}><LightSweep /></TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s09.dur}><S09TextoFinal /></TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={T.s10.dur}><S10Outro /></TransitionSeries.Sequence>
  </TransitionSeries>
);
```

Só overlays (nunca `Transition`) — soma das durations = `TOTAL_FRAMES` = 1440, teste da Task 2 continua garantindo isso.

- [ ] **Step 2: Stills de fronteira** — frames 90, 210, 480, 555, 720, 795, 1035, 1275, 1365 (± 5 pro meio do sweep). Checar continuidade e sweep cobrindo os cortes.

- [ ] **Step 3: Render final**

```bash
npx remotion render StoriesLaranjaPay out/stories-laranjapay.mp4 --codec h264
```

Expected: MP4 1080×1920, ~48s. Conferir tamanho < 50MB (ok pra Stories).

- [ ] **Step 4: Revisão de qualidade** — extrair 10 stills espaçados (`--frame` a cada ~150) e revisar contra o checklist: word-by-word fluido, zooms sem pixelar, toggle/digitação/cronômetro críveis, paleta 100% laranja/preto, sem elemento estático "morto" por mais de 40 frames.

- [ ] **Step 5: Remover compositions Dev*** do Root, commit final

```bash
git add motion-stories && git commit -m "feat(motion-stories): timeline master + render final stories"
```

---

## Riscos e mitigação

- **Coordenadas de cursor/zoom**: dependem do layout renderizado — sempre calibrar via stills (Tasks 10-13 já preveem iteração).
- **Emoji no render headless**: se 🙌/🍊 renderizarem como tofu no Linux/CI, trocar por SVG inline; no macOS local renderiza nativo.
- **Fonte Geist via Google Fonts**: se `@remotion/google-fonts/Geist` não existir na versão, fallback: baixar .woff2 e usar local-fonts (`@remotion/fonts`).
- **Performance de render**: blur pesado (LightSweep, KineticText) pode deixar render lento — aceitável; se passar de ~15min, reduzir blur de 40px pra 24px.
