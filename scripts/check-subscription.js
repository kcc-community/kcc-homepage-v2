// Run with playwright-cli run-code --filename=scripts/check-subscription.js
async page => {
  const home = 'http://127.0.0.1:37863'
  const errors = []
  const calls = []
  const log = []
  const captchaMock = `
    let field
    window.grecaptcha = {
      ready(cb) { cb() },
      render(el, options) {
        if (!options.sitekey) throw Error('Missing public key')
        field = document.createElement('input')
        field.type = 'checkbox'
        field.setAttribute('aria-label', 'Local test verification')
        field.dataset.size = options.size
        if (options['error-callback']) {
          field.addEventListener('mock-error', options['error-callback'])
        }
        if (typeof el === 'string') el = document.getElementById(el)
        el.appendChild(field)
        return 0
      },
      getResponse(id) { return id === 0 && field.checked ? 'local-test' : '' },
      reset() { field.checked = false }
    }
  `
  const check = (ok, name) => {
    if (!ok) throw Error(name + ' failed: ' + JSON.stringify(errors))
    log.push(name)
  }
  let mode = 'success'
  let sdk = 'ready'
  const handler = async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === home) return route.continue()
    if (url.hostname === 'recaptcha.net' && url.pathname === '/recaptcha/api.js') {
      if (sdk === 'offline') return route.abort('failed')
      const stalled = 'window.grecaptcha = {ready(cb) { window.lateReady = cb }}'
      const body = sdk === 'stalled' ? stalled : captchaMock + ';window.lateReady?.()'
      return route.fulfill({contentType: 'application/javascript', body})
    }
    if (url.hostname === 'mailsubscribe.kcc.io') {
      const headers = {'Access-Control-Allow-Origin': home, 'Access-Control-Allow-Methods':'POST', 'Access-Control-Allow-Headers':'content-type'}
      if (req.method() === 'OPTIONS') return route.fulfill({status:204, headers})
      calls.push({body:req.postDataJSON(), path:url.pathname, method:req.method()})
      if (mode === 'network') return route.abort('failed')
      if (mode === 'timeout') {
        await new Promise(resolve => setTimeout(resolve, 11000))
        return route.abort('timedout').catch(() => {})
      }
      if (mode === 'slow') await new Promise(resolve => setTimeout(resolve, 550))
      const status = mode === 'http400' ? 400 : 200
      const json = mode === 'invalid' ? {} : mode === 'business400' || mode === 'http400'
        ? {status:400, detail:'PRIVATE_MAIL_STATUS'}
        : mode === 'business500' ? {status:500, detail:'PRIVATE_MAIL_STATUS'}
        : {status: mode === 'slow' ? 200 : 'subscribed'}
      return route.fulfill({status, json, headers})
    }
    if (req.resourceType() === 'script') return route.fulfill({contentType:'application/javascript', body:''})
    if (req.resourceType() === 'stylesheet') return route.fulfill({contentType:'text/css', body:''})
    if (url.hostname === 'backend.kcc.network') return route.fulfill({json:{code:0, data:{list:url.pathname.endsWith('/category')?[{id:1,name:'Test'}]:[],total_count:0}},headers:{'Access-Control-Allow-Origin':home}})
    if (url.hostname === 'bridge-mainnet.kcc.network') return route.fulfill({json:{data:{tokens:[]}},headers:{'Access-Control-Allow-Origin':home}})
    return route.abort()
  }
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => {
    if (/content security policy|violates.*directive|PRIVATE_MAIL_STATUS/i.test(msg.text())) errors.push(msg.text().slice(0,240))
  })
  await page.context().unroute('**/*')
  await page.context().route('**/*', handler)
  await page.setViewportSize({width:1280,height:850})
  await page.goto(home)
  await page.locator('input[type=email]').waitFor({timeout:6000})
  page.setDefaultTimeout(4500)
  const email = page.getByRole('textbox',{name:'Subscribe to Our Mailing List'})
  const send = page.getByRole('button',{name:/Subscribe$/})
  const verify = page.getByLabel('Local test verification')
  const notice = text => page.getByText(text, {exact:true}).last().waitFor({state:'visible'})
  const failText = 'We could not process your request. Please try again later.'
  const example = 'qa+web@example.invalid'
  try {
    await email.fill('a@abc')
    await send.click()
    await notice('Invalid email format.')
    check(calls.length===0, 'invalid domain rejected')
    await email.fill('bad@example.invalid trailing')
    await send.click()
    check(calls.length===0 && await page.getByText('Invalid email format.',{exact:true}).count()>=1, 'trailing garbage rejected')
    await email.fill(example)
    await send.click()
    await notice('Please complete the verification before subscribing.')
    check(calls.length===0, 'unverified request blocked')
    for (const scenario of ['business400','http400','business500','invalid','network','timeout','slow','success']) {
      mode = scenario
      const prev = calls.length
      const ok = ['success','slow'].includes(mode)
      await verify.check()
      const start = Date.now()
      await send.click()
      if (mode === 'slow') {
        check(await send.isDisabled() && await email.isDisabled(), 'pending request locks form')
        await send.dispatchEvent('click')
      }
      await page.locator('input[aria-label="Local test verification"]:not(:checked)').waitFor({timeout:13500})
      await page.locator('input[type=email]:enabled').waitFor()
      await notice(ok ? 'Subscription successful.' : failText)
      check(calls.length === prev+1 && !await verify.isChecked() &&
        await email.inputValue() === (ok ? '' : example), scenario + ' outcome and reset')
      if (mode==='timeout') check(Date.now()-start>=9500 && Date.now()-start<11000, '10 second timeout')
      if (!ok) check(!await page.getByText('Subscription successful.',{exact:true}).count(), scenario + ' no false success')
      check(!await page.getByText('PRIVATE_MAIL_STATUS').count(),scenario + ' no status detail')
      if (mode==='slow') await email.fill(example)
    }
    check(calls.every(r=>r.path==='/mailchimp-subscribe' && r.method==='POST' && r.body.token==='local-test' && r.body.email_address===example && r.body.status==='subscribed'), 'verified request contract')
    await page.setViewportSize({width:375,height:812})
    await page.reload()
    await email.fill(example)
    await verify.waitFor()
    check(await verify.getAttribute('data-size')==='compact','narrow display')
    sdk = 'stalled'
    await page.reload()
    const prev = calls.length
    const retry = page.getByRole('button', {name:'Retry verification'})
    await email.fill(example)
    await send.waitFor()
    await send.dispatchEvent('click')
    await retry.waitFor({timeout:11000})
    check(await send.isDisabled() && calls.length === prev, 'stalled SDK times out safely')
    sdk = 'offline'
    await retry.click()
    await retry.waitFor()
    check(await email.inputValue() === example && calls.length === prev, 'failed retry preserves address')
    sdk = 'ready'
    await retry.click()
    await verify.waitFor()
    check(await verify.count() === 1 && calls.length === prev, 'retry renders once without subscribing')
    await verify.dispatchEvent('mock-error')
    await retry.waitFor()
    await retry.click()
    await verify.waitFor()
    check(await verify.count() === 1 && await send.isEnabled(), 'widget error can be retried')
    await verify.check()
    await send.click()
    await notice('Subscription successful.')
    check(calls.length === prev + 1, 'only explicit verified submission is sent')
    await page.setViewportSize({width:1280,height:850})
    for (const path of ['/apps', '/proof', '/gas-revenue', '/apps/submit']) {
      await page.goto(home + path)
      if (path === '/gas-revenue' || path === '/apps/submit') await verify.waitFor()
      await page.waitForFunction(() => window.dataLayer?.some(entry => entry[0] === 'config'))
      check(!errors.length, path + ' loaded with CSP')
    }
    check(!errors.length,'no uncaught errors or CSP violations')
    return {passed: log.length, log}
  } catch (e) {throw Error(mode + ' requests=' + calls.length + ' ' + e.message + ' Errors:' + JSON.stringify(errors) + ' Previous tests: ' + log.join(', '))}
}
