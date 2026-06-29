/**
 * Lightweight, structure-aware chunker. Splits on blank lines (paragraphs /
 * table rows / list items), accumulates up to a target size, and carries a small
 * overlap so context isn't lost at boundaries. Tracks the nearest markdown
 * heading for provenance.
 */

export interface Chunk {
  index: number;
  content: string;
  heading: string; // nearest preceding markdown heading ("" if none)
}

const TARGET_CHARS = 2200; // ~550 tokens
const OVERLAP_CHARS = 250;

export function chunkText(raw: string): Chunk[] {
  if (!raw.trim()) return [];

  const lines = raw.split("\n");
  const blocks: { text: string; heading: string }[] = [];
  let heading = "";
  let buf: string[] = [];

  const flush = () => {
    const text = buf.join("\n").trim();
    if (text) blocks.push({ text, heading });
    buf = [];
  };

  for (const line of lines) {
    const h = line.match(/^#{1,6}\s+(.*)/);
    if (h) {
      flush();
      heading = h[1].trim();
      buf.push(line);
      continue;
    }
    if (line.trim() === "") {
      flush();
    } else {
      buf.push(line);
    }
  }
  flush();

  // Greedily pack blocks into chunks up to TARGET_CHARS.
  const chunks: Chunk[] = [];
  let cur = "";
  let curHeading = "";
  const push = () => {
    const content = cur.trim();
    if (content) chunks.push({ index: chunks.length, content, heading: curHeading });
  };

  for (const b of blocks) {
    if (cur === "") curHeading = b.heading;
    if ((cur + "\n\n" + b.text).length > TARGET_CHARS && cur !== "") {
      push();
      // start next chunk with an overlap tail of the previous one
      const tail = cur.slice(-OVERLAP_CHARS);
      cur = tail + "\n\n" + b.text;
      curHeading = b.heading;
    } else {
      cur = cur ? cur + "\n\n" + b.text : b.text;
    }
  }
  push();

  return chunks.map((c, i) => ({ ...c, index: i }));
}
