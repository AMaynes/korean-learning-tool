/**
 * Overview & Purpose: Run grammar and sentence exercises.
 *
 * Architectural Relationships: Uses active-deck generation, answer validation, and mode scores.
 *
 * External Resources: Bundled Korean audio clips.
 *
 * Notes: Unknown open-ended translations receive self-review feedback.
 */


import { useMemo, useState } from 'react'
import { conjugationRules, particleRules, practiceFamilies } from '../data/grammar'
import { grammarVocabulary } from '../engine/registry'
import { GrammarList } from './GrammarList'
import { generate, matchesAnswer, matchesEnglishAnswer, shuffle, toEnglishPractice } from '../engine/exercises'
import type { Exercise, RecallDirection } from '../engine/exercises'
import { addScore } from '../engine/storage'
import type { StudyState } from '../engine/storage'
import { AnswerForm, DirectionSwitch, Empty, Icon, Korean, spokenText, StandalonePronunciationNote, Transform } from './shared'
import type { Save } from './shared'

const grammarModes = ['particles', 'conjugations', 'writing', 'decoding'] as const
type GrammarMode = typeof grammarModes[number]
const labels: Record<GrammarMode, string> = {
  particles: 'Particle Practice', conjugations: 'Conjugation Practice',
  decoding: 'Sentence Decoding', writing: 'Sentence Writing',
}

/** Choose a rule while drawing compatible words from the whole library. */
export function Practice({ state, save }: { state: StudyState; save: Save }) {
  const [mode, setMode] = useState<GrammarMode>(grammarModes[0])
  const [direction, setDirection] = useState<RecallDirection>('en-to-ko')
  const reading = mode === 'writing' && direction === 'ko-to-en'
  const grammarMode = mode === 'particles' || mode === 'conjugations' ? mode : null
  const ruleList = grammarMode ? grammarVocabulary[grammarMode] : undefined
  const families = grammarMode ? practiceFamilies[grammarMode] : undefined
  const catalog = grammarMode === 'particles' ? particleRules : conjugationRules
  const savedFocus = grammarMode ? state.grammarFocus?.[grammarMode] ?? '' : ''
  const focus = Object.hasOwn(catalog, savedFocus) ? savedFocus : (families && Object.hasOwn(families, savedFocus) ? families[savedFocus][0] : ruleList?.entries[0]?.id)
  const focusedRule = focus ? catalog[focus] : undefined
  const exercises = useMemo(() => {
    let vocabulary = grammarVocabulary
    if (grammarMode && focus && ruleList) {
      vocabulary = { ...grammarVocabulary, [grammarMode]: { ...ruleList, entries: ruleList.entries.filter(entry => entry.id === focus) } }
    }
    const generated = generate(mode, vocabulary)
    return reading ? generated.map(exercise => toEnglishPractice(mode, exercise)) : generated
  }, [mode, focus, ruleList, reading, grammarMode])

  return <>
    <div className="section-heading"><div><h1>Grammar Trainer</h1>
      <p>Practice individual rules, then use them to build complete sentences.</p></div></div>
    <div className="segmented mode-tabs" aria-label="Grammar exercise">
      {grammarModes.map(value => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{labels[value]}</button>)}
    </div>
    <section className="study-main" aria-label={labels[mode]}>
      {grammarMode && ruleList && families && <label className="field">
        {grammarMode === 'particles' ? 'Particle type' : 'Conjugation type'}
        <select value={focus} aria-label={grammarMode === 'particles' ? 'Particle type' : 'Conjugation type'}
          onChange={event => {
            const value = event.target.value
            void save(previous => ({ ...previous, grammarFocus: { ...previous.grammarFocus, [grammarMode]: value } }))
          }}>
          {Object.entries(families).map(([name, ids]) => <optgroup key={name} label={name}>
            {ids.filter(id => Object.values(families).find(group => group.includes(id)) === ids).map(id =>
              <option key={id} value={id}>{catalog[id].english} · {catalog[id].korean}</option>)}
          </optgroup>)}
        </select>
      </label>}
      {mode === 'writing' && <DirectionSwitch direction={direction} onChange={setDirection} />}
      {exercises.length ? <PracticeSession
        key={`${mode}:${direction}:${focus}`}
        pattern={focusedRule?.korean} mode={mode} reading={reading} exercises={exercises} save={save}
      /> : <Empty title="No compatible exercises">
        <p>{ruleList ? 'No words in the library fit this rule yet.' :
          'No sentences are available for this exercise.'}</p>
      </Empty>}
    </section>
  </>
}

