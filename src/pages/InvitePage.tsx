import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/auth/AuthContext';
import { ApiError, flattenFieldErrors } from '@/lib/api';
import { toastError } from '@/lib/toast';
import { acceptInvite, getInvite, homePathForRole } from '@/lib/users';

const inputClass =
    'h-12 w-full rounded-md border border-border bg-background/50 px-3 text-foreground outline-none transition-all duration-300 focus:border-primary focus:ring-2 focus:ring-primary/20 aria-invalid:border-destructive aria-invalid:ring-destructive/20';

/** Público: el invitado elige su contraseña con el enlace que le pasó un admin. */
export function InvitePage() {
    const { token = '' } = useParams();
    const navigate = useNavigate();
    const { refreshMe, logout } = useAuth();
    const passwordId = useId();
    const confirmId = useId();

    const [invitee, setInvitee] = useState<{ name: string; email: string } | null>(null);
    const [invalid, setInvalid] = useState(false);
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const ctrl = new AbortController();
        // Si ya hay una sesión abierta en este navegador (p. ej. la del admin), se cierra: la cuenta nueva va por separado.
        void logout().catch(() => undefined);
        getInvite(token)
            .then((data) => !ctrl.signal.aborted && setInvitee(data))
            .catch(() => !ctrl.signal.aborted && setInvalid(true));
        return () => ctrl.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        const local: Record<string, string> = {};
        if (password.length < 8) local.password = 'Mínimo 8 caracteres.';
        if (password !== confirm) local.password_confirmation = 'Las contraseñas no coinciden.';
        if (Object.keys(local).length > 0) {
            setFieldErrors(local);
            return;
        }
        setFieldErrors({});
        setSubmitting(true);
        try {
            const { role } = await acceptInvite(token, password, confirm);
            await refreshMe();
            navigate(homePathForRole(role), { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.status === 404) {
                setInvalid(true);
            } else if (err instanceof ApiError && err.fieldErrors) {
                setFieldErrors(flattenFieldErrors(err.fieldErrors));
            } else {
                toastError(err, 'No se pudo guardar la contraseña.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-background p-4">
            <section className="w-full max-w-md rounded-xl border border-primary/10 bg-card p-6 shadow-2xl sm:p-8">
                <header className="mb-6 space-y-3 text-center">
                    <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary">
                        <Zap className="size-8 text-primary-foreground" strokeWidth={2.5} />
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight text-primary">Bienvenido a BOhub</h1>
                </header>

                {invalid ? (
                    <p className="text-center text-sm text-muted-foreground">
                        Esta invitación no es válida o ha caducado. Pide un enlace nuevo a quien te invitó.
                    </p>
                ) : !invitee ? (
                    <p className="text-center text-sm text-muted-foreground">Comprobando invitación…</p>
                ) : (
                    <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-5">
                        <p className="text-center text-sm text-muted-foreground">
                            Hola {invitee.name}. Elige una contraseña para entrar con <strong>{invitee.email}</strong>.
                        </p>
                        <FormField id={passwordId} label="Contraseña" error={fieldErrors.password} description="Mínimo 8 caracteres.">
                            <input
                                id={passwordId}
                                type="password"
                                autoComplete="new-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className={inputClass}
                                aria-invalid={!!fieldErrors.password}
                            />
                        </FormField>
                        <FormField id={confirmId} label="Repite la contraseña" error={fieldErrors.password_confirmation}>
                            <input
                                id={confirmId}
                                type="password"
                                autoComplete="new-password"
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                className={inputClass}
                                aria-invalid={!!fieldErrors.password_confirmation}
                            />
                        </FormField>
                        <Button type="submit" className="h-12 w-full" disabled={submitting}>
                            {submitting ? 'Guardando…' : 'Crear contraseña y entrar'}
                        </Button>
                    </form>
                )}
            </section>
        </main>
    );
}
