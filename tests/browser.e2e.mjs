/**
 * Overview & Purpose: Run production-build workflows in Chromium through Playwright.
 *
 * Architectural Relationships: Invoked by npm and GitHub Actions after Vite builds.
 *
 * External Resources: Chromium or a Chrome installation selected by the test environment.
 *
 * Notes: Route interception serves the exact production assets at a GitHub Pages-style subpath.
 */


import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const projectPage = 'http://korean-study.test/korean-learning-tool/'
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const timeout = 5000

let browser
let profile

before(async () => {
  profile = await mkdtemp(join(tmpdir(), 'korean-browser-'))
  browser = await chromium.launchPersistentContext(profile, {
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } : {}),
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
  })
  browser.setDefaultTimeout(timeout)
  await browser.route(projectPage + '**', async route => {
    const pathname = new URL(route.request().url()).pathname
    const entry = pathname.endsWith('/') ? 'index.html' : join('assets', basename(pathname))
    try { await route.fulfill({ path: join(dist, entry) }) } catch { await route.fulfill({ status: 404 }) }
  })
})

after(async () => {
  await browser?.close()
  if (profile) await rm(profile, { recursive: true, force: true }).catch(() => {})
})

/** Await text in a reliable role, with Playwright's own timeout diagnostics. */
async function heading(page, name) { await page.getByRole('heading', { name, exact: true }).waitFor() }

/** Confirm a select update and wait for the asynchronously committed browser state. */
async function select(page, label, value) {
  const control = page.getByLabel(label, { exact: true })
  await control.selectOption(value)
  await page.waitForFunction(({ label, value }) =>
    [...document.querySelectorAll('label')].some(item => item.firstChild?.textContent === label && item.querySelector('select')?.value === value),
  { label, value })
  assert.equal(await control.inputValue(), value)
  const category = { Nouns: 'nouns', Verbs: 'verbs', Adjectives: 'adjectives' }[label]
  if (category) await page.waitForFunction(({ category, value }) => new Promise(resolve => {
    const connection = indexedDB.open('korean-learning-tool', 1)
    connection.onerror = () => resolve(false)
    connection.onsuccess = () => {
      const db = connection.result
      const request = db.transaction('study', 'readonly').objectStore('study').get('state')
      request.onsuccess = () => { db.close(); resolve(request.result?.selected[category] === value) }
      request.onerror = () => { db.close(); resolve(false) }
    }
  }), { category, value })
}

async function mockKoreanAudio(page) {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      const filename = new URL(this.src).pathname.split('/').pop()
      window.lastPronunciation = String.fromCodePoint(...filename.slice(6, -4).split('-').map(hex => parseInt(hex, 16)))
      queueMicrotask(() => this.onended?.(new Event('ended')))
      return Promise.resolve()
    }

  })
}

