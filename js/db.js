// Camada de dados. Dois "motores" com a mesma interface:
//  - Supabase (uso real, sincroniza celular e computador)
//  - Demonstração (dados de exemplo salvos só neste navegador)
import { criarMotorDemo } from './demo.js';

const TABELAS = ['imoveis', 'inquilinos', 'contratos', 'pagamentos', 'documentos'];
const ORDEM = { imoveis: 'apelido', inquilinos: 'nome', contratos: 'data_inicio', pagamentos: 'competencia', documentos: 'criado_em' };
const CHAVE_CFG = 'seubarriga:supabase';
const CHAVE_DEMO = 'seubarriga:modo-demo';

export function lerConfigSupabase() {
  const fixa = window.SEU_BARRIGA_CONFIG || {};
  if (fixa.SUPABASE_URL && fixa.SUPABASE_ANON_KEY) return { url: fixa.SUPABASE_URL, chave: fixa.SUPABASE_ANON_KEY, fixa: true };
  try { const s = JSON.parse(localStorage.getItem(CHAVE_CFG)); if (s?.url && s?.chave) return s; } catch { /* vazio */ }
  return null;
}
export function salvarConfigSupabase(url, chave) { localStorage.setItem(CHAVE_CFG, JSON.stringify({ url: url.trim().replace(/\/+$/, ''), chave: chave.trim() })); }
export function esquecerConfigSupabase() { localStorage.removeItem(CHAVE_CFG); }
export const modoDemo = () => localStorage.getItem(CHAVE_DEMO) === '1';
export const ativarDemo = (on) => (on ? localStorage.setItem(CHAVE_DEMO, '1') : localStorage.removeItem(CHAVE_DEMO));

function criarMotorSupabase({ url, chave }) {
  const sb = window.supabase.createClient(url, chave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    nome: 'supabase',
    async usuario() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
    async entrar(email, senha) { ok(await sb.auth.signInWithPassword({ email, password: senha })); },
    async sair() { await sb.auth.signOut(); },
    async recuperarSenha(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    async novaSenha(senha) { ok(await sb.auth.updateUser({ password: senha })); },
    aoRecuperarSenha(cb) { sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') cb(); }); },
    async listar(t) { return ok(await sb.from(t).select('*').order(ORDEM[t])); },
    async inserir(t, obj) { return ok(await sb.from(t).insert(obj).select().single()); },
    async atualizar(t, id, obj) { return ok(await sb.from(t).update(obj).eq('id', id).select().single()); },
    async excluir(t, id) { ok(await sb.from(t).delete().eq('id', id)); },
    async lerConfig() { return ok(await sb.from('configuracoes').select('*').maybeSingle()); },
    async salvarConfig(obj) { return ok(await sb.from('configuracoes').upsert({ ...obj, atualizado_em: new Date().toISOString() }).select().single()); },
    async enviarArquivo(caminho, blob) { ok(await sb.storage.from('documentos').upload(caminho, blob, { contentType: blob.type, upsert: false })); },
    async urlArquivo(caminho) { return ok(await sb.storage.from('documentos').createSignedUrl(caminho, 300)).signedUrl; },
    async excluirArquivo(caminho) { ok(await sb.storage.from('documentos').remove([caminho])); },
    // Link que o inquilino consegue abrir (válido por 1 ano), usado no envio do recibo.
    async linkPublico(caminho) { return ok(await sb.storage.from('documentos').createSignedUrl(caminho, 60 * 60 * 24 * 365)).signedUrl; },
  };
}

// ---------- Estado em memória (o volume de dados de uma pessoa é pequeno) ----------
export const db = {
  motor: null,
  user: null,
  config: {},
  imoveis: [], inquilinos: [], contratos: [], pagamentos: [], documentos: [],
};

export function iniciarMotor() {
  if (modoDemo()) db.motor = criarMotorDemo();
  else { const cfg = lerConfigSupabase(); db.motor = cfg ? criarMotorSupabase(cfg) : null; }
  return db.motor;
}

export async function carregarTudo() {
  const [cfg, ...listas] = await Promise.all([db.motor.lerConfig(), ...TABELAS.map((t) => db.motor.listar(t))]);
  db.config = cfg || {};
  TABELAS.forEach((t, i) => { db[t] = listas[i]; });
}

export async function recarregar(...tabelas) {
  const listas = await Promise.all(tabelas.map((t) => db.motor.listar(t)));
  tabelas.forEach((t, i) => { db[t] = listas[i]; });
}

export const porId = (tabela, id) => db[tabela].find((x) => x.id === id);
export const imovelDe = (c) => porId('imoveis', c.imovel_id) || {};
export const inquilinoDe = (c) => porId('inquilinos', c.inquilino_id) || {};
export const enderecoCompleto = (i) => [i.endereco, i.bairro, [i.cidade, i.uf].filter(Boolean).join('/'), i.cep && `CEP ${i.cep}`].filter(Boolean).join(', ');
