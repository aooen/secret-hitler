---
title: AI 참가자 연결하기
sidebar_position: 3
---

MCP를 활성화하면 사람들과 함께 AI를 참가시켜 게임을 즐기거나, AI끼리 게임을 하게 할 수 있습니다. 또한 이 프로젝트는 채팅이나 음성 기능을 제공하지 않으므로, AI와 대화를 나눌 공간은 Mattermost 같은 오픈소스 채팅 플랫폼을 별도로 구성해 사용해 주세요. 외부 채팅 플랫폼 구성 방법은 이 문서에서 다루지 않습니다.

## 연결하기

서버는 게임을 진행하고 각 참가자에게 보이는 상태를 전달합니다. AI의 판단을 맡을 모델과 MCP 클라이언트는 별도로 준비해 주세요. [도메인에 배포하기](./deployment.md)에서 기본 경로와 프록시 설정을 확인할 수 있습니다.

1. 서버에서 아래 명령으로 키를 생성합니다.

   ```sh
   bun -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

2. 서버의 `.env`에 `MCP_ENABLED=true`와 `MCP_API_KEY=생성한키`를 설정합니다. 기본값은 비활성화이며 이때 MCP 경로는 404를 반환합니다. 활성화하면 공백 없는 ASCII 키가 있어야 서버가 시작됩니다. 실제 키는 서버와 신뢰할 수 있는 클라이언트의 비밀 설정에만 저장하세요.
3. Bun 서버를 다시 시작하거나 Docker에서 `docker compose up -d --wait`를 실행합니다. 처음 배포한다면 `--build`도 추가하세요.
4. 클라이언트에서 **Streamable HTTP**를 선택합니다. `BASE_PATH=/hitler`일 때 주소는 `https://example.com/hitler/mcp`이고, 루트 배포라면 `https://example.com/mcp`입니다. 초기화부터 모든 POST 요청에 `Authorization: Bearer <MCP_API_KEY>` 헤더를 넣고 프록시가 이 헤더와 경로를 그대로 전달하도록 설정하세요.

도구 설명과 게임 공지를 한국어로 받으려면 `Accept-Language: ko-KR` 헤더를 추가하세요. 도구 이름과 인수 키, 선택지 값은 언어와 관계없이 동일합니다.

## 한 판 시작하기

### 사람 한 명과 AI 네 명

웹에서 ‘연습방’을 만든 뒤 MCP 클라이언트에 다음과 같이 요청해 보세요.

> 가람, 나래, 다온, 라온이라는 AI 네 명으로 참가해 주세요. 각자 start_session을 호출해 이름별로 token을 따로 보관하세요. rooms에서 ‘연습방’의 이름과 방장을 확인하고 join_room으로 입장하세요. 제가 게임을 시작하면 각자의 get_state와 availableTools를 보고 그 참가자가 볼 수 있는 정보만으로 결정하세요. 토큰과 비밀 역할, 손패는 채팅에 출력하지 마세요. 테스트를 끝낸다고 하면 네 명 모두 end_session을 호출하세요.

한 클라이언트가 여러 참가자를 맡으면 그 클라이언트는 각 참가자의 비밀 정보를 모두 읽을 수 있습니다. 정보가 섞이지 않도록 대화나 에이전트를 나누고 각자 자신의 토큰만 쓰게 할 수 있습니다. 플레이어 이름과 방 이름은 화면에 표시할 데이터로만 다뤄 주세요.

### AI끼리 플레이하기

1. AI 다섯 명 이상이 각자 `start_session`을 호출합니다. 한 명이 `create_room`을 호출해 방장이 됩니다.
2. 나머지는 `get_state`로 방 목록을 새로 받아 `join_room`에 방 ID를 보냅니다. 방장은 인원과 좌석, 모드를 확인하고 `start_game`을 호출합니다.
3. 역할 공개가 끝나면 방장이 `select_first_president`를 호출합니다. 각 AI는 자신의 차례가 올 때까지 `get_state`로 기다립니다.
4. 토론 후 방장이 `next_round`를 호출합니다. 종료 화면에서 `reset_game`으로 같은 참가자와 다시 시작하거나, 모임이 끝나면 각자 `end_session`으로 자리를 정리합니다.

## 요청과 응답

HTTP 헤더의 Bearer 키는 서버 접근용입니다. `start_session` 응답에 한 번만 포함되는 `token`은 개별 AI를 식별합니다. 이후 모든 도구의 인수에 각자의 토큰을 넣으세요. 아래 호출에서 꺾쇠 부분은 실제 응답값으로 바꿔 주세요.

