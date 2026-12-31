import { ApiError, ensureCsrf, getBaseUrl, request } from '@/lib/api';

export type PhaseStatus = 'pending' | 'in_progress' | 'done';
export type Phase = { id?: number; name: string; status: PhaseStatus; doneOn?: string | null; dueOn?: string | null };

export type PortalProject = {
    id: number;
    name: string;
    /** null cuando el proyecto tiene fases. */
    status: string | null;
    message: string | null;
    messageAt: string | null;
    phases: Phase[];
};

export type PortalInvoice = {
    id: number;
    number: string | null;
    date: string | null;
    concept: string | null;
    project: string | null;
    status: 'pending' | 'partially_paid' | 'paid';
    total: string;
    remaining: string;
    hasPdf: boolean;
};

export type PortalData = {
    contact: { name: string; email: string } | null;
    clientName: string;
    projects: PortalProject[];
    billing: {
        fiscal: { name: string; taxId: string | null; address: string };
        bank: { iban: string | null; name: string | null };
        pendingTotal: string;
        invoices: PortalInvoice[];
        upcoming: { date: string; concept: string | null; project: string | null; total: string }[];
    } | null;
    contracts: { id: number; title: string; signed: boolean; signedAt: string | null }[] | null;
};

export type ClientContact = {
    id: number;
    name: string;
    email: string;
    seesBilling: boolean;
    lastSeenAt: string | null;
};

export type ContactInput = { name: string; email: string; seesBilling: boolean };
export type InviteResult = { inviteUrl: string; emailSent: boolean };

async function post<T>(path: string, body?: unknown): Promise<T> {
    await ensureCsrf();
    return request<T>(path, { method: 'POST', body });
}

// Portal (cliente)
export const requestPortalLink = (email: string) => post('/api/portal/link', { email });
export const getPortalLink = (token: string) => request<{ name: string }>(`/api/portal/link/${encodeURIComponent(token)}`);
export const consumePortalLink = (token: string) => post(`/api/portal/link/${encodeURIComponent(token)}`);
export const portalLogout = () => post('/api/portal/logout');
export const getPortalData = () => request<PortalData>('/api/portal/data');

export async function downloadPortalPdf(kind: 'invoices' | 'contracts', id: number, fileName: string): Promise<void> {
    const res = await fetch(`${getBaseUrl()}/api/portal/${kind}/${id}/pdf`, {
        credentials: 'include',
        headers: { Accept: 'application/pdf,application/json', 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) throw new ApiError('No se pudo descargar el documento.', res.status);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
}

// Equipo
export const listContacts = (clientId: number) => request<{ data: ClientContact[] }>(`/api/clients/${clientId}/contacts`);
export const createContact = (clientId: number, input: ContactInput) =>
    post<ClientContact & InviteResult>(`/api/clients/${clientId}/contacts`, input);
export const updateContact = (id: number, input: ContactInput) =>
    request<ClientContact>(`/api/contacts/${id}`, { method: 'PUT', body: input });
export const deleteContact = (id: number) => request(`/api/contacts/${id}`, { method: 'DELETE' });
export const inviteContact = (id: number) => post<InviteResult>(`/api/contacts/${id}/invite`);
export const revokeContact = (id: number) => post(`/api/contacts/${id}/revoke`);
export const getPortalPreview = (clientId: number) => request<PortalData>(`/api/clients/${clientId}/portal-preview`);

export const getPhases = (projectId: number) =>
    request<{ message: string | null; phases: Phase[] }>(`/api/projects/${projectId}/phases`);
export const savePhases = (projectId: number, message: string | null, phases: Phase[]) =>
    request<{ message: string | null; phases: Phase[] }>(`/api/projects/${projectId}/phases`, {
        method: 'PUT',
        body: { message, phases },
    });
