import { NavLink } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { cn } from '@/lib/utils';

const tabs = [
    { to: '/dashboard/billing', end: true, label: 'Resumen' },
    { to: '/dashboard/billing/income', label: 'Ingresos' },
    { to: '/dashboard/billing/recurring', label: 'Recurrentes' },
    { to: '/dashboard/billing/expenses', label: 'Gastos' },
    { to: '/dashboard/billing/payrolls', label: 'Nóminas' },
    { to: '/dashboard/billing/taxes', label: 'Impuestos' },
    { to: '/dashboard/billing/settings', label: 'Configuración' },
] as const;

export function BillingTabs() {
    const { user } = useAuth();
    // La gestoría navega por el menú lateral: sin pestañas.
    if (user?.role === 'accountant') return null;

    return (
        <nav aria-label="Secciones de facturación" className="flex flex-wrap gap-2 border-b border-border pb-3">
            {tabs.map((tab) => (
                <NavLink
                    key={tab.to}
                    to={tab.to}
                    end={'end' in tab ? tab.end : false}
                    className={({ isActive }) =>
                        cn(
                            'cursor-pointer rounded-md px-3 py-1.5 text-sm transition-colors duration-200',
                            'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none',
                            isActive
                                ? 'bg-sidebar-accent font-medium text-primary'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )
                    }
                >
                    {tab.label}
                </NavLink>
            ))}
        </nav>
    );
}
