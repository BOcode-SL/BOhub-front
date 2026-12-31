import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Eye, LogOut, Pencil, Send, Trash2 } from 'lucide-react';
import { FormField } from '@/components/form-field';
import {
    FormPanel,
    FormPanelDescription,
    FormPanelHeader,
    FormPanelTitle,
    formPanelSheetDefault,
} from '@/components/responsive-form-panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFieldErrors, flattenFieldErrors } from '@/lib/api';
import type { Client } from '@/lib/clients';
import {
    createContact,
    deleteContact,
    inviteContact,
    listContacts,
    revokeContact,
    updateContact,
    type ClientContact,
    type InviteResult,
} from '@/lib/portal';
import { toastError, toastSuccess } from '@/lib/toast';

const EMPTY = { name: '', email: '', seesBilling: true };

/** Contactos con acceso al portal de un cliente (admin). */
export function PortalAccessPanel({ client, onClose }: { client: Client | null; onClose: () => void }) {
    const [contacts, setContacts] = useState<ClientContact[]>([]);
    const [form, setForm] = useState(EMPTY);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [link, setLink] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async (clientId: number) => {
        try {
            setContacts((await listContacts(clientId)).data);
        } catch (err) {
            toastError(err);
        }
    }, []);

    useEffect(() => {
        setContacts([]);
        setForm(EMPTY);
        setEditingId(null);
        setErrors({});
        setLink(null);
        if (client) void load(client.id);
    }, [client, load]);

    function showInvite(result: InviteResult) {
        setLink(result.inviteUrl);
        if (result.emailSent) toastSuccess('Invitación enviada');
        else toastError('No se pudo enviar el email. Copia el enlace y mándalo tú.');
    }

    async function run(action: () => Promise<unknown>) {
        if (!client) return;
        setBusy(true);
        try {
            await action();
            await load(client.id);
        } catch (err) {
            const fields = flattenFieldErrors(apiFieldErrors(err));
            setErrors(fields);
            toastError(err);
        } finally {
            setBusy(false);
        }
    }

    function onSubmit(e: FormEvent) {
        e.preventDefault();
        setErrors({});
        void run(async () => {
            if (editingId) {
                await updateContact(editingId, form);
                toastSuccess('Contacto actualizado');
            } else {
                showInvite(await createContact(client!.id, form));
            }
            setForm(EMPTY);
            setEditingId(null);
        });
    }

    return (
        <FormPanel open={client !== null} onOpenChange={(open) => !open && onClose()} contentClassName={`${formPanelSheetDefault} overflow-y-auto`}>
            <FormPanelHeader>
                <FormPanelTitle>Acceso al portal</FormPanelTitle>
                <FormPanelDescription>{client?.name}</FormPanelDescription>
            </FormPanelHeader>
            <div className="grid min-w-0 grid-cols-1 gap-4 p-4">
                {client && (
                    <Button variant="outline" nativeButton={false} render={<Link to={`/dashboard/clients/${client.id}/portal`} />}>
                        <Eye /> Ver como este cliente
                    </Button>
                )}

                <ul className="divide-y rounded-md border empty:hidden">
                    {contacts.map((c) => (
                        <li key={c.id} className="flex items-center gap-1 p-2 text-sm">
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-medium">{c.name}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {c.email} · {c.seesBilling ? 've facturas' : 'sin facturas'} ·{' '}
                                    {c.lastSeenAt ? `entró el ${new Date(c.lastSeenAt).toLocaleDateString('es-ES')}` : 'aún no ha entrado'}
                                </p>
                            </div>
                            <Button type="button" variant="ghost" size="icon-sm" title="Enviar invitación nueva" disabled={busy}
                                onClick={() => void run(async () => showInvite(await inviteContact(c.id)))}>
                                <Send /><span className="sr-only">Enviar invitación a {c.name}</span>
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" title="Editar" disabled={busy}
                                onClick={() => { setEditingId(c.id); setForm({ name: c.name, email: c.email, seesBilling: c.seesBilling }); setErrors({}); }}>
                                <Pencil /><span className="sr-only">Editar {c.name}</span>
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" title="Cerrar sesiones" disabled={busy}
                                onClick={() => void run(async () => { await revokeContact(c.id); toastSuccess('Sesiones y enlaces anulados'); })}>
                                <LogOut /><span className="sr-only">Cerrar sesiones de {c.name}</span>
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" title="Quitar acceso" className="text-destructive" disabled={busy}
                                onClick={() => {
                                    if (window.confirm(`¿Quitar el acceso a ${c.name}?`)) void run(() => deleteContact(c.id));
                                }}>
                                <Trash2 /><span className="sr-only">Quitar acceso a {c.name}</span>
                            </Button>
                        </li>
                    ))}
                </ul>

                {link && (
                    <div className="grid gap-2 rounded-md border p-3 text-sm">
                        <p className="text-muted-foreground">Enlace de un solo uso (7 días), por si quieres mandarlo por otro canal:</p>
                        <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Enlace de invitación" />
                        <Button type="button" variant="outline"
                            onClick={() => void navigator.clipboard.writeText(link).then(() => toastSuccess('Enlace copiado'), (err) => toastError(err))}>
                            Copiar enlace
                        </Button>
                    </div>
                )}

                <form onSubmit={onSubmit} noValidate className="grid gap-3">
                    <p className="font-medium">{editingId ? 'Editar contacto' : 'Añadir contacto'}</p>
                    <FormField id="contact-name" label="Nombre" error={errors.name}>
                        <Input id="contact-name" value={form.name} aria-invalid={!!errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </FormField>
                    <FormField id="contact-email" label="Email" error={errors.email}>
                        <Input id="contact-email" type="email" value={form.email} aria-invalid={!!errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    </FormField>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4 accent-primary" checked={form.seesBilling} onChange={(e) => setForm({ ...form, seesBilling: e.target.checked })} />
                        Ve facturas, pagos y contratos
                    </label>
                    <Button type="submit" disabled={busy}>{editingId ? 'Guardar' : 'Añadir e invitar'}</Button>
                    {editingId && (
                        <Button type="button" variant="ghost" onClick={() => { setEditingId(null); setForm(EMPTY); setErrors({}); }}>
                            Cancelar
                        </Button>
                    )}
                </form>
            </div>
        </FormPanel>
    );
}
