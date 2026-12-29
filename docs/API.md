# REST API 명세

## Phase 2 MVP 협의 항목

아래 Phase 1 계약은 기존 Spring 광장 어댑터의 기준으로 보존한다. 썸플 MVP에서 재사용 여부와 변경 범위를 백엔드와 합의한다.

| 협의 영역 | 확인할 동작 |
| --- | --- |
| 이벤트·입장 | 외부 신청 결과와 초대 코드 확인, 행사 시작·마감, 참가 자격·나이, 운영 예외 |
| 이메일 인증·프로필 | 코드 발급·검증·만료·재시도, 도메인 예외, 공개 프로필 범위, 세션 갱신 |
| 공간·대화 | 캠퍼스 입장·자리·횟수, 채팅 답글·알림 및 운영 삭제, 귓속말 범위·수락·종료 |
| 그룹·연결 | 그룹 상태 조회·복구, 비공개 선택, 음성 입장 권한, 상호 동의 후 연락처 공개 |
| 운영 | 신고·문의, 기록·보관·삭제, 운영자 CSV 접근·내보내기 |

REST와 실시간 채널의 역할, 경로, 스키마, 인증 범위, 오류 및 재시도 계약은 미확정이다. [실시간 협의](SOCKET_EVENTS.md)

## Phase 1 서비스와 구현 범위

- Spring REST는 `/api/v1` 아래에서 공통 `{ success, data, error }` 응답을 사용한다. 인증 요청은 `Authorization: Bearer {accessToken}` 헤더를 사용한다.
- 기존 광장 어댑터는 `GET /users/me`만 호출한다. 숫자 `userId`, `onboardingCompleted`, `profile.nickname`과 `profile.avatarCode`로 광장 접속 자격과 본인 표시를 설정한다.
- 테스트용 토큰은 백엔드가 기존 로그인 API로 발급한다. 정식 로그인·재발급·온보딩 화면은 후속 범위이며 프론트엔드는 토큰을 생성하거나 영구 저장하지 않는다.
- 공간 목록 `GET /spaces`, 게임, 매칭권, 매칭 및 1:1 채팅의 REST 계약은 팀 관리 원본을 따른다. 이 문서는 적용 범위만 요약한다.

## 광장 STOMP

브라우저 WebSocket `/ws`에 접속해 STOMP CONNECT 프레임에 JWT를 전달한다. 개인 목적지 세 개를 구독한 뒤 `/app/spaces/plaza/enter`에 빈 객체를 보내고, `ENTERED` 뒤에 광장 topic을 구독한다.

| 목적지 | 데이터 또는 이벤트 |
| --- | --- |
| `/user/queue/space` | `ENTERED`의 `spaceKey`, `mapCode`, `spawn` |
| `/user/queue/session` | `SESSION_REPLACED` |
| `/user/queue/errors` | `ERROR` |
| `/topic/spaces/plaza/presence` | `SNAPSHOT`, `JOINED`, `LEFT` |
| `/topic/spaces/plaza/positions` | `POSITIONS` 배열 |
| `/topic/spaces/plaza/chat` | `SPACE_MESSAGE` |
| `/app/spaces/plaza/move` | `{ x, y, dir, moving }`, 초당 최대 15회 |
| `/app/spaces/plaza/chat` | `{ content }`, 최대 300자, 서버 기준 초당 5건 |

수신 메시지는 `{ type, data, sentAt }` 형태다. 공간 채팅은 서버 브로드캐스트 수신 시에만 목록·말풍선에 추가한다. 발행과 서버 처리 성공은 별개이며, 에러 큐에 요청 상관관계 ID가 없어 실패한 메시지를 자동으로 식별하거나 재전송하지 않는다. 성공 표시 및 초안 복구 방식은 백엔드와 협의한다.

현재 `plaza_01`을 로컬 광장으로 매핑한다. 구현 소스의 기본 스폰 `(640, 480)`은 로컬 맵에서 통행 가능하다. 배포 서버의 맵 크기·충돌 규칙·스폰 설정은 실제 연동에서 확인한다. 팀 공유 원본의 작업 사본은 Git에 포함하지 않는다.
