// Frases do dia (abertura e widget do Início). Filósofos em tradução livre + algumas para rir.
export const FRASES = [
  { t: 'Não é porque as coisas são difíceis que não ousamos; é porque não ousamos que elas são difíceis.', a: 'Sêneca' },
  { t: 'Enquanto adiamos, a vida passa.', a: 'Sêneca' },
  { t: 'Não é que tenhamos pouco tempo; é que desperdiçamos muito.', a: 'Sêneca' },
  { t: 'Não perca mais tempo discutindo como deve ser uma boa pessoa. Seja uma.', a: 'Marco Aurélio' },
  { t: 'O que fica no caminho se torna o caminho.', a: 'Marco Aurélio' },
  { t: 'A felicidade da sua vida depende da qualidade dos seus pensamentos.', a: 'Marco Aurélio' },
  { t: 'Faça cada coisa como se fosse a última da sua vida.', a: 'Marco Aurélio' },
  { t: 'Não são as coisas que nos perturbam, mas a opinião que temos sobre elas.', a: 'Epicteto' },
  { t: 'Primeiro diga a si mesmo o que você quer ser; depois faça o que precisa ser feito.', a: 'Epicteto' },
  { t: 'Ninguém é livre se não é senhor de si mesmo.', a: 'Epicteto' },
  { t: 'Uma jornada de mil léguas começa com um único passo.', a: 'Lao-Tsé' },
  { t: 'Quem conhece os outros é sábio; quem conhece a si mesmo é iluminado.', a: 'Lao-Tsé' },
  { t: 'Ninguém entra duas vezes no mesmo rio.', a: 'Heráclito' },
  { t: 'Uma vida sem reflexão não vale a pena ser vivida.', a: 'Sócrates' },
  { t: 'Quem tem um porquê para viver suporta quase qualquer como.', a: 'Nietzsche' },
  { t: 'Torna-te quem tu és.', a: 'Nietzsche' },
  { t: 'A vida só pode ser compreendida olhando para trás, mas precisa ser vivida olhando para a frente.', a: 'Kierkegaard' },
  { t: 'Conhece-te a ti mesmo.', a: 'Templo de Delfos' },
  { t: 'Um passo de cada vez ainda é caminhar.', a: '' },
  { t: 'Constância vence intensidade.', a: '' },
  { t: 'Hoje eu vou dar 100%. Não tudo de uma vez, claro.', a: 'sabedoria de sofá' },
  { t: 'A preguiça é a mãe de todos os vícios. E mãe a gente respeita.', a: 'ditado popular' },
  { t: 'Beber água também conta como conquista. Pode comemorar.', a: 'a garrafa' },
  { t: 'Se a vida te der limões, faça uma limonada. E venda caro.', a: 'sabedoria de sofá' },
  { t: 'Comece o dia com um sorriso. Depois fique sério, que tem coisa pra fazer.', a: 'sabedoria de sofá' },
  { t: 'A Lua não julga seus horários. Mas ela quer passear.', a: 'a Lua' }
];
// mesma frase o dia todo (muda à meia-noite); "pulo" avança quando a pessoa pede outra
export function fraseDoDia(dia, pulo = 0) {
  let h = 0; for (const c of dia) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FRASES[(h + pulo) % FRASES.length];
}
