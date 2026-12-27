/** Can't run without a window, so the page starts with its fallback. */
const width = window.innerWidth
export const Wide = () => <p id="wide">{width} pixels</p>