describe('deployed study workflow', { concurrency: false }, () => {
  it('opens the tool by default and navigates to the separate intro on a narrow screen', async () => {
    const page = await browser.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: 'light' })
    await mockKoreanAudio(page)
    await page.goto(projectPage)
    await heading(page, 'Vocabulary Recall')
    const palette = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement)
      return { background: style.backgroundColor, text: style.color, scheme: style.colorScheme }
    })
    assert.deepEqual(palette, { background: 'rgb(23, 23, 23)', text: 'rgb(255, 255, 255)', scheme: 'dark' })
    assert.equal(await page.getByRole('heading', { name: 'An intro to Korean' }).count(), 0)
    await page.getByRole('link', { name: 'Intro', exact: true }).click()
    await heading(page, 'An intro to Korean')
    await heading(page, 'Overview')
    assert.equal(await page.locator('.intro-lesson[open]').count(), 0)
    const sections = page.getByRole('navigation', { name: 'Lesson contents' })
    assert.equal(await sections.getByRole('button').count(), 6)
    const lessonHeadings = page.locator('.intro-lesson > summary h2')
    assert.deepEqual(await lessonHeadings.allTextContents(), [
      'Hangul + Pronunciation', 'Nominals', 'Predicates', 'Modifiers + Particles + Conjugation', 'Independent Forms', 'Sentence Structures',
    ])
    const hangul = page.locator('#hangul')
    await hangul.locator('summary').click()
    const alphabetTab = hangul.getByRole('tab', { name: 'Korean Alphabet (Hangul)', exact: true })
    assert.equal(await alphabetTab.getAttribute('aria-selected'), 'true')
    const alphabet = hangul.getByRole('tabpanel', { name: 'Korean Alphabet (Hangul)', exact: true })
    const vowels = alphabet.getByRole('region', { name: 'Vowels' })
    const consonants = alphabet.getByRole('region', { name: 'Consonants' })
    assert.equal(await vowels.getByRole('button').count(), 21)
    assert.equal(await consonants.getByRole('button').count(), 19)
    for (const group of ['ㅐ ㅔ', 'ㅒ ㅖ', 'ㅙ ㅚ ㅞ']) {
      assert.equal(await vowels.getByRole('group', { name: group, exact: true }).getByRole('button').count(), group.split(' ').length)
    }
    const relatedConsonants = consonants.getByRole('group', { name: 'ㄱ ㄲ ㅋ', exact: true })
    assert.equal(await relatedConsonants.getByRole('button').count(), 3)
    await page.setViewportSize({ width: 320, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    const vowelRow = name => vowels.getByRole('group', { name, exact: true }).getByRole('button').evaluateAll(buttons =>
      buttons.map(button => {
        const { x, y } = button.getBoundingClientRect()
        return { x, y, letter: button.querySelector('[lang="ko"]').textContent }
      }))
    const baseVowels = await vowelRow('Base vowels')
    const yVowels = await vowelRow('Y-vowels')
    assert.deepEqual(baseVowels.map(({ letter }) => letter), [...'ㅏㅓㅗㅜㅐㅔ'])
    assert.deepEqual(yVowels.map(({ letter }) => letter), [...'ㅑㅕㅛㅠㅒㅖ'])
    assert.ok(yVowels.every(({ x, y }, index) => x === baseVowels[index].x && y > baseVowels[index].y))
    assert.ok(yVowels.every(({ y }) => y === yVowels[0].y))
    await page.setViewportSize({ width: 390, height: 844 })
    for (const [group, label, syllable] of [
      [vowels, 'Play ㅓ, eo', '어'],
      [vowels, 'Play ㅕ, yeo', '여'],
      [vowels, 'Play ㅐ, ae', '애'],
      [vowels, 'Play ㅔ, e', '에'],
      [relatedConsonants, 'Play ㄱ, g / k', '그'],
      [relatedConsonants, 'Play ㅋ, k', '크'],
      [consonants, 'Play ㅇ, silent / ng', '응'],
    ]) {
      await group.getByRole('button', { name: label, exact: true }).click()
      assert.equal(await page.evaluate(() => window.lastPronunciation), syllable)
    }
    const syllablesTab = hangul.getByRole('tab', { name: 'Hangul Syllables', exact: true })
    await syllablesTab.click()
    assert.equal(await syllablesTab.getAttribute('aria-selected'), 'true')
    assert.equal(await alphabet.isVisible(), false)
    assert.equal(await page.getByRole('figure', { name: /^Syllable / }).count(), 6)
    const stacked = page.getByRole('figure', { name: 'Syllable 몫, vowel below' })
    const positions = await stacked.evaluate(card => [...card.querySelectorAll('.syllable-slot')].map(slot => {
      const box = slot.getBoundingClientRect()
      return { x: box.x, y: box.y }
    }))
    assert.ok(positions[0].y < positions[1].y && positions[1].y < positions[2].y)
    assert.ok(positions[2].x < positions[3].x && positions[2].y === positions[3].y)
    assert.equal(await stacked.getByRole('group', { name: 'Coda', exact: true }).count(), 1)
    await page.getByText('받침', { exact: true }).waitFor()
    await page.getByText('겹받침', { exact: true }).waitFor()
    await page.getByText('ㅂ + ㅅ → ㅂ', { exact: true }).waitFor()
    await page.getByRole('table', { name: 'Hangul spelling and sound examples' }).getByText('먹어요 → [머거요]', { exact: true }).waitFor()
    await sections.getByRole('button', { name: 'Nominals', exact: true }).click()
    const nominals = page.locator('#nominals')
    const nouns = page.getByRole('table', { name: 'Noun types', exact: true })
    await nouns.getByRole('columnheader', { name: 'Korean', exact: true }).waitFor()
    assert.equal(await nouns.locator('.intro-example-number').count(), 0)
    const nounExamples = [
      ['Common (general entities)', ['음식', '선생님', '학교']],
      ['Proper (specific names)', ['서울', '부산', '한강']],
      ['Dependent (requires a modifier)', ['갈 수 있어요.', '마실 것', '본 적이 있어요.']],
      ['Concrete (physical entities)', ['사과', '책', '연필']],
      ['Abstract (concepts)', ['기쁨', '사랑', '자유']],
    ]
    assert.deepEqual(await nouns.getByRole('rowheader').allTextContents(), nounExamples.map(([label]) => label))
    const nounHelp = page.getByRole('complementary', { name: 'Grammar explanation' })
    for (const [label, korean] of nounExamples) {
      const button = nouns.getByRole('button', { name: label, exact: true })
      await button.click()
      await nounHelp.getByRole('heading', { name: label, exact: true }).waitFor()
      assert.deepEqual(await nounHelp.locator('li > strong [lang="ko"]').allTextContents(), korean)
      assert.equal(await nounHelp.locator('li > small em').count(), 3)
      const nounType = label.split(' ')[0].toLowerCase() + ' noun'
      assert.ok((await nounHelp.locator('li > p').allTextContents()).every(text => text.includes(nounType)))
      assert.equal(await button.getAttribute('aria-expanded'), 'true')
      await page.keyboard.press('Escape')
      await nounHelp.waitFor({ state: 'hidden' })
    }
    await nouns.getByRole('columnheader', { name: 'Noun Type', exact: true }).waitFor()
    await page.setViewportSize({ width: 320, height: 844 })
    const nounEquations = nominals.getByRole('tabpanel', { name: 'Nouns', exact: true }).locator('.particle-equation')
    const equationRows = await nounEquations.evaluateAll(rows => rows.map(row => {
      const cells = [...row.children]
      return cells.map(cell => cell.querySelector('[lang="ko"]')?.textContent ?? cell.textContent)
    }))
    assert.deepEqual(equationRows, [
      ['음식', '+', '을', '=', '음식을'],
      ['커피', '+', '를', '=', '커피를'],
      ['음식', '+', '이', '=', '음식이'],
      ['집', '+', '에서', '=', '집에서'],
    ])
    assert.deepEqual(await nounEquations.nth(2).locator('em').allTextContents(), ['food', 'subject marker', 'food as the subject'])
    assert.ok(await nounEquations.evaluateAll(rows => rows.every(row => {
      const cells = [...row.children].map(cell => cell.getBoundingClientRect())
      return cells.every((cell, index) => cell.top === cells[0].top && (index === 0 || cell.left >= cells[index - 1].right))
        && cells[0].left >= 0 && cells[4].right <= innerWidth
        && [...row.querySelectorAll('.equation-term')].every(term =>
          term.lastElementChild.getBoundingClientRect().top >= term.firstElementChild.getBoundingClientRect().bottom)
    })))
    await page.setViewportSize({ width: 390, height: 844 })
    const nounsTab = nominals.getByRole('tab', { name: 'Nouns', exact: true })
    const pronounsTab = nominals.getByRole('tab', { name: 'Pronouns', exact: true })
    assert.equal(await nounsTab.getAttribute('aria-selected'), 'true')
    await nounsTab.press('ArrowRight')
    assert.equal(await pronounsTab.getAttribute('aria-selected'), 'true')
    assert.equal(await pronounsTab.evaluate(button => button === document.activeElement), true)
    await nouns.waitFor({ state: 'hidden' })
    await nominals.getByRole('tabpanel', { name: 'Pronouns' }).getByRole('table').waitFor()
    await nominals.locator('summary').click()
    await pronounsTab.waitFor({ state: 'hidden' })
    await sections.getByRole('button', { name: 'Nominals', exact: true }).click()
    assert.equal(await nominals.locator('summary').evaluate(summary => summary === document.activeElement), true)
    assert.equal(await pronounsTab.getAttribute('aria-selected'), 'true')

    const subtypesByTab = {
      Pronouns: ['Personal', 'Demonstrative', 'Interrogative', 'Indefinite', 'Reflexive'],
      Numerals: ['Native Korean cardinal', 'Sino-Korean cardinal', 'Ordinal', 'Before a counter'],
      Adjectives: ['Dark-vowel adjectives', 'Light-vowel adjectives', 'Irregular adjectives', 'Hada adjectives'],
      Verbs: ['Dark-vowel verbs', 'Light-vowel verbs', 'Irregular verbs (shapeshifting)', 'Do verbs (hada)'],
    }
    const firstFocusByTab = { Pronouns: '저', Numerals: '하나', Verbs: '먹 + -어요', Adjectives: '길 + -어요' }

    const grammarGroups = [
      ['Nominals', ['Nouns', 'Pronouns', 'Numerals']],
      ['Predicates', ['Verbs', 'Adjectives']],
      ['Modifiers + Particles + Conjugation', ['Determiners + Adverbs', 'Particles', 'Conjugation']],
    ]
    for (const [group, tabs] of grammarGroups) {
      await sections.getByRole('button', { name: group, exact: true }).click()
      const tablist = page.getByRole('tablist', { name: group, exact: true })
      assert.deepEqual(await tablist.getByRole('tab').allTextContents(), tabs)
      for (const title of tabs) {
        await tablist.getByRole('tab', { name: title, exact: true }).click()
        const category = page.getByRole('tabpanel', { name: title, exact: true })
        await category.waitFor({ state: 'visible' })
        if (title === 'Particles' || title === 'Conjugation') {
          const guide = title === 'Particles' ? 'HOW TO USE PARTICLES' : 'HOW TO CONJUGATE'
          await category.getByRole('heading', { name: guide, exact: true }).waitFor()
        } else {
          const answers = await category.locator('.intro-application dd').allTextContents()
          assert.ok(answers.length >= 2 && answers.every(answer => ['Yes', 'No', 'Sometimes'].includes(answer)))
        }
        if (group === 'Nominals' || group === 'Predicates') {
          const particleRules = category.getByRole('heading', { name: 'Particle rules', exact: true })
          assert.equal(await particleRules.evaluate(heading => heading.previousElementSibling?.tagName), 'DL')
        }
        if (title === 'Verbs' || title === 'Adjectives') {
          const conjugationRules = category.getByRole('heading', { name: 'Conjugation rules', exact: true })
          assert.equal(await conjugationRules.evaluate(heading => heading.previousElementSibling?.classList.contains('intro-application')), true)
          const unit = title === 'Verbs' ? 'a verb' : 'an adjective'
          const particleCheck = category.locator('.intro-application dl > div').filter({ hasText: `Does ${unit} take particles?` })
          assert.equal(await particleCheck.locator('dd').textContent(), 'Sometimes')
        }
        if (title === 'Adjectives') {
          const examples = category.getByRole('list', { name: 'Examples' })
          assert.deepEqual(await examples.locator('li > p b [lang="ko"]').allTextContents(), ['매워요', '매운', '조용했어요'])
        }
        const labels = subtypesByTab[title]
        if (!labels) continue
        const table = title === 'Verbs'
          ? category.getByRole('table', { name: 'Verb types', exact: true })
          : category.getByRole('table')
        if (title === 'Verbs') {
          assert.equal(await table.evaluate(element => element.parentElement?.nextElementSibling?.classList.contains('intro-application')), true)
          const rules = category.getByRole('table', { name: 'How verb endings attach' })
          assert.deepEqual(await rules.getByRole('rowheader').allTextContents(), ['Direct attach', '아/어', '(으) buffer'])
        }
        assert.deepEqual(await table.locator('th[scope=row] .intro-grammar-label').allTextContents(), labels)
        if (group === 'Predicates') assert.equal(await table.locator('th[scope=row] small em').count(), labels.length)
        for (const label of labels) {
          await table.getByRole('button', { name: label, exact: true }).click()
          await nounHelp.getByRole('heading', { name: label, exact: true }).waitFor()
          assert.equal(await nounHelp.locator('li > small em').count(), 3)
          const focus = await nounHelp.locator('li > p b [lang="ko"]').allTextContents()
          assert.equal(focus.length, 3)
          if (label === labels[0]) assert.equal(focus[0], firstFocusByTab[title])
          await page.keyboard.press('Escape')
          await nounHelp.waitFor({ state: 'hidden' })
        }
      }
    }
    await page.getByRole('table', { name: 'What conjugates', exact: true }).getByText('Copula 이다', { exact: true }).waitFor()
    await page.getByRole('tab', { name: 'Determiners + Adverbs', exact: true }).click()
    const determiners = page.getByRole('region', { name: 'Determiners', exact: true })
    const adverbs = page.getByRole('region', { name: 'Adverbs', exact: true })
    for (const [section, unit, count] of [[determiners, 'a determiner', 3], [adverbs, 'an adverb', 5]]) {
      assert.equal(await section.getByRole('rowheader').count(), count)
      await section.getByText(`Does ${unit} take particles?`, { exact: true }).waitFor()
      await section.getByText(`Does ${unit} conjugate?`, { exact: true }).waitFor()
    }
    await page.setViewportSize({ width: 1280, height: 860 })
    const left = await determiners.boundingBox()
    const right = await adverbs.boundingBox()
    assert.equal(left.y, right.y)
    assert.ok(left.x + left.width <= right.x)
    assert.ok(Math.abs(left.width - right.width) <= 1)
    await page.setViewportSize({ width: 390, height: 844 })
    assert.ok((await adverbs.boundingBox()).y > (await determiners.boundingBox()).y)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    const modifierTable = adverbs.getByRole('table', { name: 'Adverb types' })
    const manner = modifierTable.getByRole('row', { name: /Manner adverb/ })
    await manner.locator('.intro-word-glosses').getByText('빨리', { exact: true }).waitFor()
    assert.deepEqual(await manner.locator('td > em').allTextContents(), ['I eat quickly.'])
    assert.deepEqual(await manner.locator('.intro-word-glosses > span').allTextContents(), ['빨리 quickly', '먹어요 eat'])
    await manner.getByText(/because it tells how I eat/).waitFor()
    await page.getByRole('button', { name: 'Determiners', exact: true }).click()
    const determinerHelp = page.getByRole('complementary', { name: 'Grammar explanation' })
    await determinerHelp.getByRole('heading', { name: 'Determiner', exact: true }).waitFor()
    assert.equal(await determinerHelp.getByRole('listitem').count(), 3)
    await determinerHelp.getByText(/because it points out which book/).waitFor()
    await determinerHelp.getByRole('button', { name: 'Close explanation' }).click()
    await page.getByRole('tab', { name: 'Particles', exact: true }).click()
    await page.getByRole('table', { name: 'What takes particles', exact: true }).getByText('아직도', { exact: true }).waitFor()
    await page.getByRole('heading', { name: 'HOW TO USE PARTICLES', exact: true }).waitFor()
    await page.getByText('밥을 먹습니다.', { exact: true }).waitFor()

    await sections.getByRole('button', { name: 'Sentence Structures', exact: true }).click()
    const sentenceExamples = page.locator('#sentence')
    assert.deepEqual(await sentenceExamples.getByRole('tab').allTextContents(), ['Statements', 'Questions', 'Commands & requests'])
    for (const title of ['Questions', 'Commands & requests', 'Statements']) {
      await sentenceExamples.getByRole('tab', { name: title, exact: true }).click()
      const panel = sentenceExamples.getByRole('tabpanel', { name: title, exact: true })
      await panel.locator('figure').first().waitFor()
      for (const example of await panel.locator('figure:has(.intro-parts)').all()) {
        const words = await example.locator('dd [lang="ko"]').allTextContents()
        assert.equal(await example.locator('figcaption [lang="ko"]').innerText(), words.join(' '))
      }
      assert.equal(await sentenceExamples.getByRole('tabpanel').count(), 1)
    }
    const statements = sentenceExamples.getByRole('tabpanel', { name: 'Statements' })
    const statementFigures = statements.locator('figure')
    assert.equal(await statementFigures.count(), 5)
    assert.deepEqual((await statementFigures.locator('figcaption em').allTextContents()).slice(2), ['Let’s eat together.', 'Shall we eat together?', 'Wow, the food is spicy!'])
    const linked = statementFigures.nth(1)
    assert.equal(await linked.locator('figcaption [lang="ko"]').innerText(), '저는 밥을 먹고 학교에 가서 친구를 만나요.')
    assert.equal(await linked.locator('figcaption em').innerText(), 'I eat rice, go to school, and meet a friend there.')
    assert.deepEqual(await linked.locator('.intro-parts').evaluateAll(groups => groups.map(group =>
      [...group.querySelectorAll('dd [lang="ko"]')].map(word => word.textContent)
    )), [['저는', '밥을', '먹고'], ['학교에', '가서'], ['친구를', '만나요.']])
    assert.deepEqual(await linked.locator('.intro-clause-gloss em').allTextContents(), ['I eat rice,', 'go to school,', 'and meet a friend there.'])
    const fullSentence = statementFigures.first()
    assert.deepEqual(await fullSentence.locator('dd [lang="ko"]').allTextContents(), ['저는', '밥을', '먹어요.'])
    assert.deepEqual(await fullSentence.locator('dd small').allTextContents(), ['I', 'rice', 'eat'])
    assert.deepEqual(await fullSentence.locator('.intro-grammar-label').allTextContents(), ['Topic', 'Object', 'Predicate'])
    const markedWord = fullSentence.locator('figcaption').getByRole('button', { name: '밥을', exact: true })
    await markedWord.focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(() => window.lastPronunciation), '밥을')
    const glossaryLabels = new Set((await page.locator('.intro-grammar-label').allTextContents()).map(label => label.toLowerCase()))
    assert.deepEqual([...glossaryLabels].sort(), [
      'adjective', 'adverbs', 'batchim', 'coda', 'determiners', 'modifiers', 'nominals',
      'noun', 'object', 'particles', 'predicate', 'pronoun', 'subject', 'topic', 'verb',
      ...nounExamples.map(([label]) => label.toLowerCase()),
      ...Object.values(subtypesByTab).flat().map(label => label.toLowerCase()),
    ].sort())

    await page.setViewportSize({ width: 1280, height: 860 })
    const topic = fullSentence.getByRole('button', { name: 'Topic', exact: true })
    const explanation = page.getByRole('complementary', { name: 'Grammar explanation' })
    await topic.click()
    await explanation.getByRole('heading', { name: 'Topic', exact: true }).waitFor()
    const examples = explanation.getByRole('list', { name: 'Examples' })
    assert.deepEqual(await examples.locator('li > strong [lang="ko"]').allTextContents(), [
      '저는 집에서 먹어요.', '오늘은 제가 요리해요.', '저는 커피가 좋아요.',
    ])
    await examples.getByText(/because I’m talking about myself/).waitFor()
    assert.deepEqual(await examples.getByRole('listitem').first().locator('.intro-word-glosses > span').allTextContents(), [
      '저는 as for me', '집에서 at home', '먹어요 eat',
    ])
    assert.deepEqual(await examples.locator('li > small em').allTextContents(), [
      'I eat at home.', 'Today I’m the one cooking.', 'I like coffee.',
    ])
    assert.equal(await topic.getAttribute('aria-expanded'), 'true')
    const articleBounds = await sentenceExamples.boundingBox()
    const panelBounds = await explanation.boundingBox()
    assert.ok(panelBounds.x >= articleBounds.x + articleBounds.width)

    await fullSentence.getByRole('button', { name: 'Predicate', exact: true }).click()
    await explanation.getByRole('heading', { name: 'Predicate', exact: true }).waitFor()
    assert.equal(await examples.getByRole('listitem').count(), 3)
    assert.equal(await topic.getAttribute('aria-expanded'), 'false')

    await page.setViewportSize({ width: 320, height: 760 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.equal(await explanation.evaluate(element => getComputedStyle(element).position), 'fixed')
    await explanation.getByRole('button', { name: 'Close explanation' }).click()
    await explanation.waitFor({ state: 'hidden' })
    const nominal = nominals.locator('.intro-panel').getByRole('button', { name: 'nominals', exact: true })
    await nominal.click()
    await explanation.getByText(/something that works like one/).waitFor()
    await page.keyboard.press('Escape')
    await explanation.waitFor({ state: 'hidden' })
    assert.equal(await nominal.evaluate(button => document.activeElement === button), true)
    await page.reload()
    await heading(page, 'An intro to Korean')
    await page.getByRole('link', { name: 'Go to practice' }).click()
    await heading(page, 'Vocabulary Recall')
    if (process.env.KOREAN_QA_SCREENSHOTS) await page.screenshot({ path: join(process.env.KOREAN_QA_SCREENSHOTS, 'korean-mobile.png'), fullPage: true })
    await page.close()
  })

  it('fits compact vocabulary and practice controls on a 320 px phone', async () => {
    const page = await browser.newPage()
    await page.setViewportSize({ width: 320, height: 760 })
    await page.goto(projectPage + '#library')
    await heading(page, 'Vocabulary Library')
    await select(page, 'Category', 'nouns')
    const nouns = page.getByRole('table', { name: 'Nouns vocabulary' })
    await nouns.getByRole('rowheader', { name: '사람', exact: true }).waitFor()
    assert.equal(await nouns.locator('th[scope=row]').count(), 10)
    assert.equal(await page.getByRole('button', { name: /edit|new list|add entry|import list/i }).count(), 0)
    await page.getByRole('searchbox', { name: 'Search' }).fill('friend')
    assert.equal(await nouns.locator('th[scope=row]').count(), 1)
    assert.equal(await nouns.locator('tbody').getAttribute('aria-label'), 'People & relationships')
    await select(page, 'Category', 'conjugations')
    await page.getByRole('table', { name: 'Conjugations vocabulary' }).getByText('먹다 → 먹어요').waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Vocabulary must fit the phone viewport")

    await page.getByRole('link', { name: 'Grammar Trainer', exact: true }).click()
    await page.getByRole('button', { name: 'Sentence Writing' }).click()
    await page.getByText('Use a polite ending. You can leave out an obvious subject.').waitFor()
    assert.equal(await page.getByLabel('Difficulty', { exact: true }).count(), 0)
    const input = page.getByRole('textbox', { name: 'Your answer' })
    await input.waitFor()
    assert.equal(await input.evaluate(element => getComputedStyle(element).fontSize), '16px')
    const submitHeight = (await page.getByRole('button', { name: 'Check answer' }).boundingBox()).height
    assert.ok(submitHeight >= 44, `Expected a 44 px submit target, got ${submitHeight} px`)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Writing practice must fit the phone viewport")
    await page.close()
  })

  it('shows final T notes on the Korean side of recall cards and in the library', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage)
    await heading(page, 'Vocabulary Recall')
    await select(page, 'Category', 'pronouns')
    const card = page.locator('.recall-face')
    const words = [
      { english: 'This thing', korean: '이것', pronunciation: '[이걷]', steps: 5 },
      { english: 'That thing', korean: '그것', pronunciation: '[그걷]', steps: 1 },
      { english: 'That thing over there', korean: '저것', pronunciation: '[저걷]', steps: 1 },
      { english: 'What', korean: '무엇', pronunciation: '[무얻]', steps: 2 },
    ]
    const next = page.getByRole('button', { name: 'Next', exact: true })
    for (const { english, korean, pronunciation, steps } of words) {
      for (let index = 0; index < steps; index++) await next.click()
      await card.getByText(english, { exact: true }).waitFor()
      assert.equal(await card.getByText(/unreleased T/).count(), 0)
      await page.getByRole('button', { name: 'Flip card' }).click()
      await card.getByText(korean, { exact: true }).waitFor()
      await card.getByText(/unreleased T/).waitFor()
      await card.getByText(pronunciation, { exact: true }).waitFor()
      await page.getByRole('button', { name: 'Show prompt' }).click()
      await card.getByText(/unreleased T/).waitFor({ state: 'hidden' })
    }

    await page.getByRole('link', { name: 'Vocabulary Library', exact: true }).click()
    await heading(page, 'Vocabulary Library')
    await select(page, 'Category', 'pronouns')
    const table = page.getByRole('table', { name: 'Pronouns vocabulary' })
    for (const { english, korean, pronunciation } of words) {
      await page.getByRole('searchbox', { name: 'Search' }).fill(korean)
      await table.getByRole('rowheader').getByText(/unreleased T/).waitFor()
      await table.getByRole('rowheader').getByText(pronunciation, { exact: true }).waitFor()
      assert.equal(await table.getByRole('cell', { name: english, exact: true }).textContent(), english)
    }
    await page.close()
  })

  it('switches recall from Korean to English and keeps typing progress independent', async () => {
    const page = await browser.newPage()
    await page.setViewportSize({ width: 320, height: 760 })
    await page.goto(projectPage)
    await heading(page, 'Vocabulary Recall')
    await select(page, 'Category', 'nouns')
    const direction = page.getByRole('group', { name: 'Recall direction' })
    assert.equal(await direction.getByRole('button', { name: 'Image → Korean' }).count(), 0)
    const reading = direction.getByRole('button', { name: 'Korean → English', exact: true })
    const writing = direction.getByRole('button', { name: 'English → Korean', exact: true })
    const card = page.locator('.recall-face')
    assert.equal(await page.getByRole('heading', { name: 'Deck progress' }).count(), 0)
    const info = page.getByRole('button', { name: 'How to practice' })
    assert.equal(await info.getAttribute('aria-expanded'), 'false')
    await info.click()
    await page.getByText('Recall the Korean word, then flip to check.').waitFor()
    await info.click()
    await card.getByText('Person', { exact: true }).waitFor()
    await reading.click()
    assert.equal(await reading.getAttribute('aria-pressed'), 'true')
    await card.getByText('사람', { exact: true }).waitFor()
    assert.equal(await card.getByText('Person', { exact: true }).count(), 0)
    await page.getByRole('button', { name: 'Flip card' }).click()
    await card.getByText('Person', { exact: true }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

    await page.getByRole('button', { name: 'Typing Practice' }).click()
    await card.getByText('사람', { exact: true }).waitFor()
    const input = page.getByRole('textbox', { name: 'Your answer' })
    assert.equal(await input.getAttribute('lang'), 'en')
    await input.fill('wrong answer')
    await input.press('Enter')
    await page.locator('[data-grade="wrong"] .retry').waitFor()
    await input.fill('person')
    await input.press('Enter')
    await page.getByText('Correction complete.', { exact: true }).waitFor()
    await page.locator('[data-grade="correct"]').waitFor()

    await writing.click()
    await card.getByText('Person', { exact: true }).waitFor()
    assert.equal(await input.getAttribute('lang'), 'ko')
    await page.reload()
    await reading.click()
    await page.close()
  })

  it('generates editable Korean paragraphs and opens the result for reading', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage + '#reading')
    const generate = page.getByRole('button', { name: 'Generate', exact: true })
    const text = page.getByLabel('Korean text')
    await generate.click()
    const first = await text.inputValue()
    assert.match(first, /[가-힣]/u)
    await generate.click()
    const second = await text.inputValue()
    assert.notEqual(second, first)
    await page.getByRole('button', { name: 'Start reading' }).click()
    assert.equal(await page.getByLabel('Your sentence translation').count(), 4)
    await page.getByRole('button', { name: 'Edit passage' }).click()
    assert.equal(await text.inputValue(), second)
    await page.close()
  })

  it('reveals reviewed glosses and plays both a word and a sentence', async () => {
    const page = await browser.newPage()
    await page.route('https://translate.googleapis.com/**', route => route.abort())
    await page.addInitScript(() => {
      window.playedReadingClips = []
      const originalPlay = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        this.addEventListener('playing', () => {
          window.playedReadingClips.push({ src: this.currentSrc, duration: this.duration })
        }, { once: true })
        return originalPlay.call(this)
      }
    })
    await page.goto(projectPage + '#reading')
    await page.getByLabel('Korean text').fill('밥을 먹고 물을 마셔요.')
    await page.getByRole('button', { name: 'Start reading' }).click()
    assert.equal(await page.locator('.reading-formation').count(), 0)
    await page.getByRole('button', { name: '물을', exact: true }).click()
    await page.waitForFunction(() => window.playedReadingClips.length === 1)
    await page.getByRole('button', { name: 'Hear sentence 1' }).click()
    await page.waitForFunction(() => window.playedReadingClips.length === 2)
    const clips = await page.evaluate(() => window.playedReadingClips)
    for (const [index, korean] of ['물을', '밥을 먹고 물을 마셔요.'].entries()) {
      const key = Array.from(korean, char => char.codePointAt(0).toString(16)).join('-')
      assert.ok(clips[index].src.endsWith('/ko-f1-' + key + '.mp3'))
      assert.ok(clips[index].duration > 0)
    }
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click()
    assert.deepEqual(await page.locator('.reading-gloss').allTextContents(), ['a meal', 'eat and', 'water', 'drink'])
    await page.getByText('물 + 을 → 물을', { exact: true }).waitFor()
    await page.getByText('마시 + 어요 → 마셔요', { exact: true }).waitFor()
    await page.getByText('I eat my meal and drink water.', { exact: true }).waitFor()
    await page.close()
  })

  it('toggles meanings and breakdowns individually or across the passage', async () => {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 } })
    const requests = []
    await page.route('https://translate.googleapis.com/**', async route => {
      const word = new URL(route.request().url()).searchParams.get('q')
      requests.push(word)
      await route.fulfill({ json: [[[{ '토끼가': 'rabbit', '와요.': 'comes', '토끼가 와요.': 'A rabbit comes.' }[word]]]] })
    })
    await page.goto(projectPage + '#reading')
    await page.getByLabel('Korean text').fill('밥을 먹고 물을 마셔요.\n토끼가 와요.\n토끼가 와요.')
    await page.getByRole('button', { name: 'Start reading' }).click()
    const lines = page.locator('.reading-sentence')
    const first = lines.nth(0)
    const second = lines.nth(1)
    const third = lines.nth(2)
    await first.getByRole('button', { name: 'Show meaning of 밥을' }).click()
    assert.equal(await first.locator('.reading-gloss').innerText(), 'a meal')
    await first.getByText('밥 + 을 → 밥을', { exact: true }).waitFor()
    assert.equal(await first.locator('.reading-formation').count(), 1)
    assert.deepEqual(requests, [])
    await second.getByRole('button', { name: 'Show meaning of 토끼가' }).click()
    await second.getByText('rabbit', { exact: true }).waitFor()
    await second.getByText('토끼 + 가 → 토끼가', { exact: true }).waitFor()
    assert.equal(await third.locator('.reading-gloss').count(), 0)
    await second.getByRole('button', { name: 'Hide meaning of 토끼가' }).click()
    await third.getByRole('button', { name: 'Show meaning of 토끼가' }).click()
    assert.deepEqual(requests, ['토끼가'])
    assert.equal(await second.locator('.reading-gloss').count(), 0)
    assert.equal(await page.locator('.reading-translation').count(), 0)
    const layout = await second.boundingBox()
    const next = await third.boundingBox()
    assert.ok(Math.abs(next.y - layout.y - layout.height) < 1)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click()
    await page.locator('.reading-translation').last().waitFor()
    await second.getByRole('button', { name: 'Hide meaning of 토끼가' }).click()
    await second.locator('.reading-gloss').filter({ hasText: /^comes$/ }).waitFor()
    assert.deepEqual(await second.locator('.reading-gloss').allTextContents(), ['comes'])
    assert.equal(await third.locator('.reading-gloss').count(), 2)
    assert.equal(await second.locator('.reading-formation').count(), 1)
    const guess = first.getByRole('textbox', { name: '밥을 meaning' })
    await guess.fill('rice')
    await page.getByRole('button', { name: 'Hide all', exact: true }).click()
    assert.equal(await page.locator('.reading-gloss, .reading-formation, .reading-translation').count(), 0)
    assert.equal(await guess.inputValue(), 'rice')
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click()
    assert.equal(await page.locator('.reading-formation').count(), 8)
    assert.equal(requests.filter(word => word === '토끼가').length, 1)
    await page.close()
  })

  it('analyzes unfamiliar pasted words and falls back to Korean speech when online audio fails', async () => {
    const page = await browser.newPage()
    await page.route('https://translate.google.com/translate_tts**', route => route.abort())
    await page.route('https://translate.googleapis.com/**', route => route.abort())
    await page.addInitScript(() => {
      Object.defineProperty(window, 'Translator', { value: {
        availability: async () => 'downloadable',
        create: async () => ({
          translate: async text => ({ '토끼가 뛰어요.': 'The rabbit runs.', '토끼가': 'rabbit', '뛰어요.': 'runs' })[text],
          destroy() {},
        }),
      } })
      Object.defineProperty(window, 'speechSynthesis', { value: {
        getVoices: () => [{ name: 'Yuna', lang: 'ko-KR' }], cancel() {},
        speak(utterance) { window.readingSpeech = [utterance.text, utterance.voice.lang] },
      } })
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    })
    await page.goto(projectPage + '#reading')
    await page.getByLabel('Korean text').fill('토끼가 뛰어요.')
    await page.getByRole('button', { name: 'Start reading' }).click()
    await page.getByRole('button', { name: '토끼가', exact: true }).click()
    await page.waitForFunction(() => window.readingSpeech?.[0] === '토끼가')
    await page.getByRole('button', { name: 'Hear sentence 1' }).click()
    await page.waitForFunction(() => window.readingSpeech?.[0] === '토끼가 뛰어요.')
    assert.equal(await page.evaluate(() => window.readingSpeech[1]), 'ko-KR')
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click()
    await page.getByText('토끼 + 가 → 토끼가', { exact: true }).waitFor()
    await page.getByText('뛰 + 어요 → 뛰어요', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Retry translations' }).waitFor()
    await page.getByRole('button', { name: /Use device translation/ }).click()
    await page.getByText('The rabbit runs.', { exact: true }).waitFor()
    assert.deepEqual(await page.locator('.reading-gloss').allTextContents(), ['rabbit', 'runs'])
    await page.close()
  })

  it('opens a themed library list as flashcards', async () => {
    const page = await browser.newPage()
    await mockKoreanAudio(page)
    await page.goto(projectPage + '#library')
    await select(page, 'Category', 'topics-ordering')
    await page.getByRole('rowheader', { name: '커피 주세요', exact: true }).waitFor()
    await page.getByRole('link', { name: 'Practice this list' }).click()
    await page.getByRole('button', { name: 'Flip card' }).click()
    const word = page.locator('.recall-face').getByRole('button', { name: '카페', exact: true })
    await word.click()
    assert.equal(await page.evaluate(() => window.lastPronunciation), '카페')
    assert.equal(await word.isVisible(), true)
    await page.close()
  })

  it('keeps particle and ending practice strictly inside their independent focus', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage + '#grammar')
    await select(page, 'Particle type', 'object')
    const cue = page.locator('.exercise-prompt .eyebrow')
    await page.locator('.exercise-prompt').getByText('Object marker', { exact: true }).waitFor()
    const hints = page.locator('.exercise-panel').getByRole('button', { name: 'Hints', exact: true })
    const dialog = page.getByRole('dialog', { name: 'Grammar list' })
    await hints.click()
    assert.equal(await dialog.getByRole('tab', { name: 'Particles', exact: true }).getAttribute('aria-selected'), 'true')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Conjugation Practice' }).click()
    await select(page, 'Conjugation type', 'past')
    await hints.click()
    assert.equal(await dialog.getByRole('tab', { name: 'Conjugations', exact: true }).getAttribute('aria-selected'), 'true')
    await page.keyboard.press('Escape')
    for (let i = 0; i < 5; i++) {
      assert.equal(await cue.textContent(), 'Past polite')
      assert.equal(await page.locator('.exercise-prompt em').isVisible(), true)
      assert.equal(await page.getByRole('textbox', { name: 'Your answer' }).count(), 0)
      await page.getByRole('button', { name: 'Flip card', exact: true }).click()
      await page.getByRole('button', { name: 'Show front' }).waitFor()
      await page.getByRole('button', { name: 'Next', exact: true }).click()
    }
    await page.reload()
    await page.locator('.exercise-prompt').getByText('Object marker', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Conjugation Practice' }).click()
    assert.equal(await page.getByLabel('Conjugation type').inputValue(), 'past')
    await select(page, 'Conjugation type', 'present')
    await page.getByRole('button', { name: 'Particle Practice', exact: true }).click()
    await select(page, 'Particle type', 'topic')
    await page.close()
  })

  it('times a passage and scores through the selected word', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage + '#reading')
    await page.getByLabel('Korean text').fill('물 물!\n차 · 물 커피')
    await page.getByRole('button', { name: 'Start reading' }).click()
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
    const button = name => page.getByRole('button', { name, exact: true })
    const timer = page.getByRole('timer')
    await button('Start').click()
    await page.clock.fastForward(4000)
    assert.equal(await timer.innerText(), '0:04.0')
    await button('Stop').click()
    await page.clock.fastForward(1000)
    assert.equal(await timer.innerText(), '0:04.0')
    await button('Mark last word').click()
    await button('물').last().click()
    await page.getByText('60 WPM', { exact: true }).waitFor()
    await page.getByText(/between the Grade 1 average/).waitFor()
    await page.getByText('How to interpret this pace').click()
    await page.getByRole('link', { name: 'National Korean language curriculum' }).waitFor()
    await button('Change last word').click()
    await button('물!').click()
    await page.getByText('30 WPM', { exact: true }).waitFor()
    await page.getByText(/below the Grade 1 average/).waitFor()
    await button('Restart').click()
    assert.equal(await timer.innerText(), '0:00.0')
    assert.equal(await page.locator('[data-endpoint]').count(), 0)
    await button('Stop').waitFor()
    await page.close()
  })

  it('reveals pasted reading translations with every guess left blank', async () => {
    const page = await browser.newPage()
    const translations = new Map([['물이 있어요.', 'There is water.'], ['물이', 'water'], ['있어요.', 'exists'], ['가요!', 'Go!']])
    await page.route('https://translate.googleapis.com/**', route => {
      const text = new URL(route.request().url()).searchParams.get('q')
      return route.fulfill({ json: [[[translations.get(text), text]]] })
    })
    await page.goto(projectPage)
    await page.getByRole('link', { name: 'Reading Trainer' }).click()
    await page.getByLabel('Korean text').fill('물이 있어요.\n가요!')
    await page.getByRole('button', { name: 'Start reading' }).click()
    const guesses = page.getByRole('textbox', { name: 'Your sentence translation' })
    assert.equal(await guesses.count(), 2)
    assert.equal(await guesses.first().evaluate(el => el.required), false)
    assert.equal(await page.locator('.reading-word input').count(), 3)
    assert.equal(await page.getByRole('button', { name: /Hear sentence/ }).count(), 2)
    assert.equal(await page.getByText('There is water.').count(), 0)
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click()
    await page.locator('.reading-translation').last().waitFor()
    await page.getByText('Go!', { exact: true }).first().waitFor()
    assert.deepEqual(await page.locator('.reading-gloss').allTextContents(), ['water', 'exists', 'Go!'])
    assert.deepEqual(await page.locator('.reading-translation em').allTextContents(), ['There is water.', 'Go!'])
    await page.close()
  })

  it('decodes each Korean word and reviews the complete translation', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 740 } })
    await page.goto(projectPage + '#grammar')
    await page.getByRole('button', { name: 'Sentence Decoding', exact: true }).click()
    const check = page.getByRole('button', { name: 'Check meanings' })
    assert.ok(await check.isDisabled())
    const words = page.locator('.decode-words input')
    assert.ok(await words.count() >= 2)
    for (const word of await words.all()) await word.fill('my gloss')
    await page.getByLabel('Whole sentence meaning').fill('my translation')
    await check.click()
    assert.equal(await page.locator('.decode-words em').count(), await words.count())
    await page.getByRole('button', { name: 'Got it · Next' }).click()
    await check.waitFor()
    assert.equal(await words.first().inputValue(), '')
    await page.close()
  })

  it('opens either grammar reference while decoding a passage without submitting the guesses', async () => {
    const page = await browser.newPage({ viewport: { width: 375, height: 760 } })
    await mockKoreanAudio(page)
    await page.goto(projectPage + '#reading')
    await page.getByLabel('Korean text').fill('밥을 먹고 물을 마셔요.')
    await page.getByRole('button', { name: 'Start reading' }).click()
    const guess = page.getByLabel('물을 meaning')
    await guess.fill('water')
    const popup = page.getByRole('dialog', { name: 'Grammar list' })
    for (const [button, tab, other] of [
      ['Particle Notes', 'Particles', 'Conjugations'],
      ['Conjugation Notes', 'Conjugations', 'Particles'],
    ]) {
      await page.getByRole('button', { name: button }).click()
      await popup.getByRole('tab', { name: tab, selected: true }).waitFor()
      const word = popup.locator('.grammar-equation .spoken-word').first()
      await word.click()
      assert.equal(await page.evaluate(() => window.lastPronunciation), await word.innerText())
      assert.equal(await popup.locator('.grammar-detail').count(), 0)
      await popup.locator('.grammar-disclosure').first().click()
      assert.equal(await popup.locator('.grammar-detail li').count(), 5)
      await popup.getByRole('tab', { name: other }).click()
      await popup.getByRole('button', { name: 'Close list' }).click()
      await popup.waitFor({ state: 'hidden' })
      assert.equal(await guess.inputValue(), 'water')
      assert.equal(await page.getByRole('button', { name: 'Reveal all', exact: true }).isEnabled(), true)
      assert.equal(await page.locator('.reading-gloss').count(), 0)
    }
    await page.getByRole('button', { name: 'Reveal all', exact: true }).click()
    await page.getByRole('button', { name: 'Conjugation Notes' }).click()
    await popup.getByRole('tab', { name: 'Conjugations', selected: true }).waitFor()
    await page.keyboard.press('Escape')
    await popup.waitFor({ state: 'hidden' })
    await page.getByText('I eat my meal and drink water.', { exact: true }).waitFor()
    await page.close()
  })

  it('opens the full grammar list from a recall card in either mode', async () => {
    const page = await browser.newPage()
    await page.setViewportSize({ width: 320, height: 760 })
    await page.goto(projectPage + '#recall')
    for (const [mode, category, label, count] of [
      ['Mental Recall', 'particles', 'Particles', 27],
      ['Typing Practice', 'conjugations', 'Conjugations', 26],
    ]) {
      await page.getByRole('button', { name: mode, exact: true }).click()
      await select(page, 'Category', category)
      const trigger = page.locator('.recall-panel').getByRole('button', { name: 'Hints', exact: true })
      await trigger.click()
      const popup = page.getByRole('dialog', { name: 'Grammar list' })
      assert.equal(await popup.getByRole('tab', { name: label }).getAttribute('aria-selected'), 'true')
      const selectedFill = () => popup.getByRole('tab', { selected: true }).evaluate(el => getComputedStyle(el).backgroundColor)
      const fill = await selectedFill()
      assert.notEqual(fill, await popup.getByRole('tab', { selected: false }).evaluate(el => getComputedStyle(el).backgroundColor))
      const glosses = popup.locator('tbody tr:first-child .grammar-gloss small')
      assert.deepEqual(await glosses.allTextContents(), category === 'particles'
        ? ['Home', 'as for', 'as for home'] : ['Eat', 'Present polite', 'Eat (polite)'])
      assert.equal(await popup.locator('tbody tr').count(), count)
      const rows = popup.locator('.grammar-disclosure')
      for (const row of await rows.all()) {
        await row.click()
        assert.equal(await popup.locator('.grammar-detail li').count(), 5)
        assert.equal(await popup.locator('.grammar-detail li small').count(), 15)
        await row.click()
      }
      await popup.getByRole('tab', { name: label === 'Particles' ? 'Conjugations' : 'Particles' }).click()
      assert.equal(await selectedFill(), fill)
      assert.equal(await popup.locator('tbody tr').count(), 53 - count)
      await page.keyboard.press('Escape')
      await popup.waitFor({ state: 'hidden' })
    }
    await page.close()
  })

  it('saves a memory scene and recalls it at the same palace stop', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage)
    await page.getByRole('button', { name: 'Mind Palace', exact: true }).click()
    const palace = page.locator('.palace')
    const stop = await palace.locator('h2').innerText()
    const word = await palace.locator('[lang="ko"]').innerText()
    await palace.getByLabel('My memory scene').fill('A giant balloon opens the gate.')
    await palace.getByRole('button', { name: 'Save scene' }).click()
    await palace.getByRole('button', { name: 'Scene saved' }).waitFor()
    await page.reload()
    await page.getByRole('button', { name: 'Mind Palace', exact: true }).click()
    await palace.getByRole('button', { name: 'Walk the route' }).click()
    assert.equal(await palace.locator('[lang="ko"]').count(), 0)
    assert.equal(await palace.locator('h2').innerText(), stop)
    await palace.getByRole('button', { name: 'Show my scene' }).click()
    await palace.getByText('A giant balloon opens the gate.').waitFor()
    await palace.getByRole('button', { name: 'Reveal word' }).click()
    assert.equal(await palace.locator('[lang="ko"]').innerText(), word)
    await palace.getByRole('button', { name: 'Next stop' }).click()
    assert.notEqual(await palace.locator('h2').innerText(), stop)
    await page.close()
  })

  it('shows the selected map word list beneath the selector and remembers its walking route', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage)
    const tab = page.getByRole('button', { name: 'Mind Palace', exact: true })
    await tab.click()
    const selector = page.getByLabel('Choose a palace')
    assert.equal(await page.getByLabel('Category', { exact: true }).count(), 0)
    assert.deepEqual(await selector.locator('optgroup[label="Classic palaces"] option').allTextContents(), ['Home', 'Park', 'Café', 'School', 'Train Station'])
    await selector.selectOption('ordering')
    await heading(page, 'Suggest a place for coffee.')
    const words = page.locator('.palace').filter({ has: selector }).locator('details')
    assert.equal(await page.getByRole('button', { name: /create palace/i }).count(), 0)
    await page.getByRole('button', { name: 'Walk the route' }).click()
    await page.getByRole('button', { name: 'Next stop' }).click()
    const stop = await page.locator('.palace h2').innerText()
    await words.locator('summary').click()
    await words.getByText('커피 주세요', { exact: true }).waitFor()
    const ordering = words.getByRole('table', { name: 'Ordering food or coffee' })
    const shopping = words.getByRole('table', { name: 'Purchasing something' })
    assert.equal(await ordering.getByRole('row').count(), 7)
    assert.equal(await shopping.getByRole('row').count(), 10)
    await page.setViewportSize({ width: 360, height: 800 })
    const wordAudio = page.waitForResponse(response => response.url().endsWith('/ko-f1-bb3c-20-c8fc-c138-c694.mp3'))
    await ordering.getByRole('button', { name: '물 주세요 · Play full entry', exact: true }).click()
    assert.equal((await wordAudio).ok(), true)
    assert.equal(await words.evaluate(el => el.open), true)
    const term = await ordering.getByRole('rowheader').filter({ has: page.getByRole('button', { name: '물 주세요 · Play full entry', exact: true }) }).boundingBox()
    const meaning = await ordering.getByRole('cell', { name: 'water, please', exact: true }).boundingBox()
    assert.ok(term && meaning && term.x < meaning.x && Math.abs(term.y - meaning.y) < 1)
    assert.ok(meaning.x + meaning.width <= 360)
    assert.deepEqual(await words.locator('[lang="ko"]').allTextContents(),
      ['카페', '카페에서', '여기요', '주세요', '물 주세요', '커피', '커피 주세요',
       '이거', '이거는', '얼마예요?', '원', '비싸요', '싸요', '지갑', '돈', '사요', '색'])
    await words.locator('summary').click()
    assert.equal(await page.locator('.palace h2').innerText(), stop)
    await page.getByRole('button', { name: 'Reveal word' }).waitFor()
    await selector.selectOption('goodbyes')
    await heading(page, 'You stay behind. Say goodbye to the guest walking away.')
    await words.locator('summary').click()
    await words.getByText('안녕히 가세요', { exact: true }).waitFor()
    assert.equal(await words.getByText('커피', { exact: true }).count(), 0)
    await selector.selectOption('station')
    await heading(page, 'Station entrance')
    await page.locator('.palace').getByText('역', { exact: true }).waitFor()
    await selector.selectOption('park')
    await heading(page, 'Iron gate')
    await selector.selectOption('home')
    await heading(page, 'Front gate')
    const id = 'home'
    const scene = page.getByLabel('My memory scene')
    await scene.fill('A blue gate swings open.')
    await page.getByRole('button', { name: 'Save scene' }).click()
    await page.getByRole('button', { name: 'Scene saved' }).waitFor()
    await page.reload()
    await tab.click()
    assert.equal(await selector.inputValue(), id)
    await selector.selectOption('park')
    await heading(page, 'Iron gate')
    assert.equal(await scene.inputValue(), '')
    await selector.selectOption(id)
    await heading(page, 'Front gate')
    assert.equal(await scene.inputValue(), 'A blue gate swings open.')
    await page.getByRole('button', { name: 'Next stop' }).click()
    await heading(page, 'Doorbell')
    await page.close()
  })

  it('plays Korean audio before revealing or checking the English meaning', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage)
    await select(page, 'Category', 'nouns')
    const sound = page.getByRole('button', { name: 'Korean Sound → English' })
    const clip = page.waitForResponse(response => response.url().endsWith('/ko-f1-c0ac-b78c.mp3'))
    await sound.click()
    assert.equal((await clip).ok(), true)
    const face = page.locator('.recall-face')
    assert.equal(await face.locator('[lang="ko"]').count(), 0)
    await page.getByRole('button', { name: 'Flip card' }).click()
    await face.getByText('Person', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Typing Practice' }).click()
    assert.equal(await face.locator('[lang="ko"]').count(), 0)
    const input = page.getByLabel('Your answer')
    await input.fill('person')
    await input.press('Enter')
    await page.getByText('Correct.', { exact: true }).waitFor()
    await page.close()
  })

  it('keeps deck choices independent across active generation and tab reload', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage)
    await heading(page, 'Vocabulary Recall')
    await select(page, 'Category', 'nouns')
    if (process.env.KOREAN_QA_SCREENSHOTS) await page.screenshot({ path: join(process.env.KOREAN_QA_SCREENSHOTS, 'korean-desktop.png'), fullPage: true })
    await page.getByRole('button', { name: 'Flip card' }).click()
    await page.getByText('사람', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Typing Practice' }).click()
    await page.getByLabel('Your answer').fill('사람')
    await page.getByLabel('Your answer').press('Enter')
    await page.getByText('Correct.', { exact: true }).waitFor()

    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await heading(page, 'Study settings')
    await select(page, 'Verbs', 'verbs-2')
    await select(page, 'Adjectives', 'adjectives-3')
    await select(page, 'Nouns', 'nouns-2')
    await page.reload()
    assert.equal(await page.getByLabel('Nouns', { exact: true }).inputValue(), 'nouns-2')
    assert.equal(await page.getByLabel('Verbs', { exact: true }).inputValue(), 'verbs-2')
    assert.equal(await page.getByLabel('Adjectives', { exact: true }).inputValue(), 'adjectives-3')
    assert.equal(await page.getByLabel('Pronouns', { exact: true }).inputValue(), 'pronouns-1')

    await page.getByRole('link', { name: 'Tool', exact: true }).click()
    await page.getByRole('link', { name: 'Vocabulary Library', exact: true }).click()
    await heading(page, 'Vocabulary Library')
    await select(page, 'Category', 'nouns')
    await page.getByRole('rowheader', { name: '밥', exact: true }).waitFor()
    await select(page, 'Category', 'verbs')
    await page.getByRole('rowheader', { name: '마시다', exact: true }).waitFor()
    await page.getByRole('link', { name: 'Practice this list' }).click()
    await heading(page, 'Vocabulary Recall')
    await page.getByText('To drink', { exact: true }).waitFor()

    await page.getByRole('link', { name: 'Grammar Trainer', exact: true }).click()
    const cardTotal = async () => Number((await page.locator('.exercise-panel .card-meta').innerText()).match(/Card 1 of (\d+)/)[1])
    await select(page, 'Particle type', 'subject')
    assert.ok(await cardTotal() > 100, 'Include vocabulary from all decks and scene maps')
    assert.equal(await page.getByLabel('Word category').count(), 0)
    assert.equal(await page.getByRole('heading', { name: 'Practice progress' }).count(), 0)
    await page.getByRole('button', { name: 'Conjugation Practice' }).click()
    await select(page, 'Conjugation type', 'present')
    assert.ok(await cardTotal() > 60, 'Include verbs and adjectives beyond the selected recall decks')

    assert.equal(await page.getByRole('button', { name: 'Sentence Assembly' }).count(), 0)
    await page.getByRole('button', { name: 'Sentence Writing' }).click()
    await page.getByLabel('Your answer').fill('안녕하세요')
    await page.getByRole('button', { name: 'Check answer' }).click()
    await page.getByRole('button', { name: 'My answer works' }).waitFor()

    // Close and reopen the tab while retaining the persistent browser profile.
    await page.close()
    const reopened = await browser.newPage()
    await reopened.goto(projectPage + '#settings')
    await heading(reopened, 'Study settings')
    assert.equal(await reopened.getByLabel('Verbs', { exact: true }).inputValue(), 'verbs-2')
    const downloadEvent = reopened.waitForEvent('download')
    await reopened.getByRole('button', { name: 'Export backup' }).click()
    const download = await downloadEvent
    const backup = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(backup.state.recall['nouns-1'].entries.person.history.at(-1).outcome, 'clean')

    await select(reopened, 'Nouns', 'nouns-3')
    reopened.once('dialog', dialog => void dialog.accept())
    await reopened.locator('input[type=file]').setInputFiles({
      name: 'study-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
    })
    await reopened.getByText('Changes saved.', { exact: true }).waitFor()
    assert.equal(await reopened.getByLabel('Nouns', { exact: true }).inputValue(), 'nouns-2')
    await select(reopened, 'Nouns', 'nouns-1')
    await reopened.getByRole('link', { name: 'Tool', exact: true }).click()
    await reopened.getByRole('button', { name: 'Typing Practice' }).click()
    await reopened.close()
  })

  it('keeps the Hangul reference lessons without a pronunciation practice tab', async () => {
    const page = await browser.newPage()
    await page.goto(projectPage)
    assert.equal(await page.getByRole('link', { name: 'Pronouncing Hangul', exact: true }).count(), 0)
    await page.getByRole('link', { name: 'Intro', exact: true }).click()
    const hangul = page.locator('#hangul')
    await hangul.locator('summary').click()
    assert.deepEqual(await hangul.getByRole('tab').allTextContents(), ['Korean Alphabet (Hangul)', 'Hangul Syllables'])
    await page.close()
  })

  it('plays a bundled alphabet chart clip from the old pronunciation bookmark', async () => {
    const page = await browser.newPage()
    await page.addInitScript(() => {
      Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] })
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        this.addEventListener('playing', () => { window.playedClip = this.currentSrc }, { once: true })
        return play.call(this)
      }
    })
    await page.goto(projectPage + '#pronunciation')
    await page.getByRole('button', { name: 'Play ㄱ, g / k', exact: true }).click()
    await page.waitForFunction(() => window.playedClip?.endsWith('/ko-f1-adf8.mp3'))
    await page.close()
  })

  it('opens each video list from navigation and supports the old listening bookmark', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 740 } })
    await page.goto(projectPage + '#listening')
    await heading(page, 'Comprehensible Input Resources')
    for (const title of ['Conversational Resources', 'Comprehensible Input Resources']) {
      await page.getByRole('link', { name: title, exact: true }).click()
      await heading(page, title)
      const videos = page.locator('main ul a')
      assert.equal(await videos.count(), 3)
      for (const video of await videos.all()) assert.match(await video.getAttribute('href'), /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/u)
      await page.reload()
      await heading(page, title)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    }
    await page.close()
  })

  it('uses all active lists and reads Korean for meaning across practice modes', async () => {
    const page = await browser.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(projectPage + '#settings')
    await heading(page, 'Study settings')
    await select(page, 'Nouns', 'nouns-all')
    await page.getByRole('link', { name: 'Tool', exact: true }).click()
    await page.getByRole('link', { name: 'Vocabulary Library', exact: true }).click()
    await select(page, 'Category', 'nouns')
    const entries = page.getByRole('table', { name: 'Nouns vocabulary' })
    await entries.getByRole('rowheader', { name: '사람', exact: true }).waitFor()
    await entries.getByRole('rowheader', { name: '선생님', exact: true }).waitFor()
    assert.equal(await entries.locator('th[scope=row]').count(), 50)

    await page.getByRole('link', { name: 'Grammar Trainer', exact: true }).click()
    assert.equal(await page.getByRole('main').getByText('Active vocabulary', { exact: true }).count(), 0)
    await page.getByRole('button', { name: 'Sentence Writing', exact: true }).click()
    await page.getByRole('group', { name: 'Practice direction' }).getByRole('button', { name: 'Korean → English', exact: true }).click()
    await page.locator('.exercise-prompt h2 [lang="ko"]').waitFor()
    assert.equal(await page.getByRole('textbox', { name: 'English meaning' }).getAttribute('lang'), 'en')
    await page.getByRole('button', { name: 'Reveal meaning' }).click()
    await page.locator('.model-answer strong').waitFor()
    await page.close()
  })
})
