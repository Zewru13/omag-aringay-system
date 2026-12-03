import { useEffect, useMemo, useRef, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { questionsFor } from '../Manual/manualFaq.js'
import ManualQuestions from '../Manual/ManualQuestions.jsx'
import AboutSystem from '../Manual/AboutSystem.jsx'
import HelpPicture from './HelpPicture.jsx'
import { matchedLegend, matchedQuestions, pictureOf } from './helpTopics.js'

// The common questions of one kind of account, each opened by pressing it. The ones that hold the words typed in Search help are open and
// marked, and the first is scrolled to when the topic opens; opening or closing one by hand lasts until the words typed change.
function Questions({ group, query }) {
  const matched = useMemo(() => matchedQuestions(group, query), [group, query])
  const [manual, setManual] = useState({ query, open: matched })
  const open = manual.query === query ? manual.open : matched
  const toggle = (id) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setManual({ query, open: next })
  }
  const scrolled = useRef(false)
  useEffect(() => {
    if (scrolled.current) return
    scrolled.current = true
    const first = [...matched][0]
    if (first) document.getElementById(first)?.scrollIntoView({ block: 'center' })
  }, [matched])
  return <ManualQuestions sections={questionsFor(group)} open={open} onToggle={toggle} marked={matched} />
}

// One topic: its title and one line, its pictures one at a time, the numbered list of the picture shown, and one tip.
export default function HelpTopicView({ topic, picture: index, onPicture, query = '' }) {
  const pictured = !topic.kind
  const picture = pictured ? pictureOf(topic.screens[index]) : null
  const legend = picture?.legend || []
  const marked = matchedLegend(picture, query)    // the numbered rows that hold the words typed in Search help
  return (
    <article aria-labelledby="help-topic-title" className="min-w-0">
      <header className="border-b border-[#E2E8E2] pb-3">
        <h3 id="help-topic-title" className="text-[19px] font-semibold text-[#1A2B1A]">{topic.title}</h3>
        <p className="mt-1 text-[13px] text-[#7A8E7A]">{topic.about}</p>
      </header>

      <div className="mt-4 space-y-4">
        {topic.kind === 'questions' && <Questions key={topic.key} group={topic.group} query={query} />}
        {topic.kind === 'about' && <AboutSystem />}
        {pictured && (
          <>
            <HelpPicture key={topic.key} picture={picture} index={index} count={topic.screens.length} onPicture={onPicture} />
            <ol className="space-y-2" aria-label="What each number in the picture is">
              {legend.map((row) => (
                <li key={row.n} className={`flex gap-3 ${marked.has(row.n) ? '-mx-2 rounded-lg bg-[#EBF5EE] px-2 py-1' : ''}`}>
                  <span className="mt-0.5 inline-flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full border-[1.5px] border-[#4A5E4A] px-1 text-[11px] font-semibold text-[#1A2B1A]" aria-hidden="true">{row.n}</span>
                  <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed text-[#1A2B1A]">{marked.has(row.n) && <span className="sr-only">Matches your search. </span>}<span className="font-semibold">{row.label}:</span> {row.desc}</p>
                </li>
              ))}
            </ol>
            <p className="flex items-start gap-2.5 rounded-lg border-l-4 border-[#1B4D2E] bg-[#F6FAF7] px-3 py-2.5 text-[13px] leading-relaxed text-[#1A2B1A]">
              <Lightbulb size={16} aria-hidden="true" className="mt-0.5 flex-none text-[#1B4D2E]" />
              <span><span className="sr-only">Tip: </span>{topic.tip}</span>
            </p>
          </>
        )}
      </div>
    </article>
  )
}
