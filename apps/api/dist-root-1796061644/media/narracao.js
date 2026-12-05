"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textoParaNarracao = textoParaNarracao;
exports.aplicarPronuncia = aplicarPronuncia;
exports.textoFalado = textoFalado;
/**
 * Prepara o texto do roteiro para o TTS (Fish Audio S2).
 *
 * O modelo lê o texto literalmente, então a naturalidade vem da pontuação e de
 * marcações em colchetes:
 * - `[calm]` no início deixa o tom de conversa, sem pressa;
 * - `[break]` depois de vírgulas e no fim das frases cria pausas curtas.
 *
 * As marcações só entram quando `natural` é `true` (configuração do projeto) e
 * ficam só no áudio: as legendas usam o texto limpo do roteiro.
 *
 * `pronuncia` (opcional) é um dicionário em linhas "termo=como falar".
 */
function textoParaNarracao(texto, pronuncia = '', natural = true) {
    const base = aplicarPronuncia(texto.replace(/\s+/g, ' ').trim(), pronuncia);
    if (!base)
        return base;
    if (!natural)
        return base;
    const comPausas = base
        // Vírgula, ponto e vírgula e dois-pontos: respiro curto. Exige espaço
        // depois para não quebrar números decimais (3,5) nem horários.
        .replace(/([,;:])(["'”’)\]]?)(\s+)/g, '$1$2 [break] ')
        // Fim de frase (ponto, exclamação, interrogação, reticências).
        .replace(/([.!?…])(["'”’)\]]?)(\s+)/g, '$1$2 [break] ')
        // Pausa também no fim do texto (a última frase também respira).
        .replace(/([.!?…])(["'”’)\]]?)$/u, '$1$2 [break]');
    return `[calm] ${comPausas}`.replace(/\s+/g, ' ').trim();
}
const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_LINHAS_PRONUNCIA = 200;
/** Substitui termos pelos sons informados ("IBGE=ibige"), respeitando palavras inteiras. */
function aplicarPronuncia(texto, pronuncia) {
    if (!pronuncia.trim())
        return texto;
    let resultado = texto;
    for (const linha of pronuncia.split(/\r?\n/).slice(0, MAX_LINHAS_PRONUNCIA)) {
        const [termoBruto, ...resto] = linha.split('=');
        const termo = termoBruto?.trim();
        const leitura = resto.join('=').trim();
        if (!termo || !leitura)
            continue;
        const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaparRegex(termo)}(?![\\p{L}\\p{N}])`, 'giu');
        resultado = resultado.replace(re, leitura);
    }
    return resultado;
}
/**
 * Normalização de números e datas para narração (além do `normalize` do TTS).
 * As regras são específicas do idioma: em inglês, datas são MM/DD/AAAA e o
 * separador decimal é o ponto — aplicar as regras de pt-BR corromperia o texto.
 */
function textoFalado(texto, idioma = 'pt-BR') {
    if (idioma !== 'pt-BR')
        return texto;
    return texto
        .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, '$1 de $2 de $3')
        .replace(/\b(\d{1,2})h(\d{2})\b/gi, '$1 horas e $2 minutos')
        .replace(/\b(\d{1,2})h\b/gi, '$1 horas')
        .replace(/(\d),(\d)/g, '$1 vírgula $2');
}
