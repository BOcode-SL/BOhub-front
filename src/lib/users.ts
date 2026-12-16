import { request, apiErrorMessage, ensureCsrf } from './api';

export type UserRole = 'admin' | 'employee' | 'billing' | 'accountant';

export const USER_ROLES: UserRole[] = ['admin', 'employee', 'billing', 'accountant'];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
    admin: 'Administrador',
    employee: 'Empleado',
    billing: 'Facturación',
    accountant: 'Gestoría',
};

export type HubUser = {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    avatarUrl: string | null;
    employeeName?: string | null;
    dni?: string | null;
    category?: string | null;
    /** Invitado que aún no ha puesto contraseña. */
    pending?: boolean;
    createdAt?: string;
    updatedAt?: string;
};

export type UserInput = {
    name: string;
    email: string;
    password?: string;
    /** Al crear sin contraseña: usuario invitado (se genera enlace). */
    invite?: boolean;
    role: UserRole;
    avatarUrl?: string | null;
    employeeName?: string | null;
    dni?: string | null;
    category?: string | null;
};

export type UsersMeta = {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

export type PaginatedUsers = {
    data: HubUser[];
    meta: UsersMeta;
};

export function homePathForRole(role: string): string {
    return role === 'billing' || role === 'accountant' ? '/dashboard/billing' : '/dashboard';
}

export async function listUsers(
    params: {
        search?: string;
        page?: number;
        perPage?: number;
    } = {},
    signal?: AbortSignal,
): Promise<PaginatedUsers> {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.page) q.set('page', String(params.page));
    if (params.perPage) q.set('per_page', String(params.perPage));
    const qs = q.toString();
    return request<PaginatedUsers>(`/api/users${qs ? `?${qs}` : ''}`, { signal });
}

export async function getUser(id: number): Promise<HubUser> {
    return request<HubUser>(`/api/users/${id}`, {});
}

/** `inviteUrl` solo llega al crear un usuario sin contraseña (o al regenerar el enlace). */
export async function createUser(body: UserInput): Promise<HubUser & { inviteUrl?: string }> {
    return request<HubUser & { inviteUrl?: string }>('/api/users', { method: 'POST', body });
}

export async function inviteUser(id: number): Promise<{ inviteUrl: string }> {
    return request<{ inviteUrl: string }>(`/api/users/${id}/invite`, { method: 'POST' });
}

/** Público: datos del invitado (404 si el enlace no vale o caducó). */
export async function getInvite(token: string): Promise<{ name: string; email: string }> {
    return request<{ name: string; email: string }>(`/api/invite/${encodeURIComponent(token)}`, {});
}

/** Público: fija la contraseña y deja la sesión iniciada. */
export async function acceptInvite(token: string, password: string, passwordConfirmation: string): Promise<{ role: string }> {
    await ensureCsrf();
    const { user } = await request<{ user: { role: string } }>(`/api/invite/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: { password, password_confirmation: passwordConfirmation },
    });
    return user;
}

export async function updateUser(id: number, body: UserInput): Promise<HubUser> {
    return request<HubUser>(`/api/users/${id}`, { method: 'PUT', body });
}

export async function deleteUser(id: number): Promise<void> {
    await request<{ ok: boolean }>(`/api/users/${id}`, { method: 'DELETE' });
}

export function userErrorMessage(err: unknown): string {
    return apiErrorMessage(err);
}
