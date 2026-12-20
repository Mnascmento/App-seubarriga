import { db, imovelDe, inquilinoDe } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, linkWhats, vazio, iniciais } from '../ui.js';
import { hojeBR, partes, addMeses, cobrancasDoMes, calcularAlertas, contratoAtivo, brl, dataBR, MESES, MESES_CURTOS, competenciaExtenso } from '../calc.js';
import { graficoColunas, legendaGrafico, ligarGrafico, larguraGrafico } from '../grafico.js';

export function mensagemWhats(cob, tipo) {
  const inq = inquilinoDe(cob.contrato), imo = imovelDe(cob.contrato);
  const primeiro = (inq.nome || '').split(' ')[0];
  const mes = competenciaExtenso(cob.competencia);
  if (tipo === 'atrasado') {
    return `Olá, ${primeiro}! Tudo bem? O aluguel de ${mes} do imóvel ${imo.apelido}, no valor de ${brl(cob.valor)}, com vencimento em ${dataBR(cob.vencimento)}, ainda consta em aberto aqui. Consegue verificar, por favor? Obrigado!`;
  }
  const quando = cob.vencimento === hojeBR() ? 'vence hoje' : `vence em ${dataBR(cob.vencimento)}`;
  return `Olá, ${primeiro}! Tudo bem? Passando para lembrar que o aluguel de ${mes} do imóvel ${imo.apelido}, no valor de ${brl(cob.valor)}, ${quando}. Qualquer dúvida, estou à disposição!`;
}

export function botaoWhats(cob, tipo, pequeno = true) {
  const inq = inquilinoDe(cob.contrato);
  const url = linkWhats(inq.telefone, mensagemWhats(cob, tipo));
  if (!url) return '';
  return `<a class="btn whats ${pequeno ? 'pequeno' : ''}" href="${esc(url)}" target="_blank" rel="noopener">${ic.whats} WhatsApp</a>`;
}

function itemAlertaCobranca(cob, tipo) {
  const inq = inquilinoDe(cob.contrato), imo = imovelDe(cob.contrato);
  const sub = tipo === 'atrasado'
    ? `Venceu em ${dataBR(cob.vencimento)} · <b style="color:var(--vermelho)">${cob.diasAtraso} ${cob.diasAtraso === 1 ? 'dia' : 'dias'} de atraso</b>`
    : `Vence ${cob.diasParaVencer === 0 ? '<b>hoje</b>' : cob.diasParaVencer === 1 ? '<b>amanhã</b>' : `em ${cob.diasParaVencer} dias`} · ${dataBR(cob.vencimento)}`;
  return `<li>
    <div class="avatar ${tipo === 'atrasado' ? 'vermelho' : 'amarelo'}">${tipo === 'atrasado' ? ic.alerta : ic.relogio}</div>
    <div class="info"><div class="t">${esc(inq.nome)} · ${brl(cob.valor)}</div><div class="s">${esc(imo.apelido)} · ${MESES_CURTOS[partes(cob.competencia)[1] - 1]}<br>${sub}</div></div>
    <div class="acoes-li">${botaoWhats(cob, tipo)}</div>
  </li>`;
}

function itemFimContrato({ contrato, diasParaFim }) {
  const inq = inquilinoDe(contrato), imo = imovelDe(contrato);
  const txt = diasParaFim < 0 ? `Venceu há ${-diasParaFim} dias (${dataBR(contrato.data_fim)})` : diasParaFim === 0 ? 'Termina hoje' : `Termina em ${diasParaFim} dias · ${dataBR(contrato.data_fim)}`;
  return `<li>
    <div class="avatar azul">${ic.fimContrato}</div>
    <div class="info"><div class="t">Fim de contrato · ${esc(imo.apelido)}</div><div class="s">${esc(inq.nome)}<br>${txt}</div></div>
    <div class="acoes-li"><a class="btn claro pequeno" href="#/contratos/${contrato.id}">Ver</a></div>
  </li>`;
}

export function dadosUltimosMeses(n, hoje) {
  const [a, m] = partes(hoje);
  const out = [];
  for (let k = n - 1; k >= 0; k--) {
    const [aa, mm] = addMeses(a, m, -k);
    const cobs = cobrancasDoMes(db.contratos, db.pagamentos, aa, mm, hoje);
    const recebido = cobs.filter((c) => c.pagamento).reduce((s, c) => s + Number(c.pagamento.valor_pago), 0);
    const aberto = cobs.filter((c) => !c.pagamento).reduce((s, c) => s + c.valor, 0);
    out.push({ rotulo: MESES_CURTOS[mm - 1], titulo: `${MESES[mm - 1]} ${aa}`, recebido, aberto });
  }
  return out;
}

