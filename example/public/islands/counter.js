export default function (el, start) {
  let n = start;
  const button = el.appendChild(document.createElement("button"));
  const draw = () => { button.textContent = `Island: ${n}`; };
  button.onclick = () => { n += 1; draw(); };
  draw();
}
