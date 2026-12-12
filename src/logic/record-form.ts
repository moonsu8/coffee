import type { DateStr } from '@/types'

/**
 * 기록 시트에서 고른 날짜가 이미 차 있는지. 구매 기록은 날짜가 키(하루 1건)라
 * 차 있는 날짜에 저장하면 덮어쓰게 된다.
 * editing: 수정 중인 기록의 원래 날짜. 새 기록을 추가할 때는 null.
 */
export function isDateTaken(records: { date: DateStr }[], date: DateStr, editing: DateStr | null): boolean {
  return date !== editing && records.some((r) => r.date === date)
}
