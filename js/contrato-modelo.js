// Modelo padrão de contrato de locação residencial (Lei nº 8.245/1991).
// O texto pode ser editado em Configurações. Campos entre {{ }} são preenchidos automaticamente.
// Linhas que começam com "CLÁUSULA" ou "PARÁGRAFO" saem em negrito no PDF; linha que começa com "# " vira título.
import { brl, dataBR, diasEntre, partes } from './calc.js';
import { valorPorExtenso } from './extenso.js';
import { enderecoCompleto } from './db.js';

export const CAMPOS_CONTRATO = [
  ['proprietario_nome', 'Nome do proprietário (Configurações)'],
  ['proprietario_documento', 'CPF/CNPJ do proprietário'],
  ['proprietario_endereco', 'Endereço do proprietário'],
  ['proprietario_cidade', 'Cidade do proprietário (foro)'],
  ['inquilino_nome', 'Nome do inquilino'],
  ['inquilino_cpf', 'CPF do inquilino'],
  ['inquilino_rg', 'RG do inquilino'],
  ['inquilino_profissao', 'Profissão do inquilino'],
  ['inquilino_estado_civil', 'Estado civil do inquilino'],
  ['inquilino_telefone', 'Telefone do inquilino'],
  ['inquilino_email', 'E-mail do inquilino'],
  ['fiador_nome', 'Nome do fiador'],
  ['fiador_cpf', 'CPF do fiador'],
  ['imovel_tipo', 'Tipo do imóvel'],
  ['imovel_endereco', 'Endereço completo do imóvel'],
  ['valor_aluguel', 'Valor do aluguel (R$)'],
  ['valor_aluguel_extenso', 'Valor do aluguel por extenso'],
  ['dia_vencimento', 'Dia do vencimento'],
  ['caucao', 'Valor da caução (R$)'],
  ['caucao_extenso', 'Caução por extenso'],
  ['data_inicio', 'Data de início'],
  ['data_fim', 'Data de término'],
  ['prazo_meses', 'Prazo em meses'],
  ['data_hoje', 'Data de hoje por extenso'],
];

