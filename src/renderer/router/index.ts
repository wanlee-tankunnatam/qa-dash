import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    redirect: '/qa-today', // หน้าแรกคือแผน QA
  },
  {
    path: '/daily-board',
    name: 'home',
    component: () => import('@renderer/pages/HomePage.vue'),
  },
  {
    path: '/qa-today',
    name: 'qa-today',
    component: () => import('@renderer/pages/QaTodayPage.vue'),
  },
  {
    path: '/report',
    name: 'report',
    component: () => import('@renderer/pages/ReportPage.vue'),
  },
  {
    path: '/qa',
    name: 'dashboard',
    component: () => import('@renderer/pages/DashboardPage.vue'),
    props: { initialView: 'qa' },
  },
  {
    path: '/weekly',
    name: 'weekly',
    component: () => import('@renderer/pages/DashboardPage.vue'),
    props: { initialView: 'weekly' },
  },
  {
    path: '/today',
    name: 'today',
    component: () => import('@renderer/pages/DashboardPage.vue'),
    props: { initialView: 'today' },
  },
  {
    path: '/yesterday',
    name: 'yesterday',
    component: () => import('@renderer/pages/DashboardPage.vue'),
    props: { initialView: 'yesterday' },
  },
  {
    path: '/project/:id',
    name: 'project',
    component: () => import('@renderer/pages/ProjectPage.vue'),
  },
  {
    path: '/ai',
    name: 'ai-terminal',
    component: () => import('@renderer/pages/AITerminalPage.vue'),
  },
  {
    path: '/gapcheck',
    name: 'gapcheck',
    component: () => import('@renderer/pages/GapCheckPage.vue'),
  },
  {
    path: '/test-cases',
    name: 'test-cases',
    component: () => import('@renderer/pages/DraftTestCasesPage.vue'),
  },
  {
    path: '/coverage',
    name: 'coverage',
    component: () => import('@renderer/pages/CoverageView.vue'),
  },
  {
    path: '/draft',
    name: 'draft-review',
    component: () => import('@renderer/pages/DraftReviewPage.vue'),
  },
  {
    path: '/sprint',
    name: 'sprint',
    component: () => import('@renderer/pages/SprintPage.vue'),
  },
  {
    path: '/credentials',
    name: 'credentials',
    component: () => import('@renderer/pages/CredentialsPage.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@renderer/pages/SettingsPage.vue'),
  },
]

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
})
