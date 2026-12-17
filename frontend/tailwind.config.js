/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "#F1EEE7",
        surface: "#E7E5DD",
        paper: "#FAF8F4",
        graphite: "#242724",
        muted: "#5B5E58",
        borderline: "#D3D0C7",
        signal: "#E66B36",
        sage: "#617568",
        amber: "#D5A34B",
        rust: "#B84A3A",
      },
      fontFamily: {
        display: ['"Space Grotesk"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
