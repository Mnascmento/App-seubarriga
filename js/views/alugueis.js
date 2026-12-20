import { db, recarregar, imovelDe, inquilinoDe, porId } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, modalForm, confirmar, aviso, erro, vazio, etiquetaStatus, iniciais, compartilharOuBaixar } from '../ui.js';
import { hojeBR, partes, addMeses, cobrancasDoMes, brl, dataBR, MESES, competenciaExtenso, vencimentoNoMes } from '../calc.js';
import { botaoWhats } from './painel.js';
import { gerarRecibo } from '../pdf.js';

const FORMAS = ['Pix', 'Dinheiro', 'Transferência', 'Depósito', 'Boleto', 'Cartão', 'Outro'].map((f) => [f, f]);

export function registrarPagamento(cob, aoSalvar, pagamentoExistente = null) {
  const inq = inquilinoDe(cob.contrato), imo = imovelDe(cob.contrato);
  const campos = [
    { nome: 'data_pagamento', rotulo: 'Data do pagamento', tipo: 'date', obrigatorio: true, col: 3 },
    { nome: 'valor_pago', rotulo: 'Valor recebido (R$)', tipo: 'number', passo: '0.01', min: 0, obrigatorio: true, col: 3 },
    { nome: 'forma', rotulo: 'Forma de pagamento', tipo: 'select', opcoes: FORMAS, col: 3 },
    { nome: 'observacoes', rotulo: 'Observações', tipo: 'text', col: 6, placeholder: 'Opcional — sai no recibo' },
  ];
  const valores = pagamentoExistente || { data_pagamento: hojeBR(), valor_pago: cob.valor, forma: 'Pix' };
  modalForm({
    titulo: `${pagamentoExistente ? 'Editar pagamento' : 'Registrar pagamento'} · ${competenciaExtenso(cob.competencia)}`,
    campos, valores,
    textoSalvar: pagamentoExistente ? 'Salvar' : 'Confirmar pagamento',
    aoSalvar: async (d) => {
      let pag;
      if (pagamentoExistente) pag = await db.motor.atualizar('pagamentos', pagamentoExistente.id, d);
      else pag = await db.motor.inserir('pagamentos', { ...d, contrato_id: cob.contrato.id, competencia: cob.competencia });
      await recarregar('pagamentos');
      aoSalvar?.();
      aviso(pagamentoExistente ? 'Pagamento atualizado.' : `Pagamento de ${inq.nome?.split(' ')[0] || ''} registrado!`);
      if (!pagamentoExistente) oferecerRecibo(pag);
    },
  }).el.querySelector('.corpo').insertAdjacentHTML('afterbegin',
    `<p style="margin:0 0 14px;color:var(--texto-2)"><b style="color:var(--texto)">${esc(imo.apelido)}</b> · ${esc(inq.nome)}<br>Vencimento ${dataBR(cob.vencimento)} · ${brl(cob.valor)}</p>`);
}

async function oferecerRecibo(pag) {
  if (await confirmar('Quer gerar o recibo deste pagamento agora?', { titulo: 'Recibo', ok: 'Gerar recibo' })) emitirRecibo(pag);
}

export async function emitirRecibo(pag) {
  try {
    const contrato = porId('contratos', pag.contrato_id);
    const [a, m] = partes(pag.competencia);
    const { blob, nome } = await gerarRecibo({
      pagamento: { ...pag, _vencimento: vencimentoNoMes(contrato, a, m) },
      contrato, imovel: imovelDe(contrato), inquilino: inquilinoDe(contrato), config: db.config,
    });
    await compartilharOuBaixar(blob, nome, 'Recibo de aluguel');
  } catch (e) { erro(e); }
}

export async function desfazerPagamento(pag, aoSalvar) {
  if (!(await confirmar(`Desfazer o pagamento de ${competenciaExtenso(pag.competencia)}? O aluguel volta a ficar em aberto.`, { titulo: 'Desfazer pagamento', ok: 'Desfazer', perigo: true }))) return;
  try { await db.motor.excluir('pagamentos', pag.id); await recarregar('pagamentos'); aviso('Pagamento desfeito.'); aoSalvar?.(); }
  catch (e) { erro(e); }
}

/** Ações de uma cobrança (usado aqui e no detalhe do contrato). */
export function acoesCobranca(c) {
  if (c.pagamento) {
    return `<button class="btn claro pequeno" data-recibo="${c.pagamento.id}">${ic.recibo} Recibo</button>
      <button class="btn claro pequeno icone" data-editar-pag="${c.contrato.id}|${c.competencia}" aria-label="Editar pagamento">${ic.editar}</button>
      <button class="btn claro pequeno icone" data-desfazer="${c.pagamento.id}" aria-label="Desfazer pagamento">${ic.desfazer}</button>`;
  }
  return `${botaoWhats(c, c.status === 'atrasado' ? 'atrasado' : 'vencendo')}
    <button class="btn verde pequeno" data-pagar="${c.contrato.id}|${c.competencia}">${ic.check} Recebi</button>`;
}

