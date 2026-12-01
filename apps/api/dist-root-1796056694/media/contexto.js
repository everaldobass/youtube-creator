"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textoDoRoteiro = textoDoRoteiro;
exports.linhaDoTempo = linhaDoTempo;
/** Texto do roteiro (só a narração) para dar contexto aos prompts de tags, thumbnails e descrição. */
async function textoDoRoteiro(prisma, projectId, max = 6000) {
    const cenas = await prisma.scene.findMany({ where: { projectId }, orderBy: { numero: 'asc' } });
    return cenas.map((c) => c.textoNarrado.trim()).filter(Boolean).join(' ').slice(0, max);
}
/** Linha do tempo do vídeo: cada cena dura o tempo do seu áudio (ou a duração estimada, sem áudio). */
function linhaDoTempo(cenas) {
    let acumulado = 0;
    return cenas.map((c) => {
        const duracaoMs = c.audioDuracaoMs ?? c.duracaoSegundos * 1000;
        const item = {
            numero: c.numero,
            inicioMs: acumulado,
            duracaoMs,
            texto: c.textoNarrado,
            audioPath: c.audioPath,
            imagemPath: c.imagemPath,
        };
        acumulado += duracaoMs;
        return item;
    });
}
