export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const from = Number((await searchParams).from ?? 0)
  const items = Array.from({ length: 100 }, (_, i) => ({ id: from + i, name: `Item <${from + i}>` }))
  return <><h1>List</h1><ul>{items.map((i) => <li key={i.id}><a href={`/item/${i.id}`}>{i.name}</a> <span>{i.id * 3} kg</span></li>)}</ul></>
}