export function ligarAcoesCobranca(raiz, cobrancas, aoMudar) {
  const achar = (chave) => cobrancas.find((c) => `${c.contrato.id}|${c.competencia}` === chave);
  raiz.querySelectorAll('[data-pagar]').forEach((b) => { b.onclick = () => registrarPagamento(achar(b.dataset.pagar), aoMudar); });
  raiz.querySelectorAll('[data-editar-pag]').forEach((b) => { b.onclick = () => { const c = achar(b.dataset.editarPag); registrarPagamento(c, aoMudar, c.pagamento); }; });
  raiz.querySelectorAll('[data-recibo]').forEach((b) => { b.onclick = () => emitirRecibo(db.pagamentos.find((p) => p.id === b.dataset.recibo)); });
  raiz.querySelectorAll('[data-desfazer]').forEach((b) => { b.onclick = () => desfazerPagamento(db.pagamentos.find((p) => p.id === b.dataset.desfazer), aoMudar); });
}

let filtro = 'todos';

export async function render(el, rota, { render: rerender }) {
  const hoje = hojeBR();
  const mesQ = rota.query.get('mes');
  let [a, m] = mesQ && /^\d{4}-\d{2}$/.test(mesQ) ? mesQ.split('-').map(Number) : partes(hoje);
  const cobs = cobrancasDoMes(db.contratos, db.pagamentos, a, m, hoje);
  const soma = (l, f) => l.reduce((s, c) => s + f(c), 0);
  const pagos = cobs.filter((c) => c.status === 'pago');
  const pend = cobs.filter((c) => c.status === 'pendente');
  const atr = cobs.filter((c) => c.status === 'atrasado');
  const visiveis = filtro === 'todos' ? cobs : cobs.filter((c) => c.status === filtro);
  const [ap, mp] = addMeses(a, m, -1), [an, mn] = addMeses(a, m, 1);
  const chave = (aa, mm) => `${aa}-${String(mm).padStart(2, '0')}`;

  el.innerHTML = `
    ${topo('Aluguéis do mês', 'Marque os pagamentos recebidos e gere os recibos.',
      `<div class="seletor-mes">
        <a class="btn" href="#/alugueis?mes=${chave(ap, mp)}" aria-label="Mês anterior">${ic.esquerda}</a>
        <span>${MESES[m - 1]} ${a}</span>
        <a class="btn" href="#/alugueis?mes=${chave(an, mn)}" aria-label="Próximo mês">${ic.direita}</a>
      </div>`)}
    <div class="conteudo">
      <div class="resumo-mes">
        <div class="chip"><small><span class="ponto" style="background:var(--azul)"></span>Previsto</small><b class="num">${brl(soma(cobs, (c) => c.valor))}</b></div>
        <div class="chip"><small><span class="ponto" style="background:var(--verde)"></span>Recebido · ${pagos.length}</small><b class="num">${brl(soma(pagos, (c) => Number(c.pagamento.valor_pago)))}</b></div>
        <div class="chip"><small><span class="ponto" style="background:var(--amarelo)"></span>Pendente · ${pend.length}</small><b class="num">${brl(soma(pend, (c) => c.valor))}</b></div>
        <div class="chip"><small><span class="ponto" style="background:var(--vermelho)"></span>Atrasado · ${atr.length}</small><b class="num">${brl(soma(atr, (c) => c.valor))}</b></div>
      </div>
      <section class="cartao">
        <div class="cab">
          <h2>${cobs.length} ${cobs.length === 1 ? 'aluguel' : 'aluguéis'}</h2>
          <select data-filtro style="width:auto;min-height:36px;padding:6px 10px" aria-label="Filtrar">
            ${[['todos', 'Todos'], ['pendente', 'Pendentes'], ['atrasado', 'Atrasados'], ['pago', 'Pagos']].map(([v, t]) => `<option value="${v}" ${filtro === v ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        ${visiveis.length ? `<ul class="lista">${visiveis.map((c) => {
          const inq = inquilinoDe(c.contrato), imo = imovelDe(c.contrato);
          const pagoInfo = c.pagamento ? ` · pago em ${dataBR(c.pagamento.data_pagamento)}${c.pagamento.forma ? ' (' + esc(c.pagamento.forma) + ')' : ''}${Number(c.pagamento.valor_pago) !== c.valor ? ` · <b>${brl(c.pagamento.valor_pago)}</b>` : ''}` : '';
          return `<li>
            <div class="avatar ${c.status === 'pago' ? 'verde' : c.status === 'atrasado' ? 'vermelho' : 'amarelo'}">${esc(iniciais(inq.nome))}</div>
            <div class="info">
              <div class="t"><a href="#/contratos/${c.contrato.id}" style="color:inherit;text-decoration:none">${esc(imo.apelido)}</a></div>
              <div class="s">${esc(inq.nome)} · vence ${dataBR(c.vencimento)}${pagoInfo}</div>
            </div>
            <div class="dir">
              <div style="display:flex;gap:8px;align-items:center"><b class="num">${brl(c.valor)}</b>${etiquetaStatus(c.status, c.diasAtraso)}</div>
              <div class="acoes-li">${acoesCobranca(c)}</div>
            </div>
          </li>`;
        }).join('')}</ul>` : vazio(ic.dinheiro, cobs.length ? 'Nada com esse filtro' : 'Nenhum aluguel neste mês', cobs.length ? 'Escolha outro filtro.' : 'Os aluguéis aparecem aqui a partir dos contratos cadastrados.',
          cobs.length ? '' : `<a class="btn" href="#/contratos?novo=1">${ic.mais} Novo contrato</a>`)}
      </section>
    </div>`;

  el.querySelector('[data-filtro]').onchange = (e) => { filtro = e.target.value; rerender(); };
  ligarAcoesCobranca(el, cobs, rerender);
}
