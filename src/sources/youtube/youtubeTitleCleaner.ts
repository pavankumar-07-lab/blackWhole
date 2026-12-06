// [yt-patch] Clean noisy YouTube video titles while preserving original title for tooltips

export interface CleanedYouTubeTitle {
  title: string;
  album?: string;
  originalTitle: string;
}

const NOISE_BRACKET_RE =
  /\s*[[(](?:official\s*(?:music\s*)?(?:video|audio|lyrical|lyric\s*video)|full\s*(?:video\s*)?(?:song|audio)|lyrical(?:\s*video)?|lyric\s*video|lyrics|4k(?:\s*video)?|hd|uhd|hq|audio|video\s*song|teaser|promo)[\])]/gi;

const NOISE_PIPE_RE =
  /\s*\|\s*(?:official\s*(?:music\s*)?(?:video|audio|lyrical)|full\s*(?:video\s*)?(?:song|audio)|4k|hd|lyrical\s*video|video\s*song|latest\s*\w+\s*songs?).*$/i;

const NOISE_TRAILING_RE =
  /\s+(?:official\s*(?:music\s*)?(?:video|audio)|full\s*(?:video\s*)?song|lyrical\s*video)\s*$/i;

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function cleanYouTubeTitle(rawTitle: string): CleanedYouTubeTitle {
  const decoded = decodeHtmlEntities(rawTitle).trim();
  let cleaned = decoded
    .replace(NOISE_BRACKET_RE, '')
    .replace(NOISE_PIPE_RE, '')
    .replace(NOISE_TRAILING_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Strip dangling separators
  cleaned = cleaned.replace(/^[-|:]+|\s*[-|:]+$/g, '').trim();

  let title = cleaned || decoded;
  let album: string | undefined;

  // Parse "Song - Movie" or "Song | Movie"
  const dashMatch = title.match(/^(.+?)\s+-\s+(.+)$/);
  if (dashMatch?.[1] && dashMatch?.[2]) {
    const left = dashMatch[1].trim();
    const right = dashMatch[2].trim();
    if (left.length >= 2 && right.length >= 2 && !/^(full|official|video|audio)/i.test(right)) {
      title = left;
      album = right.replace(/\s*(?:movie|film|ost)\s*$/i, '').trim() || right;
    }
  } else {
    const pipeMatch = title.match(/^(.+?)\s+\|\s+(.+)$/);
    if (pipeMatch?.[1] && pipeMatch?.[2]) {
      const left = pipeMatch[1].trim();
      const right = pipeMatch[2].trim();
      if (left.length >= 2 && right.length >= 2) {
        title = left;
        album = right;
      }
    }
  }

  return {
    title,
    album,
    originalTitle: decoded,
  };
}
