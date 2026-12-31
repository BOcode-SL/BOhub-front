import { CircleCheck, Circle, CircleDot, Download } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { downloadPortalPdf, type PortalData, type PortalInvoice, type PortalProject } from '@/lib/portal';
import { PROJECT_STATUS_LABELS } from '@/lib/projects';
import { toastError } from '@/lib/toast';

const money = (v: string) => Number(v).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const day = (v: string) => new Date(v).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

const INVOICE_STATUS: Record<PortalInvoice['status'], string> = {
    pending: 'Pendiente',
    partially_paid: 'Pago parcial',
    paid: 'Pagada',
};

function ProjectCard({ project }: { project: PortalProject }) {
    const done = project.phases.filter((p) => p.status === 'done').length;

    return (
        <Card className="gap-3 py-4">
            <CardHeader className="px-4">
                <CardTitle>{project.name}</CardTitle>
                <CardDescription>
                    {project.phases.length > 0
                        ? `${done} de ${project.phases.length} fases completadas`
                        : (PROJECT_STATUS_LABELS[project.status as keyof typeof PROJECT_STATUS_LABELS] ?? '')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-4">
                {project.phases.length > 0 && (
                    <ul className="space-y-2">
                        {project.phases.map((phase) => (
                            <li key={phase.id} className="flex items-center gap-2 text-sm">
                                {phase.status === 'done' ? (
                                    <CircleCheck className="size-4 shrink-0 text-primary" aria-label="Completada" />
                                ) : phase.status === 'in_progress' ? (
                                    <CircleDot className="size-4 shrink-0 text-sky-400" aria-label="En curso" />
                                ) : (
                                    <Circle className="size-4 shrink-0 text-muted-foreground" aria-label="Pendiente" />
                                )}
                                <span className={phase.status === 'pending' ? 'text-muted-foreground' : ''}>{phase.name}</span>
                                <span className="ml-auto text-xs text-muted-foreground">
                                    {phase.doneOn ? day(phase.doneOn) : phase.status === 'in_progress' ? 'En curso' : ''}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                {project.message && (
                    <div className="rounded-md border p-3 text-sm">
                        <p className="whitespace-pre-line">{project.message}</p>
                        {project.messageAt && <p className="mt-1 text-xs text-muted-foreground">{day(project.messageAt)}</p>}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

/** Lo que ve el cliente. `preview` = lo mira el equipo: sin descargas. */
export function PortalView({ data, preview = false }: { data: PortalData; preview?: boolean }) {
    const { billing, contracts } = data;
    const download = (kind: 'invoices' | 'contracts', id: number, name: string) =>
        void downloadPortalPdf(kind, id, name).catch((err) => toastError(err));

    return (
        <div className="grid gap-8">
            <section className="grid gap-3">
                <h2 className="text-lg font-semibold">Tus proyectos</h2>
                {data.projects.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay proyectos.</p>}
                <div className="grid items-start gap-4 md:grid-cols-2">
                    {data.projects.map((p) => (
                        <ProjectCard key={p.id} project={p} />
                    ))}
                </div>
            </section>

            {billing && (
                <section className="grid gap-3">
                    <h2 className="text-lg font-semibold">Facturas y pagos</h2>
                    <Card className="gap-3 py-4">
                        <CardHeader className="px-4">
                            <CardDescription>Pendiente de pago</CardDescription>
                            <CardTitle className="text-2xl">{money(billing.pendingTotal)}</CardTitle>
                        </CardHeader>
                        {Number(billing.pendingTotal) > 0 && billing.bank.iban && (
                            <CardContent className="px-4 text-sm text-muted-foreground">
                                Transferencia a <span className="font-mono text-foreground">{billing.bank.iban}</span>
                                {billing.bank.name ? ` (${billing.bank.name})` : ''}, indicando el número de factura como concepto.
                            </CardContent>
                        )}
                    </Card>

                    {billing.invoices.length === 0 && <p className="text-sm text-muted-foreground">No hay facturas.</p>}
                    <ul className="divide-y rounded-md border empty:hidden">
                        {billing.invoices.map((inv) => (
                            <li key={inv.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium">{inv.number ?? 'Factura'}</p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {[inv.date && day(inv.date), inv.concept, inv.project].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="font-medium">{money(inv.total)}</p>
                                    {inv.status === 'partially_paid' && (
                                        <p className="text-xs text-muted-foreground">Quedan {money(inv.remaining)}</p>
                                    )}
                                </div>
                                <Badge variant={inv.status === 'paid' ? 'secondary' : 'outline'}>{INVOICE_STATUS[inv.status]}</Badge>
                                {inv.hasPdf && !preview && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="icon-sm"
                                        onClick={() => download('invoices', inv.id, `Factura_${inv.number ?? inv.id}.pdf`)}
                                    >
                                        <Download />
                                        <span className="sr-only">Descargar factura {inv.number}</span>
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>

                    {billing.upcoming.length > 0 && (
                        <>
                            <h3 className="font-medium">Próximos cobros</h3>
                            <p className="text-xs text-muted-foreground">Previstos: la fecha y el importe pueden cambiar.</p>
                            <ul className="divide-y rounded-md border">
                                {billing.upcoming.map((u, i) => (
                                    <li key={i} className="flex items-center gap-3 p-3 text-sm">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate">{u.concept ?? u.project}</p>
                                            <p className="text-xs text-muted-foreground">{day(u.date)}</p>
                                        </div>
                                        <p className="font-medium">{money(u.total)}</p>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}

                    <p className="text-xs text-muted-foreground">
                        Datos de facturación: {[billing.fiscal.name, billing.fiscal.taxId, billing.fiscal.address].filter(Boolean).join(' · ')}
                    </p>
                </section>
            )}

            {contracts && contracts.length > 0 && (
                <section className="grid gap-3">
                    <h2 className="text-lg font-semibold">Contratos</h2>
                    <ul className="divide-y rounded-md border">
                        {contracts.map((c) => (
                            <li key={c.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{c.title}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {c.signed
                                            ? `Firmado${c.signedAt ? ` el ${day(c.signedAt)}` : ''}`
                                            : 'Pendiente de firma: revisa el correo que te enviamos.'}
                                    </p>
                                </div>
                                {c.signed && !preview && (
                                    <Button type="button" variant="outline" size="icon-sm" onClick={() => download('contracts', c.id, `${c.title}.pdf`)}>
                                        <Download />
                                        <span className="sr-only">Descargar {c.title}</span>
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}
