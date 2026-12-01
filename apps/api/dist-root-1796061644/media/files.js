"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extDaChave = exports.EXT_PARA_MIME = exports.MIME_PARA_EXT = exports.chaveVisual = exports.chaveMusica = exports.chaveVideo = exports.chaveThumb = exports.chaveImagem = exports.chaveAudio = void 0;
/** Chaves de arquivo no storage, sempre por projeto. */
const chaveAudio = (projectId, sceneId, stamp = Date.now()) => `projects/${projectId}/audio/${sceneId}-${stamp}.wav`;
exports.chaveAudio = chaveAudio;
const chaveImagem = (projectId, sceneId, ext) => `projects/${projectId}/images/${sceneId}.${ext}`;
exports.chaveImagem = chaveImagem;
const chaveThumb = (projectId, thumbId) => `projects/${projectId}/thumbnails/${thumbId}-${Date.now()}.jpg`;
exports.chaveThumb = chaveThumb;
const chaveVideo = (projectId) => `projects/${projectId}/exports/video.mp4`;
exports.chaveVideo = chaveVideo;
const chaveMusica = (projectId, ext) => `projects/${projectId}/music/musica-${Date.now()}.${ext}`;
exports.chaveMusica = chaveMusica;
const chaveVisual = (projectId, assetId, ext) => `projects/${projectId}/visual/${assetId}-${Date.now()}.${ext}`;
exports.chaveVisual = chaveVisual;
exports.MIME_PARA_EXT = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
};
exports.EXT_PARA_MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const extDaChave = (chave) => chave.split('.').pop() ?? 'png';
exports.extDaChave = extDaChave;
