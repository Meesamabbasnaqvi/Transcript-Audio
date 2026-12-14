/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#FAFAFA",
        surface: "#FFFFFF",
        ink: "#18181B",
        muted: "#52525B",
        subtle: "#A1A1AA",
        line: "#E4E4E7",
        accent: { DEFAULT: "#18181B", hover: "#27272A", soft: "#F4F4F5" },
        critical: "#B91C1C",
        success: "#15803D",
      },
      fontFamily: {
        serif: ['"Literata"', "Georgia", "serif"],
        sans: ['"Hanken Grotesk"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
