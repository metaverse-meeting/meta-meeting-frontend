import type { SpaceKey } from '../metaverse/spaces'
import dongduk from './campuses/dongduk.png'
import erica from './campuses/erica.png'
import hufs from './campuses/hufs.png'
import inu from './campuses/inu.png'
import kangnam from './campuses/kangnam.png'
import khu from './campuses/khu.png'
import smu from './campuses/smu.png'
import woman from './avatars/woman.png'
import man from './avatars/man.png'
import sport from './avatars/sport.png'
import black from './avatars/black.png'

export const CAMPUS_ART: Partial<Record<Exclude<SpaceKey, 'plaza'>, string>> = { dongduk, erica, hufs, inu, kangnam, khu, smu }
export const AVATAR_ART = { women: woman, men: man }
export const WORLD_AVATAR_ART = { minimal: man, modern: woman, sport, black }
export type AvatarId = keyof typeof WORLD_AVATAR_ART
const demoAvatarIds = Object.keys(WORLD_AVATAR_ART) as AvatarId[]

// 사용자 ID 기반 시연용 코디 선택
export function getDemoAvatarId(userId: string): AvatarId {
  let hash = 0
  for (const character of userId) hash = (Math.imul(hash, 31) + character.codePointAt(0)!) >>> 0
  return demoAvatarIds[hash % demoAvatarIds.length]
}
