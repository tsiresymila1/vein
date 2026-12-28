import type { LoadContext, PageProps } from "vessel-react"

const weight = (id: number) => id * 3

export function load({ request }: LoadContext) {
  const from = Number(new URL(request.url).searchParams.get("from") ?? 0)
  return { from, items: Array.from({ length: 100 }, (_, i) => ({ id: from + i, name: `Item <${from + i}>` })) }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <><h1>List {data.from + 1}</h1><ul>{data.items.map((i) => <li key={i.id}><a href={`/item/${i.id}`}>{i.name}</a> <span>{weight(i.id)} kg</span></li>)}</ul></>
}
