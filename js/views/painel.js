import { db, imovelDe, inquilinoDe } from '../db.js';
import { ic } from '../icones.js';
import { esc, linkWhats, vazio, iniciais } from '../ui.js';
import { registrarPagamento } from './alugueis.js';
import { encerrarContrato } from './contratos.js';
import { porId } from '../db.js';
import { hojeBR, partes, cobrancasDoMes, calcularAlertas, contratoAtivo, brl, dataBR, MESES, MESES_CURTOS, competenciaExtenso } from '../calc.js';

let pilhaAberta = false;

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

function cartaoAlertaCobranca(cob, tipo) {
  const inq = inquilinoDe(cob.contrato), imo = imovelDe(cob.contrato);
  const destaque = tipo === 'atrasado'
    ? `${cob.diasAtraso} ${cob.diasAtraso === 1 ? 'dia' : 'dias'} de atraso`
    : cob.diasParaVencer === 0 ? 'Vence hoje' : cob.diasParaVencer === 1 ? 'Vence amanhã' : `Vence em ${cob.diasParaVencer} dias`;
  return `<li class="alerta ${tipo === 'atrasado' ? 'vermelho' : 'amarelo'}">
    <div class="alerta-topo"><span class="alerta-destaque">${destaque}</span><b class="num">${brl(cob.valor)}</b></div>
    <div class="t">${esc(inq.nome)}</div>
    <div class="s">${esc(imo.apelido)} · aluguel de ${MESES[partes(cob.competencia)[1] - 1]} · ${tipo === 'atrasado' ? 'venceu' : 'vence'} em ${dataBR(cob.vencimento)}</div>
    <div class="alerta-acoes">${botaoWhats(cob, tipo)}<button class="btn verde pequeno" data-recebi="${cob.contrato.id}|${cob.competencia}">${ic.check} Recebi</button></div>
  </li>`;
}

function cartaoFimContrato({ contrato, diasParaFim }) {
  const inq = inquilinoDe(contrato), imo = imovelDe(contrato);
  const destaque = diasParaFim < 0 ? `Venceu há ${-diasParaFim} dias` : diasParaFim === 0 ? 'Termina hoje' : `Termina em ${diasParaFim} dias`;
  return `<li class="alerta azul">
    <div class="alerta-topo"><span class="alerta-destaque">${destaque}</span><span class="num" style="color:var(--texto-2)">${dataBR(contrato.data_fim)}</span></div>
    <div class="t">${esc(imo.apelido)}</div>
    <div class="s">${esc(inq.nome)}${diasParaFim < 0 ? ' · renove ou encerre o contrato' : ''}</div>
    <div class="alerta-acoes"><a class="btn claro pequeno" href="#/contratos/${contrato.id}">${ic.contrato} Ver contrato</a><button class="btn perigo-claro pequeno" data-encerrar="${contrato.id}">${ic.chave} Encerrar</button></div>
  </li>`;
}

function grupoAlertas(titulo, icone, cor, itens, html, textoVazio) {
  return `<div class="grupo-alerta">
    <h3><span class="ico ${cor}">${icone}</span>${titulo}<span class="etiqueta ${itens.length ? (cor === 'vermelho' ? 'atrasado' : cor === 'amarelo' ? 'pendente' : 'azul') : 'neutra'}">${itens.length}</span></h3>
    ${itens.length ? `<ul class="lista-alertas">${itens.map(html).join('')}</ul>` : `<p class="sem-alerta">${ic.ok}${textoVazio}</p>`}
  </div>`;
}

/** Valor com os centavos mais claros, como no saldo de apps de banco. */
function valorGrande(v) {
  const t = brl(v);
  const i = t.lastIndexOf(',');
  return `${t.slice(0, i)}<span class="centavos">${t.slice(i)}</span>`;
}

