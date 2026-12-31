# Phase 3 실제 백엔드 연동 준비

확정 스택은 Java 21, Spring Boot, Spring Security, JWT, Spring Data JPA, Spring WebSocket(STOMP), LiveKit(WebRTC), Redis, MySQL, AWS(EC2, RDS), Docker, GitHub Actions다. 새 API와 실시간 계약은 수신 대기다. 이 문서의 항목은 협의 목록이며 기존 [API](API.md)와 [이벤트](SOCKET_EVENTS.md)를 갱신하는 계약으로 사용하지 않는다.

## 구현 현황과 연동 지점

| 기능 | 현재 상태 | 연동 시 수정 대상 |
| --- | --- | --- |
| 초대·대학 이메일 인증·프로필·마이크 확인 | 라우팅과 자리표시자. 운영 세션 공급원 미구현 | `App.tsx`, `session.ts`에 서버 검증 세션 연결. `pages/EntryPage.tsx`, `pages/onboarding/`의 실제 화면은 담당자 작업 |
| 광장 이동·접속·공개 채팅 | 로컬 Socket.IO 실제 통신. Spring REST 사전 확인 및 STOMP 광장 연결·구독 어댑터는 구현했고 Mock으로 검증. 배포 서버 미검증 | `pages/MetaversePage.tsx`, `metaverse/createMultiplayer.ts`의 공통 인터페이스, `createStompMultiplayer.ts`, `stompProtocol.ts`, `ChatPanel.tsx` |
| 포털·대학 입장 | 로컬 전환. 대학 좌표 및 인원은 서버와 동기화되지 않음 | `MetaversePage.tsx`, `metaverse/spaces.ts`, `createMetaverseGame.ts`. 서버 입장 승인 및 스냅샷을 기준으로 전환 |
| 답글·알림·귓속말 | 탭 내 시연. 귓속말은 상대 브라우저 및 전체 채팅으로 전달되지 않음 | `chat/ChatPanel.tsx`, `WhisperPanel.tsx`, `whisperDemo.ts`. 서버 상태와 발신자·수신자 권한 반영 |
| 그룹 모집·좌석·참여 횟수·대기 | 로컬 가상 인원과 상태 | `game/GroupLobby.tsx`, `groupLobbyDemo.ts`. 서버 스냅샷, 대기 취소 및 횟수 반영 |
| 그룹 세션·질문·투표 | 로컬 카운트다운, 질문 선택·투표 모델 | `game/GroupConversation.tsx`, `groupSessionDemo.ts`. 서버 세션 단계·마감 시각·응답 결과 반영 |
| 비공개 호감·1:1·최종 동의·연락처 | `PrivateConnectionDemo.tsx`와 `connectionDemoState.ts`의 가상 사용자·결과. 실제 공개 권한·음성 미구현 | 해당 UI에서 서버가 허용한 상태와 연락처 표시. 음성 연결 상태는 별도 연동 |
| 신고·종료·이벤트 로그 | `ui/SafetyNotice.tsx` 안내, 로컬 종료·예외 시연, `game/safetyEvents.ts` 로컬 기록. 운영 접수·복구 미구현 | 신고 결과·권한 오류·현재 세션 복구를 연결. 음성 내용·대화·연락처·토큰은 로그 제외 |

## 좌표계

| | STOMP 호환 경로 | Socket.IO 로컬 확장 광장 |
| --- | --- | --- |
| 맵 | 기존 `plaza_01`, 1152×768 | 2816×1872 확장 맵 |
| 스폰 | 기존 계약의 `ENTERED` 좌표를 `LEGACY_PLAZA_GEOMETRY`로 검증 | `START_POSITIONS`에서 배정. 기준 (1408, 1136), 복귀 시 재배정 |
| 포털과 충돌 | 기존 지형 및 어댑터 범위 | 외곽 포털 7개, 정원·비품 사각형과 분수 타원. 서버·Phaser가 발밑 판정 공유 |

