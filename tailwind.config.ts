import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        carbon: {
          DEFAULT: "#1A3A36",
          surface: "#21443F",
          border: "#2E5750",
          hover: "#24504A",
        },
        bone: {
          DEFAULT: "#EEE9DA",
          surface: "#E6E0CC",
          muted: "#DAD3BB",
          border: "#CEC49E",
        },
        accent: {
          metal: "#9DB0A9",
          copper: "rgb(var(--accent-copper-rgb) / <alpha-value>)",
          mineral: "#4F6661",
        },
      },
      fontFamily: {
        display: ["var(--font-bebas-pro)", "var(--font-bebas)", "sans-serif"],
        body: ["var(--font-ibm-plex)", "sans-serif"],
        mono: ["var(--font-space-mono)", "monospace"],
        arabic: ["var(--font-ibm-plex-arabic)", "sans-serif"],
      },
      borderRadius: {
        none: "0px",
        sm: "2px",
        DEFAULT: "2px",
        md: "4px",
      },
    },
  },
  plugins: [],
};

export default config;
