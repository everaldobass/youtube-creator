import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { notFound } from 'next/navigation';
import {
  NOME_COOKIE_SESSAO,
  type AiSettingsDto,
  type PlaylistDto,
  type ProjectDto,
  type UserDto,
  type UsuariosListaDto,
} from '@yt/shared';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/** Encaminha a sessão do navegador nas chamadas feitas pelo servidor do Next. */
async function cookieDaSessao(): Promise<string | null> {
  try {
    const jar = await cookies();
    return jar.get(NOME_COOKIE_SESSAO)?.value ?? null;
  } catch {
    return null;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await cookieDaSessao();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Cookie: `${NOME_COOKIE_SESSAO}=${token}` } : {}),
      ...init?.headers,
    },
  });
  // 404 da API = recurso inexistente (renderiza a página 404 do Next).
  if (res.status === 404) notFound();
  // Sem sessão (ou expirada), manda para o login preservando o destino.
  if (res.status === 401) redirect('/login');
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  /** Usuário logado, ou null (usado no layout, sem redirecionar). */
  async meOuNull(): Promise<UserDto | null> {
    const token = await cookieDaSessao();
    if (!token) return null;
    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        cache: 'no-store',
        headers: { Cookie: `${NOME_COOKIE_SESSAO}=${token}` },
      });
      if (!res.ok) return null;
      return (await res.json()) as UserDto;
    } catch {
      return null;
    }
  },
  listProjects: () => request<ProjectDto[]>('/projects'),
  getProject: (id: string) => request<ProjectDto>(`/projects/${id}`),
  createProject: (body: Partial<ProjectDto> = {}) =>
    request<ProjectDto>('/projects', { method: 'POST', body: JSON.stringify(body) }),
  duplicateProject: (id: string) => request<ProjectDto>(`/projects/${id}/duplicate`, { method: 'POST' }),
  deleteProject: (id: string) => request<void>(`/projects/${id}`, { method: 'DELETE' }),
  aiSettings: () => request<AiSettingsDto>('/settings/ai'),
  listUsers: () => request<UsuariosListaDto>('/usuarios'),
  listPlaylists: () => request<PlaylistDto[]>('/playlists'),
};

import type {
  DescriptionResponse,
  EditorialResponse,
  ExportResponse,
  ImagesResponse,
  MusicResponse,
  NarrationResponse,
  ScenesResponse,
  TagsResponse,
  ThumbnailsResponse,
  TitleDto,
  VisualAssetsResponse,
} from '@yt/shared';

export const apiServer = {
  listTitles: (id: string) => request<TitleDto[]>(`/projects/${id}/titles`),
  listScenes: (id: string) => request<ScenesResponse>(`/projects/${id}/scenes`),
  editorial: (id: string) => request<EditorialResponse>(`/projects/${id}/editorial`),
  narration: (id: string) => request<NarrationResponse>(`/projects/${id}/narration`),
  images: (id: string) => request<ImagesResponse>(`/projects/${id}/images`),
  visual: (id: string) => request<VisualAssetsResponse>(`/projects/${id}/visual`),
  tags: (id: string) => request<TagsResponse>(`/projects/${id}/tags`),
  thumbnails: (id: string) => request<ThumbnailsResponse>(`/projects/${id}/thumbnails`),
  description: (id: string) => request<DescriptionResponse>(`/projects/${id}/description`),
  exportStatus: (id: string) => request<ExportResponse>(`/projects/${id}/export`),
  music: (id: string) => request<MusicResponse>(`/projects/${id}/music`),
};
