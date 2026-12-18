import { AnnotationMode, OPS, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// The old app read these PDFs with iTextSharp's LocationTextExtractionStrategy and then took "word 7 of line 8", so
// the lines must come out exactly the same, double spaces included. pdf.js's own getTextContent tidies spaces; this
// walks the drawing commands instead and joins the pieces by iTextSharp's rules.

const IDENTITY = [1, 0, 0, 1, 0, 0];
const multiply = (m, n) => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];
const point = (m, x, y) => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];

const newState = () => ({
  ctm: IDENTITY,
  font: null,
  size: 0,
  charSpacing: 0,
  wordSpacing: 0,
  scale: 1,
  leading: 0,
  rise: 0,
});

const matrixOf = (args) => Array.from(typeof args?.[0] === 'number' ? args : (args?.[0] ?? IDENTITY));

/** The text pieces of a page: { text, start, end, spaceWidth } in page units, in drawing order. */
function piecesOf({ fnArray, argsArray }, spaceWidths) {
  const pieces = [];
  const stack = [];
  let state = newState();
  let textMatrix = IDENTITY;
  let lineMatrix = IDENTITY;

  const moveLine = (x, y) => {
    lineMatrix = multiply([1, 0, 0, 1, x, y], lineMatrix);
    textMatrix = lineMatrix;
  };
  const advance = (x) => {
    textMatrix = multiply([1, 0, 0, 1, x, 0], textMatrix);
  };

  const show = (glyphs) => {
    let text = '';
    let width = 0;
    const flush = () => {
      if (text) {
        const toPage = multiply(textMatrix, state.ctm);
        const lastGap = state.charSpacing * state.scale; // iTextSharp ends a piece before the last letter gap
        const start = point(toPage, 0, state.rise);
        const end = point(toPage, width - lastGap, state.rise);
        const space = (spaceWidths.get(state.font) ?? 0.25) * state.size;
        const spaceEnd = point(toPage, (space + state.charSpacing + state.wordSpacing) * state.scale, state.rise);
        pieces.push({ text, start, end, spaceWidth: Math.hypot(spaceEnd[0] - start[0], spaceEnd[1] - start[1]) });
      }
      advance(width);
      text = '';
      width = 0;
    };
    for (const glyph of glyphs) {
      if (typeof glyph === 'number') {
        flush();
        advance((-glyph / 1000) * state.size * state.scale);
      } else if (glyph) {
        text += glyph.unicode ?? '';
        const wordGap = glyph.isSpace ? state.wordSpacing : 0;
        width += ((glyph.width / 1000) * state.size + state.charSpacing + wordGap) * state.scale;
      }
    }
    flush();
  };

  for (let i = 0; i < fnArray.length; i += 1) {
    const args = argsArray[i];
    switch (fnArray[i]) {
      case OPS.save:
        stack.push({ ...state });
        break;
      case OPS.restore:
        state = stack.pop() ?? state;
        break;
      case OPS.paintFormXObjectBegin:
        stack.push({ ...state });
        if (args?.[0]) state.ctm = multiply(Array.from(args[0]), state.ctm);
        break;
      case OPS.paintFormXObjectEnd:
        state = stack.pop() ?? state;
        break;
      case OPS.transform:
        state.ctm = multiply(matrixOf(args), state.ctm);
        break;
      case OPS.beginText:
        textMatrix = IDENTITY;
        lineMatrix = IDENTITY;
        break;
      case OPS.setFont:
        [state.font, state.size] = args;
        break;
      case OPS.setCharSpacing:
        [state.charSpacing] = args;
        break;
      case OPS.setWordSpacing:
        [state.wordSpacing] = args;
        break;
      case OPS.setHScale:
        state.scale = args[0] / 100;
        break;
      case OPS.setLeading:
        // pdf.js keeps the sign of the PDF operator
        [state.leading] = args;
        break;
      case OPS.setTextRise:
        [state.rise] = args;
        break;
      case OPS.moveText:
        moveLine(args[0], args[1]);
        break;
      case OPS.setLeadingMoveText:
        state.leading = -args[1];
        moveLine(args[0], args[1]);
        break;
      case OPS.setTextMatrix:
        lineMatrix = matrixOf(args);
        textMatrix = lineMatrix;
        break;
      case OPS.nextLine:
        moveLine(0, -state.leading);
        break;
      case OPS.showText:
        show(args[0]);
        break;
      default:
    }
  }
  return pieces;
}

/** iTextSharp's order and joining: same slope and same whole-number height = one line. */
function linesOf(pieces) {
  const placed = pieces.map((piece, order) => {
    const [x0, y0] = piece.start;
    const [x1, y1] = piece.end;
    const length = Math.hypot(x1 - x0, y1 - y0);
    const [dx, dy] = length === 0 ? [1, 0] : [(x1 - x0) / length, (y1 - y0) / length];
    return {
      text: piece.text,
      spaceWidth: piece.spaceWidth,
      order,
      slope: Math.trunc(Math.atan2(dy, dx) * 1000),
      height: Math.trunc(x0 * dy - y0 * dx),
      from: x0 * dx + y0 * dy,
      to: x1 * dx + y1 * dy,
    };
  });
  placed.sort((a, b) => a.slope - b.slope || a.height - b.height || a.from - b.from || a.order - b.order);

  const lines = [];
  let last = null;
  for (const piece of placed) {
    if (!last || last.slope !== piece.slope || last.height !== piece.height) {
      lines.push(piece.text);
    } else {
      const gap = piece.from - last.to;
      const apart = piece.spaceWidth >= 0.1 && (gap < -piece.spaceWidth || gap > piece.spaceWidth / 2);
      const spaced = piece.text.startsWith(' ') || last.text.endsWith(' ');
      lines[lines.length - 1] += (apart && !spaced ? ' ' : '') + piece.text;
    }
    last = piece;
  }
  return lines;
}

/** The PDF's text lines, as the old app saw them (it joined pages without a line break, so the same is done here). */
export async function pdfLinesLikeOldApp(buffer) {
  const loading = getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: false,
    fontExtraProperties: true,
    verbosity: 0,
  });
  const lines = [];
  try {
    const pdf = await loading.promise;
    const spaceWidths = new Map();
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
      const page = await pdf.getPage(pageNo);
      const commands = await page.getOperatorList({ annotationMode: AnnotationMode.DISABLE });
      for (let i = 0; i < commands.fnArray.length; i += 1) {
        if (commands.fnArray[i] !== OPS.setFont) continue;
        const name = commands.argsArray[i][0];
        if (spaceWidths.has(name) || !page.commonObjs.has(name)) continue;
        const width = spaceWidthOf(page.commonObjs.get(name));
        if (width) spaceWidths.set(name, width);
      }
      const pageLines = linesOf(piecesOf(commands, spaceWidths));
      if (lines.length && pageLines.length) lines[lines.length - 1] += pageLines.shift();
      lines.push(...pageLines);
      page.cleanup();
    }
  } finally {
    await loading.destroy();
  }
  return lines;
}

function spaceWidthOf(font) {
  const widths = font?.widths;
  const space = widths && (widths[32] ?? widths.space);
  if (space) return space / 1000;
  const known = widths ? Object.values(widths).filter((width) => width > 0) : [];
  if (known.length) return known.reduce((sum, width) => sum + width, 0) / known.length / 1000;
  return font?.defaultWidth ? font.defaultWidth / 1000 : null;
}
