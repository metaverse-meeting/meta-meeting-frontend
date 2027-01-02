import { useState } from 'react'
import { Navigate, useNavigate, useOutletContext } from 'react-router'
import check from '../../assets/onboarding/check.svg'
import checkSelected from '../../assets/onboarding/check-selected.svg'
import left from '../../assets/onboarding/left.svg'
import open from '../../assets/onboarding/open.svg'
import right from '../../assets/onboarding/right.svg'
import { LOCAL_DEMO, type AppSession } from '../../session'
import { AVATARS, getDefaultAvatar } from './avatars'
import { Field } from './Field'
import { OnboardingScene, StepCard } from './OnboardingLayout'
import { DEMO_TAKEN_NICKNAME } from './onboardingDemo'
import {
  countCharacters, getDetailError, getNicknameError, getRequiredPath, IDEAL_MAX, MBTI_TYPES, NICKNAME_MAX,
  type DetailError, type ProfileDraft,
} from './onboardingState'
import { updateDraft, updateProgress, useProgress } from './onboardingStore'
import { useApiAction } from './useApiAction'

const GENDERS = [['women', '여자'], ['men', '남자']] as const

type CharacterProps = { draft: ProfileDraft; error?: string; onError: (message?: string) => void; onBack: () => void; onNext: () => void }

// 성별·코디·닉네임을 고르는 프로필 첫 화면
function CharacterStep({ draft, error, onError, onBack, onNext }: CharacterProps) {
  const avatars = AVATARS[draft.gender]
  const selected = Math.max(0, avatars.findIndex(({ id }) => id === draft.avatar))
  const at = (offset: number) => avatars[(selected + offset + avatars.length) % avatars.length]
  const current = avatars[selected]
  const side = (offset: number) => {
    const avatar = at(offset)
    return <button key={avatar.id} type="button" className="avatar-side pixel-card ui-focus" data-far={Math.abs(offset) === 2 || undefined}
      aria-label={avatar.name + ' 고르기'} onClick={() => updateDraft({ avatar: avatar.id })}>
      <img src={avatar.image} width={128} height={160} alt="" />
    </button>
  }
  return (
    <form className="character-step" noValidate onSubmit={(event) => {
      event.preventDefault()
      const message = getNicknameError(draft.nickname)
      onError(message)
      if (!message) onNext()
    }}>
      <div className="character-heading">
        <h1>내 캐릭터를 골라 주세요</h1>
        <p>광장에서 보이는 내 모습이에요. 나중에 바꿀 수 있어요</p>
      </div>
      <div className="character-genders" role="group" aria-label="성별">
        {GENDERS.map(([gender, label]) => <button key={gender} type="button" className="ui-button" aria-pressed={draft.gender === gender}
          onClick={() => { if (draft.gender !== gender) updateDraft({ gender, avatar: getDefaultAvatar(gender) }) }}>{label}</button>)}
      </div>
      <div className="character-stage" role="group" aria-label="캐릭터">
        {side(-2)}{side(-1)}
        <button type="button" className="ui-button character-arrow" aria-label="이전 캐릭터" onClick={() => updateDraft({ avatar: at(-1).id })}><img src={left} width={24} height={24} alt="" /></button>
        <div className="avatar-selected pixel-card" role="status">
          <img src={current.image} width={192} height={240} alt={current.name + ' 선택됨'} />
          <span className="avatar-check pixel-face"><img src={checkSelected} width={24} height={24} alt="" /></span>
        </div>
        <button type="button" className="ui-button character-arrow" aria-label="다음 캐릭터" onClick={() => updateDraft({ avatar: at(1).id })}><img src={right} width={24} height={24} alt="" /></button>
        {side(1)}{side(2)}
      </div>
      <div className="onboarding-card character-card">
        <Field label="닉네임" placeholder={`2~${NICKNAME_MAX}자`} autoComplete="off" counter={`${countCharacters(draft.nickname)}/${NICKNAME_MAX}`}
          value={draft.nickname} error={error} onChange={(event) => { updateDraft({ nickname: event.target.value }); onError(undefined) }} />
        <div className="onboarding-actions">
          <button type="button" className="ui-button onboarding-back" onClick={onBack}>이전</button>
          <button type="submit" className="ui-button ui-primary">다음</button>
        </div>
      </div>
    </form>
  )
}

