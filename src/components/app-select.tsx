import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type AppSelectItem = {
  label: string
  value: string | null
}

type AppSelectProps = {
  items: AppSelectItem[]
  value: string | null
  onValueChange: (value: string | null) => void
  id?: string
  placeholder?: string
  groupLabel?: string
  className?: string
  disabled?: boolean
  required?: boolean
  'aria-invalid'?: boolean
  'aria-label'?: string
}

/** Short dropdowns (status, role, per_page, …). Not for searchable entity lists. */
export function AppSelect({
  items,
  value,
  onValueChange,
  id,
  placeholder,
  groupLabel,
  className,
  disabled,
  required,
  'aria-invalid': ariaInvalid,
  'aria-label': ariaLabel,
}: AppSelectProps) {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(v) => onValueChange((v as string | null) ?? null)}
      disabled={disabled}
      required={required}
    >
      <SelectTrigger
        id={id}
        aria-invalid={ariaInvalid || undefined}
        aria-label={ariaLabel}
        className={cn(
          // data-[size=default]:h-9 beats SelectTrigger's h-8 so toolbar matches EntitySelect
          'h-9 w-full min-w-0 rounded-md border-border bg-input/30 px-2.5 data-[size=default]:h-9 dark:bg-input/30 dark:hover:bg-input/50',
          className,
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          {groupLabel ? <SelectLabel>{groupLabel}</SelectLabel> : null}
          {items.map((item) => (
            <SelectItem key={String(item.value)} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
