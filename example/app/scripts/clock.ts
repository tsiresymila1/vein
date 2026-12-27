/** No framework: an element, and its props. */
export function clock(el: HTMLElement, props: { zone: string }) {
  const show = () => { el.textContent = new Date(0).toLocaleTimeString("en-GB", { timeZone: props.zone }) }
  show()
  return { update(next: { zone: string }) { props = next; show() } }
}
