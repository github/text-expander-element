import {WrapperComponent} from './WrapperComponent'

describe('text-expander element', function () {
  describe('element creation', function () {
    it('creates from document.createElement', function () {
      const el = document.createElement('text-expander')
      assert.equal('TEXT-EXPANDER', el.nodeName)
      assert(el instanceof window.TextExpanderElement)
    })

    it('creates from constructor', function () {
      const el = new window.TextExpanderElement()
      assert.equal('TEXT-EXPANDER', el.nodeName)
    })
  })

  describe('after tree insertion', function () {
    beforeEach(function () {
      const container = document.createElement('div')
      container.innerHTML = `
        <text-expander keys=": @ [[">
          <textarea></textarea>
        </text-expander>
      `
      document.body.append(container)
    })

    afterEach(function () {
      document.body.innerHTML = ''
    })

    it('has activation keys', function () {
      const expander = document.querySelector('text-expander')
      assert.deepEqual(
        [
          {key: ':', multiWord: false},
          {key: '@', multiWord: false},
          {key: '[[', multiWord: false}
        ],
        expander.keys
      )
    })

    it('dispatches change event', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const result = once(expander, 'text-expander-change')
      triggerInput(input, ':')
      const event = await result
      const {key} = event.detail
      assert.equal(':', key)
    })

    it('dismisses the menu when dismiss() is called', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      menu.appendChild(document.createElement('li'))

      expander.addEventListener('text-expander-change', event => {
        const {provide} = event.detail
        provide(Promise.resolve({matched: true, fragment: menu}))
      })

      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      assert.exists(expander.querySelector('ul'))

      expander.dismiss()
      await waitForAnimationFrame()
      assert.isNull(expander.querySelector('ul'))
    })

    it('stops activation when an activation listener disconnects the element', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      expander.remove()
      const addEventListener = input.addEventListener
      let onInput
      input.addEventListener = function (type, listener, options) {
        if (type === 'input') onInput = listener
        return addEventListener.call(this, type, listener, options)
      }
      document.body.append(expander)
      input.addEventListener = addEventListener
      const menu = document.createElement('ul')
      menu.append(document.createElement('li'))
      expander.addEventListener('text-expander-change', event => {
        event.detail.provide({matched: true, fragment: menu})
      })
      expander.addEventListener('text-expander-activate', () => expander.remove(), {once: true})
      input.focus()
      input.value = ':'
      input.setSelectionRange(1, 1)
      await onInput(new Event('input'))
      assert.isFalse(expander.isConnected)
      assert.isNull(expander.querySelector('ul'))
      assert.notEqual(input.getAttribute('aria-expanded'), 'true')
    })

    it('deactivates only once when a deactivation listener disconnects the element', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      menu.append(document.createElement('li'))
      expander.addEventListener('text-expander-change', event => {
        event.detail.provide({matched: true, fragment: menu})
      })
      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      let deactivations = 0
      expander.addEventListener('text-expander-deactivate', () => {
        deactivations++
        expander.remove()
      })
      assert.doesNotThrow(() => expander.dismiss())
      assert.equal(deactivations, 1)
      assert.isNull(expander.querySelector('ul'))
    })

    for (const reconnect of [false, true]) {
      it(`stops menu replacement when deactivation disconnects${reconnect ? ' and reconnects' : ''}`, async function () {
        const expander = document.querySelector('text-expander')
        const input = expander.querySelector('textarea')
        expander.addEventListener('text-expander-change', event => {
          const menu = document.createElement('ul')
          menu.append(document.createElement('li'))
          event.detail.provide({matched: true, fragment: menu})
        })
        input.focus()
        triggerInput(input, ':')
        await waitForAnimationFrame()
        assert.exists(expander.querySelector('ul'))
        let activations = 0
        expander.addEventListener('text-expander-activate', () => activations++)
        expander.addEventListener(
          'text-expander-deactivate',
          () => {
            expander.remove()
            if (reconnect) {
              document.body.append(expander)
              input.focus()
            }
          },
          {once: true}
        )
        triggerInput(input, ':new')
        await waitForAnimationFrame()
        assert.equal(activations, 0)
        assert.isNull(expander.querySelector('ul'))
        assert.notEqual(input.getAttribute('aria-expanded'), 'true')
        if (reconnect) {
          triggerInput(input, ':next')
          await waitForAnimationFrame()
          assert.equal(activations, 1)
          assert.exists(expander.querySelector('ul'))
          expander.dismiss()
          assert.isNull(expander.querySelector('ul'))
        }
      })
    }

    it('detaches old input handlers before deactivation reconnects and types', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      let requests = 0
      expander.addEventListener('text-expander-change', event => {
        requests++
        const menu = document.createElement('ul')
        menu.append(document.createElement('li'))
        event.detail.provide({matched: true, fragment: menu})
      })
      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      expander.querySelector('ul').dispatchEvent(new MouseEvent('mousedown'))
      requests = 0
      expander.addEventListener(
        'text-expander-deactivate',
        () => {
          document.body.append(expander)
          input.focus()
          triggerInput(input, ':new')
        },
        {once: true}
      )
      expander.remove()
      await waitForAnimationFrame()
      assert.equal(requests, 1)
      assert.equal(expander.querySelectorAll('ul').length, 1)
      expander.dismiss()
      assert.isNull(expander.querySelector('ul'))
    })

    it('removes the active menu and combobox state when disconnected', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      const item = document.createElement('li')
      item.setAttribute('role', 'option')
      menu.append(item)
      expander.addEventListener('text-expander-change', event => {
        event.detail.provide({matched: true, fragment: menu})
      })
      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      assert.equal(input.getAttribute('aria-expanded'), 'true')

      menu.dispatchEvent(new MouseEvent('mousedown'))
      expander.remove()
      assert.isNull(expander.querySelector('ul'))
      assert.notEqual(input.getAttribute('aria-expanded'), 'true')

      document.body.append(expander)
      input.focus()
      triggerInput(input, ':new')
      await waitForAnimationFrame()
      assert.exists(expander.querySelector('ul'))
    })

    it('keeps the new instance usable when deactivation reconnects the element', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      menu.append(document.createElement('li'))
      expander.addEventListener('text-expander-change', event => {
        event.detail.provide({matched: true, fragment: menu})
      })
      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      menu.dispatchEvent(new MouseEvent('mousedown'))
      expander.addEventListener(
        'text-expander-deactivate',
        () => {
          document.body.append(expander)
        },
        {once: true}
      )

      expander.remove()
      assert.isTrue(expander.isConnected)
      input.focus()
      triggerInput(input, ':new')
      await waitForAnimationFrame()
      assert.exists(expander.querySelector('ul'))
      expander.dismiss()
      assert.isNull(expander.querySelector('ul'))
    })

    it('does not reactivate a disconnected instance after its provider resolves', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      menu.append(document.createElement('li'))
      let resolveProvider
      const pending = new Promise(resolve => {
        resolveProvider = resolve
      })
      expander.addEventListener(
        'text-expander-change',
        event => {
          event.detail.provide(pending)
        },
        {once: true}
      )
      input.focus()
      triggerInput(input, ':')
      expander.remove()
      document.body.append(expander)
      input.focus()

      resolveProvider({matched: true, fragment: menu})
      await pending
      await waitForAnimationFrame()
      assert.isNull(expander.querySelector('ul'))
      assert.notEqual(input.getAttribute('aria-expanded'), 'true')
    })

    it('dispatches change events for 2 char activation keys', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')

      const receivedText = []
      const expectedText = ['', 'a', 'ab', 'abc', 'abcd']

      expander.addEventListener('text-expander-change', event => {
        const {key, text} = event.detail
        assert.equal('[[', key)
        receivedText.push(text)
      })
      triggerInput(input, '[[')
      triggerInput(input, '[[a')
      triggerInput(input, '[[ab')
      triggerInput(input, '[[abc')
      triggerInput(input, '[[abcd')

      assert.deepEqual(receivedText, expectedText)
    })

    it('dispatches value event after selecting item and closes', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      const item = document.createElement('li')
      item.setAttribute('role', 'option')
      menu.appendChild(item)

      expander.addEventListener('text-expander-change', event => {
        const {provide} = event.detail
        provide(Promise.resolve({matched: true, fragment: menu}))
      })

      expander.addEventListener('text-expander-value', event => {
        event.detail.value = ':1'
      })

      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      assert.exists(expander.querySelector('ul'))

      const result = once(expander, 'text-expander-value')
      expander.querySelector('li').click()
      const event = await result
      assert.equal(false, event.detail.continue)

      assert.equal(input.value, ':1 ')

      await waitForAnimationFrame()
      assert.isNull(expander.querySelector('ul'))
    })

    it('dispatches value event after selecting item and keeps menu open', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const menu = document.createElement('ul')
      const item = document.createElement('li')
      item.setAttribute('role', 'option')
      menu.appendChild(item)

      expander.addEventListener('text-expander-change', event => {
        const {provide} = event.detail
        // eslint-disable-next-line no-console
        console.log('ASDFSDF', event.detail)
        provide(Promise.resolve({matched: true, fragment: menu}))
      })

      expander.addEventListener('text-expander-value', event => {
        event.detail.value = ':1'
        event.detail.continue = true
      })

      input.focus()
      triggerInput(input, ':')
      await waitForAnimationFrame()
      assert.exists(expander.querySelector('ul'))

      const result = once(expander, 'text-expander-value')
      expander.querySelector('li').click()
      const event = await result
      assert.equal(true, event.detail.continue)

      triggerInput(input, '#1', true)

      assert.equal(input.value, ':1#1')

      await waitForAnimationFrame()
      assert.exists(expander.querySelector('ul'))
    })
  })

  describe('multi-word scenarios', function () {
    beforeEach(function () {
      const container = document.createElement('div')
      container.innerHTML = `
        <text-expander keys="@ # [[" multiword="# [[">
          <textarea></textarea>
        </text-expander>
      `
      document.body.append(container)
    })

    afterEach(function () {
      document.body.innerHTML = ''
    })

    it('has activation keys', function () {
      const expander = document.querySelector('text-expander')
      assert.deepEqual(
        [
          {key: '@', multiWord: false},
          {key: '#', multiWord: true},
          {key: '[[', multiWord: true}
        ],
        expander.keys
      )
    })

    it('sets keys', function () {
      const expander = document.querySelector('text-expander')
      assert.deepEqual(
        [
          {key: '@', multiWord: false},
          {key: '#', multiWord: true},
          {key: '[[', multiWord: true}
        ],
        expander.keys
      )

      expander.keys = '@ [['

      assert.deepEqual(
        [
          {key: '@', multiWord: false},
          {key: '[[', multiWord: true}
        ],
        expander.keys
      )
    })

    it('dispatches change event for multi-word', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const result = once(expander, 'text-expander-change')
      triggerInput(input, '@match #some text')
      const event = await result
      const {key, text} = event.detail
      assert.equal('#', key)
      assert.equal('some text', text)
    })

    it('dispatches change events for 2 char activation keys for multi-word', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')

      const receivedText = []
      const expectedText = ['', 'a', 'ab', 'abc', 'abcd', 'abcd def']

      expander.addEventListener('text-expander-change', event => {
        const {key, text} = event.detail
        assert.equal('[[', key)
        receivedText.push(text)
      })
      triggerInput(input, '[[')
      triggerInput(input, '[[a')
      triggerInput(input, '[[ab')
      triggerInput(input, '[[abc')
      triggerInput(input, '[[abcd')
      triggerInput(input, '[[abcd def')

      assert.deepEqual(receivedText, expectedText)
    })

    it('dispatches change event for single word match after multi-word', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const result = once(expander, 'text-expander-change')
      triggerInput(input, '#some text @match')
      const event = await result
      const {key, text} = event.detail
      assert.equal('@', key)
      assert.equal('match', text)
    })

    it('dispatches change event for multi-word with single word inside', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')
      const result = once(expander, 'text-expander-change')
      triggerInput(input, '#some text @match word')
      const event = await result
      const {key, text} = event.detail
      assert.equal('#', key)
      assert.equal('some text @match word', text)
    })

    it('dispatches change event for the first activation key even if it is typed again', async function () {
      const expander = document.querySelector('text-expander')
      const input = expander.querySelector('textarea')

      let result = once(expander, 'text-expander-change')
      triggerInput(input, '#step 1')
      let event = await result
      let {key, text} = event.detail
      assert.equal('#', key)
      assert.equal('step 1', text)

      await waitForAnimationFrame()

      result = once(expander, 'text-expander-change')
      triggerInput(input, ' #step 2', true) //<-- At this point the text inside the input field is "#step 1 #step 2"
      event = await result
      ;({key, text} = event.detail)
      assert.equal('#', key)
      assert.equal('step 1 #step 2', text)

      await waitForAnimationFrame()

      result = once(expander, 'text-expander-change')
      triggerInput(input, ' #step 3', true) //<-- At this point the text inside the input field is "#step 1 #step 2 #step 3"
      event = await result
      ;({key, text} = event.detail)
      assert.equal('#', key)
      assert.equal('step 1 #step 2 #step 3', text)
    })
  })

  for (const inputTag of ['input', 'textarea']) {
    describe(`paste invalidation with ${inputTag}`, function () {
      let expander
      let input
      let menu
      let resolve
      let requests

      beforeEach(function () {
        expander = document.createElement('text-expander')
        expander.keys = ':'
        input = document.createElement(inputTag)
        if (inputTag === 'input') input.type = 'text'
        expander.append(input)
        document.body.append(expander)
        requests = 0
        expander.addEventListener('text-expander-change', event => {
          requests++
          menu = document.createElement('ul')
          const item = document.createElement('li')
          item.setAttribute('role', 'option')
          item.textContent = event.detail.text
          menu.append(item)
          event.detail.provide(
            new Promise(done => {
              resolve = done
            })
          )
        })
        input.focus()
      })

      afterEach(function () {
        document.body.innerHTML = ''
      })

      for (const active of [false, true]) {
        it(`discards suggestions when paste occurs with ${active ? 'an active menu' : 'a pending provider'}`, async function () {
          triggerInput(input, ':a')
          if (active) {
            resolve({matched: true, fragment: menu})
            await waitForAnimationFrame()
            assert.strictEqual(expander.querySelector('ul'), menu)
          }

          input.dispatchEvent(new Event('paste'))
          triggerInput(input, ':pasted')
          if (!active) resolve({matched: true, fragment: menu})
          await waitForAnimationFrame()

          assert.equal(input.value, ':pasted')
          assert.equal(requests, 1)
          assert.isNull(expander.querySelector('ul'))
          assert.notEqual(input.getAttribute('aria-expanded'), 'true')
        })
      }

      it('still activates suggestions for ordinary typing', async function () {
        triggerInput(input, ':a')
        resolve({matched: true, fragment: menu})
        await waitForAnimationFrame()
        assert.strictEqual(expander.querySelector('ul'), menu)
        assert.equal(input.getAttribute('aria-expanded'), 'true')
      })

      for (const [order, olderMatched, latestMatched] of [
        ['older first', true, true],
        ['latest first', true, true],
        ['latest first', false, true],
        ['latest first', true, false]
      ]) {
        it(`ignores old results after paste and typing (${order}, old=${olderMatched}, latest=${latestMatched})`, async function () {
          triggerInput(input, ':a')
          const olderResolve = resolve
          const olderMenu = menu
          input.dispatchEvent(new Event('paste'))
          triggerInput(input, ':pasted')
          triggerInput(input, ':pastedx')
          const latestResolve = resolve
          const latestMenu = menu
          assert.equal(requests, 2)
          let menuWhileLatestPending

          if (order === 'older first') {
            olderResolve({matched: olderMatched, fragment: olderMenu})
            await waitForAnimationFrame()
            menuWhileLatestPending = expander.querySelector('ul')
            latestResolve({matched: latestMatched, fragment: latestMenu})
          } else {
            latestResolve({matched: latestMatched, fragment: latestMenu})
            await waitForAnimationFrame()
            olderResolve({matched: olderMatched, fragment: olderMenu})
          }
          await waitForAnimationFrame()

          if (order === 'older first') assert.isNull(menuWhileLatestPending)
          assert.strictEqual(expander.querySelector('ul'), latestMatched ? latestMenu : null)
          assert.equal(input.getAttribute('aria-expanded') === 'true', latestMatched)
          assert.equal(input.value, ':pastedx')
        })
      }
    })
  }

  describe('use inside a ShadowDOM', function () {
    before(function () {
      customElements.define('wrapper-component', WrapperComponent)
    })

    beforeEach(function () {
      const container = document.createElement('div')
      container.innerHTML = '<wrapper-component></wrapper-component>'
      document.body.append(container)
    })

    afterEach(function () {
      document.body.innerHTML = ''
    })

    it('show results on input', async function () {
      const component = document.querySelector('wrapper-component')
      const input = component.shadowRoot.querySelector('textarea')
      input.focus()
      triggerInput(input, '@a')
      await waitForAnimationFrame()
      assert.exists(component.shadowRoot.querySelector('ul'))
    })
  })
})

function once(element, eventName) {
  return new Promise(resolve => {
    element.addEventListener(eventName, resolve, {once: true})
  })
}

function triggerInput(input, value, onlyAppend = false) {
  input.value = onlyAppend ? input.value + value : value
  return input.dispatchEvent(new InputEvent('input'))
}

async function waitForAnimationFrame() {
  return new Promise(resolve => {
    window.requestAnimationFrame(resolve)
  })
}
