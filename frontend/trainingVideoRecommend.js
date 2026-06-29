const CATALOG_URL = "/config/training-video-catalog.json";

let catalogPromise = null;

async function ensureCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch(CATALOG_URL, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("video catalog load failed");
        return response.json();
      })
      .catch(() => ({ videos: [] }));
  }
  return catalogPromise;
}

function scoreVideo(query, video) {
  const text = String(query || "").toLowerCase();
  const keywords = Array.isArray(video?.keywords) ? video.keywords : [];
  let score = 0;
  for (const keyword of keywords) {
    if (text.includes(String(keyword).toLowerCase())) score += 2;
  }
  if (video?.title && text.includes(String(video.title).toLowerCase())) score += 1;
  return score;
}

export async function findTrainingVideoRecommendation(query) {
  const catalog = await ensureCatalog();
  const videos = Array.isArray(catalog?.videos) ? catalog.videos : [];
  const ranked = videos
    .map((video) => ({ video, score: scoreVideo(query, video) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.video || videos[0] || null;
}

export function openTrainingVideoModal(video, { title, subtitle } = {}) {
  const overlay = document.getElementById("trainingVideoOverlay");
  const titleEl = document.getElementById("trainingVideoTitle");
  const subtitleEl = document.getElementById("trainingVideoSubtitle");
  const player = document.getElementById("trainingVideoPlayer");
  const linkEl = document.getElementById("trainingVideoResourceLink");
  if (!overlay || !player) return false;
  const pick = video || null;
  const videoUrl = pick?.videoUrl || "";
  if (!videoUrl) return false;
  if (titleEl) titleEl.textContent = title || pick.title || "Training video";
  if (subtitleEl) {
    subtitleEl.textContent = subtitle || "iSafeST recommended this clip for your current training topic.";
  }
  player.src = videoUrl;
  player.currentTime = 0;
  if (linkEl) {
    if (pick.resourceUrl) {
      linkEl.href = pick.resourceUrl;
      linkEl.textContent = "Open OSHA reference";
      linkEl.hidden = false;
    } else {
      linkEl.hidden = true;
    }
  }
  overlay.hidden = false;
  overlay.setAttribute("aria-hidden", "false");
  void player.play?.().catch(() => {});
  return true;
}

export function closeTrainingVideoModal() {
  const overlay = document.getElementById("trainingVideoOverlay");
  const player = document.getElementById("trainingVideoPlayer");
  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }
  if (overlay) {
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
  }
}

export async function recommendAndOpenTrainingVideo(query) {
  const video = await findTrainingVideoRecommendation(query);
  if (!video) return null;
  openTrainingVideoModal(video, {
    title: video.title,
    subtitle: `Recommended for: ${query}`,
  });
  return video;
}

export function bindTrainingVideoModal() {
  document.getElementById("trainingVideoCloseBtn")?.addEventListener("click", closeTrainingVideoModal);
}
