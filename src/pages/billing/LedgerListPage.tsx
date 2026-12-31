import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    ChevronLeft,
    ChevronRight,
    CircleCheck,
    Copy,
    Download,
    BellRing,
    Eye,
    FileWarning,
    Mail,
    MoreHorizontal,
    Pencil,
    Plus,
    Search,
    Trash2,
    type LucideIcon, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListPageShell } from '@/components/list-page-shell';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { LedgerStatusBadge, ScheduledBadge } from '@/components/ledger-status-badge';
import { Badge } from '@/components/ui/badge';
import { EntitySelect } from '@/components/entity-select';
import {
    INVOICE_FILTERS,
    INVOICE_FILTER_LABELS,
    LEDGER_STATUSES,
    LEDGER_STATUS_LABELS,
    PAYROLL_STATUS_LABELS,
    downloadExpenseFile,
    downloadPayrollFile,
    downloadPaymentInvoice,
    formatMoney,
    canRemindPayment,
    isPaymentIssued,
    isPaymentWithoutInvoice,
    type InvoiceFilter,
    type InvoiceMode,
    type PayrollStatus,
    type BillingMeta,
    type LedgerStatus,
} from '@/lib/billing';
import { listClientOptions } from '@/lib/clients';
import { listProjectOptions } from '@/lib/projects';
import { toastError, toastSuccess } from '@/lib/toast';
import { ToolbarField, ToolbarSelect } from '@/components/toolbar-field';
import { ToolbarFilters } from '@/components/toolbar-filters';
import { PaymentBulkBar } from '@/pages/billing/PaymentBulkBar';
import { BillingTabs } from '@/pages/billing/BillingTabs';
import { EmitPaymentDialog } from '@/pages/billing/EmitPaymentDialog';
import { ConfirmWithoutInvoiceDialog } from '@/pages/billing/ConfirmWithoutInvoiceDialog';
import { SendInvoiceDialog } from '@/pages/billing/SendInvoiceDialog';
import { useAuth } from '@/auth/AuthContext';
import { cn } from '@/lib/utils';
import type { Payment } from '@/lib/billing';

const PER_PAGE_OPTIONS = [10, 15, 25] as const;
const MONTH_FILTER_LABELS = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
] as const;

function parsePage(v: string | null) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}
function parsePerPage(v: string | null) {
    const n = Number(v);
    return PER_PAGE_OPTIONS.includes(n as (typeof PER_PAGE_OPTIONS)[number]) ? n : 15;
}

function yearFilterItems() {
    const y = new Date().getFullYear();
    return Array.from({ length: 4 }, (_, i) => {
        const year = y - 2 + i;
        return { label: String(year), value: String(year) };
    });
}

function parseOptionalId(v: string | null): number | undefined {
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}

function parseOptionalYear(v: string | null): number | undefined {
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n >= 2000 && n <= 2100 ? Math.floor(n) : undefined;
}

function parseOptionalMonth(v: string | null): number | undefined {
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.floor(n) : undefined;
}

export type LedgerListFilters = {
    year?: boolean;
    project?: boolean;
    client?: boolean;
    month?: boolean;
    status?: boolean;
    invoiceFilter?: boolean;
};

export type LedgerListParams = {
    search?: string;
    page?: number;
    perPage?: number;
    status?: string;
    invoiceFilter?: string;
    projectId?: number;
    clientId?: number;
    year?: number;
    month?: number;
};

export type LedgerRowBase = {
    id: number;
    totalAmount: string;
    baseAmount?: string;
    status: LedgerStatus;
    invoiceUrl: string | null;
    invoiceNumber?: string | null;
    invoiceMode?: InvoiceMode;
    lastPaymentDate?: string | null;
    paymentDate?: string | null;
    /** Gastos (y list ingresos): R2 key; null/empty = sin archivo */
    storageKey?: string | null;
    fileName?: string | null;
    description?: string | null;
    concept?: string | null;
    recipient?: string | null;
    project?: {
        id: number;
        name: string;
        client?: { id: number; name: string } | null;
    } | null;
};

export type LedgerListConfig<TRow extends LedgerRowBase, TInput> = {
    title: string;
    description: string;
    icon: LucideIcon;
    searchPlaceholder: string;
    searchAriaLabel: string;
    addLabel: string;
    emptyLabel: string;
    deleteTitle: string;
    paginationAriaLabel: string;
    successCreate: string;
    successUpdate: string;
    successDelete: string;
    /** Default ledger (ingresos/gastos). `payroll` = compact columns. */
    layout?: 'ledger' | 'payroll';
    titleColumnHeader?: string;
    /** Ingresos: Emitir + PDF + delete solo draft */
    invoiceActions?: boolean;
    /** Defaults: income → year+project+client+month+status+invoiceFilter; expenses → same sin invoice; payroll → year+month */
    filters?: LedgerListFilters;
    list: (params: LedgerListParams, signal?: AbortSignal) => Promise<{ data: TRow[]; meta: BillingMeta }>;
    create: (data: TInput) => Promise<unknown>;
    update: (id: number, data: TInput) => Promise<unknown>;
    remove: (id: number) => Promise<void>;
    rowDate: (row: TRow) => string | null;
    rowTitle?: (row: TRow) => ReactNode;
    renderSheet: (props: {
        open: boolean;
        mode: 'add' | 'edit' | 'view';
        editing: TRow | null;
        /** add mode prefilled from this row (Duplicar, ingresos) */
        copyFrom: TRow | null;
        onOpenChange: (open: boolean) => void;
        onSubmit: (data: TInput) => Promise<void>;
        onReload: () => void;
        onSendInvoice?: () => void;
    onSendReminder?: () => void;
    }) => ReactNode;
};

