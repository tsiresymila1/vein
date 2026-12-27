import { useId, useMemo, useState } from "react"
import styles from "./card.module.css"

/** Nothing to click: its HTML is all the browser gets. */
export function Card({ name, tags }: { name: string; tags: string[] }) {
  const sorted = useMemo(() => [...tags].sort(), [tags])
  return <article className={styles.card}><h2>{name}</h2><ul>{sorted.map((t) => <li key={t}>{t}</li>)}</ul></article>
}

export function Tally({ start }: { start: number }) {
  const [n, setN] = useState(start)
  const id = useId()
  return <p><label htmlFor={id}>Tally</label> <button id={id} onClick={() => setN(n + 1)}>{n}</button></p>
}
