import { useState } from 'react'
import { SWATCHES } from '@/logic/color'
import { cn } from '@/lib/utils'

/** 그룹 대표 색 고르기: 테마 색 그대로 / 견본 24색 / [더 보기]의 자유 색상 */
export function ColorField({ value, onChange }: { value: string | null; onChange: (color: string | null) => void }) {
  const free = value !== null && !SWATCHES.some((s) => s.hex === value)
  const [more, setMore] = useState(free)
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold text-ink-2">색</p>
        <button
          type="button"
          aria-pressed={value === null}
          onClick={() => onChange(null)}
          className={cn('min-h-9 rounded-full px-3 text-[13px] font-bold', value === null ? 'bg-caramel text-on-caramel' : 'bg-surface-2 text-ink-2')}
        >
          테마 색 그대로
        </button>
      </div>
      <div className="grid grid-cols-6" role="radiogroup" aria-label="색">
        {SWATCHES.map((s) => (
          <button
            key={s.hex}
            type="button"
            role="radio"
            aria-checked={value === s.hex}
            aria-label={s.label}
            onClick={() => onChange(s.hex)}
            className="grid min-h-12 place-items-center rounded-xl"
          >
            <span className={cn('size-9 rounded-full border border-ink-2', value === s.hex && 'ring-2 ring-ink ring-offset-2 ring-offset-surface')} style={{ background: s.hex }} />
          </button>
        ))}
      </div>
      <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="mt-1 min-h-11 text-[13px] font-semibold text-ink-2 underline underline-offset-4">
        {more ? '접기' : '더 보기'}
      </button>
      {more && (
        <label className="mt-1 flex min-h-12 items-center gap-3 text-sm font-semibold">
          <input
            type="color"
            value={value ?? '#e08e45'}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
            className="h-12 w-20 cursor-pointer rounded-xl border border-line bg-surface-2 p-1"
          />
          직접 고르기{free && <span className="text-ink-2">{value}</span>}
        </label>
      )}
    </div>
  )
}
