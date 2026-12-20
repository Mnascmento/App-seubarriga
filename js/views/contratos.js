import { db, recarregar, porId, imovelDe, inquilinoDe } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, modalForm, modal, confirmar, aviso, erro, vazio, etiquetaStatus, compartilharOuBaixar } from '../ui.js';
import { hojeBR, partes, addMeses, addDias, contratoAtivo, cobrancasPeriodo, brl, dataBR, competenciaExtenso, diasEntre } from '../calc.js';
import { acoesCobranca, ligarAcoesCobranca } from './alugueis.js';
import { cartaoDocumentos, ligarDocumentos } from '../documentos.js';
import { MODELO_PADRAO, valoresContrato, preencherModelo } from '../contrato-modelo.js';
import { gerarContrato } from '../pdf.js';

function campos() {
  return [
    { nome: 'imovel_id', rotulo: 'Imóvel', tipo: 'select', obrigatorio: true, col: 3, opcoes: db.imoveis.map((i) => [i.id, i.apelido]) },
    { nome: 'inquilino_id', rotulo: 'Inquilino', tipo: 'select', obrigatorio: true, col: 3, opcoes: db.inquilinos.map((i) => [i.id, i.nome]) },
    { nome: 'valor_aluguel', rotulo: 'Valor do aluguel (R$)', tipo: 'number', passo: '0.01', min: 0, obrigatorio: true, col: 2 },
    { nome: 'dia_vencimento', rotulo: 'Dia do vencimento', tipo: 'number', passo: '1', min: 1, max: 31, obrigatorio: true, col: 2 },
    { nome: 'caucao', rotulo: 'Caução (R$)', tipo: 'number', passo: '0.01', min: 0, col: 2, ajuda: 'Opcional' },
    { nome: 'data_inicio', rotulo: 'Início', tipo: 'date', obrigatorio: true, col: 3 },
    { nome: 'data_fim', rotulo: 'Término', tipo: 'date', col: 3, ajuda: 'Usado no aviso de fim de contrato.' },
    { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea', col: 6 },
  ];
}

const umAnoDepois = (ini) => { const [a, m, d] = partes(ini); const [a2, m2] = addMeses(a, m, 12); return addDias(`${a2}-${String(m2).padStart(2, '0')}-${String(d).padStart(2, '0')}`, -1); };

export function formContrato(contrato, aoSalvar, padrao = {}) {
  if (!contrato && (!db.imoveis.length || !db.inquilinos.length)) {
    aviso(!db.imoveis.length ? 'Cadastre um imóvel antes de criar o contrato.' : 'Cadastre um inquilino antes de criar o contrato.', 'erro');
    return;
  }
  const hoje = hojeBR();
  const valores = contrato || { data_inicio: hoje, data_fim: umAnoDepois(hoje), dia_vencimento: Number(hoje.slice(8, 10)) > 28 ? 5 : Number(hoje.slice(8, 10)), ...padrao };
  const m = modalForm({
    titulo: contrato ? 'Editar contrato' : 'Novo contrato', campos: campos(), valores,
    aoSalvar: async (d) => {
      if (d.data_fim && d.data_fim <= d.data_inicio) throw new Error('O término precisa ser depois do início.');
      const r = contrato ? await db.motor.atualizar('contratos', contrato.id, d) : await db.motor.inserir('contratos', d);
      await recarregar('contratos');
      aviso(contrato ? 'Contrato atualizado.' : 'Contrato criado!');
      aoSalvar?.(r);
    },
  });
  // Preenche o término com 12 meses ao mudar o início (só em contrato novo)
  if (!contrato) {
    const f = m.el.querySelector('form');
    let fimTocado = false;
    f.elements.data_fim.addEventListener('input', () => { fimTocado = true; });
    f.elements.data_inicio.addEventListener('change', () => { if (!fimTocado && f.elements.data_inicio.value) f.elements.data_fim.value = umAnoDepois(f.elements.data_inicio.value); });
  }
}

function situacao(c, hoje) {
  if (c.encerrado_em && c.encerrado_em <= hoje) return '<span class="etiqueta neutra">Encerrado</span>';
  if (c.data_inicio > hoje) return '<span class="etiqueta azul">A iniciar</span>';
  if (c.data_fim && c.data_fim < hoje) return '<span class="etiqueta pendente">Vencido · em vigor</span>';
  return '<span class="etiqueta pago">Ativo</span>';
}

function lista(el, rota, ctx) {
  const hoje = hojeBR();
  const ativos = db.contratos.filter((c) => !(c.encerrado_em && c.encerrado_em <= hoje));
  const encerrados = db.contratos.filter((c) => c.encerrado_em && c.encerrado_em <= hoje);
  const cartaoC = (c) => {
    const inq = inquilinoDe(c), imo = imovelDe(c);
    return `<a class="item" href="#/contratos/${c.id}">
      <div class="avatar">${ic.contrato}</div>
      <div class="info"><div class="t">${esc(imo.apelido)}</div><div class="s">${esc(inq.nome)}</div>
        <div class="s">${dataBR(c.data_inicio)} a ${dataBR(c.encerrado_em || c.data_fim) || 'indeterminado'}</div>
        <div class="rodape-item">${situacao(c, hoje)}<span class="etiqueta neutra">${brl(c.valor_aluguel)} · dia ${c.dia_vencimento}</span></div>
      </div></a>`;
  };
  el.innerHTML = `
    ${topo('Contratos', `${ativos.length} em vigor${encerrados.length ? ` · ${encerrados.length} encerrados` : ''}`, `<button class="btn" data-novo-c>${ic.mais} Novo contrato</button>`)}
    <div class="conteudo pilha">
      ${ativos.length ? `<div class="itens">${ativos.map(cartaoC).join('')}</div>`
        : `<div class="cartao">${vazio(ic.contrato, 'Nenhum contrato em vigor', 'Crie um contrato ligando um imóvel a um inquilino.', `<button class="btn" data-novo-c>${ic.mais} Novo contrato</button>`)}</div>`}
      ${encerrados.length ? `<h2 style="font-size:16px;margin-top:10px">Encerrados</h2><div class="itens">${encerrados.map(cartaoC).join('')}</div>` : ''}
    </div>`;
  el.querySelectorAll('[data-novo-c]').forEach((b) => { b.onclick = () => formContrato(null, (r) => ctx.irPara(`#/contratos/${r.id}`)); });
  if (rota.query.get('novo')) {
    const padrao = {};
    if (rota.query.get('imovel')) padrao.imovel_id = rota.query.get('imovel');
    if (rota.query.get('inquilino')) padrao.inquilino_id = rota.query.get('inquilino');
    history.replaceState(null, '', '#/contratos');
    formContrato(null, (r) => ctx.irPara(`#/contratos/${r.id}`), padrao);
  }
}

function gerarDocumentoContrato(c) {
  const hoje = hojeBR();
  const valores = valoresContrato(c, imovelDe(c), inquilinoDe(c), db.config, hoje);
  const texto = preencherModelo(db.config.modelo_contrato || MODELO_PADRAO, valores);
  const faltando = [];
  if (!db.config.proprietario_nome) faltando.push('seu nome (Configurações)');
  if (!inquilinoDe(c).cpf) faltando.push('CPF do inquilino');
  const m = modal({
    titulo: 'Contrato de locação',
    corpo: `${faltando.length ? `<p class="etiqueta pendente" style="white-space:normal;border-radius:10px;padding:8px 12px;margin:0 0 12px">Faltam dados: ${esc(faltando.join(', '))}. Os campos vazios saem como linha para preencher à mão.</p>` : ''}
      <p style="margin:0 0 10px;color:var(--texto-2);font-size:14px">Confira o texto. Você pode ajustar aqui só para este contrato; para mudar o modelo de todos, vá em Configurações.</p>
      <textarea class="grande" data-texto style="min-height:50vh">${esc(texto)}</textarea>`,
    rodape: `<button class="btn claro" data-cancelar>Cancelar</button><button class="btn" data-pdf>${ic.baixar} Gerar PDF</button>`,
  });
  m.el.querySelector('[data-cancelar]').onclick = m.fechar;
  m.el.querySelector('[data-pdf]').onclick = async (e) => {
    e.target.disabled = true;
    try {
      const nomeArq = `contrato-${imovelDe(c).apelido || 'imovel'}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '-').toLowerCase();
      const { blob, nome } = await gerarContrato({ texto: m.el.querySelector('[data-texto]').value, valores, titulo: nomeArq });
      await compartilharOuBaixar(blob, nome, 'Contrato de locação');
    } catch (er) { erro(er); } finally { e.target.disabled = false; }
  };
}

function encerrar(c, ctx) {
  modalForm({
    titulo: 'Encerrar contrato',
    campos: [{ nome: 'encerrado_em', rotulo: 'Data de encerramento (entrega das chaves)', tipo: 'date', obrigatorio: true, col: 6, ajuda: 'Depois desta data o contrato para de gerar aluguéis e avisos.' }],
    valores: { encerrado_em: hojeBR() },
    textoSalvar: 'Encerrar',
    aoSalvar: async (d) => { await db.motor.atualizar('contratos', c.id, d); await recarregar('contratos'); aviso('Contrato encerrado.'); ctx.render(); },
  });
}

function detalhe(el, rota, ctx) {
  const c = porId('contratos', rota.id);
  if (!c) { el.innerHTML = `<div class="conteudo">${vazio(ic.contrato, 'Contrato não encontrado', '')}</div>`; return; }
  const hoje = hojeBR();
  const inq = inquilinoDe(c), imo = imovelDe(c);
  const [ai, mi] = partes(c.data_inicio);
  const [ah, mh] = partes(hoje);
  const fimCob = c.encerrado_em && c.encerrado_em < hoje ? partes(c.encerrado_em) : [ah, mh];
  const cobs = cobrancasPeriodo([c], db.pagamentos, ai, mi, fimCob[0], fimCob[1], hoje).reverse();
  const recebido = cobs.filter((x) => x.pagamento).reduce((s, x) => s + Number(x.pagamento.valor_pago), 0);
  const atrasado = cobs.filter((x) => x.status === 'atrasado').reduce((s, x) => s + x.valor, 0);
  const encerrado = c.encerrado_em && c.encerrado_em <= hoje;
  const diasFim = c.data_fim ? diasEntre(hoje, c.data_fim) : null;
  const campo = (r, v) => (v ? `<div><dt>${r}</dt><dd>${v}</dd></div>` : '');

  el.innerHTML = `
    <div class="topo"><div><a class="voltar" href="#/contratos">${ic.esquerda} Contratos</a><h1>${esc(imo.apelido)}</h1>
      <div class="sub">${situacao(c, hoje)} &nbsp;${esc(inq.nome)}</div></div>
      <div class="acoes">
        <button class="btn" data-gerar>${ic.contrato} Gerar contrato</button>
        <button class="btn claro" data-editar>${ic.editar} Editar</button>
        ${encerrado || c.encerrado_em ? `<button class="btn claro" data-reabrir>${ic.desfazer} Reabrir</button>` : `<button class="btn claro" data-encerrar>${ic.fimContrato} Encerrar</button>`}
        <button class="btn perigo icone" data-excluir aria-label="Excluir contrato">${ic.lixeira}</button>
      </div></div>
    <div class="conteudo pilha">
      <div class="grade meio">
        <section class="cartao"><div class="cab"><h2>Dados do contrato</h2></div>
          <dl class="dados">
            ${campo('Imóvel', `<a href="#/imoveis/${imo.id}">${esc(imo.apelido)}</a>`)}
            ${campo('Inquilino', `<a href="#/inquilinos/${inq.id}">${esc(inq.nome)}</a>`)}
            ${campo('Aluguel', `<b>${brl(c.valor_aluguel)}</b>`)}
            ${campo('Vencimento', `Todo dia ${c.dia_vencimento}`)}
            ${campo('Caução', c.caucao ? brl(c.caucao) : '')}
            ${campo('Início', dataBR(c.data_inicio))}
            ${campo('Término', c.data_fim ? `${dataBR(c.data_fim)}${!encerrado && diasFim !== null ? ` <span style="color:var(--texto-3)">(${diasFim >= 0 ? `faltam ${diasFim} dias` : `venceu há ${-diasFim} dias`})</span>` : ''}` : 'Indeterminado')}
            ${campo('Encerrado em', c.encerrado_em ? dataBR(c.encerrado_em) : '')}
          </dl>
          ${c.observacoes ? `<p style="white-space:pre-wrap;margin:14px 0 0;color:var(--texto-2)">${esc(c.observacoes)}</p>` : ''}
        </section>
        <section class="cartao"><div class="cab"><h2>Resumo financeiro</h2></div>
          <dl class="dados">
            <div><dt>Total recebido</dt><dd class="num" style="font-size:20px;font-weight:700;color:var(--verde)">${brl(recebido)}</dd></div>
            <div><dt>Em atraso</dt><dd class="num" style="font-size:20px;font-weight:700;color:${atrasado ? 'var(--vermelho)' : 'inherit'}">${brl(atrasado)}</dd></div>
            <div><dt>Aluguéis pagos</dt><dd>${cobs.filter((x) => x.pagamento).length} de ${cobs.length}</dd></div>
          </dl>
        </section>
      </div>
      <section class="cartao"><div class="cab"><h2>Histórico de aluguéis</h2><span class="dica">Do mais recente ao mais antigo</span></div>
        ${cobs.length ? `<ul class="lista">${cobs.map((x) => `<li>
          <div class="info"><div class="t cap">${competenciaExtenso(x.competencia)}</div>
            <div class="s">Vence ${dataBR(x.vencimento)}${x.pagamento ? ` · pago em ${dataBR(x.pagamento.data_pagamento)}` : ''}</div></div>
          <div class="dir"><div style="display:flex;gap:8px;align-items:center"><b class="num">${brl(x.pagamento ? x.pagamento.valor_pago : x.valor)}</b>${etiquetaStatus(x.status, x.diasAtraso)}</div>
            <div class="acoes-li">${acoesCobranca(x)}</div></div>
        </li>`).join('')}</ul>` : vazio(ic.calendario, 'Nenhum aluguel ainda', 'O primeiro aluguel aparece quando chegar o mês de início.')}
      </section>
      ${cartaoDocumentos('contrato', c.id)}
    </div>`;

  el.querySelector('[data-gerar]').onclick = () => gerarDocumentoContrato(c);
  el.querySelector('[data-editar]').onclick = () => formContrato(c, () => ctx.render());
  el.querySelector('[data-encerrar]')?.addEventListener('click', () => encerrar(c, ctx));
  el.querySelector('[data-reabrir]')?.addEventListener('click', async () => {
    if (!(await confirmar('Reabrir este contrato? Ele volta a gerar aluguéis e avisos.', { titulo: 'Reabrir contrato', ok: 'Reabrir' }))) return;
    try { await db.motor.atualizar('contratos', c.id, { encerrado_em: null }); await recarregar('contratos'); ctx.render(); } catch (e) { erro(e); }
  });
  el.querySelector('[data-excluir]').onclick = async () => {
    const n = db.pagamentos.filter((p) => p.contrato_id === c.id).length;
    const msg = n ? `Excluir este contrato e os ${n} pagamentos registrados nele? Isso não pode ser desfeito. Se o inquilino saiu, prefira "Encerrar".` : 'Excluir este contrato?';
    if (!(await confirmar(msg, { titulo: 'Excluir contrato', ok: 'Excluir', perigo: true }))) return;
    try { await db.motor.excluir('contratos', c.id); await recarregar('contratos', 'pagamentos'); aviso('Contrato excluído.'); ctx.irPara('#/contratos'); } catch (e) { erro(e); }
  };
  ligarAcoesCobranca(el, cobs, () => ctx.render());
  ligarDocumentos(el, () => ctx.render());
}

export async function render(el, rota, ctx) {
  if (rota.id) detalhe(el, rota, ctx); else lista(el, rota, ctx);
}
