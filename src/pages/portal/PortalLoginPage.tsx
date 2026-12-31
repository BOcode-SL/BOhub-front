import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { consumePortalLink, getPortalLink, requestPortalLink } from '@/lib/portal';
import { toastError } from '@/lib/toast';
import { PortalShell } from '@/pages/portal/PortalShell';

/** /portal/entrar: pide un enlace nuevo. */
export function PortalLoginPage() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
            setError('Escribe un email válido.');
            return;
        }
        setError('');
        setBusy(true);
        try {
            await requestPortalLink(email.trim());
            setSent(true);
        } catch (err) {
            toastError(err);
        } finally {
            setBusy(false);
        }
    }

    return (
        <PortalShell title="Área de cliente">
            {sent ? (
                <p className="text-sm text-muted-foreground" role="status">
                    Si ese email tiene acceso, te acabamos de enviar un enlace para entrar. Caduca en 15 minutos. Si no lo ves, mira en spam.
                </p>
            ) : (
                <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-5 text-left">
                    <FormField id="portal-email" label="Tu email" error={error} description="Te enviamos un enlace. Sin contraseñas.">
                        <Input
                            id="portal-email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            aria-invalid={!!error}
                        />
                    </FormField>
                    <Button type="submit" className="h-12 w-full" disabled={busy}>
                        {busy ? 'Enviando…' : 'Enviarme el enlace'}
                    </Button>
                </form>
            )}
        </PortalShell>
    );
}

/** /portal/entrar/:token: el enlace solo se gasta al pulsar el botón. */
export function PortalLinkPage() {
    const { token = '' } = useParams();
    const navigate = useNavigate();
    const [name, setName] = useState<string | null>(null);
    const [invalid, setInvalid] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getPortalLink(token)
            .then((data) => !cancelled && setName(data.name))
            .catch(() => !cancelled && setInvalid(true));
        return () => {
            cancelled = true;
        };
    }, [token]);

    async function enter() {
        setBusy(true);
        try {
            await consumePortalLink(token);
            navigate('/portal', { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.status === 404) setInvalid(true);
            else toastError(err);
            setBusy(false);
        }
    }

    return (
        <PortalShell title="Área de cliente">
            {invalid ? (
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">Este enlace ya se ha usado o ha caducado.</p>
                    <Button nativeButton={false} className="h-12 w-full" render={<Link to="/portal/entrar" />}>
                        Pedir uno nuevo
                    </Button>
                </div>
            ) : name === null ? (
                <p className="text-sm text-muted-foreground">Comprobando enlace…</p>
            ) : (
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">Hola {name}.</p>
                    <Button type="button" className="h-12 w-full" disabled={busy} onClick={() => void enter()}>
                        {busy ? 'Entrando…' : 'Entrar'}
                    </Button>
                </div>
            )}
        </PortalShell>
    );
}
