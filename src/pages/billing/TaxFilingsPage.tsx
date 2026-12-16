import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, Eye, Landmark, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { ListPageShell } from '@/components/list-page-shell';
import { ToolbarFilters } from '@/components/toolbar-filters';
import { ToolbarSelect } from '@/components/toolbar-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
    TAX_MODELS,
    TAX_MODEL_LABELS,
    TAX_STATUSES,
    TAX_STATUS_LABELS,
    createTaxFiling,
    deleteTaxFiling,
    downloadTaxFilingFile,
    formatMoney,
    listTaxFilings,
    updateTaxFiling,
    type BillingMeta,
    type TaxFiling,
    type TaxFilingInput,
    type TaxFilingStatus,
} from '@/lib/billing';
import { toastError, toastSuccess } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { BillingTabs } from '@/pages/billing/BillingTabs';
import { TaxFilingSheet } from '@/pages/billing/TaxFilingSheet';

const STATUS_BADGE: Record<TaxFilingStatus, string> = {
    pending: 'border-transparent bg-amber-500/15 text-amber-300',
    filed: 'border-transparent bg-sky-500/20 text-sky-300',
};

const PER_PAGE = 15;
const thisYear = new Date().getFullYear();
const yearItems = Array.from({ length: 6 }, (_, i) => ({ label: String(thisYear - i), value: String(thisYear - i) }));

function formatDate(v?: string | null): string {
    return v ? v.split('-').reverse().join('/') : '-';
}

