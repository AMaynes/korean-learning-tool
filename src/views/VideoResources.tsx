/**
 * Overview & Purpose: Offer a short list of Korean listening videos for each study goal.
 *
 * Architectural Relationships: The two resource routes render this view.
 *
 * External Resources: Direct links to the creators' YouTube videos.
 *
 * Notes: Videos open on YouTube and require no embedded player.
 */


import { Icon, spokenText } from './shared'

const collections = {
  'comprehensible-input': {
    title: 'Comprehensible Input Resources',
    tip: 'Watch once for the gist. Replay a short stretch and match the Korean words to what you see.',
    videos: [
      ['Preparing breakfast', 'Daily Korean with Jaerim', 'Follow the food from the bakery to the breakfast table.', 'LWGNKfztgcI'],
      ['Shopping at a Seoul supermarket', 'Daily Korean with Jaerim', 'Use the items on the shelves to follow the narration.', 'paToZla2CK8'],
      ['Playing Minecraft in Korean', 'Dive Korean – Comprehensible Input', 'Use what happens in the game to work out the meaning of unfamiliar words.', 'zWZM4VlYEtg'],
    ],
  },
  'conversational-resources': {
    title: 'Conversational Resources',
    tip: 'Listen to both speakers once. Replay the exchange and pause after a question to give your own answer.',
    videos: [
      ['Introducing yourself', 'Everyday Korean 매일 한국어', 'Practice giving your name and meeting someone on the first day of class.', 'DjVeGsW_GzQ'],
      ['Ordering coffee', 'Easy Korean!', 'Take the customer’s part in a café conversation.', 'P3NHMctmBBU'],
      ['Taking the subway or bus', 'Learn Korean Podcast', 'Listen for directions and questions about topping up a transit card.', '9otoyoJJE2U'],
    ],
  },
} as const

/** Keep source links separate from the playable Korean text in channel names. */
export function VideoResources({ page }: { page: keyof typeof collections }) {
  const { title, tip, videos } = collections[page]
  return <>
    <div className="section-heading"><div><h1>{title}</h1><p>{tip}</p></div></div>
    <ul className="video-resources">{videos.map(([topic, channel, focus, id]) =>
      <li key={id}>
        <a href={'https://www.youtube.com/watch?v=' + id} target="_blank" rel="noreferrer">{topic} <Icon name="arrow" size={15} /></a>
        <small>{spokenText(channel)} · YouTube</small>
        <p>{focus}</p>
      </li>
    )}</ul>
  </>
}
