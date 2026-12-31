import { useSyncExternalStore } from 'react'
import { getDefaultAvatar } from './avatars'
import type { ProfileDraft, Progress } from './onboardingState'

let progress: Progress = {
  invited: false,
  verified: false,
  profileSaved: false,
  school: '',
  draft: { gender: 'women', avatar: getDefaultAvatar('women'), nickname: '', major: '', age: '', mbti: '', ideal: '' },
}
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function updateProgress(patch: Partial<Progress>) {
  progress = { ...progress, ...patch }
  listeners.forEach((listener) => listener())
}

export function updateDraft(patch: Partial<ProfileDraft>) {
  updateProgress({ draft: { ...progress.draft, ...patch } })
}

// 저장소에 남기지 않는 탭 메모리의 입장 진행 상태
export function useProgress() {
  return useSyncExternalStore(subscribe, () => progress)
}