export function TaxFilingsPage() {
    const { user } = useAuth();
    const canMutate = user?.role === 'admin' || user?.role === 'billing';
    const [searchParams, setSearchParams] = useSearchParams();
    const year = searchParams.get('year') ?? '';
    const model = searchParams.get('model') ?? '';
    const status = searchParams.get('status') ?? '';
    const page = Math.max(1, Number(searchParams.get('page')) || 1);

    const [rows, setRows] = useState<TaxFiling[]>([]);
    const [meta, setMeta] = useState<BillingMeta | null>(null);
    const [loading, setLoading] = useState(true);
    const [tick, setTick] = useState(0);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [sheetMode, setSheetMode] = useState<'add' | 'edit' | 'view'>('add');
    const [editing, setEditing] = useState<TaxFiling | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<TaxFiling | null>(null);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        const ac = new AbortController();
        setLoading(true);
        void listTaxFilings(
            { year: year ? Number(year) : undefined, model, status, page, perPage: PER_PAGE },
            ac.signal,
        )
            .then((res) => {
                setRows(res.data);
                setMeta(res.meta);
            })
            .catch((err) => {
                if (err instanceof DOMException && err.name === 'AbortError') return;
                toastError(err);
            })
            .finally(() => {
                if (!ac.signal.aborted) setLoading(false);
            });
        return () => ac.abort();
    }, [year, model, status, page, tick]);

    function patch(next: Record<string, string | null>) {
        const p = new URLSearchParams(searchParams);
        for (const [k, v] of Object.entries(next)) {
            if (v) p.set(k, v);
            else p.delete(k);
        }
        if (!('page' in next)) p.delete('page');
        setSearchParams(p, { replace: true });
    }

    const activeCount = [year, model, status].filter(Boolean).length;

    async function handleSubmit(data: TaxFilingInput) {
        if (sheetMode === 'edit' && editing) {
            await updateTaxFiling(editing.id, data);
            toastSuccess('Declaración actualizada');
        } else {
            await createTaxFiling(data);
            toastSuccess('Declaración creada');
        }
        setTick((n) => n + 1);
    }

    async function handleDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await deleteTaxFiling(deleteTarget.id);
            setDeleteTarget(null);
            toastSuccess('Declaración eliminada');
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
                title="Impuestos"
                description="Declaraciones presentadas a la AEAT (no cuentan como gasto)."
                icon={Landmark}
                above={<BillingTabs />}
                actions={
                    canMutate ? (
                        <Button
                            type="button"
                            className="w-full sm:w-auto"
                            onClick={() => {
                                setSheetMode('add');
                                setEditing(null);
                                setSheetOpen(true);
                            }}
                        >
                            <Plus />
                            Añadir declaración
                        </Button>
                    ) : null
                }
                toolbar={
                    <div className="flex flex-col gap-2 py-1 sm:flex-row sm:flex-wrap sm:items-end">
                        <ToolbarFilters
                            activeCount={activeCount}
                            onClear={() => setSearchParams({}, { replace: true })}
                        >
                            <ToolbarSelect
                                id="tax-year"
                                label="Año"
                                fieldClassName="w-full sm:w-auto"
                                items={[{ label: 'Todos los años', value: null }, ...yearItems]}
                                value={year || null}
                                onValueChange={(v) => patch({ year: v })}
                            />
                            <ToolbarSelect
                                id="tax-model"
                                label="Modelo"
                                fieldClassName="w-full sm:w-auto"
                                items={[
                                    { label: 'Todos los modelos', value: null },
                                    ...TAX_MODELS.map((m) => ({ label: TAX_MODEL_LABELS[m], value: m })),
                                ]}
                                value={model || null}
                                onValueChange={(v) => patch({ model: v })}
                            />
                            <ToolbarSelect
                                id="tax-status"
                                label="Estado"
                                fieldClassName="w-full sm:w-auto"
                                items={[
                                    { label: 'Todos los estados', value: null },
                                    ...TAX_STATUSES.map((s) => ({ label: TAX_STATUS_LABELS[s], value: s })),
                                ]}
                                value={status || null}
                                onValueChange={(v) => patch({ status: v })}
                            />
                        </ToolbarFilters>
                    </div>
                }
            >
                <div className="overflow-x-auto rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead>Modelo</TableHead>
                                <TableHead>Periodo</TableHead>
                                <TableHead className="text-right">Importe</TableHead>
                                <TableHead className="hidden sm:table-cell">Estado</TableHead>
                                <TableHead className="hidden md:table-cell">Presentada</TableHead>
                                <TableHead className="hidden md:table-cell">Pagada</TableHead>
                                <TableHead className="w-12" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading && rows.length === 0
                                ? Array.from({ length: 4 }).map((_, i) => (
                                      <TableRow key={i}>
                                          {Array.from({ length: 7 }).map((__, j) => (
                                              <TableCell key={j} className={j >= 3 && j <= 5 ? 'hidden sm:table-cell' : undefined}>
                                                  <Skeleton className="h-4 w-full" />
                                              </TableCell>
                                          ))}
                                      </TableRow>
                                  ))
                                : null}
                            {!loading && rows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                                        {activeCount > 0 ? 'No hay resultados con estos filtros' : 'No hay declaraciones'}
                                    </TableCell>
                                </TableRow>
                            ) : null}
                            {rows.map((row) => {
                                const amount = Number(row.amount);
                                return (
                                    <TableRow key={row.id} className={loading ? 'opacity-60' : undefined}>
                                        <TableCell className="max-w-[12rem] font-medium text-foreground">
                                            <div className="truncate" title={TAX_MODEL_LABELS[row.model]}>
                                                {TAX_MODEL_LABELS[row.model]}
                                            </div>
                                            <Badge
                                                variant="outline"
                                                className={cn('mt-1 w-fit font-normal sm:hidden', STATUS_BADGE[row.status])}
                                            >
                                                {TAX_STATUS_LABELS[row.status]}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-muted-foreground">
                                            {row.year} · {row.period === 'anual' ? 'Anual' : row.period}
                                        </TableCell>
                                        <TableCell
                                            className={cn(
                                                'whitespace-nowrap text-right font-medium',
                                                amount < 0 ? 'text-emerald-300' : 'text-foreground',
                                            )}
                                            title={amount < 0 ? 'A devolver o compensar' : undefined}
                                        >
                                            {formatMoney(amount)}
                                        </TableCell>
                                        <TableCell className="hidden sm:table-cell">
                                            <Badge variant="outline" className={cn('w-fit font-normal', STATUS_BADGE[row.status])}>
                                                {TAX_STATUS_LABELS[row.status]}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                                            {formatDate(row.filedOn)}
                                        </TableCell>
                                        <TableCell className="hidden md:table-cell">
                                            {row.paid ? (
                                                <Badge variant="outline" className="w-fit border-transparent bg-emerald-500/20 font-normal text-emerald-300">
                                                    Sí
                                                </Badge>
                                            ) : (
                                                <span className="text-muted-foreground">No</span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger
                                                    render={<Button variant="ghost" size="icon-sm" className="cursor-pointer" />}
                                                >
                                                    <MoreHorizontal />
                                                    <span className="sr-only">Acciones</span>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem
                                                        className="cursor-pointer"
                                                        onClick={() => {
                                                            setSheetMode(canMutate ? 'edit' : 'view');
                                                            setEditing(row);
                                                            setSheetOpen(true);
                                                        }}
                                                    >
                                                        {canMutate ? <Pencil /> : <Eye />}
                                                        {canMutate ? 'Editar' : 'Ver'}
                                                    </DropdownMenuItem>
                                                    {row.storageKey ? (
                                                        <DropdownMenuItem
                                                            className="cursor-pointer"
                                                            onClick={() =>
                                                                void downloadTaxFilingFile(row.id, row.fileName ?? undefined).catch(toastError)
                                                            }
                                                        >
                                                            <Download />
                                                            Descargar justificante
                                                        </DropdownMenuItem>
                                                    ) : null}
                                                    {canMutate ? (
                                                        <DropdownMenuItem
                                                            className="cursor-pointer text-destructive"
                                                            onClick={() => setDeleteTarget(row)}
                                                        >
                                                            <Trash2 />
                                                            Eliminar
                                                        </DropdownMenuItem>
                                                    ) : null}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>

                {total > 0 && (
                    <nav
                        aria-label="Paginación declaraciones"
                        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                        <p className="text-sm text-muted-foreground" aria-live="polite">
                            {meta?.from != null && meta?.to != null ? `${meta.from}–${meta.to} de ${total}` : `${total} en total`}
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

            <TaxFilingSheet
                open={sheetOpen}
                mode={sheetMode}
                editing={editing}
                onOpenChange={setSheetOpen}
                onSubmit={handleSubmit}
            />

            <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>¿Eliminar declaración?</DialogTitle>
                        <DialogDescription>
                            {deleteTarget
                                ? `${TAX_MODEL_LABELS[deleteTarget.model]} · ${deleteTarget.year} ${deleteTarget.period}. Se borra también su justificante.`
                                : null}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" className="cursor-pointer" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                            Cancelar
                        </Button>
                        <Button variant="destructive" className="cursor-pointer" onClick={() => void handleDelete()} disabled={deleting}>
                            {deleting ? 'Eliminando…' : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
