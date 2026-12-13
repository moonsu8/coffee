import { dotColor } from '@/logic/color'
import type { GroupConfig } from '@/types'

/** 그룹 색 점. 테두리를 글자색으로 둘러 옅은 색도 배경과 구분된다 */
export function GroupDot({ config }: { config: GroupConfig }) {
  return <span aria-hidden data-group-dot className="size-3 shrink-0 rounded-full border border-current" style={{ background: dotColor(config) }} />
}
