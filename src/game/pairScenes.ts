import type { SpaceKey } from '../metaverse/spaces'
import dongduk from '../assets/pair/dongduk.png'
import erica from '../assets/pair/erica.png'
import inu from '../assets/pair/inu.png'
import khu from '../assets/pair/khu.png'

// 1:1 배경과 두 사람이 서는 위치(화면 너비·높이 대비 %)
export type PairScene = { image: string; partnerX: number; ownX: number; feetY: number }

// 전용 배경이 없는 대학은 캠퍼스 배경 사용
export const PAIR_SCENES: Partial<Record<Exclude<SpaceKey, 'plaza'>, PairScene>> = {
  erica: { image: erica, partnerX: 43.6, ownX: 57.7, feetY: 64.8 },
  khu: { image: khu, partnerX: 33, ownX: 47.1, feetY: 73 },
  inu: { image: inu, partnerX: 43.6, ownX: 57.7, feetY: 76 },
  dongduk: { image: dongduk, partnerX: 54, ownX: 68.1, feetY: 77 },
}
