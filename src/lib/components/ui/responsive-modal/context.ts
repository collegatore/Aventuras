import { setContext, getContext } from 'svelte'

const RESPONSIVE_MODAL_CTX = 'responsive-modal-ctx'

export interface ResponsiveModalContext {
  isMobile: { current: boolean }
  /**
   * Keeps the variant until the returned function is called. A swap mounts the content again, which
   * would drop the state of a modal opened inside it, or draw this one over it.
   */
  holdVariant: () => () => void
}

export function setResponsiveModalContext(context: ResponsiveModalContext) {
  setContext(RESPONSIVE_MODAL_CTX, context)
}

export function getResponsiveModalContext() {
  return getContext<ResponsiveModalContext>(RESPONSIVE_MODAL_CTX)
}
