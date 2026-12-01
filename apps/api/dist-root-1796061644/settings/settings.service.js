"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var SettingsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const shared_1 = require("@yt/shared");
const prisma_service_1 = require("../prisma/prisma.service");
const erros_ia_1 = require("../ai/erros-ia");
const cripto_1 = require("../common/cripto");
/** Resumo da chave para exibir na tela sem revelar o valor ("••••xyz4"). */
function resumoChave(chave) {
    if (chave.length <= 8)
        return '••••';
    return `••••${chave.slice(-4)}`;
}
/**
 * Chaves e modelos de IA usados pelo AiService.
 * O valor salvo na tela (tabela Setting) tem prioridade sobre o .env;
 * linha apagada = volta ao valor do .env.
 */
let SettingsService = SettingsService_1 = class SettingsService {
    prisma;
    config;
    log = new common_1.Logger(SettingsService_1.name);
    constructor(prisma, config) {
        this.prisma = prisma;
        this.config = config;
    }
    /** Valor efetivo de uma variável (banco primeiro, depois .env). */
    async valor(variavel) {
        const salvo = await this.prisma.setting.findUnique({ where: { chave: variavel } });
        if (salvo) {
            const texto = (0, cripto_1.decifrar)(salvo.valor, salvo.criptografado);
            // Linha vazia não deve "esconder" a variável do .env.
            if (texto)
                return texto;
        }
        return this.config.get(variavel) ?? '';
    }
    /** Composição de um campo: valor + de onde veio (+ resumo, para chave). */
    async campo(variavel, comResumo = false) {
        const salvo = await this.prisma.setting.findUnique({ where: { chave: variavel } });
        const doBanco = salvo ? (0, cripto_1.decifrar)(salvo.valor, salvo.criptografado) : '';
        const valor = doBanco || (this.config.get(variavel) ?? '');
        const origem = salvo ? 'salvo' : valor ? 'env' : 'nenhuma';
        if (comResumo) {
            // A chave nunca sai do backend: o navegador recebe só o resumo ("••••xyz4").
            return { valor: '', origem, ...(valor ? { resumo: resumoChave(valor) } : {}) };
        }
        return { valor, origem };
    }
    /** Estado de todos os provedores para a tela de Configurações. */
    async obter() {
        const provedores = [];
        for (const info of shared_1.PROVEDORES_IA_INFO) {
            const chave = await this.campo(info.varChave, true);
            const modeloTexto = await this.campo(info.varModeloTexto);
            const modeloImagem = info.varModeloImagem
                ? await this.campo(info.varModeloImagem)
                : undefined;
            provedores.push({
                id: info.id,
                nome: info.nome,
                ordem: info.ordem,
                // A chave chega redigida ao navegador; "origem" diz se ela existe.
                ativo: chave.origem !== 'nenhuma' && Boolean(modeloTexto.valor),
                campos: { chave, modeloTexto, ...(modeloImagem ? { modeloImagem } : {}) },
            });
        }
        return { provedores };
    }
    /** Salva os campos enviados pela tela; campos ausentes não mudam. */
    async atualizar(provedor, dados) {
        const info = shared_1.PROVEDORES_IA_INFO.find((p) => p.id === provedor);
        if (!info)
            throw new common_1.ServiceUnavailableException(`Provedor desconhecido: ${provedor}`);
        if (dados.restaurarEnv) {
            const chaves = [info.varChave, info.varModeloTexto, info.varModeloImagem].filter((v) => Boolean(v));
            await this.prisma.setting.deleteMany({ where: { chave: { in: chaves } } });
            this.log.log(`${info.nome}: configuração restaurada para o .env.`);
        }
        else {
            if (dados.limparChave) {
                await this.prisma.setting
                    .delete({ where: { chave: info.varChave } })
                    .catch(() => undefined);
            }
            else if (dados.apiKey) {
                await this.salvar(info.varChave, dados.apiKey);
            }
            if (dados.modeloTexto !== undefined)
                await this.salvar(info.varModeloTexto, dados.modeloTexto);
            if (dados.modeloImagem !== undefined && info.varModeloImagem) {
                await this.salvar(info.varModeloImagem, dados.modeloImagem);
            }
        }
        return this.obter();
    }
    async salvar(chave, valor) {
        const segredo = (0, cripto_1.ehSegredo)(chave);
        if (segredo && !(0, cripto_1.criptografiaDisponivel)()) {
            this.log.warn(`SETTINGS_SECRET não configurado: ${chave} será gravada em claro. Defina SETTINGS_SECRET (>=16 caracteres).`);
        }
        const gravado = segredo ? (0, cripto_1.cifrar)(valor) : { valor, criptografado: false };
        await this.prisma.setting.upsert({
            where: { chave },
            create: { chave, valor: gravado.valor, criptografado: gravado.criptografado },
            update: { valor: gravado.valor, criptografado: gravado.criptografado },
        });
    }
    /**
     * Testa o provedor com uma chamada real mínima (ping de texto).
     * Retorna { ok: true, detalhe } ou { ok: false, erro } — a chave nunca aparece.
     */
    async testar(provedor) {
        const info = shared_1.PROVEDORES_IA_INFO.find((p) => p.id === provedor);
        if (!info)
            return { ok: false, erro: 'Provedor desconhecido.' };
        const chave = await this.valor(info.varChave);
        const modelo = await this.valor(info.varModeloTexto);
        if (!chave || !modelo) {
            return { ok: false, erro: 'Preencha a chave e o modelo de texto antes de testar.' };
        }
        try {
            const texto = await this.chamar(provedor, info.varChave, modelo, chave);
            const detalhe = texto.trim()
                ? `${info.nome} respondeu com "${texto.slice(0, 60)}"`
                : `${info.nome} aceitou a chave e respondeu.`;
            return { ok: true, detalhe };
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            this.log.warn(`Teste ${info.nome} falhou: ${msg}`);
            // Para o usuário, só a frase traduzida — o detalhe fica no log.
            return { ok: false, erro: `${(0, erros_ia_1.amigavel)(msg)} ${erros_ia_1.DICA_CONFIGURACOES}` };
        }
    }
    /** Chamada mínima ao provedor, no formato da sua API. */
    async chamar(provedor, _varChave, modelo, chave) {
        const corpo = JSON.stringify({
            model: modelo,
            contents: [{ role: 'user', parts: [{ text: 'Responda apenas com a palavra ok.' }] }],
            generationConfig: { maxOutputTokens: 16 },
        });
        if (provedor === 'gemini') {
            // A chave vai no cabeçalho (não na URL) para não vazar em logs/proxies.
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`;
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
                body: corpo,
                signal: AbortSignal.timeout(30_000),
            });
            const data = (await res.json().catch(() => ({})));
            if (!res.ok)
                throw new Error(data.error?.message ?? `HTTP ${res.status}`);
            return 'ok';
        }
        if (provedor === 'anthropic') {
            const res = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': chave,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify({
                    model: modelo,
                    max_tokens: 16,
                    messages: [{ role: 'user', content: 'Responda apenas com a palavra ok.' }],
                }),
                signal: AbortSignal.timeout(30_000),
            });
            const data = (await res.json().catch(() => ({})));
            if (!res.ok)
                throw new Error(data.error?.message ?? `HTTP ${res.status}`);
            return data.content?.[0]?.text ?? 'ok';
        }
        // OpenAI e Groq: compatíveis com chat/completions.
        const url = provedor === 'groq'
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://api.openai.com/v1/chat/completions';
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
            body: JSON.stringify({
                model: modelo,
                messages: [{ role: 'user', content: 'Responda apenas com a palavra ok.' }],
                max_tokens: 16,
            }),
            signal: AbortSignal.timeout(30_000),
        });
        const data = (await res.json().catch(() => ({})));
        if (!res.ok)
            throw new Error(data.error?.message ?? `HTTP ${res.status}`);
        return data.choices?.[0]?.message?.content ?? 'ok';
    }
};
exports.SettingsService = SettingsService;
exports.SettingsService = SettingsService = SettingsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        config_1.ConfigService])
], SettingsService);
