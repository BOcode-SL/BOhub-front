import type { ReactNode } from 'react';
import { Zap } from 'lucide-react';

/** Tarjeta centrada para las pantallas de acceso del portal. */
export function PortalShell({ title, children }: { title: string; children: ReactNode }) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-background p-4">
            <section className="w-full max-w-md rounded-xl border border-primary/10 bg-card p-6 text-center shadow-2xl sm:p-8">
                <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-2xl bg-primary">
                    <Zap className="size-8 text-primary-foreground" strokeWidth={2.5} />
                </div>
                <h1 className="mb-6 text-2xl font-bold tracking-tight text-primary">{title}</h1>
                {children}
            </section>
        </main>
    );
}
