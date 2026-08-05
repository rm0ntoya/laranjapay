# Vídeo YouTube Créditos Infinitos Lovable — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir uma composição Remotion `YTLovable` (1920x1080, 30fps, 4500 frames) que apresenta a feature Créditos Infinitos Lovable do LaranjaPay com mockups fiéis da tela `/app/lovable`, digitação em teclado visível, revenda por link e CTA final.

**Architecture:** Nova composição registrada em `motion-stories/src/Root.tsx`, com todo o código novo isolado em `motion-stories/src/yt/`. Componentes de UI (`yt/ui/`) são puros e burros — recebem props de estado e nunca chamam `useCurrentFrame`. As cenas (`yt/scenes/`) traduzem frame → props e controlam câmera/cursor. Marcos de frame centralizados em `yt/lib/timings-yt.ts`, fonte única também do roteiro de narração.

**Tech Stack:** Remotion 4.0.490, React 19.2.3, TypeScript 5.9.3, Tailwind v4 (via `@remotion/tailwind-v4`), `@remotion/google-fonts` (Geist / Geist Mono), `@remotion/transitions`, vitest 4.

**Spec:** `docs/superpowers/specs/2026-08-04-video-youtube-lovable-design.md`

## Global Constraints

- Todo o trabalho acontece em `motion-stories/`. **Nenhum arquivo de `src/` do produto (raiz do repo) pode ser modificado** — `src/routes/app.lovable.tsx` é só fonte de leitura.
- O único arquivo compartilhado que pode ser tocado é `motion-stories/src/Root.tsx`, e **só por adição** de uma nova `<Composition>`. A composição `StoriesLaranjaPay` (1080x1920) não muda.
- Não reusar `src/components/DesktopWindow.tsx` nem nada de `src/ui/` — `TempKeyUI` e `WhatsAppUI` têm 1080x1920 hardcoded.
- Reusar sem alterar: `src/components/{Camera,Cursor,Caret,KineticText,Toast,RollingNumber,Background,LightSweep}.tsx`, `src/lib/{anim,theme,format}.ts`.
- Composição: `id="YTLovable"`, `width={1920}`, `height={1080}`, `fps={30}`, `durationInFrames={TOTAL_YT}` com `TOTAL_YT = 4500`.
- Paleta permitida, exclusivamente: `#050505` (fundo), `#FF6A00` e `#FF8A1F` (marca), `#ff8a3d` (ícones), branco em opacidade `/70 /50 /35 /25`, `#34d399` (só sucesso), `#ef4444`/`red-400` (só destrutivo, no botão de excluir). **Zero azul, zero roxo** — inclusive nos mockups do Lovable, que ficam em cinza neutro.
- Claim obrigatório e literal: criar conta e usar a extensão é **R$ 0 / 100% grátis**; a taxa de **20%** existe **só na revenda** e precisa aparecer na tela em Y11. Nunca escrever "sem taxa nenhuma" em lugar nenhum.
- Aritmética da revenda no vídeo: `R$ 97,00` → taxa `R$ 19,40` → recebe `R$ 77,60`. Bate com `Math.ceil((valorCents * feeBps) / 10000)`, `feeBps = 2000`.
- Dados fictícios fixos usados no vídeo: e-mail `cliente@exemplo.com`, nome `João Silva`, senha `Xk7#mQ2p`, slug `laranja.site/pay/creditos-lovable`.
- Estilo de código: aspas simples em TS/TSX, `bracketSpacing` do prettier é `true` mas os componentes existentes escrevem `{fps}` sem espaço — siga o arquivo vizinho. `React.FC<Props>` com `type Props = {...}`. Comentários em português explicando o *porquê*, como nos arquivos existentes.
- Estilo: `style` inline é o padrão (é o que os blocos de código deste plano usam e o que `components/Toast.tsx`, `Camera`, `Cursor` já fazem). `className` Tailwind é permitido para forma pura — `rounded-2xl`, `rounded-3xl`, `border border-white/[0.08]`, `flex`, `overflow-hidden` — como em `DesktopWindow.tsx`. O que importa é o resultado visual bater com as classes reais do produto, não o mecanismo. Nunca misturar os dois para a mesma propriedade no mesmo elemento.
- Cada task termina com `npm run lint` (roda `eslint src && tsc`) verde dentro de `motion-stories/`.
- Frases de UI copiadas do produto são **literais**, incluindo acentuação e travessões. Nenhuma paráfrase.

---

## File Structure

```
motion-stories/src/
  Root.tsx                        # MODIFICAR: + <Composition id="YTLovable" .../>
  yt/
    VideoYT.tsx                   # TransitionSeries das 15 cenas + LightSweep
    lib/
      timings-yt.ts               # TY (15 cenas com marcos) + TOTAL_YT = 4500
      layout.ts                   # geometria do browser + toScreen() + POIs
      roteiro.ts                  # beats de narração (texto + cena + frames)
      __tests__/timings-yt.test.ts
      __tests__/roteiro.test.ts
      __tests__/fee.test.ts
    ui/
      atoms.tsx                   # GlassCard, SectionLabel, FieldLabel, Input, Select, PrimaryButton, OutlineButton, Chip
      BrowserChrome.tsx           # moldura de navegador 16:9
      LovablePageUI.tsx           # header + banner + slots dos cards
      ContasCardUI.tsx            # "Minhas contas" + senha + lista de contas
      LinksCardUI.tsx             # "Links de revenda" + cálculo de taxa + lista
      KeyboardUI.tsx              # teclado com tecla acesa
      ExtensionPopupUI.tsx        # popup Chrome da extensão
      LovableAppUI.tsx            # tela do Lovable + contador de créditos
      CheckoutUI.tsx              # checkout /pay/<slug> do comprador
    scenes/
      Y01Hook.tsx        Y02Problema.tsx    Y03Solucao.tsx
      Y04Passo1.tsx      Y05AbrirPainel.tsx Y06CriarConta.tsx
      Y07Senha.tsx       Y08Passo2.tsx      Y09Extensao.tsx
      Y10Vender.tsx      Y11LinkRevenda.tsx Y12Venda.tsx
      Y13Gerenciar.tsx   Y14Recap.tsx       Y15CTA.tsx
      Interstitial.tsx            # componente compartilhado por Y04/Y08/Y10
  ROTEIRO-YT-LOVABLE.md           # gerado pelo script, commitado
scripts/
  gen-roteiro.ts                  # timings-yt + roteiro → markdown com timecodes
```

**Responsabilidades:**

- `lib/timings-yt.ts` — só números e comentários. Nenhum import de React.
- `lib/layout.ts` — só geometria. Converte coordenadas locais do viewport do browser em coordenadas de tela (pré-câmera), e exporta os POIs nomeados que as cenas miram.
- `ui/*` — **puros**: nenhum hook do Remotion (`useCurrentFrame`, `useVideoConfig`, `spring`). Recebem estado por props. É permitido chamar `interpolate()` sobre um `progress` recebido por prop — é exatamente o que `components/Toast.tsx` já faz.
- `scenes/*` — únicos lugares com hooks de frame. Cada cena consome frame **relativo** (0..dur-1), como as cenas S01–S10 existentes.

---

## Convenção de geometria (vale pra todas as cenas de browser)

Definida na Task 2 e usada por Y05, Y06, Y07, Y09, Y11, Y12, Y13:

- Tela: 1920x1080. Centro: `SCREEN_CENTER = {x: 960, y: 540}`.
- Janela do browser: `WINDOW_LEFT = 80`, `WINDOW_TOP = 56`, `WINDOW_WIDTH = 1760`, barra do navegador `CHROME_BAR = 72`.
- Viewport (área de conteúdo): começa em `y = WINDOW_TOP + CHROME_BAR = 128`, largura 1760.
- O conteúdo da página é autorado em coordenadas locais do viewport (0,0 = canto superior esquerdo do viewport) e renderizado **sem escala interna**. `toScreen(localX, localY)` soma os offsets.
- A `Camera` envolve janela **e** cursor, exatamente como `S03SaqueConfig`. Para centralizar um POI: `camX = SCREEN_CENTER.x - poi.x`, `camY = SCREEN_CENTER.y - poi.y`.
- Regra de cursor herdada de `lib/timings.ts`: o click acontece **no mínimo 15 frames depois** de o cursor chegar ao alvo. Nunca `chegada === click`.

---

## Task 1: Scaffold — timings, composição e cenas-esqueleto

**Files:**
- Create: `motion-stories/src/yt/lib/timings-yt.ts`
- Create: `motion-stories/src/yt/lib/__tests__/timings-yt.test.ts`
- Create: `motion-stories/src/yt/VideoYT.tsx`
- Create: `motion-stories/src/yt/scenes/Placeholder.tsx`
- Modify: `motion-stories/src/Root.tsx`

**Interfaces:**
- Consumes: nada.
- Produces: `TY` (objeto com as 15 cenas, cada uma `{start: number; dur: number}` + marcos internos), `TOTAL_YT = 4500`, componente `VideoYT`.

- [ ] **Step 1: Escrever o teste que falha**

Criar `motion-stories/src/yt/lib/__tests__/timings-yt.test.ts`:

```ts
// @vitest-environment node
import {describe, it, expect} from 'vitest';
import {TY, TOTAL_YT, YT_SCENES} from '../timings-yt';

describe('timings-yt', () => {
  it('15 cenas registradas', () => {
    expect(YT_SCENES).toHaveLength(15);
  });

  it('cenas contíguas, sem gap nem sobreposição', () => {
    for (let i = 1; i < YT_SCENES.length; i++) {
      expect(YT_SCENES[i].start).toBe(YT_SCENES[i - 1].start + YT_SCENES[i - 1].dur);
    }
  });

  it('soma fecha em TOTAL_YT', () => {
    const soma = YT_SCENES.reduce((acc, s) => acc + s.dur, 0);
    expect(soma).toBe(4500);
    expect(TOTAL_YT).toBe(4500);
    expect(YT_SCENES[14].start + YT_SCENES[14].dur).toBe(TOTAL_YT);
  });

  it('todo marco interno cai dentro de [0, dur]', () => {
    for (const [id, cena] of Object.entries(TY)) {
      for (const [marco, valor] of Object.entries(cena)) {
        if (marco === 'start' || marco === 'dur') continue;
        expect(typeof valor).toBe('number');
        expect(valor as number).toBeGreaterThanOrEqual(0);
        expect(valor as number).toBeLessThanOrEqual(cena.dur);
      }
    }
    expect(Object.keys(TY)).toHaveLength(15);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

```bash
cd motion-stories && npx vitest run src/yt/lib/__tests__/timings-yt.test.ts
```

Esperado: FAIL — `Cannot find module '../timings-yt'`.

- [ ] **Step 3: Escrever `timings-yt.ts`**

Criar `motion-stories/src/yt/lib/timings-yt.ts`:

```ts
// Marcos de frame do vídeo YouTube (1920x1080, 30fps, 4500 frames = 2min30).
// Mesma convenção da composição vertical (lib/timings.ts): cada cena tem
// {start, dur} ABSOLUTOS; todo marco interno é RELATIVO ao início da cena.
// Esta tabela é a fonte única — o roteiro de narração é gerado a partir dela.

export const TY = {
  // Y01 — Hook kinetic text (0–150)
  y01: {
    start: 0,
    dur: 150,
    caretStart: 0,
    linha1Start: 12, // "CRÉDITOS INFINITOS"
    linha2Start: 30, // "NO LOVABLE"
    linha3Start: 52, // "DE GRAÇA"
    logoStart: 80,
  },

  // Y02 — O problema: créditos acabando (150–330)
  y02: {
    start: 150,
    dur: 180,
    appEnterEnd: 20,
    counter12: 25, // contador em 12
    counter3: 60, // cai pra 3
    counter0: 95, // cai pra 0
    paywallStart: 110, // modal "Upgrade to continue" desliza
    desaturateStart: 130, // cena perde cor
    overlayStart: 145, // legenda "acabou de novo."
    zoomStart: 90, // câmera fecha no contador
  },

  // Y03 — A solução: extensão + créditos infinitos (330–540)
  y03: {
    start: 330,
    dur: 210,
    flashStart: 0, // flash laranja devolve a cor
    splitStart: 12, // painéis esquerda/direita entram
    popupConnected: 45, // popup vira "Conectado"
    infinityStart: 70, // contador 0 → ∞
    seloStart: 110, // selo "R$ 0,00 · 100% GRÁTIS" crava
    holdStart: 140,
  },

  // Y04 — Interstitial "PASSO 01 · CRIAR SUA CONTA" (540–630)
  y04: {
    start: 540,
    dur: 90,
    eyebrowStart: 0,
    headingStart: 8,
    progressStart: 20,
    zoomThroughStart: 68, // saída zoom-through pra Y05
  },

  // Y05 — Abrir o painel (630–870)
  y05: {
    start: 630,
    dur: 240,
    windowEnterEnd: 30, // janela entra de baixo, blur → foco
    urlTypeStart: 34, // digita laranja.site/app/lovable
    urlTypeEnd: 96,
    enterFrame: 102, // Enter
    skeletonEnd: 126, // skeleton → conteúdo
    panBannerStart: 132, // pana pelo banner
    panContasStart: 186, // desce até o card "Minhas contas"
    holdStart: 220,
  },

  // Y06 — Criar conta (870–1380) — cena âncora do vídeo
  y06: {
    start: 870,
    dur: 510,
    zoomCardEnd: 24, // fecha em 1.5x no card
    cursorEmailEnd: 40, // cursor chega no campo E-mail
    keyboardEnterEnd: 46, // teclado sobe do rodapé
    emailClick: 58, // click no campo (>=15f depois da chegada)
    typeEmailStart: 66,
    typeEmailEnd: 168, // "cliente@exemplo.com"
    tabToNome: 178,
    typeNomeStart: 186,
    typeNomeEnd: 236, // "João Silva"
    cursorSelectEnd: 258, // cursor chega no select Validade
    selectClick: 276, // abre dropdown
    dropdownOpenEnd: 292,
    optionHover: 306, // hover em "Vitalício"
    optionClick: 324, // escolhe "Vitalício"
    keyboardExitEnd: 344, // teclado desce
    cursorButtonEnd: 366, // cursor chega no botão "Criar conta"
    buttonEnabled: 324, // botão sai de disabled no mesmo frame da escolha
    criarClick: 390, // click (>=15f depois da chegada)
    spinnerEnd: 414, // spinner de 24 frames
    toastStart: 416, // toast "Conta criada"
    toastEnd: 486,
    holdStart: 470,
  },

  // Y07 — A senha gerada (1380–1650)
  y07: {
    start: 1380,
    dur: 270,
    blocoRevealEnd: 26, // bloco laranja abre por altura
    zoomCredEnd: 62, // zoom 1.8x na linha da credencial
    avisoPulseStart: 70, // aviso da chave pulsa
    cursorCopyEnd: 130, // cursor chega no ícone copiar
    copyClick: 150, // click
    copiedStart: 154, // ícone vira ✓ verde
    toastStart: 156, // toast "Credencial copiada"
    toastEnd: 226,
    pullbackStart: 210,
  },

  // Y08 — Interstitial "PASSO 02 · USAR A EXTENSÃO" (1650–1740)
  y08: {
    start: 1650,
    dur: 90,
    eyebrowStart: 0,
    headingStart: 8,
    progressStart: 20,
    zoomThroughStart: 68,
  },

  // Y09 — Extensão em ação (1740–2190)
  y09: {
    start: 1740,
    dur: 450,
    cursorDownloadEnd: 26,
    downloadClick: 44,
    downloadBarEnd: 92, // barra 0 → 100%
    popupEnterEnd: 116, // popup ancora na toolbar
    typeLoginStart: 124,
    typeLoginEnd: 208, // e-mail + senha mascarada
    entrarClick: 226,
    spinnerEnd: 250,
    connectedStart: 252, // "Conectado"
    cutLovable: 286, // corta pra tela do Lovable
    infinityStart: 310, // contador 0 → ∞ com bloom
    promptTypeStart: 350,
    promptTypeEnd: 410,
    holdStart: 420,
  },

  // Y10 — Interstitial "E DÁ PRA VENDER ISSO." (2190–2280)
  y10: {
    start: 2190,
    dur: 90,
    eyebrowStart: 0,
    headingStart: 8,
    progressStart: 20,
    zoomThroughStart: 68,
  },

  // Y11 — Link de revenda (2280–2880)
  y11: {
    start: 2280,
    dur: 600,
    scrollEnd: 60, // scroll até o card "Links de revenda"
    cursorValorEnd: 92,
    valorClick: 112,
    typeValorStart: 120,
    typeValorEnd: 168, // "97,00"
    calcStart: 176, // linha de cálculo aparece
    calcRollEnd: 236, // RollingNumber conta até 97,00 / 77,60
    cursorValidadeEnd: 268,
    validadeClick: 288,
    validadeChosen: 320, // "30 dias"
    cursorGerarEnd: 356,
    gerarClick: 380,
    spinnerEnd: 404,
    toastStart: 406, // "Link criado e copiado"
    toastEnd: 476,
    linhaListaStart: 420, // linha nova entra na lista
    zoomLinkEnd: 500, // zoom na URL do link
    holdStart: 540,
  },

  // Y12 — A venda acontecendo (2880–3300)
  y12: {
    start: 2880,
    dur: 420,
    checkoutEnterEnd: 30, // checkout do comprador entra
    qrStart: 40,
    pagoStart: 110, // "PAGO"
    cutPainelStart: 150, // volta pro painel do vendedor
    toastVendaStart: 165,
    envelopeStart: 200, // e-mail voando pro comprador
    envelopeEnd: 260,
    linhaVendaStart: 270, // linha "Venda · Sem dispositivo" entra
    legendaStart: 320, // legenda sobre vínculo de dispositivo
    holdStart: 380,
  },

  // Y13 — Gerenciar contas (3300–3750)
  y13: {
    start: 3300,
    dur: 450,
    hoverLinhaStart: 20,
    botoesStaggerStart: 30,
    cursor30End: 70,
    click30: 90, // "+30 dias"
    dataRollEnd: 130, // 04/09 → 04/10
    cursorVitaliciaEnd: 170,
    clickVitalicia: 190,
    infinityDataEnd: 226,
    cursorDesvincularEnd: 266,
    clickDesvincular: 286,
    correnteEnd: 330, // chip vira "Sem dispositivo"
    pullbackStart: 380,
  },

  // Y14 — Recap bento (3750–4200)
  y14: {
    start: 3750,
    dur: 450,
    card1Start: 10,
    card2Start: 24,
    card3Start: 38,
    card4Start: 52,
    tiltStart: 70,
    holdStart: 380,
  },

  // Y15 — CTA final (4200–4500)
  y15: {
    start: 4200,
    dur: 300,
    beamsConvergeStart: 0,
    logoStart: 14,
    urlStart: 46,
    setaStart: 80,
    subStart: 104,
    fadeToBlackStart: 285, // últimos 15 frames
  },
} as const;

