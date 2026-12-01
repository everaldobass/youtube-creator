"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LocalStorageDriver = void 0;
const fs_1 = require("fs");
const path_1 = require("path");
class LocalStorageDriver {
    root;
    constructor(rootDir) {
        this.root = (0, path_1.resolve)(rootDir);
    }
    pathFor(key) {
        const full = (0, path_1.resolve)((0, path_1.join)(this.root, (0, path_1.normalize)(key)));
        if (full !== this.root && !full.startsWith(this.root + path_1.sep)) {
            throw new Error('Chave de arquivo inválida');
        }
        return full;
    }
    async put(key, data) {
        const file = this.pathFor(key);
        await fs_1.promises.mkdir((0, path_1.dirname)(file), { recursive: true });
        await fs_1.promises.writeFile(file, data);
    }
    get(key) {
        return fs_1.promises.readFile(this.pathFor(key));
    }
    async remove(key) {
        await fs_1.promises.rm(this.pathFor(key), { force: true });
    }
    async removePrefix(prefix) {
        await fs_1.promises.rm(this.pathFor(prefix), { recursive: true, force: true });
    }
    async exists(key) {
        try {
            await fs_1.promises.access(this.pathFor(key));
            return true;
        }
        catch {
            return false;
        }
    }
}
exports.LocalStorageDriver = LocalStorageDriver;
