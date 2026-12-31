import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { getPortalData, getPortalPreview, portalLogout, type PortalData } from '@/lib/portal';
import { toastError } from '@/lib/toast';
import { PortalView } from '@/pages/portal/PortalView';

/** /portal (cliente). */
export function PortalPage() {
    const navigate = useNavigate();
    const [data, setData] = useState<PortalData | null>(null);

    useEffect(() => {
        let cancelled = false;
        getPortalData()
            .then((d) => !cancelled && setData(d))
            .catch((err) => {
                if (cancelled) return;
                if (err instanceof ApiError && err.status === 401) navigate('/portal/entrar', { replace: true });
                else toastError(err);
            });
        return () => {
            cancelled = true;
        };
    }, [navigate]);

    async function exit() {
        try {
            await portalLogout();
            navigate('/portal/entrar', { replace: true });
        } catch (err) {
            toastError(err);
        }
    }

    return (
        <main className="mx-auto min-h-screen w-full max-w-4xl p-4 sm:p-6">
            {!data ? (
                <Skeleton className="h-64 w-full" />
            ) : (
                <>
                    <header className="mb-6 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h1 className="truncate text-2xl font-bold text-primary">{data.clientName}</h1>
                            <p className="text-sm text-muted-foreground">Área de cliente de BOcode</p>
                        </div>
                        <Button type="button" variant="outline" onClick={() => void exit()}>
                            <LogOut /> Salir
                        </Button>
                    </header>
                    <PortalView data={data} />
                </>
            )}
        </main>
    );
}

/** /dashboard/clients/:id/portal (admin): el portal tal como lo vería el cliente. */
export function PortalPreviewPage() {
    const { id } = useParams();
    const [data, setData] = useState<PortalData | null>(null);

    useEffect(() => {
        getPortalPreview(Number(id)).then(setData).catch((err) => toastError(err));
    }, [id]);

    return (
        <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
            {!data ? (
                <Skeleton className="h-64 w-full" />
            ) : (
                <>
                    <p className="mb-4 rounded-md border border-primary/40 p-3 text-sm">
                        Vista previa de <strong>{data.clientName}</strong>: así lo ve un contacto con acceso a facturación.
                    </p>
                    <PortalView data={data} preview />
                </>
            )}
        </div>
    );
}
