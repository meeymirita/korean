import { onBeforeUnmount, onMounted, type Ref } from 'vue'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Фокус в окне: при открытии уходит в само окно, Tab ходит по кругу внутри него, при закрытии фокус возвращается на то,
 * что было в фокусе до открытия (так окно можно пройти с клавиатуры и экранной читалкой). `dialog` это корневой элемент окна.
 */
export function useModalFocus(dialog: Ref<HTMLElement | undefined>) {
  let prev: HTMLElement | null = null
  function onKey(e: KeyboardEvent) {
    const root = dialog.value
    if (e.key !== 'Tab' || !root) return
    const list = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
    if (!list.length) {
      e.preventDefault()
      root.focus()
      return
    }
    const first = list[0]!
    const last = list[list.length - 1]!
    const at = document.activeElement
    if (e.shiftKey && (at === first || at === root)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && at === last) {
      e.preventDefault()
      first.focus()
    }
  }
  onMounted(() => {
    prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.value?.setAttribute('tabindex', '-1')
    dialog.value?.focus({ preventScroll: true })
    document.addEventListener('keydown', onKey)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKey)
    prev?.focus?.({ preventScroll: true })
  })
}