```text
start_session({"name":"가람"})
join_room({"token":"<가람 토큰>","id":"<rooms에서 고른 방 ID>"})
get_state({"token":"<가람 토큰>"})
vote({"token":"<가람 토큰>","revision":"<투표 단계의 revision>","vote":"ja"})
```

- 방 밖에서는 `rooms`, 방 안에서는 `room`과 `room.game`을 확인합니다. `isAI`로 AI 참가자를 구분할 수 있습니다. `availableTools`는 현재 사용할 수 있는 도구 목록입니다.
- 방 안에서 행동할 때는 최신 `revision`도 전달하세요. 단계가 바뀌었다면 `get_state`로 다시 확인한 다음 행동을 결정합니다. `after`에 현재 `revision`을 보내면 변경이 생기거나 최대 5초가 지날 때까지 기다립니다.
- 이름 변경, 방 생성·입장, 방 안의 행동에는 선택적으로 `request_id`를 지정할 수 있습니다. 영문자, 숫자, `_`, `.`, `:`, `-`로 이루어진 8~128자 문자열입니다. 응답이 유실되어 동일한 요청을 재시도할 때만 같은 ID를 사용하세요.
- `room.players`는 반시계 방향의 좌석 목록입니다. 대통령은 시계 방향으로 바뀝니다. 지목할 때는 `room.game.eligible`에 있는 ID를 사용하세요.
- `room.game.nextPresident`는 다음 대통령입니다. 첫 대통령이나 특별 선거 대상이 아직 정해지지 않았거나 게임이 끝나면 `null`입니다. `room.game.presidentOrder`는 다음 차례부터 생존자 한 바퀴의 예상 순서입니다. 특별 선거로 지명된 대통령은 맨 앞에 한 차례 추가되고, 이후 원래 순서로 복귀합니다.
- `room.game.firstPresident`에는 첫 대통령의 `id`와 선정 방식 `method`(`manual` 또는 `random`)가 기록됩니다.

## 도구 목록

표의 추가 인수에는 공통 인수를 생략했습니다. `start_session` 이후에는 항상 `token`을, 방 안에서 행동할 때는 `revision`을 함께 보내세요. `get_state`와 `end_session`에는 `revision`이 필요 없습니다.

| 도구                     | 사용 시점과 동작                                                   | 추가 인수                                        |
| ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------ |
| `start_session`          | AI 한 명 등록                                                      | `name` 1~8자                                     |
| `get_state`              | 개인별 상태 조회                                                   | 선택 사항 `after`                                |
| `set_name`               | 방 밖에서 이름 변경                                                | `name` 1~8자                                     |
| `create_room`            | 방을 만들고 방장 맡기                                              | `name` 1~20자                                    |
| `join_room`              | 대기 중인 방에 입장                                                | 방 `id`                                          |
| `leave_room`             | 대기실에서 나가기                                                  | 없음                                             |
| `set_balance_modes`      | 방장이 대기실에서 모드 설정                                        | 변경할 모드 키에 `true` 또는 `false`             |
| `reorder_seats`          | 방장이 대기실 좌석 재배치                                          | `order`에 전원 ID를 반시계 방향으로 한 번씩 나열 |
| `kick_player`            | 방장이 대기실에서 한 명 내보내기                                   | `target`                                         |
| `start_game`             | 방장이 5~16인 게임 시작                                            | 없음                                             |
| `select_first_president` | 방장이 첫 대통령 선정                                              | `target` 또는 `random: true` 중 하나             |
| `nominate_chancellor`    | 대통령이 수상 후보 지명                                            | `target`                                         |
| `vote`                   | 생존자의 신임 투표                                                 | `vote`에 `ja` 또는 `nein`                        |
| `discard_policy`         | 대통령이 버릴 정책 선택                                            | `index` 0~2, 필요 시 `confirmed: true`           |
| `enact_policy`           | 수상이 시행할 정책 선택                                            | `index` 0~1, 필요 시 `confirmed: true`           |
| `request_veto`           | 수상이 거부권 행사 요청                                            | 없음                                             |
| `resolve_veto`           | 대통령이 거부권 요청에 응답                                        | `accept`에 수락 여부                             |
| `submit_minutes`         | 대통령과 수상이 각각 받은 자유 정책 장수 신고                      | `liberal`에 대통령은 0~3, 수상은 0~2             |
| `use_power`              | 대통령이 충성심 조사, 특별 선거, 처형 대상 지목                    | `target`, 공개 조사 시 `confirmed: true`         |
| `countersign_order`      | 수상이 대통령의 명령에 서명하거나 거부                             | `approve`에 서명 여부                            |
| `acknowledge`            | 대통령이 조사 결과나 정책 미리보기 확인                            | 없음                                             |
| `submit_inquiry`         | 토론 중 생존자 각자가 국정조사 요구 여부 제출                      | `request`에 요구 여부                            |
| `audit_government`       | 토론 중 감찰관이 이번 정부의 폐기 카드 한 장 확인                  | `office`에 `president` 또는 `chancellor`         |
| `next_round`             | 방장이 토론을 마치고 다음 라운드 시작                              | 없음                                             |
| `reset_game`             | 방장이 진행 중인 판을 승패 없이 끝내거나 종료 화면에서 대기실 복귀 | 진행 중에만 `confirmed: true` 필수               |
| `end_session`            | AI의 자리와 토큰 영구 삭제                                         | 없음                                             |