export const YT_SCENES = [
  TY.y01, TY.y02, TY.y03, TY.y04, TY.y05,
  TY.y06, TY.y07, TY.y08, TY.y09, TY.y10,
  TY.y11, TY.y12, TY.y13, TY.y14, TY.y15,
];

export const TOTAL_YT = 4500;
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

```bash
cd motion-stories && npx vitest run src/yt/lib/__tests__/timings-yt.test.ts
```

Esperado: PASS, 4 testes.

- [ ] **Step 5: Criar a cena-esqueleto**

Criar `motion-stories/src/yt/scenes/Placeholder.tsx`:

```tsx
import {AbsoluteFill} from 'remotion';
import {Background} from '../../components/Background';
import {fontMono} from '../../lib/theme';

type PlaceholderProps = {
  id: string;
};

/**
 * Cena temporária do scaffold: marca visualmente qual slot da timeline está
 * ocupado antes da cena real existir. Cada task substitui um destes.
 */
export const Placeholder: React.FC<PlaceholderProps> = ({id}) => (
  <AbsoluteFill>
    <Background />
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
      <span style={{fontFamily: fontMono, fontSize: 96, color: 'white', opacity: 0.35}}>
        {id}
      </span>
    </AbsoluteFill>
  </AbsoluteFill>
);
```

- [ ] **Step 6: Criar `VideoYT.tsx` com as 15 sequências**

Criar `motion-stories/src/yt/VideoYT.tsx`:

```tsx
import {TransitionSeries} from '@remotion/transitions';
import {TY, TOTAL_YT} from './lib/timings-yt';
import {Placeholder} from './scenes/Placeholder';

export {TOTAL_YT};

// Igual à composição vertical: os cortes usam TransitionSeries.Overlay (que
// NÃO encurta a timeline), então a soma das Sequence continua 4500. Os
// overlays de LightSweep entram na Task 17, junto com o wiring final.
export const VideoYT = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={TY.y01.dur}>
      <Placeholder id="Y01" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y02.dur}>
      <Placeholder id="Y02" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y03.dur}>
      <Placeholder id="Y03" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y04.dur}>
      <Placeholder id="Y04" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y05.dur}>
      <Placeholder id="Y05" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y06.dur}>
      <Placeholder id="Y06" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y07.dur}>
      <Placeholder id="Y07" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y08.dur}>
      <Placeholder id="Y08" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y09.dur}>
      <Placeholder id="Y09" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y10.dur}>
      <Placeholder id="Y10" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y11.dur}>
      <Placeholder id="Y11" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y12.dur}>
      <Placeholder id="Y12" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y13.dur}>
      <Placeholder id="Y13" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y14.dur}>
      <Placeholder id="Y14" />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y15.dur}>
      <Placeholder id="Y15" />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);
```

- [ ] **Step 7: Registrar a composição no `Root.tsx`**

Modificar `motion-stories/src/Root.tsx` — apenas adicionar imports e a segunda `<Composition>`, sem tocar na primeira:

```tsx
import './style.css';
import { Composition } from 'remotion';
import { Video, TOTAL_FRAMES } from './Video';
import { VideoYT, TOTAL_YT } from './yt/VideoYT';

export const RemotionRoot = () => (
  <>
    <Composition
      id="StoriesLaranjaPay"
      component={Video}
      durationInFrames={TOTAL_FRAMES}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="YTLovable"
      component={VideoYT}
      durationInFrames={TOTAL_YT}
      fps={30}
      width={1920}
      height={1080}
    />
  </>
);
```

- [ ] **Step 8: Verificar que a composição renderiza**

```bash
cd motion-stories && npx remotion still YTLovable out/check-y01.png --frame=75
npx remotion still YTLovable out/check-y15.png --frame=4400
```

Esperado: dois PNGs 1920x1080; o primeiro mostra "Y01", o segundo "Y15". Abrir e conferir visualmente.

- [ ] **Step 9: Lint**

```bash
cd motion-stories && npm run lint
```

Esperado: sem erros.

- [ ] **Step 10: Commit**

```bash
git add motion-stories/src/yt motion-stories/src/Root.tsx
git commit -m "feat(yt): scaffold da composição YTLovable 1920x1080/4500f

Timings das 15 cenas com teste de contiguidade, cenas-esqueleto e registro
da composição. A composição vertical não foi alterada.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 2: Geometria + átomos de UI

**Files:**
- Create: `motion-stories/src/yt/lib/layout.ts`
- Create: `motion-stories/src/yt/ui/atoms.tsx`
- Create: `motion-stories/src/yt/ui/BrowserChrome.tsx`

**Interfaces:**
- Consumes: `C`, `fontMono`, `fontSans` de `../../lib/theme`.
- Produces:
  - `layout.ts`: `SCREEN_CENTER = {x: 960, y: 540}`, `WINDOW_LEFT = 80`, `WINDOW_TOP = 56`, `WINDOW_WIDTH = 1760`, `CHROME_BAR = 72`, `VIEWPORT_TOP = 128`, `VIEWPORT_HEIGHT = 896`, `toScreen(localX: number, localY: number): {x: number; y: number}`, `camTo(poi: {x,y}): {x: number; y: number}`.
  - `atoms.tsx`: `GlassCard`, `SectionLabel`, `FieldLabel`, `Field`, `SelectField`, `PrimaryButton`, `OutlineButton`, `Chip`, `Divider` — todos `React.FC` puros.
  - `BrowserChrome.tsx`: `BrowserChrome: React.FC<{url: string; caret?: boolean; loading?: boolean; children: ReactNode}>`.

- [ ] **Step 1: Escrever `layout.ts`**

```ts
// Geometria compartilhada por todas as cenas de browser (Y05, Y06, Y07,
// Y09, Y11, Y12, Y13). Tudo aqui é constante — nenhuma dependência de frame.
//
// Convenção: o conteúdo da página é autorado em coordenadas LOCAIS do
// viewport (0,0 = canto superior esquerdo da área de conteúdo, abaixo da
// barra do navegador) e renderizado sem escala interna. toScreen() converte
// local → tela. A lição da S03SaqueConfig vale aqui: se o offset da barra
// não entrar na conta, todo alvo de cursor fica alguns dezenas de px alto
// demais e o ripple do clique renderiza fora do elemento.

export const SCREEN_W = 1920;
export const SCREEN_H = 1080;
export const SCREEN_CENTER = {x: SCREEN_W / 2, y: SCREEN_H / 2};

export const WINDOW_LEFT = 80;
export const WINDOW_TOP = 56;
export const WINDOW_WIDTH = 1760;
export const CHROME_BAR = 72; // altura da barra do navegador (abas + URL)

export const VIEWPORT_TOP = WINDOW_TOP + CHROME_BAR; // 128
export const VIEWPORT_W = WINDOW_WIDTH; // 1760
export const VIEWPORT_H = 896; // 128 + 896 = 1024, sobra 56px de respiro

export const toScreen = (localX: number, localY: number) => ({
  x: WINDOW_LEFT + localX,
  y: VIEWPORT_TOP + localY,
});

/**
 * Translate que, depois do scale(zoom) em torno do centro da tela, deixa
 * `poi` exatamente no centro do quadro. Independente do zoom — mesma
 * fórmula usada na S03SaqueConfig.
 */
export const camTo = (poi: {x: number; y: number}) => ({
  x: SCREEN_CENTER.x - poi.x,
  y: SCREEN_CENTER.y - poi.y,
});
```

- [ ] **Step 2: Escrever `atoms.tsx`**

Classes copiadas de `src/routes/app.lovable.tsx` (`labelCls`, `inputCls`, `selectCls`, `GlassCard`, `SectionLabel`) do produto:

```tsx
import type {PropsWithChildren, ReactNode} from 'react';
import {C, fontMono, fontSans} from '../../lib/theme';

/**
 * Átomos de UI que espelham os componentes reais de /app/lovable. Puros:
 * nenhum hook do Remotion. Estados (foco, hover, disabled) chegam por prop
 * porque quem anima é a cena.
 */

export const GlassCard: React.FC<PropsWithChildren<{width?: number}>> = ({
  width,
  children,
}) => (
  <div
    className="rounded-3xl border border-white/[0.08] p-7"
    style={{
      width,
      fontFamily: fontSans,
      background: 'rgba(255,255,255,0.02)',
      backdropFilter: 'blur(20px)',
      boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25)',
    }}
  >
    {children}
  </div>
);

export const SectionLabel: React.FC<PropsWithChildren> = ({children}) => (
  <span
    className="uppercase"
    style={{
      fontFamily: fontMono,
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: '0.2em',
      color: 'rgba(255,255,255,0.85)',
    }}
  >
    {children}
  </span>
);

export const FieldLabel: React.FC<PropsWithChildren> = ({children}) => (
  <span
    className="mb-1.5 block uppercase"
    style={{
      fontFamily: fontMono,
      fontSize: 11,
      letterSpacing: '0.1em',
      color: 'rgba(255,255,255,0.5)',
    }}
  >
    {children}
  </span>
);

type FieldProps = {
  label: ReactNode;
  value: string;
  placeholder: string;
  focused?: boolean;
  caret?: ReactNode;
  width?: number;
};

export const Field: React.FC<FieldProps> = ({
  label,
  value,
  placeholder,
  focused = false,
  caret,
  width,
}) => (
  <label className="block" style={{width}}>
    <FieldLabel>{label}</FieldLabel>
    <div
      className="rounded-xl px-4"
      style={{
        height: 44,
        display: 'flex',
        alignItems: 'center',
        fontFamily: fontSans,
        fontSize: 15,
        background: 'rgba(0,0,0,0.3)',
        border: `1px solid ${focused ? C.brand : 'rgba(255,255,255,0.1)'}`,
        boxShadow: focused ? `0 0 0 4px rgba(255,106,0,0.15)` : 'none',
        color: value ? 'white' : 'rgba(255,255,255,0.3)',
      }}
    >
      {value || placeholder}
      {caret}
    </div>
  </label>
);

type SelectFieldProps = {
  label: ReactNode;
  value: string;
  open?: boolean;
  options?: string[];
  hoveredOption?: string | null;
  width?: number;
};

export const SelectField: React.FC<SelectFieldProps> = ({
  label,
  value,
  open = false,
  options = [],
  hoveredOption = null,
  width,
}) => (
  <label className="block" style={{width, position: 'relative'}}>
    <FieldLabel>{label}</FieldLabel>
    <div
      className="rounded-xl px-4"
      style={{
        height: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontFamily: fontSans,
        fontSize: 15,
        background: 'rgba(0,0,0,0.3)',
        border: `1px solid ${open ? C.brand : 'rgba(255,255,255,0.1)'}`,
        color: 'white',
      }}
    >
      {value}
      <span style={{color: 'rgba(255,255,255,0.35)'}}>▾</span>
    </div>
    {open ? (
      <div
        className="rounded-xl border border-white/[0.1] overflow-hidden"
        style={{
          position: 'absolute',
          top: 74,
          left: 0,
          width: '100%',
          background: '#0d0906',
          boxShadow: '0 30px 80px -20px rgba(0,0,0,0.9)',
          zIndex: 20,
        }}
      >
        {options.map((opt) => (
          <div
            key={opt}
            style={{
              padding: '10px 16px',
              fontFamily: fontSans,
              fontSize: 15,
              color: opt === hoveredOption ? 'white' : 'rgba(255,255,255,0.6)',
              background:
                opt === hoveredOption ? 'rgba(255,106,0,0.15)' : 'transparent',
            }}
          >
            {opt}
          </div>
        ))}
      </div>
    ) : null}
  </label>
);

type ButtonProps = PropsWithChildren<{
  disabled?: boolean;
  pressed?: boolean;
  width?: number;
}>;

export const PrimaryButton: React.FC<ButtonProps> = ({
  disabled = false,
  pressed = false,
  width,
  children,
}) => (
  <div
    style={{
      height: 44,
      width,
      padding: '0 20px',
      borderRadius: 12,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      fontFamily: fontSans,
      fontSize: 15,
      fontWeight: 600,
      color: disabled ? 'rgba(255,255,255,0.35)' : '#050505',
      background: disabled
        ? 'rgba(255,255,255,0.08)'
        : `linear-gradient(90deg, ${C.brand} 0%, #FF8A1F 100%)`,
      boxShadow: disabled ? 'none' : '0 0 30px rgba(255,106,0,0.35)',
      transform: `scale(${pressed ? 0.97 : 1})`,
    }}
  >
    {children}
  </div>
);

export const OutlineButton: React.FC<ButtonProps> = ({
  disabled = false,
  pressed = false,
  children,
}) => (
  <div
    style={{
      height: 34,
      padding: '0 12px',
      borderRadius: 10,
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      fontFamily: fontSans,
      fontSize: 13,
      color: disabled ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.8)',
      border: '1px solid rgba(255,255,255,0.12)',
      background: 'rgba(255,255,255,0.04)',
      transform: `scale(${pressed ? 0.96 : 1})`,
    }}
  >
    {children}
  </div>
);

export const Chip: React.FC<PropsWithChildren<{tone?: 'neutral' | 'brand' | 'ok'}>> = ({
  tone = 'neutral',
  children,
}) => {
  const color =
    tone === 'ok' ? C.ok : tone === 'brand' ? C.accent : 'rgba(255,255,255,0.5)';
  return (
    <span
      className="rounded-full uppercase"
      style={{
        fontFamily: fontMono,
        fontSize: 10,
        letterSpacing: '0.08em',
        padding: '3px 8px',
        color,
        background: `color-mix(in srgb, ${color} 15%, transparent)`,
      }}
    >
      {children}
    </span>
  );
};

export const Divider: React.FC = () => (
  <div style={{height: 1, background: 'rgba(255,255,255,0.06)', margin: '20px 0'}} />
);
```

- [ ] **Step 3: Escrever `BrowserChrome.tsx`**

```tsx
import type {ReactNode} from 'react';
import {Lock} from 'lucide-react';
import {fontMono, fontSans} from '../../lib/theme';
import {CHROME_BAR, VIEWPORT_H, VIEWPORT_W, WINDOW_WIDTH} from '../lib/layout';

type BrowserChromeProps = {
  url: string;
  caret?: ReactNode;
  children: ReactNode;
};

/**
 * Moldura de navegador 16:9. Estática por definição — entrada/blur/câmera
 * são responsabilidade da cena. `url` já vem com o texto parcial quando a
 * cena está simulando digitação; `caret` é o <Caret/> renderizado pela cena.
 */
export const BrowserChrome: React.FC<BrowserChromeProps> = ({url, caret, children}) => (
  <div
    className="rounded-2xl overflow-hidden border border-white/[0.08]"
    style={{
      width: WINDOW_WIDTH,
      background: '#0a0705',
      boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25), 0 40px 120px -30px rgba(0,0,0,0.85)',
    }}
  >
    <div
      className="flex items-center gap-4 px-5 border-b border-white/[0.06]"
      style={{height: CHROME_BAR, background: '#0d0906'}}
    >
      <div className="flex items-center gap-2">
        {['#ff5f57', '#febc2e', '#28c840'].map((bg) => (
          <span key={bg} style={{width: 12, height: 12, borderRadius: '50%', background: bg}} />
        ))}
      </div>
      <div
        className="rounded-lg flex items-center gap-2 px-4"
        style={{
          height: 36,
          flex: 1,
          maxWidth: 720,
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <Lock size={13} style={{color: 'rgba(255,255,255,0.35)'}} />
        <span style={{fontFamily: fontMono, fontSize: 14, color: 'rgba(255,255,255,0.75)'}}>
          {url}
        </span>
        {caret}
      </div>
      <span style={{fontFamily: fontSans, fontSize: 13, color: 'rgba(255,255,255,0.25)'}}>
        LaranjaPay
      </span>
    </div>
    <div style={{width: VIEWPORT_W, height: VIEWPORT_H, overflow: 'hidden', position: 'relative'}}>
      {children}
    </div>
  </div>
);
```

- [ ] **Step 4: Verificação visual isolada**

Trocar temporariamente `Placeholder id="Y05"` em `VideoYT.tsx` por um `BrowserChrome url="laranja.site/app/lovable"` com um `<div>` vazio dentro, renderizar o still e conferir alinhamento:

```bash
cd motion-stories && npx remotion still YTLovable out/check-chrome.png --frame=700
```

Esperado: janela centrada horizontalmente (margem de 80px de cada lado), barra de 72px, área de conteúdo escura de 1760x896. Desfazer a troca depois de conferir.

- [ ] **Step 5: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt/lib/layout.ts motion-stories/src/yt/ui
git commit -m "feat(yt): geometria do browser e átomos de UI

layout.ts centraliza a conversão local->tela (a mesma classe de bug de
offset que a S03 já pagou) e atoms.tsx espelha GlassCard/labels/inputs/
botões reais de /app/lovable.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 3: Mockup da página — `LovablePageUI` + `ContasCardUI`

**Files:**
- Create: `motion-stories/src/yt/ui/LovablePageUI.tsx`
- Create: `motion-stories/src/yt/ui/ContasCardUI.tsx`

**Interfaces:**
- Consumes: átomos da Task 2, `toScreen` da Task 2.
- Produces:
  - `LovablePageUI: React.FC<{scrollY?: number; children: ReactNode}>` — header + banner + slot dos cards; `scrollY` desloca o conteúdo (usado por Y11 pra rolar até o card de links).
  - `type ContaRow = {email: string; validade: string; origem: 'Manual' | 'Venda'; device: 'Dispositivo vinculado' | 'Sem dispositivo'}`
  - `ContasCardUI: React.FC<ContasCardProps>` com props `{email, nome, validade, focusField, caret, selectOpen, hoveredOption, botaoDisabled, botaoPressed, spinner, senha, senhaProgress, copied, contas, hoveredRow, pressedAction}`.
  - Constantes de POI exportadas de `ContasCardUI`: `POI_EMAIL`, `POI_NOME`, `POI_VALIDADE`, `POI_OPCAO_VITALICIO`, `POI_BOTAO_CRIAR`, `POI_COPIAR`, `POI_LINHA_ACOES` — cada uma `{x, y}` em coordenadas **locais do viewport**, calculadas a partir das constantes de layout do próprio arquivo (não chutadas).

- [ ] **Step 1: Escrever `LovablePageUI.tsx`**

```tsx
import type {ReactNode} from 'react';
import {Zap, Download, MessageCircle} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {PrimaryButton, OutlineButton} from './atoms';

type LovablePageUIProps = {
  scrollY?: number;
  children: ReactNode;
};

/**
 * Corpo de /app/lovable — PageHeader + banner de download + slot dos cards.
 * Textos copiados literalmente de src/routes/app.lovable.tsx. `scrollY`
 * translada o conteúdo pra cima (scroll simulado); a cena é quem anima.
 */
export const LovablePageUI: React.FC<LovablePageUIProps> = ({scrollY = 0, children}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      background: '#050505',
      transform: `translateY(${-scrollY}px)`,
      padding: '36px 80px',
      fontFamily: fontSans,
    }}
  >
    <h1 style={{fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em', color: 'white'}}>
      Créditos Infinitos Lovable
    </h1>
    <p style={{marginTop: 8, fontSize: 15, color: 'rgba(255,255,255,0.5)', maxWidth: 900}}>
      Crie contas com acesso ilimitado à extensão de créditos infinitos da Lovable e venda o
      acesso com links de revenda.
    </p>

    {/* Banner */}
    <div
      className="rounded-3xl border border-white/[0.08] overflow-hidden"
      style={{
        marginTop: 24,
        padding: 36,
        background:
          'radial-gradient(120% 140% at 15% 0%, rgba(255,106,0,0.35) 0%, rgba(5,5,5,0.9) 55%), #0a0705',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontFamily: fontMono,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: C.accent,
        }}
      >
        <Zap size={14} /> Extensão
      </div>
      <h2 style={{marginTop: 12, fontSize: 30, fontWeight: 700, color: 'white'}}>
        Créditos Infinitos Lovable
      </h2>
      <p style={{marginTop: 8, maxWidth: 560, fontSize: 15, color: 'rgba(255,255,255,0.7)'}}>
        Instale a extensão, entre com a conta gerada abaixo e desbloqueie créditos infinitos
        direto no Lovable.
      </p>
      <div style={{marginTop: 24, display: 'flex', gap: 12}}>
        <PrimaryButton>
          <Download size={16} /> Baixar Extensão
        </PrimaryButton>
        <OutlineButton>
          <MessageCircle size={14} /> Conversar WhatsApp
        </OutlineButton>
      </div>
    </div>

    <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: 24}}>
      {children}
    </div>
  </div>
);
```

- [ ] **Step 2: Escrever `ContasCardUI.tsx`**

```tsx
import type {ReactNode} from 'react';
import {UserPlus, KeyRound, Copy, Check, CalendarPlus, Unlink, Trash2} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {GlassCard, SectionLabel, Field, SelectField, PrimaryButton, OutlineButton} from './atoms';

