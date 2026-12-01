import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export const metadata = { title: 'Nova senha — YouStudio' };

export default function RedefinirSenhaPage() {
  return (
    <Suspense>
      <AuthForm modo="redefinir" />
    </Suspense>
  );
}