export async function render(el, rota, ctx) {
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

  const semCadastro = !db.imoveis.length || !db.contratos.length;

  el.innerHTML = `
    <section class="hero">
      <div class="hero-cab">
        <a class="hero-avatar" href="#/config" aria-label="Configurações">${esc(iniciais(db.config.proprietario_nome || 'Seu Barriga'))}</a>
        <div class="hero-ola"><span>Olá,</span> ${esc(nome || 'tudo bem')}!</div>
        <a class="hero-sino" href="#atencao" data-ir-atencao aria-label="${nAlertas} avisos">${ic.sino}${nAlertas ? `<i>${nAlertas}</i>` : ''}</a>
      </div>
      <div class="hero-rot">Recebido em ${MESES[m - 1]}</div>
      <div class="hero-valor num">${valorGrande(recebido)}</div>
      <div class="hero-meta">
        <span>${pct}% de ${brl(previsto)} previstos</span>
        <div class="hero-barra" role="meter" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Percentual recebido"><div style="width:${Math.min(100, pct)}%"></div></div>
      </div>
      <div class="hero-titulo"><h2>Resumo do mês</h2><a class="ver-alugueis" href="#/alugueis">Ver aluguéis ${ic.direita}</a>
        <button type="button" class="alternar-pilha" data-pilha aria-expanded="${pilhaAberta}">${pilhaAberta ? 'Recolher' : 'Ver todos'} ${ic.direita}</button></div>
      <div class="cartoes-vidro ${pilhaAberta ? 'aberta' : ''}">
        <a class="vidro amarelo" href="#/alugueis">
          <div class="vidro-topo"><span>A receber</span>${ic.relogio}</div>
          <div class="vidro-valor num">${valorGrande(aReceber)}</div>
          <div class="vidro-rodape"><span>${qtdPend} ${qtdPend === 1 ? 'aluguel pendente' : 'aluguéis pendentes'}</span><span>${MESES_CURTOS[m - 1]}/${String(a).slice(2)}</span></div>
        </a>
        <a class="vidro vermelho" href="#atencao" data-ir-atencao>
          <div class="vidro-topo"><span>Em atraso</span>${ic.alerta}</div>
          <div class="vidro-valor num">${valorGrande(totalAtraso)}</div>
          <div class="vidro-rodape"><span>${alertas.atrasados.length ? `${alertas.atrasados.length} ${alertas.atrasados.length === 1 ? 'cobrança' : 'cobranças'} em aberto` : 'Nenhum atraso'}</span></div>
        </a>
        <a class="vidro azul" href="#/imoveis">
          <div class="vidro-topo"><span>Imóveis alugados</span>${ic.casa}</div>
          <div class="vidro-valor num">${ocupados}<small> de ${totalImoveis}</small></div>
          <div class="vidro-rodape"><span>${ativos.length} ${ativos.length === 1 ? 'contrato ativo' : 'contratos ativos'}</span>
            <span class="vidro-barra"><i style="width:${totalImoveis ? (ocupados / totalImoveis) * 100 : 0}%"></i></span></div>
        </a>
      </div>
    </section>
    <div class="conteudo pilha">
      ${semCadastro ? `<div class="cartao" style="border-left:4px solid var(--amarelo)">
        <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <div style="flex:1;min-width:220px"><b>Vamos começar?</b><div style="color:var(--texto-2)">Cadastre um imóvel, um inquilino e depois crie o contrato ligando os dois. Os aluguéis do mês aparecem sozinhos.</div></div>
          <a class="btn claro" href="#/imoveis?novo=1">${ic.casa} Imóvel</a>
          <a class="btn claro" href="#/inquilinos?novo=1">${ic.pessoa} Inquilino</a>
          <a class="btn" href="#/contratos?novo=1">${ic.contrato} Contrato</a>
        </div></div>` : ''}

      <section id="atencao" class="cartao atencao ${nAlertas ? 'com-alertas' : ''}">
        <div class="cab"><h2>Atenção ${nAlertas ? `<span class="etiqueta atrasado" style="margin-left:6px">${nAlertas} ${nAlertas === 1 ? 'aviso' : 'avisos'}</span>` : '<span class="etiqueta pago" style="margin-left:6px">Tudo em dia</span>'}</h2>
          <span class="dica">Vencimentos nos próximos ${db.config.dias_aviso_vencimento ?? 5} dias · contratos terminando em ${db.config.dias_aviso_fim_contrato ?? 60} dias</span></div>
        <div class="grupos-alerta">
          ${grupoAlertas('Em atraso', ic.alerta, 'vermelho', alertas.atrasados, (c) => cartaoAlertaCobranca(c, 'atrasado'), 'Nenhum aluguel atrasado')}
          ${grupoAlertas('Vencendo', ic.relogio, 'amarelo', alertas.vencendo, (c) => cartaoAlertaCobranca(c, 'vencendo'), 'Nenhum vencimento próximo')}
          ${grupoAlertas('Fim de contrato', ic.fimContrato, 'azul', alertas.fimContrato, cartaoFimContrato, 'Nenhum contrato terminando')}
        </div>
      </section>

      <section class="cartao">
        <div class="cab"><h2>Aluguéis de ${MESES[m - 1]}</h2><a class="btn claro pequeno" href="#/alugueis">Ver todos ${ic.direita}</a></div>
        ${cobsMes.length ? `<ul class="lista">${cobsMes.map((c) => {
          const inq = inquilinoDe(c.contrato), imo = imovelDe(c.contrato);
          const et = c.status === 'pago' ? `<span class="etiqueta pago">${ic.check}Pago</span>` : c.status === 'atrasado' ? `<span class="etiqueta atrasado">${ic.alerta}Atrasado</span>` : `<span class="etiqueta pendente">${ic.relogio}Pendente</span>`;
          return `<li><div class="avatar">${esc(iniciais(inq.nome))}</div>
            <div class="info"><div class="t">${esc(imo.apelido)}</div><div class="s">${esc(inq.nome)} · vence ${dataBR(c.vencimento)}</div></div>
            <div class="dir"><div style="display:flex;gap:8px;align-items:center"><b class="num">${brl(c.valor)}</b>${et}</div>
              ${c.pagamento ? '' : `<div class="acoes-li"><button class="btn verde pequeno" data-recebi="${c.contrato.id}|${c.competencia}">${ic.check} Recebi</button></div>`}</div></li>`;
        }).join('')}</ul>` : vazio(ic.dinheiro, 'Sem aluguéis neste mês', 'Crie um contrato para os aluguéis aparecerem aqui.')}
      </section>
    </div>`;

  // Celular: cartões sobrepostos; tocar na pilha fechada abre, o botão alterna
  const pilha = el.querySelector('.cartoes-vidro');
  const botaoPilha = el.querySelector('[data-pilha]');
  const ehCelular = () => matchMedia('(max-width: 900px)').matches;
  const abrirPilha = (abrir) => {
    pilhaAberta = abrir;
    pilha.classList.toggle('aberta', abrir);
    botaoPilha.setAttribute('aria-expanded', abrir);
    botaoPilha.firstChild.textContent = abrir ? 'Recolher ' : 'Ver todos ';
  };
  botaoPilha.onclick = () => abrirPilha(!pilhaAberta);
  pilha.addEventListener('click', (e) => {
    if (ehCelular() && !pilhaAberta) { e.preventDefault(); e.stopImmediatePropagation(); abrirPilha(true); }
  }, true);

  el.querySelectorAll('[data-ir-atencao]').forEach((a) => {
    a.onclick = (e) => { e.preventDefault(); el.querySelector('#atencao').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  });

  // "Recebi": registra o pagamento direto do painel
  const cobrancas = [...alertas.atrasados, ...alertas.vencendo, ...cobsMes];
  el.querySelectorAll('[data-recebi]').forEach((b) => {
    b.onclick = () => {
      const cob = cobrancas.find((c) => `${c.contrato.id}|${c.competencia}` === b.dataset.recebi);
      if (cob) registrarPagamento(cob, () => ctx.render());
    };
  });
  el.querySelectorAll('[data-encerrar]').forEach((b) => {
    b.onclick = () => encerrarContrato(porId('contratos', b.dataset.encerrar), () => ctx.render());
  });
}
