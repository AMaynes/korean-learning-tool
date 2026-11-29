/**
 * Overview & Purpose: Resolve the active vocabulary lists and their grammar rules.
 *
 * Architectural Relationships: All exercise modes and settings consume this registry.
 *
 * External Resources: Authored lexical and grammar catalogs.
 *
 * Notes: Stable list IDs connect bundled content with saved progress.
 */


import { conjugationRules, grammarLists, particleRules } from '../data/grammar'
import { sceneActions, sceneNounGroups, sceneQualities } from '../data/grammarVocabulary'
import { categoryIds } from '../data/model'
import type { Category, Entry, Selection, WordList } from '../data/model'
import { topicLists } from '../data/topicLists'
import { lexicalLists } from '../data/words'

export const builtInLists = [...lexicalLists, ...grammarLists, ...topicLists]
export const selectableLists: WordList[] = [...builtInLists, ...categoryIds.map(category => {
  const entries = builtInLists.filter(list => list.category === category).flatMap(list => list.entries)
  return {
    id: category + '-all', category, name: category === 'topics' ? 'Full vocabulary list' : 'All lists',
    entries: [...new Map(entries.map(entry => [entry.id, entry])).values()],
  }
})]
export const defaultSelection = Object.fromEntries(categoryIds.map(category => [category, builtInLists.find(list => list.category === category)!.id])) as Selection

/** Resolve only catalog lists and fall back within each category for obsolete selections. */
export function activeLists(selection: Partial<Record<Category, unknown>>) {
  return Object.fromEntries(categoryIds.map(category => {
    const options = selectableLists.filter(list => list.category === category)
    return [category, options.find(list => list.id === selection[category]) ?? options[0]]
  })) as Record<Category, WordList>
}

/** Grammar always uses the full library, including eligible words from scene maps. */
function buildGrammarVocabulary() {
  const all = activeLists(Object.fromEntries(categoryIds.map(category => [category, category + '-all'])))
  const nounTags = new Map(sceneNounGroups.flatMap(group => group.words.split('|').map(word => [word, group.tags] as const)))
  const nouns = [...all.nouns.entries]
  const seenNouns = new Set(nouns.map(entry => entry.korean))
  for (const entry of [...all.topics.entries, ...all.independent.entries]) {
    const tags = nounTags.get(entry.korean)
    if (tags === undefined || seenNouns.has(entry.korean)) continue
    seenNouns.add(entry.korean)
    nouns.push({ ...entry, id: 'library-' + entry.korean, tags: tags.split(' ').filter(Boolean) })
  }
  // 차 is both tea and a car. Keep the transport sense for travel exercises.
  const car = all.topics.entries.find(entry => entry.korean === '차' && entry.english === 'car')
  if (car) nouns.push({ ...car, id: 'car', tags: ['thing', 'seen', 'ride'] })
  const verbs = sceneActions.map(([korean, base]) => ({ id: korean, korean, english: 'To ' + base }))
  const adjectives = sceneQualities.map(([korean, english, irregular]) => ({ id: korean, korean, english, irregular }))
  return {
    ...all, nouns: { ...all.nouns, entries: nouns },
    verbs: { ...all.verbs, entries: [...all.verbs.entries, ...verbs.filter(word => !all.verbs.entries.some(entry => entry.korean === word.korean))] },
    adjectives: { ...all.adjectives, entries: [...all.adjectives.entries, ...adjectives.filter(word => !all.adjectives.entries.some(entry => entry.korean === word.korean))] },
  }
}

export const grammarVocabulary = buildGrammarVocabulary()

/** Look up a rule only in the matching grammatical category. */
export function entryRule(category: Category, entry: Entry) {
  if (!entry.rule) return undefined
  const rules = category === 'particles' ? particleRules : category === 'conjugations' ? conjugationRules : {}
  return Object.hasOwn(rules, entry.rule) ? rules[entry.rule] : undefined
}
