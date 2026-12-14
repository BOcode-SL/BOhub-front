import { useDeferredValue, useEffect, useMemo, useState, type FormEvent } from 'react';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError, flattenFieldErrors } from '@/lib/api';
import { detectVariables, substituteVars, type EmailTemplate } from '@/lib/emails';
import { toastError, toastSuccess } from '@/lib/toast';
import { EmailHtmlPane } from '@/pages/emails/EmailHtmlPane';

type Props = {
    title: string;
    templateName: string;
    /** Variables que el server rellena al enviar (se muestran como chips). */
    varKeys: readonly string[];
    /** Valores de ejemplo para la vista previa. */
    sampleVars: Record<string, string>;
    load: () => Promise<EmailTemplate>;
    save: (input: { subject: string; htmlBody: string; description?: string | null }) => Promise<EmailTemplate>;
};

/** Editor de una plantilla de email de Billing → Configuración (nombre bloqueado en el server). */
export function EmailTemplateEditor({ title, templateName, varKeys, sampleVars, load, save }: Props) {
    const [loading, setLoading] = useState(true);
    const [emailTpl, setEmailTpl] = useState<EmailTemplate | null>(null);
    const [emailDesc, setEmailDesc] = useState('');
    const [emailSubject, setEmailSubject] = useState('');
    const [emailHtml, setEmailHtml] = useState('');
    const [emailVars, setEmailVars] = useState<string[]>([]);
    const [emailSaving, setEmailSaving] = useState(false);
    const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});

    const deferredHtml = useDeferredValue(emailHtml);
    const deferredSubject = useDeferredValue(emailSubject);
    const emailPreviewHtml = useMemo(
        () => substituteVars(deferredHtml, sampleVars),
        [deferredHtml, sampleVars],
    );
    const emailPreviewSubject = useMemo(
        () => substituteVars(deferredSubject, sampleVars),
        [deferredSubject, sampleVars],
    );

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const tpl = await load();
                if (cancelled) return;
                setEmailTpl(tpl);
                setEmailDesc(tpl.description ?? '');
                setEmailSubject(tpl.subject);
                setEmailHtml(tpl.htmlBody ?? '');
                setEmailVars(tpl.variables ?? detectVariables(tpl.htmlBody ?? '', tpl.subject));
            } catch (err) {
                if (!cancelled) toastError(err);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [load]);

    function clearEmailError(key: string) {
        setEmailErrors((prev) => {
            if (!prev[key]) return prev;
            const { [key]: _, ...rest } = prev;
            return rest;
        });
    }

    function onEmailHtmlChange(value: string) {
        setEmailHtml(value);
        setEmailVars(detectVariables(value, emailSubject));
        clearEmailError('htmlBody');
    }

    function onEmailSubjectChange(value: string) {
        setEmailSubject(value);
        setEmailVars(detectVariables(emailHtml, value));
        clearEmailError('subject');
    }

    async function onSaveEmailTemplate(e: FormEvent) {
        e.preventDefault();
        if (!emailSubject.trim()) {
            setEmailErrors({ subject: 'El asunto es obligatorio.' });
            return;
        }
        if (!emailHtml.trim()) {
            setEmailErrors({ htmlBody: 'El HTML es obligatorio.' });
            return;
        }
        setEmailSaving(true);
        setEmailErrors({});
        try {
            const saved = await save({
                subject: emailSubject.trim(),
                htmlBody: emailHtml,
                description: emailDesc.trim() || null,
            });
            setEmailTpl(saved);
            setEmailDesc(saved.description ?? '');
            setEmailSubject(saved.subject);
            setEmailHtml(saved.htmlBody ?? '');
            setEmailVars(saved.variables ?? []);
            toastSuccess('Plantilla de email guardada');
        } catch (err) {
            if (err instanceof ApiError && err.fieldErrors) {
                setEmailErrors(flattenFieldErrors(err.fieldErrors));
            }
            toastError(err);
        } finally {
            setEmailSaving(false);
        }
    }

    if (loading) return <Skeleton className="h-96 w-full rounded-xl" />;

    return (
        <form className="grid w-full gap-6" noValidate onSubmit={(e) => void onSaveEmailTemplate(e)}>
            <div className="grid gap-4 lg:grid-cols-2 lg:items-end">
                <div className="grid gap-2">
                    <p className="text-sm font-medium text-foreground">{title}</p>
                    <p className="text-xs text-muted-foreground">
                        Plantilla: {emailTpl?.name ?? templateName}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {varKeys.map((v) => (
                            <span
                                key={v}
                                className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
                            >
                                [{v}]
                            </span>
                        ))}
                    </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    <FormField id="inv-email-desc" label="Descripción" error={emailErrors.description}>
                        <Input
                            id="inv-email-desc"
                            maxLength={500}
                            value={emailDesc}
                            onChange={(e) => {
                                setEmailDesc(e.target.value);
                                clearEmailError('description');
                            }}
                            aria-invalid={!!emailErrors.description}
                        />
                    </FormField>
                    <FormField id="inv-email-subject" label="Asunto" error={emailErrors.subject}>
                        <Input
                            id="inv-email-subject"
                            required
                            maxLength={200}
                            value={emailSubject}
                            onChange={(e) => onEmailSubjectChange(e.target.value)}
                            aria-invalid={!!emailErrors.subject}
                        />
                    </FormField>
                </div>
            </div>

            <div className="grid min-h-[320px] gap-6 lg:h-[800px] lg:max-h-[80vh] lg:grid-cols-2 lg:items-stretch">
                <FormField
                    id="inv-email-html"
                    label="HTML"
                    error={emailErrors.htmlBody}
                    className="flex h-full min-h-0 flex-col"
                >
                    <Textarea
                        id="inv-email-html"
                        required
                        value={emailHtml}
                        onChange={(e) => onEmailHtmlChange(e.target.value)}
                        className="min-h-[320px] flex-1 resize-none font-mono text-xs lg:min-h-0"
                        aria-invalid={!!emailErrors.htmlBody}
                    />
                </FormField>
                <div className="flex min-h-[320px] min-w-0 flex-col lg:min-h-0">
                    <EmailHtmlPane
                        html={emailPreviewHtml}
                        subject={emailPreviewSubject}
                        className="h-full min-h-0 flex-1 shadow-lg"
                    />
                </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                    <Label>Variables detectadas</Label>
                    <div className="flex flex-wrap gap-1.5">
                        {emailVars.length === 0 ? (
                            <span className="text-xs text-muted-foreground">Ninguna</span>
                        ) : (
                            emailVars.map((v) => (
                                <span
                                    key={v}
                                    className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
                                >
                                    [{v}]
                                </span>
                            ))
                        )}
                    </div>
                </div>
                <Button type="submit" disabled={emailSaving} className="w-full cursor-pointer sm:w-auto">
                    {emailSaving ? 'Guardando…' : 'Guardar plantilla'}
                </Button>
            </div>
        </form>
    );
}
