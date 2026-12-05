"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executarComUsuario = executarComUsuario;
exports.usuarioAtual = usuarioAtual;
exports.exigirUsuario = exigirUsuario;
exports.exigirAdmin = exigirAdmin;
const node_async_hooks_1 = require("node:async_hooks");
const common_1 = require("@nestjs/common");
const storage = new node_async_hooks_1.AsyncLocalStorage();
/**
 * Executa o restante da requisição dentro de um contexto com o usuário autenticado.
 * É o que permite que services profundos validem o dono do projeto sem
 * precisar repassar `userId` por todos os parâmetros.
 */
function executarComUsuario(usuario, fn) {
    return storage.run({ usuario }, fn);
}
function usuarioAtual() {
    return storage.getStore()?.usuario ?? null;
}
/** Usuário autenticado ou 401. Usado por todo service que toca dados de projeto. */
function exigirUsuario() {
    const usuario = usuarioAtual();
    if (!usuario) {
        throw new common_1.UnauthorizedException('Faça login para continuar.');
    }
    return usuario;
}
function exigirAdmin() {
    const usuario = exigirUsuario();
    if (usuario.papel !== 'admin') {
        throw new common_1.ForbiddenException('Apenas administradores podem acessar este recurso.');
    }
    return usuario;
}
