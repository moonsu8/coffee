import { Info } from 'lucide-react'
import { signedWon, won } from '@/lib/format'
import { cn } from '@/lib/utils'
import { allowedModes, diffPrices, lookupPrice } from '@/logic/fairness'
import { activeLines, buildPricing, orderOf, priceInputsOf, setManualOrder, type LineBase, type PricingForm } from '@/logic/pricing-form'
import { findPreset, NO_DRINK, PRESET_MENUS, TEMP_LABEL } from '@/logic/menu'
import { compactLabel } from '@/logic/order'
import { isSplit } from '@/logic/rules'
import { useStore } from '@/store/store'
import type { PriceMode, Temp } from '@/types'
import { Avatar } from './avatar'
import { Segmented } from './common'
import { NumberInput } from './number-input'

const MODE_LABEL: Record<PriceMode, string> = { detail: '상세', simple: '간단', none: '금액 없음' }

interface Props {
  form: PricingForm
  onChange: (f: PricingForm) => void
  lines: LineBase[] // 상세 모드에서 가격을 입력할 줄
  idPrefix: string
  /** 지난 기록 편집처럼 차액 기준에서도 '금액 없음'을 허용해야 하는 곳 */
  allowNone?: boolean
}

/**
 * 금액 입력: 상세(메뉴별) / 간단(총액만) / 금액 없음.
 * 차액 기준이면 '금액 없음' 선택지가 아예 없다.
 */
