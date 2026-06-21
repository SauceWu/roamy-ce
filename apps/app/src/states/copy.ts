/**
 * State copy strings — VERBATIM from 04-UI-SPEC.md "Copywriting Contract".
 * Centralised so LoadingHero / EmptyState / ErrorState and their tests reference the SAME
 * literal (anti-drift). Do NOT paraphrase: these exact strings are the MOB-04 acceptance bar.
 */
export const STATE_COPY = {
  loading: 'AI 正在排程 · 挑选地点 · 安排时段（约 10–20 秒）',
  emptyHeading: '还没有行程',
  emptyBody: '填一下目的地和偏好，让 AI 为你排出第一份逐日计划。',
  errorHeading: '生成没成功',
  errorBody: '网络或服务出了点问题。你的偏好都还在 —— 再试一次就好。',
  retry: '↻ 重试',
  emptyCta: '去规划',
} as const;
