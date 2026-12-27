import { useState } from "react"
import { action } from "vein"

export function Free() {
  const [text, setText] = useState("")
  const ask = async () => {
    const answer = await action.booking.free({ wanted: 3 })
    if (answer) setText(`${answer.free} left, row ${answer.best.row.toFixed(0)}, ${answer.best.near[0].toUpperCase()}, ${answer.best.note ?? "no note"}`)
  }
  return <p><button className="rounded-full" onClick={ask}>How many are free?</button> <output>{text}</output></p>
}
