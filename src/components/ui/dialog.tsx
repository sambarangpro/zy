import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DialogProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
  /** "sheet" = muncul dari bawah di HP, kotak di tengah di layar lebar. */
  variant?: 'center' | 'sheet' | 'side'
}

export function Dialog({ open, onClose, title, description, children, className, variant = 'sheet' }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    panel.current?.focus()
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <button aria-label="Tutup" className="absolute inset-0 cursor-default bg-foreground/30 backdrop-blur-[2px] animate-in fade-in duration-200" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-background shadow-2xl outline-none',
          variant === 'side'
            ? 'ml-auto h-dvh max-h-none max-w-md self-stretch animate-in slide-in-from-right duration-300 sm:items-stretch'
            : 'rounded-t-[1.75rem] animate-in slide-in-from-bottom-8 fade-in duration-300 sm:max-w-2xl sm:rounded-[1.75rem] sm:zoom-in-95 sm:slide-in-from-bottom-0',
          className,
        )}
      >
        {(title || description) && (
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 pt-6 pb-4">
            <div>
              {title && <h2 className="font-display text-3xl leading-none">{title}</h2>}
              {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
            </div>
            <button onClick={onClose} aria-label="Tutup" className="-mt-1 -mr-2 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-foreground/60 hover:bg-foreground/5 hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
