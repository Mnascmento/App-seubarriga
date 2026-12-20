// Aviso diário por e-mail + "mantém o Supabase acordado".
// Roda no GitHub Actions (.github/workflows/avisos.yml) uma vez por dia.
//
// Variáveis (Secrets do repositório):
//   SUPABASE_URL               https://xxxx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  chave secreta "service_role" (Project Settings → API)
//   RESEND_API_KEY             chave da Resend (resend.com) para enviar o e-mail
// Opcionais: EMAIL_REMETENTE (padrão "Seu Barriga <onboarding@resend.dev>"), DRY_RUN=1 (só mostra, não envia)
//
// Regras para não encher a caixa de entrada (cada aviso é enviado uma vez):
//   - aluguel vencendo: quando entra na janela de X dias antes do vencimento (Configurações)
//   - aluguel atrasado: no 1º dia de atraso e depois a cada 7 dias enquanto não for pago
//   - fim de contrato: ao entrar em X dias (Configurações), 30, 7 e 0 dias, e quando vencer

import { hojeBR, calcularAlertas, brl, dataBR, competenciaExtenso } from '../js/calc.js';

const URL_SB = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const RESEND = process.env.RESEND_API_KEY || '';
const REMETENTE = process.env.EMAIL_REMETENTE || 'Seu Barriga <onboarding@resend.dev>';
const DRY = process.env.DRY_RUN === '1';
const ARQ_TESTE = process.env.DADOS_JSON; // só para testes locais

