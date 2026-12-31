import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '@/auth/AuthContext';
import { AdminRoute, BillingRoute, BillingWriteRoute, OpsRoute, ProtectedRoute, PublicOnlyRoute } from '@/auth/RouteGuards';
import { AppLayout } from '@/components/layout/app-layout';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LoginPage } from '@/pages/LoginPage';
import { ClientsPage } from '@/pages/clients/ClientsPage';
import { ProjectsPage } from '@/pages/projects/ProjectsPage';
import { ProjectDetailPage } from '@/pages/projects/ProjectDetailPage';
import { BillingSummaryPage } from '@/pages/billing/BillingSummaryPage';
import { IncomePage } from '@/pages/billing/IncomePage';
import { RecurringInvoicesPage } from '@/pages/billing/RecurringInvoicesPage';
import { ExpensesPage } from '@/pages/billing/ExpensesPage';
import { PayrollsPage } from '@/pages/billing/PayrollsPage';
import { TaxFilingsPage } from '@/pages/billing/TaxFilingsPage';
import { BillingSettingsPage } from '@/pages/billing/BillingSettingsPage';
import { TimerPage } from '@/pages/timer/TimerPage';
import { MaintenancePage } from '@/pages/maintenance/MaintenancePage';
import { SubscriptionsPage } from '@/pages/subscriptions/SubscriptionsPage';
import { HomePage } from '@/pages/home/HomePage';
import { EmailsPage } from '@/pages/emails/EmailsPage';
import { EmailMessagesPage } from '@/pages/emails/EmailMessagesPage';
import { UsersPage } from '@/pages/users/UsersPage';
import { ContractsPage } from '@/pages/contracts/ContractsPage';
import { ContractDetailPage } from '@/pages/contracts/ContractDetailPage';
import { ContractEmailSettingsPage } from '@/pages/contracts/ContractEmailSettingsPage';
import { SignContractPage } from '@/pages/sign/SignContractPage';
import { InvitePage } from '@/pages/InvitePage';
import { PortalLinkPage, PortalLoginPage } from '@/pages/portal/PortalLoginPage';
import { PortalPage, PortalPreviewPage } from '@/pages/portal/PortalPage';
import { LeadsPage } from '@/pages/leads/LeadsPage';
import { WebsiteAnalysisListPage } from '@/pages/website-analysis/WebsiteAnalysisListPage';
import { WebsiteAnalysisReportPage } from '@/pages/website-analysis/WebsiteAnalysisReportPage';

/** Bookmarks: /app and /app/* → /dashboard/* */
function LegacyAppRedirect() {
    const { pathname, search, hash } = useLocation();
    const rest = pathname.replace(/^\/app/, '');
    return <Navigate to={`/dashboard${rest}${search}${hash}`} replace />;
}

export default function App() {
    return (
        <AuthProvider>
            <TooltipProvider>
                <Toaster >
                    <BrowserRouter>
                        <Routes>
                        <Route element={<PublicOnlyRoute />}>
                            <Route path="/login" element={<LoginPage />} />
                        </Route>

                        <Route path="/sign/:token" element={<SignContractPage />} />
                        <Route path="/invite/:token" element={<InvitePage />} />
                        <Route path="/portal" element={<PortalPage />} />
                        <Route path="/portal/entrar" element={<PortalLoginPage />} />
                        <Route path="/portal/entrar/:token" element={<PortalLinkPage />} />

                        <Route element={<ProtectedRoute />}>
                            <Route path="/dashboard" element={<AppLayout />}>
                                <Route element={<OpsRoute />}>
                                    <Route index element={<HomePage />} />
                                    <Route path="clients" element={<ClientsPage />} />
                                    <Route path="leads" element={<LeadsPage />} />
                                    <Route path="projects" element={<ProjectsPage />} />
                                    <Route path="projects/:id" element={<ProjectDetailPage />} />
                                    <Route path="timer" element={<TimerPage />} />
                                    <Route path="maintenance" element={<MaintenancePage />} />
                                    <Route path="subscriptions" element={<SubscriptionsPage />} />
                                    <Route path="website-analysis" element={<WebsiteAnalysisListPage />} />
                                    <Route path="website-analysis/:domain/*" element={<WebsiteAnalysisReportPage />} />
                                    <Route path="website-analysis/:domain" element={<WebsiteAnalysisReportPage />} />
                                    <Route path="website-analysis/*" element={<WebsiteAnalysisReportPage />} />
                                </Route>

                                <Route element={<BillingRoute />}>
                                    <Route path="billing" element={<BillingSummaryPage />} />
                                    <Route path="billing/income" element={<IncomePage />} />
                                    <Route path="billing/expenses" element={<ExpensesPage />} />
                                    <Route path="billing/payrolls" element={<PayrollsPage />} />
                                    <Route path="billing/taxes" element={<TaxFilingsPage />} />
                                    <Route element={<BillingWriteRoute />}>
                                        <Route path="billing/settings" element={<BillingSettingsPage />} />
                                        <Route path="billing/recurring" element={<RecurringInvoicesPage />} />
                                    </Route>
                                </Route>

                                <Route element={<AdminRoute />}>
                                    <Route path="emails" element={<EmailsPage />} />
                                    <Route path="emails/messages" element={<EmailMessagesPage />} />
                                    <Route path="contracts" element={<ContractsPage />} />
                                    <Route path="contracts/settings" element={<ContractEmailSettingsPage />} />
                                    <Route path="contracts/:id" element={<ContractDetailPage />} />
                                    <Route path="users" element={<UsersPage />} />
                                    <Route path="clients/:id/portal" element={<PortalPreviewPage />} />
                                </Route>
                            </Route>
                        </Route>

                        <Route path="/app/*" element={<LegacyAppRedirect />} />
                        <Route path="/app" element={<Navigate to="/dashboard" replace />} />
                        <Route path="/" element={<Navigate to="/dashboard" replace />} />
                        <Route path="*" element={<Navigate to="/dashboard" replace />} />
                        </Routes>
                    </BrowserRouter>
                </Toaster>
            </TooltipProvider>
        </AuthProvider>
    );
}
