import type { ReactNode } from 'react';

/** Tarjeta centrada para las pantallas de acceso del portal. */
export function PortalShell({ title, children }: { title: string; children: ReactNode }) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-background p-4">
            <section className="w-full max-w-md rounded-xl border border-primary/10 bg-card p-6 text-center shadow-2xl sm:p-8">
                <img src="https://bocode.es/logo/logoTextTransparentYellow.png" alt="BOcode" className="mx-auto mb-4 h-20 w-auto" />
                <h1 className="mb-6 text-2xl font-bold tracking-tight text-primary">{title}</h1>
                {children}
            </section>
        </main>
    );
}
