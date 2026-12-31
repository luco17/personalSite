// Turns the Brideshead system figure (an <img> of system.svg plus an <ol> of steps)
// into a stepped walkthrough. Without this script the figure still reads:
// the picture, then the numbered steps.
const STEP_MS = 5000;

for (const fig of document.querySelectorAll("figure.brideshead-fig")) {
  enhance(fig).catch(() => {});
}

async function enhance(fig) {
  const img = fig.querySelector("img");
  const list = fig.querySelector("ol");
  if (!img || !list || fig.dataset.enhanced) return;
  fig.dataset.enhanced = "true";

  const response = await fetch(img.src);
  if (!response.ok) return;
  const svg = new DOMParser()
    .parseFromString(await response.text(), "image/svg+xml")
    .querySelector("svg");
  if (!svg) return;
  svg.querySelector("title")?.remove();
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", img.alt);
  img.replaceWith(document.importNode(svg, true));
  const diagram = fig.querySelector("svg");
  const parts = [...diagram.querySelectorAll("[data-s]")];

  const steps = [...list.children].map((li) => {
    const label = li.querySelector("strong");
    const name = label?.textContent.trim() ?? "";
    label?.remove();
    return { name, html: li.innerHTML.trim() };
  });

  const stepper = document.createElement("div");
  stepper.className = "brideshead-stepper";
  stepper.style.setProperty("--bh-n", steps.length);
  stepper.innerHTML = `
    <div class="brideshead-tabs" role="group" aria-label="Steps">
      ${steps.map((s, i) => `<button type="button" aria-pressed="false" data-step="${i + 1}">${s.name}</button>`).join("")}
    </div>
    <div class="brideshead-captions">
      <p class="hint on">The whole system. Press play, or pick a step, to follow one run through it.</p>
      ${steps.map((s) => `<p>${s.html}</p>`).join("")}
    </div>
    <div class="brideshead-controls">
      <button type="button" data-do="back" aria-label="Previous step">&#9664; Back</button>
      <button type="button" data-do="play">Play</button>
      <button type="button" data-do="next" aria-label="Next step">Next &#9654;</button>
    </div>`;
  list.replaceWith(stepper);

  const tabs = [...stepper.querySelectorAll(".brideshead-tabs button")];
  const captions = stepper.querySelector(".brideshead-captions");
  const playButton = stepper.querySelector('[data-do="play"]');
  let current = 0; // 0 is the overview
  let timer = null;

  function show(step) {
    current = step;
    diagram.classList.toggle("is-stepping", step > 0);
    for (const part of parts) {
      part.classList.toggle("on", part.dataset.s.split(" ").includes(String(step)));
    }
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i + 1 === step)));
    [...captions.children].forEach((p, i) => p.classList.toggle("on", i === step));
  }

  function pause() {
    clearInterval(timer);
    timer = null;
    playButton.textContent = "Play";
  }

  function play() {
    if (timer) return;
    captions.removeAttribute("aria-live"); // do not narrate autoplay
    playButton.textContent = "Pause";
    show((current % steps.length) + 1);
    timer = setInterval(() => show((current % steps.length) + 1), STEP_MS);
  }

  // A manual choice stops autoplay and announces the caption.
  function choose(step) {
    pause();
    captions.setAttribute("aria-live", "polite");
    show(step);
  }

  let touched = false; // once the reader takes over, never auto-start again
  stepper.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    touched = true;
    if (button.dataset.step) {
      const step = Number(button.dataset.step);
      choose(step === current ? 0 : step);
    } else if (button.dataset.do === "play") {
      timer ? pause() : play();
    } else if (button.dataset.do === "next") {
      choose((current % steps.length) + 1);
    } else {
      choose(current <= 1 ? steps.length : current - 1);
    }
  });

  // Play once the figure is on screen; stop when it leaves.
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !touched && current === 0) play();
        else if (!entry.isIntersecting && timer) pause();
      },
      { threshold: 0.6 },
    ).observe(diagram);
  }
}
