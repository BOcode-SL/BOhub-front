import { request, apiErrorMessage } from './api';

export type Client = {
    id: number;
    name: string;
    taxId: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    province: string | null;
    postalCode: string | null;
    country: string | null;
    notes: string | null;
    /** true = no se le envía el recordatorio semanal de cobro */
    skipPaymentReminders?: boolean;
    hasPendingInvoices?: boolean;
    createdAt?: string;
    updatedAt?: string;
};

export type ClientInput = {
    name: string;
    taxId?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    province?: string | null;
    postalCode?: string | null;
    country?: string | null;
    notes?: string | null;
    skipPaymentReminders?: boolean;
};

export type ClientsMeta = {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

export type PaginatedClients = {
    data: Client[];
    meta: ClientsMeta;
    links?: {
        first: string | null;
        last: string | null;
        prev: string | null;
        next: string | null;
    };
};

export async function listClients(
    params: {
        search?: string;
        page?: number;
        perPage?: number;
        sort?: string;
        hasPendingInvoices?: boolean;
    } = {},
    signal?: AbortSignal,
): Promise<PaginatedClients> {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.page) q.set('page', String(params.page));
    if (params.perPage) q.set('per_page', String(params.perPage));
    if (params.sort) q.set('sort', params.sort);
    if (params.hasPendingInvoices) q.set('has_pending_invoices', '1');
    const qs = q.toString();
    return request<PaginatedClients>(`/api/clients${qs ? `?${qs}` : ''}`, {
        signal,
    });
}

export async function getClient(id: number): Promise<Client> {
    return request<Client>(`/api/clients/${id}`, {});
}

export async function createClient(body: ClientInput): Promise<Client> {
    const created = await request<Client>('/api/clients', {
        method: 'POST',
        body,
    });
    invalidateClientOptionsCache();
    return created;
}

export async function updateClient(id: number, body: ClientInput): Promise<Client> {
    const updated = await request<Client>(`/api/clients/${id}`, {
        method: 'PUT',
        body,
    });
    invalidateClientOptionsCache();
    return updated;
}

export async function deleteClient(id: number): Promise<void> {
    await request<{ ok: boolean }>(`/api/clients/${id}`, {
        method: 'DELETE',
    });
    invalidateClientOptionsCache();
}

export function clientErrorMessage(err: unknown): string {
    return apiErrorMessage(err);
}

// 60s options cache for filters/sheets (/clients/options: all roles, unpaginated)
let clientOptionsCache: { at: number; data: Pick<Client, 'id' | 'name'>[] } | null = null;

export async function listClientOptions(signal?: AbortSignal): Promise<Pick<Client, 'id' | 'name'>[]> {
    if (clientOptionsCache && Date.now() - clientOptionsCache.at < 60_000) {
        return clientOptionsCache.data;
    }
    const data = await request<Pick<Client, 'id' | 'name'>[]>('/api/clients/options', { signal });
    clientOptionsCache = { at: Date.now(), data };
    return data;
}

export function invalidateClientOptionsCache(): void {
    clientOptionsCache = null;
}
