import { useEffect, useState, type FormEvent } from 'react';
import { AppSelect } from '@/components/app-select';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
    FormPanel,
    FormPanelDescription,
    FormPanelFooter,
    FormPanelHeader,
    FormPanelTitle,
    formPanelSheetDefault,
} from '@/components/responsive-form-panel';
import {
    TAX_MODELS,
    TAX_MODEL_LABELS,
    TAX_PERIODS,
    TAX_PERIOD_LABELS,
    TAX_STATUSES,
    TAX_STATUS_LABELS,
    downloadTaxFilingFile,
    formatMoney,
    getBillingSummary,
    type TaxFiling,
    type TaxFilingInput,
    type TaxFilingStatus,
    type TaxModel,
    type TaxPeriod,
} from '@/lib/billing';
import { ApiError, flattenFieldErrors } from '@/lib/api';
import { toastError } from '@/lib/toast';
import { BillingFileDropzone } from '@/pages/billing/BillingFileDropzone';

const empty: TaxFilingInput = {
    model: '303',
    year: new Date().getFullYear(),
    period: '1T',
    amount: '',
    status: 'pending',
    filedOn: '',
    paidOn: '',
    notes: '',
};

function toForm(f: TaxFiling): TaxFilingInput {
    return {
        model: f.model,
        year: f.year,
        period: f.period,
        amount: f.amount,
        status: f.status,
        filedOn: f.filedOn ?? '',
        paidOn: f.paidOn ?? '',
        notes: f.notes ?? '',
    };
}

type Props = {
    open: boolean;
    mode: 'add' | 'edit' | 'view';
    editing: TaxFiling | null;
    onOpenChange: (open: boolean) => void;
    onSubmit: (data: TaxFilingInput) => Promise<void>;
};