export function LedgerListPage<TRow extends LedgerRowBase, TInput>({ config }: { config: LedgerListConfig<TRow, TInput> }) {
    const { user } = useAuth();
    const canMutate = user?.role === 'admin' || user?.role === 'billing';
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const page = parsePage(searchParams.get('page'));
    const perPage = parsePerPage(searchParams.get('per_page'));
    const urlSearch = searchParams.get('search') ?? '';
    const urlStatus = searchParams.get('status') ?? '';
    const urlInvoiceFilter = searchParams.get('invoice_filter') ?? '';
    const urlYear = searchParams.get('year') ?? '';
    const urlMonth = searchParams.get('month') ?? '';
    const urlProjectId = searchParams.get('project_id') ?? '';
    const urlClientId = searchParams.get('client_id') ?? '';

    const [searchInput, setSearchInput] = useState(urlSearch);
    const [rows, setRows] = useState<TRow[]>([]);
    const [meta, setMeta] = useState<BillingMeta | null>(null);
    const [loading, setLoading] = useState(true);
    const [tick, setTick] = useState(0);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [sheetMode, setSheetMode] = useState<'add' | 'edit' | 'view'>('add');
    const [editing, setEditing] = useState<TRow | null>(null);
    const [copyFrom, setCopyFrom] = useState<TRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<TRow | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [emitTarget, setEmitTarget] = useState<TRow | null>(null);
    const [confirmNoInvTarget, setConfirmNoInvTarget] = useState<TRow | null>(null);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [sendTarget, setSendTarget] = useState<TRow | null>(null);
    const [reminderTarget, setReminderTarget] = useState<TRow | null>(null);
    const asPayment = (r: TRow) => r as unknown as Payment;
    const [pdfBusyId, setPdfBusyId] = useState<number | null>(null);
    const [projectOptions, setProjectOptions] = useState<{ id: number; name: string }[]>([]);
    const [clientOptions, setClientOptions] = useState<{ id: number; name: string }[]>([]);

    const {
        list,
        create,
        update,
        remove,
        rowDate,
        rowTitle,
        titleColumnHeader,
        renderSheet,
        title,
        description,
        icon,
        searchPlaceholder,
        searchAriaLabel,
        addLabel,
        emptyLabel,
        deleteTitle,
        paginationAriaLabel,
        successCreate,
        successUpdate,
        successDelete,
    } = config;
    const isPayrollLayout = config.layout === 'payroll';
    const invoiceActions = Boolean(config.invoiceActions);
    const filters = useMemo((): Required<LedgerListFilters> => {
        const defaults: Required<LedgerListFilters> = isPayrollLayout
            ? { year: true, project: false, client: false, month: true, status: false, invoiceFilter: false }
            : invoiceActions
              ? { year: true, project: true, client: true, month: true, status: true, invoiceFilter: true }
              : { year: true, project: true, client: true, month: true, status: true, invoiceFilter: false };
        return { ...defaults, ...config.filters };
    }, [config.filters, invoiceActions, isPayrollLayout]);

    const selectable = canMutate && invoiceActions;
    // Solo lo visible: al filtrar o paginar, lo marcado que ya no se ve no cuenta.
    const selected = rows.filter((r) => selectedIds.includes(r.id));

    const yearNum = parseOptionalYear(urlYear);
    const monthNum = parseOptionalMonth(urlMonth);
    const projectIdNum = parseOptionalId(urlProjectId);
    const clientIdNum = parseOptionalId(urlClientId);

    const yearItems = useMemo(() => yearFilterItems(), []);

    const hasActiveFilters = Boolean(
        urlSearch ||
            (filters.status && urlStatus) ||
            (filters.invoiceFilter && urlInvoiceFilter) ||
            (filters.year && urlYear) ||
            (filters.month && urlMonth) ||
            (filters.project && urlProjectId) ||
            (filters.client && urlClientId),
    );

    const activeFilterCount = [
        filters.status && urlStatus,
        filters.invoiceFilter && urlInvoiceFilter,
        filters.year && urlYear,
        filters.month && urlMonth,
        filters.project && urlProjectId,
        filters.client && urlClientId,
    ].filter(Boolean).length;

    function clearFilters(includeSearch = true) {
        if (includeSearch) setSearchInput('');
        patch({
            ...(includeSearch ? { search: null } : {}),
            status: null,
            invoice_filter: null,
            year: null,
            month: null,
            project_id: null,
            client_id: null,
            page: '1',
        });
    }

    function reload() {
        setTick((t) => t + 1);
    }

    async function handleDownloadPdf(row: TRow) {
        setPdfBusyId(row.id);
        try {
            await downloadPaymentInvoice(row.id);
            toastSuccess(isPaymentIssued(row.status) ? 'PDF descargado' : 'Borrador PDF descargado');
        } catch (err) {
            toastError(err);
        } finally {
            setPdfBusyId(null);
        }
    }

    async function handleDownloadExpenseFile(row: TRow) {
        setPdfBusyId(row.id);
        try {
            await downloadExpenseFile(row.id, row.fileName ?? `gasto-${row.id}`);
            toastSuccess('PDF descargado');
        } catch (err) {
            toastError(err);
        } finally {
            setPdfBusyId(null);
        }
    }

    async function handleDownloadPayrollFile(row: TRow) {
        setPdfBusyId(row.id);
        try {
            await downloadPayrollFile(row.id, row.fileName ?? `nomina-${row.id}`);
            toastSuccess('Documento descargado');
        } catch (err) {
            toastError(err);
        } finally {
            setPdfBusyId(null);
        }
    }

    useEffect(() => {
        setSearchInput(urlSearch);
    }, [urlSearch]);

    // ponytail: API listPayrolls ignores status — drop leftover URL junk instead of a fake filter
    useEffect(() => {
        if (!isPayrollLayout || !searchParams.has('status')) return;
        setSearchParams(
            (prev) => {
                const p = new URLSearchParams(prev);
                p.delete('status');
                return p;
            },
            { replace: true },
        );
    }, [isPayrollLayout, searchParams, setSearchParams]);

    // ponytail: month without year is ignored by API for payments/expenses — clear orphan month
    useEffect(() => {
        if (isPayrollLayout || !searchParams.has('month') || searchParams.has('year')) return;
        setSearchParams(
            (prev) => {
                const p = new URLSearchParams(prev);
                p.delete('month');
                return p;
            },
            { replace: true },
        );
    }, [isPayrollLayout, searchParams, setSearchParams]);

    useEffect(() => {
        if (!filters.project && !filters.client) return;
        const ac = new AbortController();
        if (filters.project) {
            void listProjectOptions(ac.signal)
                .then(setProjectOptions)
                .catch(() => setProjectOptions([]));
        }
        if (filters.client) {
            void listClientOptions(ac.signal)
                .then(setClientOptions)
                .catch(() => setClientOptions([]));
        }
        return () => ac.abort();
    }, [filters.project, filters.client]);

    useEffect(() => {
        const t = setTimeout(() => {
            const next = searchInput.trim();
            if (next === urlSearch) return;
            setSearchParams(
                (prev) => {
                    const p = new URLSearchParams(prev);
                    if (next) p.set('search', next);
                    else p.delete('search');
                    p.set('page', '1');
                    p.set('per_page', String(perPage));
                    return p;
                },
                { replace: true },
            );
        }, 300);
        return () => clearTimeout(t);
    }, [searchInput, urlSearch, perPage, setSearchParams]);

    useEffect(() => {
        const ac = new AbortController();
        let cancelled = false;
        async function run() {
            setLoading(true);
            try {
                const res = await list(
                    {
                        search: urlSearch || undefined,
                        page,
                        perPage,
                        status: filters.status ? urlStatus || undefined : undefined,
                        // Income hides drafts by default (planned fixed payments); 'all' shows them.
                        // With an explicit Estado the default must not apply (Estado=Borrador + «sin borradores» = nothing).
                        invoiceFilter: filters.invoiceFilter
                            ? urlInvoiceFilter === 'all'
                                ? undefined
                                : urlInvoiceFilter || (urlStatus ? undefined : 'no_draft')
                            : undefined,
                        year: filters.year ? yearNum : undefined,
                        month: filters.month ? monthNum : undefined,
                        projectId: filters.project ? projectIdNum : undefined,
                        clientId: filters.client ? clientIdNum : undefined,
                    },
                    ac.signal,
                );
                if (cancelled) return;
                setRows(res.data);
                setMeta(res.meta);
            } catch (err) {
                if (cancelled) return;
                toastError(err);
                setRows([]);
                setMeta(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void run();
        return () => {
            cancelled = true;
            ac.abort();
        };
    }, [
        urlSearch,
        page,
        perPage,
        urlStatus,
        urlInvoiceFilter,
        yearNum,
        monthNum,
        projectIdNum,
        clientIdNum,
        tick,
        list,
        filters,
    ]);

    function patch(next: Record<string, string | null>) {
        setSearchParams((prev) => {
            const p = new URLSearchParams(prev);
            for (const [k, v] of Object.entries(next)) {
                if (v == null || v === '') p.delete(k);
                else p.set(k, v);
            }
            return p;
        });
    }

    async function handleSave(data: TInput) {
        if (sheetMode === 'view') return;
        if (sheetMode === 'edit' && editing) {
            await update(editing.id, data);
            toastSuccess(successUpdate);
        } else {
            await create(data);
            toastSuccess(successCreate);
        }
        setTick((n) => n + 1);
    }

    async function handleDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await remove(deleteTarget.id);
            setDeleteTarget(null);
            toastSuccess(successDelete);
            setTick((n) => n + 1);
        } catch (err) {
            toastError(err);
        } finally {
            setDeleting(false);
        }
    }

    const total = meta?.total ?? 0;
    const lastPage = meta?.last_page ?? 1;
    const currentPage = meta?.current_page ?? page;

    return (
        <>
            <ListPageShell
                title={title}
                description={description}
                icon={icon}
                above={<BillingTabs />}
                actions={
                    canMutate ? (
                        <Button
                            type="button"
                            className="w-full sm:w-auto"
                            onClick={() => {
                                setSheetMode('add');
                                setEditing(null);
                                setCopyFrom(null);
                                setSheetOpen(true);
                            }}
                        >
                            <Plus />
                            {addLabel}
                        </Button>
                    ) : null
                }
                toolbar={
                    <div className="flex flex-col gap-2 py-1 sm:flex-row sm:flex-wrap sm:items-end">
                        <div className="relative min-w-0 w-full flex-1 sm:min-w-[12rem] sm:flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="pl-9"
                                aria-label={searchAriaLabel}
                            />
                        </div>
                        <ToolbarFilters activeCount={activeFilterCount} onClear={() => clearFilters(false)}>
                            {filters.year ? (
                                <ToolbarSelect
                                    id="ledger-year"
                                    label="Año"
                                    fieldClassName="w-full sm:w-auto"
                                    items={[{ label: 'Todos los años', value: null }, ...yearItems]}
                                    value={yearNum ? String(yearNum) : null}
                                    onValueChange={(value) =>
                                        patch({
                                            year: value,
                                            month: value ? urlMonth || null : null,
                                            page: '1',
                                        })
                                    }
                                />
                            ) : null}
                            {filters.month ? (
                                <ToolbarSelect
                                    id="ledger-month"
                                    label="Mes"
                                    fieldClassName="w-full sm:w-auto"
                                    items={[
                                        { label: 'Todos', value: null },
                                        ...MONTH_FILTER_LABELS.map((label, i) => ({
                                            label,
                                            value: String(i + 1),
                                        })),
                                    ]}
                                    value={monthNum ? String(monthNum) : null}
                                    onValueChange={(value) => patch({ month: value, page: '1' })}
                                />
                            ) : null}
                            {filters.client ? (
                                <ToolbarField id="ledger-client" label="Cliente" className="w-full sm:w-44">
                                    <EntitySelect
                                        id="ledger-client"
                                        items={clientOptions}
                                        value={clientIdNum ?? null}
                                        allowClear
                                        placeholder="Todos"
                                        onValueChange={(id) =>
                                            patch({ client_id: id != null ? String(id) : null, page: '1' })
                                        }
                                    />
                                </ToolbarField>
                            ) : null}
                            {filters.project ? (
                                <ToolbarField id="ledger-project" label="Proyecto" className="w-full sm:w-44">
                                    <EntitySelect
                                        id="ledger-project"
                                        items={projectOptions}
                                        value={projectIdNum ?? null}
                                        allowClear
                                        placeholder="Todos"
                                        onValueChange={(id) =>
                                            patch({ project_id: id != null ? String(id) : null, page: '1' })
                                        }
                                    />
                                </ToolbarField>
                            ) : null}
                            {filters.status ? (
                                <ToolbarSelect
                                    id="ledger-status"
                                    label="Estado"
                                    fieldClassName="w-full sm:w-auto"
                                    items={[
                                        { label: 'Todos', value: null },
                                        ...LEDGER_STATUSES.filter((s) => s !== 'review' || !filters.invoiceFilter).map((status) => ({
                                            label: LEDGER_STATUS_LABELS[status],
                                            value: status,
                                        })),
                                    ]}
                                    value={urlStatus || null}
                                    onValueChange={(value) => patch({ status: value, page: '1' })}
                                />
                            ) : null}
                            {filters.invoiceFilter ? (
                                <ToolbarSelect
                                    id="invoice-filter"
                                    label="Factura"
                                    fieldClassName="w-full sm:w-auto"
                                    items={[
                                        { label: 'Sin borradores', value: null },
                                        ...INVOICE_FILTERS.map((f) => ({
                                            label: INVOICE_FILTER_LABELS[f],
                                            value: f,
                                        })),
                                    ]}
                                    value={
                                        INVOICE_FILTERS.includes(urlInvoiceFilter as InvoiceFilter)
                                            ? urlInvoiceFilter
                                            : null
                                    }
                                    onValueChange={(value) => patch({ invoice_filter: value, page: '1' })}
                                />
                            ) : null}
                            <ToolbarSelect
                                id="ledger-per-page"
                                label="Por página"
                                fieldClassName="w-full sm:w-auto"
                                items={PER_PAGE_OPTIONS.map((n) => ({ label: String(n), value: String(n) }))}
                                value={String(perPage)}
                                onValueChange={(value) => {
                                    if (value) patch({ per_page: value, page: '1' });
                                }}
                            />
                            {hasActiveFilters ? (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="hidden h-9 text-muted-foreground md:inline-flex"
                                    onClick={() => clearFilters()}
                                >
                                    Limpiar filtros
                                </Button>
                            ) : null}
                        </ToolbarFilters>
                    </div>
                }
            >
                {selectable ? (
                    <PaymentBulkBar
                        selected={selected as unknown as Payment[]}
                        onDone={() => {
                            setSelectedIds([]);
                            setTick((n) => n + 1);
                        }}
                    />
                ) : null}
                <div className="overflow-x-auto rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                {isPayrollLayout ? (
                                    <>
                                        <TableHead className="hidden sm:table-cell">Periodo</TableHead>
                                        <TableHead>{titleColumnHeader ?? 'Empleado'}</TableHead>
                                        <TableHead className="hidden sm:table-cell">Estado</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead className="w-12" />
                                    </>
                                ) : invoiceActions ? (
                                    <>
                                        {selectable ? (
                                            <TableHead className="w-10">
                                                <input
                                                    type="checkbox"
                                                    className="size-4 cursor-pointer accent-primary align-middle"
                                                    aria-label="Seleccionar todos"
                                                    checked={rows.length > 0 && selected.length === rows.length}
                                                    onChange={(e) => setSelectedIds(e.target.checked ? rows.map((r) => r.id) : [])}
                                                />
                                            </TableHead>
                                        ) : null}
                                        <TableHead className="hidden sm:table-cell">Nº Factura</TableHead>
                                        <TableHead className="hidden sm:table-cell">F. Factura</TableHead>
                                        <TableHead className="hidden md:table-cell">Proyecto</TableHead>
                                        <TableHead>Concepto</TableHead>
                                        <TableHead className="hidden sm:table-cell">Estado</TableHead>
                                        <TableHead className="hidden md:table-cell text-right">Base</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead className="w-12" />
                                    </>
                                ) : (
                                    <>
                                        <TableHead className="hidden sm:table-cell">F. Factura</TableHead>
                                        <TableHead>Descripción</TableHead>
                                        <TableHead className="hidden sm:table-cell">Proveedor</TableHead>
                                        <TableHead className="hidden md:table-cell">Proyecto</TableHead>
                                        <TableHead className="hidden sm:table-cell">Estado</TableHead>
                                        <TableHead className="hidden md:table-cell text-right">Base</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead className="w-12" />
                                    </>
                                )}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading &&
                                rows.length === 0 &&
                                Array.from({ length: 5 }).map((_, i) => (
                                    <TableRow key={i}>
                                        {isPayrollLayout ? (
                                            <>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-8" />
                                                </TableCell>
                                            </>
                                        ) : invoiceActions ? (
                                            <>
                                                {selectable ? <TableCell /> : null}
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-16" />
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden md:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden md:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-8" />
                                                </TableCell>
                                            </>
                                        ) : (
                                            <>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden md:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell className="hidden md:table-cell">
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-full" />
                                                </TableCell>
                                                <TableCell>
                                                    <Skeleton className="h-4 w-8" />
                                                </TableCell>
                                            </>
                                        )}
                                    </TableRow>
                                ))}
                            {!loading && total === 0 && (
                                <TableRow className="hover:bg-transparent">
                                    <TableCell
                                        colSpan={isPayrollLayout ? 5 : selectable ? 9 : 8}
                                        className="h-32 text-center text-muted-foreground"
                                    >
                                        {hasActiveFilters ? 'No hay resultados con estos filtros' : emptyLabel}
                                    </TableCell>
                                </TableRow>
                            )}
                            {rows.map((row) => (
                                <TableRow key={row.id} className={loading ? 'opacity-60' : undefined}>
                                    {isPayrollLayout ? (
                                        <>
                                            <TableCell className="hidden text-muted-foreground sm:table-cell">
                                                {rowDate(row) || '-'}
                                            </TableCell>
                                            <TableCell className="max-w-[12rem] min-w-0 font-medium text-foreground sm:max-w-[18rem]">
                                                <div className="min-w-0">
                                                    <div className="truncate">{rowTitle?.(row)}</div>
                                                    <p className="truncate text-xs text-muted-foreground sm:hidden">
                                                        {rowDate(row) || '-'}
                                                    </p>
                                                    <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden">
                                                        <Badge
                                                            variant="outline"
                                                            className={cn(
                                                                'w-fit font-normal',
                                                                row.status === 'paid'
                                                                    ? 'border-transparent bg-emerald-500/20 text-emerald-300'
                                                                    : row.status === 'pending'
                                                                      ? 'border-transparent bg-amber-500/20 text-amber-300'
                                                                      : 'border-transparent bg-muted text-muted-foreground',
                                                            )}
                                                        >
                                                            {PAYROLL_STATUS_LABELS[row.status as PayrollStatus] ?? '-'}
                                                        </Badge>
                                                        {!row.storageKey?.trim() ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="border-transparent bg-amber-500/15 font-normal text-amber-300"
                                                            >
                                                                Sin archivo
                                                            </Badge>
                                                        ) : null}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden sm:table-cell">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge
                                                        variant="outline"
                                                        className={cn(
                                                            'w-fit font-normal',
                                                            row.status === 'paid'
                                                                ? 'border-transparent bg-emerald-500/20 text-emerald-300'
                                                                : row.status === 'pending'
                                                                  ? 'border-transparent bg-amber-500/20 text-amber-300'
                                                                  : 'border-transparent bg-muted text-muted-foreground',
                                                        )}
                                                    >
                                                        {PAYROLL_STATUS_LABELS[row.status as PayrollStatus] ?? '-'}
                                                    </Badge>
                                                    {!row.storageKey?.trim() ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-transparent bg-amber-500/15 font-normal text-amber-300"
                                                        >
                                                            Sin archivo
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right font-medium text-foreground">
                                                {formatMoney(row.totalAmount)}
                                            </TableCell>
                                        </>
                                    ) : invoiceActions ? (
                                        <>
                                            {selectable ? (
                                                <TableCell>
                                                    <input
                                                        type="checkbox"
                                                        className="size-4 cursor-pointer accent-primary align-middle"
                                                        aria-label={`Seleccionar ${asPayment(row).concept ?? row.id}`}
                                                        checked={selectedIds.includes(row.id)}
                                                        onChange={(e) =>
                                                            setSelectedIds((ids) =>
                                                                e.target.checked ? [...ids, row.id] : ids.filter((id) => id !== row.id),
                                                            )
                                                        }
                                                    />
                                                </TableCell>
                                            ) : null}
                                            <TableCell className="hidden font-mono text-foreground whitespace-nowrap sm:table-cell">
                                                {isPaymentWithoutInvoice(row)
                                                    ? '-'
                                                    : row.invoiceNumber?.trim() || '-'}
                                            </TableCell>
                                            <TableCell className="hidden text-muted-foreground whitespace-nowrap sm:table-cell">
                                                {rowDate(row) || '-'}
                                            </TableCell>
                                            <TableCell
                                                className="hidden max-w-[10rem] truncate text-muted-foreground md:table-cell md:max-w-[12rem]"
                                                title={row.project?.name || undefined}
                                            >
                                                {row.project?.name || '-'}
                                            </TableCell>
                                            <TableCell
                                                className="max-w-[10rem] text-muted-foreground sm:max-w-[14rem]"
                                                title={row.concept?.trim() || row.project?.name || undefined}
                                            >
                                                <div className="min-w-0">
                                                    <p className="truncate font-medium text-foreground">
                                                        {row.concept?.trim() || '-'}
                                                    </p>
                                                    <p className="truncate text-xs text-muted-foreground sm:hidden">
                                                        {isPaymentWithoutInvoice(row)
                                                            ? 'Sin factura'
                                                            : row.invoiceNumber?.trim() || rowDate(row) || '-'}
                                                        {row.project?.name ? ` · ${row.project.name}` : ''}
                                                    </p>
                                                    <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden">
                                                        <LedgerStatusBadge status={row.status} />
                                                        <ScheduledBadge row={row} />
                                                        {isPaymentWithoutInvoice(row) ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="border-transparent bg-muted font-normal text-muted-foreground"
                                                            >
                                                                Sin factura
                                                            </Badge>
                                                        ) : null}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden sm:table-cell">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <LedgerStatusBadge status={row.status} />
                                                    <ScheduledBadge row={row} />
                                                    {isPaymentWithoutInvoice(row) ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-transparent bg-muted font-normal text-muted-foreground"
                                                        >
                                                            Sin factura
                                                        </Badge>
                                                    ) : null}
                                                    {isPaymentIssued(row.status) &&
                                                    !isPaymentWithoutInvoice(row) &&
                                                    !row.storageKey?.trim() ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-transparent bg-amber-500/15 font-normal text-amber-300"
                                                        >
                                                            Sin archivo
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden text-right text-muted-foreground md:table-cell">
                                                {formatMoney(row.baseAmount ?? 0)}
                                            </TableCell>
                                            <TableCell className="text-right font-medium text-foreground">
                                                {formatMoney(row.totalAmount)}
                                            </TableCell>
                                        </>
                                    ) : (
                                        <>
                                            <TableCell className="hidden text-muted-foreground whitespace-nowrap sm:table-cell">
                                                {rowDate(row) || '-'}
                                            </TableCell>
                                            <TableCell
                                                className="max-w-[10rem] font-medium text-foreground sm:max-w-[16rem]"
                                                title={row.description?.trim() || undefined}
                                            >
                                                <div className="min-w-0">
                                                    <p className="truncate">{row.description?.trim() || '-'}</p>
                                                    <p
                                                        className="truncate text-xs text-muted-foreground sm:hidden"
                                                        title={row.recipient?.trim() || undefined}
                                                    >
                                                        {row.recipient?.trim() || '-'}
                                                    </p>
                                                    <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden">
                                                        <LedgerStatusBadge status={row.status} />
                                                        {!row.storageKey?.trim() ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="border-transparent bg-amber-500/15 font-normal text-amber-300"
                                                            >
                                                                Sin archivo
                                                            </Badge>
                                                        ) : null}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell
                                                className="hidden max-w-[8rem] truncate text-muted-foreground sm:table-cell sm:max-w-[12rem]"
                                                title={row.recipient?.trim() || undefined}
                                            >
                                                {row.recipient?.trim() || '-'}
                                            </TableCell>
                                            <TableCell
                                                className="hidden max-w-[10rem] truncate text-muted-foreground md:table-cell md:max-w-[14rem]"
                                                title={row.project?.name || undefined}
                                            >
                                                {row.project?.name || '-'}
                                            </TableCell>
                                            <TableCell className="hidden sm:table-cell">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <LedgerStatusBadge status={row.status} />
                                                    {!row.storageKey?.trim() ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="border-transparent bg-amber-500/15 font-normal text-amber-300"
                                                        >
                                                            Sin archivo
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden text-right text-muted-foreground md:table-cell">
                                                {formatMoney(row.baseAmount ?? 0)}
                                            </TableCell>
                                            <TableCell className="text-right font-medium text-foreground">
                                                {formatMoney(row.totalAmount)}
                                            </TableCell>
                                        </>
                                    )}
                                    <TableCell>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger
                                                render={<Button variant="ghost" size="icon-sm" className="cursor-pointer" />}
                                            >
                                                <MoreHorizontal />
                                                <span className="sr-only">Acciones</span>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                {canMutate ? (
                                                    <>
                                                        <DropdownMenuItem
                                                            className="cursor-pointer"
                                                            onClick={() => {
                                                                setSheetMode('edit');
                                                                setEditing(row);
                                                                setCopyFrom(null);
                                                                setSheetOpen(true);
                                                            }}
                                                        >
                                                            <Pencil />
                                                            Editar
                                                        </DropdownMenuItem>
                                                        {invoiceActions ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => {
                                                                    setSheetMode('add');
                                                                    setEditing(null);
                                                                    setCopyFrom(row);
                                                                    setSheetOpen(true);
                                                                }}
                                                            >
                                                                <Copy />
                                                                Duplicar
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions && row.project ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => navigate(`/dashboard/billing/recurring?from=${row.id}`)}
                                                            >
                                                                <Repeat />
                                                                Hacer recurrente
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions && row.status === 'draft' && !isPaymentWithoutInvoice(row) ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => setEmitTarget(row)}
                                                            >
                                                                <FileWarning />
                                                                Emitir factura
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions && row.status === 'draft' ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => setConfirmNoInvTarget(row)}
                                                            >
                                                                <CircleCheck />
                                                                Confirmar cobro (sin factura)
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions &&
                                                        !(isPaymentWithoutInvoice(row) && isPaymentIssued(row.status)) ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                disabled={pdfBusyId === row.id}
                                                                onClick={() => void handleDownloadPdf(row)}
                                                            >
                                                                <Download />
                                                                {isPaymentIssued(row.status)
                                                                    ? 'Descargar PDF'
                                                                    : 'Vista borrador PDF'}
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {isPayrollLayout && row.storageKey?.trim() ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                disabled={pdfBusyId === row.id}
                                                                onClick={() => void handleDownloadPayrollFile(row)}
                                                            >
                                                                <Download />
                                                                Descargar PDF
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions ? null : !isPayrollLayout && row.storageKey?.trim() ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                disabled={pdfBusyId === row.id}
                                                                onClick={() => void handleDownloadExpenseFile(row)}
                                                            >
                                                                <Download />
                                                                Descargar PDF
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions &&
                                                        isPaymentIssued(row.status) &&
                                                        !isPaymentWithoutInvoice(row) ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => setSendTarget(row)}
                                                            >
                                                                <Mail />
                                                                Enviar al cliente
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {invoiceActions && canRemindPayment(asPayment(row)) ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => setReminderTarget(row)}
                                                            >
                                                                <BellRing />
                                                                Recordatorio de pago
                                                                {asPayment(row).reminderSentAt
                                                                    ? ` (último ${new Date(asPayment(row).reminderSentAt as string).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })})`
                                                                    : ''}
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        {(!invoiceActions ||
                                                            row.status === 'draft' ||
                                                            isPaymentWithoutInvoice(row)) && (
                                                            <DropdownMenuItem
                                                                variant="destructive"
                                                                className="cursor-pointer"
                                                                onClick={() => setDeleteTarget(row)}
                                                            >
                                                                <Trash2 />
                                                                Eliminar
                                                            </DropdownMenuItem>
                                                        )}
                                                    </>
                                                ) : (
                                                    <>
                                                        <DropdownMenuItem
                                                            className="cursor-pointer"
                                                            onClick={() => {
                                                                setSheetMode('view');
                                                                setEditing(row);
                                                                setCopyFrom(null);
                                                                setSheetOpen(true);
                                                            }}
                                                        >
                                                            <Eye />
                                                            Ver
                                                        </DropdownMenuItem>
                                                        {invoiceActions &&
                                                        !(isPaymentWithoutInvoice(row) && isPaymentIssued(row.status)) ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                disabled={pdfBusyId === row.id}
                                                                onClick={() => void handleDownloadPdf(row)}
                                                            >
                                                                <Download />
                                                                {isPaymentIssued(row.status)
                                                                    ? 'Descargar PDF'
                                                                    : 'Vista borrador PDF'}
                                                            </DropdownMenuItem>
                                                        ) : isPayrollLayout && row.storageKey?.trim() ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                disabled={pdfBusyId === row.id}
                                                                onClick={() => void handleDownloadPayrollFile(row)}
                                                            >
                                                                <Download />
                                                                Descargar PDF
                                                            </DropdownMenuItem>
                                                        ) : !isPayrollLayout && row.storageKey?.trim() ? (
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                disabled={pdfBusyId === row.id}
                                                                onClick={() => void handleDownloadExpenseFile(row)}
                                                            >
                                                                <Download />
                                                                Descargar PDF
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                    </>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>

                {total > 0 && (
                    <nav
                        aria-label={paginationAriaLabel}
                        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                        <p className="text-sm text-muted-foreground" aria-live="polite">
                            {meta?.from != null && meta?.to != null
                                ? `${meta.from}–${meta.to} de ${total}`
                                : `${total} en total`}
                            <span className="mx-2 text-border">·</span>
                            Página {currentPage} de {lastPage}
                        </p>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                className="min-w-24"
                                disabled={currentPage <= 1 || loading}
                                onClick={() => patch({ page: String(currentPage - 1) })}
                            >
                                <ChevronLeft />
                                Anterior
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                className="min-w-24"
                                disabled={currentPage >= lastPage || loading}
                                onClick={() => patch({ page: String(currentPage + 1) })}
                            >
                                Siguiente
                                <ChevronRight />
                            </Button>
                        </div>
                    </nav>
                )}
            </ListPageShell>

            {renderSheet({
                open: sheetOpen,
                mode: sheetMode,
                editing,
                copyFrom,
                onOpenChange: setSheetOpen,
                onSubmit: handleSave,
                onReload: reload,
                onSendInvoice:
                    canMutate &&
                    invoiceActions &&
                    editing &&
                    isPaymentIssued(editing.status) &&
                    !isPaymentWithoutInvoice(editing)
                        ? () => setSendTarget(editing)
                        : undefined,
                onSendReminder:
                    canMutate && invoiceActions && editing && canRemindPayment(asPayment(editing))
                        ? () => setReminderTarget(editing)
                        : undefined,
            })}

            {invoiceActions ? (
                <EmitPaymentDialog
                    open={Boolean(emitTarget)}
                    payment={(emitTarget as Payment | null) ?? null}
                    onOpenChange={(o) => {
                        if (!o) setEmitTarget(null);
                    }}
                    onEmitted={() => {
                        setEmitTarget(null);
                        reload();
                    }}
                />
            ) : null}

            {invoiceActions ? (
                <ConfirmWithoutInvoiceDialog
                    open={Boolean(confirmNoInvTarget)}
                    payment={(confirmNoInvTarget as Payment | null) ?? null}
                    onOpenChange={(o) => {
                        if (!o) setConfirmNoInvTarget(null);
                    }}
                    onConfirmed={() => {
                        setConfirmNoInvTarget(null);
                        reload();
                    }}
                />
            ) : null}

            {invoiceActions ? (
                <SendInvoiceDialog
                    open={Boolean(sendTarget)}
                    payment={(sendTarget as Payment | null) ?? null}
                    onOpenChange={(o) => {
                        if (!o) setSendTarget(null);
                    }}
                    onSent={() => {
                        setSendTarget(null);
                        reload();
                    }}
                />
            ) : null}

            {invoiceActions ? (
                <SendInvoiceDialog
                    kind="reminder"
                    open={Boolean(reminderTarget)}
                    payment={(reminderTarget as Payment | null) ?? null}
                    onOpenChange={(o) => {
                        if (!o) setReminderTarget(null);
                    }}
                    onSent={() => {
                        setReminderTarget(null);
                        reload();
                    }}
                />
            ) : null}

            <Dialog
                open={Boolean(deleteTarget)}
                onOpenChange={(o) => {
                    if (!o) setDeleteTarget(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{deleteTitle}</DialogTitle>
                        <DialogDescription>
                            Soft delete del registro ledger.
                            {invoiceActions && deleteTarget && isPaymentWithoutInvoice(deleteTarget)
                                ? ' No hay factura legal ni PDF que anular.'
                                : null}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            className="cursor-pointer"
                            onClick={() => setDeleteTarget(null)}
                            disabled={deleting}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            className="cursor-pointer"
                            onClick={() => void handleDelete()}
                            disabled={deleting}
                        >
                            {deleting ? 'Eliminando…' : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