export const VALIDADES = ['Vitalício', '7 dias', '30 dias', '90 dias', '365 dias', 'Personalizado…'];

export type ContaRow = {
  email: string;
  validade: string;
  origem: 'Manual' | 'Venda';
  device: 'Dispositivo vinculado' | 'Sem dispositivo';
};

type ContasCardUIProps = {
  email: string;
  nome: string;
  validade: string;
  focusField: 'none' | 'email' | 'nome';
  caret?: ReactNode;
  selectOpen?: boolean;
  hoveredOption?: string | null;
  botaoDisabled?: boolean;
  botaoPressed?: boolean;
  spinner?: boolean;
  senha?: {email: string; password: string} | null;
  senhaProgress?: number; // 0-1, dirige o reveal de altura do bloco laranja
  copied?: boolean;
  contas?: ContaRow[];
  hoveredRow?: number | null;
  pressedAction?: 'mais30' | 'vitalicia' | 'desvincular' | null;
};

// Geometria interna do card, em coordenadas LOCAIS do viewport. O card
// começa em (80, 452) dentro da página (padding 36/80 + header ~92 +
// banner ~300 + gap 24). Todo POI abaixo é derivado destas constantes —
// nunca medido "no olho" em cima de um screenshot.
const CARD_LEFT = 80;
const CARD_TOP = 452;
const PAD = 28;
const ROW_TOP = CARD_TOP + PAD + 86; // título + subtítulo + margem
const FIELD_CY = ROW_TOP + 22 + 44 / 2; // label(22) + metade da altura do input
const COL_EMAIL = CARD_LEFT + PAD + 210;
const COL_NOME = CARD_LEFT + PAD + 640;
const COL_VALIDADE = CARD_LEFT + PAD + 1010;
const COL_BOTAO = CARD_LEFT + PAD + 1300;

export const POI_EMAIL = {x: COL_EMAIL, y: FIELD_CY};
export const POI_NOME = {x: COL_NOME, y: FIELD_CY};
export const POI_VALIDADE = {x: COL_VALIDADE, y: FIELD_CY};
export const POI_OPCAO_VITALICIO = {x: COL_VALIDADE, y: FIELD_CY + 52};
export const POI_BOTAO_CRIAR = {x: COL_BOTAO, y: FIELD_CY};
export const POI_SENHA = {x: CARD_LEFT + PAD + 420, y: FIELD_CY + 150};
export const POI_COPIAR = {x: CARD_LEFT + PAD + 1290, y: FIELD_CY + 150};
export const POI_LINHA_ACOES = {x: CARD_LEFT + PAD + 1120, y: FIELD_CY + 300};

export const ContasCardUI: React.FC<ContasCardUIProps> = ({
  email,
  nome,
  validade,
  focusField,
  caret,
  selectOpen = false,
  hoveredOption = null,
  botaoDisabled = true,
  botaoPressed = false,
  spinner = false,
  senha = null,
  senhaProgress = 0,
  copied = false,
  contas = [],
  hoveredRow = null,
  pressedAction = null,
}) => (
  <GlassCard>
    <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
      <UserPlus size={16} style={{color: C.accent}} />
      <SectionLabel>Minhas contas</SectionLabel>
    </div>
    <p style={{marginTop: 6, fontSize: 14, color: 'rgba(255,255,255,0.5)'}}>
      Crie contas com acesso à extensão — manualmente ou pra revender via link.
    </p>

    <div style={{marginTop: 20, display: 'flex', alignItems: 'flex-end', gap: 12}}>
      <Field
        label="E-mail da conta"
        value={email}
        placeholder="cliente@exemplo.com"
        focused={focusField === 'email'}
        caret={focusField === 'email' ? caret : null}
        width={380}
      />
      <Field
        label={
          <>
            Nome{' '}
            <span style={{textTransform: 'none', letterSpacing: 0, color: 'rgba(255,255,255,0.3)'}}>
              (opcional)
            </span>
          </>
        }
        value={nome}
        placeholder="Nome do cliente"
        focused={focusField === 'nome'}
        caret={focusField === 'nome' ? caret : null}
        width={340}
      />
      <SelectField
        label="Validade"
        value={validade}
        open={selectOpen}
        options={VALIDADES}
        hoveredOption={hoveredOption}
        width={240}
      />
      <PrimaryButton disabled={botaoDisabled} pressed={botaoPressed}>
        {spinner ? (
          <span
            style={{
              width: 16,
              height: 16,
              borderRadius: '50%',
              border: '2px solid rgba(5,5,5,0.35)',
              borderTopColor: '#050505',
            }}
          />
        ) : (
          <UserPlus size={16} />
        )}
        Criar conta
      </PrimaryButton>
    </div>

    {senha ? (
      <div
        className="rounded-2xl"
        style={{
          marginTop: 20,
          padding: 16,
          overflow: 'hidden',
          border: '1px solid rgba(255,106,0,0.3)',
          background: 'rgba(255,106,0,0.08)',
          maxHeight: 130 * Math.min(1, Math.max(0, senhaProgress)),
          opacity: Math.min(1, senhaProgress * 1.6),
        }}
      >
        <p style={{display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'rgba(255,255,255,0.8)'}}>
          <KeyRound size={14} style={{color: C.accent, flexShrink: 0}} />
          Guarde a senha agora — ela não será exibida de novo e não existe recuperação.
        </p>
        <div
          className="rounded-xl"
          style={{
            marginTop: 10,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: 'rgba(0,0,0,0.3)',
            fontFamily: fontMono,
            fontSize: 14,
          }}
        >
          <span style={{color: 'rgba(255,255,255,0.8)'}}>{senha.email}</span>
          <span style={{color: 'rgba(255,255,255,0.25)'}}>·</span>
          <span style={{color: C.accent}}>{senha.password}</span>
          <span style={{marginLeft: 'auto', display: 'grid', placeItems: 'center', width: 28, height: 28}}>
            {copied ? (
              <Check size={15} style={{color: C.ok}} />
            ) : (
              <Copy size={15} style={{color: 'rgba(255,255,255,0.5)'}} />
            )}
          </span>
        </div>
      </div>
    ) : null}

    <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: 8}}>
      {contas.length === 0 ? (
        <div
          className="rounded-2xl"
          style={{
            border: '1px dashed rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.02)',
            padding: '44px 0',
            textAlign: 'center',
          }}
        >
          <UserPlus size={26} style={{color: 'rgba(255,255,255,0.2)'}} />
          <p style={{marginTop: 10, fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.6)'}}>
            Nenhuma conta ainda
          </p>
          <p style={{marginTop: 4, fontSize: 13, color: 'rgba(255,255,255,0.35)'}}>
            Crie a primeira conta acima.
          </p>
        </div>
      ) : (
        contas.map((c, i) => (
          <div
            key={c.email + i}
            className="rounded-2xl"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 16,
              background: 'rgba(0,0,0,0.3)',
              border: `1px solid rgba(255,255,255,${hoveredRow === i ? 0.12 : 0.06})`,
              fontFamily: fontSans,
            }}
          >
            <div style={{flex: 1, minWidth: 220}}>
              <span style={{fontWeight: 500, color: 'white'}}>{c.email}</span>
              <div
                style={{
                  marginTop: 2,
                  display: 'flex',
                  gap: 6,
                  fontSize: 13,
                  color: 'rgba(255,255,255,0.5)',
                }}
              >
                <span>{c.validade}</span>
                <span style={{color: 'rgba(255,255,255,0.25)'}}>·</span>
                <span>{c.origem}</span>
                <span style={{color: 'rgba(255,255,255,0.25)'}}>·</span>
                <span>{c.device}</span>
              </div>
            </div>
            <div style={{display: 'flex', gap: 6}}>
              <OutlineButton pressed={pressedAction === 'mais30'}>
                <CalendarPlus size={14} /> +30 dias
              </OutlineButton>
              <OutlineButton pressed={pressedAction === 'vitalicia'}>
                <span style={{fontSize: 15, lineHeight: 1}}>∞</span> Vitalícia
              </OutlineButton>
              <OutlineButton
                disabled={c.device === 'Sem dispositivo'}
                pressed={pressedAction === 'desvincular'}
              >
                <Unlink size={14} /> Desvincular
              </OutlineButton>
              <OutlineButton>
                <Trash2 size={14} style={{color: '#f87171'}} />
              </OutlineButton>
            </div>
          </div>
        ))
      )}
    </div>
  </GlassCard>
);
```

- [ ] **Step 3: Verificação visual + calibração dos POIs**

Trocar temporariamente o `Placeholder id="Y06"` por um render estático:

```tsx
<BrowserChrome url="laranja.site/app/lovable">
  <LovablePageUI>
    <ContasCardUI
      email="cliente@exemplo.com"
      nome="João Silva"
      validade="Vitalício"
      focusField="none"
      senha={{email: 'cliente@exemplo.com', password: 'Xk7#mQ2p'}}
      senhaProgress={1}
      contas={[{email: 'cliente@exemplo.com', validade: 'Vitalício', origem: 'Manual', device: 'Sem dispositivo'}]}
      botaoDisabled={false}
    />
  </LovablePageUI>
</BrowserChrome>
```

```bash
cd motion-stories && npx remotion still YTLovable out/check-contas.png --frame=1000
```

Conferir no PNG, com régua: (1) nada estourando a largura de 1760; (2) o centro de cada input bate com `toScreen(POI_*.x, POI_*.y)` — desenhar temporariamente um `<div>` de 8x8 vermelho em cada POI pra confirmar, e **ajustar as constantes até bater**, exatamente como a S03 teve que fazer. Remover os marcadores e o render temporário depois.

- [ ] **Step 4: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt/ui/LovablePageUI.tsx motion-stories/src/yt/ui/ContasCardUI.tsx
git commit -m "feat(yt): mockup da página /app/lovable e do card Minhas contas

Textos e classes copiados literalmente do produto; POIs de cursor derivados
das constantes de layout e calibrados por still.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 4: `LinksCardUI` + teste da aritmética da taxa

**Files:**
- Create: `motion-stories/src/yt/lib/fee.ts`
- Create: `motion-stories/src/yt/lib/__tests__/fee.test.ts`
- Create: `motion-stories/src/yt/ui/LinksCardUI.tsx`

**Interfaces:**
- Consumes: átomos da Task 2.
- Produces: `calcTaxa(valorCents: number, feeBps?: number): {taxaCents: number; recebeCents: number}`; `LinksCardUI: React.FC<LinksCardProps>`; POIs `POI_VALOR`, `POI_VALIDADE_LINK`, `POI_GERAR`, `POI_LINK_URL`.

- [ ] **Step 1: Escrever o teste que falha**

`motion-stories/src/yt/lib/__tests__/fee.test.ts`:

```ts
// @vitest-environment node
import {describe, it, expect} from 'vitest';
import {calcTaxa} from '../fee';
import {formatBRL} from '../../../lib/format';

