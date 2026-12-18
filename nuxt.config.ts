export default defineNuxtConfig({
  compatibilityDate: '2026-11-10',
  devtools: { enabled: false },
  telemetry: false,
  buildDir: process.env.NUXT_BUILD_DIR || '.nuxt',
  css: ['~/assets/css/main.css'],
  app: {
    head: {
      title: 'C1 English Learning App',
      htmlAttrs: { lang: 'ja' },
      meta: [
        {
          name: 'description',
          content: 'Cambridge C1 AdvancedのReading and Use of English Part 1とPart 5を学習する個人用アプリ。',
        },
      ],
    },
  },
})
