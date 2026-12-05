"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZipInvalidoError = exports.OPCOES_ZIP_PADRAO = exports.EXTENSOES_PERMITIDAS = void 0;
exports.validarCaminhoZip = validarCaminhoZip;
exports.inspecionarZip = inspecionarZip;
exports.lerArquivosZip = lerArquivosZip;
exports.percorrerZip = percorrerZip;
const yauzl = __importStar(require("yauzl"));
/**
 * Leitura segura de ZIP: valida o diretório central antes de qualquer escrita
 * (zip-slip, symlink, bombas) e só depois entrega o conteúdo das entradas.
 * Nunca extrai para o disco; o chamador decide o que fazer com cada buffer.
 */
exports.EXTENSOES_PERMITIDAS = new Set([
    'png',
    'jpg',
    'jpeg',
    'webp',
    'wav',
    'mp3',
    'm4a',
    'ogg',
    'flac',
    'json',
    'txt',
    'srt',
]);
exports.OPCOES_ZIP_PADRAO = {
    maxEntradas: 5000,
    /** Uma cena de 120 s em WAV fica abaixo de 50 MB. */
    maxPorArquivo: 128 * 1024 * 1024,
    maxDescompactado: 2 * 1024 * 1024 * 1024,
    maxTaxaCompressao: 250,
};
/** Erro de pacote inválido, com mensagem já pronta para o usuário. */
class ZipInvalidoError extends Error {
}
exports.ZipInvalidoError = ZipInvalidoError;
const extensao = (nome) => {
    const ponto = nome.lastIndexOf('.');
    return ponto >= 0 ? nome.slice(ponto + 1).toLowerCase() : '';
};
/** Rejeita caminhos absolutos, com `..`, barras invertidas ou caracteres de controle. */
function validarCaminhoZip(nome) {
    if (!nome || nome.includes('\0') || /[\u0000-\u001f]/.test(nome)) {
        throw new ZipInvalidoError('O pacote contém um nome de arquivo inválido.');
    }
    if (nome.includes('\\')) {
        throw new ZipInvalidoError('O pacote contém um caminho com barra invertida.');
    }
    if (nome.startsWith('/') || /^[a-zA-Z]:/.test(nome)) {
        throw new ZipInvalidoError('O pacote contém um caminho absoluto.');
    }
    const partes = nome.split('/');
    if (partes.some((p) => p === '..' || p === '.')) {
        throw new ZipInvalidoError('O pacote contém um caminho que sai da pasta do projeto (../).');
    }
}
function abrirZip(caminho) {
    return new Promise((resolve, reject) => {
        yauzl.open(caminho, { lazyEntries: true, autoClose: true }, (erro, zip) => {
            if (erro || !zip) {
                reject(new ZipInvalidoError('O arquivo não é um ZIP válido ou está corrompido.'));
                return;
            }
            resolve(zip);
        });
    });
}
/** Lê a próxima entrada do diretório central; `null` no fim. */
function proximaEntrada(zip) {
    return new Promise((resolve, reject) => {
        const limpar = () => {
            zip.removeListener('entry', aoEntrar);
            zip.removeListener('end', aoFim);
            zip.removeListener('error', aoErro);
        };
        const aoEntrar = (entry) => {
            limpar();
            resolve(entry);
        };
        const aoFim = () => {
            limpar();
            resolve(null);
        };
        const aoErro = (erro) => {
            limpar();
            reject(new ZipInvalidoError(`O pacote está corrompido: ${erro.message}`));
        };
        zip.once('entry', aoEntrar);
        zip.once('end', aoFim);
        zip.once('error', aoErro);
        zip.readEntry();
    });
}
/** Arquivos que o sistema operacional cria sozinho e que não fazem parte do pacote. */
const ehLixoDoSistema = (nome) => {
    const base = nome.split('/').pop() ?? nome;
    return (nome.startsWith('__MACOSX/') ||
        base === '.DS_Store' ||
        base === 'Thumbs.db' ||
        base === 'desktop.ini' ||
        base.startsWith('._'));
};
const ehDiretorio = (entry) => entry.fileName.endsWith('/') || ((entry.externalFileAttributes >>> 16) & 0x10) !== 0;
const ehSymlink = (entry) => {
    const modo = (entry.externalFileAttributes >>> 16) & 0xffff;
    return (modo & 0o170000) === 0o120000;
};
/**
 * Valida o diretório central inteiro e devolve só os arquivos regulares.
 * Precisa rodar antes de qualquer `storage.put`, para um pacote malicioso
 * não deixar arquivos para trás.
 */