/** Freeze one shuffled exercise queue until the learning scope changes. */
function PracticeSession({ pattern, mode, reading, exercises, save }: {
  pattern?: string
  mode: GrammarMode; reading: boolean; exercises: Exercise[]; save: Save
}) {
  const [order, setOrder] = useState(() => shuffle(exercises.map(exercise => exercise.id)))
  const [position, setPosition] = useState(0)
  const [round, setRound] = useState(0)
  const exercise = exercises.find(item => item.id === order[position]) ?? exercises[0]

  /** Shuffle each completed round while avoiding an immediate repeat. */
  function advance() {
    if (position + 1 < order.length) { setPosition(position + 1); return }
    const shuffled = shuffle(order)
    if (shuffled.length > 1 && shuffled[0] === exercise.id) shuffled.push(shuffled.shift()!)
    setRound(value => value + 1)
    setOrder(shuffled)
    setPosition(0)
  }

  if ((mode === 'particles' || mode === 'conjugations') && pattern && exercise.transformation) {
    return <RuleCard key={round + ':' + exercise.id} mode={mode} pattern={pattern} exercise={exercise}
      number={position + 1} total={order.length} advance={advance} save={save} />
  }
  if (mode === 'decoding') return <DecodingCard key={round + ':' + exercise.id + ':' + position} exercise={exercise}
    number={position + 1} total={order.length} advance={advance} save={save} />
  return <ExerciseCard key={round + ':' + exercise.id + ':' + position} mode={mode} reading={reading} exercise={exercise}
    number={position + 1} total={order.length} save={save} advance={advance} />
}

/** Keep the worked form out of sight until the learner flips this card. */
function RuleCard({ mode, pattern, exercise, number, total, advance, save }: {
  mode: 'particles' | 'conjugations'; pattern: string; exercise: Exercise; number: number; total: number;
  advance: () => void; save: Save
}) {
  const [flipped, setFlipped] = useState(false)
  const [busy, setBusy] = useState(false)
  const form = exercise.transformation!
  async function rate(correct: boolean) {
    setBusy(true)
    if (await save(previous => addScore(previous, mode, exercise.target, correct))) advance()
    setBusy(false)
  }
  return <article className="panel exercise-panel">
    <div className="card-meta"><span>{labels[mode]}</span><div className="button-row"><span>Card {number} of {total}</span><GrammarList category={mode} /></div></div>
    <div className="exercise-prompt">
      <span className="eyebrow">{exercise.cue}</span>
      <h2><Korean>{flipped ? form.result : form.original}</Korean></h2>
      <p><em>{flipped ? form.meaning : form.originalMeaning}</em></p>
      {flipped ? <>
        <p><Korean>{form.original}</Korean> → <Korean>{form.result}</Korean></p>
        <p>{spokenText(exercise.explanation)}</p>
      </> : <p>Apply the {mode === 'particles' ? 'particle' : 'ending'} <Korean>{pattern}</Korean>.</p>}
    </div>
    <div className="card-actions">
      <button className="button" disabled={busy} onClick={() => setFlipped(!flipped)}>{flipped ? 'Show front' : 'Flip card'}</button>
      <div className="button-row">
        {flipped && <>
          <button className="button quiet" disabled={busy} onClick={() => void rate(false)}>Missed it</button>
          <button className="button" disabled={busy} onClick={() => void rate(true)}>Got it</button>
        </>}
        <button className="button quiet" disabled={busy} onClick={advance}>Next</button>
      </div>
    </div>
  </article>
}

function DecodingCard({ exercise, number, total, advance, save }: {
  exercise: Exercise; number: number; total: number; advance: () => void; save: Save
}) {
  const words = exercise.tokens!
  const [answers, setAnswers] = useState(() => words.map(() => ''))
  const [translation, setTranslation] = useState('')
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState(false)
  async function finish(correct: boolean) {
    if (busy) return
    setBusy(true)
    if (await save(previous => addScore(previous, 'decoding', exercise.target, correct))) advance()
    setBusy(false)
  }
  return <article className="panel exercise-panel">
    <div className="card-meta"><span>Sentence Decoding</span><span>Exercise {number} of {total}</span></div>
    <div className="exercise-prompt"><h2><Korean>{exercise.answer}.</Korean></h2>
      <p>Give each word’s meaning, then translate the full sentence into natural English.</p></div>
    <form className="answer-form" onSubmit={event => { event.preventDefault(); setReview(true) }}>
      <div className="decode-words">{words.map((word, index) => <div className="field" key={index}>
        <Korean>{word}</Korean>
        <input aria-label={word + ' meaning'} value={answers[index]} readOnly={review}
          onChange={event => setAnswers(answers.map((old, i) => i === index ? event.target.value : old))} />
        {review && <em>{spokenText(exercise.wordMeanings![index])}</em>}
      </div>)}</div>
      <label className="field">Whole sentence meaning<textarea value={translation} readOnly={review}
        onChange={event => setTranslation(event.target.value)} /></label>
      {!review && <button className="button primary" disabled={!translation.trim() || answers.some(value => !value.trim())}>Check meanings</button>}
    </form>
    {review && <div className="feedback"><strong>Example translation</strong><p>{exercise.prompt}</p><p>{spokenText(exercise.explanation ?? '')}</p>
      <p>Did you get every word and the full meaning? Equivalent English wording counts.</p>
      <div className="button-row"><button className="button primary" disabled={busy} onClick={() => void finish(true)}>Got it · Next</button>
        <button className="button" disabled={busy} onClick={() => void finish(false)}>Missed something · Next</button></div>
    </div>}
  </article>
}

