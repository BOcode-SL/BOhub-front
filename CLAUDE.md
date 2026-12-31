# CLAUDE.md — BOhub-front

> React SPA for BOhub. **Start here** before changing frontend code.

## Quick start

```bash
# API must be up on :8000
pnpm i
cp .env.example .env   # VITE_API_URL=http://localhost:8000
pnpm dev               # http://localhost:5173
```

Prod: `https://hub.bocode.es` · API: `https://api.hub.bocode.es` (GitHub Actions → FTP Hostinger, solo `master`)
Test: `https://hub-test.bocode.es` · API: `https://api.hub-test.bocode.es` (Dokploy con `Dockerfile`, push a `test`; detalle en el `CLAUDE.md` de la carpeta BOhub)

## Stack

- React 19 + Vite + TypeScript
- Tailwind + **shadcn/ui** (Base UI button primitive OK)
- React Router
- Recharts via shadcn `chart` (Home pie + Timer Analytics)
- Tokens BOcode: `--primary #ccff00`, `--background #1a1d1e`, `--primary-foreground #24292a`
- Font: Rubik

## Layout (where things live)

```text
src/
  App.tsx                 # routes — read first
  auth/                   # AuthContext, RouteGuards
  components/
    ui/                   # shadcn primitives (button, card, table, chart…)
    layout/               # sidebar, AppLayout
    list-page-shell.tsx   # standard list page Card+toolbar
  lib/                    # API clients (one file per domain)
  pages/
    home/                 # dashboard home (reference UI)
    clients|projects|billing|timer|emails|contracts|sign|maintenance|subscriptions|users/
  index.css               # design tokens
```

## Routes (all under `/dashboard`)

| Path                          | Page                                        | Roles           |
| ----------------------------- | ------------------------------------------- | --------------- |
| `/login`                      | Login                                       | public          |
| `/sign/:token`                | Firma SES (sin login, sin CSRF)             | public          |
| `/invite/:token`              | Invitado elige contraseña y entra (cierra la sesión previa del navegador) | public |
| `/portal`, `/portal/entrar[/:token]` | Portal de cliente (sin login de equipo; `pages/portal/`, `lib/portal.ts`) | cliente |
| `/dashboard/clients/:id/portal` | Vista previa del portal (acceso: Clientes → menú → Portal) | admin |
| `/dashboard`                  | Home (widgets + charts)                     | admin, employee |
| `/dashboard/clients`          | Clients CRUD                                | admin, employee |
| `/dashboard/leads`            | Leads list + sheet                          | admin, employee |
| `/dashboard/projects`         | Projects list                               | admin, employee |
| `/dashboard/projects/:id`     | Project detail (Resumen/Config; Horas+Pagos = admin) | admin, employee |
| `/dashboard/billing`          | Billing summary (quarter default) + KPIs + chart + Exportar para gestoría (mes completo, todo-o-nada: paso 2 = comprobación de archivos) | admin, billing, accountant |
| `/dashboard/billing/income`   | Payments (admin+billing mutate). Installments. | admin, billing, accountant (lectura) |
| `/dashboard/billing/recurring` | Facturas recurrentes (`RecurringInvoicesPage`; «Hacer recurrente» desde Ingresos con `?from=id`). Acciones en lote (emitir, marcar pagadas, eliminar) en Ingresos y Proyecto → Pagos: `PaymentBulkBar`. Borrador con fecha = programado (badge «Programada»/«Error»/«Sin enviar») | admin, billing |
| `/dashboard/billing/expenses` | Expenses (admin+billing mutate). Installments. | admin, billing, accountant (lectura) |
| `/dashboard/billing/payrolls` | Payrolls (admin+billing mutate)            | admin, billing, accountant (lectura) |
| `/dashboard/billing/taxes`   | Declaraciones de impuestos AEAT (modelos 303/111…; NO son gasto). Tabla propia `TaxFilingsPage` + `TaxFilingSheet` (modo `view` para `accountant`) | admin, billing, accountant (lectura) |
| `/dashboard/billing/settings` | Emisor/IBAN + numeración factura (`numberPrefix`/`nextSequence`) + pestaña «Email de gastos» (remitentes permitidos del buzón facturas@, `inboxSenders`) | admin, billing  |
| `/dashboard/timer`            | Live timer + Mis horas / Equipo / Analytics | admin, employee |
| `/dashboard/emails`           | Templates                                   | admin           |
| `/dashboard/emails/messages`  | Sent + scheduled (tabs)                     | admin           |
| `/dashboard/contracts`        | Contratos SES lista                         | admin           |
| `/dashboard/contracts/settings` | Plantilla email solicitud de firma        | admin           |
| `/dashboard/contracts/:id`    | Wizard / detalle sobre (PDFs, firmantes, campos) | admin      |
| `/dashboard/users`            | Users CRUD                                  | admin           |
| `/dashboard/maintenance`      | Maintenance periods                         | admin, employee |
| `/dashboard/subscriptions`    | Suscripciones (dominios/hosting/SaaS)       | admin, employee |
| `/dashboard/website-analysis` | Histórico y listado de análisis web         | admin, employee |
| `/dashboard/website-analysis/:domain` | Detalle (auditoría completa y selector de histórico) | admin, employee |

