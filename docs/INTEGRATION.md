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