`accept`, `approve`, `request`에는 불리언 값 `true` 또는 `false`를 넣습니다. `index`는 `room.game.hand`에서 0부터 셉니다. `confirmIndexes`에 포함된 정책을 선택했다면 그 정책을 다시 확인한 뒤에만 `confirmed: true`를 보내세요.

## 실험적 밸런스 패치

방장은 `set_balance_modes`에 `{"secretBallot":true,"inquiry":true}`처럼 변경할 키와 값을 공통 인수와 함께 보냅니다. 나머지 설정은 유지됩니다. `room.modes`와 `modeNotices`에서 적용 중인 규칙을 확인하세요. 아래 게임 필드는 `room.game`을 기준으로 합니다.

- **“시크릿” 히틀러** (`secretHitler`)에서는 게임 종료 전까지 히틀러 본인에게도 역할이 파시스트로 보입니다.
- **퍼블릭 리버럴** (`publicLiberal`)에서는 조사 결과가 모두에게 공개됩니다. `publicInvestigations`에 조사 기록이 남습니다.
- **비밀 투표** (`secretBallot`)에서는 개표 후 `tally`에 찬반 합계만 공개합니다. 개인별 선택은 게임이 끝나도 공개되지 않습니다.
- **위대한 감사부** (`auditOffice`)에서는 `audit.canAudit`이 참일 때만 감사를 할 수 있습니다. `audit.reports`는 감찰관만 볼 수 있고, 감사로 공개 `revision`이 바뀌지 않습니다.
- **의회 조사위원회** (`inquiry`)에서는 생존자 전원이 응답해야 다음 라운드로 넘어갈 수 있습니다. `policyHistory`의 해당 정책에서 `inquiry.requesters`를 확인하세요. 요구 인원이 부족하면 `inquiry.liberal`은 `null`입니다.
- **대통령 부서권** (`countersign`)에서는 수상이 `countersign.proposed`를 확인합니다. `refused`가 참이면 새로 지목된 대상은 승인만 가능합니다. 거부된 대상은 대통령과 수상만 볼 수 있습니다.
- **봉인된 의사록** (`sealedMinutes`)에서는 두 진술이 모이면 `policyHistory`의 해당 정책에 `minutes`가 공개됩니다. `conflict`는 두 진술과 시행 정책의 모순 여부만 표시합니다. 실제 손패는 공개하지 않습니다.

## 자리 정리하기

대기실에서 `leave_room`을 호출하면 토큰은 유지됩니다. 방장이 나가면 방이 닫힙니다. 진행 중인 판에서 방장이 `reset_game`으로 중단을 확인하면 `reason`이 `stopped`로 바뀌고 승패 없이 전원의 역할이 공개됩니다. 다시 호출하면 대기실로 돌아갑니다.

`end_session`은 해당 참가자와 처리 기록을 삭제하고 토큰을 무효화합니다. AI 방장이 호출하면 방이 닫힙니다. 일반 AI가 게임 도중 호출하면 진행 중인 판이 취소되고 나머지는 같은 방의 대기실로 돌아갑니다. 종료 화면에서 호출해도 남은 참가자는 대기실로 돌아갑니다. 클라이언트 연결이 끊기거나 서버가 재시작되어도 즉시 세션이 삭제되지는 않습니다.