// 캐릭터 선택과 소개 입력의 두 단계 프로필
export default function ProfilePage() {
  const session = useOutletContext<AppSession>()
  const progress = useProgress()
  const { draft } = progress
  const navigate = useNavigate()
  const { pending, error, setError, run } = useApiAction()
  const [page, setPage] = useState<'character' | 'details'>('character')
  const [nicknameError, setNicknameError] = useState<string>()
  const [detailError, setDetailError] = useState<DetailError>()

  const required = getRequiredPath(progress, 'profile', session.status === 'authenticated')
  if (required) return <Navigate to={required} replace />

  if (page === 'character') return (
    <OnboardingScene faded demoHint={LOCAL_DEMO && `이미 쓰는 닉네임 예시: ${DEMO_TAKEN_NICKNAME}`}>
      <CharacterStep draft={draft} error={nicknameError} onError={setNicknameError} onBack={() => navigate('/onboarding/verify')} onNext={() => setPage('details')} />
    </OnboardingScene>
  )

  function change(patch: Partial<ProfileDraft>) {
    updateDraft(patch)
    setDetailError(undefined)
    setError(undefined)
  }

  async function submit() {
    const invalid = getDetailError(draft)
    setDetailError(invalid)
    if (invalid) return
    const result = await run((api) => api.saveProfile({
      ...draft, nickname: draft.nickname.trim(), major: draft.major.trim(), age: draft.age.trim(), ideal: draft.ideal.trim(),
    }))
    if (!result) return
    if (result.status === 'nicknameTaken') {
      setNicknameError('이미 쓰고 있는 닉네임이에요.')
      setPage('character')
      return
    }
    updateProgress({ profileSaved: true })
    navigate('/onboarding/mic')
  }

  const avatar = AVATARS[draft.gender].find(({ id }) => id === draft.avatar)
  const fieldError = (field: DetailError['field']) => detailError?.field === field ? detailError.message : undefined
  return (
    <OnboardingScene demoHint={LOCAL_DEMO && '입력한 내용은 저장되지 않아요'}>
      <div className="onboarding-character">
        <img src={avatar?.image} width={192} height={240} alt="" />
        <span className="pixel-face">{draft.nickname.trim()} (나)</span>
      </div>
      <StepCard step={3} screen="details" title="나를 소개해 주세요" description="같은 그룹과 1:1 상대에게만 보여요"
        badge={<span className="onboarding-badge pixel-face"><img src={check} width={18} height={18} alt="" />학교 인증 완료</span>}
        onSubmit={() => void submit()} actions={<>
          {error && <p className="onboarding-error" role="alert">{error}</p>}
          <button type="button" className="ui-button onboarding-back" onClick={() => setPage('character')}>이전</button>
          <button type="submit" className="ui-button ui-primary" disabled={pending}>다음</button>
        </>}>
        <Field label="학과" placeholder="예: 경영학과" autoComplete="off" maxLength={30} value={draft.major} error={fieldError('major')}
          onChange={(event) => change({ major: event.target.value })} />
        <div className="onboarding-columns">
          <Field label="만 나이" placeholder="19세 이상" inputMode="numeric" autoComplete="off" maxLength={2} value={draft.age} error={fieldError('age')}
            onChange={(event) => change({ age: event.target.value })} />
          <div className="onboarding-field">
            <div className="onboarding-field-head"><label htmlFor="onboarding-mbti">MBTI</label><span>선택</span></div>
            <div className="onboarding-input pixel-face">
              <select id="onboarding-mbti" className="ui-input" data-empty={!draft.mbti || undefined} value={draft.mbti} onChange={(event) => change({ mbti: event.target.value })}>
                <option value="">골라 주세요</option>
                {MBTI_TYPES.map((type) => <option key={type}>{type}</option>)}
              </select>
              <img src={open} width={24} height={24} alt="" />
            </div>
          </div>
        </div>
        <Field label="이상형 (선택)" placeholder="예: 자기 이야기를 잘하는 사람" autoComplete="off" counter={`${countCharacters(draft.ideal)}/${IDEAL_MAX}`}
          value={draft.ideal} error={fieldError('ideal')} onChange={(event) => change({ ideal: event.target.value })} />
      </StepCard>
    </OnboardingScene>
  )
}
