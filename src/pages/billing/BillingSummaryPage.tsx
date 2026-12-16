import { ReceiptEuro } from 'lucide-react';
import { useEffect, useState, useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ListPageShell } from '@/components/list-page-shell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { currentQuarter, formatMoney, getBillingSummary, type BillingSummary } from '@/lib/billing';
import { toastError } from '@/lib/toast';
import { ToolbarSelect } from '@/components/toolbar-field';
import { BillingExportDialog } from '@/pages/billing/BillingExportDialog';
import { BillingTabs } from '@/pages/billing/BillingTabs';
import { cn } from '@/lib/utils';

function parseYear(v: string | null): number {
    const n = Number(v);
    const y = new Date().getFullYear();
    return Number.isFinite(n) && n >= 2000 && n <= 2100 ? Math.floor(n) : y;
}

function parseQuarter(v: string | null): 1 | 2 | 3 | 4 | 'all' {
    if (v === 'all') return 'all';
    const n = Number(v);
    if (n === 1 || n === 2 || n === 3 || n === 4) return n;
    return currentQuarter();
}

export function BillingSummaryPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const urlHasPeriod = searchParams.has('year') && searchParams.has('quarter');
    const year = parseYear(searchParams.get('year'));
    const quarter = parseQuarter(searchParams.get('quarter'));

    const [summary, setSummary] = useState<BillingSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [exportOpen, setExportOpen] = useState(false);

    useEffect(() => {
        if (!urlHasPeriod) {
            setSearchParams({ year: String(year), quarter: String(quarter) }, { replace: true });
            return;
        }

        const ac = new AbortController();
        let cancelled = false;
        setLoading(true);
        void getBillingSummary({ year, quarter }, ac.signal)
            .then((s) => {
                if (!cancelled) setSummary(s);
            })
            .catch((err) => {
                if (cancelled) return;
                toastError(err);
                setSummary(null);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
            ac.abort();
        };
    }, [urlHasPeriod, year, quarter, setSearchParams]);

    const years = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i);

    function setPeriod(nextYear: number, nextQuarter: 1 | 2 | 3 | 4 | 'all') {
        setSearchParams({ year: String(nextYear), quarter: String(nextQuarter) });
    }

    const resultValue = summary ? Number(summary.result) : 0;
    const grossResultValue = summary
        ? Number(summary.grossIncome) -
          Number(summary.grossExpenses) -
          Number(summary.payrollExpenses)
        : 0;

    return (
        <ListPageShell
            title="Resumen"
            description="Ingresos y gastos del periodo."
            icon={ReceiptEuro}
            above={<BillingTabs />}
            toolbar={
                <div className="flex flex-col gap-2 py-1 sm:flex-row sm:flex-wrap sm:items-end">
                    <ToolbarSelect
                        id="billing-year"
                        label="Año"
                        fieldClassName="w-full sm:w-auto"
                        items={years.map((y) => ({ label: String(y), value: String(y) }))}
                        value={String(year)}
                        onValueChange={(value) => {
                            if (value) setPeriod(Number(value), quarter);
                        }}
                    />
                    <ToolbarSelect
                        id="billing-quarter"
                        label="Trimestre"
                        fieldClassName="w-full sm:w-auto"
                        items={[
                            { label: 'T1', value: '1' },
                            { label: 'T2', value: '2' },
                            { label: 'T3', value: '3' },
                            { label: 'T4', value: '4' },
                            { label: 'Todo el año', value: 'all' },
                        ]}
                        value={quarter === 'all' ? 'all' : String(quarter)}
                        onValueChange={(value) => {
                            if (value) setPeriod(year, value === 'all' ? 'all' : (Number(value) as 1 | 2 | 3 | 4));
                        }}
                    />
                    <Button
                        type="button"
                        variant="outline"
                        className="w-full cursor-pointer sm:w-auto"
                        onClick={() => setExportOpen(true)}
                    >
                        Exportar para gestoría
                    </Button>
                </div>
            }
        >
            <BillingExportDialog open={exportOpen} onOpenChange={setExportOpen} defaultYear={year} />
            {loading && !summary && (
                <div className="flex min-w-0 flex-col gap-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Skeleton className="h-28 w-full rounded-xl" />
                        <Skeleton className="h-28 w-full rounded-xl" />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={`i-${i}`} className="h-24 w-full rounded-xl" />
                        ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={`g-${i}`} className="h-24 w-full rounded-xl" />
                        ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <Skeleton key={`t-${i}`} className="h-24 w-full rounded-xl" />
                        ))}
                    </div>
                </div>
            )}

            {summary && (
                <div className="flex min-w-0 flex-col gap-6">
                    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                        <SummaryCard
                            title="Beneficio bruto"
                            value={formatMoney(grossResultValue)}
                            hint="Bruto ingresos − Bruto gastos − Nóminas"
                            valueClassName={grossResultValue >= 0 ? 'text-primary' : 'text-destructive'}
                        />
                        <SummaryCard
                            title="Beneficio neto"
                            value={formatMoney(summary.result)}
                            hint="Neto ingresos − Neto gastos − Nóminas"
                            valueClassName={resultValue >= 0 ? 'text-primary' : 'text-destructive'}
                        />
                    </div>

                    <SummarySection title="Ingresos">
                        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            <SummaryCard title="Bruto" value={formatMoney(summary.grossIncome)} />
                            <SummaryCard title="Neto" value={formatMoney(summary.netIncome)} />
                            <SummaryCard
                                title="Pendiente"
                                value={formatMoney(summary.pending)}
                            />
                        </div>
                    </SummarySection>

                    <SummarySection title="Gastos">
                        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            <SummaryCard
                                title="Bruto"
                                value={formatMoney(summary.grossExpenses)}
                            />
                            <SummaryCard
                                title="Neto"
                                value={formatMoney(summary.netExpenses)}
                            />
                            <SummaryCard title="Nóminas" value={formatMoney(summary.payrollExpenses ?? '0')} />
                        </div>
                    </SummarySection>

                    <SummarySection title="Impuestos">
                        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <SummaryCard title="IVA repercutido" value={formatMoney(summary.ivaCollected ?? '0')} />
                            <SummaryCard title="IVA soportado" value={formatMoney(summary.ivaPaid ?? '0')} />
                            <SummaryCard title="Balance IVA" value={formatMoney(summary.ivaBalance ?? '0')} />
                            <SummaryCard title="IRPF a pagar" value={formatMoney(summary.irpfPayable ?? '0')} />
                            <FiledCard title="IVA declarado" calculated={summary.ivaBalance} filed={summary.ivaFiled} />
                            <FiledCard title="IRPF declarado" calculated={summary.irpfPayable} filed={summary.irpfFiled} />
                        </div>
                    </SummarySection>

                    {summary.months && summary.months.length > 0 && (
                        <MonthChart year={summary.year} quarter={summary.quarter} months={summary.months} />
                    )}
                </div>
            )}
        </ListPageShell>
    );
}

