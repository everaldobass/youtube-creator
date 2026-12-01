"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImportUploadFilter = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@yt/shared");
const maxMb = () => {
    const valor = Number(process.env.IMPORT_MAX_MB);
    return Number.isFinite(valor) && valor > 0 ? valor : shared_1.IMPORT_MAX_MB_PADRAO;
};
/**
 * Traduz o erro do multer para português e mantém o corpo JSON que o front lê.
 * Sem isso, um ZIP acima do limite viraria um 413 em inglês.
 */
let ImportUploadFilter = class ImportUploadFilter {
    catch(exception, host) {
        const res = host.switchToHttp().getResponse();
        const codigo = exception?.code;
        if (codigo === 'LIMIT_FILE_SIZE') {
            res.status(413).json({
                statusCode: 413,
                message: `Arquivo grande demais. O limite para importar é ${maxMb()} MB.`,
            });
            return;
        }
        if (exception instanceof common_1.HttpException) {
            const status = exception.getStatus();
            const resposta = exception.getResponse();
            res
                .status(status)
                .json(typeof resposta === 'string' ? { statusCode: status, message: resposta } : resposta);
            return;
        }
        res.status(500).json({
            statusCode: 500,
            message: 'Não foi possível importar o pacote. Verifique se o ZIP está íntegro.',
        });
    }
};
exports.ImportUploadFilter = ImportUploadFilter;
exports.ImportUploadFilter = ImportUploadFilter = __decorate([
    (0, common_1.Catch)()
], ImportUploadFilter);