export function PricingFields({ form, onChange, lines, idPrefix, allowNone }: Props) {
  const { data, memberById } = useStore()
  const rule = data.settings.buyerRule
  const split = isSplit(data.config)
  const set = (p: Partial<PricingForm>) => onChange({ ...form, ...p })
  const b = buildPricing(form, lines)

  const modes = (allowNone ? (['detail', 'simple', 'none'] as PriceMode[]) : allowedModes(rule)).filter((m) => m !== 'detail' || lines.length > 0 || form.mode === 'detail')
  // 가격표는 주문을 쓰는 그룹에만 있다
  const candidates = data.hasOrders ? diffPrices(data.priceList, priceInputsOf(form, lines)) : []
  const manual = lines.some((l) => l.manual)
  const used = activeLines(form, lines)
  const blank = lines.length - used.length
  const menuOptions = [
    ...new Set([
      ...(data.hasOrders ? [...PRESET_MENUS.map((p) => p.name), ...data.customMenus] : []),
      ...data.priceList.map((p) => p.menu),
      ...data.purchases.flatMap((p) => p.pricing?.lines?.map((l) => l.menu) ?? []),
    ]),
  ].filter((m) => m && m !== NO_DRINK)
  const diff = b.total - b.sum

  return (
    <div className="space-y-4">
      <Segmented<PriceMode>
        id={`${idPrefix}-mode`}
        value={form.mode}
        onChange={(mode) => set({ mode })}
        options={modes.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
      />

      {form.mode === 'detail' && (
        <>
          {manual && (
            <>
              <p className="text-[13px] leading-snug text-ink-2">주문이 없는 사람은 메뉴와 가격을 적어 주세요. 비워 둔 사람은 빼고 계산해요.</p>
              <datalist id={`${idPrefix}-menus`}>
                {menuOptions.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </>
          )}
          <ul className={manual ? 'space-y-3' : 'space-y-2'}>
            {lines.map((l) => {
              const m = memberById(l.memberId)
              if (l.manual) {
                const o = orderOf(form, l)
                const preset = findPreset(o.menu)
                return (
                  <li key={l.memberId} className="space-y-2 rounded-2xl bg-surface-2 p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar member={m} size="xs" />
                      <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">{m?.name ?? '탈퇴한 멤버'}</p>
                      <NumberInput
                        className="w-[132px] shrink-0"
                        label={`${m?.name ?? ''} 메뉴 가격`}
                        value={form.prices[l.memberId] ?? ''}
                        onChange={(v) => set({ prices: { ...form.prices, [l.memberId]: v } })}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        list={`${idPrefix}-menus`}
                        aria-label={`${m?.name ?? ''} 메뉴`}
                        placeholder="메뉴"
                        maxLength={20}
                        autoComplete="off"
                        value={form.menus?.[l.memberId] ?? ''}
                        onChange={(e) => onChange(setManualOrder(form, l, { menu: e.target.value }, data.priceList))}
                        className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[16px] font-semibold placeholder:font-normal placeholder:text-ink-2/70"
                      />
                      {data.hasOrders && o.menu && !preset?.fixedTemp && (
                        <div className="flex shrink-0 gap-1" role="radiogroup" aria-label={`${m?.name ?? ''} 온도`}>
                          {(['ice', 'hot'] as Temp[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              role="radio"
                              aria-checked={o.temp === t}
                              onClick={() => onChange(setManualOrder(form, l, { temp: t }, data.priceList))}
                              className={cn('min-h-11 rounded-full px-3 text-[13px] font-semibold', o.temp === t ? 'bg-caramel text-on-caramel' : 'bg-surface text-ink-2')}
                            >
                              {TEMP_LABEL[t]}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                )
              }
              const listed = lookupPrice(data.priceList, l.order)
              const fromList = listed !== undefined && form.prices[l.memberId] === String(listed)
              return (
                <li key={l.memberId} className="flex items-center gap-2.5">
                  <Avatar member={m} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{m?.name ?? '탈퇴한 멤버'}</p>
                    <p className="truncate text-xs text-ink-2">
                      {compactLabel(l.order)}
                      {fromList && ' · 가격표'}
                    </p>
                  </div>
                  <NumberInput
                    className="w-[132px] shrink-0"
                    label={`${m?.name ?? ''} 메뉴 가격`}
                    value={form.prices[l.memberId] ?? ''}
                    onChange={(v) => set({ prices: { ...form.prices, [l.memberId]: v } })}
                  />
                </li>
              )
            })}
          </ul>

          <div className="space-y-2 rounded-2xl bg-surface-2 p-3.5">
            <div className="flex min-h-9 items-center justify-between text-[15px]">
              <span className="text-ink-2">메뉴 합계</span>
              <span className="font-bold">{won(b.sum)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`${idPrefix}-total`} className="text-[15px] font-semibold">
                영수증 총액
              </label>
              <NumberInput
                id={`${idPrefix}-total`}
                className="w-[160px]"
                label="영수증 총액"
                value={form.totalTouched && form.total !== '' ? form.total : b.sum ? String(b.sum) : ''}
                onChange={(v) => set({ total: v, totalTouched: true })}
              />
            </div>
            {diff !== 0 && b.total > 0 && (
              <p className="flex items-start gap-1.5 text-[13px] leading-snug text-ink-2">
                <Info size={15} className="mt-0.5 shrink-0" />
                합계와 {signedWon(diff)} 차이예요. 메뉴 가격 비율대로 나눠 계산해요.
              </p>
            )}
          </div>

          {candidates.length > 0 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-surface-2 px-4">
              <input
                type="checkbox"
                checked={form.saveToList}
                onChange={(e) => set({ saveToList: e.target.checked })}
                className="size-5 shrink-0 accent-[var(--caramel)]"
              />
              <span className="text-[15px] font-semibold">가격표에도 저장 ({candidates.length}개)</span>
            </label>
          )}
          {b.missing > 0 && (
            <p className="text-[13px] font-semibold text-caramel-ink">
              {manual ? `메뉴와 가격 중 하나가 빈 사람 ${b.missing}명을 채워 주세요.` : `가격이 빈 메뉴 ${b.missing}개를 채워 주세요.`}
            </p>
          )}
          {manual && used.length === 0 && <p className="text-[13px] font-semibold text-caramel-ink">한 명 이상의 메뉴와 가격을 입력해 주세요.</p>}
          {manual && used.length > 0 && blank > 0 && <p className="text-[13px] text-ink-2">비워 둔 {blank}명은 빼고 계산해요.</p>}
        </>
      )}

      {form.mode === 'simple' && (
        <>
          {split && <p className="text-[13px] leading-snug text-ink-2">메뉴 가격이 다르면 상세로 넣어 주세요.</p>}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 p-3.5">
            <label htmlFor={`${idPrefix}-simple-total`} className="text-[15px] font-semibold">
              영수증 총액
            </label>
            <NumberInput
              id={`${idPrefix}-simple-total`}
              className="w-[160px]"
              label="영수증 총액"
              value={form.total}
              onChange={(v) => set({ total: v, totalTouched: true })}
            />
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-ink-2">마신 사람 (총액을 똑같이 나눠요)</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="마신 사람">
              {data.members.map((m) => {
                const on = form.participants.includes(m.id)
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      set({ participants: on ? form.participants.filter((x) => x !== m.id) : [...form.participants, m.id] })
                    }
                    className={cn(
                      'flex min-h-11 items-center gap-1.5 rounded-full py-1 pr-3.5 pl-1.5 text-[15px] font-semibold transition-colors',
                      on ? 'bg-caramel text-on-caramel' : 'bg-surface-2 text-ink-2',
                    )}
                  >
                    <Avatar member={m} size="xs" />
                    {m.name}
                  </button>
                )
              })}
            </div>
          </div>
          {b.total > 0 && form.participants.length > 0 && (
            <p className="text-[13px] text-ink-2">
              {form.participants.length}명 · 1인당 약 {won(Math.round(b.total / form.participants.length))} (끝전은 결제한 사람이 부담)
            </p>
          )}
        </>
      )}

      {form.mode === 'none' && (
        <p className="rounded-2xl bg-surface-2 p-3.5 text-[14px] leading-relaxed text-ink-2">
          {split ? '금액을 기록하지 않아요. 보낼 돈도 계산하지 않아요.' : '금액을 기록하지 않아요. 이 기록은 차액 계산에서 빠져요.'}
        </p>
      )}
    </div>
  )
}