Legacy: `/app` → `/dashboard`. Post-login: `billing`/`accountant` → `/dashboard/billing`; resto → `/dashboard`.

Roles: `admin` | `employee` | `billing` | `accountant` (Gestoría: billing en solo lectura, sin Configuración, sin pestañas `BillingTabs`; sidebar = `billingMobileItems` (Resumen, Ingresos, Gastos, Nóminas); `LedgerListPage` usa el modo `view` de los sheets cuando `!canMutate`; guard `BillingWriteRoute` para `/billing/settings`).

Auth: Sanctum **SPA session cookie** (httpOnly) via `credentials: 'include'` + CSRF (`/sanctum/csrf-cookie`, `X-XSRF-TOKEN`) in `lib/api.ts`. No `bohub_token` / Bearer. After API cutover, users must re-login.

## UI conventions (agents must follow)

1. **List pages** → `ListPageShell` (icon + title + description + toolbar + table). Mirror Clients.
2. **Home** is the visual reference for cards/stats — don’t “fix” it into ListPageShell.
3. **Buttons**: PH-aligned CVA — default **h-9**, `rounded-md`, `hover:bg-primary/90`, solid destructive.
4. Table wrap: `rounded-md border`.
5. Tabs (billing/emails/timer): same chip style as EmailTabs.
6. Empty / loading states on every list. **User feedback (API errors + mutation success)** → shadcn Base Toast via `lib/toast.ts` (`toastError` / `toastSuccess`). Do **not** use inline `role="alert"` banners for API feedback.
7. Debounce search (~300ms) + **AbortSignal** on fetches.
8. **Selects**: never native `<select>`. Short enums/filters → `AppSelect` / `ToolbarSelect`. Cliente/proyecto (searchable) → `EntitySelect` (Combobox).
9. No Emails “Configuración” UI — SMTP is backend `.env` only.
10. **Forms**: use `FormField` + `aria-invalid` on the control. Forms: **`noValidate`** (no browser bubble). On 422, `flattenFieldErrors(ApiError.fieldErrors)`; clear key on change. Toast via `toastError`. No Zod/RHF.

## Responsive (list pages + home widgets)

Reference: `ClientsPage.tsx`, `UpcomingDeadlines.tsx`. Full audit prompt: `../prompts/PROMPT_responsive_front.md`.

### Toolbar

```tsx
<div className="flex flex-col gap-2 py-1 sm:flex-row sm:flex-wrap sm:items-end">
  <div className="relative min-w-0 w-full flex-1 sm:w-auto">
    <Input className="pl-9" placeholder="…" aria-label="…" />
  </div>
  <ToolbarSelect fieldClassName="w-full sm:w-auto" … />
  <EntitySelect className="w-full sm:min-w-40 sm:w-auto" … />
</div>
```

