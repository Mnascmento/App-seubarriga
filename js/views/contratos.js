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

/** Pergunta o que fazer com o contrato anterior do imóvel: 'encerrar', 'manter' ou null (voltar). */
function perguntarTroca(ant, inicioNovo) {
  return new Promise((resolve) => {
    let resp = null;
    const fim = addDias(inicioNovo, -1);
    const m = modal({
      titulo: 'Imóvel com contrato em vigor', tamanho: 'pequeno',
      corpo: `<p style="margin:0 0 10px">O imóvel <b>${esc(imovelDe(ant).apelido)}</b> ainda tem um contrato em vigor com <b>${esc(inquilinoDe(ant).nome)}</b>.</p>
        <p style="margin:0;color:var(--texto-2)">Quer encerrar esse contrato em <b>${dataBR(fim)}</b>, um dia antes do novo começar? Os dados e pagamentos do inquilino anterior continuam guardados.</p>`,
      rodape: `<button class="btn claro" data-manter>Manter os dois</button><button class="btn" data-encerrar-ant>Encerrar o anterior</button>`,
      aoFechar: () => resolve(resp),
    });
    m.el.querySelector('[data-manter]').onclick = () => { resp = 'manter'; m.fechar(); };
    m.el.querySelector('[data-encerrar-ant]').onclick = () => { resp = 'encerrar'; m.fechar(); };
  });
}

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
      if (!contrato) {
        // Troca de inquilino: o imóvel ainda tem contrato valendo na data de início do novo?
        const anteriores = db.contratos.filter((x) => x.imovel_id === d.imovel_id && x.data_inicio < d.data_inicio && !(x.encerrado_em && x.encerrado_em < d.data_inicio));
        for (const ant of anteriores) {
          const escolha = await perguntarTroca(ant, d.data_inicio);
          if (escolha === null) return false;
          if (escolha === 'encerrar') {
            const fim = addDias(d.data_inicio, -1);
            const linha = `Encerrado em ${dataBR(fim)} — Novo contrato para o imóvel`;
            await db.motor.atualizar('contratos', ant.id, { encerrado_em: fim, observacoes: [ant.observacoes, linha].filter(Boolean).join('\n') });
          }
        }
      }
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

const MOTIVOS = ['Inquilino saiu antes do fim do contrato', 'Fim do prazo do contrato', 'Acordo entre as partes', 'Despejo / ação judicial', 'Outro motivo'];

/** Contratos que ainda estão valendo (não encerrados), para escolher no menu "+". */
export function contratosEmVigor(hoje = hojeBR()) {
  return db.contratos.filter((c) => !(c.encerrado_em && c.encerrado_em <= hoje));
}

/** Aluguéis em aberto até a data de saída (o que ainda falta receber). */
function pendentesAte(c, data) {
  const hoje = hojeBR();
  const sim = { ...c, encerrado_em: data };
  const [ai, mi] = partes(c.data_inicio), [af, mf] = partes(data);
  return cobrancasPeriodo([sim], db.pagamentos, ai, mi, af, mf, hoje).filter((x) => !x.pagamento);
}

/**
 * Encerra um contrato (inquilino entregou as chaves). Sem `c`, pede para escolher.
 * Nada é apagado: inquilino, pagamentos, recibos e documentos continuam guardados.
 */
