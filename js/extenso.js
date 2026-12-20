// Valor em reais por extenso (para recibos e contratos).
const UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n) {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100;
  const partes = [];
  if (c) partes.push(CEM[c]);
  if (r < 20) { if (r) partes.push(UN[r]); }
  else { const d = Math.floor(r / 10), u = r % 10; partes.push(u ? `${DEZ[d]} e ${UN[u]}` : DEZ[d]); }
  return partes.join(' e ');
}

function inteiro(n) {
  if (n === 0) return 'zero';
  const escalas = [['', ''], ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões']];
  const grupos = [];
  let x = n;
  while (x > 0) { grupos.push(x % 1000); x = Math.floor(x / 1000); }
  const partes = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i];
    if (!g) continue;
    let txt = i === 1 && g === 1 ? 'mil' : ate999(g);
    if (i > 0 && !(i === 1 && g === 1)) txt += ' ' + (g === 1 ? escalas[i][0] : escalas[i][1]);
    partes.push({ txt, g });
  }
  // "e" antes do último grupo quando ele é < 100 ou centena redonda
  let out = '';
  partes.forEach((p, k) => {
    if (k === 0) out = p.txt;
    else if (k === partes.length - 1 && (p.g < 100 || p.g % 100 === 0)) out += ' e ' + p.txt;
    else out += ' ' + p.txt;
  });
  return out;
}

export function valorPorExtenso(valor) {
  const total = Math.round(Number(valor || 0) * 100);
  const reais = Math.floor(total / 100), centavos = total % 100;
  const partes = [];
  if (reais) {
    const milhoesRedondos = reais >= 1000000 && reais % 1000000 === 0;
    partes.push(`${inteiro(reais)}${milhoesRedondos ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`);
  }
  if (centavos) partes.push(`${inteiro(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`);
  return partes.length ? partes.join(' e ') : 'zero reais';
}
