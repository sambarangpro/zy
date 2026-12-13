import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'outline' | 'ghost' | 'subtle' | 'inverse'
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-foreground text-background hover:bg-foreground/85',
  outline: 'border border-foreground/15 bg-card/60 text-foreground hover:border-foreground/40 hover:bg-card',
  ghost: 'text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground',
  subtle: 'bg-foreground/[0.06] text-foreground hover:bg-foreground/[0.1]',
  inverse: 'bg-background text-foreground hover:bg-background/85',
}

const SIZE: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-[0.95rem] gap-2.5',
  icon: 'size-10',
  'icon-sm': 'size-8',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-medium whitespace-nowrap transition-[background-color,border-color,color,transform,opacity] duration-200 select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...props}
    />
  )
})

/** Tombol pil kecil untuk filter / pilihan. */
export function Chip({ active, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors duration-200 [&_svg]:size-3.5',
        active
          ? 'border-foreground bg-foreground text-background'
          : 'border-foreground/12 text-foreground/70 hover:border-foreground/35 hover:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

/** Label kecil berhuruf kapital renggang (gaya label butik). */
export function Eyebrow({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-[0.68rem] font-medium tracking-[0.22em] text-muted-foreground uppercase', className)} {...props} />
}
