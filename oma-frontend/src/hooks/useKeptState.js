import { useEffect, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { historyStep, keep, keptValue } from '../utils/pageMemory.js'

// useState for what a page should still show when you come back to it: its search, filters, tab and page number.
// `name` is unique on the page ("farmers.search").
export default function useKeptState(name, initial) {
  const { pathname } = useLocation()
  const arriving = useNavigationType()
  const step = historyStep()
  const [value, setValue] = useState(() => keptValue({ step, pathname, name, arriving }, initial))
  useEffect(() => { keep({ step, pathname, name }, value) }, [step, pathname, name, value])
  return [value, setValue]
}
