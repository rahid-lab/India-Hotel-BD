import { Font } from "@react-pdf/renderer";
import path from "node:path";

export const BENGALI_REGULAR = "/fonts/HindSiliguri-Regular.ttf";
export const BENGALI_BOLD = "/fonts/HindSiliguri-Bold.ttf";

Font.register({
  family: "HindSiliguri",
  fonts: [
    {
      src: path.resolve(process.cwd(), "public", BENGALI_REGULAR.slice(1)),
    },
    {
      src: path.resolve(process.cwd(), "public", BENGALI_BOLD.slice(1)),
      fontWeight: "bold",
    },
  ],
});
