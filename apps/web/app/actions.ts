'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { NOME_COOKIE_SESSAO } from '@yt/shared';
import { API_URL, api } from '@/lib/api';

/** Cria um rascunho com os valores padrão e abre a etapa 1. */
/** Encerra a sessão na API (invalida o token) e apaga o cookie do navegador. */
export async function logout() {
  const jar = await cookies();
  const token = jar.get(NOME_COOKIE_SESSAO)?.value;
  if (token) {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: `${NOME_COOKIE_SESSAO}=${token}` },
    }).catch(() => undefined);
  }
  jar.delete(NOME_COOKIE_SESSAO);
  redirect('/login');
}

export async function createDraftProject() {
  const project = await api.createProject();
  redirect(`/projetos/${project.id}/definicoes`);
}

export async function duplicateProject(formData: FormData) {
  await api.duplicateProject(String(formData.get('id')));
  revalidatePath('/');
}

export async function deleteProject(formData: FormData) {
  await api.deleteProject(String(formData.get('id')));
  revalidatePath('/');
}
