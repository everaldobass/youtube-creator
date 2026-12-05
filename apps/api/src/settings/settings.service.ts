import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiSettingsDto,
  CampoConfigIa,
  FISH_IA,
  NarracaoIaConfigDto,
  PROVEDORES_IA_INFO,
  ProvedorIa,
  ProvedorIaConfigDto,
  UpdateNarracaoIaInput,
  UpdateProvedorIaInput,
} from '@yt/shared';
import { PrismaService } from '../prisma/prisma.service';
import { amigavel, DICA_CONFIGURACOES } from '../ai/erros-ia';
import { cifrar, criptografiaDisponivel, decifrar, ehSegredo } from '../common/cripto';

/** Resumo da chave para exibir na tela sem revelar o valor ("••••xyz4"). */
function resumoChave(chave: string): string {
  if (chave.length <= 8) return '••••';
  return `••••${chave.slice(-4)}`;
}

/**
 * Chaves e modelos de IA usados pelo AiService.
 * O valor salvo na tela (tabela Setting) tem prioridade sobre o .env;
 * linha apagada = volta ao valor do .env.
 */
@Injectable()
export class SettingsService {
  private readonly log = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Valor efetivo de uma variável (banco primeiro, depois .env). */
  async valor(variavel: string): Promise<string> {
    const salvo = await this.prisma.setting.findUnique({ where: { chave: variavel } });
    if (salvo) {
      const texto = decifrar(salvo.valor, salvo.criptografado);
      // Linha vazia não deve "esconder" a variável do .env.
      if (texto) return texto;
    }
    return this.config.get<string>(variavel) ?? '';
  }

  /** Composição de um campo: valor + de onde veio (+ resumo, para chave). */
  private async campo(variavel: string, comResumo = false): Promise<CampoConfigIa> {
    const salvo = await this.prisma.setting.findUnique({ where: { chave: variavel } });
    const doBanco = salvo ? decifrar(salvo.valor, salvo.criptografado) : '';
    const valor = doBanco || (this.config.get<string>(variavel) ?? '');
    const origem: CampoConfigIa['origem'] = salvo ? 'salvo' : valor ? 'env' : 'nenhuma';
    if (comResumo) {
      // A chave nunca sai do backend: o navegador recebe só o resumo ("••••xyz4").
      return { valor: '', origem, ...(valor ? { resumo: resumoChave(valor) } : {}) };
    }
    return { valor, origem };
  }

