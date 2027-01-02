export type MicrophoneCheck = 'passed' | 'failed' | 'skipped'

export type MetaverseProfile = {
  nickname: string
  gender: 'women' | 'men'
  avatarId: string
  school: string
  major: string
  age: number
  mbti?: string
  ideal?: string
  microphone: MicrophoneCheck
}

export type Gender = 'women' | 'men'
export type ProfileDraft = {
  gender: Gender
  avatar: string
  nickname: string
  major: string
  age: string
  mbti: string
  ideal: string
}
export type Progress = {
  invited: boolean
  verified: boolean
  profileSaved: boolean
  school: string
  microphone?: MicrophoneCheck
  draft: ProfileDraft
}
export type Step = 'verify' | 'profile' | 'mic'

export type InviteResult =
  | { status: 'open' }
  | { status: 'invalid' }
  | { status: 'closed' }
  | { status: 'early'; opensInMs: number }
export type SendResult =
  | { status: 'sent'; expiresInMs: number; resendInMs: number }
  | { status: 'notSchool' }
export type VerifyResult = { status: 'verified' | 'expired' | 'locked' } | { status: 'wrong'; attempts: number }

// 백엔드 명세 확정 전 화면이 필요로 하는 동작. 실제 경로와 스키마는 미확정
export type OnboardingApi = {
  checkInvite(code: string): Promise<InviteResult>
  sendCode(school: string, email: string): Promise<SendResult>
  verifyCode(code: string): Promise<VerifyResult>
  saveProfile(profile: ProfileDraft): Promise<{ status: 'saved' | 'nicknameTaken' }>
}

export const NICKNAME_MAX = 10
export const IDEAL_MAX = 20
export const CODE_LENGTH = 6
export const WRONG_CODE_LIMIT = 5
export const MBTI_TYPES = ['I', 'E'].flatMap((a) => ['S', 'N'].flatMap((b) => ['T', 'F'].flatMap((c) => ['J', 'P'].map((d) => a + b + c + d))))

// 앞 단계를 건너뛴 직접 접근의 복귀 경로
export function getRequiredPath(progress: Progress, step: Step, authenticated = false) {
  if (!progress.invited && !authenticated) return '/entry'
  if (step !== 'verify' && !progress.verified) return '/onboarding/verify'
  if (step === 'mic' && !progress.profileSaved) return '/onboarding/profile'
  return undefined
}

// 이모지를 한 글자로 세는 입력 길이
export function countCharacters(text: string) {
  return [...text].length
}

export function isCompleteCode(code: string) {
  return new RegExp(`^[0-9A-Za-z]{${CODE_LENGTH}}$`).test(code)
}

export function isEmail(text: string) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(text)
}

export function getNicknameError(nickname: string) {
  const length = countCharacters(nickname.trim())
  if (length < 2) return '닉네임은 2자 이상 적어 주세요.'
  if (length > NICKNAME_MAX) return `닉네임은 ${NICKNAME_MAX}자까지 쓸 수 있어요.`
  return undefined
}

export type DetailError = { field: 'major' | 'age' | 'ideal'; message: string }

// 첫 번째로 고쳐야 할 소개 항목
export function getDetailError({ major, age, ideal }: ProfileDraft): DetailError | undefined {
  if (!major.trim()) return { field: 'major', message: '학과를 적어 주세요.' }
  if (!/^\d{1,2}$/.test(age.trim())) return { field: 'age', message: '만 나이를 숫자로 적어 주세요.' }
  if (Number(age) < 19) return { field: 'age', message: '만 19세 이상만 참여할 수 있어요.' }
  if (countCharacters(ideal.trim()) > IDEAL_MAX) return { field: 'ideal', message: `이상형은 ${IDEAL_MAX}자까지 쓸 수 있어요.` }
  return undefined
}

export function formatRemaining(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

// 완료된 로컬 온보딩의 메타버스 프로필
export function getCompletedProfile(progress: Progress): MetaverseProfile | undefined {
  if (!progress.invited || !progress.verified || !progress.profileSaved || !progress.microphone) return
  const { nickname, gender, avatar, major, age, mbti, ideal } = progress.draft
  return {
    nickname: nickname.trim(), gender, avatarId: avatar, school: progress.school,
    major: major.trim(), age: Number(age), mbti: mbti.trim() || undefined,
    ideal: ideal.trim() || undefined, microphone: progress.microphone,
  }
}
