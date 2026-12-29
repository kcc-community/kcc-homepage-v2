import axios from 'axios'
import { KCC } from 'constants/index'

export function validEmail(email: string) {
  if (email.length > 254) return false
  const [local, domain, ...extra] = email.split('@')
  if (!local || !domain || local.length > 64 || extra.length) return false
  const labels = domain.split('.')
  return (
    local.split('.').every((part) => /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+$/i.test(part)) &&
    labels.length > 1 &&
    labels.every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))
  )
}

export async function subscribeMail(email: string, token: string) {
  if (!validEmail(email) || !token.trim()) throw new Error('Invalid request')
  // The subscription service must verify the single-use token and rate-limit.
  const { data } = await axios.post<{ status?: unknown }>(
    KCC.MAIL_SUBSCRIBE_PROXY,
    { email_address: email, status: 'subscribed', token },
    { timeout: 10000 }
  )
  const status = data?.status
  if (status !== 200 && status !== 201 && status !== 'subscribed') {
    throw new Error('Subscription not confirmed')
  }
}
