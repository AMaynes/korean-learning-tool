/** Explain the generated Korean on a flip card and gloss the complete form in English. */
import { sceneActions } from '../data/grammarVocabulary'
import type { Rule } from '../data/grammar'
import type { Entry } from '../data/model'
import { batchim } from './korean'

const finalLetters = [...'·ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']

function finalSound(word: string) {
  const final = batchim(word)
  return final ? 'the final consonant ' + finalLetters[final] : 'a vowel'
}

/** Select the English case of a pronoun when a particle makes its role explicit. */
export function particleFeedback(word: Entry, rule: Rule, applied: string, result: string) {
  const pronouns: Record<string, [string, string, string]> = {
    나: ['I', 'me', 'my'], 저: ['I', 'me', 'my'], 너: ['you', 'you', 'your'],
    우리: ['we', 'us', 'our'], 저희: ['we', 'us', 'our'], 누구: ['who', 'whom', 'whose'],
  }
  const noun = word.english.split(' / ')[0].replace(/ \(.*\)$/u, '')
  const plain = ['한국', '서울'].includes(word.korean) ? noun : noun.toLowerCase()
  const determiner = word.tags?.includes('person') || word.tags?.includes('thing') || word.tags?.includes('place')
  const phrase = pronouns[word.korean]?.[1] ?? (['한국', '서울'].includes(word.korean) || /^this|^that|^some|^what|^where|^here|^there|^over there/u.test(plain) || !determiner ? plain : 'the ' + plain)
  const subject = pronouns[word.korean]?.[0] ?? phrase
  const translations: Record<string, string> = {
    topic: 'as for ' + phrase, subject: subject + ' (subject)', object: phrase + ' (object)',
    possession: pronouns[word.korean]?.[2] ?? phrase + '’s', also: phrase + ' too', only: 'only ' + phrase,
    destination: 'to / at ' + phrase, actionPlace: 'at / from ' + phrase, direction: 'toward / by means of ' + phrase,
    start: 'starting from ' + phrase, until: 'up to ' + phrase, recipient: 'to ' + phrase,
    colloquialRecipient: 'to / from ' + phrase, honorificRecipient: 'to ' + phrase + ' (respectful)',
    with: 'with ' + phrase, colloquialWith: 'with ' + phrase, writtenWith: 'with ' + phrase,
    comparison: 'than ' + phrase, like: 'like ' + phrase, each: 'each ' + plain,
    choice: phrase + ' or …', onlyNegative: 'nothing except ' + phrase, fromPerson: 'from ' + phrase,
    even: 'even ' + phrase, approx: 'around ' + phrase, honorificSubject: subject + ' (honored subject)',
    allInGroup: 'just among ' + phrase + ' and others in the same group',
  }
  let explanation = 'Attach ' + applied + ' directly. Its form stays the same after vowels and consonants.'
  if (result !== word.korean + applied) explanation = word.korean + ' contracts to ' + result.slice(0, -applied.length) + ' before the subject marker ' + applied + '.'
  else if (rule.korean.includes('/') || rule.korean.includes('(')) explanation = word.korean + ' ends in ' + finalSound(word.korean) + ', so use ' + applied + '.'
  return { meaning: translations[rule.id], explanation }
}

