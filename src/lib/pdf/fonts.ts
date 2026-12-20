import { Font } from "@react-pdf/renderer";
import path from "node:path";

export const BENGALI_REGULAR = "/fonts/NotoSansBengali-Regular.ttf";
export const BENGALI_BOLD = "/fonts/NotoSansBengali-Bold.ttf";

Font.register({
  family: "NotoSansBengali",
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
