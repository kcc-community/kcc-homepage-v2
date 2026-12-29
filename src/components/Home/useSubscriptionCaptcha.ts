import { useEffect, useRef, useState } from 'react'
import { KCC } from 'constants/index'

const LOAD_TIMEOUT = 8000
const SDK_URL = 'https://recaptcha.net/recaptcha/api.js?hl=en&render=explicit'

type Status = 'idle' | 'loading' | 'ready' | 'error'
type Widget = {
  read: () => string
  reset: () => void
}

export function useSubscriptionCaptcha() {
  const container = useRef<HTMLDivElement>(null)
  const widget = useRef<Widget | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [attempt, setAttempt] = useState(0)

  const start = () => {
    if (status !== 'idle' && status !== 'error') return
    setStatus('loading')
    setAttempt(attempt + 1)
  }

  useEffect(() => {
    if (!attempt || !container.current) return
    const host = document.createElement('div')
    container.current.appendChild(host)
    let active = true
    let script: HTMLScriptElement | undefined
    let poll: number | undefined
    const timeout = window.setTimeout(fail, LOAD_TIMEOUT)

    function stopWaiting() {
      window.clearTimeout(timeout)
      window.clearTimeout(poll)
      if (script) {
        script.onload = null
        script.onerror = null
      }
    }

    function dispose() {
      active = false
      stopWaiting()
      script?.remove()
      widget.current = null
      host.remove()
    }

    function fail() {
      if (!active) return
      dispose()
      setStatus('error')
    }

    function render() {
      if (!active || widget.current) return
      try {
        const api = window.grecaptcha
        const id = api.render(host, {
          sitekey: KCC.RECAPTCHA_SITE_KEY,
          size: host.clientWidth < 304 ? 'compact' : 'normal',
          'error-callback': fail,
        })
        if (!active) return
        if (!Number.isInteger(id) || id < 0) return fail()
        widget.current = {
          read() {
            try {
              return api.getResponse(id) || ''
            } catch {
              fail()
              return ''
            }
          },
          reset() {
            try {
              api.reset(id)
            } catch {
              fail()
            }
          },
        }
        stopWaiting()
        setStatus('ready')
      } catch {
        fail()
      }
    }

    function waitForSdk() {
      if (!active) return
      const api = window.grecaptcha
      if (typeof api?.ready !== 'function') {
        poll = window.setTimeout(waitForSdk, 200)
        return
      }

      try {
        api.ready(render)
      } catch {
        fail()
      }
    }

    // The first attempt uses the shared script in _document. Only retry a missing SDK.
    const api = window.grecaptcha
    if (attempt > 1 && (typeof api?.ready !== 'function' || typeof api.render !== 'function')) {
      script = document.createElement('script')
      script.src = SDK_URL
      script.async = true
      script.onerror = fail
      script.onload = waitForSdk
      document.head.appendChild(script)
    } else {
      waitForSdk()
    }
    return dispose
  }, [attempt])

  return { container, widget, status, start }
}
