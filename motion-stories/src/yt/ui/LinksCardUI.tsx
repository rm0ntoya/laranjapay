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
// de contas (`ContasCardUI`, com 1 conta na lista — o mesmo estado que a
// cena Y11 usa); o topo depende do scroll aplicado pela cena, então os POIs
// aqui são relativos ao TOPO DO CARD e a cena soma o offset de scroll.
//
// Estimativa original do plano (todos os valores abaixo, além de
// BOTAO_W=146 herdado do ContasCardUI): LINKS_CARD_TOP=980,
// FIELD_CY=LINKS_CARD_TOP+PAD+86+22+22 (=1152), POI_CALC=FIELD_CY+74,
// POI_LINK_URL=FIELD_CY+190. Calibração via still (mesma técnica da
// ContasCardUI/S03SaqueConfig): trocou-se temporariamente o
// `Placeholder id="Y11"` em `VideoYT.tsx` por um render fixo — BrowserChrome
// > LovablePageUI(scrollY=620, o mesmo SCROLL_FINAL que a cena Y11 vai usar)
// > ContasCardUI(contas=[1 conta]) > LinksCardUI(valor="97,00",
// calc={{paga:97, recebe:77.6}}) — com marcadores vermelhos de 8×8 em cada
// POI, e rodou-se:
//   npx remotion still YTLovable out/check-links-1.png --frame=2280   (links=[])
//   npx remotion still YTLovable out/check-links-2.png --frame=2280   (links=[1 item], pra achar POI_LINK_URL)
// Medição pixel a pixel (Python/Pillow, mesmo método do ContasCardUI:
// varrer linhas/colunas em busca de transições de cor pra achar bordas de
// caixa e bounding box de texto). screen→local: x_local = x_screen −
// WINDOW_LEFT(80); y_local = y_screen + SCROLL(620) − VIEWPORT_TOP(128), ou
// seja y_local = y_screen + 492.
//
// | Elemento | Screen (still) | Local |
// |---|---|---|
// | Borda superior do GlassCard "Links de revenda" | y=257 | 749 (LINKS_CARD_TOP) |
// | Borda superior dos inputs (Título) | y=374 | 866 (ROW_TOP) |
// | Borda inferior dos inputs | y=418 | 910 |
// | Centro vertical dos inputs | y=396 | **888** (FIELD_CY) |
// | Caixa "Título" (largura) | x=[190,630] | centro local 330 |
// | Caixa "Valor (R$)" (largura) | x=[642,862] | centro local 672 |
// | Caixa "Validade" (largura) | x=[874,1094] | centro local 904 |
// | Botão "Gerar link" (laranja sólido) | x=[1106,1241] | centro local **1093** |
// | Linha "Comprador paga...(taxa 20%)" (bounding box do texto) | y=[436,451], centro 443.5 | centro local **935** = FIELD_CY+47 |
// | Linha da URL do link gerado ("laranja.site/pay/creditos-lovable") | y=[527,538], centro 532.5 | centro local **1024** = FIELD_CY+136 |
//
// A estimativa original errava a coluna Y por ~260-390px: os 4 marcadores da
// linha de campos caíam no vazio abaixo do card inteiro (fora de qualquer
// elemento), o marcador de POI_CALC caía no vazio entre o card e a lista, e
// POI_LINK_URL caía ainda mais abaixo, também no vazio.
const CARD_LEFT = 80;
export const LINKS_CARD_TOP = 749; // medido no still, ver tabela acima
const PAD = 28;
const ROW_TOP = LINKS_CARD_TOP + PAD + 89; // mesma fórmula do ContasCardUI (cabeçalho+subtítulo+label têm a mesma estrutura)
const FIELD_CY = ROW_TOP + 44 / 2; // centro vertical do input (altura 44)

// Larguras dos campos (Título 440 / Valor 220 / Validade 220, GAP=12 entre
// eles) batiam com a estimativa original — só a coluna Y e a largura do
// botão precisaram de correção. BOTAO_W medido no still (conteúdo "Gerar
// link" é mais curto que "Criar conta" do ContasCardUI, daí 136 e não 146).
const TITULO_W = 440;
const VALOR_W = 220;
const VALIDADE_W = 220;
const GAP = 12;
const BOTAO_W = 136;

const COL_TITULO = CARD_LEFT + PAD + TITULO_W / 2;
const COL_VALOR = CARD_LEFT + PAD + TITULO_W + GAP + VALOR_W / 2;
const COL_VALIDADE = CARD_LEFT + PAD + TITULO_W + GAP + VALOR_W + GAP + VALIDADE_W / 2;
const COL_GERAR = CARD_LEFT + PAD + TITULO_W + GAP + VALOR_W + GAP + VALIDADE_W + GAP + BOTAO_W / 2;

export const POI_TITULO = {x: COL_TITULO, y: FIELD_CY};
export const POI_VALOR = {x: COL_VALOR, y: FIELD_CY};
export const POI_VALIDADE_LINK = {x: COL_VALIDADE, y: FIELD_CY};
export const POI_GERAR = {x: COL_GERAR, y: FIELD_CY};
export const POI_CALC = {x: COL_TITULO, y: FIELD_CY + 47};
// Centro medido da URL "laranja.site/pay/creditos-lovable" na lista — como
// o texto real varia por título/slug, este POI é calibrado pro exemplo
// usado no vídeo (mesmo caso do POI_SENHA no ContasCardUI), não uma posição
// matematicamente fixa.
export const POI_LINK_URL = {x: CARD_LEFT + PAD + 131, y: FIELD_CY + 136};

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
