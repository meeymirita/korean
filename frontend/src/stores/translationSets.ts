import { defineStore } from 'pinia'
import { ref } from 'vue'
import { errText, fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'

export interface TrLevelCount { n: number; test: number; taken: number }
export interface TrGrammar { id: string; ko: string; ru: string; levels: Record<number, TrLevelCount> }
export interface TrSentence { id: string; ru: string; words: number; extra: string[]; test: boolean; taken: { set: string; no: number } | null }
export interface TrItem { no: number; id: string; ru: string; g: string; l: number; ko?: string; alt?: string[] }
export interface TrMistake { sentenceId: string; mine: string; right: string; why: string; topic: string }
export interface TrSet { id: string; status: 'work' | 'done' | 'checked'; created: number; reviewed: number | null; score: number | null; items: TrItem[]; mistakes: TrMistake[] }
export interface TrSetRow { id: string; status: 'work' | 'done' | 'checked'; created: number; reviewed: number | null; score: number | null; count: number; mistakes: number }
export interface TrStat { grammar: string; level: number; done: number; bad: number }

/** Раздел «Перевод по грамматикам»: пул русских предложений, наборы в работе и итоги проверки (только владелец). */
export const useTranslationSetsStore = defineStore('translationSets', () => {
  const progress = useProgressStore()
  const grammars = ref<TrGrammar[]>([])
  const sets = ref<TrSetRow[]>([])
  const stats = ref<TrStat[]>([])

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response
    try {
      res = await fetchT(`/api/translation-sets${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${progress.bearer}` } })
    } catch (e) {
      throw new Error(errText(e))
    }
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `ошибка ${res.status}`)
    return res.json() as Promise<T>
  }

  const loadGrammars = async () => (grammars.value = (await call<{ grammars: TrGrammar[] }>('/pool')).grammars)
  const loadSets = async () => (sets.value = (await call<{ sets: TrSetRow[] }>('')).sets)
  const loadStats = async () => (stats.value = (await call<{ rows: TrStat[] }>('/stats')).rows)
  const sentences = (grammar: string, level: number) => call<{ items: TrSentence[] }>(`/pool/sentences?grammar=${encodeURIComponent(grammar)}&level=${level}`).then(r => r.items)
  const random = (count: number) => call<{ items: { id: string; ru: string; g: string; l: number }[] }>(`/random?count=${count}`).then(r => r.items)
  const create = (ids: string[], grammars: Record<string, string> = {}) => call<TrSet>('', { method: 'POST', body: JSON.stringify({ ids, grammars }) })
  const get = (id: string) => call<TrSet>(`/${id}`)
  const setStatus = async (id: string, status: 'work' | 'done') => {
    const set = await call<TrSet>(`/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })
    const row = sets.value.find(r => r.id === id)
    if (row) row.status = set.status
    return set
  }
  const remove = async (id: string) => {
    await call(`/${id}`, { method: 'DELETE' })
    sets.value = sets.value.filter(s => s.id !== id)
  }

  return { grammars, sets, stats, loadGrammars, loadSets, loadStats, sentences, random, create, get, setStatus, remove }
})
