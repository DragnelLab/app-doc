import apiClient from './api.client'
import type { ResumenSistema } from '@/types/resumen.types'

export const resumenService = {
  obtener(gestion?: number | '') {
    return apiClient
      .get<ResumenSistema>('/resumen', { params: gestion ? { gestion } : {} }).then((r) => r.data)
  },
}