- **Search input:** `Input` is `text-sm` globally (match `ToolbarSelect` / `AppSelect` placeholder size).
- **Header CTA** (`+ Añadir …`): `className="w-full sm:w-auto"`.
- **Pair of header actions:** wrap in `flex w-full flex-col gap-2 sm:w-auto sm:flex-row`; each button `w-full sm:w-auto`.
- **Projects mobile filters:** Estado `w-full`; Fecha fin + Por página in `grid grid-cols-2 gap-2 w-full` (50% + 50%); from `sm` use `sm:contents` / flex-wrap.

### Tables

- Wrap: `overflow-x-auto rounded-md border`.
- Progressive columns: `hidden sm:table-cell`, `hidden md:table-cell`, `hidden lg:table-cell`.
- Text cells: `max-w-[10rem] truncate sm:max-w-[14rem]` + `title={fullText}`.
- **Mobile subline** under primary cell when a column is hidden:
  ```tsx
  <p className="truncate text-xs text-muted-foreground sm:hidden">{secondary}</p>
  ```
- **Row navigation:** prefer `TableRow` + `onClick` or primary cell `Link` (e.g. domain name in Website Analysis). Do not rely only on a trailing “Ver detalles” button.
- Actions menu: `Button size="icon-sm"` + `sr-only` “Acciones”.
- Pagination: `flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`; prev/next `min-w-24`.

### Home cards (vencimientos / mantenimientos)

- Card: `w-full min-w-0 max-w-full`.
- Row: full-width `button`, `truncate` on title/subline; stack status below title on very narrow screens if needed (`flex-col sm:flex-row`).

## Mobile navigation + form panels

Breakpoint **768px** (`useIsMobile()`). Plan: `../prompts/PLAN_mobile_nav_drawer.md`.

### Bottom bar (`MobileBottomNav`)

- Visible **`md:hidden`** — fixed bottom, `z-30`, safe-area padding.
- **admin/employee:** Inicio, Clientes, Proyectos, Timer + **Menú** (panel flotante con rutas secundarias + logout).
- **billing:** Resumen, Ingresos, Gastos, Nóminas + Menú (Configuración + logout). **accountant:** igual, Menú solo con logout.
- Nav items from `lib/nav-config.ts` (`mobilePrimary`, `getMobileMenuItems`, `billingMobileItems`).
- `MobileFloatingMenu`: panel sobre la bottom bar (`z-50`); no abre sidebar Sheet.
- Header hamburger (`SidebarTrigger`): **oculto en móvil** (`md:hidden` en trigger) — nav principal = bottom bar.
- `main` in `app-layout.tsx`: `pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0`.
- Header, bottom bar y overlay de drawers: **fondos opacos, sin `backdrop-blur`** (el contenido que pasa por debajo no debe verse difuminado). `SidebarInset` usa `overflow-x-clip` (con `hidden` el `sticky` del header deja de funcionar). Cuerpo del drawer: `overflow-x-hidden` (nunca scroll horizontal en drawers).
- **Filtros de listas**: envolver los selects en `ToolbarFilters` (`components/toolbar-filters.tsx`): escritorio en línea; móvil un botón «Filtros (n)» que abre un drawer (búsqueda fuera). Lo usan Ingresos/Gastos/Nóminas, Proyectos, Leads y Mantenimientos.

### Form panels (`ResponsiveFormPanel`)

CRUD / form sheets → **`FormPanel`** + `FormPanelHeader` / `FormPanelFooter` / `FormPanelTitle` / `FormPanelDescription`:

| Viewport | Component |
| --- | --- |
| `<768px` | **Drawer** (bottom, `max-h-[92dvh]`, swipe handle) |
| `≥768px` | **Sheet** lateral derecho (anchos actuales en `contentClassName`) |

```tsx
<FormPanel open={open} onOpenChange={onOpenChange} contentClassName="sm:max-w-md">
  <FormPanelHeader>…</FormPanelHeader>
  …
  <FormPanelFooter>…</FormPanelFooter>
</FormPanel>
```

