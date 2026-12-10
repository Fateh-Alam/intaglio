import { openDarkSlide } from "../app/components/brand/keepsakeGame";

const frame = document.querySelector<HTMLElement>(".frame")!;
const plate = document.querySelector<HTMLElement>(".plate-stage")!;
const invitation = document.querySelector<HTMLButtonElement>(".private-line")!;
invitation.addEventListener("click", () => openDarkSlide(invitation, "/opening/seal.bin?v=dark-slide"));
document.querySelector(".opening-replay")!.addEventListener("click", () => {
  frame.classList.remove("projecting");
  void frame.offsetWidth;
  frame.classList.add("projecting");
});
plate.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bounds = plate.getBoundingClientRect();
  plate.style.setProperty("--pitch", (3 - 6 * (event.clientY - bounds.top) / bounds.height) + "deg");
  plate.style.setProperty("--yaw", (12 * (event.clientX - bounds.left) / bounds.width - 6) + "deg");
});
plate.addEventListener("pointerleave", () => { plate.style.removeProperty("--pitch"); plate.style.removeProperty("--yaw"); });
