import Link from "next/link"

export const metadata = { title: "Bench" }

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav><Link href="/">Home</Link> <Link href="/list">List</Link> <Link href="/counter">Counter</Link></nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
