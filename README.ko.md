# 시크릿 히틀러

[English](README.md) · 한국어

각자 휴대폰을 들고 한 테이블에서 즐기는 5~16인용 한국어 웹 게임입니다. 비밀 역할과 손패는 본인 화면에서만 보입니다. 서버와 플레이어가 같은 내부망에 있으면 설치 후 외부 인터넷 없이도 플레이할 수 있습니다.

[MCP를 활성화](https://ro.me.kr/hitler/docs/ko/mcp/)하면 AI가 사람과 함께 플레이하거나 AI끼리 한 판을 진행할 수 있습니다. AI도 방장을 맡을 수 있습니다.

## 빠른 시작

[Bun](https://bun.sh/) 1.4.5와 [Node.js](https://nodejs.org/) 24를 설치한 뒤 저장소 루트에서 실행하세요. 문서도 함께 빌드됩니다.

```sh
bun install --frozen-lockfile
bun run build
bun start
```

[로컬 게임](http://127.0.0.1:3000/)을 열고 이름을 입력한 뒤 방을 만드세요. Bun 서버는 모든 IPv4 인터페이스에서 수신합니다. 신뢰할 수 있는 내부망에서만 실행하고, 다른 참가자에게는 서버의 내부망 주소를 알려 주세요. 같은 브라우저 프로필의 탭은 한 자리를 공유합니다.

## 한 판 진행하기

방장은 아바타를 길게 눌러 다른 자리로 끌면 좌석을 바꿀 수 있습니다. 다섯 명 이상 모이면 시작하세요. 각자 비밀 역할을 확인하고 방장이 첫 대통령을 지정합니다. 투표 카드를 위로 밀어 투표하고 정책과 권한 처리가 끝나면 대면 토론을 진행합니다. 방장이 다음 라운드로 넘기면 대통령은 시계 방향으로 바뀝니다.

## 실험적 밸런스 패치

방장이 대기실에서 여러 모드를 함께 설정할 수 있습니다. 기본적으로 모두 꺼져 있습니다.

- **“시크릿” 히틀러**에서는 게임 종료 전까지 히틀러 본인에게도 역할이 파시스트로 보입니다.
- **퍼블릭 리버럴**에서는 조사 결과가 모두에게 공개됩니다.
- **비밀 투표**에서는 개표 후 찬반 합계만 공개합니다. 개인별 선택은 게임이 끝나도 공개되지 않습니다.
- **위대한 감사부**에서는 자유당원 한 명이 비밀 감찰관을 맡아 토론 중 폐기 카드 한 장을 확인합니다. 정부당 한 번, 한 판에 두 번까지 가능합니다.
- **의회 조사위원회**에서는 생존자의 5분의 1 이상이 요구하면 대통령이 받은 정책의 색상별 장수를 공개합니다. 한 판에 두 번까지 발동합니다.
- **대통령 부서권**에서는 수상이 대통령의 명령에 서명해야 합니다. 정부당 한 번 거부할 수 있고 대통령은 다른 대상을 골라야 합니다.

## 11~16인 확장

5~10인은 [원본 게임](https://www.secrethitler.com/)을 따릅니다. 11인 이상은 9~10인용 권한 순서와 정책 17장을 유지하고 [인원 배정](shared/rules.ts)을 아래처럼 확장합니다.

| 인원 | 자유당원 | 파시스트 | 히틀러 |
| ---: | -------: | -------: | -----: |
|   11 |        7 |        3 |      1 |
|   12 |        7 |        4 |      1 |
|   13 |        8 |        4 |      1 |
|   14 |        8 |        5 |      1 |
|   15 |        9 |        5 |      1 |
|   16 |       10 |        5 |      1 |

## 개발과 배포

`bun lint`, `bun fmt`, `bun run check`, `bun run test`로 코드 스타일과 타입, 게임 규칙을 확인하세요. `bun run test:table`은 HTTP 게임을 시뮬레이션하고 `bun run test:mobile`은 설치된 Chrome을 사용합니다.

[.env.example](.env.example)을 참고해 `.env`를 설정하고 `docker compose up -d --build --wait`로 배포할 수 있습니다. `BASE_PATH`는 빌드와 실행 시 동일하게 설정하세요. [배포 가이드](https://ro.me.kr/hitler/docs/ko/deployment/)를 참고하세요.

## 라이선스와 자료 출처

이 저장소의 코드와 문서는 [MIT 라이선스](LICENSE)를 따르며, 아래와 같은 외부 자료와 서드파티 종속성은 각자의 라이선스를 따릅니다.

[public/art/](public/art/)의 이미지 에셋(로고, 인물 일러스트, 문장, 투표·정책 카드)과 기본적인 게임 규칙은 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 라이선스에 따라 [Secret Hitler](https://www.secrethitler.com/)(Mike Boxleiter, Tommy Maranges, Max Temkin, Mac Schubert / Goat, Wolf, & Cabbage LLC)에서 가져왔습니다. [public/art/](public/art/)의 에셋을 포함한 앱의 배포·호스팅에는 CC BY-NC-SA 4.0의 비상업적(NC)·출처표시(BY)·동일조건변경허락(SA) 조건이 적용되며, MIT 라이선스로 소스코드만 재사용하려면 해당 에셋과 _Secret Hitler_ 관련 명칭을 제거하거나 교체해야 합니다.

한국어 자료는 백지훈 님이 번역·제작한 한국어 프린트 플레이 에셋을 가져다 사용했으며, 이미지의 윤곽과 색상을 웹에 맞게 보정했습니다.

그 외 글꼴과 아이콘은 각각 [Pretendard](public/licenses/pretendard.txt)(SIL OFL 1.1), [Lucide](public/licenses/lucide.txt)(ISC/MIT), [Boxicons](public/licenses/boxicons.txt)(MIT)의 라이선스를 따릅니다.

이 프로젝트는 보드게임 _Secret Hitler_(Mike Boxleiter, Tommy Maranges, Max Temkin, Mac Schubert / Goat, Wolf, & Cabbage LLC)를 바탕으로 만든 비공식·비상업적 오픈소스 프로젝트로, 원작자 및 출판사와 아무런 관련이 없습니다. 미국 등 각 관할권에 등록된 상표권을 존중하며, 저장소 이름 `secret-hitler`는 단순 코드명입니다. 권리자의 요청이 있을 경우 프로젝트 명칭은 언제든 변경할 수 있습니다.
