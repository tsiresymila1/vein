import type { ReactNode } from "react"
import { Link } from "vessel-react"

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <title>Bench</title>
      <nav><Link href="/">Home</Link> <Link href="/list">List</Link> <Link href="/counter">Counter</Link></nav>
      <main>{children}</main>
    </>
  )
}
