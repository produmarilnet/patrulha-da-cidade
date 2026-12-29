import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Azul da patrulha
        marca: {
          50: "#EFF5FB",
          100: "#D9E7F5",
          200: "#B3CFEA",
          300: "#82AFDA",
          400: "#4E89C4",
          500: "#2F6BA8",
          600: "#1D4E89",
          700: "#173F70",
          800: "#14345B",
          900: "#122C4B",
        },
      },
    },
  },
  plugins: [],
};

export default config;
