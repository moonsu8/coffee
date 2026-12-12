import type { DateStr, Member, Pricing, Purchase } from '../types'
import { formatShort } from './dates'
import { allocate, isValidPricing } from './fairness'

/**
 * 심부름 정산(순수 함수): 사 온 사람(기록의 memberId)에게 각자 얼마를 보내면 되는지.
 * 배분 규칙은 커피 수지와 같다(allocate를 그대로 쓴다): 영수증 총액을 메뉴 가격 비율(상세) 또는 똑같이(간단) 나누고,
 * 반올림 끝전과 본인 몫은 사 온 사람이 부담한다. 차액은 쌓지 않는다(그날로 끝).
 */

export interface Due {
  memberId: string
  amount: number
}

function weightsOf(pr: Pricing): { people: string[]; weights: number[] } {
  const people: string[] = []
  const weights: number[] = []
  if (pr.mode === 'detail') {
    for (const l of pr.lines!) {
      const i = people.indexOf(l.memberId)
      if (i >= 0) weights[i] += l.price
      else {
        people.push(l.memberId)
        weights.push(l.price)
      }
    }
  } else {
    for (const id of new Set(pr.participants!)) {
      people.push(id)
      weights.push(1)
    }
  }
  return { people, weights }
}

/** 보낼 돈 목록(멤버 순서, 탈퇴한 멤버는 뒤). 금액이 없거나 불완전하면 null */
export function settleUp(p: Purchase, members: Member[]): Due[] | null {
  if (!isValidPricing(p.pricing)) return null
  const { people, weights } = weightsOf(p.pricing)
  const { shares } = allocate(p.pricing.total, weights)
  const rank = new Map(members.map((m) => [m.id, m.order]))
  const of = (id: string) => rank.get(id) ?? Number.MAX_SAFE_INTEGER
  return people
    .map((memberId, i) => ({ memberId, amount: shares[i] }))
    .filter((d) => d.memberId !== p.memberId && d.amount > 0)
    .sort((a, b) => of(a.memberId) - of(b.memberId))
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/**
 * 복사·공유용 문구.
 *   ☕ 12/11(금) 커피 심부름
 *   B님에게 보낼 돈: A 4,500원 · C 2,000원
 *   송금: https://…   (붙인 경우만)
 */
export function buildSettleText(args: {
  prefix: string
  groupName: string
  date: DateStr
  buyerId: string
  dues: Due[]
  members: Member[]
  payLink?: string
}): string {
  const name = (id: string) => args.members.find((m) => m.id === id)?.name ?? '탈퇴한 멤버'
  const head = [args.prefix, formatShort(args.date), args.groupName].filter(Boolean).join(' ')
  const body = args.dues.length
    ? `${name(args.buyerId)}님에게 보낼 돈: ${args.dues.map((d) => `${name(d.memberId)} ${won(d.amount)}`).join(' · ')}`
    : `${name(args.buyerId)}님에게 보낼 돈이 없어요`
  return [head, body, args.payLink && args.dues.length ? `송금: ${args.payLink}` : ''].filter(Boolean).join('\n')
}
