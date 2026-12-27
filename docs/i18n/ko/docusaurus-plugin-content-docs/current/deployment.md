---
title: 도메인에 배포하기
sidebar_position: 4
---

Hono가 게임과 API, 이 Docusaurus 문서를 한 주소에서 제공합니다. 아래 예시는 같은 호스트의 리버스 프록시가 HTTPS를 처리하고 `https://example.com/hitler/`로 서비스하는 구성입니다.

## Docker Compose로 시작하기

저장소 루트의 `.env.example`을 `.env`로 복사합니다. 하위 경로에서 서비스하려면 빌드 전에 다음과 같이 설정하세요.

```dotenv
BASE_PATH=/hitler
PORT=3000
BIND_ADDRESS=127.0.0.1
PUBLIC_DEFAULT_LOCALE=en
```

```sh
docker compose up -d --build --wait
```

호스트에서 `http://127.0.0.1:3000/hitler/`로 게임을 열 수 있습니다. 문서는 `/hitler/docs/`, 상태 확인 주소는 `/hitler/health`입니다. `/hitler`로 들어오면 `/hitler/`로 이동합니다.

| 설정                    | 동작                                                                                                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BASE_PATH`             | URL의 경로만 입력합니다. 루트는 `/`, 중첩 경로는 `/games/hitler`처럼 설정하세요. 문서 링크가 올바르게 작동하려면 빌드할 때와 실행할 때 값이 같아야 합니다.              |
| `PUBLIC_DEFAULT_LOCALE` | 저장된 언어 설정이 없고 브라우저가 선호하는 언어를 지원하지 않을 때 사용합니다. 기본값은 `en`입니다. `PUBLIC_*` 값은 브라우저에 노출될 수 있으니 비밀 키를 넣지 마세요. |
| `PORT`                  | 기본값은 `3000`입니다. Compose에서 호스트와 컨테이너에 같은 포트를 사용합니다.                                                                                          |
| `BIND_ADDRESS`          | 기본값은 `127.0.0.1`이며 Compose에서 포트를 공개할 호스트 주소입니다. Bun을 직접 실행하면 `0.0.0.0`으로 수신합니다.                                                     |
| `DATA_DIR`              | 로컬 Bun은 기본적으로 `./data`에 SQLite 파일을 보관합니다. Compose는 `table-data` 볼륨을 `/data`에 연결합니다.                                                          |

`BASE_PATH`나 공개 빌드 변수를 바꾸면 `docker compose up -d --build --wait`로 다시 빌드하세요. 실행 환경만 변경했다면 `docker compose up -d --wait`를 사용합니다. 같은 설치를 중지하거나 다시 시작할 때는 `docker compose stop`과 `docker compose start`를 사용하세요.

신뢰할 수 있는 내부망에서 직접 접속하려면 `BIND_ADDRESS=0.0.0.0`으로 설정하고 `http://192.168.1.10:3000/hitler/`처럼 호스트의 내부망 주소를 공유하세요. 모든 IPv4 인터페이스에서 접속할 수 있으므로 필요한 네트워크만 허용해 주세요.

## Nginx

HTTPS `server` 블록에서 경로 전체를 전달합니다. `proxy_pass` 주소 끝에 슬래시를 붙이면 Nginx가 `/hitler/`를 제거하므로 주의하세요.

```nginx
location = /hitler {
    return 308 /hitler/$is_args$args;
}

location ^~ /hitler/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_cache off;
}
```

프록시가 같은 Docker 네트워크의 별도 컨테이너라면 업스트림으로 `http://table:3000`을 사용할 수 있습니다. 경로나 포트를 바꾸면 프록시 설정도 맞춰 주세요. 세션 쿠키는 `/hitler/api` 아래에서만 전송되고 정적 파일 캐시는 배포 경로별로 구분됩니다. 프록시에서 API 응답을 캐시하지 마세요.

## Compose 없이 실행하기

```sh
docker build --build-arg BASE_PATH=/hitler -t secret-hitler:local .
docker run -d --name secret-hitler -e BASE_PATH=/hitler -p 127.0.0.1:3000:3000 -v table-data:/data secret-hitler:local
```

외부 인터넷이 없는 PC로 옮기려면 빌드한 PC에서 `docker save -o secret-hitler.tar secret-hitler:local`을 실행합니다. 파일을 옮기고 대상 PC에서 `docker load -i secret-hitler.tar`로 불러온 뒤 위의 `docker run`을 실행하세요.

## 데이터와 접근 권한

SQLite 볼륨 하나에 서버 인스턴스 하나를 사용하세요. 볼륨을 삭제하면 방, 자리, 역할과 세션 인증 정보가 사라집니다. 신뢰하는 모임에서 사용하는 구성을 전제로 합니다. 별도의 계정과 방 비밀번호가 없으며 서버와 DB 관리자는 전체 게임 정보를 읽을 수 있습니다. 모임 전용으로 운영할 때는 프록시에서 접근을 제한하세요.

서버는 각 행동과 덱, 방 상태, 처리한 요청 키를 한 트랜잭션에 기록합니다. 응답이 유실되면 클라이언트는 같은 키로 재시도합니다. 서버는 지연된 요청을 처리하기 전에 방 버전, 게임과 진행 단계를 확인합니다.

## 데이터 보관 기간

서버가 시작될 때와 이후 매시간 정리합니다. 사람 또는 AI 방장의 조회나 행동이 24시간 동안 없으면 다른 참가자가 접속해 있어도 방을 닫습니다. 중복 처리를 방지하는 요청 영수증은 24시간 보관합니다. 방에 속하지 않은 브라우저와 AI 세션은 30일간 활동이 없으면 삭제합니다. 이름 입력 화면을 여는 것만으로는 플레이어가 생성되지 않습니다. 기존 데이터에는 최초 업데이트 시점부터 같은 보관 기간을 적용합니다.