확장 맵의 좌표와 포털 표는 [아키텍처](ARCHITECTURE.md#step-d-최종-공동-광장-좌표)를 참고한다. 신규 `mapCode`, 배경 버전, 월드 원점·단위, 발 기준·충돌, 스폰·복귀 및 공간 입장 응답을 합의하기 전에는 두 좌표계를 변환하거나 대체하지 않는다.

## 책임과 백엔드 요청사항

| 계층 | 책임과 연결 지점 | 요청할 계약 |
| --- | --- | --- |
| 인증 세션 | Spring Security가 사용자·온보딩·참가 권한을 검증. 프론트 인증 초기화가 `AppSession`을 공급하고 STOMP 재연결에 현재 액세스 토큰 전달 | 테스트 계정 및 접근 절차, 로그인·세션 확인·갱신·로그아웃, 저장 정책, 만료·철회·중복 세션, 오류 코드 및 인증·권한 구분 |
| REST | 이벤트 입장, 대학 인증, 프로필 및 권한 확인, 신고 접수와 필요한 조회·명령의 계약 | 환경 주소, CORS·쿠키 정책, 인증 헤더, 요청·응답 예시, 검증 오류·재시도·멱등성 기준, 공개 프로필 범위 |
| STOMP | 공간·그룹·연결 상태의 실시간 동기화. 재접속 시 권한을 다시 확인하고 현재 스냅샷을 복구 | 접속 방식·헤더·목적지·스키마·발행 권한, 공간/채팅/귓속말/그룹/매칭 이벤트, 수신 확인, 순서·중복·빈도 제한, 재구독·세션 교체·종료, 서버 시계·마감·시간 단위 및 타이머 만료 처리 |
| LiveKit | 승인된 그룹·1:1 세션의 음성 전송. 메타버스/매칭 상태는 Spring 서버가 결정 | 환경 URL, 참가자·룸 매핑, 서버 발급 토큰의 TTL·권한·재발급, 입퇴장·강제 종료 권한, 마이크 권한 실패·재연결·음소거 및 장치 테스트 환경 |

상호 동의 전에는 타인의 비공개 선택과 연락처를 클라이언트에 내려주지 않는다. 비당사자·만료·거절·끊김·재접속에서도 같은 정책을 확인한다. LiveKit 자격 증명 발급 키는 서버에서만 관리한다. 서버 타이머는 단계와 마감 시각을 결정하고 프론트는 남은 시간을 표시한다.

## Phase 3 순서와 완료 기준

1. **계약과 환경** — 팀 승인 테스트 환경, 4개 계정, 배포 주소, 버전이 식별되는 REST·STOMP·음성 명세 및 오류 예시 확보.
2. **인증·온보딩** — 진입·대학 인증·프로필·세션 만료 및 재로그인 검증. 미인증·미완료 사용자는 운영 메타버스에 진입할 수 없음.
3. **광장·대학·채팅** — 실제 계정으로 입장·위치·채팅·포털 왕복, 새로고침과 스냅샷 복구 확인. 답글·귓속말은 당사자 전달과 전체 채팅 격리 확인.
4. **그룹과 음성** — 실제 사용자 4인의 좌석·취소·횟수·서버 타이머·질문·투표와 그룹 음성, 마이크 거부·음소거·재연결 검증.
5. **1:1·안전** — 상호 호감·1:1 음성·상호 동의 후 한정 공개, 미동의·만료·비당사자 차단, 신고 접수 및 안전 종료·권한 회수 검증.
6. **통합 리허설** — PC·실제 모바일에서 전체 흐름을 재현하고 Mock·로컬·실서버 결과를 구분해 기록. 운영 전 의존성 감사와 권한·개인정보 회귀 확인.

## npm 감사와 대응

`npm audit --json`과 `npm ls ws engine.io-client minimatch @isaacs/nonrecursive-glob-match` 기준 전이 패키지 4개가 보고됐다. high 2개, moderate 2개이며 동일 권고가 전이 경로에도 집계될 수 있다.

| 패키지 | 종류와 범위 | 대응 |
| --- | --- | --- |
| `ws@8.23.1` · high | WebSocket 처리 가용성 문제. 로컬 Socket.IO Node 서버·Node 클라이언트/테스트가 공유. 브라우저 네이티브 WebSocket 및 Java STOMP 서버에 같은 Node 패키지가 실행된다고 볼 근거는 없음. [npm 감사 권고](https://github.com/advisories/GHSA-25qv-j4h4-x525) | 로컬 서버 노출 범위를 유지. 별도 PR에서 보고된 모든 권고를 해결하는 호환 버전과 기존 override를 검토 |
| `engine.io-client@6.6.8` · high | `socket.io-client`의 전이 경로이며 감사에 따르면 원인은 `ws` | 상위 Socket.IO 호환성과 override 해소 여부를 함께 확인 |
| `minimatch@11.0.10` · moderate | ESLint·TypeScript ESLint 개발 도구 경로의 자원 고갈 및 캐시 정확성 문제. Node 린트·CI 영향 검토. [npm 감사 권고](https://github.com/advisories/GHSA-p9q2-3w37-w9wr) | 상위 개발 도구의 호환 업데이트로 해결 가능한지 확인 |
| `@isaacs/nonrecursive-glob-match@1.1.0` · moderate | `minimatch` 하위 경로의 메모리 사용량 관련 권고. [npm 감사 권고](https://github.com/advisories/GHSA-69rp-mmxg-f33g) | 같은 도구 PR에서 lockfile 재감사 |

수정 PR에서 전체 및 운영 감사, 타입·린트·빌드, Node Socket.IO 연결·재접속과 브라우저 회귀를 비교한다. 현재 작업에서는 설치 파일과 의존성을 변경하지 않았다.

## 최신 Figma 요구사항과 구현 차이

레이어와 기능 설명을 확인한 참조 영역은 [광장](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2206-15397), [그룹 대화](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2296-73667), [1:1과 연결](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2296-127327), [팝업 모음](https://www.figma.com/design/mvs4LAwmbECkTCT6nXnCin/?node-id=2383-41225)이다.

| 영역 | 최신 요구사항 | 기존 구현과 차이 |
| --- | --- | --- |
| 광장 HUD | 왼쪽 사이드바와 우측 위치 HUD | 현재 MetaversePage의 좌측 상단 장소·참여 횟수 및 우측 상단 대학 모집 현황 배치를 재구성해야 한다. |
| 광장 이동 | 바닥 클릭 이동과 이정표 자동 이동 | Phaser에서 키보드·터치 이동과 근접 포털 상호작용을 지원한다. 목적지 이동은 미구현이다. |
| 답글·귓속말 | 채팅이 닫혔을 때도 답글 알림과 미확인 수 표시, 알림에서 원문 이동, 제3자에게 귓속말 상태 표시 | 로컬 답글·알림과 귓속말 시연이 있다. 서버 알림·읽음 동기화 및 제3자 상태는 미구현이다. |
| 그룹 대기 | 대기실 참가자 전용 채팅 | GroupLobby의 가상 좌석·취소·카운트다운과 별도로 메시지와 참가 권한 연동이 필요하다. |
| 그룹 질문 | A/B 영역에 캐릭터를 배치해 선택 표시 | GroupConversation의 버튼 선택과 선택 결과를 영역별 배치에 연결해야 한다. |
| 그룹 투표 | 종료 30초 전 투표 표시, 대화는 계속 | groupSessionDemo는 대화가 끝난 뒤 별도 투표로 넘어간다. 서버 마감 기준으로 대화와 투표가 겹쳐야 한다. |
| 비공개 호감 | 함께 대화한 이성 두 명 중 한 명 또는 선택 없음 | PrivateConnectionDemo는 후보와 결과를 로컬 시연한다. 실제 후보 자격 검증과 선택 비공개는 서버 책임이다. |
| 1:1 배경 | 1:1 전용 배경 | 현재 시연은 캠퍼스 배경을 재사용한다. 참조 프레임에도 기존 학교 맵 레이어가 있어 전용 에셋 확정본 확인이 필요하다. |
| 내 연결 | 이벤트 종료 후 24시간까지 로그인한 본인이 다시 조회 | 현재 동의와 공개 결과는 로컬 시연이다. 본인 조회, 공개 권한, 만료가 미구현이다. |
| 이벤트 종료와 신고 | 종료 화면 및 광장·그룹·호감 선택·1:1 단계별 신고 | 현재 안전 안내 및 로컬 종료 시연이 있다. 종료 전용 화면, 서버 접수 및 단계별 세션 처리가 필요하다. |

### 협의 필요 항목

- **이동** — 장애물 경로와 도달 불가 지점 처리, 수동 입력 시 자동 이동 취소, 이정표 도착 뒤 자동 입장 여부, 기존 좌표계와 서버 판정 유지.
- **채팅** — 답글 알림 읽음·중복·보존, 대기실 입퇴장 시 구독 권한, 제3자에게 전달할 귓속말 상태의 범위와 만료. 대화 내용과 상대 식별 정보의 공개 범위는 별도로 확인한다.
- **그룹** — A/B 영역 진입과 선택의 관계, 미응답 및 변경, 투표 동률·마지막 타임·끊김 시 처리, 서버 시간과 재접속 복구.
- **호감·1:1** — 중도 이탈 시 후보 자격과 상호 결과 공개 범위, 전용 배경 에셋 및 음성방 권한. 타인의 비공개 선택은 서버에서 보호한다.
- **종료·신고** — 24시간 산정 기준과 조회·만료·재인증, 참여 이력에 따른 종료 화면, 단계별 신고 대상 및 접수·세션 종료 정책. 로그에는 비공개 내용과 불필요한 개인정보를 남기지 않는다.

### 온보딩 변경 범위

확인 시점에 [PR #30](https://github.com/metaverse-meeting/meta-meeting-frontend/pull/30)은 열려 있었다. 양쪽 브랜치에서 변경한 공통 파일은 기존 Phase 3-0 커밋의 README.md와 docs/TASKS.md다. 이번 추가 변경 파일인 docs/INTEGRATION.md는 PR #30과 겹치지 않는다.

## Phase 3-1 공통 음성 모듈

`src/audio/createVoiceConnection.ts`와 `useVoiceRoom.ts`는 LiveKit JavaScript SDK를 통해 승인된 방의 음성을 연결한다. 그룹과 1:1 화면은 기존 세션 상태를 유지한다. LiveKit 참가자 `identity`와 서비스 사용자 ID의 매핑, 토큰 발급·갱신·철회, 재접속 권한은 백엔드 협의 대상이다.

- 승인된 음성 화면에서 `useVoiceRoom(credentials)`를 한 번 호출한다. `VoiceRoomCredentials`의 `url`과 `participantToken`은 인메모리 클라이언트 입력 타입이다. 발급 전, 권한 철회 또는 세션 종료 시 `null`을 전달한다.
- `status`로 연결·재연결·실패·종료 상태를 렌더링한다. 마이크는 음소거로 시작한다. 사용자 버튼에서 `setMuted(false)`를 호출하면 마이크 접근을 요청한다. `micPending`으로 버튼 중복 조작을 막고 `microphoneError`로 권한 거부와 장치·발행 오류를 구분한다. 마이크 접근에는 HTTPS 또는 localhost가 필요하다.
- `needsPlaybackGesture`가 참이면 “소리 켜기” 버튼의 클릭·탭 핸들러에서 `startAudio()`를 직접 호출한다. `speakingIdentities`는 서버가 승인한 룸의 발화 참가자 식별자 목록이다.
- 일시 단절에는 SDK 재연결 상태를 표시한다. 재연결이 끝내 실패하면 서버 권한 확인 후 새 자격 증명을 전달한다. `retry()`는 현재 자격 증명이 여전히 유효할 때만 사용한다. 화면 이탈과 자격 증명 교체 시 트랙과 이벤트를 정리한다.
- 서버 토큰 및 테스트 방이 준비되기 전까지 로컬 그룹·1:1 데모는 기존 시연 상태를 사용한다. 단위 테스트는 장치 허용·거부와 오디오 이벤트를 대역으로 재현한다. 실제 브라우저 장치 및 사용자 간 음성 통신은 미검증이다.

[LiveKit JavaScript SDK 공식 문서](https://docs.livekit.io/reference/client-sdk-js/)

BFCache로 돌아오면 이전 음성방은 종료 상태로 표시된다. 현재 세션 권한을 다시 확인하고 새 자격 증명을 전달하거나 기존 토큰이 유효한 경우 사용자가 다시 연결하도록 안내한다. 자격 증명 교체 및 재시도는 이전 방과 발행 중이던 트랙의 정리가 끝난 뒤 시작한다.