// Principal parts include the particle or preposition of multiword English verbs.
const actions: Record<string, [string, string, string]> = {
  ...Object.fromEntries(sceneActions.map(([word, base, past, ing]) => [word, [base, past, ing]])),
  하다: ['do','did','doing'], 있다: ['have','had','having'], 없다: ['lack','lacked','lacking'],
  가다: ['go','went','going'], 오다: ['come','came','coming'], 먹다: ['eat','ate','eating'],
  보다: ['see','saw','seeing'], 말하다: ['speak','spoke','speaking'], 알다: ['know','knew','knowing'],
  배우다: ['learn','learned','learning'], 마시다: ['drink','drank','drinking'], 읽다: ['read','read','reading'],
  쓰다: ['write','wrote','writing'], 자다: ['sleep','slept','sleeping'], 일하다: ['work','worked','working'],
  운동하다: ['exercise','exercised','exercising'], 걷다: ['walk','walked','walking'], 듣다: ['listen','listened','listening'],
  돕다: ['help','helped','helping'], 일어나다: ['get up','got up','getting up'], 앉다: ['sit','sat','sitting'],
  달리다: ['run','ran','running'], 타다: ['ride','rode','riding'], 도착하다: ['arrive','arrived','arriving'],
  떠나다: ['leave','left','leaving'], 사다: ['buy','bought','buying'], 찾다: ['look for','looked for','looking for'],
  묻다: ['ask','asked','asking'], 기다리다: ['wait','waited','waiting'], 예약하다: ['make a reservation','made a reservation','making a reservation'],
  고르다: ['choose','chose','choosing'], 짓다: ['build','built','building'],
}

export function conjugationFeedback(word: Entry, adjective: boolean, rule: Rule, result: string) {
  const quality = ({ 많다: 'plentiful', 적다: 'scarce' } as Record<string, string>)[word.korean] ??
    word.english.split(' / ')[0].replace(/ \(.*$/u, '').toLowerCase()
  const [base, past, ing] = adjective ? ['be ' + quality, 'was ' + quality, 'being ' + quality] : actions[word.korean]
  const subject = adjective ? 'it' : 'I'
  const present = adjective ? 'it is ' + quality : 'I ' + base
  const translations: Record<string, string> = {
    present, casual: present + ' (casual)', formal: present + ' (formal)', past: subject + ' ' + past,
    future: subject + ' will ' + base, request: 'please ' + base, wish: 'I want to ' + base,
    ongoing: 'I am ' + ing, ability: 'I can ' + base, must: subject + (adjective ? ' has to ' : ' have to ') + base,
    negative: adjective ? 'it is not ' + quality : 'I do not ' + base, and: present + ' and …',
    but: present + ', but …', if: 'if ' + present + ' …', because: 'because ' + present + ' …',
    while: 'while ' + ing + ' …', presentModifier: adjective ? 'that is ' + quality : 'that I ' + base,
    nModifier: adjective ? quality + ' (describing a noun)' : 'that I ' + past,
    futureModifier: 'that ' + subject + ' will ' + base, nominal: ing, try: 'I try ' + ing,
    plan: 'I plan to ' + base, before: 'before ' + ing, after: 'after ' + ing,
    seems: subject + ' will probably ' + base, background: present + ', and / but …',
  }
  const stem = word.korean.slice(0, -1)
  let detail = 'The stem ' + stem + ' ends in ' + finalSound(stem) + '.'
  if (result.startsWith(stem) && result.length > stem.length) {
    if (!batchim(stem) && ['present', 'past', 'casual', 'because', 'must', 'try'].includes(rule.id)) {
      detail += ' The vowel ending merges with the final stem vowel in ' + result + '.'
    } else detail += ' Add ' + result.slice(stem.length) + '.'
  } else {
    const changes = {
      d: 'Irregular ㄷ changes to ㄹ before this vowel ending.',
      b: 'Irregular ㅂ drops and the stem takes a 우 or 오 form here.',
      s: 'Irregular ㅅ drops before this vowel ending.',
      h: 'Irregular ㅎ drops and the stem combines with the ending.',
      reu: 'With this vowel ending, 르 loses ㅡ and adds ㄹ to the preceding syllable.',
    }

    const vowelEnding = ['present', 'past', 'casual', 'because', 'must', 'try'].includes(rule.id)
    if (word.irregular && (word.irregular !== 'reu' || vowelEnding)) detail += ' ' + changes[word.irregular]
    else if (vowelEnding && stem.endsWith('하')) detail += ' 하 + 여 contracts to 해.'
    else if (vowelEnding) detail += ' The stem vowel combines with the ending in ' + result.split(' ')[0] + '.'
    else if (batchim(stem) === 8) detail += ' The final ㄹ changes how this ending attaches.'

  }
  return { meaning: translations[rule.id], explanation: detail + ' ' + rule.note }
}
