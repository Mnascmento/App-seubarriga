import { db, imovelDe, inquilinoDe } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, baixarBlob, vazio } from '../ui.js';
import { hojeBR, partes, cobrancasPeriodo, brl, dataBR, MESES, MESES_CURTOS, competenciaExtenso } from '../calc.js';
import { graficoColunas, legendaGrafico, ligarGrafico, larguraGrafico } from '../grafico.js';

function csv(linhas) {
  const c = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\uFEFF' + linhas.map((l) => l.map(c).join(';')).join('\r\n');
}
const num = (v) => Number(v || 0).toFixed(2).replace('.', ',');

export async function render(el, rota, ctx) {
  const hoje = hojeBR();
  const [ah] = partes(hoje);
  const ano = Number(rota.query.get('ano')) || ah;
  const anos = new Set([ah]);
  db.contratos.forEach((c) => anos.add(partes(c.data_inicio)[0]));
  db.pagamentos.forEach((p) => anos.add(partes(p.competencia)[0]));
  const listaAnos = [...anos].sort((a, b) => b - a);

  const cobs = cobrancasPeriodo(db.contratos, db.pagamentos, ano, 1, ano, 12, hoje);
  const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const rec = (x) => (x.pagamento ? Number(x.pagamento.valor_pago) : 0);
  const abr = (x) => (x.pagamento ? 0 : x.valor);
  const previsto = soma(cobs, (x) => x.valor);
  const recebido = soma(cobs, rec);
  const atrasado = soma(cobs.filter((x) => x.status === 'atrasado'), (x) => x.valor);
  const vencidas = cobs.filter((x) => x.vencimento < hoje || x.pagamento);
  const pontual = vencidas.length ? Math.round((vencidas.filter((x) => x.pagamento && x.pagamento.data_pagamento <= x.vencimento).length / vencidas.length) * 100) : 100;

  const meses = MESES.map((nome, i) => {
    const l = cobs.filter((x) => partes(x.competencia)[1] === i + 1);
    return { rotulo: MESES_CURTOS[i], titulo: `${nome} ${ano}`, nome, previsto: soma(l, (x) => x.valor), recebido: soma(l, rec), aberto: soma(l, abr), atrasado: soma(l.filter((x) => x.status === 'atrasado'), (x) => x.valor) };
  });
  const porImovel = new Map();
  for (const x of cobs) {
    const imo = imovelDe(x.contrato);
    const k = imo.id || '?';
    const r = porImovel.get(k) || { nome: imo.apelido || '—', previsto: 0, recebido: 0, aberto: 0 };
    r.previsto += x.valor; r.recebido += rec(x); r.aberto += abr(x);
    porImovel.set(k, r);
  }
  const imoveis = [...porImovel.values()].sort((a, b) => b.recebido - a.recebido);

  el.innerHTML = `
    ${topo('Relatórios', 'Valores por mês de referência do aluguel.',
      `<select data-ano style="width:auto" aria-label="Ano">${listaAnos.map((a) => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select>
       <button class="btn claro" data-csv>${ic.baixar} Planilha</button>
       <button class="btn claro" data-imprimir>${ic.impressora} Imprimir</button>`)}
    <div class="conteudo pilha">
      <div class="grade kpis">
        <div class="cartao kpi"><div class="rot"><span class="ico azul">${ic.calendario}</span>Previsto em ${ano}</div><div class="valor num">${brl(previsto)}</div><div class="det">${cobs.length} aluguéis no ano</div></div>
        <div class="cartao kpi"><div class="rot"><span class="ico verde">${ic.check}</span>Recebido</div><div class="valor num">${brl(recebido)}</div><div class="det">${previsto ? Math.round((recebido / previsto) * 100) : 0}% do previsto</div></div>
        <div class="cartao kpi"><div class="rot"><span class="ico vermelho">${ic.alerta}</span>Em atraso</div><div class="valor num" style="${atrasado ? 'color:var(--vermelho)' : ''}">${brl(atrasado)}</div><div class="det">${cobs.filter((x) => x.status === 'atrasado').length} cobranças vencidas</div></div>
        <div class="cartao kpi"><div class="rot"><span class="ico amarelo">${ic.relogio}</span>Pagos em dia</div><div class="valor num">${pontual}%</div><div class="det">dos aluguéis já vencidos</div></div>
      </div>

      <section class="cartao">
        <div class="cab"><h2>Mês a mês · ${ano}</h2>${legendaGrafico()}</div>
        ${cobs.length ? graficoColunas(meses, larguraGrafico(1)) : vazio(ic.grafico, 'Sem dados neste ano', 'Não há aluguéis previstos para este ano.')}
      </section>

      <div class="grade meio">
        <section class="cartao"><div class="cab"><h2>Por mês</h2></div>
          <div class="tabela-wrap"><table class="tabela">
            <thead><tr><th>Mês</th><th class="n">Previsto</th><th class="n">Recebido</th><th class="n">Em aberto</th></tr></thead>
            <tbody>${meses.map((m) => `<tr><td style="text-transform:capitalize">${m.nome}</td><td class="n">${brl(m.previsto)}</td><td class="n">${brl(m.recebido)}</td>
              <td class="n" style="${m.atrasado ? 'color:var(--vermelho);font-weight:600' : ''}">${brl(m.aberto)}</td></tr>`).join('')}</tbody>
            <tfoot><tr><td>Total</td><td class="n">${brl(previsto)}</td><td class="n">${brl(recebido)}</td><td class="n">${brl(soma(cobs, abr))}</td></tr></tfoot>
          </table></div>
        </section>
        <section class="cartao"><div class="cab"><h2>Por imóvel</h2></div>
          ${imoveis.length ? `<div class="tabela-wrap"><table class="tabela">
            <thead><tr><th>Imóvel</th><th class="n">Previsto</th><th class="n">Recebido</th><th class="n">Em aberto</th></tr></thead>
            <tbody>${imoveis.map((r) => `<tr><td>${esc(r.nome)}</td><td class="n">${brl(r.previsto)}</td><td class="n">${brl(r.recebido)}</td><td class="n">${brl(r.aberto)}</td></tr>`).join('')}</tbody>
          </table></div>` : vazio(ic.casa, 'Sem dados', '')}
          <p style="color:var(--texto-3);font-size:13px;margin:12px 0 0">"Em aberto" inclui aluguéis que ainda vão vencer neste ano.</p>
        </section>
      </div>
    </div>`;

  ligarGrafico(el, meses);
  el.querySelector('[data-ano]').onchange = (e) => ctx.irPara(`#/relatorios?ano=${e.target.value}`);
  el.querySelector('[data-imprimir]').onclick = () => window.print();
  el.querySelector('[data-csv]').onclick = () => {
    const linhas = [['Referência', 'Vencimento', 'Imóvel', 'Inquilino', 'Valor previsto', 'Situação', 'Data do pagamento', 'Valor pago', 'Forma', 'Recibo nº']];
    for (const x of cobs) {
      linhas.push([competenciaExtenso(x.competencia), dataBR(x.vencimento), imovelDe(x.contrato).apelido, inquilinoDe(x.contrato).nome, num(x.valor),
        { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado' }[x.status], dataBR(x.pagamento?.data_pagamento), x.pagamento ? num(x.pagamento.valor_pago) : '', x.pagamento?.forma || '', x.pagamento?.numero_recibo || '']);
    }
    baixarBlob(new Blob([csv(linhas)], { type: 'text/csv;charset=utf-8' }), `alugueis-${ano}.csv`);
  };
}
