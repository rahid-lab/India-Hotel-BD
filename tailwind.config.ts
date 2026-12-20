import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "var(--font-noto-sans-bengali)",
          "Arial",
          "Helvetica",
          "sans-serif",
        ],
        heading: [
          "var(--font-playfair-display)",
          "var(--font-noto-sans-bengali)",
          "Arial",
          "sans-serif",
        ],
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
      },
      boxShadow: {
        button: "0 2px 6px 0 rgb(15 23 42 / 0.1)",
        "button-hover": "0 8px 20px 0 rgb(15 23 42 / 0.18)",
        card: "0 4px 14px 0 rgb(15 23 42 / 0.08)",
        "card-hover": "0 18px 40px 0 rgb(15 23 42 / 0.16)",
        "card-elevated": "0 24px 60px 0 rgb(15 23 42 / 0.22)",
        "inner-glow": "inset 0 1px 5px 0 rgb(34 197 94 / 0.12)",
      },
      transitionDuration: {
        250: "250ms",
        400: "400ms",
      },
      transitionTimingFunction: {
        smooth: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
export default config;
