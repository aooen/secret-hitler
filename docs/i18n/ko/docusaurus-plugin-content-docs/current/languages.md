---
title: 언어 추가하기
sidebar_position: 5
---

## 게임 번역하기

이 버전은 한국어 화면을 제공합니다. 다른 언어로 빌드하려면 `client/labels.ts`와 `client/*.svelte`의 화면 문구와 접근성 레이블을 함께 번역하세요. API 키, 행동 이름과 참가자 ID는 변경하지 마세요. `bun run build`와 `bun start`를 실행한 뒤 휴대폰에서 확인하세요.

## 문서 번역하기

Docusaurus의 언어 메뉴는 게임과 별도로 설정합니다. `docs/docusaurus.config.js`의 `i18n.locales`에 언어 코드를 추가하고 `localeConfigs`에 표시 이름을 지정하세요. 프랑스어라면 `docs/content/`의 마크다운 파일 5개를 `docs/i18n/fr/docusaurus-plugin-content-docs/current/`로 복사합니다. 파일 이름과 `slug`, `sidebar_position`은 유지하고 제목과 본문을 번역하세요. `bun run build:docs`를 실행한 뒤 설정한 기본 경로 아래의 `/docs/fr/`에서 확인하세요.
