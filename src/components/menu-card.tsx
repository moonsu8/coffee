import { Reorder, useDragControls } from 'framer-motion'
import { GripVertical, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Card, SectionTitle } from '@/components/common'
import { useToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { useHoldDrag } from '@/lib/hold-drag'
import { cn } from '@/lib/utils'
import { menuList } from '@/logic/menu'
import { canUseMenuName, membersUsingMenu, missingPresets } from '@/logic/menu-edit'
import { useStore } from '@/store/store'

/** 설정 > 메뉴 목록: 기본 메뉴와 직접 추가한 메뉴의 이름 수정·삭제·순서. 순서는 주문 시트와 금액 시트에 그대로 쓰인다 */
export function MenuCard() {
  const { data, addMenu, removeMenu, reorderMenus, restorePresetMenus } = useStore()
  const toast = useToast()
  const [input, setInput] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  // 드래그 중에는 로컬 상태로, 놓는 시점에 저장
  const [order, setOrder] = useState<string[] | null>(null)
  const names = order ?? menuList(data.menus, data.customMenus).map((m) => m.name)
  const using = deleting ? membersUsingMenu(data, deleting) : []

  const remove = (name: string) => {
    const undo = removeMenu(name)
    toast({ message: `${name} 메뉴를 삭제했어요`, actionLabel: '되돌리기', onAction: undo })
  }

  return (
    <Card>
      <SectionTitle>메뉴 목록</SectionTitle>
      <p className="mb-3 text-[13px] text-ink-2">이름을 누르면 고칠 수 있어요. 오른쪽 손잡이를 꾹 눌러 끌면 순서가 바뀌고, 주문할 때도 이 순서로 보여요.</p>
      <Reorder.Group axis="y" values={names} onReorder={setOrder} className="space-y-1.5">
        {names.map((name) => (
          <MenuRow
            key={name}
            name={name}
            onDrop={() => {
              if (order) reorderMenus(order)
              setOrder(null)
            }}
            onRename={() => setRenaming(name)}
            onDelete={() => (membersUsingMenu(data, name).length ? setDeleting(name) : remove(name))}
          />
        ))}
      </Reorder.Group>
      {names.length === 0 && <p className="py-4 text-center text-sm text-ink-2">메뉴를 추가해 주세요</p>}
      {missingPresets(data).length > 0 && (
        <Button variant="ghost" className="mt-2 w-full" onClick={restorePresetMenus}>
          지운 기본 메뉴 다시 넣기
        </Button>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          addMenu(input)
          setInput('')
        }}
      >
        <input
          aria-label="추가할 메뉴 이름"
          value={input}
          maxLength={14}
          onChange={(e) => setInput(e.target.value)}
          placeholder="예) 유자차"
          className="min-h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface-2 px-4 text-base placeholder:text-ink-2/70"
        />
        <Button variant="dark" type="submit" disabled={!canUseMenuName(data, input)}>
          추가
        </Button>
      </form>

      <RenameSheet name={renaming} onClose={() => setRenaming(null)} />

      <Sheet
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`${deleting ?? ''} 메뉴를 삭제할까요?`}
        description={`${using.map((m) => m.name).join('·')}님의 기본 메뉴예요. 삭제하면 '미정'이 돼요. 지난 기록은 그대로 남아요.`}
      >
        <div className="flex gap-2 pt-2">
          <Button variant="soft" size="lg" className="flex-1" onClick={() => setDeleting(null)}>
            취소
          </Button>
          <Button
            variant="danger"
            size="lg"
            className="flex-1"
            onClick={() => {
              if (deleting) remove(deleting)
              setDeleting(null)
            }}
          >
            삭제
          </Button>
        </div>
      </Sheet>
    </Card>
  )
}

function MenuRow({ name, onDrop, onRename, onDelete }: { name: string; onDrop: () => void; onRename: () => void; onDelete: () => void }) {
  const controls = useDragControls()
  const { holding, handleProps } = useHoldDrag(controls)
  return (
    <Reorder.Item
      value={name}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      whileDrag={{ scale: 1.03, boxShadow: '0 16px 32px -12px rgb(62 39 35 / 0.35)' }}
      data-holding={holding || undefined}
      className={cn('relative flex min-h-12 select-none items-center rounded-2xl bg-surface-2 pr-1 [-webkit-touch-callout:none]', holding && 'outline-2 outline-caramel')}
    >
      <button onClick={onRename} aria-label={`${name} 이름 수정`} className="min-h-12 min-w-0 flex-1 truncate rounded-2xl pl-4 text-left text-[15px] font-semibold">
        {name}
      </button>
      <button aria-label={`${name} 메뉴 삭제`} onClick={onDelete} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-danger/10 hover:text-danger">
        <X size={18} />
      </button>
      <button
        aria-label={`${name} 순서 바꾸기`}
        {...handleProps}
        className="grid size-11 shrink-0 cursor-grab touch-pan-y select-none place-items-center text-ink-2 [-webkit-touch-callout:none] active:cursor-grabbing"
      >
        <GripVertical size={20} />
      </button>
    </Reorder.Item>
  )
}

function RenameSheet({ name, onClose }: { name: string | null; onClose: () => void }) {
  const last = useRef(name ?? '')
  if (name) last.current = name
  return (
    <Sheet open={!!name} onOpenChange={(o) => !o && onClose()} title="메뉴 이름 수정" description="지난 기록의 이름은 그대로 남아요. 기본 메뉴와 가격표는 새 이름을 따라가요.">
      <RenameForm key={last.current} name={last.current} onClose={onClose} />
    </Sheet>
  )
}

function RenameForm({ name, onClose }: { name: string; onClose: () => void }) {
  const { data, renameMenu } = useStore()
  const [value, setValue] = useState(name)
  const [saved, setSaved] = useState(false) // 저장 뒤 닫히는 동안에는 '이미 있는 이름'을 보이지 않는다
  const next = value.trim()
  const usable = canUseMenuName(data, next, name)
  return (
    <form
      className="pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!usable) return
        setSaved(true)
        renameMenu(name, next)
        onClose()
      }}
    >
      <input
        aria-label="메뉴 이름"
        value={value}
        maxLength={14}
        onChange={(e) => setValue(e.target.value)}
        className="min-h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 text-base font-semibold"
      />
      {!saved && next && !usable && <p className="mt-1.5 text-[13px] text-caramel-ink">쓸 수 없는 이름이에요 (이미 있거나 '안 마심').</p>}
      <SheetFooter>
        <Button
          size="lg"
          className="w-full"
          disabled={!usable}
          onClick={() => {
            setSaved(true)
            renameMenu(name, next)
            onClose()
          }}
        >
          저장
        </Button>
      </SheetFooter>
    </form>
  )
}
