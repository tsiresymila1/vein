import { useState } from "react"
import { Bar, BarChart, XAxis } from "recharts"
import { action, to } from "vein"
import "./chart.css"

interface Props {
  points: { day: string; count: number }[]
  title?: string
}

export function Chart({ points, title = "Visits" }: Props) {
  const [big, setBig] = useState(false)
  return (
    <figure className="chart">
      <figcaption>{title}: {points.reduce((n, p) => n + p.count, 0)}</figcaption>
      <BarChart width={big ? 480 : 240} height={120} data={points}>
        <XAxis dataKey="day" />
        <Bar dataKey="count" fill="#c4133a" isAnimationActive={false} />
      </BarChart>
      <button onClick={() => setBig(!big)}>{big ? "Smaller" : "Bigger"}</button>
      <button onClick={() => action.todos.add({ text: "From React" })}>Add a todo</button>
      <a href={to.blog.slug("a b")}>A post</a>
    </figure>
  )
}

export function Box({ children, open = false }: { children?: React.ReactNode; open?: boolean }) {
  const [shown, setShown] = useState(open)
  return <div><button onClick={() => setShown(!shown)}>Box</button>{shown && children}</div>
}
