# 썸플

전국 대학생을 위한 가상 캠퍼스 만남 이벤트다. 제품 목표는 [MVP 요구사항](docs/PRD.md)에 정리했다.

현재 로컬 Socket.IO에서 Figma 확장 광장의 접속·이동·공개 채팅이 동작한다. 대학 포털은 로컬 공간으로 이동하며, 답글·귓속말·그룹 대화·비공개 연결·신고 안내는 탭 내 시연이다. Spring STOMP 광장 어댑터는 구현되어 있으며 실서버 검증은 대기 중이다. [단계별 구현과 검증 상태](docs/TASKS.md#4-phase-2--mvp)

## 로컬 실행

Node.js 24와 npm을 사용한다. 의존성을 설치한 뒤 별도 터미널에서 서버와 프론트엔드를 실행한다.

```sh
npm ci
npm run dev:server
```

```sh
npm run dev
```

브라우저에서 `http://localhost:5173`을 열고 개발용 메타버스를 선택하거나 `http://localhost:5173/metaverse`로 바로 접속한다. 임시 서버는 `127.0.0.1:3001`에 바인딩되며 파일 변경을 감시한다. 재시작 시 서버 메모리의 참가자 정보가 초기화되고 브라우저가 재접속한다. PowerShell에서 스크립트 실행이 제한되면 `npm.cmd`를 사용한다.

### 온보딩 프로필 시연

로컬 개발 서버에서 랜딩 → 이벤트 입장 → 대학 이메일 인증 → 프로필 → 마이크 점검을 진행한다. 초대 코드와 인증번호는 개발 화면에 표시된다. 완료한 프로필은 현재 탭의 메모리로 전달된다. 새 입장 또는 새로고침 시 초기화된다.

광장·캠퍼스의 내 캐릭터, 내 채팅, 그룹 대기석·자기소개에서 선택한 닉네임과 아바타를 확인할 수 있다. 마이크 점검 실패·건너뛰기는 광장 입장을 허용하며 그룹 참여 버튼을 비활성화한다. 개발용 `/metaverse` 직접 진입은 기존 시연 좌석 선택을 유지한다. 다른 탭에서는 기존 소켓 참가자 이름과 아바타가 표시된다.

### 환경변수

주소나 포트를 바꾸려면 `.env.example`을 `.env`로 복사한 뒤 두 프로세스를 다시 시작한다.

| 변수 | 용도와 기본 예시 |
| --- | --- |
| `VITE_REALTIME_TRANSPORT` | `socketio`가 기본이며 Spring 광장 확인 시 `stomp`를 선택 |
| `VITE_PROTOTYPE_SOCKET_URL` | 브라우저가 접속하는 로컬 소켓 주소. `http://127.0.0.1:3001` |
| `PROTOTYPE_PORT` | 임시 서버의 루프백 포트. `3001` |
| `PROTOTYPE_CLIENT_ORIGINS` | 임시 서버의 허용 오리진. Vite의 호스트·포트와 맞춘다 |
| `VITE_BACKEND_API_URL` | Spring API 기본 주소. 예시 `http://localhost:8080/api/v1` |
| `VITE_STOMP_WS_URL` | Spring WebSocket 주소. 예시 `ws://localhost:8080/ws` |

Spring 검증 시 팀에서 제공한 환경과 온보딩 완료 테스트 계정을 사용한다. 개발 화면에서 Access Token을 입력하며 Vite 환경변수에는 자격 증명이나 비밀 키를 넣지 않는다. 주소와 권한 범위는 [API 문서](docs/API.md)와 [실시간 통신 문서](docs/SOCKET_EVENTS.md)를 참고한다.

## Phase 2-8 시연과 출시 검증

두 PC 브라우저에서 `http://localhost:5173/metaverse?groupTime=quick&safetyDemo=1`을 연다.

1. 두 화면에서 광장 입장 인원, 방향키·WASD 이동, 공개 채팅과 말풍선을 확인한다.
2. 공개 메시지의 **답글**을 선택해 대상 표시와 취소를 확인한다. **답글 알림 시연**으로 해당 탭의 알림을 확인한다. 가까운 캐릭터에서 Q를 눌러 귓속말 모의 수락·거절·종료를 확인한다.
3. 인천대 포털과 솔찬공원에서 E를 사용해 2:2 대기, 가상 참가자 입장과 3초 카운트다운을 시작한다. 자기소개 후 A/B를 선택하고 두 투표에서 **같은 질문 이어가기**와 **다음 질문**을 각각 체험한다.
4. 세 타임 뒤 **가상 결과 시나리오**를 고른다. **선택 없음**은 광장 복귀로, **상호 선택과 공개 동의**는 1:1로 이어진다. 시연용 ID만 입력한다. **비공개 유지**나 **연결 후 상대 응답 없음**으로 ID가 표시되지 않는 경로도 확인한다.
5. 개발 옵션으로 가상 연결 끊김·복구 및 그룹 취소를 체험한다. 두 브라우저의 공개 채팅 복구를 보려면 로컬 Socket.IO 서버를 재시작한다.

로컬 Socket.IO가 실제로 전달하는 데이터는 광장 접속·위치·공개 채팅이다. 답글·알림·귓속말, 4인 그룹, 음성 상태, 호감 결과, 연락처 공개 및 신고·문의는 시연 모드에 남아 있다. 기본 서버는 루프백에 바인딩되어 실제 휴대폰에서 이 주소로 접속할 수 없다.

**이번 시연 범위**는 로컬 Socket.IO와 브라우저 검증이다. 초대·대학 인증·실제 프로필과 마이크, 서버 4인 그룹·1:1 음성, 연락처 공개 권한, 실제 신고 접수·세션 복구는 백엔드 검증 차수로 이관한다. 같은 Wi-Fi의 임시 로컬 프록시를 통해 사용자 휴대폰에서 시연이 정상 동작하는 것을 수동 확인했다. 세부 UI 수정은 남아 있다. [통합 검증 표와 남은 검증](docs/TASKS.md#phase-2-8-mvp-통합-검증)

## 조작과 코드 위치

- 방향키·WASD로 이동하고 E로 포털·대학 장소·안내판과 상호작용한다. 가까운 사용자는 클릭하거나 Q로 귓속말 시연을 시작한다.
- Enter로 공개 채팅에 진입한다. Escape나 맵 클릭으로 이동을 복구한다. 모바일 가로 화면에서는 방향 패드와 상호작용 버튼을 사용한다.
- `?coords=1`은 디버그 좌표, `?groupTime=quick`은 개발용 압축 시간, `?safetyDemo=1`은 개발용 연결 예외 시연을 표시한다.

| 위치 | 역할 |
| --- | --- |
| `src/App.tsx`, `src/ui/` | 공간 전환·화면 상태·모달과 포커스 |
| `src/metaverse/` | Phaser 맵·입력·충돌·아바타 및 Socket.IO·STOMP 연결 |
| `src/chat/` | 공개 채팅 UI, 로컬 답글과 귓속말 |
| `src/game/` | 그룹 대기·대화·비공개 연결 시연과 상태 모델 |
| `server/` | 루프백 Socket.IO 서버와 자동 테스트 |
| `docs/` | 요구사항, [아키텍처](docs/ARCHITECTURE.md), [진행 및 검증 기록](docs/TASKS.md) |

이전 퀴즈와 매칭권 UI의 검증 화면은 [Phase 1 기록](docs/TASKS.md#3-phase-1--prototype)에 있다. 퀴즈·매칭권 상태 모델과 테스트는 이전 동작의 회귀 확인용으로 보존한다.

## 캠퍼스 디자인 에셋

7개 대학 배경은 [팀 Figma의 신규 Map 이미지 섹션](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2079-66461)에서 V2 4px 1440×810으로 내보냈습니다. 그룹·1:1 시연 공간은 현재 대학의 배경을 공유합니다. 광장 배경과 기존 STOMP 경로의 아바타는 기존 그래픽을 사용합니다.

[인천대학교 실행 화면](docs/design-campus.png)

광장 화면은 최신 Figma의 픽셀 HUD와 채팅 배치를 사용합니다. 귓속말의 별도 발신·수신 화면은 참조 프레임이 비어 있어 확인된 공통 요청 창 스타일을 사용합니다. [광장 실행 화면](docs/design-plaza.png)

로컬 공동 광장은 [Figma 확장 광장 원본](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2181-11203)을 사용합니다. [광장 좌표와 서버 협의 항목](docs/ARCHITECTURE.md#step-d-최종-공동-광장-좌표)

확장 광장 PNG를 불러오지 못하면 장소 정보에서 오류를 안내합니다. 기존 배경 대체 렌더링과 이동·채팅 경로는 유지합니다.

## 그룹 대화 및 1:1 시연 UI

맵 입장·질문 선택 미리보기 구간은 캠퍼스 배경을 화면 전체에 배치합니다. 네 참가자를 배치하고 공통 좌석·타이머·선택지 스타일을 사용합니다. 음성 상태, 호감 선택, 상호 동의와 연락처 공개는 로컬 시연입니다. [그룹 질문 화면](docs/design-group.png)

## 공통 UI 사용법

`src/ui/ui.css`의 색상·텍스트·간격·모서리 토큰과 기존 `Modal` 컴포넌트를 온보딩 화면에서 재사용합니다. 단독 화면에서도 이 CSS를 불러오면 같은 스타일을 사용할 수 있습니다. [기본 디자인 토큰](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2021-60686) · [공통 컴포넌트](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2072-31568)

| 요소 | 사용법 |
| --- | --- |
| 버튼 | `ui-button`에 주요 동작은 `ui-primary`, 민트 강조는 `ui-accent`를 추가합니다. 비활성에는 `disabled`, 토글에는 `aria-pressed`를 사용합니다. |
| 입력 | 레이블과 `ui-input`을 사용합니다. 오류는 `aria-invalid="true"`를 설정하고 `aria-describedby`로 오류 문구를 연결합니다. |
| 선택 | 선택 버튼은 `ui-button ui-choice`, 라디오는 `ui-option ui-choice` 레이블 안에 둡니다. 체크박스는 `ui-option`으로 감싸고 네이티브 입력을 사용합니다. |
| 카드·안내 | `ui-card`, `ui-status`를 사용합니다. `ui-error` 또는 `ui-success`와 함께 상태 문구도 표시합니다. |
| 모달 | 기존 `Modal`과 `ui-stack`, `ui-actions`를 사용합니다. 모달의 제목 포커스와 내부 스크롤은 기존 동작을 따릅니다. |

메타버스 UI는 Pretendard Variable v1.3.9 웹폰트를 로컬로 제공하고 로드 전에는 시스템 글꼴을 사용합니다. Figma에서 별도 정의가 확인되지 않은 경고 및 모달 뒤 배경은 기존 값을 유지합니다. [공식 웹폰트](https://github.com/orioncactus/pretendard#웹폰트) · [SIL OFL 1.1](src/assets/fonts/Pretendard-OFL.txt)

## 페이지 라우팅

| 경로 | 영역 |
| --- | --- |
| `/`, `/entry` | 랜딩·이벤트 입장 |
| `/onboarding/verify`, `/onboarding/profile`, `/onboarding/mic` | 온보딩 담당 · `src/pages/onboarding/` |
| `/metaverse` | 메타버스 담당 · `src/pages/MetaversePage.tsx`와 기존 하위 모듈 |
| 그 외 | 페이지 없음 안내 |

`src/App.tsx`는 팀 공통 라우팅과 세션 경계다. 운영 빌드에서는 서버 세션과 온보딩을 확인하기 전 메타버스에 진입할 수 없다. 현재 인증 API 연동은 대기 중이며 개발 서버에서만 기존 로컬 시연 경로가 열린다. 온보딩의 서버 응답은 개발 서버에서만 `src/pages/onboarding/onboardingDemo.ts`가 대신하며 화면 왼쪽 아래에 시연용 코드를 안내한다. 운영 빌드는 시연 응답 없이 서버 준비 안내를 표시한다. 참가 신청 버튼은 `VITE_APPLICATION_FORM_URL`에 외부 폼 주소를 넣으면 활성화된다. 정적 호스팅에서는 앱 경로의 직접 접근·새로고침을 위해 `index.html`로 SPA fallback을 설정한다. [React Router SPA 배포](https://reactrouter.com/how-to/spa)

## 팀 협업

- GitHub Issue에 작업 범위·완료 기준·선행 작업을 기록한다. 최신 `main`을 기준으로 `feat/기능명`, `fix/문제명`, `refactor/개선명`, `docs/문서명`처럼 영문 소문자와 하이픈으로 브랜치를 만든다.
- 커밋은 `type: 변경 사항 요약` 형식으로 작업 목적별로 나눈다. PR은 `main`을 대상으로 [저장소 템플릿](.github/pull_request_template.md)을 사용하고 Issue, 실제 검증 결과, 제한사항을 적는다. 병합은 담당 개발자가 검토한 뒤 진행한다.
- 다른 팀원의 작업 영역과 미커밋 변경은 협의 후 수정한다. 기존 React·Phaser 책임을 유지하고 필요한 범위만 편집한다.
- 주요 함수·컴포넌트·훅에는 한국어 한 줄 명사형 역할 주석을 사용한다. 자명한 코드의 주석은 생략하고 권한·개인정보·타이머의 전제는 남긴다.
- PR 전 `npm run lint`, `npm run build`(TypeScript 검사 포함), `npm test`와 변경 영역의 브라우저 회귀를 실행한다. 로컬 `AGENTS.md`, `docs/backend/`, `docs/reference/`, `.env`에는 팀 전용 자료나 설정을 보관하며 Git에서 제외한다.

## Phase 3 실제 백엔드 연동 준비

현재 구현과 서버·음성 연동의 선행 계약, 검증 기준 및 의존성 감사 대응은 [Phase 3 연동 계획](docs/INTEGRATION.md)에 정리한다.

그룹·1:1 화면에서 공통 LiveKit 모듈을 연결하는 방법은 [Phase 3-1 음성 모듈](docs/INTEGRATION.md#phase-3-1-공통-음성-모듈)을 참고한다. 로컬 데모는 기존 실행 방법을 사용한다.

메타버스 왼쪽 메뉴에서 전체 채팅 또는 대학 대화 현황을 열고, 우측 HUD에서 현재 장소와 남은 그룹 대화 횟수를 확인한다. 답글·귓속말과 대학 모집 현황은 로컬 시연이다. 내 연결과 종료 메뉴는 연동 준비 상태를 표시한다. [광장 실행 화면](docs/design-plaza-sidebar.png)

대학 장소에서 그룹 참여를 열면 좌석 현황과 진행 순서를 확인할 수 있다. 대기 중의 채팅은 이 탭의 로컬 시연이다. 개발 서버에서는 `?groupTime=quick&safetyDemo=1`로 압축 시간과 가상 참가자 이탈을 확인할 수 있다.
