import { ImageResponse } from "next/og";
import { MarcaPP } from "@/lib/marca-pp";

export const size = {
  width: 32,
  height: 32,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(<MarcaPP fontSize={13} />, {
    ...size,
  });
}
