import black from '../../assets/avatars/black.png'
import man from '../../assets/avatars/man.png'
import sport from '../../assets/avatars/sport.png'
import woman from '../../assets/avatars/woman.png'
import manBeanie from '../../assets/onboarding/man-beanie.png'
import manComma from '../../assets/onboarding/man-comma.png'
import manPerm from '../../assets/onboarding/man-perm.png'
import womanBun from '../../assets/onboarding/woman-bun.png'
import womanPonytail from '../../assets/onboarding/woman-ponytail.png'
import womanWave from '../../assets/onboarding/woman-wave.png'
import type { Gender } from './onboardingState'

type Avatar = { id: string; name: string; image: string }

// Figma 아바타 옷장의 성별 코디 5종
export const AVATARS: Record<Gender, readonly Avatar[]> = {
  women: [
    { id: 'woman-wave', name: '긴 웨이브', image: womanWave },
    { id: 'woman-bun', name: '내추럴 번', image: womanBun },
    { id: 'woman-bob', name: '일자 단발', image: woman },
    { id: 'woman-straight', name: '긴 생머리', image: black },
    { id: 'woman-ponytail', name: '하이 포니테일', image: womanPonytail },
  ],
  men: [
    { id: 'man-beanie', name: '블랙 비니', image: manBeanie },
    { id: 'man-wolf', name: '울프컷·뿔테', image: man },
    { id: 'man-crop', name: '크롭컷', image: sport },
    { id: 'man-perm', name: '가르마펌', image: manPerm },
    { id: 'man-comma', name: '쉼표머리', image: manComma },
  ],
}

export function getDefaultAvatar(gender: Gender) {
  return AVATARS[gender][2].id
}
