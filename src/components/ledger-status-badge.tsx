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

/** «Recurrente» si viene de una recurrente, más el estado de la programación. */
export function ScheduledBadge({ row }: { row: object }) {
    return (
        <>
            {(row as Partial<Payment>).recurring ? (
                <Badge variant="outline" className="border-transparent bg-violet-500/20 font-normal text-violet-300">
                    Recurrente
                </Badge>
            ) : null}
            <ScheduleState row={row} />
        </>
    );
}

/** Borrador con fecha = programado; en rojo si el último intento falló. */
function ScheduleState({ row }: { row: object }) {
    const { status, invoiceDate, autoEmit, autoEmitError, expectedDate } = row as Partial<Payment>;
    if (status === 'draft' && expectedDate) {
        return (
            <Badge variant="outline" className="border-transparent bg-muted font-normal text-muted-foreground">
                Prevista {expectedDate.slice(8, 10)}/{expectedDate.slice(5, 7)}
            </Badge>
        );
    }
    if (status === 'pending' && autoEmitError) {
        return (
            <Badge variant="outline" className="border-transparent bg-destructive/15 font-normal text-destructive" title={autoEmitError}>
                Sin enviar
            </Badge>
        );
    }
    if (status !== 'draft' || !invoiceDate || autoEmit === false) return null;
    return (
        <Badge
            variant="outline"
            className={cn('border-transparent font-normal', autoEmitError ? 'bg-destructive/15 text-destructive' : 'bg-sky-500/20 text-sky-300')}
            title={autoEmitError ?? undefined}
        >
            {autoEmitError ? 'Error' : `Programada ${invoiceDate.slice(8, 10)}/${invoiceDate.slice(5, 7)}`}
        </Badge>
    );
}