  /** Estado de todos os provedores para a tela de Configurações. */
  async obter(): Promise<AiSettingsDto> {
    const provedores: ProvedorIaConfigDto[] = [];
    for (const info of PROVEDORES_IA_INFO) {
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
    return { provedores, narracao: await this.obterNarracao() };
  }

  /** Configuração da narração (Fish Audio): chave, voz e modelo de TTS. */
  private async obterNarracao(): Promise<NarracaoIaConfigDto> {
    const chave = await this.campo(FISH_IA.varChave, true);
    const voz = await this.campo(FISH_IA.varVoz);
    const modelo = await this.campo(FISH_IA.varModelo);
    return {
      nome: 'Fish Audio',
      // Sem chave ou sem voz não há narração possível.
      ativo: chave.origem !== 'nenhuma' && Boolean(voz.valor),
      campos: { chave, voz, modelo },
    };
  }

  /** Salva os campos da narração enviados pela tela; campos ausentes não mudam. */
  async atualizarNarracao(dados: UpdateNarracaoIaInput): Promise<AiSettingsDto> {
    if (dados.restaurarEnv) {
      await this.prisma.setting.deleteMany({
        where: { chave: { in: [FISH_IA.varChave, FISH_IA.varVoz, FISH_IA.varModelo] } },
      });
      this.log.log('Fish Audio: configuração restaurada para o .env.');
    } else {
      if (dados.limparChave) {
        await this.prisma.setting
          .delete({ where: { chave: FISH_IA.varChave } })
          .catch(() => undefined);
      } else if (dados.apiKey) {
        await this.salvar(FISH_IA.varChave, dados.apiKey);
      }
      if (dados.voz !== undefined) await this.salvar(FISH_IA.varVoz, dados.voz);
      if (dados.modelo !== undefined) await this.salvar(FISH_IA.varModelo, dados.modelo);
    }
    return this.obter();
  }

  /** Salva os campos enviados pela tela; campos ausentes não mudam. */
  async atualizar(provedor: ProvedorIa, dados: UpdateProvedorIaInput): Promise<AiSettingsDto> {
    const info = PROVEDORES_IA_INFO.find((p) => p.id === provedor);
    if (!info) throw new ServiceUnavailableException(`Provedor desconhecido: ${provedor}`);

    if (dados.restaurarEnv) {
      const chaves = [info.varChave, info.varModeloTexto, info.varModeloImagem].filter(
        (v): v is string => Boolean(v),
      );
      await this.prisma.setting.deleteMany({ where: { chave: { in: chaves } } });
      this.log.log(`${info.nome}: configuração restaurada para o .env.`);
    } else {
      if (dados.limparChave) {
        await this.prisma.setting
          .delete({ where: { chave: info.varChave } })
          .catch(() => undefined);
      } else if (dados.apiKey) {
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

  private async salvar(chave: string, valor: string): Promise<void> {
    const segredo = ehSegredo(chave);
    if (segredo && !criptografiaDisponivel()) {
      this.log.warn(
        `SETTINGS_SECRET não configurado: ${chave} será gravada em claro. Defina SETTINGS_SECRET (>=16 caracteres).`,
      );
    }
    const gravado = segredo ? cifrar(valor) : { valor, criptografado: false };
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
  async testar(provedor: ProvedorIa): Promise<{ ok: boolean; detalhe?: string; erro?: string }> {
    const info = PROVEDORES_IA_INFO.find((p) => p.id === provedor);
    if (!info) return { ok: false, erro: 'Provedor desconhecido.' };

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
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.log.warn(`Teste ${info.nome} falhou: ${msg}`);
      // Para o usuário, só a frase traduzida — o detalhe fica no log.
      return { ok: false, erro: `${amigavel(msg)} ${DICA_CONFIGURACOES}` };
    }
  }

  /**
   * Testa a Fish Audio com uma chamada mínima de TTS.
   * Retorna { ok: true, detalhe } ou { ok: false, erro } — a chave nunca aparece.
   */
  async testarNarracao(): Promise<{ ok: boolean; detalhe?: string; erro?: string }> {
    const chave = await this.valor(FISH_IA.varChave);
    const voz = await this.valor(FISH_IA.varVoz);
    if (!chave || !voz) {
      return { ok: false, erro: 'Preencha a chave e o id da voz antes de testar.' };
    }
    const modelo = (await this.valor(FISH_IA.varModelo)) || 's2.1-pro-free';

    try {
      const res = await fetch('https://api.fish.audio/v1/tts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
          model: modelo,
        },
        body: JSON.stringify({
          text: 'ok',
          reference_id: voz,
          format: 'wav',
          normalize: true,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { detail?: string; message?: string };
        throw new Error(data.detail ?? data.message ?? `HTTP ${res.status}`);
      }
      // Consome o corpo: a chamada é uma prova de vida, o áudio é descartado.
      await res.arrayBuffer();
      return { ok: true, detalhe: `Fish Audio respondeu com o modelo ${modelo}.` };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.log.warn(`Teste Fish Audio falhou: ${msg}`);
      return {
        ok: false,
        erro: `${amigavel(msg)} ${DICA_CONFIGURACOES}`,
      };
    }
  }

  /** Chamada mínima ao provedor, no formato da sua API. */
  private async chamar(
    provedor: ProvedorIa,
    _varChave: string,
    modelo: string,
    chave: string,
  ): Promise<string> {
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
      const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) throw new Error(data.error?.message ?? `HTTP ${res.status}`);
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
      const data = (await res.json().catch(() => ({}))) as {
        content?: { text?: string }[];
        error?: { message?: string };
      };
      if (!res.ok) throw new Error(data.error?.message ?? `HTTP ${res.status}`);
      return data.content?.[0]?.text ?? 'ok';
    }

    // OpenAI e Groq: compatíveis com chat/completions.
    const url =
      provedor === 'groq'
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
    const data = (await res.json().catch(() => ({}))) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(data.error?.message ?? `HTTP ${res.status}`);
    return data.choices?.[0]?.message?.content ?? 'ok';
  }
}
