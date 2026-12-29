import type { ComputedRef, InjectionKey } from 'vue'
import type { Waiting } from '@shared/qaplan'

export const FOLLOW: InjectionKey<ComputedRef<{ waiting: Waiting; today: string }>> = Symbol('follow')
