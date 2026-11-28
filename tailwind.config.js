/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        wa: {
          light: "#25D366",
          DEFAULT: "#128C7E",
          dark: "#075E54",
          teal: "#00a884",
          chatbg: "#EFEAE2",
          chatdark: "#0b141a",
          bubbleOut: "#d9fdd3",
          bubbleOutDark: "#005c4b",
          bubbleIn: "#ffffff",
          bubbleInDark: "#202c33",
        },
      },
    },
  },
  plugins: [],
}

