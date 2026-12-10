import { ImageResponse } from "next/og";
import { MarcaPP } from "@/lib/marca-pp";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<MarcaPP fontSize={72} />, {
    ...size,
  });
}
