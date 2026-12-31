import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { deletePayment, emitPayment, formatMoney, isPaymentWithoutInvoice, updatePayment, type Payment } from '@/lib/billing';
import { toastError, toastSuccess } from '@/lib/toast';

const ACTIONS = {
    emit: {
        label: 'Emitir',
        help: 'Se numeran por orden de fecha y salen con fecha de hoy. No se envían al cliente y no podrán volver a borrador.',
        allowed: (p: Payment) => p.status === 'draft' && !isPaymentWithoutInvoice(p),
        run: (p: Payment) => emitPayment(p.id),
    },
    paid: {
        label: 'Marcar pagadas',
        help: 'Pasan a Pagado. Las facturas cobradas quedan bloqueadas.',
        allowed: (p: Payment) => p.status === 'pending' || p.status === 'partially_paid',
        run: (p: Payment) => updatePayment(p.id, { status: 'paid' }),
    },
    delete: {
        label: 'Eliminar',
        help: 'Se eliminan los ingresos seleccionados.',
        allowed: (p: Payment) => p.status === 'draft' || isPaymentWithoutInvoice(p),
        run: (p: Payment) => deletePayment(p.id),
    },
};

type Action = keyof typeof ACTIONS;

/** Acciones en lote sobre los ingresos marcados. Cada botón solo actúa sobre los que lo admiten. */
export function PaymentBulkBar({ selected, onDone }: { selected: Payment[]; onDone: () => void }) {
    const [action, setAction] = useState<Action | null>(null);
    const [busy, setBusy] = useState(false);

    if (selected.length === 0) return null;

    const targets = action ? selected.filter(ACTIONS[action].allowed) : [];
    const total = targets.reduce((sum, p) => sum + Number(p.totalAmount), 0);

    async function confirm() {
        if (!action) return;
        setBusy(true);
        // De una en una y en orden: la numeración es correlativa.
        const ordered = [...targets].sort(
            (a, b) => (a.invoiceDate ?? '9999').localeCompare(b.invoiceDate ?? '9999') || a.id - b.id,
        );
        let ok = 0;
        const failed: string[] = [];
        for (const payment of ordered) {
            try {
                await ACTIONS[action].run(payment);
                ok++;
            } catch (err) {
                const reason = err instanceof Error ? err.message : 'error';
                failed.push(`${payment.concept?.trim() || `#${payment.id}`}: ${reason}`);
            }
        }
        if (ok > 0) toastSuccess(`${ACTIONS[action].label}: ${ok} de ${ordered.length}`);
        if (failed.length > 0) toastError(new Error(failed.join(' · ')));
        setBusy(false);
        setAction(null);
        onDone();
    }

    return (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{selected.length} seleccionados</span>
            {(Object.keys(ACTIONS) as Action[]).map((key) => {
                const count = selected.filter(ACTIONS[key].allowed).length;
                return (
                    <Button
                        key={key}
                        type="button"
                        size="sm"
                        variant={key === 'delete' ? 'destructive' : 'outline'}
                        disabled={count === 0}
                        onClick={() => setAction(key)}
                    >
                        {ACTIONS[key].label} ({count})
                    </Button>
                );
            })}

            <Dialog open={action !== null} onOpenChange={(o) => !o && !busy && setAction(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {action ? `${ACTIONS[action].label}: ${targets.length} (${formatMoney(total)})` : ''}
                        </DialogTitle>
                        <DialogDescription>{action ? ACTIONS[action].help : ''}</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={() => setAction(null)}>
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant={action === 'delete' ? 'destructive' : 'default'}
                            disabled={busy}
                            onClick={() => void confirm()}
                        >
                            {busy ? 'Procesando…' : 'Confirmar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
