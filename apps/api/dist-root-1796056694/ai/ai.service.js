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
var AiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiService = void 0;
exports.pcmParaWav = pcmParaWav;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const settings_service_1 = require("../settings/settings.service");
const erros_ia_1 = require("./erros-ia");
const MAX_CONCORRENCIA = 2; // limite do documento: no máximo 2 gerações ao mesmo tempo
const MAX_TENTATIVAS = 3;
const SISTEMA_JSON = 'Você responde exclusivamente com JSON válido, sem comentários e sem cercas de código.';
class RecusaDefinitiva extends Error {
}
/** Único ponto de acesso à Gemini API. A chave nunca sai do backend. */
let AiService = AiService_1 = class AiService {
    config;
    settings;
    log = new common_1.Logger(AiService_1.name);
    ativos = 0;
    fila = [];
    constructor(config, settings) {
        this.config = config;
        this.settings = settings;
    }
    // ---------- controle de concorrência ----------
    async entrar() {
        if (this.ativos < MAX_CONCORRENCIA) {
            this.ativos++;
            return;
        }
        // A vaga é repassada diretamente por sair(), sem alterar o contador.
        await new Promise((resolve) => this.fila.push(resolve));
    }
    sair() {
        const proximo = this.fila.shift();
        if (proximo)
            proximo();
        else
            this.ativos--;
    }
    // ---------- configuração (tela de Configurações tem prioridade sobre o .env) ----------
    async chave() {
        const k = await this.settings.valor('GEMINI_API_KEY');
        if (!k) {
            throw new common_1.ServiceUnavailableException('A chave da Gemini não está configurada. Abra Configurações e informe GEMINI_API_KEY.');
        }
        return k;
    }
    async modelo(variavel) {
        const m = await this.settings.valor(variavel);
        if (!m) {
            throw new common_1.ServiceUnavailableException(`O modelo ${variavel} não está configurado. Abra Configurações e informe o nome do modelo.`);
        }
        return m;
    }
    // ---------- cadeia de fallback de texto (usada só quando a Gemini falha) ----------
    /**
     * Provedores alternativos configurados, na ordem em que devem ser tentados:
     * OpenAI → Anthropic → Groq. Cada um só entra se a chave e o modelo estiverem
     * definidos no .env. A Gemini continua sendo sempre a primeira opção.
     */
    async provedoresTexto() {
        const lista = [];
        const openai = await this.par('OPENAI_API_KEY', 'OPENAI_MODEL_TEXT');
        if (openai) {
            lista.push({
                nome: 'OpenAI',
                modelo: openai.modelo,
                exec: (prompt, imagens) => this.chamarOpenAICompativel('https://api.openai.com/v1/chat/completions', openai.chave, openai.modelo, this.mensagensChat(prompt, imagens)),
            });
        }
        const anthropic = await this.par('ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL_TEXT');
        if (anthropic) {
            lista.push({
                nome: 'Anthropic',
                modelo: anthropic.modelo,
                exec: (prompt, imagens) => this.chamarAnthropic(anthropic.chave, anthropic.modelo, prompt, imagens),
            });
        }
        const groq = await this.par('GROQ_API_KEY', 'GROQ_MODEL_TEXT');
        if (groq) {
            lista.push({
                nome: 'Groq',
                modelo: groq.modelo,
                // A API da Groq é compatível com o formato chat/completions da OpenAI.
                exec: (prompt, imagens) => this.chamarOpenAICompativel('https://api.groq.com/openai/v1/chat/completions', groq.chave, groq.modelo, this.mensagensChat(prompt, imagens)),
            });
        }
        return lista;
    }
    /** Lê a par de variáveis (chave + modelo) de um provedor; null se incompleta. */
    async par(varChave, varModelo) {
        const chave = await this.settings.valor(varChave);
        const modelo = await this.settings.valor(varModelo);
        if (!chave || !modelo)
            return null;
        return { chave, modelo };
    }
    /**
     * Executa a geração com a Gemini e, se ela falhar, tenta os provedores
     * configurados em ordem (OpenAI → Anthropic → Groq). Se nenhum estiver
     * configurado, o erro da Gemini é propagado; se todos falharem, o erro
     * informa o motivo de cada um.
     */
    async comFallbacks(gemini, alternativo) {
        try {
            return await gemini();
        }
        catch (erroGemini) {
            const brutoGemini = erroGemini instanceof Error ? erroGemini.message : String(erroGemini);
            const provedores = await this.provedoresTexto();
            if (provedores.length === 0) {
                // Sem alternativa: o motivo vira frase amigável para o usuário final.
                const motivo = (0, erros_ia_1.amigavel)(brutoGemini);
                this.log.warn(`Gemini falhou sem fallback disponível: ${brutoGemini}`);
                throw new common_1.ServiceUnavailableException(`${motivo} ${erros_ia_1.DICA_CONFIGURACOES}`);
            }
            const motivos = [`Gemini: ${(0, erros_ia_1.amigavel)(brutoGemini)}`];
            this.log.warn(`Gemini falhou (${brutoGemini}); tentando ${provedores.map((p) => p.nome).join(' → ')}.`);
            for (const fb of provedores) {
                try {
                    return await alternativo(fb);
                }
                catch (e) {
                    const bruto = e instanceof Error ? e.message : String(e);
                    // Log técnico completo; para o usuário, só a frase traduzida.
                    this.log.warn(`Fallback ${fb.nome} (${fb.modelo}) falhou: ${bruto}`);
                    motivos.push(`${fb.nome}: ${(0, erros_ia_1.amigavel)(bruto)}`);
                }
            }
            throw new common_1.ServiceUnavailableException(`A geração falhou em todos os provedores configurados — ${motivos.join(' · ')}. ${erros_ia_1.DICA_CONFIGURACOES}`);
        }
    }
    /** Mensagens no formato chat/completions (OpenAI e Groq), com imagens em data URL. */
    mensagensChat(prompt, imagens = []) {
        const conteudo = [{ type: 'text', text: prompt }];
        for (const i of imagens) {
            conteudo.push({
                type: 'image_url',
                image_url: { url: `data:${i.mime};base64,${i.data.toString('base64')}` },
            });
        }
        return [
            { role: 'system', content: SISTEMA_JSON },
            { role: 'user', content: imagens.length ? conteudo : prompt },
        ];
    }
    /** Chamada genérica a uma API compatível com chat/completions (OpenAI e Groq). */
    async chamarOpenAICompativel(url, apiKey, model, mensagens) {
        return this.comTentativas('OpenAI-compatível', async () => {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
                body: JSON.stringify({ model, messages: mensagens }),
                signal: AbortSignal.timeout(180_000),
            });
            const data = (await res.json().catch(() => ({})));
            if (!res.ok)
                throw this.erroHttp(res.status, data.error?.message);
            const texto = data.choices?.[0]?.message?.content ?? '';
            if (!texto.trim())
                throw new Error('O modelo devolveu uma resposta vazia');
            return texto;
        });
    }
    /** Chamada à Anthropic Messages API (claude-*). */
    async chamarAnthropic(apiKey, model, prompt, imagens) {
        const blocos = [{ type: 'text', text: prompt }];
        for (const i of imagens) {
            blocos.push({
                type: 'image',
                source: { type: 'base64', media_type: i.mime, data: i.data.toString('base64') },
            });
        }
        return this.comTentativas('Anthropic', async () => {
            const res = await fetch('https://api.anthropic.com/v1/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': apiKey,
                    'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify({
                    model,
                    max_tokens: 8192,
                    system: SISTEMA_JSON,
                    messages: [{ role: 'user', content: blocos }],
                }),
                signal: AbortSignal.timeout(180_000),
            });
            const data = (await res.json().catch(() => ({})));
            if (!res.ok)
                throw this.erroHttp(res.status, data.error?.message);
            const texto = (data.content ?? [])
                .filter((b) => b.type === 'text')
                .map((b) => b.text ?? '')
                .join('');
            if (!texto.trim())
                throw new Error('O modelo devolveu uma resposta vazia');
            return texto;
        });
    }
    /** Traduz o status HTTP em erro claro; 4xx (exceto 429) não melhora com nova tentativa. */
    erroHttp(status, mensagem) {
        const msg = mensagem ?? `HTTP ${status}`;
        if (status >= 400 && status < 500 && status !== 429)
            return new RecusaDefinitiva(msg);
        if (status === 429)
            return new Error(`${msg} — cota/limite do plano excedido.`);
        return new Error(msg);
    }
    /** Fila + até 3 tentativas para qualquer chamada de texto alternativa. */
    async comTentativas(provedor, fn) {
        await this.entrar();
        try {
            let ultimoErro = 'Falha desconhecida';
            for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
                try {
                    return await fn();
                }
                catch (e) {
                    ultimoErro = e instanceof Error ? e.message : String(e);
                    this.log.warn(`[${provedor}] Tentativa ${tentativa}/${MAX_TENTATIVAS} falhou: ${ultimoErro}`);
                    if (e instanceof RecusaDefinitiva)
                        break;
                    if (tentativa < MAX_TENTATIVAS)
                        await new Promise((r) => setTimeout(r, 1500 * tentativa));
                }
            }
            throw new common_1.ServiceUnavailableException(`A geração falhou (${provedor}): ${ultimoErro}`);
        }
        finally {
            this.sair();
        }
    }
    // ---------- chamada com fila, tentativas e erros claros ----------
    async executar(model, body, extrair) {
        const apiKey = await this.chave();
        await this.entrar();
        try {
            let ultimoErro = 'Falha desconhecida';
            for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
                try {
                    return extrair(await this.chamar(apiKey, model, body));
                }
                catch (e) {
                    ultimoErro = e instanceof Error ? e.message : String(e);
                    this.log.warn(`Tentativa ${tentativa}/${MAX_TENTATIVAS} falhou: ${ultimoErro}`);
                    if (e instanceof RecusaDefinitiva)
                        break;
                    if (tentativa < MAX_TENTATIVAS)
                        await new Promise((r) => setTimeout(r, 1500 * tentativa));
                }
            }
            throw new common_1.ServiceUnavailableException(`${(0, erros_ia_1.amigavel)(ultimoErro)} ${erros_ia_1.DICA_CONFIGURACOES}`.trim());
        }
        finally {
            this.sair();
        }
    }
    async chamar(apiKey, model, body) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(180_000),
        });
        const data = (await res.json().catch(() => ({})));
        if (!res.ok) {
            const msg = data.error?.message ?? `HTTP ${res.status}`;
            // 4xx (exceto 429) não melhora com nova tentativa: chave inválida, modelo inexistente etc.
            if (res.status >= 400 && res.status < 500 && res.status !== 429)
                throw new RecusaDefinitiva(msg);
            if (res.status === 429) {
                throw new Error(`${msg} — cota/limite do plano excedido (modelos de imagem exigem billing habilitado).`);
            }
            throw new Error(msg);
        }
        if (data.promptFeedback?.blockReason) {
            throw new RecusaDefinitiva(`Conteúdo bloqueado pelo modelo (${data.promptFeedback.blockReason})`);
        }
        return data;
    }
    partes(data) {
        return data.candidates?.[0]?.content?.parts ?? [];
    }
    // ---------- texto em JSON ----------
    async generateJson(prompt, schema) {
        const model = await this.modelo('GEMINI_MODEL_TEXT');
        return this.comFallbacks(() => this.executar(model, {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
        }, (data) => this.parseJson(data, schema)), async (fb) => this.parseJsonTexto(await fb.exec(prompt, []), schema));
    }
    /**
     * JSON a partir de texto + imagens (verificação visual). Usa o modelo de texto
     * quando ele aceita imagem; se o modelo configurado recusar, o erro é claro.
     */
    async generateJsonWithImages(prompt, schema, imagens) {
        const model = await this.modelo('GEMINI_MODEL_TEXT');
        const parts = [
            { text: prompt },
            ...imagens.map((i) => ({
                inlineData: { mimeType: i.mime, data: i.data.toString('base64') },
            })),
        ];
        return this.comFallbacks(() => this.executar(model, {
            contents: [{ role: 'user', parts }],
            generationConfig: { responseMimeType: 'application/json' },
        }, (data) => this.parseJson(data, schema)), async (fb) => this.parseJsonTexto(await fb.exec(prompt, imagens), schema));
    }
    parseJson(data, schema) {
        const texto = this.partes(data)
            .map((p) => p.text ?? '')
            .join('');
        if (!texto.trim())
            throw new Error('O modelo devolveu uma resposta vazia');
        return this.parseJsonTexto(texto, schema);
    }
    /** Remove cercas de código (se vierem) e valida a resposta contra o schema. */
    parseJsonTexto(texto, schema) {
        const limpo = texto
            .trim()
            .replace(/^```(?:json)?/i, '')
            .replace(/```$/, '')
            .trim();
        return schema.parse(JSON.parse(limpo));
    }
    // ---------- voz (Fish Audio) ----------
    // A Fish Audio é um TTS: o campo `text` é lido literalmente. As marcações
    // `[calm]` e `[break]` são interpretadas pelo modelo S2 para dar pausas e
    // um tom mais natural (ver `textoParaNarracao`).
    async generateSpeech(text, natural = false, idioma = 'pt-BR', velocidade = 97) {
        const apiKey = process.env.FISH_API_KEY;
        const referenceId = process.env.FISH_VOICE_ID;
        const model = process.env.FISH_MODEL_TTS || 's2.1-pro-free';
        if (!apiKey || !referenceId) {
            throw new common_1.ServiceUnavailableException('Defina FISH_API_KEY e FISH_VOICE_ID em apps/api/.env e reinicie a API.');
        }
        const limpo = text.trim();
        if (!limpo)
            throw new Error('Texto vazio para narração.');
        // Velocidade só entra quando a narração natural está ligada; 100% é o padrão da voz.
        const speed = Math.min(1.3, Math.max(0.7, (natural ? velocidade : 100) / 100));
        let ultimoErro = 'Falha desconhecida';
        for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa++) {
            try {
                const resposta = await fetch('https://api.fish.audio/v1/tts', {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        'Content-Type': 'application/json',
                        model,
                    },
                    body: JSON.stringify({
                        text: limpo,
                        reference_id: referenceId,
                        format: 'wav',
                        normalize: true,
                        // Ajuda a normalizar números, datas e unidades no idioma do vídeo.
                        language: idioma,
                        // Um pouco mais devagar e com pausas marcadas no texto: menos robótico.
                        ...(natural ? { prosody: { speed } } : {}),
                    }),
                    signal: AbortSignal.timeout(120_000),
                });
                if (!resposta.ok) {
                    const detalhe = (await resposta.text().catch(() => '')).slice(0, 300);
                    ultimoErro = `Erro na Fish Audio (${resposta.status})${detalhe ? `: ${detalhe}` : ''}`;
                    // 4xx (exceto 429) não melhora com nova tentativa: chave, voz ou modelo inválidos.
                    if (resposta.status >= 400 && resposta.status < 500 && resposta.status !== 429)
                        break;
                }
                else {
                    const wav = Buffer.from(await resposta.arrayBuffer());
                    if (wav.length <= 44)
                        throw new Error('A Fish Audio devolveu um áudio vazio.');
                    // Lê a taxa de bytes por segundo no cabeçalho WAV (offset 28) para calcular a duração.
                    const byteRate = wav.readUInt32LE(28);
                    const duracaoMs = byteRate > 0 ? Math.round(((wav.length - 44) / byteRate) * 1000) : 0;
                    return { wav, duracaoMs };
                }
            }
            catch (e) {
                ultimoErro = e instanceof Error ? e.message : String(e);
                this.log.warn(`Tentativa ${tentativa}/${MAX_TENTATIVAS} de narração falhou: ${ultimoErro}`);
            }
            if (tentativa < MAX_TENTATIVAS)
                await new Promise((r) => setTimeout(r, 1500 * tentativa));
        }
        throw new common_1.ServiceUnavailableException(`A narração falhou: ${ultimoErro}`);
    }
    // ---------- imagem ----------
    async generateImage(prompt, proporcao) {
        const model = await this.modelo('GEMINI_MODEL_IMAGE');
        if (model.startsWith('imagen-')) {
            throw new common_1.ServiceUnavailableException('Modelos Imagen não são compatíveis com generateContent. Use GEMINI_MODEL_IMAGE="gemini-3.1-flash-image" (ou "gemini-3-pro-image") e habilite billing no Google AI Studio.');
        }
        return this.executar(model, {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
                responseModalities: ['TEXT', 'IMAGE'],
                imageConfig: { aspectRatio: proporcao },
            },
        }, (data) => {
            const parte = this.partes(data).find((p) => p.inlineData?.data);
            if (!parte?.inlineData?.data) {
                throw new Error('O modelo não devolveu imagem (o conteúdo pode ter sido bloqueado)');
            }
            return {
                data: Buffer.from(parte.inlineData.data, 'base64'),
                mime: parte.inlineData.mimeType ?? 'image/png',
            };
        });
    }
};
exports.AiService = AiService;
exports.AiService = AiService = AiService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        settings_service_1.SettingsService])
], AiService);
/** Cabeçalho WAV de 44 bytes para PCM de 16 bits, mono. */
function pcmParaWav(pcm, taxa) {
    const h = Buffer.alloc(44);
    h.write('RIFF', 0);
    h.writeUInt32LE(36 + pcm.length, 4);
    h.write('WAVE', 8);
    h.write('fmt ', 12);
    h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); // PCM
    h.writeUInt16LE(1, 22); // mono
    h.writeUInt32LE(taxa, 24);
    h.writeUInt32LE(taxa * 2, 28);
    h.writeUInt16LE(2, 32);
    h.writeUInt16LE(16, 34);
    h.write('data', 36);
    h.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([h, pcm]);
}
