import { CURATED_AUDIO_TRACKS, type AudioTrackItem } from "@/lib/audio-tracks";

/**
 * Authentic, culturally curated default soundtrack for each of the 17 templates.
 * When an admin creates or resets a template, this is the authentic musical identity.
 */
export const TEMPLATE_DEFAULT_SONG_MAP: Record<string, string> = {
  // Islamic & Sacred Nikah Collection
  "sheesh-mahal": "/templates/sheesh-mahal/audio/music.mp3",
  "noor-e-nikah": "/audio/kun-faya-kun-qawwali.mp3",
  "emerald-qasr": "/audio/tajdar-e-haram.mp3",
  "gul-e-noor": "/audio/afreen-afreen.mp3",
  "azure-nikah": "/audio/tu-jhoom-sufi.mp3",
  "kitab-e-nikah": "/audio/kun-faya-kun-qawwali.mp3",

  // Hindu & Vedic Grandeur Collection
  "crimson-royale": "/audio/ramayana-tera-mera-rang.mp3",
  "royal-lotus": "/audio/mangalyam-shehnai.mp3",
  "emerald-noir": "/audio/kudmayi-royale.mp3",

  // Universal & Celestial Royal Masterpieces
  "celestial-rose": "/audio/wedding-ambience.mp3",
  "imperial-palace": "/templates/imperial-palace/music.mp3",
  "royal-elegance": "/audio/wedding-ambience.mp3",
  "royal-majesty": "/audio/ranjha-acoustic.mp3",
  "royal-heritage": "/templates/royal-heritage/music.mp3",
  "royal-grace": "/audio/kesariya-sitar.mp3",
  "rose-gold-blush": "/audio/madhanya-violin.mp3",
  "modern-minimal": "/audio/din-shagna-da.mp3",
};

/**
 * Resolves the primary default soundtrack for a given template ID.
 */
export function getTemplateDefaultSongUrl(templateId: string, explicit?: string | null): string {
  if (explicit?.trim()) return explicit.trim();
  const normalized = (templateId || "").trim().replace(/_/g, "-").toLowerCase();
  return (
    TEMPLATE_DEFAULT_SONG_MAP[normalized] ||
    `/templates/${normalized}/music.mp3`
  );
}

/**
 * Finds track details from CURATED_AUDIO_TRACKS or constructs a clean descriptive item.
 */
export function getTrackDetails(trackUrl: string | null | undefined): {
  title: string;
  artist: string;
  tag?: string;
  categoryLabel?: string;
  duration?: string;
  flag?: string;
} {
  const url = (trackUrl || "").trim();
  if (!url) {
    return {
      title: "None (Muted by default)",
      artist: "No background music",
      tag: "Silent",
      categoryLabel: "Muted",
      flag: "🔇",
    };
  }

  const found = CURATED_AUDIO_TRACKS.find(
    (t) => t.url === url || (url.includes("/") && t.url.endsWith(url.split("/").pop() || ""))
  );

  if (found) {
    return {
      title: found.title,
      artist: found.artist,
      tag: found.tag,
      categoryLabel: found.categoryLabel,
      duration: found.duration,
      flag: found.flag,
    };
  }

  // Template-specific folder songs
  if (url.includes("/templates/royal-heritage/")) {
    return {
      title: "Royal Heritage Signature Orchestral",
      artist: "Royal Court Strings",
      tag: "Template Original",
      categoryLabel: "Heritage Royal",
      duration: "3:40",
      flag: "👑",
    };
  }

  if (url.includes("/templates/sheesh-mahal/")) {
    return {
      title: "Sheesh Mahal (Imperial Sitar & Palace Santoor)",
      artist: "Mughal Darbar Ensemble",
      tag: "Palace Signature",
      categoryLabel: "Sheesh Mahal",
      duration: "3:45",
      flag: "👑",
    };
  }

  // Custom or external uploaded soundtrack
  const fileName = url.split("/").pop()?.replace(/\.[^/.]+$/, "") || "Custom Audio";
  const formattedTitle = decodeURIComponent(fileName)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    title: formattedTitle,
    artist: url.startsWith("http") ? "Uploaded / Cloud Audio" : "Local Audio Asset",
    tag: "Custom Audio",
    categoryLabel: "Custom",
    flag: "🎵",
  };
}
