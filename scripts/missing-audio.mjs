// Keep the restored clips used by this build and list the prompts still to synthesize.
import { appendFileSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [manifest, output, directory] = process.argv.slice(2)
const prompts = JSON.parse(readFileSync(manifest, 'utf8'))
const missing = new Map(prompts.map(text => {
  const key = Array.from(text, char => char.codePointAt(0).toString(16)).join('-')
  return ['ko-f1-' + key + '.mp3', text]
}))

mkdirSync(directory, { recursive: true })
for (const name of readdirSync(directory)) {
  if (!/^ko-f1-[0-9a-f-]+\.mp3$/.test(name)) continue
  const path = join(directory, name)
  if (!missing.has(name)) unlinkSync(path)
  else if (statSync(path).size > 0) missing.delete(name)
}

writeFileSync(output, JSON.stringify([...missing.values()]))
console.log(`Reused ${prompts.length - missing.size} clips. ${missing.size} need rendering.`)
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `missing=${missing.size}\n`)
}
