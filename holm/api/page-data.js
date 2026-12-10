export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const text = (value) => typeof value === "string" && value.length <= 10000;
const number = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
const boolean = (value) => typeof value === "boolean";
const is = (...values) => (value) => values.includes(value);
const array = (check, max) => (value) => Array.isArray(value) && value.length <= max && value.every(check);
const optional = (check) => (value) => value === undefined || value === null || check(value);
const required = (check) => ({ check, required: true });

// Reject unexpected values rather than rendering arbitrary markup or CSS.
const cssSize = (value) => typeof value === "string" && /^\d{1,4}px$/.test(value);
const width = (value) => value === "" || value === "none" || cssSize(value) ||
  (typeof value === "string" && /^\d{1,3}(?:%|rem|ch|vw)$/.test(value));
const link = (value) => typeof value === "string" && value.length <= 2048 &&
  !/[\\\u0000-\u001f\u007f\s]/.test(value) &&
  (value === "" || value.startsWith("#") || /^\/(?!\/)/.test(value) || /^https:\/\/[^/]/i.test(value));
const richText = (value) => text(value) && !value.replace(/<\/?(?:p|strong|b|em|i|u|s|del|blockquote|ul|ol|li|code|pre|h[1-6])>|<(?:br|hr)\s*\/?>/gi, "").includes("<");

function pick(record, fields) {
  if (!isRecord(record)) throw new Error("Invalid object");
  const out = {};
  for (const [key, descriptor] of Object.entries(fields)) {
    if (!Object.hasOwn(record, key) || record[key] == null) {
      if (descriptor.required) throw new Error("Missing field");
      continue;
    }
    if (!(descriptor.check ?? descriptor)(record[key])) throw new Error("Invalid field");
    out[key] = record[key];
  }
  return out;
}

// Nested objects are validated exactly, so no extra props survive inside a
// renderable URL, layout object, or list item.
const object = (fields) => (value) => {
  try { return Object.keys(pick(value, fields)).length === Object.keys(value).length; } catch { return false; }
};
const source = object({ src: link, alt: text });
const button = object({ label: required(text), href: required(link), variant: is("primary", "secondary") });
const layout = object({ grow: boolean, spanCol: number, spanRow: number, padding: cssSize });
const section = {
  title: text, eyebrow: text, description: text, buttons: array(button, 10), padding: cssSize,
  background: is("default", "subtle", "inverse"), backdrop: is("none", "grid"),
};
const align = is("left", "center", "right");
const gridGap = (value) => Number.isFinite(value) && value >= 0 && value <= 500;
const titled = { title: text, description: text, icon: text };
const pictured = { ...titled, image: source };
const schemas = {
  Heading: { text, align, level: is("1", "2", "3", "4", "5", "6"), size: is("xxxl", "xxl", "xl", "l", "m", "s", "xs"), layout },
  Text: { text, align, layout, padding: cssSize, size: is("s", "m"), color: is("default", "muted"), maxWidth: width },
  RichText: { richtext: richText, layout },
  Button: { label: text, href: link, variant: is("primary", "secondary") },
  Grid: { numColumns: (n) => Number.isInteger(n) && n >= 1 && n <= 12, gap: gridGap, layout },
  Flex: { justifyContent: is("start", "center", "end"), alignItems: is("start", "center", "end"), direction: is("row", "column"), gap: gridGap, wrap: is("wrap", "nowrap"), layout },
  Space: { directions: array(is("vertical", "horizontal"), 2), size: cssSize },
  Template: { template: text, layout },
  FAQ: { ...section, items: required(array(object({ question: text, answer: text }), 30)) },
  Bento: { ...section, tiles: required(array(object(pictured), 30)) },
  Steps: { ...section, steps: required(array(object(pictured), 30)) },
  FeatureSplit: { ...section, mediaPosition: is("right", "left"), features: required(array(object(titled), 30)), image: source },
  Logos: { ...section, logos: required(array(object({ alt: text, imageUrl: link }), 30)) },
  Paragraph: { text: required(text) },
  Card: { title: text, description: text, layout, icon: text, mode: is("flat", "card") },
  CTA: { ...section, layout: is("centered", "panel") },
  Stats: {
    ...section, layout: is("row", "split", "bento", "glass"), image: source,
    items: required(array(object({ value: text, label: text }), 30)),
  },
  Hero: { ...section, description: richText, layout: is("split", "centered", "cinematic", "browser") },
  FeatureGrid: { ...section, columns: is(2, 3, 4), cardMode: is("flat", "card") },
};

export function cleanData(input) {
  if (!isRecord(input) || !isRecord(input.root) || !Array.isArray(input.content)) return null;
  if (!optional(object({}))(input.zones)) return null;
  const ids = new Set();

  function blocks(list, depth, allowedType) {
    if (!Array.isArray(list) || list.length > 100 || depth > 6) throw new Error("Invalid slot");
    return list.map((block) => {
      if (!isRecord(block) || !isRecord(block.props) || !Object.hasOwn(schemas, block.type) ||
          (allowedType && allowedType !== block.type)) throw new Error("Invalid block");
      const { id } = block.props;
      if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || ids.has(id) || ids.size >= 100) throw new Error("Invalid ID");
      ids.add(id);
      const props = { id, ...pick(block.props, schemas[block.type]) };
      if (block.type === "FeatureGrid") props.cards = blocks(block.props.cards ?? [], depth + 1, "Card");
      if (block.type === "Grid" || block.type === "Flex") props.items = blocks(block.props.items ?? [], depth + 1);
      if (block.type === "Template") props.children = blocks(block.props.children ?? [], depth + 1);
      if (block.type === "Hero") {
        const { image, quote } = block.props;
        if (image != null) {
          props.image = { ...pick(image, { mode: is("image", "custom"), source }), content: blocks(image.content ?? [], depth + 1) };
        }
        if (quote != null) {
          props.quote = pick(quote, { index: required((n) => Number.isInteger(n) && n >= 0 && n < 9), label: text });
        }
      }
      return { type: block.type, props };
    });
  }

  try {
    const props = pick(input.root.props ?? {}, { title: (value) => text(value) && value.length <= 200 });
    return { root: { props }, content: blocks(input.content, 0) };
  } catch {
    return null;
  }
}