async function rest(caminho, opcoes = {}) {
  const r = await fetch(`${URL_SB}/rest/v1/${caminho}`, {
    ...opcoes,
    // Chaves antigas (JWT "eyJ...") vão também no Authorization; as novas ("sb_secret_...") só no apikey.
    headers: { apikey: CHAVE, ...(CHAVE.startsWith('eyJ') ? { Authorization: `Bearer ${CHAVE}` } : {}), 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
  });
  if (!r.ok) throw new Error(`Supabase ${caminho}: ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}

async function carregar() {
  if (ARQ_TESTE) {
    const fs = await import('node:fs');
    return { ...JSON.parse(fs.readFileSync(ARQ_TESTE, 'utf8')), enviados: [] };
  }
  const [configuracoes, imoveis, inquilinos, contratos, pagamentos, enviados] = await Promise.all(
    ['configuracoes', 'imoveis', 'inquilinos', 'contratos', 'pagamentos', 'avisos_enviados'].map((t) => rest(`${t}?select=*`)),
  );
  return { configuracoes, imoveis, inquilinos, contratos, pagamentos, enviados };
}

function marcoFim(dias, diasConfig) {
  if (dias < 0) return 'vencido';
  const marcos = [...new Set([diasConfig, 30, 7, 0])].filter((m) => m <= diasConfig).sort((a, b) => b - a);
  let atual = null;
  for (const m of marcos) if (dias <= m) atual = m;
  return atual === null ? null : String(atual);
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function montarEmail(itens, nome) {
  const secao = (titulo, cor, linhas) => (linhas.length ? `
    <h3 style="margin:22px 0 8px;font-size:15px;color:${cor}">${titulo}</h3>
    <table style="width:100%;border-collapse:collapse;font-size:14px">${linhas.map((l) => `
      <tr><td style="padding:9px 0;border-top:1px solid #EEE9DE"><b>${esc(l.t)}</b><br><span style="color:#5B6576">${esc(l.s)}</span></td>
      <td style="padding:9px 0;border-top:1px solid #EEE9DE;text-align:right;white-space:nowrap;font-weight:700">${esc(l.v || '')}</td></tr>`).join('')}
    </table>` : '');
  return `<!doctype html><html><body style="margin:0;background:#F5F1E8;font-family:Arial,Helvetica,sans-serif;color:#1E2A3A">
    <div style="max-width:560px;margin:0 auto;padding:24px 16px">
      <div style="background:#183B63;color:#fff;border-radius:14px 14px 0 0;padding:18px 22px;font-size:18px;font-weight:700">Seu <span style="color:#F2B93B">Barriga</span></div>
      <div style="background:#fff;border-radius:0 0 14px 14px;padding:8px 22px 22px">
        <p style="font-size:15px">Olá${nome ? ', ' + esc(nome.split(' ')[0]) : ''}! Estes são os avisos de hoje:</p>
        ${secao('Aluguéis em atraso', '#B5523B', itens.atrasados)}
        ${secao('Aluguéis vencendo', '#8A5F00', itens.vencendo)}
        ${secao('Fim de contrato', '#183B63', itens.fim)}
        <p style="color:#8A93A2;font-size:12px;margin-top:26px">Abra o app para enviar a mensagem ao inquilino pelo WhatsApp ou registrar o pagamento.</p>
      </div>
    </div></body></html>`;
}

async function enviarEmail(para, assunto, html) {
  if (DRY) { console.log(`[DRY_RUN] Para: ${para}\nAssunto: ${assunto}\n${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}\n`); return; }
  if (!RESEND) { console.log('RESEND_API_KEY não configurada: e-mail não enviado.'); return false; }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: REMETENTE, to: [para], subject: assunto, html }),
  });
  if (!r.ok) throw new Error(`Resend: ${r.status} ${await r.text()}`);
  return true;
}

async function main() {
  if (!ARQ_TESTE && (!URL_SB || !CHAVE)) throw new Error('Configure os secrets SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no GitHub.');
  const hoje = hojeBR();
  const dados = await carregar();
  console.log(`Hoje (Brasília): ${hoje} · ${dados.contratos.length} contratos · ${dados.pagamentos.length} pagamentos (isso também mantém o Supabase ativo).`);
  const jaEnviados = new Set(dados.enviados.map((e) => e.chave));
  const usuarios = new Set([...dados.contratos.map((c) => c.user_id), ...dados.configuracoes.map((c) => c.user_id)]);

  for (const uid of usuarios) {
    const cfg = dados.configuracoes.find((c) => c.user_id === uid) || {};
    const filtrar = (l) => l.filter((x) => !x.user_id || x.user_id === uid);
    const contratos = filtrar(dados.contratos);
    const pagamentos = filtrar(dados.pagamentos);
    const imovel = (id) => dados.imoveis.find((i) => i.id === id) || {};
    const inquilino = (id) => dados.inquilinos.find((i) => i.id === id) || {};
    const al = calcularAlertas(contratos, pagamentos, cfg, hoje);
    const diasFim = Number(cfg.dias_aviso_fim_contrato ?? 60);

    const novos = { atrasados: [], vencendo: [], fim: [] };
    const chaves = [];
    for (const c of al.atrasados) {
      const k = `atraso:${c.contrato.id}:${c.competencia}:${Math.floor((c.diasAtraso - 1) / 7)}`;
      if (jaEnviados.has(k)) continue;
      chaves.push(k);
      novos.atrasados.push({ t: `${imovel(c.contrato.imovel_id).apelido} · ${inquilino(c.contrato.inquilino_id).nome}`, s: `${competenciaExtenso(c.competencia)} · venceu em ${dataBR(c.vencimento)} · ${c.diasAtraso} dia(s) de atraso`, v: brl(c.valor) });
    }
    for (const c of al.vencendo) {
      const k = `venc:${c.contrato.id}:${c.competencia}`;
      if (jaEnviados.has(k)) continue;
      chaves.push(k);
      const quando = c.diasParaVencer === 0 ? 'vence hoje' : c.diasParaVencer === 1 ? 'vence amanhã' : `vence em ${c.diasParaVencer} dias`;
      novos.vencendo.push({ t: `${imovel(c.contrato.imovel_id).apelido} · ${inquilino(c.contrato.inquilino_id).nome}`, s: `${competenciaExtenso(c.competencia)} · ${quando} (${dataBR(c.vencimento)})`, v: brl(c.valor) });
    }
    for (const f of al.fimContrato) {
      const marco = marcoFim(f.diasParaFim, diasFim);
      if (marco === null) continue;
      const k = `fim:${f.contrato.id}:${f.contrato.data_fim}:${marco}`;
      if (jaEnviados.has(k)) continue;
      chaves.push(k);
      const s = f.diasParaFim < 0 ? `venceu em ${dataBR(f.contrato.data_fim)} — renove ou encerre no app` : f.diasParaFim === 0 ? 'termina hoje' : `termina em ${f.diasParaFim} dias (${dataBR(f.contrato.data_fim)})`;
      novos.fim.push({ t: `${imovel(f.contrato.imovel_id).apelido} · ${inquilino(f.contrato.inquilino_id).nome}`, s });
    }

    const total = novos.atrasados.length + novos.vencendo.length + novos.fim.length;
    if (!total) { console.log(`Usuário ${uid.slice(0, 8)}: nenhum aviso novo.`); continue; }
    if (!cfg.email_avisos) { console.log(`Usuário ${uid.slice(0, 8)}: ${total} aviso(s), mas nenhum e-mail cadastrado em Configurações.`); continue; }

    const partes = [];
    if (novos.atrasados.length) partes.push(`${novos.atrasados.length} em atraso`);
    if (novos.vencendo.length) partes.push(`${novos.vencendo.length} vencendo`);
    if (novos.fim.length) partes.push(`${novos.fim.length} fim de contrato`);
    const enviado = await enviarEmail(cfg.email_avisos, `Seu Barriga: ${partes.join(', ')}`, montarEmail(novos, cfg.proprietario_nome));
    console.log(`Usuário ${uid.slice(0, 8)}: e-mail com ${total} aviso(s).`);
    if (enviado && !DRY && !ARQ_TESTE) {
      await rest('avisos_enviados', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify(chaves.map((chave) => ({ chave, user_id: uid }))) });
    }
  }
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
