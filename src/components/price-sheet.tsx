import { useRef, useState } from 'react'
import { diffPrices, type PriceInput } from '@/logic/fairness'
import { isAbsent } from '@/logic/nextBuyer'
import { resolveOrder } from '@/logic/order'
import { isSplit } from '@/logic/rules'
import { buildPricing, detailLines, initPricingForm, priceInputsOf, type LineBase } from '@/logic/pricing-form'
import { useStore } from '@/store/store'
import type { DateStr, Pricing } from '@/types'
import { PricingFields } from './pricing-fields'
import { Button } from './ui/button'
import { Sheet, SheetFooter } from './ui/sheet'

interface Props {
  open: boolean
  memberId: string | null // 결제한 사람
  date: DateStr
  onClose: () => void
  /** pricing이 없으면 금액 없음. entries는 가격표에 저장할 항목 */
  onConfirm: (memberId: string, pricing: Pricing | undefined, entries: PriceInput[]) => void
}

/** [샀어요] 금액 시트: 메뉴별 가격 + 자동 합계 + 영수증 총액 */
export function PricePurchaseSheet({ open, memberId, date, onClose, onConfirm }: Props) {
  const { memberById, data } = useStore()
  const split = isSplit(data.config)
  const last = useRef(memberId ?? '')
  if (memberId) last.current = memberId
  const buyer = memberById(last.current)
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title={buyer ? `${buyer.name}님이 ${split ? '사 왔어요' : '샀어요'}` : '구매 금액'} description={split ? '금액을 적으면 각자 보낼 돈을 계산해 드려요' : '금액을 적어 두면 공평하게 정산할 수 있어요'}>
      <Body memberId={last.current} date={date} onConfirm={onConfirm} />
    </Sheet>
  )
}

function Body({ memberId, date, onConfirm }: { memberId: string; date: DateStr; onConfirm: Props['onConfirm'] }) {
  const { data } = useStore()
  // 오늘 주문에서 실제로 마시는 사람만 가격 입력 대상
  const resolved = resolveOrder(date, data)
  const ordered: LineBase[] = resolved.filter((l) => l.status === 'order' && l.order).map((l) => ({ memberId: l.memberId, order: l.order! }))
  // 상세에는 휴가가 아닌 멤버 전원: 주문·기본 메뉴가 있으면 미리 채우고, 없으면 직접 입력 ('안 마심'은 뺀다)
  const skipped = resolved.filter((l) => l.status === 'skipped').map((l) => l.memberId)
  const lines = detailLines({ prefilled: ordered, members: data.members, absences: data.absences, date, skipped })
  const participantsDefault = ordered.length
    ? ordered.map((l) => l.memberId)
    : data.members.filter((m) => !isAbsent(m.id, date, data.absences)).map((m) => m.id)

  const [form, setForm] = useState(() =>
    // 심부름은 주문이 없어도 '상세'에서 시작한다(각자 자기 주문 금액)
    initPricingForm({ settings: data.settings, lines, participantsDefault, priceList: data.priceList, startMode: isSplit(data.config) ? 'detail' : undefined, menus: data.menus }),
  )
  const b = buildPricing(form, lines)

  return (
    <div className="space-y-4 pb-2">
      <PricingFields form={form} onChange={setForm} lines={lines} idPrefix="buy" />
      <SheetFooter>
      <Button
        size="lg"
        className="w-full"
        disabled={!b.ok}
        onClick={() => onConfirm(memberId, b.pricing, form.saveToList && data.hasOrders ? diffPrices(data.priceList, priceInputsOf(form, lines)) : [])}
      >
        기록하기
      </Button>
      </SheetFooter>
    </div>
  )
}
