import { useState } from "react"

export default function Page() {
  const [n, setN] = useState(0)
  return <><h1>Counter</h1><button onClick={() => setN(n + 1)}>Clicked {n} times</button></>
}
