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

export const CAMPUS_ART: Partial<Record<Exclude<SpaceKey, 'plaza'>, string>> = { dongduk, erica, hufs, inu, kangnam, khu, smu }
export const AVATAR_ART = { women: woman, men: man }
export const CAMPUS_SCENERY_HEIGHT = 200
