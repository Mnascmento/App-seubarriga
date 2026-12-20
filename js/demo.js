// Modo demonstração: mesmos métodos do Supabase, mas guardando tudo no navegador.
import { hojeBR, partes, addMeses, iso, addDias, vencimentoNoMes } from './calc.js';

const CHAVE = 'seubarriga:demo-dados';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

function semente() {
  const hoje = hojeBR();
  const [a, m] = partes(hoje);
  const [ai, mi] = addMeses(a, m, -14);
  const [a2, m2] = addMeses(a, m, -8);
  const [a3, m3] = addMeses(a, m, -3);
  const imoveis = [
    { id: uid(), apelido: 'Casa Rua das Flores', tipo: 'Casa', endereco: 'Rua das Flores, 120', bairro: 'Centro', cidade: 'Campinas', uf: 'SP', cep: '13010-000', observacoes: '2 quartos, garagem' },
    { id: uid(), apelido: 'Apto Ed. Primavera 302', tipo: 'Apartamento', endereco: 'Av. Brasil, 845, apto 302', bairro: 'Jardim Europa', cidade: 'Campinas', uf: 'SP', cep: '13020-100', observacoes: '' },
    { id: uid(), apelido: 'Kitnet Vila Nova', tipo: 'Kitnet', endereco: 'Rua Sete, 33, fundos', bairro: 'Vila Nova', cidade: 'Campinas', uf: 'SP', cep: '13030-200', observacoes: '' },
    { id: uid(), apelido: 'Casa Jardim Paulista', tipo: 'Casa', endereco: 'Rua Ipê, 77', bairro: 'Jardim Paulista', cidade: 'Campinas', uf: 'SP', cep: '13040-300', observacoes: 'Disponível para alugar' },
  ];
  const inquilinos = [
    { id: uid(), nome: 'Maria Aparecida Souza', cpf: '123.456.789-00', telefone: '(19) 99999-1111', email: 'maria@exemplo.com', profissao: 'Professora', estado_civil: 'Casada' },
    { id: uid(), nome: 'João Pedro Lima', cpf: '987.654.321-00', telefone: '(19) 98888-2222', email: '', profissao: 'Eletricista', estado_civil: 'Solteiro', fiador_nome: 'Antônio Lima', fiador_telefone: '(19) 97777-3333' },
    { id: uid(), nome: 'Ana Beatriz Rocha', cpf: '111.222.333-44', telefone: '(19) 96666-4444', email: 'ana@exemplo.com', profissao: 'Designer', estado_civil: 'Solteira' },
  ];
  const venceLogo = Number(addDias(hoje, 3).slice(8, 10));
  const contratos = [
    { id: uid(), imovel_id: imoveis[0].id, inquilino_id: inquilinos[0].id, valor_aluguel: 1800, dia_vencimento: 10, caucao: 3600, data_inicio: iso(ai, mi, 1), data_fim: addDias(iso(ai, mi, 1), 30 * 30) },
    { id: uid(), imovel_id: imoveis[1].id, inquilino_id: inquilinos[1].id, valor_aluguel: 1450, dia_vencimento: 5, caucao: 2900, data_inicio: iso(a2, m2, 1), data_fim: addDias(hoje, 45) },
    { id: uid(), imovel_id: imoveis[2].id, inquilino_id: inquilinos[2].id, valor_aluguel: 850, dia_vencimento: venceLogo, caucao: 850, data_inicio: iso(a3, m3, 1), data_fim: addDias(iso(a3, m3, 1), 365) },
  ];
  // Pagamentos: tudo pago até o mês passado, exceto o último mês do João (atrasado).
  const pagamentos = [];
  let recibo = 1;
  for (const c of contratos) {
    let [ac, mc] = partes(c.data_inicio);
    while (ac * 12 + mc <= a * 12 + m) {
      const venc = vencimentoNoMes(c, ac, mc);
      const atrasoJoao = c === contratos[1] && venc < hoje && (ac * 12 + mc) >= (a * 12 + m - 1);
      if (venc >= c.data_inicio && venc < hoje && !atrasoJoao) {
        pagamentos.push({ id: uid(), contrato_id: c.id, competencia: iso(ac, mc, 1), valor_pago: c.valor_aluguel, data_pagamento: addDias(venc, -1), forma: 'Pix', numero_recibo: recibo++ });
      }
      [ac, mc] = addMeses(ac, mc, 1);
    }
  }
  return {
    configuracoes: { proprietario_nome: 'Proprietário Exemplo', proprietario_documento: '000.000.000-00', proprietario_cidade: 'Campinas/SP', dias_aviso_vencimento: 5, dias_aviso_fim_contrato: 60, email_avisos: '' },
    imoveis, inquilinos, contratos, pagamentos, documentos: [], arquivos: {}, proximoRecibo: recibo,
  };
}

export function criarMotorDemo() {
  let dados;
  try { dados = JSON.parse(localStorage.getItem(CHAVE)); } catch { dados = null; }
  if (!dados) { dados = semente(); localStorage.setItem(CHAVE, JSON.stringify(dados)); }
  const salvar = () => {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); }
    catch { throw new Error('Espaço do modo demonstração esgotado (os arquivos ficam no navegador). Exclua alguns documentos.'); }
  };
  const ordem = { imoveis: 'apelido', inquilinos: 'nome', contratos: 'data_inicio', pagamentos: 'competencia', documentos: 'criado_em' };

  return {
    nome: 'demo',
    async usuario() { return { id: 'demo', email: 'demo@seubarriga' }; },
    async entrar() {}, async sair() {}, async recuperarSenha() {}, async novaSenha() {}, aoRecuperarSenha() {},
    async listar(t) { const k = ordem[t]; return [...dados[t]].sort((x, y) => String(x[k] ?? '').localeCompare(String(y[k] ?? ''))); },
    async inserir(t, obj) {
      if (t === 'pagamentos' && dados.pagamentos.some((p) => p.contrato_id === obj.contrato_id && p.competencia === obj.competencia)) throw new Error('duplicate key');
      const row = { id: uid(), criado_em: new Date().toISOString(), ...obj };
      if (t === 'pagamentos') row.numero_recibo = dados.proximoRecibo++;
      dados[t].push(row); salvar(); return row;
    },
    async atualizar(t, id, obj) { const r = dados[t].find((x) => x.id === id); Object.assign(r, obj); salvar(); return r; },
    async excluir(t, id) {
      if (t === 'imoveis' && dados.contratos.some((c) => c.imovel_id === id)) throw new Error('violates foreign key');
      if (t === 'inquilinos' && dados.contratos.some((c) => c.inquilino_id === id)) throw new Error('violates foreign key');
      if (t === 'contratos') dados.pagamentos = dados.pagamentos.filter((p) => p.contrato_id !== id);
      dados[t] = dados[t].filter((x) => x.id !== id); salvar();
    },
    async lerConfig() { return dados.configuracoes; },
    async salvarConfig(obj) { dados.configuracoes = { ...dados.configuracoes, ...obj }; salvar(); return dados.configuracoes; },
    async enviarArquivo(caminho, blob) {
      dados.arquivos[caminho] = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
      salvar();
    },
    async urlArquivo(caminho) { return dados.arquivos[caminho]; },
    async excluirArquivo(caminho) { delete dados.arquivos[caminho]; salvar(); },
    async linkPublico() { return null; }, // na demonstração o arquivo fica só no navegador
    apagarTudo() { localStorage.removeItem(CHAVE); },
  };
}