async function inspecionarZip(caminho, opcoes = exports.OPCOES_ZIP_PADRAO) {
    const zip = await abrirZip(caminho);
    const arquivos = [];
    const vistos = new Set();
    let total = 0;
    try {
        for (;;) {
            const entry = await proximaEntrada(zip);
            if (!entry)
                break;
            if (ehDiretorio(entry))
                continue;
            // Metadados do SO (macOS/Windows) não invalidam o pacote.
            if (ehLixoDoSistema(entry.fileName))
                continue;
            validarCaminhoZip(entry.fileName);
            if (vistos.has(entry.fileName)) {
                throw new ZipInvalidoError(`O pacote tem o arquivo repetido: ${entry.fileName}.`);
            }
            vistos.add(entry.fileName);
            if (ehSymlink(entry)) {
                throw new ZipInvalidoError('O pacote contém um link simbólico, que não é permitido.');
            }
            if (entry.isEncrypted?.() || (entry.generalPurposeBitFlag & 0x1) !== 0) {
                throw new ZipInvalidoError('O pacote está protegido por senha, o que não é suportado.');
            }
            if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
                throw new ZipInvalidoError('O pacote usa um método de compressão não suportado.');
            }
            const ext = extensao(entry.fileName);
            if (!exports.EXTENSOES_PERMITIDAS.has(ext)) {
                throw new ZipInvalidoError(`O pacote contém um arquivo não permitido (${entry.fileName}). Extensões aceitas: ${[
                    ...exports.EXTENSOES_PERMITIDAS,
                ].join(', ')}.`);
            }
            if (entry.uncompressedSize > opcoes.maxPorArquivo) {
                throw new ZipInvalidoError(`O arquivo ${entry.fileName} é grande demais dentro do pacote.`);
            }
            if (entry.uncompressedSize > 1024 * 1024 &&
                entry.compressedSize > 0 &&
                entry.uncompressedSize / entry.compressedSize > opcoes.maxTaxaCompressao) {
                throw new ZipInvalidoError('O pacote parece uma bomba de descompactação e foi recusado.');
            }
            total += entry.uncompressedSize;
            if (total > opcoes.maxDescompactado) {
                throw new ZipInvalidoError('O conteúdo descompactado do pacote é grande demais.');
            }
            arquivos.push({
                nome: entry.fileName,
                tamanho: entry.uncompressedSize,
                comprimido: entry.compressedSize,
            });
            if (arquivos.length > opcoes.maxEntradas) {
                throw new ZipInvalidoError(`O pacote tem arquivos demais (limite de ${opcoes.maxEntradas}).`);
            }
        }
    }
    finally {
        zip.close();
    }
    return arquivos;
}
function lerEntrada(zip, entry, maximo) {
    return new Promise((resolve, reject) => {
        zip.openReadStream(entry, (erro, stream) => {
            if (erro || !stream) {
                reject(new ZipInvalidoError(`Não foi possível ler ${entry.fileName} do pacote.`));
                return;
            }
            const partes = [];
            let total = 0;
            let falhou = false;
            const falhar = (e) => {
                if (falhou)
                    return;
                falhou = true;
                stream.destroy();
                reject(e);
            };
            stream.on('data', (pedaco) => {
                total += pedaco.length;
                if (total > maximo) {
                    falhar(new ZipInvalidoError(`O arquivo ${entry.fileName} é grande demais.`));
                    return;
                }
                partes.push(pedaco);
            });
            stream.on('error', (e) => falhar(new ZipInvalidoError(`Não foi possível ler ${entry.fileName}: ${e.message}`)));
            stream.on('end', () => {
                if (!falhou)
                    resolve(Buffer.concat(partes));
            });
        });
    });
}
/**
 * Entrega o conteúdo das entradas cujo nome está em `nomes`. As demais são
 * puladas sem carregar o conteúdo na memória.
 */
async function lerArquivosZip(caminho, nomes, opcoes = exports.OPCOES_ZIP_PADRAO) {
    const lidos = new Map();
    const zip = await abrirZip(caminho);
    try {
        for (;;) {
            const entry = await proximaEntrada(zip);
            if (!entry)
                break;
            if (ehDiretorio(entry))
                continue;
            if (ehLixoDoSistema(entry.fileName))
                continue;
            if (!nomes.has(entry.fileName))
                continue;
            lidos.set(entry.fileName, await lerEntrada(zip, entry, opcoes.maxPorArquivo));
        }
    }
    finally {
        zip.close();
    }
    return lidos;
}
/** Percorre todas as entradas; usado na importação para gravar cada arquivo. */
async function percorrerZip(caminho, aoArquivo, opcoes = exports.OPCOES_ZIP_PADRAO) {
    const zip = await abrirZip(caminho);
    try {
        for (;;) {
            const entry = await proximaEntrada(zip);
            if (!entry)
                break;
            if (ehDiretorio(entry))
                continue;
            if (ehLixoDoSistema(entry.fileName))
                continue;
            await aoArquivo(entry.fileName, await lerEntrada(zip, entry, opcoes.maxPorArquivo));
        }
    }
    finally {
        zip.close();
    }
}
