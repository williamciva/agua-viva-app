import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Droplets, KeyRound, Mail, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from './auth-context';

type AuthMode = 'login' | 'signup' | 'reset';

const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.'),
});

const signUpSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Informe seu nome completo.'),
    email: z.string().trim().email('Informe um e-mail válido.'),
    password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.'),
    confirmPassword: z.string().min(6, 'Confirme sua senha.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'As senhas não conferem.',
    path: ['confirmPassword'],
  });

const resetSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type SignUpFormValues = z.infer<typeof signUpSchema>;
type ResetFormValues = z.infer<typeof resetSchema>;

export function LoginPage() {
  const { isConfigured, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword } =
    useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const signUpForm = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  });

  const resetForm = useForm<ResetFormValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  });

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao iniciar login com Google.');
      setSubmitting(false);
    }
  };

  const handleEmailLogin = loginForm.handleSubmit(async (values) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithEmail(values.email, values.password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setSubmitting(false);
    }
  });

  const handleSignUp = signUpForm.handleSubmit(async (values) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const result = await signUpWithEmail(values.displayName, values.email, values.password);
      if (result.needsEmailConfirmation) {
        setInfoMsg(
          'Cadastro criado! Verifique seu e-mail para confirmar a conta. Após a confirmação, um administrador precisará ativar seu acesso.',
        );
        signUpForm.reset();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir o cadastro.');
    } finally {
      setSubmitting(false);
    }
  });

  const handleResetPassword = resetForm.handleSubmit(async (values) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await resetPassword(values.email);
      setInfoMsg(
        'Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.',
      );
      resetForm.reset();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível enviar o e-mail.');
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-8">
      <div className="absolute top-4 right-4">
        <ThemeToggle variant="segmented" />
      </div>
      <div className="w-full max-w-md space-y-5 pt-10 sm:pt-0">
        <div className="flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <Droplets className="size-8" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-xl font-bold tracking-tight text-foreground">
            Água Viva Campo Novo
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gestão comunitária de consumo, rateio e contabilidade
          </p>
        </div>

        {!isConfigured && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">Supabase ainda não configurado</p>
              <p className="mt-1 text-xs leading-relaxed">
                Copie <code className="rounded bg-amber-100 px-1">.env.example</code> para{' '}
                <code className="rounded bg-amber-100 px-1">.env.local</code> e informe{' '}
                <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_URL</code> e{' '}
                <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>
              {mode === 'login' && 'Acessar conta'}
              {mode === 'signup' && 'Criar conta'}
              {mode === 'reset' && 'Recuperar senha'}
            </CardTitle>
            <CardDescription>
              {mode === 'login' && 'Entre com sua conta Google ou e-mail e senha.'}
              {mode === 'signup' &&
                'Novas contas ficam pendentes até aprovação de um administrador.'}
              {mode === 'reset' && 'Informe seu e-mail para receber o link de redefinição.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{infoMsg}</span>
              </div>
            )}

            {mode !== 'reset' && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={!isConfigured || submitting}
                  onClick={handleGoogleLogin}
                >
                  <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Continuar com Google
                </Button>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">ou com e-mail</span>
                  </div>
                </div>
              </>
            )}

            {mode === 'login' && (
              <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="login-email" required>
                    E-mail
                  </Label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="voce@exemplo.com"
                    disabled={!isConfigured || submitting}
                    {...loginForm.register('email')}
                  />
                  {loginForm.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password" required>
                      Senha
                    </Label>
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                  <Input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    disabled={!isConfigured || submitting}
                    {...loginForm.register('password')}
                  />
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-destructive">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={!isConfigured || submitting}>
                  <Mail className="size-4" aria-hidden="true" />
                  {submitting ? 'Entrando...' : 'Entrar'}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  Ainda não tem conta?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-medium text-primary hover:underline cursor-pointer"
                  >
                    Cadastre-se
                  </button>
                </p>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignUp} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-name" required>
                    Nome completo
                  </Label>
                  <Input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Seu nome"
                    disabled={!isConfigured || submitting}
                    {...signUpForm.register('displayName')}
                  />
                  {signUpForm.formState.errors.displayName && (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.displayName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-email" required>
                    E-mail
                  </Label>
                  <Input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    placeholder="voce@exemplo.com"
                    disabled={!isConfigured || submitting}
                    {...signUpForm.register('email')}
                  />
                  {signUpForm.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-password" required>
                    Senha
                  </Label>
                  <Input
                    id="signup-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Mínimo 6 caracteres"
                    disabled={!isConfigured || submitting}
                    {...signUpForm.register('password')}
                  />
                  {signUpForm.formState.errors.password && (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-confirm" required>
                    Confirmar senha
                  </Label>
                  <Input
                    id="signup-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repita a senha"
                    disabled={!isConfigured || submitting}
                    {...signUpForm.register('confirmPassword')}
                  />
                  {signUpForm.formState.errors.confirmPassword && (
                    <p className="text-xs text-destructive">
                      {signUpForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={!isConfigured || submitting}>
                  <UserPlus className="size-4" aria-hidden="true" />
                  {submitting ? 'Criando conta...' : 'Criar conta'}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  Já possui conta?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-medium text-primary hover:underline cursor-pointer"
                  >
                    Voltar ao login
                  </button>
                </p>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="reset-email" required>
                    E-mail
                  </Label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    placeholder="voce@exemplo.com"
                    disabled={!isConfigured || submitting}
                    {...resetForm.register('email')}
                  />
                  {resetForm.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {resetForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={!isConfigured || submitting}>
                  <KeyRound className="size-4" aria-hidden="true" />
                  {submitting ? 'Enviando...' : 'Enviar link de recuperação'}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-medium text-primary hover:underline cursor-pointer"
                  >
                    Voltar ao login
                  </button>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
