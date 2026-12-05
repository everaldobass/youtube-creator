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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var MusicService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MusicService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const fs_1 = require("fs");
const path_1 = require("path");
const shared_1 = require("@yt/shared");
const files_1 = require("../media/files");
const prisma_service_1 = require("../prisma/prisma.service");
const projects_service_1 = require("../projects/projects.service");
const storage_service_1 = require("../storage/storage.service");
const MAX_MUSICA_BYTES = 30 * 1024 * 1024;
const EXTENSOES = new Set(['mp3', 'm4a', 'wav', 'ogg', 'flac']);
const semExtensao = (arquivo) => arquivo.slice(0, arquivo.length - (0, path_1.extname)(arquivo).length);
const nomeBonito = (arquivo) => {
    const nome = semExtensao(arquivo).replace(/[-_]+/g, ' ').trim();
    return nome ? nome.charAt(0).toUpperCase() + nome.slice(1) : arquivo;
};
let MusicService = MusicService_1 = class MusicService {
    prisma;
    projects;
    config;
    storage;
    log = new common_1.Logger(MusicService_1.name);
    pasta;
    constructor(prisma, projects, config, storage) {
        this.prisma = prisma;
        this.projects = projects;
        this.config = config;
        this.storage = storage;
        const base = this.config.get('MUSIC_LIBRARY_DIR');
        const storageDir = this.config.get('STORAGE_LOCAL_DIR') ?? '../../storage';
        this.pasta = (0, path_1.resolve)(base || (0, path_1.join)(storageDir, 'musicas'));
    }
    /** Cria a pasta da biblioteca e explica como colocá-las músicas livres nela. */
    async onModuleInit() {
        try {
            await fs_1.promises.mkdir(this.pasta, { recursive: true });
            const leiaMe = (0, path_1.join)(this.pasta, 'LEIA-ME.md');
            await fs_1.promises.access(leiaMe).catch(() => fs_1.promises.writeFile(leiaMe, [
                '# Biblioteca local de músicas livres',
                '',
                'Coloque aqui arquivos .mp3, .m4a, .wav, .ogg ou .flac com licença livre',
                '(por exemplo, músicas baixadas da Biblioteca de Áudio do YouTube).',
                'Elas aparecem na etapa 9, em "Música de fundo".',
                '',
                'Opcional: crie um arquivo `musicas.json` para definir nome, artista e crédito:',
                '',
                '```json',
                '[',
                '  {',
                '    "arquivo": "minha-musica.mp3",',
                '    "nome": "Minha música",',
                '    "artista": "Autor",',
                '    "licenca": "Biblioteca de Áudio do YouTube",',
                '    "credito": "Música: Minha música — Autor (Biblioteca de Áudio do YouTube)"',
                '  }',
                ']',
                '```',
                '',
            ].join('\n'), 'utf8'));
        }
        catch (e) {
            this.log.warn(`Não foi possível criar a pasta de músicas (${this.pasta}): ${String(e)}`);
        }
    }
    async projeto(projectId) {
        await this.projects.get(projectId); // valida o dono
        const row = await this.prisma.project.findUnique({ where: { id: projectId } });
        if (!row)
            throw new common_1.NotFoundException('Projeto não encontrado');
        return row;
    }
    async lerIndice() {
        try {
            const bruto = await fs_1.promises.readFile((0, path_1.join)(this.pasta, 'musicas.json'), 'utf8');
            const json = JSON.parse(bruto);
            if (!Array.isArray(json))
                return [];
            return json.filter((i) => typeof i === 'object' && i !== null && typeof i.arquivo === 'string');
        }
        catch {
            return [];
        }
    }
    async biblioteca() {
        let arquivos;
        try {
            arquivos = await fs_1.promises.readdir(this.pasta);
        }
        catch {
            return [];
        }
        const indice = await this.lerIndice();
        return arquivos
            .filter((a) => !a.startsWith('.') && EXTENSOES.has((0, path_1.extname)(a).slice(1).toLowerCase()))
            .map((arquivo) => {
            const meta = indice.find((i) => i.arquivo === arquivo);
            return {
                arquivo,
                nome: meta?.nome?.trim() || nomeBonito(arquivo),
                artista: meta?.artista?.trim() || '',
                origem: meta?.licenca?.trim() || 'Biblioteca local',
                credito: meta?.credito?.trim() ||
                    [meta?.nome?.trim() || nomeBonito(arquivo), meta?.artista?.trim(), meta?.licenca?.trim()]
                        .filter(Boolean)
                        .join(' — '),
            };
        })
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    async response(projectId) {
        const p = await this.projeto(projectId);
        return {
            escolhida: p.musicaPath
                ? {
                    nome: p.musicaNome,
                    artista: p.musicaArtista,
                    origem: p.musicaOrigem,
                    credito: p.musicaCredito,
                    versao: p.musicaPath.split('/').pop() ?? '',
                }
                : null,
            volume: p.musicaVolume ?? shared_1.MUSICA_VOLUME_PADRAO,
            ducking: p.musicaDucking,
            biblioteca: await this.biblioteca(),
            pastaBiblioteca: this.pasta,
        };
    }
    async salvar(projectId, antigo, dados, ext, meta) {
        const chave = (0, files_1.chaveMusica)(projectId, ext);
        await this.storage.put(chave, dados, shared_1.MUSICA_EXT_PARA_MIME[ext] ?? 'audio/mpeg');
        if (antigo && antigo !== chave)
            await this.storage.remove(antigo).catch(() => undefined);
        await this.prisma.project.update({
            where: { id: projectId },
            data: {
                musicaPath: chave,
                musicaNome: meta.nome.slice(0, 120),
                musicaArtista: meta.artista.slice(0, 120),
                musicaOrigem: meta.origem.slice(0, 120),
                musicaCredito: meta.credito.slice(0, 500),
            },
        });
    }
    async upload(projectId, input) {
        const p = await this.projeto(projectId);
        const base64 = input.base64.replace(/^data:[^;]+;base64,/, '');
        const dados = Buffer.from(base64, 'base64');
        if (dados.length === 0)
            throw new common_1.BadRequestException('Arquivo de música inválido.');
        if (dados.length > MAX_MUSICA_BYTES)
            throw new common_1.BadRequestException('A música passa de 30 MB.');
        const ext = shared_1.MUSICA_MIME_PARA_EXT[input.mime];
        if (!ext)
            throw new common_1.BadRequestException('Formato de áudio não suportado.');
        await this.salvar(projectId, p.musicaPath, dados, ext, {
            nome: input.nome?.trim() || 'Música própria',
            artista: input.artista?.trim() || '',
            origem: 'Upload próprio',
            credito: '',
        });
        return this.response(projectId);
    }
    caminhoDaBiblioteca(arquivo) {
        const nome = (0, path_1.basename)(arquivo);
        if (nome !== arquivo || !EXTENSOES.has((0, path_1.extname)(nome).slice(1).toLowerCase())) {
            throw new common_1.BadRequestException('Arquivo de música inválido.');
        }
        const caminho = (0, path_1.resolve)((0, path_1.join)(this.pasta, nome));
        if (!caminho.startsWith(this.pasta + path_1.sep)) {
            throw new common_1.BadRequestException('Arquivo de música inválido.');
        }
        return caminho;
    }
    async escolherDaBiblioteca(projectId, input) {
        const p = await this.projeto(projectId);
        const caminho = this.caminhoDaBiblioteca(input.arquivo);
        let dados;
        try {
            dados = await fs_1.promises.readFile(caminho);
        }
        catch {
            throw new common_1.NotFoundException('Essa música não está mais na biblioteca.');
        }
        const ext = (0, path_1.extname)(input.arquivo).slice(1).toLowerCase();
        const indice = await this.lerIndice();
        const meta = indice.find((i) => i.arquivo === input.arquivo);
        await this.salvar(projectId, p.musicaPath, dados, ext, {
            nome: meta?.nome?.trim() || nomeBonito(input.arquivo),
            artista: meta?.artista?.trim() || '',
            origem: meta?.licenca?.trim() || 'Biblioteca local',
            credito: meta?.credito?.trim() ||
                [meta?.nome?.trim() || nomeBonito(input.arquivo), meta?.artista?.trim(), meta?.licenca?.trim()]
                    .filter(Boolean)
                    .join(' — '),
        });
        return this.response(projectId);
    }
    async configurar(projectId, input) {
        await this.projeto(projectId);
        await this.prisma.project.update({
            where: { id: projectId },
            data: {
                ...(input.volume !== undefined ? { musicaVolume: input.volume } : {}),
                ...(input.ducking !== undefined ? { musicaDucking: input.ducking } : {}),
                ...(input.credito !== undefined ? { musicaCredito: input.credito } : {}),
            },
        });
        return this.response(projectId);
    }
    async remover(projectId) {
        const p = await this.projeto(projectId);
        if (p.musicaPath)
            await this.storage.remove(p.musicaPath).catch(() => undefined);
        await this.prisma.project.update({
            where: { id: projectId },
            data: {
                musicaPath: null,
                musicaNome: '',
                musicaArtista: '',
                musicaOrigem: '',
                musicaCredito: '',
            },
        });
    }
    async audio(projectId) {
        const p = await this.projeto(projectId);
        if (!p.musicaPath)
            throw new common_1.NotFoundException('Nenhuma música escolhida.');
        return {
            data: await this.storage.get(p.musicaPath),
            mime: shared_1.MUSICA_EXT_PARA_MIME[(0, files_1.extDaChave)(p.musicaPath)] ?? 'audio/mpeg',
            nome: p.musicaNome || 'musica',
        };
    }
    async audioDaBiblioteca(arquivo) {
        const caminho = this.caminhoDaBiblioteca(arquivo);
        let data;
        try {
            data = await fs_1.promises.readFile(caminho);
        }
        catch {
            throw new common_1.NotFoundException('Essa música não está mais na biblioteca.');
        }
        return {
            data,
            mime: shared_1.MUSICA_EXT_PARA_MIME[(0, path_1.extname)(arquivo).slice(1).toLowerCase()] ?? 'audio/mpeg',
        };
    }
};
exports.MusicService = MusicService;
exports.MusicService = MusicService = MusicService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(3, (0, common_1.Inject)(storage_service_1.STORAGE_DRIVER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        projects_service_1.ProjectsService,
        config_1.ConfigService, Object])
], MusicService);
