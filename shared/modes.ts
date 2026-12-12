export const modes = [
  {
    key: 'secretHitler',
    title: '“시크릿” 히틀러 모드',
    description:
      '히틀러도 자신을 파시스트로 알고, 같은 진영 모두가 서로를 파시스트로 봅니다. 파시스트 정책 3개 이상에서 히틀러가 수상으로 당선되면 파시스트가 승리하고, 히틀러가 처형되면 자유당이 승리합니다. 실제 역할은 게임이 끝나면 공개됩니다.',
  },
  {
    key: 'publicLiberal',
    title: '퍼블릭 리버럴 모드',
    description:
      '대통령이 충성심을 조사하면 대상과 소속 정당이 모두에게 즉시 공개됩니다. 히틀러는 파시스트 소속으로 표시됩니다. 공개된 결과는 참가자 목록에서 다시 볼 수 있습니다.',
  },
  {
    key: 'secretBallot',
    title: '비밀 투표 모드',
    description:
      '정부 신임 투표가 끝나면 찬성·반대 합계만 발표합니다. 게임이 끝나도 개인별 투표 내역은 공개하지 않습니다.',
  },
  {
    key: 'auditOffice',
    title: '위대한 감사부 모드',
    description:
      '자유당원 한 명이 비밀 감찰관이 됩니다. 생존 중 토론할 때 내 역할에서 대통령이나 수상의 폐기 카드 한 장을 확인할 수 있습니다. 한 정부당 한 번, 한 판에 두 번까지 가능하며 본인이 속한 정부와 자동 시행은 제외합니다.',
  },
  {
    key: 'inquiry',
    title: '의회 조사위원회 모드',
    description:
      '정책 시행 후 토론에서 생존자 전원이 국정조사 요구 여부를 비공개로 제출합니다. 전원 제출 후 요구자를 공개하고, 생존자의 5분의 1 이상이 요구하면 대통령이 받은 세 장의 색상별 장수만 공개합니다. 한 판에 두 번까지 발동하며 자동 시행은 제외합니다.',
  },
  {
    key: 'countersign',
    title: '대통령 부서권 모드',
    description:
      '충성심 조사·특별 선거·처형 명령은 수상이 서명해야 집행됩니다. 수상은 정부당 한 번 거부할 수 있습니다. 거부 사실은 공개되지만 거부한 대상은 대통령과 수상만 압니다. 대통령은 다른 사람을 지목해야 합니다.',
  },
  {
    key: 'sealedMinutes',
    title: '봉인된 의사록 모드',
    description:
      '정책 시행 직후 대통령과 수상이 각각 받은 카드 구성을 따로 신고합니다. 거짓 진술도 가능합니다. 둘 다 제출하면 동시에 공개하고, 두 진술과 시행 정책이 서로 모순되는지만 표시합니다. 자동 시행과 승리가 결정된 정책은 제외합니다.',
  },
] as const
export type Modes = Record<(typeof modes)[number]['key'], boolean>
export const defaultModes = Object.fromEntries(modes.map((m) => [m.key, false])) as Modes
export const secretNotice =
  '히틀러는 우리 중 한 명입니다. 본인을 포함해 누구도 히틀러가 누군지 알 수 없습니다.'