**Excluir:** `sign/SignContractPage.tsx`, sidebar móvil (`sidebar.tsx`).

## `lib/` API map

| File             | Domain                               |
| ---------------- | ------------------------------------ |
| `api.ts`         | `request()`, CSRF, auth helpers, `ApiError.fieldErrors` |
| `toast.ts`       | `toastSuccess` / `toastError` (shadcn Base Toast) |
| `users.ts`       | users CRUD + role labels             |
| `clients.ts`     | clients CRUD (+ `skipPaymentReminders`: sin recordatorio semanal de cobro) |
| `projects.ts`    | projects, summary/sync, options cache |
| `jira.ts`        | Jira spaces/search/changelog (no token) |
| `billing.ts`     | payments, expenses, payrolls, tax filings, summary, installments |
| `dashboard.ts`   | home aggregates                      |
| `timer.ts`       | hours, team hours, timers, analytics |
| `time.ts`        | month bounds, formatHours, colors    |
| `maintenance.ts` | maintenance periods                  |
| `subscriptions.ts` | subscriptions (ops) + link expense |
| `emails.ts`      | templates, send, messages            |
| `contracts.ts`   | SES envelopes: CRUD, docs, signers, fields, send, email + pack templates |
| `pdfJsPreview.ts`| 1 `getDocument`/blob + render page DPR (hub Campos + `/sign`); worker emit `.js` (Hostinger `.mjs` = text/plain) |
| `contractSign.ts`| Público `/api/sign/*` (`credentials: 'omit'`) |
| `leads.ts`       | leads CRUD, estados, origen, assign      |
| `website-analysis.ts` | website analyses (list, history, reanalyze) |
| `glitchtip.ts`   | GlitchTip issues (proxy back, no token) |
| `project-activity.ts` | merge local activities + Jira changelog |
| `nav-config.ts`  | sidebar + mobile nav items per role  |

Prefer extending these over new ad-hoc `fetch` calls.

## Feature notes

