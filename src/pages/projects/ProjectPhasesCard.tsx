import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { AppSelect } from '@/components/app-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { getPhases, savePhases, type Phase, type PhaseStatus } from '@/lib/portal';
import type { ProjectType } from '@/lib/projects';
import { toastError, toastSuccess } from '@/lib/toast';

const STATUS_ITEMS = [
    { label: 'Pendiente', value: 'pending' },
    { label: 'En curso', value: 'in_progress' },
    { label: 'Hecha', value: 'done' },
];

const BUILD = ['Briefing', 'Diseño', 'Desarrollo', 'Revisión', 'Publicación'];
const TEMPLATES: Partial<Record<ProjectType, string[]>> = {
    automation: ['Análisis', 'Desarrollo', 'Pruebas', 'Puesta en marcha'],
    ia: ['Análisis', 'Prototipo', 'Desarrollo', 'Pruebas', 'Puesta en marcha'],
    consulting: ['Diagnóstico', 'Propuesta', 'Acompañamiento'],
};

/** `key` estable en cliente: las fases nuevas aún no tienen id. */
type Row = Phase & { key: string };
const toRows = (phases: Phase[]): Row[] => phases.map((p) => ({ ...p, key: String(p.id) }));
const newRow = (name: string): Row => ({ name, status: 'pending', key: crypto.randomUUID() });

export function ProjectPhasesCard({ projectId, type }: { projectId: number; type: ProjectType }) {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getPhases(projectId)
            .then((d) => {
                if (cancelled) return;
                setRows(toRows(d.phases));
                setMessage(d.message ?? '');
            })
            .catch((err) => toastError(err));
        return () => {
            cancelled = true;
        };
    }, [projectId]);

    if (rows === null) return null;

    const patch = (i: number, next: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...next } : r)));
    const move = (i: number, by: number) => {
        const next = [...rows];
        [next[i], next[i + by]] = [next[i + by], next[i]];
        setRows(next);
    };

    async function save() {
        if (rows!.some((r) => !r.name.trim())) {
            toastError('Todas las fases necesitan nombre.');
            return;
        }
        setSaving(true);
        try {
            const d = await savePhases(
                projectId,
                message.trim() || null,
                rows!.map(({ id, name, status, dueOn }) => ({ id, name: name.trim(), status, dueOn: dueOn || null })),
            );
            setRows(toRows(d.phases));
            setMessage(d.message ?? '');
            toastSuccess('Fases guardadas');
        } catch (err) {
            toastError(err);
        } finally {
            setSaving(false);
        }
    }

    return (
        <Card className="gap-3 py-4">
            <CardHeader className="px-4">
                <CardTitle>Portal de cliente</CardTitle>
                <CardDescription>El cliente ve estas fases y el mensaje. Nada se publica hasta guardar.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 px-4">
                {rows.map((row, i) => (
                    <div key={row.key} className="flex flex-wrap items-center gap-2">
                        <Input className="min-w-40 flex-1" value={row.name} maxLength={120} aria-label={`Nombre de la fase ${i + 1}`}
                            onChange={(e) => patch(i, { name: e.target.value })} />
                        <AppSelect className="w-36" aria-label={`Estado de la fase ${i + 1}`} items={STATUS_ITEMS} value={row.status}
                            onValueChange={(v) => v && patch(i, { status: v as PhaseStatus })} />
                        <Input type="date" className="w-40" value={row.dueOn ?? ''} aria-label={`Fecha prevista de la fase ${i + 1}`}
                            title="Previsión de finalización" onChange={(e) => patch(i, { dueOn: e.target.value })} />
                        <Button type="button" variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => move(i, -1)}>
                            <ArrowUp /><span className="sr-only">Subir</span>
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                            <ArrowDown /><span className="sr-only">Bajar</span>
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                            <Trash2 /><span className="sr-only">Quitar fase</span>
                        </Button>
                    </div>
                ))}
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={() => setRows([...rows, newRow('')])}>
                        <Plus /> Añadir fase
                    </Button>
                    {rows.length === 0 && (
                        <Button type="button" variant="outline" onClick={() => setRows((TEMPLATES[type] ?? BUILD).map(newRow))}>
                            Usar plantilla
                        </Button>
                    )}
                </div>
                <Textarea value={message} maxLength={2000} rows={3} aria-label="Mensaje para el cliente"
                    placeholder="Mensaje para el cliente (opcional)" onChange={(e) => setMessage(e.target.value)} />
                <Button type="button" className="justify-self-start" disabled={saving} onClick={() => void save()}>
                    {saving ? 'Guardando…' : 'Guardar'}
                </Button>
            </CardContent>
        </Card>
    );
}