type Result = 'correct' | 'different' | 'incorrect' | 'revealed'

/** Display a single attempt, with exact grading for constrained prompts and review for open writing. */
function ExerciseCard({ mode, reading, exercise, number, total, save, advance }: {
  mode: GrammarMode; reading: boolean; exercise: Exercise; number: number; total: number;
  save: Save; advance: () => void
}) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<Result>()
  const [busy, setBusy] = useState(false)
  const [manualReview, setManualReview] = useState(false)
  const sentenceWriting = mode === 'writing'
  const examples = [exercise.answer, ...exercise.alternatives ?? []]
  const prompt = (reading || exercise.transformation) ? <Korean>{exercise.prompt}</Korean> : exercise.prompt

  /** Score one attempt, deferring non-matching open-ended answers to learner review. */
  async function grade(answer: string, reveal = false) {
    if (busy || result) return
    const correct = !reveal && (reading ? matchesEnglishAnswer(answer, examples) : matchesAnswer(answer, examples))
    if (!correct && !reveal && (sentenceWriting || reading)) { setResult('different'); return }
    setBusy(true)
    const ok = await save(previous => addScore(previous, mode, exercise.target, correct))
    if (ok) setResult(reveal ? 'revealed' : correct ? 'correct' : 'incorrect')
    setBusy(false)
  }

  /** Save the learner’s explicit review as a practice attempt. */
  async function finishReview(correct: boolean) {
    if (busy || manualReview) return
    setBusy(true)
    if (await save(previous => addScore(previous, mode, exercise.target, correct))) setManualReview(true)
    setBusy(false)
  }

  const feedbackText: Record<Result, string> = {
    correct: 'Correct.', incorrect: 'Compare your answer with the example.', revealed: 'Answer revealed.',
    different: 'Your wording differs from the examples. Use them to review your response.',
  }
  return <article className="panel exercise-panel">
    <div className="card-meta"><span>{labels[mode]}</span><span>Exercise {number} of {total}</span></div>
    <div className="exercise-prompt">
      <span className="eyebrow">{spokenText(exercise.cue)}</span>
      <h2>{prompt}</h2>
      {exercise.transformation && !reading && <>
        <StandalonePronunciationNote word={exercise.prompt} />
        <p>{exercise.transformation.originalMeaning}</p>
      </>}
      {mode === 'writing' && !reading && <p>Use a polite ending. You can leave out an obvious subject.</p>}
    </div>
    <AnswerForm value={input} onChange={setInput} submit={() => void grade(input)} multiline={sentenceWriting}
      language={reading ? 'en' : 'ko'} label={reading ? 'English meaning' : 'Your answer'} disabled={busy || !!result} />
    <div className="feedback" aria-live="polite">
      {result && <>
        <p className={result === 'correct' ? 'success' : 'retry'}>{result === 'correct' && <Icon name="check" />}{feedbackText[result]}</p>
        {reading && <>
          <div className="model-answer"><small>English meaning</small><strong>{exercise.answer}</strong></div>
        </>}
        {exercise.transformation && <Transform example={exercise.transformation} />}
        {!reading && !exercise.transformation && <>
          <div className="model-answer"><small>Example answer</small>
            {[...new Set(examples)].slice(0, 2).map(answer => <strong key={answer}><Korean>{answer}</Korean></strong>)}
          </div>
        </>}
        <p className="inline-note">{spokenText(exercise.explanation ?? '')}</p>
      </>}
    </div>
    {result === 'different' && !manualReview && <div className="button-row">
      <button className="button" disabled={busy} onClick={() => void finishReview(true)}>My answer works</button>
      <button className="button" disabled={busy} onClick={() => void finishReview(false)}>Needs practice</button>
    </div>}
    <div className="card-actions">
      <button className="button quiet" disabled={busy || !!result} onClick={() => void grade('', true)}>
        {reading ? 'Reveal meaning' : 'Reveal answer'}
      </button>
      <button className="button" disabled={busy} onClick={advance}>{result ? 'Next' : 'Skip'} <Icon name="arrow" /></button>
    </div>
  </article>
}
