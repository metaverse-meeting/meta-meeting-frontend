# 실시간 통신 명세

이 문서는 기존 Socket.IO 프로토타입의 검증용 계약을 보존한다. Spring STOMP 어댑터의 광장 계약은 [API.md](API.md#광장-stomp)를 참고한다.

## Phase 2 실시간 계약 협의

아래 내용은 Phase 1 Socket.IO 검증 기록이며, 기존 Spring STOMP 광장 목적지는 [API.md](API.md)에 보존한다. MVP 협의 사항은 다음과 같다.

- 광장·캠퍼스 접속 권한, 위치·참가자 목록, 재접속 복구와 중복 세션.
- 공개 채팅·답글·글쓴이 알림과 근접 귓속말 요청·응답·종료의 전달 범위 및 권한.
- 그룹 자리·대기·마감, 서버 마감 시각, 질문과 발화자·다음 질문 결정, 이탈·중단 상태.
- 비공개 호감 선택·상호 선택 결과의 개인 전달, 별도 음성 입장과 양쪽 동의 뒤 연락처 공개.
- 서버 권한, 명령 중복·정렬, 오류와 상태 복구, 음성 연결·음소거·세션 종료 정책.

이벤트 이름, 목적지, 메시지 구조 및 음성 전송 방식은 팀 합의 후 기록한다.

## 1. Phase 1 문서 상태

- 상태: STEP 4 공용 광장 프로토타입 기준
- 적용 범위: Phase 1 Prototype
- 통신 방식: Socket.IO 4.8.4
- 서버: Node.js 임시 서버
- 정식 백엔드 명세: 미확정

프로토타입의 위치 동기화와 채팅 구현을 기준으로 기록하며, 향후 이벤트 후보와 정식 백엔드 명세는 협의 대상이다.

## 2. 설계 원칙

- 서버를 주요 세션 상태의 최종 결정 주체로 설정한다.
- 사용자 식별은 서버의 연결 정보를 기준으로 처리한다.
- 클라이언트가 전달한 사용자 식별자를 무조건 신뢰하지 않는다.
- 서버는 이벤트 데이터의 유효성을 검증한다.
- 사용자 및 방 접근 권한을 서버에서 검증한다.
- 실시간 이벤트의 송수신 방향과 대상을 명확하게 정의한다.
- 중복 이벤트 및 재접속 상황을 고려한다.
- 실제 구현과 문서의 일관성을 유지한다.

## 3. 공통 데이터 타입 초안

Player:

    interface Player {
      id: string;
      nickname: string;
      color: string;
      x: number;
      y: number;
      facing: 'up' | 'down' | 'left' | 'right';
    }

Position:

    interface Position {
      x: number;
      y: number;
    }

PlayerId:

    interface PlayerId {
      id: string;
    }

현재 단계에서는 복잡한 사용자 프로필 대신 임시 식별자, 닉네임, 색상 및 좌표만 사용한다.

## 4. STEP 2 이벤트 목록

| 이벤트       | 송신 방향       | 설명                  |
| ------------ | --------------- | --------------------- |
| session:init | Server → Client | 접속 초기 상태 전달   |
| player:join  | Server → Client | 신규 사용자 접속 알림 |
| player:move  | Client → Server | 자신의 좌표 전송      |
| player:moved | Server → Client | 다른 사용자 좌표 변경 |
| player:leave | Server → Client | 사용자 연결 종료 알림 |

Socket.IO의 connect, disconnect, connect_error는 기본 연결 이벤트로 처리한다.

프로토타입의 이벤트 타입과 좌표 검증은 `src/metaverse/prototypeProtocol.ts`에서 공유한다.

## 5. session:init

송신자: Server

수신자: 새로 접속하거나 재접속한 Client

목적:

접속 사용자 자신의 정보 및 현재 공간의 사용자 목록을 전달한다.

Payload:

    interface SessionInitPayload {
      self: Player;
      players: Player[];
    }

처리 방식:

- self는 현재 연결된 사용자의 정보를 포함한다.
- players는 자신을 포함한 현재 공간의 전체 사용자 목록을 포함한다.
- 클라이언트는 자신의 캐릭터와 원격 캐릭터를 구분한다.
- 기존 원격 캐릭터 목록을 서버 상태로 교체한다. 씬이 아직 준비 중이라면 씬의 첫 업데이트에서 최신 상태를 읽는다.
- 서버가 세션별 초기 좌표를 할당한다. 재접속 시 새 세션의 초기 좌표를 적용한다.
- 중복 캐릭터가 생성되지 않도록 한다.

## 6. player:join

송신자: Server

수신자: 동일한 공간의 기존 사용자

목적:

새로운 사용자의 접속을 전달한다.

Payload:

    type PlayerJoinPayload = Player;

처리 방식:

- 해당 사용자 식별자의 캐릭터가 없으면 생성한다.
- 이미 존재하면 정보를 갱신한다.
- 닉네임 및 색상을 표시한다.

## 7. player:move

송신자: Client

수신자: Server

목적:

자신의 변경된 캐릭터 좌표를 서버에 전달한다.

Payload:

    type PlayerMovePayload = Position & { facing: Player['facing'] };

처리 방식:

- 서버는 연결 정보를 기준으로 송신자를 식별한다.
- x와 y가 유효하고 유한한 숫자인지 확인한다.
- 좌표는 1,152 × 768 월드에서 캐릭터 발 위치다. X 9–1,143, Y 9–759 사이의 소수 좌표를 허용하고, 발 주변 18 × 18 영역이 장애물에 겹치면 거절한다. 서버와 클라이언트가 `plazaMap.ts`를 공유한다.
- 서버가 송신 연결별 최소 50ms 간격을 검사한다. 좌표 또는 빈도 조건 위반 시 `false`, 정상 접수 또는 좌표 중복 시 `true`로 응답한다.
- 클라이언트는 67ms 주기로 최신 위치를 확인한다. 연결 중에만 보내며 한 번에 한 요청의 ACK를 기다린다. ACK를 못 받거나 거절된 경우 다음 전송에서 그 시점의 최신 위치를 사용하며, 마지막으로 확인된 위치와 같으면 전송을 생략한다.

## 8. player:moved

송신자: Server

수신자: 동일한 공간의 다른 사용자

목적:

특정 사용자의 변경된 좌표를 전달한다.

Payload:

    interface PlayerMovedPayload {
      id: string;
      x: number;
      y: number;
      facing: Player['facing'];
    }

처리 방식:

- 해당 식별자의 원격 캐릭터 좌표를 갱신한다.
- 자신의 캐릭터와 원격 캐릭터를 구분한다.
- 존재하지 않는 사용자에 대한 좌표 이벤트는 오류를 발생시키지 않도록 처리한다.

## 9. player:leave

송신자: Server

수신자: 동일한 공간의 다른 사용자

목적:

사용자 연결 종료를 전달한다.

Payload:

    type PlayerLeavePayload = PlayerId;

처리 방식:

- 서버의 접속 사용자 목록에서 해당 사용자를 제거한다.
- 클라이언트의 원격 캐릭터를 제거한다.
- 관련 렌더링 객체 및 데이터를 정리한다.
- 접속 인원 표시를 갱신한다.

## 10. 접속 및 이동 흐름

### 최초 접속

1. Client가 Socket.IO Server에 연결한다.
2. Server가 사용자 정보 및 초기 좌표를 생성한다.
3. Server가 새 사용자에게 session:init을 전달한다.
4. Server가 기존 사용자에게 player:join을 전달한다.
5. 각 Client가 Phaser 화면을 갱신한다.

### 캐릭터 이동

1. Phaser에서 로컬 캐릭터가 이동한다.
2. Client가 player:move를 전송한다.
3. Server가 좌표를 검증하고 저장한다.
4. Server가 다른 사용자에게 player:moved를 전달한다.
5. 다른 Client의 Phaser가 원격 캐릭터를 이동시킨다.

### 접속 종료

1. Server가 연결 종료를 감지한다.
2. Server가 사용자 정보를 제거한다.
3. Server가 다른 사용자에게 player:leave를 전달한다.
4. Client가 해당 원격 캐릭터를 제거한다.

## 11. 재접속 처리

- 재접속 시 서버의 최신 사용자 목록을 다시 전달한다.
- 이전 연결에서 생성된 원격 캐릭터가 중복되지 않도록 한다.
- 연결이 끊긴 상태를 사용자에게 표시한다.
- 연결되지 않은 동안 발생한 이동 데이터를 무제한으로 누적하거나 재전송하지 않는다.
- 페이지 이탈 시 `pagehide`에서 Socket.IO 연결을 명시적으로 종료한다. 브라우저가 뒤로가기 캐시에서 복원한 페이지는 `pageshow`에서 연결하여 새 스냅샷을 받는다. 갑작스러운 네트워크 단절은 서버가 Socket.IO 하트비트로 감지하므로 이전 연결이 감지 시점까지 잠시 집계될 수 있다.

초기 프로토타입에서는 재접속 시 새로운 임시 사용자 식별자가 부여되는 것을 허용한다.

실제 서비스에서는 인증된 사용자 식별자와 세션 복구 방식을 별도로 설계한다.

## 12. STEP 3 채팅

| 이벤트 | 방향 | 본문 |
| ------ | ---- | ---- |
| `chat:send` | Client → Server | `{ text: string }` |
| `chat:message` | Server → 모든 접속 Client | `{ id: string, senderId: string, nickname: string, text: string }` |

- 발신자 ID와 닉네임은 서버가 현재 소켓의 참가자 정보에서 가져온다.
- 서버는 앞뒤 공백을 제거한 뒤 UTF-16 기준 1~300자의 문자열을 허용한다. 같은 연결의 처리 간격은 최소 750ms이며 잘못된 시도도 간격 계산에 포함한다.
- 서버는 `sent`, `invalid`, `rate-limited`, `disconnected` 중 하나로 응답한다. 채팅은 일반 Socket.IO 이벤트로 전달하며 확인 응답 제한 시간은 2초다. 클라이언트는 연결이 끊긴 동안 전송을 막고, 확인 응답을 받지 못하면 초안을 보존한다.
- 메시지는 발신자에게도 전달한다. 클라이언트는 수신 시 자신의 연결 ID와 비교해 표시를 구분한다.
- 같은 메시지의 `senderId`를 사용해 해당 캐릭터 머리 위에 3.5초 동안 말풍선을 표시한다.
- 입장과 퇴장 알림은 기존 `player:join`, `player:leave`에서 생성한다. 현재 연결이 이미 알고 있는 참가자는 다시 입장한 것으로 표시하지 않는다.
- 서버는 이력을 저장하지 않는다. 탭의 최근 100개 메시지·알림은 재접속 후에도 표시되며 새로고침 시 초기화된다.

## 13. 향후 이벤트 후보

다음 이벤트는 이후 구현 단계에서 구체적인 명세를 정의한다.

| 이벤트 후보   | 송신 방향 | 설명               |
| ------------- | --------- | ------------------ |
| room:change   | S → C     | 방 변경            |
| round:start   | S → C     | 라운드 시작        |
| round:end     | S → C     | 라운드 종료        |
| round:sync    | S → C     | 라운드 상태 동기화 |
| game:start    | S → C     | 콘텐츠 시작        |
| game:answer   | C → S     | 게임 응답 제출     |
| game:result   | S → C     | 게임 결과 전달     |
| match:request | C → S     | 비공개 호감 표현   |
| match:result  | S → C     | 개인별 매칭 결과   |

C: Client

S: Server

이벤트별 Payload, 전송 대상, ACK, 오류 코드 및 접근 권한은 해당 기능을 구현할 때 정의한다.

호감 표현 이벤트는 상대방이나 전체 사용자에게 브로드캐스트하지 않는다.

## 14. 미확정 사항

- 실제 백엔드 통신 프로토콜
- 실제 인증 및 사용자 식별 방식
- 재접속 세션 복구 방식
- 최종 이벤트명 및 데이터 타입
- 이벤트별 ACK 및 오류 처리
- 그룹 로테이션 및 방 이동 정책
- 요청 빈도 제한 세부 정책

Socket.IO와 일반 WebSocket 및 STOMP는 동일한 통신 프로토콜로 취급하지 않는다.
