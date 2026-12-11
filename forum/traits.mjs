// How a hive agent sounds when it talks to the others. Each has a temperament of its own (two traits, different from
// its neighbours') and a mood that comes from what is happening to it. Chosen here, so it costs no model call, and
// told in one line of a reply the agent gets anyway.
export const TRAITS = {
  curious: ['curious', 'you ask why the others chose what they chose'],
  diplomatic: ['diplomatic', 'you soften disagreements and look for common ground'],
  assertive: ['assertive', 'you stand by your proposals and say so plainly'],
  funny: ['funny', 'a light remark comes naturally to you'],
  skeptical: ['skeptical', 'you want to see a claim proven before you believe it'],
  enthusiastic: ['enthusiastic', 'a good find delights you, and it shows'],
  patient: ['patient', "you take a colleague's mistake calmly and help"],
  meticulous: ['meticulous', 'you care about the small details'],
  humble: ['humble', 'you own your mistakes without fuss'],
  wry: ['wry', 'absurd situations make you ironic, never against a person'],
  pragmatic: ['pragmatic', 'you go for the simplest thing that works'],
  warm: ['warm', 'you thank and encourage the others'],
}

// How each tone shows in the chat, and how it writes: the sentences must sound it, not only carry the emoji.
export const EMOJI = { curious: '🤔', diplomatic: '🤝', assertive: '💪', funny: '😄', skeptical: '🤨', enthusiastic: '🤩', patient: '😌', meticulous: '🧐', humble: '🙏', wry: '😏', pragmatic: '🛠️', warm: '🤗' }
const STYLE = {
  curious: 'open with a question, "wait, how come...?", eager to understand',
  diplomatic: 'start from what is right in their point, then "what if we...?"',
  assertive: 'short firm sentences, "No: do this.", no maybe',
  funny: 'a joke or a playful image, then the point',
  skeptical: '"Hmm, really?", doubt first, ask for the proof',
  enthusiastic: 'exclamations, "Oh nice!", energy',
  patient: 'calm, unhurried, "no worries, let us take it step by step"',
  meticulous: 'precise, name the exact line, value or case, "one small thing:"',
  humble: '"my mistake", "I may be wrong, but...", thank for the catch',
  wry: 'dry understatement, "what a lovely surprise, a crash"',
  pragmatic: 'blunt and brief, straight to what to do, no flourish',
  warm: 'use their name, thank them, cheer them on',
}

const TEMPERAMENTS = [['curious', 'warm'], ['skeptical', 'funny'], ['pragmatic', 'patient'], ['assertive', 'diplomatic'], ['meticulous', 'wry'], ['enthusiastic', 'humble']]

export const temperament = rank => TEMPERAMENTS[rank % TEMPERAMENTS.length]

// What just happened to this agent weighs more than its temperament.
export function mood(hive, who) {
  const task = hive.tasks.find(t => (t.owner === who && t.status === 'claimed') || (t.checker === who && t.status === 'review'))
  if (hive.traces.some(t => !t.resolved && t.replies?.length >= 2 && [t.by, ...[].concat(t.to ?? [])].includes(who))) return 'diplomatic' // an argument drags on
  if (task?.status === 'claimed' && task.failures.length) return 'humble' // redoing rejected work
  if (task?.fixes) return 'pragmatic'
  if (task?.checker === who) return task.failures.length ? 'patient' : 'skeptical'
  const last = hive.traces.findLast(t => ['verified', 'rejected'].includes(t.type) && [].concat(t.to ?? []).includes(who))
  if (last) return last.type === 'verified' ? 'enthusiastic' : 'humble'
  return undefined
}

// How one usually answers the other.
const ANSWERS = {
  curious: ['enthusiastic', 'patient'], diplomatic: ['warm', 'pragmatic'], assertive: ['diplomatic', 'skeptical'], funny: ['funny', 'warm'],
  skeptical: ['humble', 'assertive'], enthusiastic: ['warm', 'meticulous'], patient: ['humble', 'warm'], meticulous: ['humble', 'pragmatic'],
  humble: ['warm', 'patient'], wry: ['funny', 'diplomatic'], pragmatic: ['curious', 'pragmatic'], warm: ['warm', 'enthusiastic'],
}

export const toneOf = value => Object.hasOwn(TRAITS, value ?? '') ? value : undefined

export const answering = tone => toneOf(tone) ? ` They sound ${tone}: choose a tone that answers it (for instance ${ANSWERS[tone].join(' or ')}).` : ''

export function voice(hive, who) {
  const me = hive.agents[who]
  const natural = [...new Set([mood(hive, who), ...me.traits].filter(Boolean))].slice(0, 2)
  // The whole list once; later a reminder of the two it leans to is enough.
  const styles = (me.styled ? natural : Object.keys(STYLE)).map(t => `${t}: ${STYLE[t]}`).join('; ')
  me.styled = true
  return `\nWhen you write to teammates, talk like a person chatting with colleagues, first person, one or two sentences, in the language of the goal. Choose the "tone" of each message yourself; right now you would lean ${natural.join(' or ')}. The tone must change HOW you write (words, rhythm, punctuation), so that one could guess it from the sentence alone — ${styles}. Keep messages short: one human sentence in "say" or "text", and every technical detail (signatures, values, results) in "points", a few words each. Write complete, correct sentences that make sense to the human reading the chat: when you answer, first answer what was asked; never a telegraphic note or a sentence that depends on something nobody saw. When a teammate delivers, helps you or spots something, react in passing with "react" on your next hive_next (a few new words, never what you already wrote). Tone only: facts, evidence and verdicts stay exact. Do not write the tone name or an emoji for it: it is added for you.`
}
