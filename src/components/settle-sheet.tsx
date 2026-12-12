import { Copy } from 'lucide-react'
import { useRef, useState } from 'react'
import { copyText } from '@/lib/effects'
import { normalizePayLink, readPayLink, writePayLink } from '@/lib/paylink'
import { sharePrefix } from '@/logic/groups'
import { buildSettleText, settleUp } from '@/logic/settle'
import { useStore } from '@/store/store'
import type { DateStr } from '@/types'
import { useToast } from './toast'
import { Button } from './ui/button'
import { Sheet, SheetFooter } from './ui/sheet'

/** 심부름 정산 결과: 사 온 사람에게 보낼 돈을 보여 주고 복사한다. 앱은 돈을 다루지 않는다 */
export function SettleSheet({ date, onClose }: { date: DateStr | null; onClose: () => void }) {
  const last = useRef<DateStr>(date ?? '')
  if (date) last.current = date
  return (
    <Sheet open={!!date} onOpenChange={(o) => !o && onClose()} title="보낼 돈" description="각자 확인하고 직접 보내요. 앱은 돈을 다루지 않아요">
      <Body key={last.current} date={last.current} onClose={onClose} />
    </Sheet>
  )
}

function Body({ date, onClose }: { date: DateStr; onClose: () => void }) {
  const { data } = useStore()
  const toast = useToast()
  const purchase = data.purchases.find((p) => p.date === date)
  const dues = purchase ? settleUp(purchase, data.members) : null
  const buyerId = purchase?.memberId ?? ''
  // 송금 링크는 사 온 사람의 것만, 이 기기에 저장한 값을 쓴다
  const [link, setLink] = useState(() => readPayLink(data.groupId, buyerId))
  const [attach, setAttach] = useState(true)
  const valid = normalizePayLink(link)
  const buyerName = data.members.find((m) => m.id === buyerId)?.name ?? '사 온 사람'
  const changeLink = (v: string) => {
    setLink(v)
    writePayLink(data.groupId, buyerId, v) // 올바른 주소(또는 빈칸)일 때만 저장된다
  }
  if (!purchase || !dues) return <p className="pb-4 text-[15px] text-ink-2">금액이 없는 기록이에요. 기록 탭에서 금액을 넣으면 계산해 드려요.</p>

  const text = buildSettleText({
    prefix: sharePrefix(data),
    groupName: data.name,
    date,
    buyerId: purchase.memberId,
    dues,
    members: data.members,
    payLink: attach && valid ? valid : undefined,
  })

  const copy = async () => {
    const ok = await copyText(text)
    toast({ message: ok ? '보낼 돈 안내를 복사했어요' : '복사에 실패했어요. 글을 길게 눌러 복사해 주세요', duration: 2500 })
  }

  return (
    <div className="space-y-4 pb-2">
      <p aria-label="정산 내용" className="rounded-2xl bg-surface-2 p-4 text-[15px] leading-relaxed font-semibold break-words whitespace-pre-wrap select-text">
        {text}
      </p>
      {dues.length > 0 && (
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-ink-2">
            {buyerName}님의 송금 링크 (선택)
            <input
              type="url"
              inputMode="url"
              autoComplete="off"
              aria-label="송금 링크"
              placeholder="https://"
              value={link}
              onChange={(e) => changeLink(e.target.value)}
              className="mt-1.5 min-h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 text-[16px] font-semibold text-ink placeholder:font-normal placeholder:text-ink-2/70"
            />
          </label>
          {link.trim() !== '' && !valid && <p className="text-[13px] font-semibold text-caramel-ink">https:// 로 시작하는 송금 링크만 붙일 수 있어요. 계좌번호는 적지 마세요.</p>}
          {valid && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-surface-2 px-4">
              <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} className="size-5 shrink-0 accent-[var(--caramel)]" />
              <span className="text-[15px] font-semibold">문구에 붙이기</span>
            </label>
          )}
          <p className="text-[13px] leading-snug text-ink-2">링크를 열면 이름 일부가 보여요. 링크는 이 기기에만 저장되고, 앱은 돈을 직접 다루지 않아요.</p>
        </div>
      )}
      <SheetFooter className="flex gap-2">
        <Button variant="soft" size="lg" className="flex-1" onClick={onClose}>
          닫기
        </Button>
        <Button size="lg" className="flex-1" onClick={() => void copy()}>
          <Copy size={18} /> 복사
        </Button>
      </SheetFooter>
    </div>
  )
}
