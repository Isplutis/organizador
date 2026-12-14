// Período do dia pelo relógio (minutos desde 00:00): pinta as cenas e a tela de abertura.
export const periodo = (m) => (m >= 1140 || m < 300) ? 'noite' : m < 480 ? 'amanhecer' : m < 1020 ? 'dia' : 'entardecer';