export function TaxFilingSheet({ open, mode, editing, onOpenChange, onSubmit }: Props) {
    const readOnly = mode === 'view';
    const [form, setForm] = useState<TaxFilingInput>(empty);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [calculated, setCalculated] = useState<number | null>(null);

    useEffect(() => {
        if (!open) return;
        setFieldErrors({});
        setFile(null);
        setForm(mode === 'add' || !editing ? empty : toForm(editing));
    }, [open, mode, editing]);

    // «Calculado por BOhub»: para 303 / 111 trimestrales, lo que sale del Resumen (para comparar con lo declarado).
    useEffect(() => {
        setCalculated(null);
        const quarter = Number(form.period[0]);
        if (!open || (form.model !== '303' && form.model !== '111') || ![1, 2, 3, 4].includes(quarter)) return;
        const ac = new AbortController();
        void getBillingSummary({ year: Number(form.year), quarter: quarter as 1 | 2 | 3 | 4 }, ac.signal)
            .then((s) => {
                if (!ac.signal.aborted) setCalculated(Number(form.model === '303' ? s.ivaBalance : s.irpfPayable));
            })
            .catch(() => undefined); // ayuda opcional: si falla, no molesta
        return () => ac.abort();
    }, [open, form.model, form.year, form.period]);

    function setField<K extends keyof TaxFilingInput>(key: K, value: TaxFilingInput[K]) {
        setForm((prev) => ({ ...prev, [key]: value }));
        setFieldErrors((prev) => {
            if (!prev[String(key)]) return prev;
            const { [String(key)]: _, ...rest } = prev;
            return rest;
        });
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (readOnly) return;
        setSaving(true);
        try {
            await onSubmit({
                ...form,
                year: Number(form.year),
                amount: form.amount,
                filedOn: form.filedOn?.toString().trim() || null,
                paidOn: form.paidOn?.toString().trim() || null,
                notes: form.notes?.toString().trim() || null,
                file,
            });
            onOpenChange(false);
        } catch (err) {
            if (err instanceof ApiError && err.fieldErrors) setFieldErrors(flattenFieldErrors(err.fieldErrors));
            toastError(err);
        } finally {
            setSaving(false);
        }
    }

    const hasFile = Boolean(editing?.storageKey);

    return (
        <FormPanel open={open} onOpenChange={onOpenChange} contentClassName={formPanelSheetDefault}>
            <FormPanelHeader>
                <FormPanelTitle>
                    {mode === 'add' ? 'Nueva declaración' : mode === 'view' ? 'Ver declaración' : 'Editar declaración'}
                </FormPanelTitle>
                <FormPanelDescription>
                    {readOnly
                        ? 'Detalle de la declaración (solo lectura).'
                        : 'Liquidación presentada a la AEAT. No cuenta como gasto.'}
                </FormPanelDescription>
            </FormPanelHeader>

            <form
                id="tax-filing-form"
                noValidate
                className="flex flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4 pb-4"
                onSubmit={(e) => void handleSubmit(e)}
            >
                <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
                    <FormField id="tf-model" label="Modelo" error={fieldErrors.model}>
                        <AppSelect
                            id="tf-model"
                            items={TAX_MODELS.map((m) => ({ label: TAX_MODEL_LABELS[m], value: m }))}
                            value={form.model}
                            onValueChange={(v) => v && setField('model', v as TaxModel)}
                            aria-invalid={!!fieldErrors.model}
                        />
                    </FormField>

                    <div className="grid grid-cols-2 gap-3">
                        <FormField id="tf-year" label="Año" error={fieldErrors.year}>
                            <Input
                                id="tf-year"
                                type="number"
                                min={2000}
                                max={2100}
                                value={form.year}
                                onChange={(e) => setField('year', Number(e.target.value))}
                                aria-invalid={!!fieldErrors.year}
                                className="bg-card"
                            />
                        </FormField>
                        <FormField id="tf-period" label="Periodo" error={fieldErrors.period}>
                            <AppSelect
                                id="tf-period"
                                items={TAX_PERIODS.map((p) => ({ label: TAX_PERIOD_LABELS[p], value: p }))}
                                value={form.period}
                                onValueChange={(v) => v && setField('period', v as TaxPeriod)}
                                aria-invalid={!!fieldErrors.period}
                            />
                        </FormField>
                    </div>

                    <FormField
                        id="tf-amount"
                        label="Importe (€)"
                        error={fieldErrors.amount}
                        description="Positivo = a ingresar · negativo = a devolver o compensar · 0 = sin actividad."
                    >
                        <Input
                            id="tf-amount"
                            type="number"
                            step="0.01"
                            value={form.amount}
                            onChange={(e) => setField('amount', e.target.value)}
                            aria-invalid={!!fieldErrors.amount}
                            className="bg-card"
                        />
                        {calculated !== null ? (
                            <p className="text-xs text-muted-foreground">
                                Calculado por BOhub: <span className="font-medium text-foreground">{formatMoney(calculated)}</span>
                            </p>
                        ) : null}
                    </FormField>

                    <FormField id="tf-status" label="Estado" error={fieldErrors.status}>
                        <AppSelect
                            id="tf-status"
                            items={TAX_STATUSES.map((s) => ({ label: TAX_STATUS_LABELS[s], value: s }))}
                            value={form.status}
                            onValueChange={(v) => v && setField('status', v as TaxFilingStatus)}
                            aria-invalid={!!fieldErrors.status}
                        />
                    </FormField>

                    <div className="grid grid-cols-2 gap-3">
                        <FormField id="tf-filed" label="Presentada" error={fieldErrors.filedOn}>
                            <Input
                                id="tf-filed"
                                type="date"
                                value={form.filedOn ?? ''}
                                onChange={(e) => setField('filedOn', e.target.value)}
                                aria-invalid={!!fieldErrors.filedOn}
                                className="bg-card"
                            />
                        </FormField>
                        <FormField id="tf-paid" label="Pagada" error={fieldErrors.paidOn}>
                            <Input
                                id="tf-paid"
                                type="date"
                                value={form.paidOn ?? ''}
                                onChange={(e) => setField('paidOn', e.target.value)}
                                aria-invalid={!!fieldErrors.paidOn}
                                className="bg-card"
                            />
                        </FormField>
                    </div>

                    {!readOnly || hasFile ? (
                        <FormField
                            id="tf-file"
                            label="Justificante (opcional)"
                            error={fieldErrors.file}
                            description={hasFile && !file ? `${editing?.fileName ?? 'Archivo en BOhub'}${readOnly ? '' : ' · puedes reemplazar'}` : undefined}
                        >
                            {!readOnly ? (
                                <BillingFileDropzone
                                    id="tf-file"
                                    fileName={file?.name ?? null}
                                    invalid={!!fieldErrors.file}
                                    onFile={setFile}
                                />
                            ) : null}
                            {hasFile && editing ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="w-fit cursor-pointer"
                                    onClick={() =>
                                        void downloadTaxFilingFile(editing.id, editing.fileName ?? undefined).catch(toastError)
                                    }
                                >
                                    Descargar
                                </Button>
                            ) : null}
                        </FormField>
                    ) : null}

                    <FormField id="tf-notes" label="Notas" error={fieldErrors.notes} description="Por ejemplo, si es complementaria.">
                        <Textarea
                            id="tf-notes"
                            rows={3}
                            maxLength={5000}
                            value={form.notes ?? ''}
                            onChange={(e) => setField('notes', e.target.value)}
                            aria-invalid={!!fieldErrors.notes}
                            className="bg-card"
                        />
                    </FormField>
                </fieldset>
            </form>

            <FormPanelFooter>
                {readOnly ? (
                    <Button type="button" variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
                        Cerrar
                    </Button>
                ) : (
                    <>
                        <Button
                            type="button"
                            variant="outline"
                            className="cursor-pointer"
                            onClick={() => onOpenChange(false)}
                            disabled={saving}
                        >
                            Cancelar
                        </Button>
                        <Button type="submit" form="tax-filing-form" className="cursor-pointer" disabled={saving}>
                            {saving ? 'Guardando…' : mode === 'add' ? 'Crear declaración' : 'Guardar'}
                        </Button>
                    </>
                )}
            </FormPanelFooter>
        </FormPanel>
    );
}
