// Mensagens de WhatsApp para o inquilino: uma por tipo, editável em Configurações.
// Na hora de enviar, o app usa sempre a mensagem salva daquele tipo, sem perguntar nada.
import { db, imovelDe, inquilinoDe } from './db.js';
import { ic } from './icones.js';
import { esc, linkWhats } from './ui.js';
import { hojeBR, brl, dataBR, competenciaExtenso } from './calc.js';

export const TIPOS = {
  vencendo: {
    titulo: 'Lembrete de vencimento',
    descricao: 'Enviada pelo botão WhatsApp de um aluguel que ainda vai vencer.',
    campos: ['primeiro_nome', 'nome', 'imovel', 'mes', 'valor', 'vencimento', 'quando', 'proprietario'],
  },
  atrasado: {
    titulo: 'Cobrança de aluguel atrasado',
    descricao: 'Enviada pelo botão WhatsApp de um aluguel em atraso.',
    campos: ['primeiro_nome', 'nome', 'imovel', 'mes', 'valor', 'vencimento', 'dias_atraso', 'proprietario'],
  },
  recibo: {
    titulo: 'Envio de recibo',
    descricao: 'Enviada junto com o recibo, depois de registrar um pagamento.',
    campos: ['primeiro_nome', 'nome', 'imovel', 'mes', 'valor', 'pago_em', 'numero_recibo', 'link_recibo', 'proprietario'],
  },
};

export const CAMPOS = {
  primeiro_nome: ['Primeiro nome do inquilino', 'Maria'],
  nome: ['Nome completo do inquilino', 'Maria Aparecida Souza'],
  imovel: ['Nome do imóvel', 'Casa Rua das Flores'],
  mes: ['Mês do aluguel', 'dezembro de 2026'],
  valor: ['Valor do aluguel', 'R$ 1.800,00'],
  vencimento: ['Data de vencimento', '10/12/2026'],
  quando: ['"vence hoje", "vence amanhã" ou "vence em 10/12/2026"', 'vence em 10/12/2026'],
  dias_atraso: ['Dias de atraso, ex.: "5 dias"', '5 dias'],
  pago_em: ['Data do pagamento', '09/12/2026'],
  numero_recibo: ['Número do recibo', '000026'],
  link_recibo: ['Link do PDF do recibo', 'https://…/recibo.pdf'],
  proprietario: ['Seu nome (Configurações → Proprietário)', 'José'],
};

export const PADRAO = {
  vencendo: 'Olá, {primeiro_nome}! Tudo bem? Passando para lembrar que o aluguel de {mes} do imóvel {imovel}, no valor de {valor}, {quando}. Qualquer dúvida, estou à disposição!',
  atrasado: 'Olá, {primeiro_nome}! Tudo bem? O aluguel de {mes} do imóvel {imovel}, no valor de {valor}, com vencimento em {vencimento}, ainda consta em aberto aqui. Consegue verificar, por favor? Obrigado!',
  recibo: 'Olá, {primeiro_nome}! Segue o recibo do aluguel de {mes} do imóvel {imovel}, no valor de {valor}, pago em {pago_em}.\n\nRecibo (PDF): {link_recibo}\n\nObrigado!',
};

/** Mensagem salva em Configurações para o tipo (ou a padrão). */
export function modelo(tipo) {
  const t = db.config?.mensagens?.[tipo];
  return typeof t === 'string' && t.trim() ? t : PADRAO[tipo];
}

/** Troca {campo} pelos valores. Linhas com campo sem valor (ex.: link do recibo) são removidas. */
export function preencher(texto, vars) {
  return String(texto)
    .split('\n')
    .filter((linha) => !/\{(\w+)\}/.test(linha) || [...linha.matchAll(/\{(\w+)\}/g)].every(([, k]) => !(k in vars) || vars[k] !== ''))
    .join('\n')
    .replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const exemplo = () => Object.fromEntries(Object.entries(CAMPOS).map(([k, [, v]]) => [k, k === 'proprietario' ? (primeiro(db.config?.proprietario_nome) || v) : v]));

const primeiro = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';

function base(contrato) {
  const inq = inquilinoDe(contrato), imo = imovelDe(contrato);
  return { primeiro_nome: primeiro(inq.nome), nome: inq.nome || '', imovel: imo.apelido || '', proprietario: primeiro(db.config?.proprietario_nome) };
}

export function varsCobranca(cob) {
  const hoje = hojeBR();
  const quando = cob.vencimento === hoje ? 'vence hoje'
    : cob.diasParaVencer === 1 ? 'vence amanhã' : `vence em ${dataBR(cob.vencimento)}`;
  const d = cob.diasAtraso || 0;
  return {
    ...base(cob.contrato), mes: competenciaExtenso(cob.competencia), valor: brl(cob.valor),
    vencimento: dataBR(cob.vencimento), quando, dias_atraso: `${d} ${d === 1 ? 'dia' : 'dias'}`,
  };
}

export function varsRecibo(pag, contrato, link) {
  return {
    ...base(contrato), mes: competenciaExtenso(pag.competencia), valor: brl(pag.valor_pago),
    pago_em: dataBR(pag.data_pagamento), numero_recibo: String(pag.numero_recibo || '').padStart(6, '0'),
    link_recibo: link || '',
  };
}

/** Mensagem do tipo já preenchida com os dados. */
export function textoMensagem(tipo, vars) { return preencher(modelo(tipo), vars); }

/** Botão de WhatsApp de uma cobrança: abre direto com a mensagem salva do tipo. */
export function botaoWhatsCobranca(cob, tipo, pequeno = true) {
  const inq = inquilinoDe(cob.contrato);
  const url = linkWhats(inq.telefone, textoMensagem(tipo, varsCobranca(cob)));
  if (!url) return '';
  return `<a class="btn whats ${pequeno ? 'pequeno' : ''}" href="${esc(url)}" target="_blank" rel="noopener">${ic.whats} WhatsApp</a>`;
}
