"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Limite = exports.SomenteAdmin = exports.Publico = exports.CHAVE_LIMITE = exports.CHAVE_ADMIN = exports.CHAVE_PUBLICO = void 0;
const common_1 = require("@nestjs/common");
exports.CHAVE_PUBLICO = 'auth:publico';
exports.CHAVE_ADMIN = 'auth:admin';
exports.CHAVE_LIMITE = 'auth:limite';
/** Rota acessível sem sessão (login, cadastro, recuperação de senha, health). */
const Publico = () => (0, common_1.SetMetadata)(exports.CHAVE_PUBLICO, true);
exports.Publico = Publico;
/** Rota restrita a administradores. */
const SomenteAdmin = () => (0, common_1.SetMetadata)(exports.CHAVE_ADMIN, true);
exports.SomenteAdmin = SomenteAdmin;
/** Limite de requisições por IP (e por sessão, quando autenticado). */
const Limite = (opcoes) => (0, common_1.SetMetadata)(exports.CHAVE_LIMITE, opcoes);
exports.Limite = Limite;
