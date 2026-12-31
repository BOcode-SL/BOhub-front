import { Repeat } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { LEDGER_STATUS_BADGE_CLASS, LEDGER_STATUS_LABELS, type LedgerStatus, type Payment } from '@/lib/billing';
import { cn } from '@/lib/utils';

export function LedgerStatusBadge({ status }: { status: LedgerStatus }) {
    return (
        <Badge variant="outline" className={cn('w-fit font-normal', LEDGER_STATUS_BADGE_CLASS[status])}>
            {LEDGER_STATUS_LABELS[status]}
        </Badge>
    );
}

/** Un solo badge de estado; «Programada» (se envía sola) y los fallos sustituyen al estado. */
export function PaymentStatusBadge({ row }: { row: object }) {
    const { status, invoiceDate, autoEmit, autoEmitError } = row as Payment;
    const scheduled = status === 'draft' && Boolean(invoiceDate) && autoEmit !== false;
    const failed = Boolean(autoEmitError) && (scheduled || status === 'pending');
    if (!failed && !scheduled) return <LedgerStatusBadge status={status} />;
    return (
        <Badge
            variant="outline"
            className={cn('w-fit border-transparent font-normal', failed ? 'bg-destructive/15 text-destructive' : 'bg-sky-500/20 text-sky-300')}
            title={autoEmitError ?? undefined}
        >
            {failed ? (status === 'pending' ? 'Sin enviar' : 'Error') : 'Programada'}
        </Badge>
    );
}

/** Marca discreta junto al concepto de lo que crea una factura recurrente. */
export function RecurringMark({ row }: { row: object }) {
    if (!(row as Partial<Payment>).recurring) return null;
    return (
        <span title="Factura recurrente" className="mr-1.5 inline-flex align-[-2px] text-violet-300">
            <Repeat className="size-3.5" aria-hidden />
            <span className="sr-only">Recurrente</span>
        </span>
    );
}

/** Fecha prevista (atenuada) de un borrador de recurrente que aún no tiene fecha de factura. */
export function ExpectedDate({ row }: { row: object }) {
    const { status, expectedDate } = row as Partial<Payment>;
    if (status !== 'draft' || !expectedDate) return null;
    return (
        <span className="italic opacity-60" title="Fecha prevista: se emite a mano">
            {expectedDate}
        </span>
    );
}
