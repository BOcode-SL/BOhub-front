import { useState, type ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormPanel, FormPanelFooter, FormPanelHeader, FormPanelTitle } from '@/components/responsive-form-panel';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

type Props = {
    /** Filtros activos (sin contar la búsqueda): se muestra en el botón móvil. */
    activeCount: number;
    /** Si se pasa, el drawer móvil muestra «Limpiar» (siempre, deshabilitado sin filtros: la altura del drawer no debe cambiar). */
    onClear?: () => void;
    /** Clases del contenedor en escritorio. */
    className?: string;
    children: ReactNode;
};

/** Escritorio: filtros en línea. Móvil: un solo botón «Filtros (n)» que abre un drawer con todos. */
export function ToolbarFilters({ activeCount, onClear, className, children }: Props) {
    const isMobile = useIsMobile();
    const [open, setOpen] = useState(false);

    if (!isMobile) return <div className={cn('flex w-full flex-wrap items-end gap-2', className)}>{children}</div>;

    return (
        <>
            <Button type="button" variant="outline" className="w-full" onClick={() => setOpen(true)}>
                <SlidersHorizontal aria-hidden />
                Filtros
                {activeCount > 0 ? (
                    <span className="ml-1 rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                        {activeCount}
                    </span>
                ) : null}
            </Button>
            <FormPanel open={open} onOpenChange={setOpen}>
                <FormPanelHeader>
                    <FormPanelTitle>Filtros</FormPanelTitle>
                </FormPanelHeader>
                <div className="flex flex-col gap-3 px-4 pt-3">{children}</div>
                <FormPanelFooter>
                    {onClear ? (
                        <Button
                            type="button"
                            variant="ghost"
                            className="w-full text-muted-foreground"
                            disabled={activeCount === 0}
                            onClick={onClear}
                        >
                            Limpiar filtros
                        </Button>
                    ) : null}
                    <Button type="button" className="w-full" onClick={() => setOpen(false)}>
                        Ver resultados
                    </Button>
                </FormPanelFooter>
            </FormPanel>
        </>
    );
}
