import { ImageResponse } from "next/og";

export const contentType = "image/png";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#09090b",
          borderRadius: 108,
        }}
      >
        <span
          style={{
            fontSize: 256,
            fontWeight: 800,
            color: "#fafafa",
            letterSpacing: -8,
          }}
        >
          P
        </span>
      </div>
    ),
    { width: 512, height: 512 }
  );
}
