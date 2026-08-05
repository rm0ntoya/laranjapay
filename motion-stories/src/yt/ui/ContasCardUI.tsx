import type {ReactNode} from 'react';
import {UserPlus, KeyRound, Copy, Check, CalendarPlus, Unlink, Trash2} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {GlassCard, SectionLabel, Field, SelectField, PrimaryButton, OutlineButton} from './atoms';
import {VIEWPORT_W} from '../lib/layout';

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

// Geometria interna do card, em coordenadas LOCAIS do viewport. Primeira
// estimativa: card começaria em (80, 452) (padding 36/80 + header ~92 +
// banner ~300 + gap 24), FIELD_CY em ROW_TOP+44 e os POIs da linha de senha
// e da linha de ações em FIELD_CY+150/+300. Calibração via still (Step 3,
// `npx remotion still YTLovable out/check-contas.png --frame=1000`, mesma
// técnica da S03SaqueConfig) mostrou que essa estimativa errava a coluna Y
// em ~40-140px — os marcadores caíam abaixo do input, dentro do bloco da
// senha, e a linha de ações caía no vazio abaixo da lista. Medido pixel a
// pixel no PNG (WINDOW_LEFT=80/VIEWPORT_TOP=128 já descontados abaixo):
//   • borda superior do GlassCard "Minhas contas": screen y=560 → local 432
//     (não 452 — o gap real após o banner é menor que o estimado).
//   • borda superior dos inputs: screen y=677 → local 549 (ROW_TOP real).
//   • centro vertical dos inputs: screen y=698.5 → local 571 (FIELD_CY
//     real; a estimativa antiga dava 610, ~39px baixo demais).
//   • opção "Vitalício" no dropdown aberto (still separado com
//     selectOpen=true): screen y=750 → local 622 = FIELD_CY+51 (o "+52" da
//     estimativa original já batia).
//   • linha da credencial (e-mail · senha · copiar): screen y=812.5 →
//     local 684.5 = FIELD_CY+114 (não +150).
//   • linha de ações da conta: screen y=917 → local 789 = FIELD_CY+218
//     (não +300).
// Colunas X (email/nome/validade/botão) já batiam quase exato com
// CARD_LEFT+PAD+largura/2 — o erro nelas era só o "+210" em vez de
// "+190" (metade de 380). Botão "Criar conta" tem largura de conteúdo
// (~146px, medida no still — ícone+texto, sem width fixa).
const CARD_LEFT = 80;
const CARD_TOP = 432;
const PAD = 28;
const EMAIL_W = 380;
const NOME_W = 340;
const VALIDADE_W = 240;
const GAP = 12; // gap entre os campos da linha (Field/SelectField/PrimaryButton)
const BOTAO_W = 146; // largura de conteúdo do PrimaryButton "Criar conta", medida no still
const ROW_TOP = CARD_TOP + PAD + 89; // topo dos inputs (ícone+label + subtítulo + margem + label do campo)
const FIELD_CY = ROW_TOP + 44 / 2; // centro vertical do input (altura 44)

const COL_EMAIL = CARD_LEFT + PAD + EMAIL_W / 2;
const COL_NOME = CARD_LEFT + PAD + EMAIL_W + GAP + NOME_W / 2;
const COL_VALIDADE = CARD_LEFT + PAD + EMAIL_W + GAP + NOME_W + GAP + VALIDADE_W / 2;
const COL_BOTAO = CARD_LEFT + PAD + EMAIL_W + GAP + NOME_W + GAP + VALIDADE_W + GAP + BOTAO_W / 2;

// Bloco da senha revelada: GlassCard ocupa a largura toda do viewport
// (1760 - 2*CARD_LEFT), o bloco laranja tem padding 16 e a linha da
// credencial dentro dele tem padding '10px 14px' — o ícone de copiar
// (28px, marginLeft:'auto') encosta na borda direita desse padding.
const GLASS_RIGHT = VIEWPORT_W - CARD_LEFT; // borda direita do GlassCard, em local
const REVEAL_PAD = 16;
const ROW_PAD = 14;
const SENHA_ROW_CY = FIELD_CY + 114; // medido no still: centro da linha da credencial

export const POI_EMAIL = {x: COL_EMAIL, y: FIELD_CY};
export const POI_NOME = {x: COL_NOME, y: FIELD_CY};
export const POI_VALIDADE = {x: COL_VALIDADE, y: FIELD_CY};
export const POI_OPCAO_VITALICIO = {x: COL_VALIDADE, y: FIELD_CY + 51};
export const POI_BOTAO_CRIAR = {x: COL_BOTAO, y: FIELD_CY};
// Limites reais da linha de campos (borda esquerda do E-mail à borda
// direita do botão "Criar conta"), em coordenadas LOCAIS do viewport.
// Exportado pra quem precisa enquadrar a linha inteira na câmera (ex.:
// Y05AbrirPainel.tsx) sem reconstruir a geometria a partir de EMAIL_W/
// BOTAO_W — que não são exportadas e não deveriam precisar ser: a
// intenção ("onde a linha começa e termina") já vem pronta aqui.
export const POI_LINHA_CAMPOS_BOUNDS = {
  left: COL_EMAIL - EMAIL_W / 2,
  right: COL_BOTAO + BOTAO_W / 2,
  cy: FIELD_CY,
};
// x medido no still (email "cliente@exemplo.com" + senha "Xk7#mQ2p"): o
// centro da senha cai ~230px depois do início do conteúdo da linha.
export const POI_SENHA = {x: CARD_LEFT + PAD + REVEAL_PAD + ROW_PAD + 230, y: SENHA_ROW_CY};
export const POI_COPIAR = {x: GLASS_RIGHT - PAD - REVEAL_PAD - ROW_PAD - 14, y: SENHA_ROW_CY};
// Linha de ações (+30 dias / Vitalícia / Desvincular / lixeira) do primeiro
// card da lista: cluster fica encostado na borda direita do row (padding
// 16) porque o bloco de texto à esquerda tem flex:1. Largura do cluster
// (~360px) medida no still. O X (FIELD_CY+218 originalmente proposto pro Y,
// não o X) já batia certo — confirmado por pixel scan na Task 14 (still
// flat, zoom=1: cluster de 1279 a 1629 local, centro 1454, a 2px da
// fórmula). O Y estava errado: a estimativa original (FIELD_CY+218) supunha
// o bloco da senha revelada acima da lista (que empurra a linha ~150px pra
// baixo — é o caso da Y07Senha, único outro lugar que mostra `contas` com
// `senha` preenchida). Mas nenhuma cena usava esta constante ainda, e o
// primeiro consumidor real (Y13Gerenciar) mostra a lista SEM o bloco de
// senha — mesmo layout da Y06/Y12. Pixel scan no still flat (frame 3380,
// zoom=1/cam=0) achou a borda do botão em y=767..800 (centro 784 em tela,
// 656 local) contra os 789 da fórmula antiga: FIELD_CY+85, não FIELD_CY+218.
export const POI_LINHA_ACOES = {x: GLASS_RIGHT - PAD - 16 - 360 / 2, y: FIELD_CY + 85};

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
