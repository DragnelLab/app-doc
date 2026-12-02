<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppNavbar from '@/components/layout/AppNavbar.vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import { useGestionStore } from '@/stores/gestion.store'

const route = useRoute()
const gestion = useGestionStore()
const isPublicPage = computed(() => Boolean(route.meta.public || route.meta.fullscreen))
</script>

<template>
  <!-- Páginas públicas (login) ocupan toda la pantalla sin chrome de la app -->
  <RouterView v-if="isPublicPage" />

  <div v-else class="flex min-h-screen bg-paper dark:bg-ink-950">
    <AppSidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppNavbar />
      <main class="flex-1 px-4 py-6 sm:px-6 lg:px-10">
        <!-- Al cambiar la gestión la pantalla se recarga y todos los módulos muestran solo esa gestión -->
        <RouterView :key="`${route.path}|${gestion.seleccionada}`" />
      </main>
      <AppFooter />
    </div>
  </div>
</template>
