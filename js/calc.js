// Regras de cobrança — usadas pelo app (navegador) e pelo aviso diário por e-mail (Node).
// Datas são sempre strings "AAAA-MM-DD" para evitar problemas de fuso horário.

export const FUSO = 'America/Sao_Paulo';

export function hojeBR(agora = new Date()) {
  // en-CA formata como AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

const pad = (n) => String(n).padStart(2, '0');
export const iso = (a, m, d) => `${a}-${pad(m)}-${pad(d)}`;
export const partes = (s) => s.split('-').map(Number);
export const ultimoDia = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();

export function addMeses(a, m, n) {
  const t = a * 12 + (m - 1) + n;
  return [Math.floor(t / 12), (t % 12) + 1];
}

export function diasEntre(de, ate) {
  const [a1, m1, d1] = partes(de);
  const [a2, m2, d2] = partes(ate);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000);
}

export function addDias(s, n) {
  const [a, m, d] = partes(s);
  const dt = new Date(Date.UTC(a, m - 1, d + n));
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Data em que o contrato deixa de gerar cobranças (encerramento antecipado ou fim previsto). */
export function fimEfetivo(c) {
  if (c.encerrado_em && c.data_fim) return c.encerrado_em < c.data_fim ? c.encerrado_em : c.data_fim;
  return c.encerrado_em || c.data_fim || null;
}

export function contratoAtivo(c, hoje) {
  if (c.data_inicio > hoje) return false;
  if (c.encerrado_em && c.encerrado_em <= hoje) return false;
  return true; // contrato vencido sem encerramento continua ativo (prorrogado por prazo indeterminado)
}

/** Vencimento do contrato no mês (ajusta dia 31 em meses curtos). */
export function vencimentoNoMes(c, a, m) {
  return iso(a, m, Math.min(c.dia_vencimento, ultimoDia(a, m)));
}

/** Cobrança do contrato no mês a/m, ou null se não houver. */
export function cobrancaNoMes(c, a, m) {
  const venc = vencimentoNoMes(c, a, m);
  if (venc < c.data_inicio) return null;
  // Depois do fim previsto, só para de cobrar se o contrato foi encerrado.
  if (c.encerrado_em && venc > c.encerrado_em) return null;
  return { contrato: c, competencia: iso(a, m, 1), vencimento: venc, valor: Number(c.valor_aluguel) };
}

function indexarPagamentos(pagamentos) {
  const idx = new Map();
  for (const p of pagamentos) idx.set(`${p.contrato_id}|${p.competencia}`, p);
  return idx;
}

function comStatus(cob, idx, hoje) {
  const pagamento = idx.get(`${cob.contrato.id}|${cob.competencia}`) || null;
  let status = 'pendente';
  if (pagamento) status = 'pago';
  else if (cob.vencimento < hoje) status = 'atrasado';
  return { ...cob, pagamento, status, diasAtraso: status === 'atrasado' ? diasEntre(cob.vencimento, hoje) : 0 };
}

/** Todas as cobranças de um mês, com status. */
export function cobrancasDoMes(contratos, pagamentos, a, m, hoje) {
  const idx = indexarPagamentos(pagamentos);
  const lista = [];
  for (const c of contratos) {
    const cob = cobrancaNoMes(c, a, m);
    if (cob) lista.push(comStatus(cob, idx, hoje));
  }
  return lista.sort((x, y) => x.vencimento.localeCompare(y.vencimento));
}

/** Cobranças de todos os meses entre (a1,m1) e (a2,m2), inclusive. */
export function cobrancasPeriodo(contratos, pagamentos, a1, m1, a2, m2, hoje) {
  const out = [];
  let [a, m] = [a1, m1];
  while (a * 12 + m <= a2 * 12 + m2) {
    out.push(...cobrancasDoMes(contratos, pagamentos, a, m, hoje));
    [a, m] = addMeses(a, m, 1);
  }
  return out;
}

/** Primeiro mês com cobrança entre todos os contratos. */
export function primeiroMes(contratos) {
  if (!contratos.length) return null;
  const ini = contratos.map((c) => c.data_inicio).sort()[0];
  const [a, m] = partes(ini);
  return [a, m];
}

/**
 * Alertas para o proprietário:
 *  - vencendo: cobranças não pagas que vencem de hoje até N dias
 *  - atrasados: cobranças vencidas e não pagas
 *  - fimContrato: contratos (não encerrados) cujo fim é em até N dias, ou já passou
 */
export function calcularAlertas(contratos, pagamentos, config, hoje) {
  const diasVenc = Number(config?.dias_aviso_vencimento ?? 5);
  const diasFim = Number(config?.dias_aviso_fim_contrato ?? 60);
  const [ah, mh] = partes(hoje);
  const limite = addDias(hoje, diasVenc);
  const [al, ml] = partes(limite);
  const ini = primeiroMes(contratos) || [ah, mh];

  const todas = cobrancasPeriodo(contratos, pagamentos, ini[0], ini[1], al, ml, hoje);
  const atrasados = todas.filter((c) => c.status === 'atrasado')
    .sort((x, y) => x.vencimento.localeCompare(y.vencimento));
  const vencendo = todas.filter((c) => c.status === 'pendente' && c.vencimento >= hoje && c.vencimento <= limite)
    .map((c) => ({ ...c, diasParaVencer: diasEntre(hoje, c.vencimento) }));

  const fimContrato = contratos
    .filter((c) => c.data_fim && !c.encerrado_em)
    .map((c) => ({ contrato: c, diasParaFim: diasEntre(hoje, c.data_fim) }))
    .filter((x) => x.diasParaFim <= diasFim)
    .sort((x, y) => x.diasParaFim - y.diasParaFim);

  return { vencendo, atrasados, fimContrato };
}

export const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBR = (s) => (s ? s.split('-').reverse().join('/') : '');
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const competenciaExtenso = (s) => { const [a, m] = partes(s); return `${MESES[m - 1]} de ${a}`; };
