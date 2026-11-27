<script setup lang="ts">
const route = useRoute()
function isCurrent(to: string) {
  return to === '/' ? route.path === '/' : route.path === to || route.path.startsWith(`${to}/`)
}

const links = [
  { to: '/', label: 'ホーム' },
  { to: '/reading', label: '読解演習' },
  { to: '/vocabulary', label: '単語帳' },
  { to: '/syntax', label: '構文' },
  { to: '/history', label: '履歴' },
  { to: '/questions', label: '教材管理' },
]
</script>

<template>
  <a class="skip-link" href="#main-content">本文へ移動</a>
  <header class="app-header">
    <div class="app-header-inner">
      <NuxtLink class="app-brand" to="/" aria-label="C1 Learning ホーム">
        <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M16 7c-4-3-9-3-13-1v20c4-2 9-2 13 1 4-3 9-3 13-1V6c-4-2-9-2-13 1Z" />
          <path d="M16 7v20" />
        </svg>
        <span>C1 Learning</span>
      </NuxtLink>
      <nav class="app-navigation" aria-label="メインナビゲーション">
        <NuxtLink v-for="link in links" :key="link.to" :to="link.to"
          :class="{ 'nav-current': isCurrent(link.to) }" :aria-current="isCurrent(link.to) ? 'page' : undefined">
          {{ link.label }}
        </NuxtLink>
      </nav>
    </div>
  </header>
  <div id="main-content" tabindex="-1">
    <NuxtPage />
  </div>
</template>