describe('calcTaxa', () => {
  it('bate com a fórmula do produto para R$ 97,00', () => {
    const {taxaCents, recebeCents} = calcTaxa(9700);
    expect(taxaCents).toBe(1940);
    expect(recebeCents).toBe(7760);
  });

  it('os números exibidos no vídeo são exatamente estes', () => {
    const {recebeCents} = calcTaxa(9700);
    expect(formatBRL(9700 / 100)).toMatch(/R\$\s?97,00/);
    expect(formatBRL(recebeCents / 100)).toMatch(/R\$\s?77,60/);
  });

  it('arredonda a taxa pra cima, como o produto', () => {
    expect(calcTaxa(999).taxaCents).toBe(200); // ceil(999*2000/10000) = ceil(199.8)
  });

  it('nunca devolve recebido negativo', () => {
    expect(calcTaxa(0).recebeCents).toBe(0);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
cd motion-stories && npx vitest run src/yt/lib/__tests__/fee.test.ts
```

Esperado: FAIL — `Cannot find module '../fee'`.

- [ ] **Step 3: Escrever `fee.ts`**

```ts
// Réplica exata da aritmética de LinksSection em src/routes/app.lovable.tsx.
// Existe pra o número na tela do vídeo não poder divergir do produto: se a
// fórmula do produto mudar, este teste é o que falha.

export const FEE_BPS_PADRAO = 2000; // platform_settings.lovable_fee_bps

export const calcTaxa = (valorCents: number, feeBps: number = FEE_BPS_PADRAO) => {
  const taxaCents = Math.ceil((valorCents * feeBps) / 10000);
  const recebeCents = Math.max(valorCents - taxaCents, 0);
  return {taxaCents, recebeCents};
};
```

- [ ] **Step 4: Rodar e confirmar que passa**

```bash
cd motion-stories && npx vitest run src/yt/lib/__tests__/fee.test.ts
```

Esperado: PASS, 4 testes.

- [ ] **Step 5: Escrever `LinksCardUI.tsx`**

```tsx
import type {ReactNode} from 'react';
import {Link2, Copy, Check} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {formatBRL} from '../../lib/format';
import {GlassCard, SectionLabel, Field, SelectField, PrimaryButton, OutlineButton} from './atoms';
import {VALIDADES} from './ContasCardUI';

export type LinkRow = {
  titulo: string;
  url: string;
  valorCents: number;
  validade: string;
  vendas: number;
  recebidoCents: number;
};

type LinksCardUIProps = {
  titulo: string;
  valor: string;
  validade: string;
  focusField: 'none' | 'valor';
  caret?: ReactNode;
  selectOpen?: boolean;
  hoveredOption?: string | null;
  /** Valores JÁ interpolados pela cena, em reais. null esconde a linha. */
  calc: {paga: number; recebe: number} | null;
  botaoDisabled?: boolean;
  botaoPressed?: boolean;
  spinner?: boolean;
  links?: LinkRow[];
  /** 0-1: entrada da linha nova na lista (translateY + opacity). */
  linhaProgress?: number;
  copied?: boolean;
};

// Card de links, em coordenadas LOCAIS do viewport. Fica logo abaixo do card
// de contas; o topo depende do scroll aplicado pela cena, então os POIs aqui
// são relativos ao TOPO DO CARD e a cena soma o offset de scroll.
const CARD_LEFT = 80;
export const LINKS_CARD_TOP = 980; // sem scroll; Y11 rola a página pra trazer pra dentro
const PAD = 28;
const FIELD_CY = LINKS_CARD_TOP + PAD + 86 + 22 + 22;

export const POI_TITULO = {x: CARD_LEFT + PAD + 240, y: FIELD_CY};
export const POI_VALOR = {x: CARD_LEFT + PAD + 640, y: FIELD_CY};
export const POI_VALIDADE_LINK = {x: CARD_LEFT + PAD + 900, y: FIELD_CY};
export const POI_GERAR = {x: CARD_LEFT + PAD + 1200, y: FIELD_CY};
export const POI_CALC = {x: CARD_LEFT + PAD + 400, y: FIELD_CY + 74};
export const POI_LINK_URL = {x: CARD_LEFT + PAD + 400, y: FIELD_CY + 190};

export const LinksCardUI: React.FC<LinksCardUIProps> = ({
  titulo,
  valor,
  validade,
  focusField,
  caret,
  selectOpen = false,
  hoveredOption = null,
  calc,
  botaoDisabled = true,
  botaoPressed = false,
  spinner = false,
  links = [],
  linhaProgress = 1,
  copied = false,
}) => (
  <GlassCard>
    <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
      <Link2 size={16} style={{color: C.accent}} />
      <SectionLabel>Links de revenda</SectionLabel>
    </div>
    <p style={{marginTop: 6, fontSize: 14, color: 'rgba(255,255,255,0.5)'}}>
      Quem pagar pelo seu link recebe a credencial de acesso por e-mail automaticamente.
    </p>

    <div style={{marginTop: 20, display: 'flex', alignItems: 'flex-end', gap: 12}}>
      <Field label="Título" value={titulo} placeholder="" width={440} />
      <Field
        label="Valor (R$)"
        value={valor}
        placeholder="97,00"
        focused={focusField === 'valor'}
        caret={focusField === 'valor' ? caret : null}
        width={220}
      />
      <SelectField
        label="Validade"
        value={validade}
        open={selectOpen}
        options={VALIDADES.slice(0, 5)}
        hoveredOption={hoveredOption}
        width={220}
      />
      <PrimaryButton disabled={botaoDisabled} pressed={botaoPressed}>
        {spinner ? (
          <span
            style={{
              width: 16,
              height: 16,
              borderRadius: '50%',
              border: '2px solid rgba(5,5,5,0.35)',
              borderTopColor: '#050505',
            }}
          />
        ) : (
          <Link2 size={16} />
        )}
        Gerar link
      </PrimaryButton>
    </div>

    {calc ? (
      <p style={{marginTop: 14, fontSize: 16, color: 'rgba(255,255,255,0.7)', fontFamily: fontSans}}>
        Comprador paga{' '}
        <strong style={{color: 'white', fontVariantNumeric: 'tabular-nums'}}>
          {formatBRL(calc.paga)}
        </strong>{' '}
        · você recebe{' '}
        <strong style={{color: C.accent, fontVariantNumeric: 'tabular-nums'}}>
          {formatBRL(calc.recebe)}
        </strong>{' '}
        <span style={{color: 'rgba(255,255,255,0.4)'}}>(taxa 20%)</span>
      </p>
    ) : null}

    <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: 8}}>
      {links.length === 0 ? (
        <div
          className="rounded-2xl"
          style={{
            border: '1px dashed rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.02)',
            padding: '44px 0',
            textAlign: 'center',
          }}
        >
          <Link2 size={26} style={{color: 'rgba(255,255,255,0.2)'}} />
          <p style={{marginTop: 10, fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.6)'}}>
            Nenhum link de revenda ainda
          </p>
          <p style={{marginTop: 4, fontSize: 13, color: 'rgba(255,255,255,0.35)'}}>
            Gere o primeiro link acima.
          </p>
        </div>
      ) : (
        links.map((l, i) => (
          <div
            key={l.url}
            className="rounded-2xl"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: 16,
              background: 'rgba(0,0,0,0.3)',
              border: '1px solid rgba(255,255,255,0.06)',
              opacity: i === 0 ? linhaProgress : 1,
              transform: `translateY(${i === 0 ? (1 - linhaProgress) * 16 : 0}px)`,
            }}
          >
            <div style={{flex: 1}}>
              <p style={{fontWeight: 500, color: 'white'}}>{l.titulo}</p>
              <p style={{marginTop: 2, fontFamily: fontMono, fontSize: 13, color: 'rgba(255,255,255,0.4)'}}>
                {l.url}
              </p>
              <p style={{marginTop: 4, fontSize: 13, color: 'rgba(255,255,255,0.55)'}}>
                {formatBRL(l.valorCents / 100)} · {l.validade} · {l.vendas} venda
                {l.vendas === 1 ? '' : 's'} · recebido {formatBRL(l.recebidoCents / 100)}
              </p>
            </div>
            <OutlineButton>
              {copied ? <Check size={14} style={{color: C.ok}} /> : <Copy size={14} />} Copiar link
            </OutlineButton>
          </div>
        ))
      )}
    </div>
  </GlassCard>
);
```

- [ ] **Step 6: Still de verificação**

Renderizar o card com `valor="97,00"` e `calc={{paga: 97, recebe: 77.6}}`; confirmar no PNG que a linha lê exatamente `Comprador paga R$ 97,00 · você recebe R$ 77,60 (taxa 20%)`.

- [ ] **Step 7: Lint + commit**

```bash
cd motion-stories && npm run lint && npx vitest run src/yt
git add motion-stories/src/yt/lib/fee.ts motion-stories/src/yt/lib/__tests__/fee.test.ts motion-stories/src/yt/ui/LinksCardUI.tsx
git commit -m "feat(yt): card de links de revenda + réplica testada da taxa

calcTaxa espelha Math.ceil((valorCents*feeBps)/10000) do produto, com teste
travando 97,00 -> 19,40 -> 77,60 (os números que aparecem no vídeo).

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 5: `KeyboardUI`, `ExtensionPopupUI`, `LovableAppUI`, `CheckoutUI`

**Files:**
- Create: `motion-stories/src/yt/ui/KeyboardUI.tsx`
- Create: `motion-stories/src/yt/ui/ExtensionPopupUI.tsx`
- Create: `motion-stories/src/yt/ui/LovableAppUI.tsx`
- Create: `motion-stories/src/yt/ui/CheckoutUI.tsx`

**Interfaces:**
- Consumes: átomos da Task 2, `C`/`fontMono`/`fontSans`.
- Produces:
  - `KeyboardUI: React.FC<{activeChar: string | null; progress: number}>` — `progress` 0-1 controla o slide de entrada/saída.
  - `ExtensionPopupUI: React.FC<{email: string; senhaMascarada: string; focusField: 'none'|'email'|'senha'; caret?: ReactNode; pressed?: boolean; spinner?: boolean; connected?: boolean; progress: number}>`
  - `LovableAppUI: React.FC<{creditos: number | 'infinito'; paywall?: boolean; desaturado?: number; prompt?: string; resposta?: boolean; bloom?: number}>`
  - `CheckoutUI: React.FC<{titulo: string; valorCents: number; pago?: boolean; pagoProgress?: number}>`

- [ ] **Step 1: `KeyboardUI.tsx`**

```tsx
import {C, fontSans} from '../../lib/theme';

type KeyboardUIProps = {
  /** Caractere sendo digitado neste frame, ou null. Acende a tecla. */
  activeChar: string | null;
  /** 0-1: 0 = fora da tela (embaixo), 1 = na posição. */
  progress: number;
};

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', '@'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '.', '-', '_'],
];

const KEY_W = 76;
const KEY_H = 68;
const GAP = 10;

/**
 * Teclado de apoio que sobe do rodapé durante a digitação. A tecla
 * correspondente ao caractere do frame acende em laranja. Puro: quem
 * decide activeChar/progress é a cena, a partir do typewriter().
 */
export const KeyboardUI: React.FC<KeyboardUIProps> = ({activeChar, progress}) => {
  const p = Math.min(1, Math.max(0, progress));
  const upper = activeChar ? activeChar.toUpperCase() : null;

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom: 40,
        transform: `translateX(-50%) translateY(${(1 - p) * 320}px)`,
        opacity: p,
        display: 'flex',
        flexDirection: 'column',
        gap: GAP,
        padding: 22,
        borderRadius: 24,
        background: 'rgba(10,7,5,0.92)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 40px 120px -30px rgba(0,0,0,0.9)',
        fontFamily: fontSans,
      }}
    >
      {ROWS.map((row, ri) => (
        <div key={ri} style={{display: 'flex', gap: GAP, justifyContent: 'center'}}>
          {row.map((k) => {
            const active = upper === k;
            return (
              <div
                key={k}
                style={{
                  width: KEY_W,
                  height: KEY_H,
                  borderRadius: 12,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 22,
                  fontWeight: 500,
                  color: active ? '#050505' : 'rgba(255,255,255,0.6)',
                  background: active ? C.brand : 'rgba(255,255,255,0.06)',
                  boxShadow: active ? `0 0 28px ${C.brand}` : 'none',
                  transform: `translateY(${active ? 3 : 0}px)`,
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                {k}
              </div>
            );
          })}
        </div>
      ))}
      <div style={{display: 'flex', justifyContent: 'center'}}>
        <div
          style={{
            width: KEY_W * 5,
            height: KEY_H,
            borderRadius: 12,
            background: upper === ' ' ? C.brand : 'rgba(255,255,255,0.06)',
            boxShadow: upper === ' ' ? `0 0 28px ${C.brand}` : 'none',
            border: '1px solid rgba(255,255,255,0.06)',
          }}
        />
      </div>
    </div>
  );
};
```

- [ ] **Step 2: `ExtensionPopupUI.tsx`**

```tsx
import type {ReactNode} from 'react';
import {Zap, Check} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {Field, PrimaryButton} from './atoms';

type ExtensionPopupUIProps = {
  email: string;
  senhaMascarada: string;
  focusField: 'none' | 'email' | 'senha';
  caret?: ReactNode;
  pressed?: boolean;
  spinner?: boolean;
  connected?: boolean;
  /** 0-1: escala/opacidade de entrada do popup. */
  progress: number;
};

/**
 * Popup de extensão do Chrome, estilizado (não é pixel-fiel à extensão
 * real — decisão registrada no spec). Ancorado pela cena logo abaixo da
 * toolbar do BrowserChrome.
 */
export const ExtensionPopupUI: React.FC<ExtensionPopupUIProps> = ({
  email,
  senhaMascarada,
  focusField,
  caret,
  pressed = false,
  spinner = false,
  connected = false,
  progress,
}) => {
  const p = Math.min(1, Math.max(0, progress));
  return (
    <div
      className="rounded-2xl border border-white/[0.1]"
      style={{
        width: 380,
        padding: 22,
        background: '#0d0906',
        fontFamily: fontSans,
        transformOrigin: 'top right',
        transform: `scale(${0.9 + p * 0.1})`,
        opacity: p,
        boxShadow: '0 40px 120px -30px rgba(0,0,0,0.9), 0 0 60px -20px rgba(255,106,0,0.4)',
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <Zap size={16} style={{color: C.accent}} />
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 11,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.8)',
          }}
        >
          Créditos Infinitos
        </span>
      </div>

      {connected ? (
        <div style={{marginTop: 22, display: 'flex', alignItems: 'center', gap: 10}}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(52,211,153,0.15)',
            }}
          >
            <Check size={18} style={{color: C.ok}} />
          </span>
          <div>
            <p style={{fontSize: 15, fontWeight: 600, color: 'white'}}>Conectado</p>
            <p style={{fontSize: 13, color: 'rgba(255,255,255,0.5)'}}>{email}</p>
          </div>
        </div>
      ) : (
        <div style={{marginTop: 18, display: 'flex', flexDirection: 'column', gap: 12}}>
          <Field
            label="E-mail"
            value={email}
            placeholder="cliente@exemplo.com"
            focused={focusField === 'email'}
            caret={focusField === 'email' ? caret : null}
          />
          <Field
            label="Senha"
            value={senhaMascarada}
            placeholder="••••••••"
            focused={focusField === 'senha'}
            caret={focusField === 'senha' ? caret : null}
          />
          <PrimaryButton pressed={pressed} disabled={false}>
            {spinner ? (
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  border: '2px solid rgba(5,5,5,0.35)',
                  borderTopColor: '#050505',
                }}
              />
            ) : null}
            Entrar
          </PrimaryButton>
        </div>
      )}
    </div>
  );
};
```

- [ ] **Step 3: `LovableAppUI.tsx`**

```tsx
import {C, fontMono, fontSans} from '../../lib/theme';

type LovableAppUIProps = {
  creditos: number | 'infinito';
  paywall?: boolean;
  /** 0-1: quanto a cena está dessaturada (Y02 usa 1 no fim). */
  desaturado?: number;
  prompt?: string;
  resposta?: boolean;
  /** 0-1: intensidade do glow laranja no contador (Y09). */
  bloom?: number;
};

/**
 * Mock neutro do Lovable. Cinza intencional (paleta do vídeo é laranja —
 * ver Global Constraints): o produto de terceiro não pode competir com a
 * marca, e nada de azul/roxo.
 */
export const LovableAppUI: React.FC<LovableAppUIProps> = ({
  creditos,
  paywall = false,
  desaturado = 0,
  prompt = '',
  resposta = false,
  bloom = 0,
}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      background: '#0f0f0f',
      fontFamily: fontSans,
      filter: `grayscale(${Math.min(1, Math.max(0, desaturado))})`,
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    {/* Topbar com o contador de créditos */}
    <div
      style={{
        height: 68,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 28px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}
    >
      <span style={{fontSize: 16, fontWeight: 600, color: 'rgba(255,255,255,0.75)'}}>Lovable</span>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 16px',
          borderRadius: 999,
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: bloom > 0 ? `0 0 ${40 * bloom}px rgba(255,106,0,${0.7 * bloom})` : 'none',
        }}
      >
        <span style={{fontFamily: fontMono, fontSize: 12, color: 'rgba(255,255,255,0.45)'}}>
          CRÉDITOS
        </span>
        <span
          style={{
            fontFamily: fontMono,
            fontSize: creditos === 'infinito' ? 30 : 24,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            color: creditos === 'infinito' ? C.brand : 'rgba(255,255,255,0.85)',
            lineHeight: 1,
          }}
        >
          {creditos === 'infinito' ? '∞' : creditos}
        </span>
      </div>
    </div>

    {/* Área de chat */}
    <div style={{flex: 1, padding: 28, display: 'flex', flexDirection: 'column', gap: 14}}>
      {prompt ? (
        <div
          style={{
            alignSelf: 'flex-end',
            maxWidth: '60%',
            padding: '12px 16px',
            borderRadius: 16,
            background: 'rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.85)',
            fontSize: 15,
          }}
        >
          {prompt}
        </div>
      ) : null}
      {resposta ? (
        <div
          style={{
            alignSelf: 'flex-start',
            maxWidth: '70%',
            padding: '12px 16px',
            borderRadius: 16,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.06)',
            color: 'rgba(255,255,255,0.7)',
            fontSize: 15,
          }}
        >
          Pronto — publiquei a alteração na sua página.
        </div>
      ) : null}
    </div>

    {paywall ? (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <div
          className="rounded-3xl border border-white/[0.1]"
          style={{width: 480, padding: 32, background: '#141414', textAlign: 'center'}}
        >
          <p style={{fontSize: 20, fontWeight: 700, color: 'white'}}>Você ficou sem créditos</p>
          <p style={{marginTop: 8, fontSize: 15, color: 'rgba(255,255,255,0.5)'}}>
            Faça upgrade do plano pra continuar gerando.
          </p>
          <div
            style={{
              marginTop: 22,
              height: 44,
              borderRadius: 12,
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.55)',
              fontWeight: 600,
            }}
          >
            Upgrade to continue
          </div>
        </div>
      </div>
    ) : null}
  </div>
);
```

- [ ] **Step 4: `CheckoutUI.tsx`**

```tsx
import {Check} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {formatBRL} from '../../lib/format';

type CheckoutUIProps = {
  titulo: string;
  valorCents: number;
  pago?: boolean;
  /** 0-1: animação do carimbo "PAGO". */
  pagoProgress?: number;
};

/**
 * Checkout /pay/<slug> como o COMPRADOR vê. Pix-only — links Lovable são
 * PIX-only por regra do produto.
 */
export const CheckoutUI: React.FC<CheckoutUIProps> = ({
  titulo,
  valorCents,
  pago = false,
  pagoProgress = 0,
}) => {
  const p = Math.min(1, Math.max(0, pagoProgress));
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#050505',
        display: 'grid',
        placeItems: 'center',
        fontFamily: fontSans,
      }}
    >
      <div
        className="rounded-3xl border border-white/[0.08]"
        style={{
          width: 520,
          padding: 36,
          textAlign: 'center',
          background: 'rgba(255,255,255,0.02)',
          boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25)',
        }}
      >
        <p
          style={{
            fontFamily: fontMono,
            fontSize: 11,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: C.accent,
          }}
        >
          Pagamento Pix
        </p>
        <h2 style={{marginTop: 10, fontSize: 22, fontWeight: 700, color: 'white'}}>{titulo}</h2>
        <p
          style={{
            marginTop: 6,
            fontFamily: fontMono,
            fontSize: 34,
            fontWeight: 700,
            color: 'white',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatBRL(valorCents / 100)}
        </p>

        <div
          style={{
            margin: '26px auto 0',
            width: 240,
            height: 240,
            borderRadius: 20,
            background: 'white',
            display: 'grid',
            placeItems: 'center',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* QR estilizado: grade determinística, sem lib externa */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(13, 14px)',
              gridAutoRows: 14,
              gap: 2,
            }}
          >
            {Array.from({length: 169}).map((_, i) => (
              <span
                key={i}
                style={{
                  background: (i * 7 + Math.floor(i / 13) * 5) % 3 === 0 ? '#050505' : 'transparent',
                  borderRadius: 2,
                }}
              />
            ))}
          </div>
          {pago ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(5,5,5,0.88)',
                display: 'grid',
                placeItems: 'center',
                opacity: p,
              }}
            >
              <div style={{textAlign: 'center', transform: `scale(${0.7 + p * 0.3})`}}>
                <Check size={54} style={{color: C.ok}} />
                <p
                  style={{
                    marginTop: 8,
                    fontFamily: fontMono,
                    fontSize: 22,
                    fontWeight: 700,
                    letterSpacing: '0.15em',
                    color: C.ok,
                  }}
                >
                  PAGO
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
```

- [ ] **Step 5: Stills de verificação**

Renderizar cada um dos quatro em slots temporários e conferir: teclado centralizado e legível; popup sem estourar; contador do Lovable em cinza (nada de azul/roxo); QR com contraste suficiente pra ler como QR.

- [ ] **Step 6: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt/ui
git commit -m "feat(yt): teclado, popup da extensão, mock do Lovable e checkout

Todos puros (estado por prop). Mock do Lovable fica em cinza neutro por
regra de paleta do vídeo.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 6: Abertura — Y01 Hook, Y02 Problema, Y03 Solução

**Files:**
- Create: `motion-stories/src/yt/scenes/Y01Hook.tsx`
- Create: `motion-stories/src/yt/scenes/Y02Problema.tsx`
- Create: `motion-stories/src/yt/scenes/Y03Solucao.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx` (trocar 3 `Placeholder` pelas cenas)

**Interfaces:**
- Consumes: `TY` (Task 1), `LovableAppUI` e `ExtensionPopupUI` (Task 5), `Background`, `KineticText`, `Camera`, `Caret`, `C`, `fontMono`, `EASE_OUT`, `EASE_INOUT`, `SPRING_POP`.
- Produces: `Y01Hook`, `Y02Problema`, `Y03Solucao` — todos `React.FC` sem props.

- [ ] **Step 1: `Y01Hook.tsx`**

```tsx
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../../components/Background';
import {KineticText} from '../../components/KineticText';
import {C, fontMono} from '../../lib/theme';
import {SPRING_POP} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y01 — hook de 5s. Três linhas kinetic em stagger, com a palavra-chave em
 * laranja, e o logo entrando por último no canto inferior.
 */
export const Y01Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logo = spring({frame: frame - TY.y01.logoStart, fps, config: SPRING_POP});
  const logoOpacity = interpolate(logo, [0, 1], [0, 1]);

  // Deriva lenta de zoom: a cena nunca fica parada (regra de direção de arte).
  const zoom = interpolate(frame, [0, TY.y01.dur], [1.06, 1.0]);

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          transform: `scale(${zoom})`,
        }}
      >
        <div style={{display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center'}}>
          <KineticText
            words={[{text: 'CRÉDITOS'}, {text: 'INFINITOS', brand: true}]}
            startFrame={TY.y01.linha1Start}
            fontSize={128}
            staggerFrames={5}
          />
          <KineticText
            words={[{text: 'NO'}, {text: 'LOVABLE'}]}
            startFrame={TY.y01.linha2Start}
            fontSize={128}
            staggerFrames={5}
          />
          <KineticText
            words={[{text: 'DE'}, {text: 'GRAÇA', brand: true}]}
            startFrame={TY.y01.linha3Start}
            fontSize={128}
            staggerFrames={5}
          />
        </div>
      </AbsoluteFill>

      <div
        style={{
          position: 'absolute',
          left: 80,
          bottom: 64,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          opacity: logoOpacity,
          transform: `translateY(${(1 - logo) * 16}px)`,
        }}
      >
        <span style={{width: 14, height: 14, borderRadius: 4, background: C.brand}} />
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 20,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.75)',
          }}
        >
          LaranjaPay
        </span>
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: `Y02Problema.tsx`**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {LovableAppUI} from '../ui/LovableAppUI';
import {EASE_INOUT, EASE_OUT, enter} from '../../lib/anim';
import {fontSans} from '../../lib/theme';
import {TY} from '../lib/timings-yt';

const CARD_W = 1360;
const CARD_H = 780;

/**
 * Y02 — o problema. O contador cai 12 → 3 → 0 em degraus (não numa rampa
 * contínua: crédito é unidade discreta e o degrau lê melhor), o paywall
 * entra, a cena dessatura e a legenda fecha.
 */
export const Y02Problema: React.FC = () => {
  const frame = useCurrentFrame();

  const creditos = Math.round(
    interpolate(
      frame,
      [TY.y02.counter12, TY.y02.counter3 - 1, TY.y02.counter3, TY.y02.counter0 - 1, TY.y02.counter0],
      [12, 12, 3, 3, 0],
      {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
    ),
  );

  const entrada = enter(frame, 0, TY.y02.appEnterEnd);
  const desaturado = interpolate(frame, [TY.y02.desaturateStart, TY.y02.dur], [0, 0.85], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const overlay = enter(frame, TY.y02.overlayStart, 20);
  const zoom = interpolate(frame, [TY.y02.zoomStart, TY.y02.dur], [1, 1.28], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // O contador fica no canto superior direito do card; a câmera fecha nele.
  const camX = interpolate(frame, [TY.y02.zoomStart, TY.y02.dur], [0, -380], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const camY = interpolate(frame, [TY.y02.zoomStart, TY.y02.dur], [0, 250], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background beams={1} />
      <Camera zoom={zoom} x={camX} y={camY}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
          <div
            className="rounded-2xl overflow-hidden border border-white/[0.08]"
            style={{
              width: CARD_W,
              height: CARD_H,
              position: 'relative',
              opacity: entrada,
              transform: `translateY(${(1 - entrada) * 40}px)`,
              boxShadow: '0 60px 160px -40px rgba(0,0,0,0.9)',
            }}
          >
            <LovableAppUI
              creditos={creditos}
              paywall={frame >= TY.y02.paywallStart}
              desaturado={desaturado}
              prompt="deixa o header sticky"
            />
          </div>
        </AbsoluteFill>
      </Camera>

      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70}}>
        <span
          style={{
            fontFamily: fontSans,
            fontSize: 46,
            fontWeight: 600,
            color: 'white',
            opacity: overlay,
            transform: `translateY(${(1 - overlay) * 14}px)`,
          }}
        >
          acabou de novo.
        </span>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 3: `Y03Solucao.tsx`**

```tsx
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../../components/Background';
import {LovableAppUI} from '../ui/LovableAppUI';
import {ExtensionPopupUI} from '../ui/ExtensionPopupUI';
import {C, fontMono} from '../../lib/theme';
import {EASE_OUT, SPRING_POP, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y03 — a virada. Flash laranja devolve a cor, split screen mostra causa
 * (extensão conectada) e efeito (créditos infinitos), e o selo do preço
 * crava por cima. É onde o claim "100% grátis" aparece pela primeira vez.
 */
export const Y03Solucao: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const flash = interpolate(frame, [TY.y03.flashStart, TY.y03.flashStart + 10], [0.85, 0], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const split = enter(frame, TY.y03.splitStart, 26);
  const connected = frame >= TY.y03.popupConnected;
  const infinito = frame >= TY.y03.infinityStart;
  const bloom = enter(frame, TY.y03.infinityStart, 24);
  const selo = spring({frame: frame - TY.y03.seloStart, fps, config: SPRING_POP});

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 48,
          padding: 80,
        }}
      >
        <div
          style={{
            opacity: split,
            transform: `translateX(${(1 - split) * -60}px)`,
          }}
        >
          <ExtensionPopupUI
            email="cliente@exemplo.com"
            senhaMascarada="••••••••"
            focusField="none"
            connected={connected}
            progress={split}
          />
        </div>

        <div
          className="rounded-2xl overflow-hidden border border-white/[0.08]"
          style={{
            width: 900,
            height: 560,
            position: 'relative',
            opacity: split,
            transform: `translateX(${(1 - split) * 60}px)`,
            boxShadow: '0 60px 160px -40px rgba(255,106,0,0.3)',
          }}
        >
          <LovableAppUI
            creditos={infinito ? 'infinito' : 0}
            bloom={bloom}
            prompt="cria uma landing nova"
            resposta={infinito}
          />
        </div>
      </AbsoluteFill>

      {/* Selo de preço */}
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
        <div
          style={{
            padding: '18px 34px',
            borderRadius: 999,
            background: C.brand,
            color: '#050505',
            fontFamily: fontMono,
            fontSize: 34,
            fontWeight: 700,
            letterSpacing: '0.08em',
            transform: `scale(${interpolate(selo, [0, 1], [0.4, 1])}) rotate(${interpolate(selo, [0, 1], [-8, -3])}deg)`,
            opacity: selo,
            boxShadow: '0 0 80px rgba(255,106,0,0.6)',
          }}
        >
          R$ 0,00 · 100% GRÁTIS
        </div>
      </AbsoluteFill>

      {/* Flash de virada */}
      <AbsoluteFill style={{background: C.brand, opacity: flash, pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};
```

- [ ] **Step 4: Trocar os placeholders**

Em `VideoYT.tsx`, substituir `<Placeholder id="Y01" />`, `"Y02"` e `"Y03"` pelas cenas, importando-as no topo.

- [ ] **Step 5: Stills de verificação**

```bash
cd motion-stories
npx remotion still YTLovable out/y01.png --frame=70
npx remotion still YTLovable out/y02.png --frame=300
npx remotion still YTLovable out/y03.png --frame=470
```

Conferir: Y01 com as três linhas visíveis e logo; Y02 com contador em 0 + paywall + cena acinzentada; Y03 com selo cravado, popup "Conectado" e `∞` laranja.

- [ ] **Step 6: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): cenas de abertura Y01-Y03 (hook, problema, solução)

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 7: Interstitials compartilhados — Y04, Y08, Y10

**Files:**
- Create: `motion-stories/src/yt/scenes/Interstitial.tsx`
- Create: `motion-stories/src/yt/scenes/Y04Passo1.tsx`
- Create: `motion-stories/src/yt/scenes/Y08Passo2.tsx`
- Create: `motion-stories/src/yt/scenes/Y10Vender.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY`, `KineticText`, `Background`.
- Produces: `Interstitial: React.FC<{eyebrow: string; words: KineticWord[]; etapa: number; marcos: {eyebrowStart: number; headingStart: number; progressStart: number; zoomThroughStart: number; dur: number}}>`, e as três cenas que o consomem.

Os três interstitials têm a mesma coreografia; um único componente parametrizado evita triplicar 80 linhas (DRY). A diferença é só texto e número da etapa.

- [ ] **Step 1: `Interstitial.tsx`**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {KineticText, type KineticWord} from '../../components/KineticText';
import {Background} from '../../components/Background';
import {C, fontMono} from '../../lib/theme';
import {EASE_INOUT, enter} from '../../lib/anim';

type InterstitialProps = {
  eyebrow: string;
  words: KineticWord[];
  /** 1, 2 ou 3 — preenche a barra de progresso em terços. */
  etapa: number;
  marcos: {
    eyebrowStart: number;
    headingStart: number;
    progressStart: number;
    zoomThroughStart: number;
    dur: number;
  };
};

/**
 * Interstitial de passo. Sai com zoom-through (a tela é atravessada, não
 * cortada) — por isso a cena seguinte entra em corte seco.
 */
export const Interstitial: React.FC<InterstitialProps> = ({eyebrow, words, etapa, marcos}) => {
  const frame = useCurrentFrame();

  const eyebrowP = enter(frame, marcos.eyebrowStart, 16);
  const progressP = enter(frame, marcos.progressStart, 24);

  // Zoom-through: escala explode no fim da cena e a opacidade cai.
  const zoom = interpolate(frame, [marcos.zoomThroughStart, marcos.dur], [1, 2.4], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fade = interpolate(frame, [marcos.zoomThroughStart + 8, marcos.dur], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background beams={1} />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          gap: 26,
          transform: `scale(${zoom})`,
          opacity: fade,
        }}
      >
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 22,
            letterSpacing: '0.4em',
            textTransform: 'uppercase',
            color: C.accent,
            opacity: eyebrowP,
            transform: `translateY(${(1 - eyebrowP) * 12}px)`,
          }}
        >
          {eyebrow}
        </span>
        <KineticText words={words} startFrame={marcos.headingStart} fontSize={104} staggerFrames={4} />
        <div style={{width: 420, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.1)'}}>
          <div
            style={{
              width: `${(etapa / 3) * 100 * progressP}%`,
              height: '100%',
              borderRadius: 999,
              background: C.brand,
              boxShadow: `0 0 20px ${C.brand}`,
            }}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: As três cenas**

`Y04Passo1.tsx`:

```tsx
import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

export const Y04Passo1: React.FC = () => (
  <Interstitial
    eyebrow="Passo 01"
    words={[{text: 'CRIAR'}, {text: 'SUA'}, {text: 'CONTA', brand: true}]}
    etapa={1}
    marcos={TY.y04}
  />
);
```

`Y08Passo2.tsx`:

```tsx
import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

export const Y08Passo2: React.FC = () => (
  <Interstitial
    eyebrow="Passo 02"
    words={[{text: 'USAR'}, {text: 'A'}, {text: 'EXTENSÃO', brand: true}]}
    etapa={2}
    marcos={TY.y08}
  />
);
```

`Y10Vender.tsx`:

```tsx
import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

export const Y10Vender: React.FC = () => (
  <Interstitial
    eyebrow="Passo 03"
    words={[{text: 'E'}, {text: 'DÁ'}, {text: 'PRA'}, {text: 'VENDER', brand: true}, {text: 'ISSO.'}]}
    etapa={3}
    marcos={TY.y10}
  />
);
```

- [ ] **Step 3: Trocar os placeholders Y04/Y08/Y10 em `VideoYT.tsx`**

- [ ] **Step 4: Stills**

```bash
cd motion-stories
npx remotion still YTLovable out/y04.png --frame=580
npx remotion still YTLovable out/y08.png --frame=1690
npx remotion still YTLovable out/y10.png --frame=2230
```

Conferir: barra em 1/3, 2/3 e 3/3 respectivamente; nenhuma palavra cortada nas laterais.

- [ ] **Step 5: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): interstitials de passo Y04/Y08/Y10 com zoom-through

Componente único parametrizado — a coreografia é idêntica nos três.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 8: Y05 — Abrir o painel

**Files:**
- Create: `motion-stories/src/yt/scenes/Y05AbrirPainel.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y05`, `BrowserChrome`, `LovablePageUI`, `ContasCardUI` + POIs, `layout` (`toScreen`, `camTo`, `SCREEN_CENTER`, `WINDOW_LEFT`, `WINDOW_TOP`), `Caret`, `typewriter`, `enter`, `EASE_INOUT`.
- Produces: `Y05AbrirPainel`.

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Caret} from '../../components/Caret';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_EMAIL} from '../ui/ContasCardUI';
import {camTo, toScreen, SCREEN_CENTER, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const URL_COMPLETA = 'laranja.site/app/lovable';

// POIs de câmera desta cena, em coordenadas de tela.
const POI_BANNER = toScreen(880, 300);
const POI_CARD = {x: toScreen(POI_EMAIL.x, POI_EMAIL.y).x + 300, y: toScreen(POI_EMAIL.x, POI_EMAIL.y).y};

/**
 * Y05 — a janela entra, a URL é digitada, a página carrega e a câmera
 * conduz do banner até o card "Minhas contas", que é onde a Y06 começa.
 * O enquadramento final desta cena é o inicial da Y06 (corte invisível).
 */
export const Y05AbrirPainel: React.FC = () => {
  const frame = useCurrentFrame();

  const entrada = enter(frame, 0, TY.y05.windowEnterEnd);
  const url = typewriter(URL_COMPLETA, frame, TY.y05.urlTypeStart, 2);
  const digitando = frame >= TY.y05.urlTypeStart && frame < TY.y05.enterFrame;
  const carregado = frame >= TY.y05.skeletonEnd;

  // Blur de entrada: a janela chega desfocada e assenta.
  const blur = interpolate(frame, [0, TY.y05.windowEnterEnd], [14, 0], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const breaks = [
    0,
    TY.y05.panBannerStart,
    TY.y05.panContasStart,
    TY.y05.holdStart,
    TY.y05.dur,
  ];
  const zoom = interpolate(frame, breaks, [1, 1, 1.2, 1.45, 1.5], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusX = interpolate(
    frame,
    breaks,
    [SCREEN_CENTER.x, POI_BANNER.x, POI_BANNER.x, POI_CARD.x, POI_CARD.x],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const focusY = interpolate(
    frame,
    breaks,
    [SCREEN_CENTER.y, POI_BANNER.y, POI_BANNER.y, POI_CARD.y, POI_CARD.y],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const cam = camTo({x: focusX, y: focusY});

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div
            style={{
              position: 'absolute',
              left: WINDOW_LEFT,
              top: WINDOW_TOP,
              opacity: entrada,
              filter: `blur(${blur}px)`,
              transform: `translateY(${(1 - entrada) * 90}px)`,
            }}
          >
            <BrowserChrome url={url} caret={<Caret visible={digitando} />}>
              {carregado ? (
                <LovablePageUI>
                  <ContasCardUI
                    email=""
                    nome=""
                    validade="30 dias"
                    focusField="none"
                    contas={[]}
                  />
                </LovablePageUI>
              ) : (
                <SkeletonPagina />
              )}
            </BrowserChrome>
          </div>
        </AbsoluteFill>
      </Camera>
    </AbsoluteFill>
  );
};

/** Placeholder de carregamento: blocos cinza no lugar do conteúdo real. */
const SkeletonPagina: React.FC = () => (
  <div style={{position: 'absolute', inset: 0, background: '#050505', padding: '36px 80px'}}>
    {[320, 520, 300, 300].map((w, i) => (
      <div
        key={i}
        style={{
          height: i === 2 ? 300 : 28,
          width: i === 2 ? '100%' : w,
          marginTop: i === 0 ? 0 : 18,
          borderRadius: i === 2 ? 24 : 8,
          background: 'rgba(255,255,255,0.05)',
        }}
      />
    ))}
  </div>
);
```

- [ ] **Step 2: Trocar o placeholder Y05 em `VideoYT.tsx`**

- [ ] **Step 3: Stills de verificação**

```bash
cd motion-stories
npx remotion still YTLovable out/y05-url.png --frame=700   # digitando a URL
npx remotion still YTLovable out/y05-fim.png --frame=860   # enquadrado no card
```

Conferir: (1) a URL parcial aparece com o caret; (2) no frame 860 o card "Minhas contas" está enquadrado e legível, sem cortar o botão "Criar conta" — se cortar, ajustar `POI_CARD` e o zoom final.

- [ ] **Step 4: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y05 abre o painel — URL digitada, skeleton e pan até o card

O enquadramento final é o inicial da Y06, pra o corte ficar invisível.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 9: Y06 — Criar conta (cena âncora)

**Files:**
- Create: `motion-stories/src/yt/scenes/Y06CriarConta.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y06`, `ContasCardUI` + POIs, `LovablePageUI`, `BrowserChrome`, `KeyboardUI`, `Cursor`, `Caret`, `Toast`, `camTo`, `toScreen`.
- Produces: `Y06CriarConta`.

Esta é a cena mais longa (510 frames) e a que carrega a promessa do vídeo. Três exigências não-negociáveis: (1) o cursor descansa ≥15 frames antes de cada click; (2) o caractere que acende no teclado é o **último caractere já digitado** pelo `typewriter`, senão teclado e campo ficam dessincronizados; (3) o botão só sai de `disabled` quando e-mail e validade estão preenchidos, como no produto (`podeCriar`).

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Caret} from '../../components/Caret';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {
  ContasCardUI,
  POI_BOTAO_CRIAR,
  POI_EMAIL,
  POI_NOME,
  POI_OPCAO_VITALICIO,
  POI_VALIDADE,
} from '../ui/ContasCardUI';
import {KeyboardUI} from '../ui/KeyboardUI';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const EMAIL = 'cliente@exemplo.com';
const NOME = 'João Silva';

// POIs em coordenadas de tela (os exportados pelo card são locais).
const S_EMAIL = toScreen(POI_EMAIL.x, POI_EMAIL.y);
const S_NOME = toScreen(POI_NOME.x, POI_NOME.y);
const S_VALIDADE = toScreen(POI_VALIDADE.x, POI_VALIDADE.y);
const S_OPCAO = toScreen(POI_OPCAO_VITALICIO.x, POI_OPCAO_VITALICIO.y);
const S_BOTAO = toScreen(POI_BOTAO_CRIAR.x, POI_BOTAO_CRIAR.y);

/**
 * Y06 — o passo-a-passo de criar a conta. A câmera acompanha o cursor de
 * campo em campo; o teclado sobe durante a digitação e desce antes do
 * clique final, pra não competir com o botão.
 */
export const Y06CriarConta: React.FC = () => {
  const frame = useCurrentFrame();

  // --- Campos ---------------------------------------------------------
  const email = typewriter(EMAIL, frame, TY.y06.typeEmailStart, 5);
  const nome = typewriter(NOME, frame, TY.y06.typeNomeStart, 4);

  const focusField: 'none' | 'email' | 'nome' =
    frame >= TY.y06.tabToNome && frame < TY.y06.cursorSelectEnd
      ? 'nome'
      : frame >= TY.y06.emailClick && frame < TY.y06.tabToNome
        ? 'email'
        : 'none';

  // Tecla acesa = ÚLTIMO caractere já digitado. Usar o "próximo" deixaria
  // teclado e campo fora de fase em um frame, o que aparece no vídeo.
  const digitandoEmail = frame >= TY.y06.typeEmailStart && frame <= TY.y06.typeEmailEnd;
  const digitandoNome = frame >= TY.y06.typeNomeStart && frame <= TY.y06.typeNomeEnd;
  const activeChar = digitandoEmail
    ? (email.slice(-1) || null)
    : digitandoNome
      ? (nome.slice(-1) || null)
      : null;

  // Teclado: sobe pro início da digitação, desce antes do clique final.
  const kbIn = enter(frame, TY.y06.cursorEmailEnd, TY.y06.keyboardEnterEnd - TY.y06.cursorEmailEnd);
  const kbOut = enter(frame, TY.y06.optionClick, TY.y06.keyboardExitEnd - TY.y06.optionClick);
  const keyboardProgress = kbIn * (1 - kbOut);

  // --- Select ---------------------------------------------------------
  const selectOpen = frame >= TY.y06.selectClick && frame < TY.y06.optionClick;
  const hoveredOption = frame >= TY.y06.optionHover ? 'Vitalício' : null;
  const validade = frame >= TY.y06.optionClick ? 'Vitalício' : '30 dias';

  // --- Botão / submit -------------------------------------------------
  // Mesma condição do produto (podeCriar): e-mail preenchido.
  const botaoDisabled = !(frame >= TY.y06.buttonEnabled && email.length === EMAIL.length);
  const botaoPressed = frame >= TY.y06.criarClick && frame < TY.y06.criarClick + 6;
  const spinner = frame >= TY.y06.criarClick && frame < TY.y06.spinnerEnd;

  // --- Toast ----------------------------------------------------------
  const toastProgress = interpolate(
    frame,
    [TY.y06.toastStart, TY.y06.toastStart + 14, TY.y06.toastEnd - 14, TY.y06.toastEnd],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // --- Câmera ---------------------------------------------------------
  const breaks = [
    0,
    TY.y06.zoomCardEnd,
    TY.y06.typeEmailEnd,
    TY.y06.typeNomeStart,
    TY.y06.typeNomeEnd,
    TY.y06.selectClick,
    TY.y06.optionClick,
    TY.y06.criarClick,
    TY.y06.dur,
  ];
  const zoom = interpolate(frame, breaks, [1.5, 1.9, 1.9, 1.9, 1.9, 2.0, 2.0, 1.75, 1.7], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const foco = [S_EMAIL, S_EMAIL, S_EMAIL, S_NOME, S_NOME, S_VALIDADE, S_VALIDADE, S_BOTAO, S_BOTAO];
  const focusX = interpolate(frame, breaks, foco.map((p) => p.x), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusY = interpolate(frame, breaks, foco.map((p) => p.y), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cam = camTo({x: focusX, y: focusY});

  // --- Cursor ---------------------------------------------------------
  // Cada alvo é alcançado e SEGURADO; o click vem >=15 frames depois.
  const cursorPath = [
    {x: S_EMAIL.x - 240, y: S_EMAIL.y + 180, frame: 0},
    {x: S_EMAIL.x, y: S_EMAIL.y, frame: TY.y06.cursorEmailEnd},
    {x: S_EMAIL.x, y: S_EMAIL.y, frame: TY.y06.typeEmailEnd},
    {x: S_NOME.x, y: S_NOME.y, frame: TY.y06.tabToNome},
    {x: S_NOME.x, y: S_NOME.y, frame: TY.y06.typeNomeEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y06.cursorSelectEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y06.dropdownOpenEnd},
    {x: S_OPCAO.x, y: S_OPCAO.y, frame: TY.y06.optionHover},
    {x: S_OPCAO.x, y: S_OPCAO.y, frame: TY.y06.optionClick},
    {x: S_BOTAO.x, y: S_BOTAO.y, frame: TY.y06.cursorButtonEnd},
    {x: S_BOTAO.x, y: S_BOTAO.y, frame: TY.y06.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <ContasCardUI
                  email={email}
                  nome={nome}
                  validade={validade}
                  focusField={focusField}
                  caret={<Caret visible={focusField !== 'none'} />}
                  selectOpen={selectOpen}
                  hoveredOption={hoveredOption}
                  botaoDisabled={botaoDisabled}
                  botaoPressed={botaoPressed}
                  spinner={spinner}
                  contas={[]}
                />
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y06.emailClick, TY.y06.selectClick, TY.y06.optionClick, TY.y06.criarClick]}
        />
      </Camera>

      {/* Teclado e toast ficam FORA da câmera: são overlays de tela, não
          elementos da página, e não devem sofrer o zoom. */}
      <KeyboardUI activeChar={activeChar} progress={keyboardProgress} />
      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast title="Conta criada" value="cliente@exemplo.com" icon="zap" progress={toastProgress} />
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Trocar o placeholder Y06 em `VideoYT.tsx`**

- [ ] **Step 3: Stills de verificação (6 frames)**

```bash
cd motion-stories
npx remotion still YTLovable out/y06-a.png --frame=940   # teclado subindo, e-mail parcial
npx remotion still YTLovable out/y06-b.png --frame=1040  # e-mail completo, foco no campo
npx remotion still YTLovable out/y06-c.png --frame=1080  # digitando o nome
npx remotion still YTLovable out/y06-d.png --frame=1160  # dropdown aberto com as 6 opções
npx remotion still YTLovable out/y06-e.png --frame=1262  # click no botão (ripple)
npx remotion still YTLovable out/y06-f.png --frame=1300  # toast "Conta criada"
```

Checklist por still: cursor **em cima** do elemento certo (não deslocado); ripple dentro do elemento; tecla acesa igual ao último caractere do campo; botão ainda cinza antes de `buttonEnabled` e laranja depois; dropdown não cortado pela borda do viewport.

- [ ] **Step 4: Corrigir a calibração se algum still reprovar**

Se o cursor não estiver em cima do alvo, o erro está nos POIs de `ContasCardUI` (Task 3) — corrigir **lá**, não com offsets locais nesta cena. Foi assim que a S03 acumulou dívida.

- [ ] **Step 5: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y06 — criar conta com teclado, dropdown e toast

Tecla acesa = último caractere já digitado (senão teclado e campo saem de
fase); botão respeita a mesma condição de podeCriar do produto.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 10: Y07 — A senha gerada

**Files:**
- Create: `motion-stories/src/yt/scenes/Y07Senha.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y07`, `ContasCardUI` + `POI_SENHA`/`POI_COPIAR`, `Cursor`, `Toast`, `camTo`, `toScreen`, `enter`.
- Produces: `Y07Senha`.

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_COPIAR, POI_SENHA} from '../ui/ContasCardUI';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const S_SENHA = toScreen(POI_SENHA.x, POI_SENHA.y);
const S_COPIAR = toScreen(POI_COPIAR.x, POI_COPIAR.y);

const CONTA = {
  email: 'cliente@exemplo.com',
  validade: 'Vitalício',
  origem: 'Manual' as const,
  device: 'Sem dispositivo' as const,
};

/**
 * Y07 — o bloco laranja da credencial. O aviso pulsa porque a senha não é
 * recuperável (é literalmente o que o texto do produto diz), e o vídeo
 * precisa que isso registre antes do copiar.
 */
export const Y07Senha: React.FC = () => {
  const frame = useCurrentFrame();

  const senhaProgress = enter(frame, 0, TY.y07.blocoRevealEnd);
  const copied = frame >= TY.y07.copiedStart;

  // Pulso do aviso: senoide suave, só depois que o bloco terminou de abrir.
  const pulse =
    frame >= TY.y07.avisoPulseStart ? 0.85 + Math.sin((frame - TY.y07.avisoPulseStart) / 6) * 0.15 : 1;

  const toastProgress = interpolate(
    frame,
    [TY.y07.toastStart, TY.y07.toastStart + 14, TY.y07.toastEnd - 14, TY.y07.toastEnd],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const breaks = [0, TY.y07.zoomCredEnd, TY.y07.copyClick, TY.y07.pullbackStart, TY.y07.dur];
  const zoom = interpolate(frame, breaks, [1.7, 2.1, 2.1, 2.1, 1.55], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const foco = [S_SENHA, S_SENHA, S_SENHA, S_SENHA, {x: S_SENHA.x + 200, y: S_SENHA.y + 120}];
  const focusX = interpolate(frame, breaks, foco.map((p) => p.x), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusY = interpolate(frame, breaks, foco.map((p) => p.y), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cam = camTo({x: focusX, y: focusY});

  const cursorPath = [
    {x: S_SENHA.x - 300, y: S_SENHA.y + 160, frame: 0},
    {x: S_COPIAR.x, y: S_COPIAR.y, frame: TY.y07.cursorCopyEnd},
    {x: S_COPIAR.x, y: S_COPIAR.y, frame: TY.y07.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <div style={{filter: `drop-shadow(0 0 ${18 * (pulse - 0.7)}px rgba(255,106,0,0.55))`}}>
                  <ContasCardUI
                    email=""
                    nome=""
                    validade="Vitalício"
                    focusField="none"
                    botaoDisabled
                    senha={{email: CONTA.email, password: 'Xk7#mQ2p'}}
                    senhaProgress={senhaProgress}
                    copied={copied}
                    contas={[CONTA]}
                  />
                </div>
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor path={cursorPath} clickFrames={[TY.y07.copyClick]} />
      </Camera>

      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast
          title="Credencial copiada"
          value="cliente@exemplo.com"
          icon="zap"
          progress={toastProgress}
          highlight
        />
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Trocar o placeholder Y07 e renderizar stills**

```bash
cd motion-stories
npx remotion still YTLovable out/y07-a.png --frame=1400  # bloco abrindo
npx remotion still YTLovable out/y07-b.png --frame=1460  # credencial legível em zoom
npx remotion still YTLovable out/y07-c.png --frame=1545  # ✓ copiado + toast
```

Conferir: a senha `Xk7#mQ2p` é legível; o ícone vira ✓ verde após `copiedStart`; o cursor está em cima do ícone.

- [ ] **Step 3: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y07 — reveal da credencial, aviso pulsante e copiar

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 11: Y09 — Extensão em ação

**Files:**
- Create: `motion-stories/src/yt/scenes/Y09Extensao.tsx`
- Modify: `motion-stories/src/yt/ui/LovablePageUI.tsx` (nova prop `downloadPressed`)
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y09`, `ExtensionPopupUI`, `LovableAppUI`, `BrowserChrome`, `LovablePageUI`, `ContasCardUI`, `Cursor`, `Caret`, `typewriter`, `enter`.
- Produces: `Y09Extensao`.

A cena tem duas metades separadas por um corte interno em `cutLovable`: primeiro o painel + popup, depois a tela do Lovable em tela cheia.

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Caret} from '../../components/Caret';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI} from '../ui/ContasCardUI';
import {ExtensionPopupUI} from '../ui/ExtensionPopupUI';
import {LovableAppUI} from '../ui/LovableAppUI';
import {camTo, toScreen, SCREEN_CENTER, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {C, fontMono} from '../../lib/theme';
import {EASE_INOUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const EMAIL = 'cliente@exemplo.com';
const SENHA_MASCARA = '••••••••';
const PROMPT = 'cria uma landing de vendas';

// Botão "Baixar Extensão" dentro do banner: local (196, 300) no viewport.
const S_DOWNLOAD = toScreen(196, 300);
// Botão "Entrar" do popup, ancorado no canto superior direito do viewport.
const POPUP_RIGHT = 120;
const POPUP_TOP = 70;
const S_ENTRAR = toScreen(1760 - POPUP_RIGHT - 190, POPUP_TOP + 260);

/**
 * Y09 — instala, entra e mostra o resultado. O corte interno (cutLovable)
 * troca o palco: antes dele o palco é o painel, depois é o Lovable em tela
 * cheia. Duas metades numa cena só porque a narração é contínua.
 */
export const Y09Extensao: React.FC = () => {
  const frame = useCurrentFrame();
  const noLovable = frame >= TY.y09.cutLovable;

  // --- Metade 1: painel + popup ---------------------------------------
  const downloadPressed = frame >= TY.y09.downloadClick && frame < TY.y09.downloadClick + 6;
  const downloadBar = enter(frame, TY.y09.downloadClick, TY.y09.downloadBarEnd - TY.y09.downloadClick);
  const popupProgress = enter(frame, TY.y09.downloadBarEnd, TY.y09.popupEnterEnd - TY.y09.downloadBarEnd);

  const metadeLogin = Math.floor((TY.y09.typeLoginStart + TY.y09.typeLoginEnd) / 2);
  const emailDigitado = typewriter(EMAIL, frame, TY.y09.typeLoginStart, 3);
  const senhaDigitada = typewriter(SENHA_MASCARA, frame, metadeLogin, 4);
  const focusLogin: 'none' | 'email' | 'senha' =
    frame >= metadeLogin && frame < TY.y09.entrarClick
      ? 'senha'
      : frame >= TY.y09.typeLoginStart
        ? 'email'
        : 'none';

  const entrarPressed = frame >= TY.y09.entrarClick && frame < TY.y09.entrarClick + 6;
  const spinner = frame >= TY.y09.entrarClick && frame < TY.y09.spinnerEnd;
  const connected = frame >= TY.y09.connectedStart;

  const zoom1 = interpolate(
    frame,
    [0, TY.y09.downloadClick, TY.y09.popupEnterEnd, TY.y09.cutLovable],
    [1.3, 1.45, 1.55, 1.55],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const foco1X = interpolate(
    frame,
    [0, TY.y09.downloadClick, TY.y09.popupEnterEnd],
    [S_DOWNLOAD.x, S_DOWNLOAD.x, S_ENTRAR.x],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const foco1Y = interpolate(
    frame,
    [0, TY.y09.downloadClick, TY.y09.popupEnterEnd],
    [S_DOWNLOAD.y, S_DOWNLOAD.y, S_ENTRAR.y],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const cam1 = camTo({x: foco1X, y: foco1Y});

  // --- Metade 2: Lovable ----------------------------------------------
  const infinito = frame >= TY.y09.infinityStart;
  const bloom = enter(frame, TY.y09.infinityStart, 26);
  const prompt = typewriter(PROMPT, frame, TY.y09.promptTypeStart, 2);
  const zoom2 = interpolate(frame, [TY.y09.cutLovable, TY.y09.dur], [1.12, 1.0], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  if (noLovable) {
    return (
      <AbsoluteFill>
        <Background beams={1} />
        <Camera zoom={zoom2}>
          <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
            <div
              className="rounded-2xl overflow-hidden border border-white/[0.08]"
              style={{
                width: 1500,
                height: 840,
                position: 'relative',
                boxShadow: '0 60px 160px -40px rgba(255,106,0,0.3)',
              }}
            >
              <LovableAppUI
                creditos={infinito ? 'infinito' : 0}
                bloom={bloom}
                prompt={prompt}
                resposta={frame >= TY.y09.promptTypeEnd}
              />
            </div>
          </AbsoluteFill>
        </Camera>
        <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 42}}>
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 22,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: C.accent,
              opacity: bloom,
            }}
          >
            créditos infinitos · sem paywall
          </span>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  const cursorPath = [
    {x: SCREEN_CENTER.x, y: SCREEN_CENTER.y + 220, frame: 0},
    {x: S_DOWNLOAD.x, y: S_DOWNLOAD.y, frame: TY.y09.cursorDownloadEnd},
    {x: S_DOWNLOAD.x, y: S_DOWNLOAD.y, frame: TY.y09.downloadBarEnd},
    {x: S_ENTRAR.x, y: S_ENTRAR.y, frame: TY.y09.entrarClick - 20},
    {x: S_ENTRAR.x, y: S_ENTRAR.y, frame: TY.y09.cutLovable},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom1} x={cam1.x} y={cam1.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI downloadPressed={downloadPressed}>
                <ContasCardUI
                  email=""
                  nome=""
                  validade="Vitalício"
                  focusField="none"
                  botaoDisabled
                  contas={[
                    {
                      email: EMAIL,
                      validade: 'Vitalício',
                      origem: 'Manual',
                      device: 'Sem dispositivo',
                    },
                  ]}
                />
              </LovablePageUI>

              {/* Barra de download ancorada no rodapé do viewport */}
              {downloadBar > 0 ? (
                <div
                  style={{
                    position: 'absolute',
                    left: 28,
                    bottom: 24,
                    width: 320,
                    padding: 14,
                    borderRadius: 14,
                    background: '#0d0906',
                    border: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <p style={{fontFamily: fontMono, fontSize: 12, color: 'rgba(255,255,255,0.6)'}}>
                    creditos-infinitos.zip
                  </p>
                  <div
                    style={{
                      marginTop: 8,
                      height: 5,
                      borderRadius: 999,
                      background: 'rgba(255,255,255,0.1)',
                    }}
                  >
                    <div
                      style={{
                        width: `${downloadBar * 100}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: C.brand,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {/* Popup da extensão ancorado no canto superior direito */}
              {popupProgress > 0 ? (
                <div style={{position: 'absolute', right: POPUP_RIGHT, top: POPUP_TOP}}>
                  <ExtensionPopupUI
                    email={emailDigitado}
                    senhaMascarada={senhaDigitada}
                    focusField={focusLogin}
                    caret={<Caret visible={focusLogin !== 'none'} />}
                    pressed={entrarPressed}
                    spinner={spinner}
                    connected={connected}
                    progress={popupProgress}
                  />
                </div>
              ) : null}
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y09.downloadClick, TY.y09.entrarClick]}
        />
      </Camera>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Ajustar `LovablePageUI` pra aceitar `downloadPressed`**

A cena passa `downloadPressed` (usado acima), então `LovablePageUI` precisa da prop nova e do repasse ao botão do banner:

```tsx
type LovablePageUIProps = {
  scrollY?: number;
  downloadPressed?: boolean;
  children: ReactNode;
};
// ... <PrimaryButton pressed={downloadPressed}> <Download size={16} /> Baixar Extensão </PrimaryButton>
```

- [ ] **Step 3: Trocar o placeholder Y09 e renderizar stills**

```bash
cd motion-stories
npx remotion still YTLovable out/y09-a.png --frame=1800  # barra de download
npx remotion still YTLovable out/y09-b.png --frame=1900  # popup com login digitado
npx remotion still YTLovable out/y09-c.png --frame=2000  # "Conectado"
npx remotion still YTLovable out/y09-d.png --frame=2080  # Lovable com ∞
```

Conferir: popup não sai do viewport; a senha aparece mascarada (nunca em claro); o `∞` está laranja com bloom; nada azul/roxo na tela do Lovable.

- [ ] **Step 4: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y09 — download, login na extensão e créditos infinitos

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 12: Y11 — Link de revenda

**Files:**
- Create: `motion-stories/src/yt/scenes/Y11LinkRevenda.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y11`, `LinksCardUI` + POIs + `LINKS_CARD_TOP`, `calcTaxa` (Task 4), `LovablePageUI` (prop `scrollY`), `Cursor`, `Caret`, `Toast`, `typewriter`, `enter`.
- Produces: `Y11LinkRevenda`.

Esta é a cena onde a taxa de 20% **precisa** aparecer na tela — é a condição do claim "100% grátis" combinado na spec.

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Caret} from '../../components/Caret';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI} from '../ui/ContasCardUI';
import {
  LinksCardUI,
  POI_GERAR,
  POI_LINK_URL,
  POI_VALIDADE_LINK,
  POI_VALOR,
} from '../ui/LinksCardUI';
import {calcTaxa} from '../lib/fee';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, EASE_OUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const VALOR_TEXTO = '97,00';
const VALOR_CENTS = 9700;
const {recebeCents} = calcTaxa(VALOR_CENTS); // 7760 — travado por teste na Task 4

// A página rola pra trazer o card de links pra dentro do viewport. Todo POI
// do card é local à página, então subtrai-se o scroll ao converter.
const SCROLL_FINAL = 620;
const poiComScroll = (poi: {x: number; y: number}) => toScreen(poi.x, poi.y - SCROLL_FINAL);

const S_VALOR = poiComScroll(POI_VALOR);
const S_VALIDADE = poiComScroll(POI_VALIDADE_LINK);
const S_GERAR = poiComScroll(POI_GERAR);
const S_URL = poiComScroll(POI_LINK_URL);

const CONTA_EXISTENTE = {
  email: 'cliente@exemplo.com',
  validade: 'Vitalício',
  origem: 'Manual' as const,
  device: 'Dispositivo vinculado' as const,
};

/**
 * Y11 — cria o link de revenda. A linha de cálculo conta com números
 * tabulares e mostra a taxa de 20% explicitamente: o vídeo afirma "grátis"
 * pra criar/usar, então a taxa da revenda tem que estar visível aqui.
 */
export const Y11LinkRevenda: React.FC = () => {
  const frame = useCurrentFrame();

  const scrollY = interpolate(frame, [0, TY.y11.scrollEnd], [0, SCROLL_FINAL], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const valor = typewriter(VALOR_TEXTO, frame, TY.y11.typeValorStart, 6);
  const focusField: 'none' | 'valor' =
    frame >= TY.y11.valorClick && frame < TY.y11.cursorValidadeEnd ? 'valor' : 'none';

  // Contagem dos números da linha de cálculo. Só aparece quando o valor
  // digitado já é >= R$ 5,00 (mínimo do produto).
  const rollP = enter(frame, TY.y11.calcStart, TY.y11.calcRollEnd - TY.y11.calcStart);
  const calc =
    frame >= TY.y11.calcStart
      ? {paga: (VALOR_CENTS / 100) * rollP, recebe: (recebeCents / 100) * rollP}
      : null;

  const selectOpen = frame >= TY.y11.validadeClick && frame < TY.y11.validadeChosen;
  const hoveredOption = frame >= TY.y11.validadeClick + 16 ? '30 dias' : null;
  const validade = frame >= TY.y11.validadeChosen ? '30 dias' : 'Vitalício';

  const botaoDisabled = !(valor.length === VALOR_TEXTO.length && frame >= TY.y11.validadeChosen);
  const botaoPressed = frame >= TY.y11.gerarClick && frame < TY.y11.gerarClick + 6;
  const spinner = frame >= TY.y11.gerarClick && frame < TY.y11.spinnerEnd;

  const linhaProgress = enter(frame, TY.y11.linhaListaStart, 22);
  const links =
    frame >= TY.y11.linhaListaStart
      ? [
          {
            titulo: 'Créditos Infinitos Lovable',
            url: 'laranja.site/pay/creditos-lovable',
            valorCents: VALOR_CENTS,
            validade: '30 dias',
            vendas: 0,
            recebidoCents: 0,
          },
        ]
      : [];

  const toastProgress = interpolate(
    frame,
    [TY.y11.toastStart, TY.y11.toastStart + 14, TY.y11.toastEnd - 14, TY.y11.toastEnd],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const breaks = [
    0,
    TY.y11.scrollEnd,
    TY.y11.typeValorEnd,
    TY.y11.calcRollEnd,
    TY.y11.validadeClick,
    TY.y11.gerarClick,
    TY.y11.zoomLinkEnd,
    TY.y11.dur,
  ];
  const zoom = interpolate(frame, breaks, [1.2, 1.5, 1.75, 1.6, 1.75, 1.6, 1.9, 1.9], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const foco = [S_VALOR, S_VALOR, S_VALOR, S_VALOR, S_VALIDADE, S_GERAR, S_URL, S_URL];
  const focusX = interpolate(frame, breaks, foco.map((p) => p.x), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusY = interpolate(frame, breaks, foco.map((p) => p.y), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cam = camTo({x: focusX, y: focusY});

  const cursorPath = [
    {x: S_VALOR.x - 200, y: S_VALOR.y + 200, frame: 0},
    {x: S_VALOR.x, y: S_VALOR.y, frame: TY.y11.cursorValorEnd},
    {x: S_VALOR.x, y: S_VALOR.y, frame: TY.y11.typeValorEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y11.cursorValidadeEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y11.validadeChosen},
    {x: S_GERAR.x, y: S_GERAR.y, frame: TY.y11.cursorGerarEnd},
    {x: S_GERAR.x, y: S_GERAR.y, frame: TY.y11.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI scrollY={scrollY}>
                <ContasCardUI
                  email=""
                  nome=""
                  validade="Vitalício"
                  focusField="none"
                  botaoDisabled
                  contas={[CONTA_EXISTENTE]}
                />
                <LinksCardUI
                  titulo="Créditos Infinitos Lovable"
                  valor={valor}
                  validade={validade}
                  focusField={focusField}
                  caret={<Caret visible={focusField === 'valor'} />}
                  selectOpen={selectOpen}
                  hoveredOption={hoveredOption}
                  calc={calc}
                  botaoDisabled={botaoDisabled}
                  botaoPressed={botaoPressed}
                  spinner={spinner}
                  links={links}
                  linhaProgress={linhaProgress}
                />
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y11.valorClick, TY.y11.validadeClick, TY.y11.gerarClick]}
        />
      </Camera>

      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast
          title="Link criado e copiado"
          value="laranja.site/pay/creditos-lovable"
          icon="zap"
          progress={toastProgress}
          highlight
        />
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Trocar o placeholder Y11 e renderizar stills**

```bash
cd motion-stories
npx remotion still YTLovable out/y11-a.png --frame=2400  # valor digitado
npx remotion still YTLovable out/y11-b.png --frame=2520  # linha de cálculo completa
npx remotion still YTLovable out/y11-c.png --frame=2700  # link na lista + toast
```

**Gate obrigatório:** no still `y11-b` a linha precisa ler exatamente
`Comprador paga R$ 97,00 · você recebe R$ 77,60 (taxa 20%)`. Se os números divergirem, o bug está na cena (`rollP` não chegou a 1 no frame escolhido) ou em `calcTaxa` — o teste da Task 4 diz qual.

- [ ] **Step 3: Lint + commit**

```bash
cd motion-stories && npm run lint && npx vitest run src/yt
git add motion-stories/src/yt
git commit -m "feat(yt): Y11 — link de revenda com taxa de 20% visível na tela

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 13: Y12 — A venda acontecendo

**Files:**
- Create: `motion-stories/src/yt/scenes/Y12Venda.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y12`, `CheckoutUI`, `BrowserChrome`, `LovablePageUI`, `ContasCardUI`, `Toast`, `enter`.
- Produces: `Y12Venda`.

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Mail} from 'lucide-react';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI} from '../ui/ContasCardUI';
import {CheckoutUI} from '../ui/CheckoutUI';
import {WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {C, fontSans} from '../../lib/theme';
import {EASE_INOUT, EASE_OUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y12 — fecha o ciclo: comprador paga, e-mail sai sozinho, conta aparece na
 * lista como "Venda · Sem dispositivo". O detalhe do dispositivo importa:
 * a conta vendida nasce SEM device, e quem vincula é o comprador no
 * primeiro login.
 */
export const Y12Venda: React.FC = () => {
  const frame = useCurrentFrame();
  const noPainel = frame >= TY.y12.cutPainelStart;

  const checkoutIn = enter(frame, 0, TY.y12.checkoutEnterEnd);
  const pagoProgress = enter(frame, TY.y12.pagoStart, 20);

  const toastProgress = interpolate(
    frame,
    [TY.y12.toastVendaStart, TY.y12.toastVendaStart + 14, TY.y12.toastVendaStart + 90, TY.y12.toastVendaStart + 104],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Envelope: voa do card até o canto direito, encolhendo.
  const envelope = interpolate(frame, [TY.y12.envelopeStart, TY.y12.envelopeEnd], [0, 1], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const envelopeVisivel = frame >= TY.y12.envelopeStart && frame <= TY.y12.envelopeEnd;

  const legenda = enter(frame, TY.y12.legendaStart, 20);

  if (!noPainel) {
    return (
      <AbsoluteFill>
        <Background beams={1} />
        <AbsoluteFill style={{opacity: checkoutIn, transform: `scale(${0.94 + checkoutIn * 0.06})`}}>
          <CheckoutUI
            titulo="Créditos Infinitos Lovable"
            valorCents={9700}
            pago={frame >= TY.y12.pagoStart}
            pagoProgress={pagoProgress}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  const zoom = interpolate(frame, [TY.y12.cutPainelStart, TY.y12.dur], [1.1, 1.35], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} y={-120}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <div style={{opacity: 1}}>
                  <ContasCardUI
                    email=""
                    nome=""
                    validade="Vitalício"
                    focusField="none"
                    botaoDisabled
                    contas={
                      frame >= TY.y12.linhaVendaStart
                        ? [
                            {
                              email: 'comprador@gmail.com',
                              validade: '30 dias',
                              origem: 'Venda',
                              device: 'Sem dispositivo',
                            },
                            {
                              email: 'cliente@exemplo.com',
                              validade: 'Vitalício',
                              origem: 'Manual',
                              device: 'Dispositivo vinculado',
                            },
                          ]
                        : [
                            {
                              email: 'cliente@exemplo.com',
                              validade: 'Vitalício',
                              origem: 'Manual',
                              device: 'Dispositivo vinculado',
                            },
                          ]
                    }
                  />
                </div>
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
      </Camera>

      {envelopeVisivel ? (
        <div
          style={{
            position: 'absolute',
            left: interpolate(envelope, [0, 1], [560, 1700]),
            top: interpolate(envelope, [0, 1], [620, 180]),
            transform: `scale(${interpolate(envelope, [0, 1], [1, 0.45])}) rotate(${interpolate(envelope, [0, 1], [-6, 12])}deg)`,
            opacity: interpolate(envelope, [0, 0.15, 0.85, 1], [0, 1, 1, 0]),
          }}
        >
          <Mail size={72} style={{color: C.brand, filter: 'drop-shadow(0 0 30px rgba(255,106,0,0.7))'}} />
        </div>
      ) : null}

      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 54}}>
        <span
          style={{
            fontFamily: fontSans,
            fontSize: 34,
            fontWeight: 600,
            color: 'white',
            opacity: legenda,
            transform: `translateY(${(1 - legenda) * 12}px)`,
          }}
        >
          o comprador vincula o PC dele no primeiro login.
        </span>
      </AbsoluteFill>

      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast title="Venda aprovada" value="R$ 77,60" icon="pix" progress={toastProgress} highlight />
      </div>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Trocar o placeholder Y12 e renderizar stills**

```bash
cd motion-stories
npx remotion still YTLovable out/y12-a.png --frame=2930  # QR
npx remotion still YTLovable out/y12-b.png --frame=3010  # PAGO
npx remotion still YTLovable out/y12-c.png --frame=3120  # painel + envelope
npx remotion still YTLovable out/y12-d.png --frame=3220  # linha "Venda · Sem dispositivo"
```

Conferir: o toast mostra `R$ 77,60` (o que o vendedor recebe, não os R$ 97,00) e a linha nova diz `Venda` e `Sem dispositivo`.

- [ ] **Step 3: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y12 — checkout pago, e-mail automático e conta na lista

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 14: Y13 — Gerenciar contas

**Files:**
- Create: `motion-stories/src/yt/scenes/Y13Gerenciar.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y13`, `ContasCardUI` + `POI_LINHA_ACOES`, `Cursor`, `camTo`, `toScreen`.
- Produces: `Y13Gerenciar`.

- [ ] **Step 1: Escrever a cena**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_LINHA_ACOES} from '../ui/ContasCardUI';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const S_ACOES = toScreen(POI_LINHA_ACOES.x, POI_LINHA_ACOES.y);
// Os três botões ficam lado a lado; deslocamentos medidos a partir do
// centro do grupo de ações (larguras de OutlineButton + gap de 6px).
const S_MAIS30 = {x: S_ACOES.x - 190, y: S_ACOES.y};
const S_VITALICIA = {x: S_ACOES.x - 60, y: S_ACOES.y};
const S_DESVINCULAR = {x: S_ACOES.x + 90, y: S_ACOES.y};

/**
 * Y13 — o que dá pra fazer depois de vender: estender, tornar vitalícia e
 * desvincular o dispositivo (o caso "o cliente trocou de PC").
 */
export const Y13Gerenciar: React.FC = () => {
  const frame = useCurrentFrame();

  const validade =
    frame >= TY.y13.clickVitalicia
      ? 'Vitalício'
      : frame >= TY.y13.click30
        ? '04/10/2026'
        : '04/09/2026';

  const device: 'Dispositivo vinculado' | 'Sem dispositivo' =
    frame >= TY.y13.clickDesvincular ? 'Sem dispositivo' : 'Dispositivo vinculado';

  const pressedAction =
    frame >= TY.y13.clickDesvincular && frame < TY.y13.clickDesvincular + 6
      ? ('desvincular' as const)
      : frame >= TY.y13.clickVitalicia && frame < TY.y13.clickVitalicia + 6
        ? ('vitalicia' as const)
        : frame >= TY.y13.click30 && frame < TY.y13.click30 + 6
          ? ('mais30' as const)
          : null;

  const zoom = interpolate(
    frame,
    [0, TY.y13.botoesStaggerStart, TY.y13.clickDesvincular, TY.y13.pullbackStart, TY.y13.dur],
    [1.4, 1.7, 1.7, 1.7, 1.35],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const cam = camTo(S_ACOES);

  const cursorPath = [
    {x: S_ACOES.x - 320, y: S_ACOES.y + 140, frame: 0},
    {x: S_MAIS30.x, y: S_MAIS30.y, frame: TY.y13.cursor30End},
    {x: S_MAIS30.x, y: S_MAIS30.y, frame: TY.y13.dataRollEnd},
    {x: S_VITALICIA.x, y: S_VITALICIA.y, frame: TY.y13.cursorVitaliciaEnd},
    {x: S_VITALICIA.x, y: S_VITALICIA.y, frame: TY.y13.infinityDataEnd},
    {x: S_DESVINCULAR.x, y: S_DESVINCULAR.y, frame: TY.y13.cursorDesvincularEnd},
    {x: S_DESVINCULAR.x, y: S_DESVINCULAR.y, frame: TY.y13.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <ContasCardUI
                  email=""
                  nome=""
                  validade="Vitalício"
                  focusField="none"
                  botaoDisabled
                  hoveredRow={frame >= TY.y13.hoverLinhaStart ? 0 : null}
                  pressedAction={pressedAction}
                  contas={[
                    {
                      email: 'comprador@gmail.com',
                      validade,
                      origem: 'Venda',
                      device,
                    },
                  ]}
                />
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y13.click30, TY.y13.clickVitalicia, TY.y13.clickDesvincular]}
        />
      </Camera>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: Stills**

```bash
cd motion-stories
npx remotion still YTLovable out/y13-a.png --frame=3400  # +30 dias (data 04/10)
npx remotion still YTLovable out/y13-b.png --frame=3500  # Vitalício
npx remotion still YTLovable out/y13-c.png --frame=3600  # Sem dispositivo
```

Conferir: o cursor está sobre o botão certo em cada um, e o botão "Desvincular" fica desabilitado depois de desvincular (a prop `disabled` do `OutlineButton` já reage a `device === 'Sem dispositivo'`).

- [ ] **Step 3: Lint + commit**

```bash
cd motion-stories && npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y13 — estender, tornar vitalícia e desvincular dispositivo

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 15: Y14 Recap + Y15 CTA

**Files:**
- Create: `motion-stories/src/yt/scenes/Y14Recap.tsx`
- Create: `motion-stories/src/yt/scenes/Y15CTA.tsx`
- Modify: `motion-stories/src/yt/VideoYT.tsx`

**Interfaces:**
- Consumes: `TY.y14`, `TY.y15`, `Background`, `Camera`, `KineticText`, `SPRING_POP`, `enter`.
- Produces: `Y14Recap`, `Y15CTA`.

- [ ] **Step 1: `Y14Recap.tsx`**

```tsx
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Zap, UserPlus, Link2, Wallet} from 'lucide-react';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {C, fontMono, fontSans} from '../../lib/theme';
import {EASE_INOUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const CARDS = [
  {icon: Zap, titulo: 'Extensão grátis', sub: 'criar e usar custa R$ 0'},
  {icon: UserPlus, titulo: 'Contas ilimitadas', sub: 'quantas você precisar'},
  {icon: Link2, titulo: 'Link de revenda', sub: 'entrega automática por e-mail'},
  {icon: Wallet, titulo: 'Você recebe 80%', sub: 'taxa de 20% só na venda'},
];

/**
 * Y14 — recap em bento. O quarto card é o que mantém o claim honesto: diz
 * quanto você recebe E de onde sai a taxa.
 */
export const Y14Recap: React.FC = () => {
  const frame = useCurrentFrame();
  const starts = [TY.y14.card1Start, TY.y14.card2Start, TY.y14.card3Start, TY.y14.card4Start];

  const tilt = interpolate(frame, [TY.y14.tiltStart, TY.y14.dur], [0.6, -0.6], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const zoom = interpolate(frame, [0, TY.y14.dur], [1.04, 1.0]);

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} tilt={tilt}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', gap: 40}}>
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 20,
              letterSpacing: '0.4em',
              textTransform: 'uppercase',
              color: C.accent,
            }}
          >
            Resumindo
          </span>
          <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24}}>
            {CARDS.map((card, i) => {
              const p = enter(frame, starts[i], 22);
              const Icon = card.icon;
              return (
                <div
                  key={card.titulo}
                  className="rounded-3xl border border-white/[0.08]"
                  style={{
                    width: 520,
                    padding: 32,
                    background: 'rgba(255,255,255,0.02)',
                    boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25)',
                    opacity: p,
                    transform: `translateY(${(1 - p) * 26}px)`,
                    fontFamily: fontSans,
                  }}
                >
                  <Icon size={28} style={{color: C.accent}} />
                  <p style={{marginTop: 16, fontSize: 30, fontWeight: 700, color: 'white'}}>
                    {card.titulo}
                  </p>
                  <p style={{marginTop: 6, fontSize: 17, color: 'rgba(255,255,255,0.5)'}}>
                    {card.sub}
                  </p>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      </Camera>
    </AbsoluteFill>
  );
};
```

- [ ] **Step 2: `Y15CTA.tsx`**

```tsx
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {ArrowDown} from 'lucide-react';
import {Background} from '../../components/Background';
import {C, fontMono, fontSans} from '../../lib/theme';
import {SPRING_POP, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y15 — CTA. laranja.site em mono grande, seta pulsando pra descrição e
 * fade to black nos últimos 15 frames.
 */
export const Y15CTA: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logo = spring({frame: frame - TY.y15.logoStart, fps, config: SPRING_POP});
  const url = enter(frame, TY.y15.urlStart, 24);
  const seta = enter(frame, TY.y15.setaStart, 18);
  const sub = enter(frame, TY.y15.subStart, 20);

  // Pulso da seta depois que ela entra.
  const setaPulse = frame >= TY.y15.setaStart ? 1 + Math.sin((frame - TY.y15.setaStart) / 7) * 0.08 : 1;

  const fade = interpolate(frame, [TY.y15.fadeToBlackStart, TY.y15.dur], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', gap: 26}}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            transform: `scale(${interpolate(logo, [0, 1], [0.7, 1])})`,
            opacity: logo,
          }}
        >
          <span style={{width: 26, height: 26, borderRadius: 8, background: C.brand}} />
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 34,
              letterSpacing: '0.24em',
              textTransform: 'uppercase',
              color: 'white',
            }}
          >
            LaranjaPay
          </span>
        </div>

        <span
          style={{
            fontFamily: fontMono,
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: C.brand,
            opacity: url,
            transform: `translateY(${(1 - url) * 18}px)`,
            textShadow: '0 0 80px rgba(255,106,0,0.5)',
          }}
        >
          laranja.site
        </span>

        <span
          style={{
            fontFamily: fontSans,
            fontSize: 26,
            color: 'rgba(255,255,255,0.6)',
            opacity: sub,
          }}
        >
          crie sua conta grátis
        </span>

        <div
          style={{
            marginTop: 22,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            opacity: seta,
            transform: `scale(${setaPulse})`,
          }}
        >
          <ArrowDown size={44} style={{color: C.accent}} />
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 22,
              letterSpacing: '0.3em',
              textTransform: 'uppercase',
              color: 'white',
            }}
          >
            Link na descrição
          </span>
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{background: '#000', opacity: fade, pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};
```

- [ ] **Step 3: Trocar os placeholders Y14/Y15, stills e commit**

```bash
cd motion-stories
npx remotion still YTLovable out/y14.png --frame=3900
npx remotion still YTLovable out/y15.png --frame=4350
npx remotion still YTLovable out/y15-fim.png --frame=4498  # deve estar quase preto
npm run lint
git add motion-stories/src/yt
git commit -m "feat(yt): Y14 recap em bento e Y15 CTA com laranja.site

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 16: Roteiro de narração com timecodes

**Files:**
- Create: `motion-stories/src/yt/lib/roteiro.ts`
- Create: `motion-stories/src/yt/lib/__tests__/roteiro.test.ts`
- Create: `motion-stories/scripts/gen-roteiro.ts`
- Create: `motion-stories/ROTEIRO-YT-LOVABLE.md` (gerado)
- Modify: `motion-stories/package.json` (script `roteiro`)

**Interfaces:**
- Consumes: `TY`, `YT_SCENES`, `formatClock` de `src/lib/format.ts`.
- Produces: `ROTEIRO: Beat[]` com `type Beat = {cena: keyof typeof TY; fala: string}`; script `npm run roteiro`.

- [ ] **Step 1: Escrever o teste que falha**

`motion-stories/src/yt/lib/__tests__/roteiro.test.ts`:

```ts
// @vitest-environment node
import {describe, it, expect} from 'vitest';
import {ROTEIRO} from '../roteiro';
import {TY} from '../timings-yt';

const PALAVRAS_POR_SEGUNDO_MAX = 3.0;

describe('roteiro', () => {
  it('tem um beat por cena, na ordem da timeline', () => {
    const ids = Object.keys(TY);
    expect(ROTEIRO.map((b) => b.cena)).toEqual(ids);
  });

  it('nenhuma fala é longa demais pro tempo da cena', () => {
    for (const beat of ROTEIRO) {
      const cena = TY[beat.cena];
      const segundos = cena.dur / 30;
      const palavras = beat.fala.trim().split(/\s+/).length;
      expect(palavras / segundos).toBeLessThanOrEqual(PALAVRAS_POR_SEGUNDO_MAX);
    }
  });

  it('nenhuma fala está vazia', () => {
    for (const beat of ROTEIRO) expect(beat.fala.trim().length).toBeGreaterThan(0);
  });

  it('não promete ausência de taxa', () => {
    const texto = ROTEIRO.map((b) => b.fala).join(' ').toLowerCase();
    expect(texto).not.toContain('sem taxa');
    expect(texto).not.toContain('nenhuma taxa');
    expect(texto).toContain('vinte por cento');
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
cd motion-stories && npx vitest run src/yt/lib/__tests__/roteiro.test.ts
```

Esperado: FAIL — módulo `../roteiro` não existe.

- [ ] **Step 3: Escrever `roteiro.ts`**

```ts
import {TY} from './timings-yt';

export type Beat = {
  cena: keyof typeof TY;
  fala: string;
};

/**
 * Falas de narração, uma por cena. O vídeo renderiza MUDO: este texto vira
 * ROTEIRO-YT-LOVABLE.md com timecodes (npm run roteiro) pra ser gravado por
 * cima. A checagem de densidade (<= 3 palavras/segundo) mora no teste.
 */
export const ROTEIRO: Beat[] = [
  {cena: 'y01', fala: 'Os créditos do Lovable acabam rápido — e o upgrade é caro.'},
  {
    cena: 'y02',
    fala: 'Você tá no meio de um projeto, o contador zera, e aparece a tela de upgrade.',
  },
  {
    cena: 'y03',
    fala: 'Existe uma extensão que destrava créditos infinitos. E dentro do LaranjaPay, criar a conta dela é de graça.',
  },
  {cena: 'y04', fala: 'Passo um: criar sua conta.'},
  {
    cena: 'y05',
    fala: 'Entra em laranja.site, abre o painel e vai em Créditos Infinitos Lovable.',
  },
  {
    cena: 'y06',
    fala: 'Digita o e-mail que vai usar, o nome é opcional, escolhe a validade — pode ser vitalícia — e clica em Criar conta. Pronto: conta criada, sem pagar nada.',
  },
  {
    cena: 'y07',
    fala: 'A senha aparece uma única vez. Copia e guarda agora, porque não tem como recuperar depois.',
  },
  {cena: 'y08', fala: 'Passo dois: usar a extensão.'},
  {
    cena: 'y09',
    fala: 'Baixa a extensão ali no topo da página, instala, e entra com o e-mail e a senha que você acabou de criar. Do lado do Lovable, o contador vira infinito. Sem paywall.',
  },
  {cena: 'y10', fala: 'E dá pra vender isso.'},
  {
    cena: 'y11',
    fala: 'Na mesma tela você gera um link de revenda. Põe o preço — noventa e sete reais, por exemplo — escolhe quantos dias de acesso o comprador leva, e clica em Gerar link. A plataforma fica com vinte por cento, e você recebe setenta e sete e sessenta por venda.',
  },
  {
    cena: 'y12',
    fala: 'Quando alguém paga pelo seu link, o sistema cria a conta e manda a credencial por e-mail sozinho. A conta vai sem dispositivo — quem vincula o computador é o comprador, no primeiro login dele.',
  },
  {
    cena: 'y13',
    fala: 'Depois, você continua no controle: estende trinta dias, torna vitalícia, ou desvincula o dispositivo se o cliente trocar de computador.',
  },
  {
    cena: 'y14',
    fala: 'Resumindo: a extensão é grátis, você cria quantas contas quiser, e ainda pode revender com link próprio ficando com oitenta por cento de cada venda.',
  },
  {cena: 'y15', fala: 'Cria sua conta grátis no laranja.site — link na descrição.'},
];
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

```bash
cd motion-stories && npx vitest run src/yt/lib/__tests__/roteiro.test.ts
```

Esperado: PASS, 4 testes. Se a densidade estourar em alguma cena, **encurtar a fala** — não aumentar a duração da cena, que quebraria o total de 4500.

- [ ] **Step 5: Escrever `scripts/gen-roteiro.ts`**

```ts
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {TY} from '../src/yt/lib/timings-yt';
import {ROTEIRO} from '../src/yt/lib/roteiro';
import {formatClock} from '../src/lib/format';

const FPS = 30;

const linhas = ROTEIRO.map((beat) => {
  const cena = TY[beat.cena];
  const ini = formatClock(cena.start / FPS);
  const fim = formatClock((cena.start + cena.dur) / FPS);
  const palavras = beat.fala.trim().split(/\s+/).length;
  const densidade = (palavras / (cena.dur / FPS)).toFixed(1);
  return `| ${ini}–${fim} | ${beat.cena.toUpperCase()} | ${beat.fala} | ${densidade} |`;
});

const md = `# Roteiro de narração — Créditos Infinitos Lovable (YouTube)

Gerado por \`npm run roteiro\` a partir de \`src/yt/lib/timings-yt.ts\` +
\`src/yt/lib/roteiro.ts\`. **Não editar à mão** — editar a fonte e regerar.

Vídeo: 1920x1080, 30fps, ${formatClock(4500 / FPS)} de duração. O render sai mudo.

| Tempo | Cena | Fala | Palavras/s |
|---|---|---|---|
${linhas.join('\n')}
`;

writeFileSync(join(import.meta.dirname, '..', 'ROTEIRO-YT-LOVABLE.md'), md, 'utf8');
console.log('ROTEIRO-YT-LOVABLE.md gerado');
```

- [ ] **Step 6: Adicionar o script ao `package.json`**

Na seção `"scripts"` de `motion-stories/package.json`, adicionar:

```json
"roteiro": "npx tsx scripts/gen-roteiro.ts"
```

Se `tsx` não estiver disponível, usar `npx vite-node scripts/gen-roteiro.ts` (o projeto já tem vitest, que traz vite-node). Escolher o que funcionar e deixar fixo no script.

- [ ] **Step 7: Gerar e conferir**

```bash
cd motion-stories && npm run roteiro && head -20 ROTEIRO-YT-LOVABLE.md
```

Esperado: tabela com 15 linhas; primeira `00:00–00:05`, última `02:20–02:30`; nenhuma densidade acima de 3.0.

- [ ] **Step 8: Lint + commit**

```bash
cd motion-stories && npm run lint && npx vitest run src/yt
git add motion-stories/src/yt/lib/roteiro.ts motion-stories/src/yt/lib/__tests__/roteiro.test.ts motion-stories/scripts motion-stories/ROTEIRO-YT-LOVABLE.md motion-stories/package.json
git commit -m "feat(yt): roteiro de narração gerado a partir dos timings

Teste trava densidade <= 3 palavras/s por cena e proíbe a frase 'sem taxa'.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Task 17: Wiring dos cortes, varredura de verificação e render final

**Files:**
- Modify: `motion-stories/src/yt/VideoYT.tsx`
- Delete: `motion-stories/src/yt/scenes/Placeholder.tsx`

**Interfaces:**
- Consumes: todas as 15 cenas, `LightSweep`.
- Produces: composição final renderizável.

- [ ] **Step 1: Inserir os `Overlay` de `LightSweep` nos cortes certos**

Cortes definidos na spec, sem ambiguidade. `LightSweep` de 12 frames em: Y01→Y02, Y05→Y06, Y06→Y07, Y11→Y12, Y12→Y13, Y13→Y14, Y14→Y15. **Sem** sweep em: Y02→Y03, Y03→Y04, Y07→Y08, Y09→Y10 (corte seco) e Y04→Y05, Y08→Y09, Y10→Y11 (zoom-through, já embutido no fim do interstitial).

```tsx
import {TransitionSeries} from '@remotion/transitions';
import {TY, TOTAL_YT} from './lib/timings-yt';
import {LightSweep} from '../components/LightSweep';
import {Y01Hook} from './scenes/Y01Hook';
// ... demais imports de cena

export {TOTAL_YT};

const SWEEP = 12;

export const VideoYT = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={TY.y01.dur}>
      <Y01Hook />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y02.dur}>
      <Y02Problema />
    </TransitionSeries.Sequence>
    {/* Y02→Y03: corte seco — o flash laranja da Y03 é a transição */}
    <TransitionSeries.Sequence durationInFrames={TY.y03.dur}>
      <Y03Solucao />
    </TransitionSeries.Sequence>
    {/* Y03→Y04: corte seco entrando no interstitial */}
    <TransitionSeries.Sequence durationInFrames={TY.y04.dur}>
      <Y04Passo1 />
    </TransitionSeries.Sequence>
    {/* Y04→Y05: zoom-through, embutido no fim da Y04 */}
    <TransitionSeries.Sequence durationInFrames={TY.y05.dur}>
      <Y05AbrirPainel />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y06.dur}>
      <Y06CriarConta />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y07.dur}>
      <Y07Senha />
    </TransitionSeries.Sequence>
    {/* Y07→Y08: corte seco */}
    <TransitionSeries.Sequence durationInFrames={TY.y08.dur}>
      <Y08Passo2 />
    </TransitionSeries.Sequence>
    {/* Y08→Y09: zoom-through */}
    <TransitionSeries.Sequence durationInFrames={TY.y09.dur}>
      <Y09Extensao />
    </TransitionSeries.Sequence>
    {/* Y09→Y10: corte seco */}
    <TransitionSeries.Sequence durationInFrames={TY.y10.dur}>
      <Y10Vender />
    </TransitionSeries.Sequence>
    {/* Y10→Y11: zoom-through */}
    <TransitionSeries.Sequence durationInFrames={TY.y11.dur}>
      <Y11LinkRevenda />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y12.dur}>
      <Y12Venda />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y13.dur}>
      <Y13Gerenciar />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y14.dur}>
      <Y14Recap />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y15.dur}>
      <Y15CTA />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);
```

- [ ] **Step 2: Apagar `Placeholder.tsx`**

```bash
rm motion-stories/src/yt/scenes/Placeholder.tsx
```

Se `npm run lint` acusar import órfão, remover o import correspondente.

- [ ] **Step 3: Confirmar que os overlays não encurtaram a timeline**

```bash
cd motion-stories && npx remotion still YTLovable out/ultimo.png --frame=4499
```

Esperado: renderiza sem erro de "frame out of range" e mostra o fim da Y15 (quase preto). Se der erro, algum `Overlay` virou `Transition` por engano.

- [ ] **Step 4: Varredura de verificação — um still por cena**

```bash
cd motion-stories
for f in 70 300 470 580 750 1100 1500 1690 1950 2230 2500 3050 3450 3900 4350; do
  npx remotion still YTLovable out/sweep-$f.png --frame=$f
done
```

Abrir os 15 e checar, em cada um: (1) nada cortado nas bordas; (2) nenhuma cor fora da paleta; (3) texto legível a 100%; (4) cursor sobre o alvo quando existir cursor.

- [ ] **Step 5: Suíte completa + lint**

```bash
cd motion-stories && npx vitest run && npm run lint
```

Esperado: todos os testes passando (os antigos de `lib/__tests__/lib.test.ts` inclusive) e lint limpo.

- [ ] **Step 6: Render final**

```bash
cd motion-stories && npx remotion render YTLovable out/yt-lovable.mp4
```

Esperado: MP4 de 1920x1080, 2min30. Assistir inteiro uma vez antes de considerar pronto — a checagem por still não pega problema de ritmo.

- [ ] **Step 7: Commit**

`out/` já está no `.gitignore` do projeto Remotion; o MP4 não entra no commit.

```bash
cd motion-stories && git add src/yt/VideoYT.tsx && git rm --cached -q src/yt/scenes/Placeholder.tsx 2>/dev/null || true
git add -A motion-stories/src/yt
git commit -m "feat(yt): wiring final dos cortes e remoção dos placeholders

Sweeps só nos cortes de bloco; interstitials entram em corte seco e saem em
zoom-through. Timeline continua fechando em 4500 frames.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

## Ordem de execução e dependências

```
T1 scaffold
 ├─ T2 layout + átomos
 │   ├─ T3 LovablePageUI + ContasCardUI
 │   │   ├─ T8 Y05 ─ T9 Y06 ─ T10 Y07 ─ T14 Y13
 │   │   └─ T13 Y12 (precisa também de T5 CheckoutUI)
 │   ├─ T4 LinksCardUI + fee ── T12 Y11
 │   └─ T5 Keyboard/Popup/Lovable/Checkout ── T6 Y01-Y03, T11 Y09
 ├─ T7 interstitials (só depende de T1)
 ├─ T15 Y14 + Y15 (só depende de T1/T2)
 └─ T16 roteiro (só depende de T1)
T17 wiring final — depende de todas
```

T7, T15 e T16 podem ser feitas a qualquer momento depois da T1/T2 — são as candidatas naturais a paralelizar.