function SummarySection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="min-w-0 space-y-3">
            <h2 className="text-sm font-medium text-foreground">{title}</h2>
            {children}
        </section>
    );
}

/** Σ modelos 303/111 ya presentados. Rojo si no cuadra con lo calculado (solo cuando hay algo declarado). */
function FiledCard({ title, calculated, filed }: { title: string; calculated?: string; filed?: string }) {
    const declared = Number(filed ?? 0);
    const diff = declared - Number(calculated ?? 0);
    const mismatch = declared !== 0 && Math.abs(diff) >= 0.01;
    return (
        <SummaryCard
            title={title}
            value={formatMoney(declared)}
            hint={mismatch ? `Difiere ${formatMoney(diff)} de lo calculado` : 'Modelos presentados (no es gasto)'}
            valueClassName={mismatch ? 'text-destructive' : undefined}
        />
    );
}

function SummaryCard({
    title,
    value,
    hint,
    valueClassName,
    className,
}: {
    title: string;
    value: string;
    hint?: string;
    valueClassName?: string;
    className?: string;
}) {
    return (
        <div className={cn('min-w-0 rounded-xl border border-border bg-card/50 p-4', className)}>
            <p className="truncate text-sm text-muted-foreground" title={title}>
                {title}
            </p>
            <p
                className={cn(
                    'mt-2 truncate text-2xl font-semibold tracking-tight text-foreground',
                    valueClassName,
                )}
                title={value}
            >
                {value}
            </p>
            {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
    );
}

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function MonthChart({
    year,
    quarter,
    months,
}: {
    year: number;
    quarter: number | 'all';
    months: Array<{ month: number; gross: string; pending: string; payroll: string; expenses: string }>;
}) {
    const chartData = useMemo(() => {
        // El back devuelve los 12 meses (fuera del trimestre a cero): se pintan solo los del trimestre elegido.
        const first = quarter === 'all' ? 1 : (quarter - 1) * 3 + 1;
        const last = quarter === 'all' ? 12 : first + 2;
        return months
            .filter((m) => m.month >= first && m.month <= last)
            .map((m) => ({
                month: MONTH_LABELS[m.month - 1] || String(m.month),
                bruto: Number(m.gross),
                pendiente: Number(m.pending),
                nominas: Number(m.payroll),
                gastos: Number(m.expenses),
            }));
    }, [months, quarter]);

    const chartConfig: ChartConfig = {
        bruto: { label: 'Bruto', color: '#ccff00' },
        pendiente: { label: 'Pendiente', color: '#fbbf24' },
        nominas: { label: 'Nóminas', color: '#60a5fa' },
        gastos: { label: 'Gastos', color: '#f472b6' },
    };

    const periodLabel = quarter === 'all' ? `Año ${year}` : `T${quarter} ${year}`;

    return (
        <div className="min-w-0 rounded-md border">
            <div className="border-b border-border px-4 py-3">
                <p className="text-base font-medium text-foreground sm:text-lg">Resumen mensual</p>
                <p className="text-xs text-muted-foreground sm:text-sm">{periodLabel}</p>
            </div>
            <div className="min-w-0 overflow-x-auto p-4">
                <ChartContainer config={chartConfig} className="aspect-auto h-[320px] w-full min-w-0">
                    <BarChart data={chartData} margin={{ left: 8, right: 8 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
                        <YAxis
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            width={60}
                            tickFormatter={(v) => `${v.toLocaleString('es-ES')}€`}
                        />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <ChartLegend content={<ChartLegendContent />} />
                        <Bar dataKey="bruto" fill="var(--color-bruto)" radius={4} />
                        <Bar dataKey="pendiente" fill="var(--color-pendiente)" radius={4} />
                        <Bar dataKey="nominas" fill="var(--color-nominas)" radius={4} />
                        <Bar dataKey="gastos" fill="var(--color-gastos)" radius={4} />
                    </BarChart>
                </ChartContainer>
            </div>
        </div>
    );
}
