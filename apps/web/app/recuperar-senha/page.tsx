import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export const metadata = { title: 'Recuperar senha — YouStudio' };

export default function RecuperarSenhaPage() {
  return (
    <Suspense>
      <AuthForm modo="recuperar" />
    </Suspense>
  );
}
