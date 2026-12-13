import { describe, expect, it } from 'vitest'
import { migrate, serialize } from '../lib/migrate'
import { SCHEMA_VERSION } from '../types'
import { termsOf } from './groups'
import { CUSTOM_PRESET_ID, configOf, pickerPresets, presetById } from './templates'
import { THEMES } from './themes'

const HIDDEN = ['stage', 'walk']

describe('그룹 추가 목록에서 숨긴 템플릿 (발표·산책)', () => {
  it('목록에는 8개만 보이고 발표·산책은 없다', () => {
    expect(pickerPresets().map((p) => p.id)).toEqual(['coffee', 'errand', 'lunch', 'notes', 'clean', 'recycle', 'dishes', CUSTOM_PRESET_ID])
  })

  it('숨긴 프리셋·테마·용어는 남아 있다 (이미 만든 그룹의 이름과 화면)', () => {
    expect(HIDDEN.map((id) => presetById(id).name)).toEqual(['발표', '산책'])
    expect(HIDDEN.map((id) => THEMES[presetById(id).themeId].id)).toEqual(HIDDEN)
    expect(HIDDEN.map((id) => termsOf(configOf(presetById(id))).doneBtn)).toEqual(['발표했어요', '다녀왔어요'])
    expect(termsOf(configOf(presetById('stage'))).heroEyebrow).toBe('ON STAGE')
    expect(termsOf(configOf(presetById('walk'))).heroEyebrow).toBe('WALK TIME')
  })

  it('이미 만든 그룹은 저장된 설정 그대로 읽고 저장한다', () => {
    const groups = HIDDEN.map((id) => ({
      id: `g-${id}`,
      name: id,
      emoji: presetById(id).emoji,
      schedule: presetById(id).schedule,
      config: configOf(presetById(id)),
      members: [{ id: 'a', name: '가', order: 1 }],
      records: [{ date: '2026-11-18', memberId: 'a' }],
      absences: [],
      skipDays: [],
    }))
    const out = JSON.parse(serialize(migrate({ schemaVersion: SCHEMA_VERSION, groups, updatedAt: 1 })))
    expect(out.groups).toEqual(groups)
  })
})