export const MODELO_PADRAO = `# CONTRATO DE LOCAÇÃO RESIDENCIAL

Pelo presente instrumento particular, de um lado {{proprietario_nome}}, inscrito(a) no CPF/CNPJ sob o nº {{proprietario_documento}}, residente em {{proprietario_endereco}}, doravante denominado(a) LOCADOR(A); e, de outro lado, {{inquilino_nome}}, {{inquilino_estado_civil}}, {{inquilino_profissao}}, portador(a) do RG nº {{inquilino_rg}} e inscrito(a) no CPF sob o nº {{inquilino_cpf}}, doravante denominado(a) LOCATÁRIO(A), têm entre si justo e contratado a locação do imóvel abaixo descrito, que se regerá pela Lei nº 8.245/1991 e pelas cláusulas seguintes.

CLÁUSULA PRIMEIRA – DO OBJETO
O objeto deste contrato é o imóvel do tipo {{imovel_tipo}}, situado em {{imovel_endereco}}, destinado exclusivamente ao uso residencial do(a) LOCATÁRIO(A) e de sua família, sendo vedada a sublocação, cessão ou empréstimo, total ou parcial, sem consentimento prévio e por escrito do(a) LOCADOR(A).

CLÁUSULA SEGUNDA – DO PRAZO
A locação terá prazo de {{prazo_meses}} meses, com início em {{data_inicio}} e término em {{data_fim}}, data em que o(a) LOCATÁRIO(A) se obriga a restituir o imóvel livre e desocupado, nas condições em que o recebeu, salvo se as partes acordarem a prorrogação.

CLÁUSULA TERCEIRA – DO VALOR E DO PAGAMENTO
O aluguel mensal é de {{valor_aluguel}} ({{valor_aluguel_extenso}}), a ser pago até o dia {{dia_vencimento}} de cada mês, por Pix, transferência bancária ou outro meio indicado pelo(a) LOCADOR(A), servindo o comprovante ou o recibo emitido como prova de quitação.
PARÁGRAFO ÚNICO – O atraso no pagamento sujeitará o(a) LOCATÁRIO(A) à multa de 10% (dez por cento) sobre o valor devido, acrescida de juros de mora de 1% (um por cento) ao mês e correção monetária.

CLÁUSULA QUARTA – DO REAJUSTE
O valor do aluguel será reajustado a cada 12 (doze) meses, contados do início da locação, pela variação acumulada do IPCA/IBGE ou, na sua extinção, por outro índice oficial que o substitua.

CLÁUSULA QUINTA – DOS ENCARGOS
Além do aluguel, são de responsabilidade do(a) LOCATÁRIO(A) as despesas de consumo de água, energia elétrica, gás e internet, bem como as despesas ordinárias de condomínio, se houver, e o IPTU, quando assim acordado entre as partes.

CLÁUSULA SEXTA – DA GARANTIA
Como garantia das obrigações deste contrato, o(a) LOCATÁRIO(A) entrega ao(à) LOCADOR(A), a título de caução, a quantia de {{caucao}} ({{caucao_extenso}}), que não poderá exceder o equivalente a 3 (três) meses de aluguel e será devolvida ao final da locação, conforme o art. 38, § 2º, da Lei nº 8.245/1991, descontados eventuais débitos ou danos ao imóvel.

CLÁUSULA SÉTIMA – DA CONSERVAÇÃO E DAS BENFEITORIAS
O(A) LOCATÁRIO(A) declara receber o imóvel em perfeito estado de conservação e limpeza, obrigando-se a mantê-lo assim e a restituí-lo no mesmo estado, ressalvado o desgaste natural pelo uso normal. Qualquer obra ou benfeitoria dependerá de autorização prévia e por escrito do(a) LOCADOR(A) e, salvo ajuste em contrário, ficará incorporada ao imóvel sem direito a indenização ou retenção.

CLÁUSULA OITAVA – DA VISTORIA
O(A) LOCADOR(A) poderá vistoriar o imóvel mediante aviso prévio e em dia e hora combinados com o(a) LOCATÁRIO(A).

CLÁUSULA NONA – DA RESCISÃO
A infração de qualquer cláusula deste contrato sujeitará a parte infratora à multa equivalente a 3 (três) aluguéis vigentes à época da infração. Caso o(a) LOCATÁRIO(A) devolva o imóvel antes do término do prazo, pagará a referida multa de forma proporcional ao período de cumprimento do contrato, nos termos do art. 4º da Lei nº 8.245/1991, mediante aviso prévio de 30 (trinta) dias.

CLÁUSULA DÉCIMA – DO FORO
As partes elegem o foro da comarca de {{proprietario_cidade}} para dirimir quaisquer questões oriundas deste contrato.

E, por estarem assim justas e contratadas, as partes assinam o presente instrumento em 2 (duas) vias de igual teor, na presença das testemunhas abaixo.

{{proprietario_cidade}}, {{data_hoje}}.

[ASSINATURAS]`;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const dataExtenso = (s) => { const [a, m, d] = partes(s); return `${d} de ${MESES[m - 1]} de ${a}`; };

export function valoresContrato(contrato, imovel, inquilino, config, hoje) {
  const meses = contrato.data_fim ? Math.max(1, Math.round(diasEntre(contrato.data_inicio, contrato.data_fim) / 30.44)) : '';
  const b = (v) => v ?? '';
  return {
    proprietario_nome: b(config.proprietario_nome),
    proprietario_documento: b(config.proprietario_documento),
    proprietario_endereco: b(config.proprietario_endereco),
    proprietario_cidade: b(config.proprietario_cidade),
    inquilino_nome: b(inquilino.nome),
    inquilino_cpf: b(inquilino.cpf),
    inquilino_rg: b(inquilino.rg),
    inquilino_profissao: b(inquilino.profissao),
    inquilino_estado_civil: b(inquilino.estado_civil),
    inquilino_telefone: b(inquilino.telefone),
    inquilino_email: b(inquilino.email),
    fiador_nome: b(inquilino.fiador_nome),
    fiador_cpf: b(inquilino.fiador_cpf),
    imovel_tipo: (imovel.tipo || 'imóvel').toLowerCase(),
    imovel_endereco: enderecoCompleto(imovel),
    valor_aluguel: brl(contrato.valor_aluguel),
    valor_aluguel_extenso: valorPorExtenso(contrato.valor_aluguel),
    dia_vencimento: String(contrato.dia_vencimento),
    caucao: brl(contrato.caucao || 0),
    caucao_extenso: valorPorExtenso(contrato.caucao || 0),
    data_inicio: dataBR(contrato.data_inicio),
    data_fim: dataBR(contrato.data_fim) || '(prazo indeterminado)',
    prazo_meses: String(meses),
    data_hoje: dataExtenso(hoje),
  };
}

/** Substitui {{campo}}. Campos vazios viram uma linha para preencher à mão. */
export function preencherModelo(texto, valores) {
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
    const v = valores[k];
    return v === undefined ? `{{${k}}}` : (String(v).trim() || '____________________');
  });
}
