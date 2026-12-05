import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export const metadata = { title: 'Entrar — YouStudio' };

export default function LoginPage() {
  return (
    <Suspense>
      <AuthForm modo="login" />
    </Suspense>
  );
}
