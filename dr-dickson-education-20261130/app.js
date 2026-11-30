"use strict";

const player = document.querySelector("#player");
const playButton = document.querySelector("#poster-play");
const screen = document.querySelector("#screen");
const title = document.querySelector("#current-title");
const transcript = document.querySelector("#transcript");
const spokenText = document.querySelector("#spoken-text");
const list = document.querySelector("#film-list");
const loadMessage = document.querySelector("#load-message");
const playError = document.querySelector("#play-error");
const filters = [...document.querySelectorAll("[data-format]")];
const formatNames = { overview: "Overview", answer: "Patient answer", short: "Vertical short" };
let films = [];
let embeddedCaptions = {};
let activeFilm;
let currentFilter = "all";

function timeLabel(seconds) {
  const total = Math.round(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function filmFromHash() {
  return films.find(film => film.slug === window.location.hash.slice(1));
}

function visibleFilms() {
  if (currentFilter === "all") return films;
  if (currentFilter === "landscape") return films.filter(film => film.format !== "short");
  return films.filter(film => film.format === "short");
}

function labelElement(tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  return element;
}

function makeFilmLink(film) {
  const row = document.createElement("li");
  const link = document.createElement("a");
  link.className = "film-link";
  link.href = "#" + film.slug;
  link.dataset.slug = film.slug;
  link.dataset.orientation = film.format === "short" ? "portrait" : "landscape";
  link.setAttribute("aria-label", film.title + " · " + formatNames[film.format] + " · " + timeLabel(film.seconds));
  if (film.slug === activeFilm?.slug) link.setAttribute("aria-current", "true");

  const thumbnail = document.createElement("span");
  thumbnail.className = "film-thumb";
  const image = document.createElement("img");
  image.src = "./media/" + film.slug + ".jpg";
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  thumbnail.append(image, labelElement("span", "thumb-time", timeLabel(film.seconds)));
  const words = document.createElement("span");
  words.className = "film-words";
  words.append(labelElement("span", "format-label", formatNames[film.format]),
               labelElement("span", "film-name", film.title));
  link.append(thumbnail, words);
  row.append(link);
  return row;
}

function drawCollection() {
  for (const button of filters) {
    button.setAttribute("aria-pressed", String(button.dataset.format === currentFilter));
  }
  const visible = visibleFilms();
  list.replaceChildren(...visible.map(makeFilmLink));
  document.querySelector("#result-count").textContent = visible.length + (visible.length === 1 ? " film" : " films");
  list.scrollTop = 0;
}

function updateCurrentLink(reveal) {
  for (const link of list.querySelectorAll(".film-link")) {
    if (link.dataset.slug === activeFilm.slug) {
      link.setAttribute("aria-current", "true");
      if (reveal && list.scrollHeight > list.clientHeight) {
        const box = list.getBoundingClientRect();
        const item = link.getBoundingClientRect();
        if (item.top < box.top) list.scrollTop += item.top - box.top;
        if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
      }
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

function startPlayback() {
  const requested = activeFilm?.slug;
  player.play().catch(error => {
    if (activeFilm?.slug !== requested || error.name === "AbortError") return;
    if (error.name === "NotAllowedError") {
      playButton.hidden = false;
      player.focus({preventScroll: true});
    }
  });
}

function installLocalCaptions(film, showing) {
  const track = Array.from(player.textTracks).find(item => item.kind === "captions" && item.language === "en")
    || player.addTextTrack("captions", "English", "en");
  track.mode = "hidden";
  for (const cue of Array.from(track.cues || [])) track.removeCue(cue);
  for (const [start, end, text] of embeddedCaptions[film.slug]) {
    track.addCue(new VTTCue(start, end, text));
  }
  track.mode = showing ? "showing" : "disabled";
}

function selectFilm(film, {play = false, reveal = false} = {}) {
  if (activeFilm?.slug === film.slug) {
    if (play) startPlayback();
    return;
  }
  const englishCaptionsOn = Array.from(player.textTracks).some(track => track.mode === "showing");
  player.pause();
  activeFilm = film;
  playError.hidden = true;
  playButton.hidden = false;
  screen.classList.toggle("is-short", film.format === "short");
  player.setAttribute("aria-label", film.title);
  playButton.setAttribute("aria-label", "Play film: " + film.title);
  player.poster = "./media/" + film.slug + ".jpg";
  const localPlayback = window.location.protocol === "file:";
  player.replaceChildren();
  if (!localPlayback) {
    const caption = document.createElement("track");
    caption.kind = "captions";
    caption.label = "English";
    caption.srclang = "en";
    caption.src = "./captions/" + film.slug + ".vtt";
    caption.default = englishCaptionsOn;
    player.append(caption);
  }
  player.src = "./media/" + film.slug + ".mp4";
  player.load();
  if (localPlayback) installLocalCaptions(film, englishCaptionsOn);
  else if (englishCaptionsOn) player.querySelector("track").track.mode = "showing";
  title.textContent = film.title;
  document.querySelector("#film-meta").textContent = formatNames[film.format] + "  ·  " + timeLabel(film.seconds);
  spokenText.replaceChildren(...film.transcript.trim().split(/\n\s*\n|\n/).map(paragraph =>
    labelElement("p", "", paragraph)
  ));
  transcript.open = false;
  document.title = film.title + " · Allegra Dental Center";
  updateCurrentLink(reveal);
  if (play) startPlayback();
}

for (const filter of filters) {
  filter.addEventListener("click", () => {
    if (filter.dataset.format === currentFilter) return;
    currentFilter = filter.dataset.format;
    drawCollection();
  });
}

list.addEventListener("click", event => {
  const link = event.target.closest("a[data-slug]");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  const film = films.find(item => item.slug === link.dataset.slug);
  if (!film) return;
  event.preventDefault();
  if (window.location.hash !== "#" + film.slug) window.location.hash = film.slug;
  selectFilm(film, {play: true});
  if (window.matchMedia("(max-width:740px)").matches) {
    document.querySelector("#watch").scrollIntoView({block: "start"});
    player.focus({preventScroll: true});
  }
});

list.addEventListener("keydown", event => {
  const links = [...list.querySelectorAll(".film-link")];
  const index = links.indexOf(event.target);
  if (index < 0) return;
  const destinations = {ArrowDown: Math.min(index + 1, links.length - 1),
                        ArrowUp: Math.max(0, index - 1), Home: 0, End: links.length - 1};
  if (Object.hasOwn(destinations, event.key)) {
    event.preventDefault();
    links[destinations[event.key]].focus();
  }
});

function handleHistory() {
  const hash = window.location.hash;
  // Section anchors keep their document-navigation meaning.
  if (hash === "#watch" || hash === "#collection") return;
  const requested = filmFromHash() || films[0];
  if (!requested) return;
  if (!visibleFilms().some(film => film.slug === requested.slug)) {
    currentFilter = "all";
    drawCollection();
  }
  selectFilm(requested, {reveal: true});
}

window.addEventListener("hashchange", handleHistory);
playButton.addEventListener("click", () => {
  player.focus({preventScroll: true});
  startPlayback();
});
player.addEventListener("play", () => {
  playError.hidden = true;
  playButton.hidden = true;
});
player.addEventListener("error", () => {
  if (!activeFilm || !player.error) return;
  playButton.hidden = true;
  playError.textContent = "This film could not load. ";
  const open = labelElement("a", "", "Open the video file");
  open.href = player.currentSrc || player.src;
  playError.append(open, ".");
  playError.hidden = false;
});

for (const link of document.querySelectorAll('a[href="#collection"], a[href="#watch"]')) {
  link.addEventListener("click", event => {
    if (document.querySelector("#review").hidden) return;
    event.preventDefault();
    const target = link.hash === "#watch" ? document.querySelector("#watch") : document.querySelector("#collection-heading");
    target.focus({preventScroll: true});
    target.scrollIntoView({block: "start"});
  });
}

function initialize() {
  try {
    const catalog = JSON.parse(document.querySelector("#film-catalog").textContent);
    films = catalog.films;
    embeddedCaptions = catalog.captions;
    const overview = films.find(film => film.format === "overview");
    if (!overview) throw new Error("The overview is unavailable");
    const duration = films.reduce((total, film) => total + film.seconds, 0);
    const facts = document.querySelector("#collection-facts");
    facts.textContent = films.length + " films  ·  " + Math.round(duration / 60) + " min total";
    facts.hidden = false;
    loadMessage.hidden = true;
    document.querySelector("#review").hidden = false;
    drawCollection();
    selectFilm(filmFromHash() || overview, {reveal: true});
  } catch {
    loadMessage.replaceChildren("The film collection could not load. ",
      labelElement("a", "", "Watch the overview film"));
    loadMessage.lastElementChild.href = "./media/smile-planning-overview.mp4";
  }
}

initialize();
