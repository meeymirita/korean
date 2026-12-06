import type { KguSpec } from './kguSpec'
import { KGU_SPECS_A } from './kguSpecsA'
import { KGU_SPECS_B } from './kguSpecsB'
import { KGU_SPECS_C } from './kguSpecsC'
import { KGU_SPECS_D } from './kguSpecsD'
import { KGU_SPECS_E } from './kguSpecsE'
import { KGU_SPECS_F } from './kguSpecsF'
import { KGU_SPECS_G } from './kguSpecsG'

/** Краткие описания тем учебника по id темы (`u15-1`); задания из них собирает `lessonFromSpec`. Файлы по частям книги: A (введение, азы, уроки 1–5) и далее. */
export const KGU_SPECS: Record<string, KguSpec> = { ...KGU_SPECS_A, ...KGU_SPECS_B, ...KGU_SPECS_C, ...KGU_SPECS_D, ...KGU_SPECS_E, ...KGU_SPECS_F, ...KGU_SPECS_G }
