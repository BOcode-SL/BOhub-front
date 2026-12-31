import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MoreHorizontal, Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import { AppSelect } from '@/components/app-select';
import { EntitySelect } from '@/components/entity-select';
import { FormField } from '@/components/form-field';
import { ListPageShell } from '@/components/list-page-shell';
import { FormPanel, FormPanelDescription, FormPanelFooter, FormPanelHeader, FormPanelTitle } from '@/components/responsive-form-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { ApiError, flattenFieldErrors } from '@/lib/api';
import {
    PAYMENT_METHODS,
    deleteRecurringInvoice,
    emptyPaymentLine,
    formatMoney,
    getPayment,
    listRecurringInvoices,
    saveRecurringInvoice,
    type InvoiceMode,
    type PaymentLine,
    type RecurringInvoice,
    type RecurringInvoiceInput,
} from '@/lib/billing';
import { listProjectOptions } from '@/lib/projects';
import { toastError, toastSuccess } from '@/lib/toast';
import { BillingTabs } from '@/pages/billing/BillingTabs';

const INTERVALS = [
    { label: 'Mensual', value: '1' },
    { label: 'Trimestral', value: '3' },
    { label: 'Anual', value: '12' },
];

/** YYYY-MM-DD local */
const today = () => new Date().toLocaleDateString('sv-SE');
/** Desde un ingreso ya hecho este mes, la primera recurrente es la del mes que viene. */
function nextMonth(): string {
    const d = new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), last)).toLocaleDateString('sv-SE');
}
const formatDate = (v: string) => v.split('-').reverse().join('/');

type Form = RecurringInvoiceInput & { lines: PaymentLine[] };

const emptyForm = (): Form => ({
    ivaRate: '21',
    irpfRate: '0',
    invoiceMode: 'legal',
    paymentMethod: 'Transferencia Bancaria',
    intervalMonths: 1,
    startDate: today(),
    review: false,
    notes: '',
    lines: [emptyPaymentLine()],
});