- **Projects**: detail — employee: Resumen + Config; admin: + Horas + Pagos. Create requires Jira space + create|link. Sync on open + background batch on Home/list (60s throttle). Status/priority read-only when linked. `VITE_JIRA_BASE_URL` optional link fallback (no token).
- **Billing**: Summary shows expanded KPIs + monthly chart. Payments/Expenses support installments (method Select, paidOn, notes). Payments: multi-línea `lines` (qty + P.U. + % dto → base derived); IVA/IRPF a nivel factura. Emit → PDF R2 **o** Confirmar cobro (sin factura) (`invoiceMode=none`, sin nº/PDF; badge lista). **Enviar al cliente** (`previewInvoiceSend` / `sendInvoice`, doble confirmación) aparte del emit (bloqueado si sin factura). Ingresos tienen **un solo filtro «Estado»** (`invoice_filter`): *Todos* (`visible`, por defecto: facturas + borradores **con fecha** y los de recurrentes activas, con su fecha prevista atenuada en F. Factura). **Un solo badge de estado por fila** (`PaymentStatusBadge`: «Programada»/«Error»/«Sin enviar» sustituyen al estado); lo recurrente es un icono junto al concepto (`RecurringMark`), *Borradores* (todos), *Pendientes* (`unpaid`), *Pagados*, *Sin factura*; `?invoice_filter=all` muestra todo (enlaces de email). Filtros URL además: `year`/`month`/`project_id`/`client_id` (gastos usan `status`). «Por página» va junto a la paginación. Gastos importados por email (`facturas@`) llegan en estado **`review`** ("En revisión", badge naranja; solo gastos): `ExpenseSheet` muestra aviso + botón Confirmar (→ `pending`); Sin UI `reference`. Clientes: campo **provincia** (emit/PDF). **Recordatorio de pago**: ítem de menú / botón en `PaymentSheet` (también desde Proyecto → Pagos) cuando la factura ya se envió (`invoiceSentAt`) y sigue `pending`/`partially_paid` (`canRemindPayment`); reutiliza `SendInvoiceDialog` con `kind="reminder"` (`previewPaymentReminder` / `sendPaymentReminder`); un envío `failed` del server (201) se muestra como error, no como éxito. Configuración: emisor/IBAN/numeración + plantillas email factura y recordatorio (pestañas; `EmailTemplateEditor` reutilizable; `get/updateInvoiceEmailTemplate`, `get/updatePaymentReminderTemplate`). Payrolls tab. **Impuestos** (`/billing/taxes`): una declaración por modelo+año+periodo, `amount` con signo (negativo = a devolver), estado pendiente→presentada y casilla «Pagada» (sí/no, sin fecha), justificante opcional. Al **crear**, el justificante va primero: al elegir el archivo la IA (`ocrTaxFilingPreview`) rellena modelo, año, periodo, importe, organismo, concepto, NRC y fechas (presentada si hay fecha de presentación o de cargo; con cargo marca «Pagada»); se revisa y se guarda (si el OCR falla, a mano). Campos de gasto: Organismo, Concepto, NRC. El Resumen enseña «IVA/IRPF declarado» (rojo si difiere). En móvil Impuestos va en el Menú (la barra inferior ya tiene 4).
- **Timer**: BOtimer-like live UX; Analytics = client-side month aggregation (lazy-loaded chunk).
- **Maintenance**: `monthly|annual`; contact = client fields, not free-text.
- **Leads**: Lista paginada + tablero (DnD etapa). Sheet: Etapa/Asignado se guardan con **Guardar**; notas y board drag → PATCH inmediato. Admin+employee.
- **Emails**: `[VAR]` templates; messages single page with sent/scheduled tabs; attachments meta on sent, disk only while scheduled. Plantilla de factura también editable desde Billing (billing role) sin abrir `/emails`.
- **Contracts (SES)**: admin only. Lista + detalle wizard (datos → PDFs → firmantes → editor pdfjs preview apilada 1..N PDFs, **1 parse/PDF**, clic sobre el hueco → enviar). Timeline eventos: `ev.label` (quién). Al crear, firmante BOcode (`BOCODE DEVELOPERS SL` / `hola@bocode.es`) va siempre. Plantilla email `/dashboard/contracts/settings` (solicitud + pack firmado). Al cerrar: email pack adjunto a cada firmante. **Eliminar** cualquier status solo desde la lista (confirmación dura si signed/partial). Enviado/parcial: botones editar firmante pending y copiar enlace (firmante en turno). Público `/sign/:token` (ruta fuera de `ProtectedRoute`; fetch sin cookie; misma preview apilada; **1 trazo** en Sheet bottom replica a todas las cajas signature; **Firmar** + consent solo tras llegar al final del sobre). Employee/billing no ven nav.
- **Website Analysis**: Módulo de auditoría SEO/Performance y Security. Ejecución asíncrona. La lista hace *polling ligero* si hay dominios en `pending`. Detalle rico con componentes `shadcn` (Cards, Badges, Accordions). Historial por dominio (select en el header).

## Conventions for agents

1. Smallest diff; reuse shell + lib helpers.
2. Don’t add dependencies without need.
3. Keep TypeScript types next to lib functions.
4. After UI changes: `pnpm run build` (`strict` TS) y `pnpm run lint` (oxlint).
5. Ponytail: delete dead code; no drive-by refactors outside task.
6. Si cambias un contrato de API, revisa `BOhub-back/CLAUDE.md` (módulo correspondiente) y mantenlo sincronizado.
7. Textos de UI en **español**; código y nombres en inglés.

## Skill local

`.cursor/skills/ui-ux-pro-max/` (herramienta de diseño UI/UX con datos CSV + scripts Python) vino de Cursor; no se carga automáticamente en Claude Code. Para usarla, consulta su `SKILL.md` y ejecuta `python3 .cursor/skills/ui-ux-pro-max/scripts/search.py`.

## Deeper docs

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
- [`docs/UI.md`](./docs/UI.md)
- [`README.md`](./README.md)