export function encerrarContrato(c, aoFim) {
  const hoje = hojeBR();
  const escolher = !c;
  const opcoes = contratosEmVigor(hoje);
  if (escolher && !opcoes.length) { aviso('Não há contratos em vigor para encerrar.', 'erro'); return; }
  const campos = [
    ...(escolher ? [{ nome: 'contrato_id', rotulo: 'Contrato', tipo: 'select', obrigatorio: true, col: 6,
      opcoes: opcoes.map((x) => [x.id, `${imovelDe(x).apelido} · ${inquilinoDe(x).nome}`]) }] : []),
    { nome: 'encerrado_em', rotulo: 'Data da saída (entrega das chaves)', tipo: 'date', obrigatorio: true, col: 3 },
    { nome: 'motivo', rotulo: 'Motivo', tipo: 'select', obrigatorio: true, col: 3, opcoes: MOTIVOS.map((t) => [t, t]) },
    { nome: 'nota', rotulo: 'Observação (opcional)', tipo: 'textarea', col: 6, placeholder: 'Ex.: multa combinada, vistoria, devolução da caução…' },
  ];
  const valores = { encerrado_em: hoje, contrato_id: opcoes.length === 1 ? opcoes[0].id : '', motivo: MOTIVOS[0] };
  const m = modalForm({
    titulo: 'Encerrar contrato', campos, valores, textoSalvar: 'Encerrar contrato', perigo: true,
    intro: `<div class="caixa-info">${ic.ok}<div>O imóvel fica livre para um novo contrato. <b>Nada é apagado:</b> os dados do inquilino, os pagamentos, os recibos e os documentos continuam guardados no histórico.</div></div>
      <div class="caixa-info alerta-encerrar" data-pendentes hidden></div>`,
    aoSalvar: async (d) => {
      const alvo = c || porId('contratos', d.contrato_id);
      if (d.encerrado_em < alvo.data_inicio) throw new Error('A data de saída não pode ser antes do início do contrato.');
      const linha = `Encerrado em ${dataBR(d.encerrado_em)} — ${d.motivo}${d.nota ? `: ${d.nota}` : ''}`;
      const observacoes = [alvo.observacoes, linha].filter(Boolean).join('\n');
      await db.motor.atualizar('contratos', alvo.id, { encerrado_em: d.encerrado_em, observacoes });
      await recarregar('contratos');
      aviso('Contrato encerrado. O histórico continua guardado.');
      aoFim?.(alvo);
    },
  });
  const f = m.el.querySelector('form');
  const caixa = m.el.querySelector('[data-pendentes]');
  const atualizar = () => {
    const alvo = c || porId('contratos', f.elements.contrato_id?.value);
    const data = f.elements.encerrado_em.value;
    if (!alvo || !data) { caixa.hidden = true; return; }
    const pend = pendentesAte(alvo, data);
    caixa.hidden = !pend.length;
    if (pend.length) {
      const total = pend.reduce((s, x) => s + x.valor, 0);
      caixa.innerHTML = `${ic.alerta}<div><b>${pend.length} ${pend.length === 1 ? 'aluguel continua' : 'aluguéis continuam'} em aberto (${brl(total)})</b> até a saída: ${pend.map((x) => competenciaExtenso(x.competencia)).join(', ')}. Eles seguem aparecendo para cobrança; se combinou um valor proporcional, ajuste ao registrar o pagamento.</div>`;
    }
  };
  f.elements.encerrado_em.addEventListener('change', atualizar);
  f.elements.contrato_id?.addEventListener('change', atualizar);
  atualizar();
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
      ${!c.encerrado_em ? `<section class="cartao cartao-saida">
        <div class="ico-saida">${ic.chave}</div>
        <div class="txt-saida"><b>O inquilino vai sair ou já saiu da casa?</b>
          <span>Encerre o contrato com a data da entrega das chaves, mesmo antes do fim do prazo. Os aluguéis param de ser gerados e o histórico fica guardado.</span></div>
        <button class="btn perigo-claro" data-encerrar>${ic.chave} Encerrar contrato</button>
      </section>` : !encerrado ? `<section class="cartao cartao-saida agendada">
        <div class="ico-saida">${ic.calendario}</div>
        <div class="txt-saida"><b>Saída marcada para ${dataBR(c.encerrado_em)}</b>
          <span>Até lá o contrato continua gerando aluguéis normalmente.</span></div>
      </section>` : ''}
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
  el.querySelectorAll('[data-encerrar]').forEach((b) => b.addEventListener('click', () => encerrarContrato(c, () => ctx.render())));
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