export function RecurringInvoicesPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const from = searchParams.get('from');
    const [rows, setRows] = useState<RecurringInvoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [tick, setTick] = useState(0);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState<Form | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
    const [deleteTarget, setDeleteTarget] = useState<RecurringInvoice | null>(null);

    useEffect(() => {
        const ac = new AbortController();
        void listRecurringInvoices(ac.signal)
            .then((res) => setRows(res.data))
            .catch((err) => {
                if (!ac.signal.aborted) toastError(err);
            })
            .finally(() => {
                if (!ac.signal.aborted) setLoading(false);
            });
        return () => ac.abort();
    }, [tick]);

    useEffect(() => {
        const ac = new AbortController();
        void listProjectOptions(ac.signal)
            .then(setProjects)
            .catch((err) => {
                if (!ac.signal.aborted) toastError(err);
            });
        return () => ac.abort();
    }, []);

    // «Hacer recurrente» desde un ingreso: mismo contenido que al duplicar.
    useEffect(() => {
        if (!from) return;
        let cancelled = false;
        void getPayment(Number(from))
            .then((p) => {
                if (cancelled) return;
                setEditingId(null);
                setErrors({});
                setForm({
                    ...emptyForm(),
                    startDate: nextMonth(),
                    projectId: p.projectId ?? undefined,
                    ivaRate: p.ivaRate ?? '21',
                    irpfRate: p.irpfRate ?? '0',
                    invoiceMode: p.invoiceMode ?? 'legal',
                    paymentMethod: p.paymentMethod ?? 'Transferencia Bancaria',
                    notes: p.notes ?? '',
                    lines: p.lines?.length ? p.lines : [emptyPaymentLine()],
                });
                setSearchParams({}, { replace: true });
            })
            .catch((err) => {
                if (!cancelled) toastError(err);
            });
        return () => {
            cancelled = true;
        };
    }, [from, setSearchParams]);

    function openForm(row: RecurringInvoice | null) {
        setEditingId(row?.id ?? null);
        setErrors({});
        setForm(row ? { ...row, lines: row.lines } : emptyForm());
    }

    function set<K extends keyof Form>(key: K, value: Form[K]) {
        setForm((f) => (f ? { ...f, [key]: value } : f));
    }

    function setLine(idx: number, key: keyof PaymentLine, value: string) {
        setForm((f) => (f ? { ...f, lines: f.lines.map((l, i) => (i === idx ? { ...l, [key]: value } : l)) } : f));
    }

    async function submit(e: FormEvent) {
        e.preventDefault();
        if (!form) return;
        setSaving(true);
        try {
            await saveRecurringInvoice(editingId, {
                ...form,
                lines: form.lines.map((l) => ({
                    description: l.description.trim(),
                    quantity: Number(l.quantity) || 0,
                    unitPrice: Number(l.unitPrice) || 0,
                    discountPercent: Number(l.discountPercent) || 0,
                })),
            });
            toastSuccess(editingId ? 'Recurrente actualizada' : 'Recurrente creada');
            setForm(null);
            setTick((n) => n + 1);
        } catch (err) {
            if (err instanceof ApiError && err.fieldErrors) setErrors(flattenFieldErrors(err.fieldErrors));
            toastError(err);
        } finally {
            setSaving(false);
        }
    }

    async function run(action: () => Promise<unknown>, message: string) {
        try {
            await action();
            toastSuccess(message);
            setDeleteTarget(null);
            setTick((n) => n + 1);
        } catch (err) {
            toastError(err);
        }
    }

    const lineError = Object.entries(errors).find(([k]) => k.startsWith('lines'))?.[1];

    return (
        <>
            <ListPageShell
                title="Recurrentes"
                description="Facturas que se crean solas hasta que las pauses."
                icon={Repeat}
                above={<BillingTabs />}
                actions={
                    <Button type="button" className="w-full sm:w-auto" onClick={() => openForm(null)}>
                        <Plus />
                        Añadir recurrente
                    </Button>
                }
            >
                <div className="overflow-x-auto rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead>Concepto</TableHead>
                                <TableHead className="hidden sm:table-cell">Cada</TableHead>
                                <TableHead className="hidden sm:table-cell">Próxima</TableHead>
                                <TableHead className="text-right">Total</TableHead>
                                <TableHead className="w-12" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.length === 0 ? (
                                <TableRow className="hover:bg-transparent">
                                    <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                                        {loading ? 'Cargando…' : 'No hay facturas recurrentes.'}
                                    </TableCell>
                                </TableRow>
                            ) : null}
                            {rows.map((row) => {
                                const next = row.active ? formatDate(row.nextDate) : 'Pausada';
                                const interval = INTERVALS.find((i) => i.value === String(row.intervalMonths))?.label;
                                return (
                                    <TableRow key={row.id} className={row.active ? undefined : 'opacity-60'}>
                                        <TableCell className="max-w-[12rem] min-w-0 sm:max-w-[20rem]">
                                            <p className="truncate font-medium text-foreground">{row.lines[0]?.description}</p>
                                            <p className="truncate text-xs text-muted-foreground">
                                                {[row.project?.client?.name, row.project?.name].filter(Boolean).join(' · ')}
                                            </p>
                                            <p className="truncate text-xs text-muted-foreground sm:hidden">
                                                {interval} · {next}
                                            </p>
                                            {row.review ? (
                                                <Badge variant="outline" className="mt-1 font-normal text-muted-foreground">
                                                    Solo borrador
                                                </Badge>
                                            ) : null}
                                        </TableCell>
                                        <TableCell className="hidden text-muted-foreground sm:table-cell">{interval}</TableCell>
                                        <TableCell className="hidden text-muted-foreground sm:table-cell">{next}</TableCell>
                                        <TableCell className="text-right font-medium text-foreground">
                                            {formatMoney(row.totalAmount)}
                                        </TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                                                    <MoreHorizontal />
                                                    <span className="sr-only">Acciones</span>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem onClick={() => openForm(row)}>
                                                        <Pencil />
                                                        Editar
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() =>
                                                            void run(
                                                                () => saveRecurringInvoice(row.id, { active: !row.active }),
                                                                row.active ? 'Pausada' : 'Reanudada',
                                                            )
                                                        }
                                                    >
                                                        {row.active ? <Pause /> : <Play />}
                                                        {row.active ? 'Pausar' : 'Reanudar'}
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onClick={() => setDeleteTarget(row)}>
                                                        <Trash2 />
                                                        Eliminar
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            </ListPageShell>

            <FormPanel open={form !== null} onOpenChange={(o) => !o && setForm(null)} contentClassName="sm:max-w-lg">
                <FormPanelHeader>
                    <FormPanelTitle>{editingId ? 'Editar recurrente' : 'Nueva factura recurrente'}</FormPanelTitle>
                    <FormPanelDescription>
                        Siempre hay un borrador de la siguiente en Ingresos. Si guardas cambios aquí, ese borrador se rehace.
                    </FormPanelDescription>
                </FormPanelHeader>
                {form ? (
                    <form
                        id="recurring-form"
                        noValidate
                        className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
                        onSubmit={(e) => void submit(e)}
                    >
                        <FormField id="rec-project" label="Proyecto" error={errors.projectId}>
                            <EntitySelect
                                id="rec-project"
                                value={form.projectId ?? null}
                                onValueChange={(id) => set('projectId', id ?? undefined)}
                                items={projects}
                                placeholder="Elige proyecto"
                                aria-invalid={!!errors.projectId}
                            />
                        </FormField>
                        <div className="grid grid-cols-2 gap-3">
                            <FormField id="rec-interval" label="Periodicidad" error={errors.intervalMonths}>
                                <AppSelect
                                    id="rec-interval"
                                    items={INTERVALS}
                                    value={String(form.intervalMonths)}
                                    onValueChange={(v) => set('intervalMonths', Number(v) as 1 | 3 | 12)}
                                />
                            </FormField>
                            <FormField id="rec-start" label="Primera factura" error={errors.startDate}>
                                <Input
                                    id="rec-start"
                                    type="date"
                                    min={editingId ? undefined : today()}
                                    value={form.startDate ?? ''}
                                    onChange={(e) => set('startDate', e.target.value)}
                                    aria-invalid={!!errors.startDate}
                                    className="bg-card"
                                />
                            </FormField>
                        </div>

                        <fieldset className="grid gap-3 rounded-lg border border-border p-3">
                            <legend className="px-1 text-sm font-medium text-foreground">Conceptos</legend>
                            <p className="text-xs text-muted-foreground">
                                {'{mes} y {año} se sustituyen por los de cada factura.'}
                            </p>
                            {lineError ? <p className="text-sm text-destructive">{lineError}</p> : null}
                            {form.lines.map((line, idx) => (
                                <div key={idx} className="grid gap-2 border-t border-border pt-3 first:border-0 first:pt-0">
                                    <div className="flex items-end gap-2">
                                        <div className="grid flex-1 gap-1.5">
                                            <Label htmlFor={`rec-${idx}-desc`} className="text-xs">
                                                Descripción
                                            </Label>
                                            <Input
                                                id={`rec-${idx}-desc`}
                                                value={line.description}
                                                onChange={(e) => setLine(idx, 'description', e.target.value)}
                                                className="h-8 bg-card text-sm"
                                            />
                                        </div>
                                        {form.lines.length > 1 ? (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label="Eliminar línea"
                                                onClick={() => set('lines', form.lines.filter((_, i) => i !== idx))}
                                            >
                                                <Trash2 className="size-4" />
                                            </Button>
                                        ) : null}
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        {(
                                            [
                                                ['quantity', 'Cant.'],
                                                ['unitPrice', 'P.U. bruto'],
                                                ['discountPercent', '% dto'],
                                            ] as const
                                        ).map(([key, label]) => (
                                            <div key={key} className="grid gap-1.5">
                                                <Label htmlFor={`rec-${idx}-${key}`} className="text-xs">
                                                    {label}
                                                </Label>
                                                <Input
                                                    id={`rec-${idx}-${key}`}
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={line[key] ?? ''}
                                                    onChange={(e) => setLine(idx, key, e.target.value)}
                                                    className="h-8 bg-card text-sm"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full"
                                onClick={() => set('lines', [...form.lines, emptyPaymentLine()])}
                            >
                                <Plus />
                                Añadir concepto
                            </Button>
                        </fieldset>

                        <div className="grid grid-cols-2 gap-3">
                            <FormField id="rec-iva" label="IVA %" error={errors.ivaRate}>
                                <Input
                                    id="rec-iva"
                                    type="number"
                                    value={form.ivaRate}
                                    onChange={(e) => set('ivaRate', e.target.value)}
                                    className="bg-card"
                                />
                            </FormField>
                            <FormField id="rec-irpf" label="IRPF %" error={errors.irpfRate}>
                                <Input
                                    id="rec-irpf"
                                    type="number"
                                    value={form.irpfRate}
                                    onChange={(e) => set('irpfRate', e.target.value)}
                                    className="bg-card"
                                />
                            </FormField>
                            <FormField id="rec-mode" label="Tipo de cobro" error={errors.invoiceMode}>
                                <AppSelect
                                    id="rec-mode"
                                    items={[
                                        { label: 'Factura', value: 'legal' },
                                        { label: 'Sin factura', value: 'none' },
                                    ]}
                                    value={form.invoiceMode ?? 'legal'}
                                    onValueChange={(v) => set('invoiceMode', v as InvoiceMode)}
                                />
                            </FormField>
                            <FormField id="rec-method" label="Método de pago" error={errors.paymentMethod}>
                                <AppSelect
                                    id="rec-method"
                                    items={PAYMENT_METHODS.map((m) => ({ label: m, value: m }))}
                                    value={form.paymentMethod ?? 'Transferencia Bancaria'}
                                    onValueChange={(v) => set('paymentMethod', v)}
                                />
                            </FormField>
                        </div>

                        <label className="flex cursor-pointer items-start gap-2 text-sm">
                            <input
                                type="checkbox"
                                className="mt-1 size-4 accent-primary"
                                checked={form.review ?? false}
                                onChange={(e) => set('review', e.target.checked)}
                            />
                            <span>
                                Dejar en borrador para revisarla
                                <span className="block text-xs text-muted-foreground">
                                    Si no la marcas, cada factura se emite y se envía al cliente sin preguntar.
                                </span>
                            </span>
                        </label>

                        <FormField id="rec-notes" label="Notas" error={errors.notes}>
                            <Textarea
                                id="rec-notes"
                                rows={2}
                                value={form.notes ?? ''}
                                onChange={(e) => set('notes', e.target.value)}
                                className="bg-card"
                            />
                        </FormField>
                    </form>
                ) : null}
                <FormPanelFooter>
                    <Button type="submit" form="recurring-form" disabled={saving}>
                        {saving ? 'Guardando…' : 'Guardar'}
                    </Button>
                </FormPanelFooter>
            </FormPanel>

            <Dialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Eliminar recurrente</DialogTitle>
                        <DialogDescription>
                            No se crearán más facturas. El borrador pendiente se queda sin fecha y no se enviará.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={() =>
                                deleteTarget && void run(() => deleteRecurringInvoice(deleteTarget.id), 'Recurrente eliminada')
                            }
                        >
                            Eliminar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
