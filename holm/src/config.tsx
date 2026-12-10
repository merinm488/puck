import type { Config } from "@puckeditor/core";
import demo from "./demo-components.js";

// Keep the early starter’s Paragraph registered for saved pages without adding
// it to the upstream demo palette.
export const config: Config = {
  ...demo,
  categories: { ...demo.categories, legacy: { components: ["Paragraph"], visible: false } },
  components: {
    ...demo.components,
    Paragraph: {
      fields: { text: { type: "textarea" } },
      defaultProps: { text: "Write something here." },
      render: ({ text }) => <p style={{ whiteSpace: "pre-wrap" }}>{text}</p>,
    },
  },
};
