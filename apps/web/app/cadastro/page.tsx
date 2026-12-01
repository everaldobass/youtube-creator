import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export const metadata = { title: 'Criar conta — YouStudio' };

export default function CadastroPage() {
  return (
    <Suspense>
      <AuthForm modo="cadastro" />
    </Suspense>
  );
}
