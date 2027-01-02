import { useSyncExternalStore } from 'react'
import { getDefaultAvatar } from './avatars'
import type { ProfileDraft, Progress } from './onboardingState'

const INITIAL_PROGRESS: Progress = {
  invited: false,
  verified: false,
  profileSaved: false,
  school: '',
  microphone: undefined,
  draft: { gender: 'women', avatar: getDefaultAvatar('women'), nickname: '', major: '', age: '', mbti: '', ideal: '' },
}
let progress = INITIAL_PROGRESS
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function updateProgress(patch: Partial<Progress>) {
  progress = { ...progress, ...patch }
  listeners.forEach((listener) => listener())
}

// 초대 코드 확인 직후 이전 인증과 프로필을 비우는 새 입장 절차
export function startProgress() {
  updateProgress({ ...INITIAL_PROGRESS, invited: true })
}

export function updateDraft(patch: Partial<ProfileDraft>) {
  updateProgress({ draft: { ...progress.draft, ...patch }, profileSaved: false, microphone: undefined })
}

// 저장소에 남기지 않는 탭 메모리의 입장 진행 상태
export function useProgress() {
  return useSyncExternalStore(subscribe, () => progress)
}