export async function render(el) {
  const hoje = hojeBR();
  const [a, m] = partes(hoje);
  const cobsMes = cobrancasDoMes(db.contratos, db.pagamentos, a, m, hoje);
  const previsto = cobsMes.reduce((s, c) => s + c.valor, 0);
  const recebido = cobsMes.filter((c) => c.pagamento).reduce((s, c) => s + Number(c.pagamento.valor_pago), 0);
  const aReceber = cobsMes.filter((c) => c.status === 'pendente').reduce((s, c) => s + c.valor, 0);
  const qtdPend = cobsMes.filter((c) => c.status === 'pendente').length;

  const alertas = calcularAlertas(db.contratos, db.pagamentos, db.config, hoje);
  const totalAtraso = alertas.atrasados.reduce((s, c) => s + c.valor, 0);
  const ativos = db.contratos.filter((c) => contratoAtivo(c, hoje));
  const ocupados = new Set(ativos.map((c) => c.imovel_id)).size;
  const totalImoveis = db.imoveis.length;
  const pct = previsto ? Math.round((recebido / previsto) * 100) : 0;
  const nAlertas = alertas.atrasados.length + alertas.vencendo.length + alertas.fimContrato.length;
  const nome = (db.config.proprietario_nome || '').split(' ')[0];
  const dados = dadosUltimosMeses(12, hoje);

  const semCadastro = !db.imoveis.length || !db.contratos.length;

  el.innerHTML = `
    ${topo(nome ? `Olá, ${nome}!` : 'Olá!', `Este é o resumo de <b style="text-transform:capitalize">${MESES[m - 1]}</b> de ${a}.`)}
    <div class="conteudo pilha">
      ${semCadastro ? `<div class="cartao" style="border-left:4px solid var(--amarelo)">
        <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <div style="flex:1;min-width:220px"><b>Vamos começar?</b><div style="color:var(--texto-2)">Cadastre um imóvel, um inquilino e depois crie o contrato ligando os dois. Os aluguéis do mês aparecem sozinhos.</div></div>
          <a class="btn claro" href="#/imoveis?novo=1">${ic.casa} Imóvel</a>
          <a class="btn claro" href="#/inquilinos?novo=1">${ic.pessoa} Inquilino</a>
          <a class="btn" href="#/contratos?novo=1">${ic.contrato} Contrato</a>
        </div></div>` : ''}

      <div class="grade kpis">
        <div class="cartao kpi">
          <div class="rot"><span class="ico verde">${ic.check}</span>Recebido no mês</div>
          <div class="valor num">${brl(recebido)}</div>
          <div class="det">${pct}% de ${brl(previsto)} previstos</div>
          <div class="medidor" role="meter" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Percentual recebido"><div style="width:${Math.min(100, pct)}%"></div></div>
        </div>
        <a class="cartao kpi" href="#/alugueis" style="text-decoration:none;color:inherit">
          <div class="rot"><span class="ico amarelo">${ic.relogio}</span>A receber no mês</div>
          <div class="valor num">${brl(aReceber)}</div>
          <div class="det">${qtdPend} ${qtdPend === 1 ? 'aluguel pendente' : 'aluguéis pendentes'}</div>
        </a>
        <div class="cartao kpi">
          <div class="rot"><span class="ico vermelho">${ic.alerta}</span>Em atraso</div>
          <div class="valor num" style="${totalAtraso ? 'color:var(--vermelho)' : ''}">${brl(totalAtraso)}</div>
          <div class="det">${alertas.atrasados.length ? `${alertas.atrasados.length} ${alertas.atrasados.length === 1 ? 'cobrança' : 'cobranças'} em aberto` : 'Nenhum atraso 🎉'}</div>
        </div>
        <a class="cartao kpi" href="#/imoveis" style="text-decoration:none;color:inherit">
          <div class="rot"><span class="ico azul">${ic.casa}</span>Imóveis alugados</div>
          <div class="valor num">${ocupados} <span style="font-size:16px;color:var(--texto-3);font-weight:600">de ${totalImoveis}</span></div>
          <div class="det">${ativos.length} ${ativos.length === 1 ? 'contrato ativo' : 'contratos ativos'}</div>
          <div class="medidor"><div style="width:${totalImoveis ? (ocupados / totalImoveis) * 100 : 0}%;background:var(--azul)"></div></div>
        </a>
      </div>

      <div class="grade duas">
        <section class="cartao">
          <div class="cab"><h2>Recebimentos · últimos 12 meses</h2>${legendaGrafico()}</div>
          ${graficoColunas(dados, larguraGrafico())}
        </section>
        <section class="cartao">
          <div class="cab"><h2>Atenção ${nAlertas ? `<span class="etiqueta atrasado" style="margin-left:6px">${nAlertas}</span>` : ''}</h2></div>
          ${nAlertas ? `<ul class="lista">
            ${alertas.atrasados.map((c) => itemAlertaCobranca(c, 'atrasado')).join('')}
            ${alertas.vencendo.map((c) => itemAlertaCobranca(c, 'vencendo')).join('')}
            ${alertas.fimContrato.map(itemFimContrato).join('')}
          </ul>` : vazio(ic.ok, 'Tudo em dia', `Nenhum aluguel vencendo nos próximos ${db.config.dias_aviso_vencimento ?? 5} dias, nenhum atraso e nenhum contrato terminando.`)}
        </section>
      </div>

      <section class="cartao">
        <div class="cab"><h2>Aluguéis de ${MESES[m - 1]}</h2><a class="btn claro pequeno" href="#/alugueis">Ver todos ${ic.direita}</a></div>
        ${cobsMes.length ? `<ul class="lista">${cobsMes.map((c) => {
          const inq = inquilinoDe(c.contrato), imo = imovelDe(c.contrato);
          const et = c.status === 'pago' ? `<span class="etiqueta pago">${ic.check}Pago</span>` : c.status === 'atrasado' ? `<span class="etiqueta atrasado">${ic.alerta}Atrasado</span>` : `<span class="etiqueta pendente">${ic.relogio}Pendente</span>`;
          return `<li><div class="avatar">${esc(iniciais(inq.nome))}</div>
            <div class="info"><div class="t">${esc(imo.apelido)}</div><div class="s">${esc(inq.nome)} · vence ${dataBR(c.vencimento)}</div></div>
            <div class="dir"><b class="num">${brl(c.valor)}</b>${et}</div></li>`;
        }).join('')}</ul>` : vazio(ic.dinheiro, 'Sem aluguéis neste mês', 'Crie um contrato para os aluguéis aparecerem aqui.')}
      </section>
    </div>`;
  ligarGrafico(el, dados);
}
