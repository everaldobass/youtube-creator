"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocalStorageDriver = void 0;
const fs_1 = require("fs");
const fs_2 = require("fs");
const crypto_1 = require("crypto");
const path_1 = require("path");
class LocalStorageDriver {
    root;
    constructor(rootDir) {
        this.root = (0, path_1.resolve)(rootDir);
    }
    pathFor(key) {
        if (!key || key === '.' || key === '/' || key.trim() === '') {
            throw new Error('Chave de arquivo inválida');
        }
        const full = (0, path_1.resolve)((0, path_1.join)(this.root, (0, path_1.normalize)(key)));
        if (full !== this.root && !full.startsWith(this.root + path_1.sep)) {
            throw new Error('Chave de arquivo inválida');
        }
        return full;
    }
    /** Grava em arquivo temporário e renomeia: nunca deixa um MP4 truncado. */
    async put(key, data) {
        const file = this.pathFor(key);
        await fs_2.promises.mkdir((0, path_1.dirname)(file), { recursive: true });
        const tmp = `${file}.${(0, crypto_1.randomUUID)()}.tmp`;
        await fs_2.promises.writeFile(tmp, data);
        await fs_2.promises.rename(tmp, file);
    }
    async putArquivo(key, caminhoLocal) {
        const file = this.pathFor(key);
        await fs_2.promises.mkdir((0, path_1.dirname)(file), { recursive: true });
        const tmp = `${file}.${(0, crypto_1.randomUUID)()}.tmp`;
        await fs_2.promises.copyFile(caminhoLocal, tmp);
        await fs_2.promises.rename(tmp, file);
    }
    get(key) {
        return fs_2.promises.readFile(this.pathFor(key));
    }
    async criarLeitura(key, opcoes) {
        return (0, fs_1.createReadStream)(this.pathFor(key), { start: opcoes?.inicio, end: opcoes?.fim });
    }
    async tamanho(key) {
        const info = await fs_2.promises.stat(this.pathFor(key));
        return info.size;
    }
    async remove(key) {
        await fs_2.promises.rm(this.pathFor(key), { force: true });
    }
    async removePrefix(prefix) {
        await fs_2.promises.rm(this.pathFor(prefix), { recursive: true, force: true });
    }
    async exists(key) {
        try {
            await fs_2.promises.access(this.pathFor(key));
            return true;
        }
        catch {
            return false;
        }
    }
}
exports.LocalStorageDriver = LocalStorageDriver;
