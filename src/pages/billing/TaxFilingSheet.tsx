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
    ocrTaxFilingPreview,
    type TaxFiling,
    type TaxFilingInput,
    type TaxFilingOcrDraft,
    type TaxFilingStatus,
    type TaxModel,
    type TaxPeriod,
} from '@/lib/billing';
import { ApiError, apiErrorMessage, flattenFieldErrors } from '@/lib/api';
import { toastError } from '@/lib/toast';
import { BillingFileDropzone } from '@/pages/billing/BillingFileDropzone';

const empty: TaxFilingInput = {
    model: '303',
    year: new Date().getFullYear(),
    period: '1T',
    recipient: '',
    description: '',
    reference: '',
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
        recipient: f.recipient ?? '',
        description: f.description ?? '',
        reference: f.reference ?? '',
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
    const [ocrLoading, setOcrLoading] = useState(false);
    const [ocrError, setOcrError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setFieldErrors({});
        setFile(null);
        setOcrLoading(false);
        setOcrError(null);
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

    /** Rellena el formulario con lo que lee la IA (solo lo que viene; lo demás se queda). Se revisa antes de guardar. */
    function applyOcrDraft(d: TaxFilingOcrDraft) {
        setForm((prev) => ({
            ...prev,
            model: (TAX_MODELS as readonly string[]).includes(d.model ?? '') ? (d.model as TaxModel) : prev.model,
            year: d.year ? Number(d.year) : prev.year,
            period: (TAX_PERIODS as readonly string[]).includes(d.period ?? '') ? (d.period as TaxPeriod) : prev.period,
            amount: d.amount ?? prev.amount,
            recipient: d.recipient?.trim() || prev.recipient,
            description: d.description?.trim() || prev.description,
            reference: d.reference?.trim() || prev.reference,
            filedOn: d.filedOn?.trim() || prev.filedOn,
            paidOn: d.paidOn?.trim() || prev.paidOn,
            // con fecha de pago → pagada; solo presentada → presentada
            status: d.paidOn ? 'paid' : d.filedOn ? 'filed' : prev.status,
            notes: d.rawNotes?.trim() || prev.notes,
        }));
    }

    function onFilePicked(next: File | null) {
        setFile(next);
        setOcrError(null);
        setFieldErrors((prev) => {
            const { file: _, ...rest } = prev;
            return rest;
        });
        if (!next || mode !== 'add') return;
        setOcrLoading(true);
        void ocrTaxFilingPreview(next)
            .then(({ draft }) => applyOcrDraft(draft))
            .catch((err) => {
                toastError(err);
                const detail = apiErrorMessage(err);
                setOcrError(
                    `No se pudo leer el justificante con IA${detail ? ` (${detail})` : ''}. Rellena el formulario a mano; el archivo se guardará al crear.`,
                );
            })
            .finally(() => setOcrLoading(false));
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (readOnly || ocrLoading) return;
        setSaving(true);
        try {
            await onSubmit({
                ...form,
                year: Number(form.year),
                amount: form.amount,
                filedOn: form.filedOn?.toString().trim() || null,
                paidOn: form.paidOn?.toString().trim() || null,
                recipient: form.recipient?.toString().trim() || null,
                description: form.description?.toString().trim() || null,
                reference: form.reference?.toString().trim() || null,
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
                    {!readOnly || hasFile ? (
                        <FormField
                            id="tf-file"
                            label={mode === 'add' ? 'Justificante (la IA rellena el formulario)' : 'Justificante (opcional)'}
                            error={fieldErrors.file}
                            description={hasFile && !file ? `${editing?.fileName ?? 'Archivo en BOhub'}${readOnly ? '' : ' · puedes reemplazar'}` : undefined}
                        >
                            {!readOnly ? (
                                <BillingFileDropzone
                                    id="tf-file"
                                    fileName={file?.name ?? null}
                                    invalid={!!fieldErrors.file}
                                    disabled={ocrLoading}
                                    onFile={onFilePicked}
                                />
                            ) : null}
                            {ocrLoading ? <p className="text-xs text-muted-foreground">Leyendo justificante con IA…</p> : null}
                            {ocrError ? <p className="text-sm text-amber-500">{ocrError}</p> : null}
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

                    <FormField id="tf-recipient" label="Organismo" error={fieldErrors.recipient}>
                        <Input
                            id="tf-recipient"
                            maxLength={120}
                            placeholder="AEAT"
                            value={form.recipient ?? ''}
                            onChange={(e) => setField('recipient', e.target.value)}
                            aria-invalid={!!fieldErrors.recipient}
                            className="bg-card"
                        />
                    </FormField>

                    <FormField id="tf-description" label="Concepto" error={fieldErrors.description}>
                        <Input
                            id="tf-description"
                            maxLength={255}
                            placeholder="IVA 3T 2026"
                            value={form.description ?? ''}
                            onChange={(e) => setField('description', e.target.value)}
                            aria-invalid={!!fieldErrors.description}
                            className="bg-card"
                        />
                    </FormField>

                    <FormField id="tf-reference" label="NRC / nº de justificante" error={fieldErrors.reference}>
                        <Input
                            id="tf-reference"
                            maxLength={64}
                            value={form.reference ?? ''}
                            onChange={(e) => setField('reference', e.target.value)}
                            aria-invalid={!!fieldErrors.reference}
                            className="bg-card"
                        />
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
                        <Button type="submit" form="tax-filing-form" className="cursor-pointer" disabled={saving || ocrLoading}>
                            {saving ? 'Guardando…' : mode === 'add' ? 'Crear declaración' : 'Guardar'}
                        </Button>
                    </>
                )}
            </FormPanelFooter>
        </FormPanel>
    );
}
