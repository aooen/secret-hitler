---
title: 언어 추가하기
sidebar_position: 5
---

## 게임 번역하기

`shared/locales/en.json`을 복사하고 새 언어 코드로 파일 이름을 정하세요. 프랑스어는 `shared/locales/fr.json`, 캐나다 프랑스어는 `shared/locales/fr-CA.json`처럼 작성합니다. 빌드할 때 번역 파일을 자동으로 찾습니다.

키는 그대로 두고 값만 번역합니다. `language`에는 해당 언어로 쓴 언어 이름을 넣으세요. `{name}` 같은 자리표시자를 유지하고 UTF-8로 저장하세요. 아래는 프랑스어 번역 예시 세 항목입니다. 나머지 항목도 파일에 남겨 두세요.

```json
{
  "language": "Français",
  "entry.enter": "Entrer dans le salon",
  "playerName.self": "{name} (vous)"
}
```

## 번역 확인하기

1. `bun run build`로 다시 빌드하고 `bun start`로 서버를 재시작하세요. Compose에서는 `docker compose up -d --build --wait`를 실행합니다.
2. 이름 입력 화면에서 새 언어를 선택하세요. 작은 화면에서 로비, 참가자 이름, 정책 선택 안내와 오류 메시지를 확인하세요.
3. 새로고침한 뒤 선택이 유지되는지 확인하세요. 자동 선택은 새 브라우저 프로필에서 테스트하세요.

앱은 해당 배포 경로에 저장된 선택을 먼저 적용하고, 선택 기록이 없으면 `Accept-Language`에서 지원하는 언어를 찾습니다. 둘 다 없을 때 빌드 시 지정한 `PUBLIC_DEFAULT_LOCALE`을 사용하며, 기본값은 영어입니다. 프랑스어를 기본값으로 시험하려면 빌드 전에 `PUBLIC_DEFAULT_LOCALE=fr`로 설정하세요. 번역이 빠진 항목은 영어로 표시됩니다. 로고와 정책 카드는 한국어에서 한국어판을, 나머지 언어에서는 영어판을 사용합니다.

## 문서 번역하기

Docusaurus의 언어 메뉴는 게임과 별도로 설정합니다. `docs/docusaurus.config.js`의 `i18n.locales`에 언어 코드를 추가하고 `localeConfigs`에 표시 이름을 지정하세요. 프랑스어라면 `docs/content/`의 마크다운 파일 5개를 `docs/i18n/fr/docusaurus-plugin-content-docs/current/`로 복사합니다. 파일 이름과 `slug`, `sidebar_position`은 유지하고 제목과 본문을 번역하세요. `bun run build:docs`를 실행한 뒤 설정한 기본 경로 아래의 `/docs/fr/`에서 확인하세요.
