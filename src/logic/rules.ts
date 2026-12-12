import type { GroupConfig } from '../types'

/**
 * 규칙 유형 판별 (한곳에서만).
 *  - 횟수 순번: fairness 'count'
 *  - 쏘기(커피 내기): fairness 'money' — 당번이 내고 차액이 쌓인다(커피 수지·당번 기준)
 *  - 심부름: fairness 'count' + settle 'split' — 당번은 사 오고 그날 각자 보낸다. 차액은 쌓지 않는다
 */
export const isSplit = (c: Pick<GroupConfig, 'fairness' | 'settle'>): boolean => c.fairness === 'count' && c.settle === 'split'

/** 금액·주문·가격표를 쓰는 그룹인가 (커피 전용 데이터 `coffee`를 갖는다) */
export const usesMoney = (c: Pick<GroupConfig, 'fairness' | 'settle'>): boolean => c.fairness === 'money' || isSplit(c)
