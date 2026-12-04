/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        crimson: {
          950: "#3E0B16",
          900: "#5C1020",
          800: "#7A1730",
          700: "#9E1A32",
          600: "#B4233C",
        },
        gold: {
          100: "#FBF3DE",
          200: "#F6E3B0",
          300: "#E8C97A",
          400: "#D4AF5A",
          600: "#A6843C",
        },
        cream: "#FBF6EE",
        ink: "#3C1520",
      },
      fontFamily: {
        sans: ['Inter', '"IBM Plex Sans Arabic"', '"IBM Plex Sans"', "sans-serif"],
        display: ['Montserrat', '"IBM Plex Sans Arabic"', "sans-serif"],
        arabic: ['Cairo', '"IBM Plex Sans Arabic"', "sans-serif"],
        serif: ['"Cormorant Garamond"', "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
