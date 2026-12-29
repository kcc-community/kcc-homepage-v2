/* eslint-disable @typescript-eslint/no-var-requires */
/** @type {import('next').NextConfig} */
const withAntdLess = require('next-plugin-antd-less')
const { i18n } = require('./next-i18next.config.js')

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://www.googletagmanager.com https://recaptcha.net/recaptcha/ https://www.recaptcha.net/recaptcha/ https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  'frame-src https://recaptcha.net/recaptcha/ https://www.recaptcha.net/recaptcha/ https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/',
  "connect-src 'self' https://backend.kcc.network https://bridge-mainnet.kcc.network https://mailsubscribe.kcc.io https://recaptcha.net/recaptcha/ https://www.recaptcha.net/recaptcha/ https://www.google.com/recaptcha/ https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
].join('; ')

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    // Development uses hot reload and eval. Enforce the policy in production.
    if (process.env.NODE_ENV !== 'production') return []
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
  i18n,
  reactStrictMode: true,
  compiler: {
    styledComponents: true,
  },
  images: {
    unoptimized: true,
  },
  lessLoaderOptions: {
    lessOptions: {
      modifyVars: {
        '@primary-color': '#21C397',
        '@link-color': '#0fcd8c',
        '@logo-color': '#39E1A4',
      },
      javascriptEnabled: true,
    },
  },
}

module.exports = withAntdLess(nextConfig)
