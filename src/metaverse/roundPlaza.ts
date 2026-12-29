import type { Position } from './plazaMap.ts'

export const ROUND_COURT = { x: 576, y: 380, radiusX: 217, radiusY: 172 }

export const CAMPUSES = [
  { key: 'kangnam', name: '강남대학교', place: '목양호', color: '#c68b42', portal: { x: 302, y: 179 }, path: [{ x: 438, y: 280 }] },
  { key: 'khu', name: '경희대학교', place: '사색의 광장', color: '#ad6689', portal: { x: 576, y: 104 }, path: [{ x: 576, y: 226 }] },
  { key: 'dongduk', name: '동덕여자대학교', place: '본관', color: '#bc79bf', portal: { x: 850, y: 179 }, path: [{ x: 714, y: 280 }] },
  { key: 'inu', name: '인천대학교', place: '솔찬공원', color: '#609ed6', portal: { x: 146, y: 375 }, path: [{ x: 381, y: 375 }] },
  { key: 'smu', name: '상명대학교', place: '정문 언덕', color: '#659e80', portal: { x: 1006, y: 375 }, path: [{ x: 771, y: 375 }] },
  { key: 'hufs', name: '한국외국어대학교 글로벌캠퍼스', place: '명수당', color: '#677dba', portal: { x: 304, y: 663 },
    path: [{ x: 388, y: 663 }, { x: 463, y: 506 }] },
  { key: 'erica', name: '한양대학교 ERICA', place: '호수공원', color: '#cf655e', portal: { x: 848, y: 663 },
    path: [{ x: 764, y: 663 }, { x: 689, y: 506 }] },
] as const

export const PLAZA_PATHS: readonly (readonly Position[])[] = CAMPUSES.map(({ portal, path }) => [portal, ...path])
